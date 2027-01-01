import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdtemp, open, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import { mediaLimits } from './media-config.mjs'

const run = promisify(execFile)
const input = [
  '-v',
  'error',
  '-max_alloc',
  '268435456',
  '-protocol_whitelist',
  'file',
  '-format_whitelist',
  'mov,matroska,webm,jpeg_pipe,image2',
]
const options = {
  env: { PATH: process.env.PATH },
  timeout: 60_000,
  killSignal: 'SIGKILL',
  maxBuffer: 512 * 1024,
}
const verify = (condition, stage) => {
  if (!condition) throw Object.assign(Error('Video verification failed'), { stage })
}

async function probe(file) {
  const { stdout } = await run(
    'ffprobe',
    [
      ...input,
      '-show_entries',
      'stream=codec_type,codec_name,width,height,pix_fmt,duration:stream_disposition=attached_pic:format=duration',
      '-of',
      'json',
      file,
    ],
    options,
  )
  return JSON.parse(stdout)
}

// FFmpeg autorotates phone recordings before the scale filter. Work in
// display pixels and round down to even dimensions for H.264 4:2:0.
const ratio = 'min(1,min(if(gte(dar,1),1280,720)/(iw*sar),if(gte(dar,1),720,1280)/ih))'
const scale =
  "scale=w='max(2,trunc(iw*sar*" + ratio + "/2)*2)':h='max(2,trunc(ih*" + ratio + "/2)*2)',setsar=1"

async function encode(file, mp4, jpeg, seconds) {
  const original = await probe(file)
  const audio = original.streams.some((s) => s.codec_type === 'audio')
  await run(
    'ffmpeg',
    [
      ...input,
      '-nostdin',
      '-xerror',
      '-threads',
      '2',
      '-filter_threads',
      '2',
      '-i',
      file,
      '-map',
      '0:V:0',
      '-map',
      '0:a:0?',
      '-map_metadata',
      '-1',
      '-map_chapters',
      '-1',
      '-vf',
      scale,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-maxrate',
      '3000k',
      '-bufsize',
      '6000k',
      '-threads',
      '2',
      '-fpsmax',
      '30',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-ac',
      '2',
      '-ar',
      '48000',
      '-movflags',
      '+faststart',
      '-t',
      String(mediaLimits.videoSeconds),
      '-fs',
      '160000000',
      mp4,
    ],
    { ...options, timeout: 12 * 60_000 },
  )

  const { streams, format } = await probe(mp4)
  const v = streams.find((s) => s.codec_type === 'video')
  const a = streams.find((s) => s.codec_type === 'audio')
  verify(
    v?.codec_name === 'h264' &&
      v.pix_fmt === 'yuv420p' &&
      v.width > 0 &&
      v.height > 0 &&
      Math.max(v.width, v.height) <= 1280 &&
      Math.min(v.width, v.height) <= 720,
    'H.264 dimensions',
  )
  verify(audio ? a?.codec_name === 'aac' : !a, 'AAC audio')
  verify(
    Number(format.duration) > 0 && Math.abs(Number(format.duration) - seconds) < 0.5,
    'duration',
  )
  for (const stream of [v, a].filter(Boolean)) {
    const source = original.streams.find(
      (s) => s.codec_type === stream.codec_type && !s.disposition?.attached_pic,
    )
    if (Number(source?.duration) > 0)
      verify(Math.abs(Number(stream.duration) - Number(source.duration)) < 0.5, 'track duration')
  }
  verify((await stat(mp4)).size < 160000000, 'output cap')
  // A valid container header alone does not guarantee the final frames decode.
  await run(
    'ffmpeg',
    [
      ...input,
      '-nostdin',
      '-xerror',
      '-threads',
      '2',
      '-i',
      mp4,
      '-map',
      '0:v:0',
      '-map',
      '0:a:0?',
      '-f',
      'null',
      '-',
    ],
    { ...options, timeout: 180000 },
  )
  // Inspect top-level MP4 boxes, without buffering a full video in memory.
  const fd = await open(mp4, 'r')
  try {
    const header = Buffer.alloc(8)
    let pos = 0
    for (;;) {
      const { bytesRead } = await fd.read(header, 0, 8, pos)
      const size = header.readUInt32BE()
      const type = header.toString('ascii', 4)
      verify(bytesRead === 8 && size >= 8 && type !== 'mdat', 'faststart')
      if (type === 'moov') break
      pos += size
    }
  } finally {
    await fd.close()
  }

  // Use the decoded MP4 for the poster. The first frame works even on a
  // single-frame video. Select a representative image from the first frames.
  await run(
    'ffmpeg',
    [
      ...input,
      '-nostdin',
      '-xerror',
      '-threads',
      '2',
      '-filter_threads',
      '2',
      '-i',
      mp4,
      '-map',
      '0:v:0',
      '-frames:v',
      '1',
      '-vf',
      'thumbnail=24',
      '-q:v',
      '3',
      '-threads',
      '1',
      '-update',
      '1',
      jpeg,
    ],
    options,
  )
  const [thumb] = (await probe(jpeg)).streams
  verify(
    thumb?.codec_name === 'mjpeg' && thumb.width === v.width && thumb.height === v.height,
    'poster',
  )
}

async function digest(stream) {
  const hash = createHash('sha256')
  await pipeline(stream, hash, { signal: AbortSignal.timeout(180_000) })
  return hash.digest('hex')
}
async function saveVerified(storage, key, path, mime) {
  const size = (await stat(path)).size
  const body = createReadStream(path)
  try {
    await storage.save(key, body, mime, size)
  } finally {
    body.destroy()
  }
  const copy = await storage.read(key)
  try {
    verify(size > 0 && copy.ContentLength === size && copy.ContentType === mime, 'stored metadata')
    const [local, remote] = await Promise.all([digest(createReadStream(path)), digest(copy.Body)])
    verify(local === remote, 'stored bytes')
  } finally {
    copy.Body.destroy()
  }
}

export async function transcode(storage, { key, dest, seconds }) {
  const dir = await mkdtemp(join(tmpdir(), 'vd-video-'))
  try {
    const file = join(dir, 'source'),
      mp4 = join(dir, 'video.mp4'),
      jpeg = join(dir, 'poster.jpg')
    const original = await storage.read(key)
    try {
      verify(
        original.ContentLength > 0 &&
          original.ContentLength <= mediaLimits.videoBytes &&
          ['video/quicktime', 'video/mp4', 'video/webm'].includes(original.ContentType) &&
          seconds > 0 &&
          seconds <= mediaLimits.videoSeconds + 0.00001,
        'source limits',
      )
      await pipeline(original.Body, createWriteStream(file, { flags: 'wx', mode: 0o600 }), {
        signal: AbortSignal.timeout(180_000),
      })
      verify((await stat(file)).size === original.ContentLength, 'source length')
    } finally {
      original.Body.destroy()
    }
    await encode(file, mp4, jpeg, seconds)
    await saveVerified(storage, dest.key, mp4, 'video/mp4')
    await saveVerified(storage, dest.posterKey, jpeg, 'image/jpeg')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
