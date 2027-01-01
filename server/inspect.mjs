import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createWriteStream } from 'node:fs'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { ApiError } from './auth.mjs'
import { mediaLimits } from './media-config.mjs'

const run = promisify(execFile)
const args = [
  '-v',
  'error',
  '-protocol_whitelist',
  'file',
  '-format_whitelist',
  'mov,matroska,webm,jpeg_pipe,png_pipe,webp_pipe,image2',
  '-max_alloc',
  '268435456',
]
const options = {
  env: { PATH: process.env.PATH },
  timeout: 60000,
  killSignal: 'SIGKILL',
  maxBuffer: 8 * 1024 * 1024,
}
const unsupported = (kind) =>
  new ApiError(422, 'This ' + kind + ' could not be verified. Choose a different file.')

async function checkFile(file, slot, dir) {
  const { kind, contentType } = slot
  try {
    const { stdout } = await run(
      'ffprobe',
      [
        ...args,
        '-show_entries',
        'format=format_name,duration:stream=codec_type,codec_name,width,height,duration:stream_disposition=attached_pic',
        '-of',
        'json',
        file,
      ],
      options,
    )
    const { streams, format } = JSON.parse(stdout)
    const videos = streams.filter((s) => s.codec_type === 'video' && !s.disposition?.attached_pic)
    const track = videos[0]
    if (
      videos.length !== 1 ||
      !track.width ||
      !track.height ||
      track.width * track.height > 48_000_000 ||
      Math.max(track.width, track.height) > 16384
    )
      throw unsupported(kind)
    if (kind === 'image') {
      const codec = { 'image/jpeg': 'mjpeg', 'image/png': 'png', 'image/webp': 'webp' }[contentType]
      if (
        track.codec_name !== codec ||
        streams.length !== 1 ||
        !['jpeg_pipe', 'png_pipe', 'webp_pipe', 'image2'].includes(format.format_name)
      )
        throw unsupported(kind)
      const path = join(dir, 'clean.jpg')
      await run(
        'ffmpeg',
        [
          ...args,
          '-nostdin',
          '-xerror',
          '-threads',
          '2',
          '-i',
          file,
          '-frames:v',
          '1',
          '-map_metadata',
          '-1',
          '-vf',
          "scale='min(1920,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease",
          '-q:v',
          '3',
          '-threads',
          '2',
          path,
        ],
        options,
      )
      return { image: await readFile(path) }
    }
    const formats = format.format_name.split(',')
    if (
      !(contentType === 'video/webm' ? formats.includes('webm') : formats.includes('mov')) ||
      !['h264', 'hevc', 'vp8', 'vp9', 'av1', 'mpeg4', 'mjpeg'].includes(track.codec_name)
    )
      throw unsupported(kind)
    const limit = mediaLimits.videoSeconds
    const tooLong = () => new ApiError(422, 'Choose a video no longer than 5 minutes.')
    const declared = Math.max(
      Number(format.duration) || 0,
      ...streams.map((s) => Number(s.duration) || 0),
    )
    if (declared > limit) throw tooLong()
    // Inspect the packet timeline as well. WebM recordings may omit container duration.
    const { stdout: packets } = await run(
      'ffprobe',
      [...args, '-show_entries', 'packet=pts_time,duration_time', '-of', 'csv=p=0', file],
      options,
    )
    let start = Infinity,
      end = -Infinity
    for (const row of packets.trim().split('\n')) {
      if (!row.trim()) continue
      const [pts, duration] = row.split(',').map(Number)
      if (!Number.isFinite(pts)) continue
      start = Math.min(start, pts)
      end = Math.max(end, pts + (Number.isFinite(duration) ? duration : 0))
    }
    if (!Number.isFinite(end) || end <= start) throw unsupported(kind)
    // Negative AAC priming timestamps precede the start of presentation.
    const seconds = Math.max(declared, end - Math.max(0, start))
    if (seconds > limit + 0.00001) throw tooLong()
    await run(
      'ffmpeg',
      [
        ...args,
        '-nostdin',
        '-xerror',
        '-threads',
        '2',
        '-i',
        file,
        '-map',
        '0:V:0',
        '-frames:v',
        '1',
        '-f',
        'null',
        '-',
      ],
      options,
    )
    return { seconds }
  } catch (e) {
    if (e instanceof ApiError) throw e
    if (e.code === 'ENOENT' && e.syscall?.startsWith('spawn'))
      throw new ApiError(503, 'Install FFmpeg and FFprobe on the media server.')
    throw unsupported(kind)
  }
}

// Never interpret a client filename as a local path or URL. Only temporary files
// from the private bucket are inspected. Video encoding belongs to a separate worker.
export async function inspectUpload(storage, slot, destination) {
  const dir = await mkdtemp(join(tmpdir(), 'vd-media-'))
  try {
    const file = join(dir, 'upload')
    const result = await storage.read(slot.key)
    if (result.ContentLength !== slot.bytes || result.ContentType !== slot.contentType) {
      result.Body.destroy()
      throw unsupported(slot.kind)
    }
    await pipeline(result.Body, createWriteStream(file, { flags: 'wx', mode: 0o600 }), {
      signal: AbortSignal.timeout(180000),
    })
    if ((await stat(file)).size !== slot.bytes) throw unsupported(slot.kind)
    const { image, seconds } = await checkFile(file, slot, dir)
    // A reusable staging URL must never be able to overwrite a verified asset.
    if (image) await storage.save(destination, image, 'image/jpeg')
    else await storage.copy(slot.key, destination, result.ETag)
    const saved = await storage.head(destination)
    if (saved.ContentLength !== (image?.length ?? slot.bytes))
      throw Error('Storage length mismatch')
    return image ? { status: 'ready' } : { status: 'uploaded', seconds }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
