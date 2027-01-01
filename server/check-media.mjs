// Offline readiness check. No upload, subscription, account access or site changes.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import assert from 'node:assert/strict'
import { bucketCors, storageConfig } from './media-config.mjs'

function checkSettings() {
  const read = (name) => parseEnv(readFileSync(new URL(name, import.meta.url), 'utf8'))
  const template = read('./media.env.example')
  const cors = JSON.parse(readFileSync(new URL('./r2-cors.test.json', import.meta.url), 'utf8'))
  assert.deepEqual(cors, bucketCors(template.APP_ORIGINS.split(',')))
  assert(cors[0].AllowedMethods.includes('PUT') && cors[0].ExposeHeaders.includes('ETag'))
  console.log('PASS  Local browser permissions and multipart ETag access in the template')
  if (process.argv.includes('--settings')) {
    const env = read('./.env')
    storageConfig(env)
    bucketCors(env.APP_ORIGINS?.split(','))
    console.log('PASS  Server settings present. Credentials have not been sent or authenticated.')
  }
}

function checkCodecs(dir) {
  const clip = join(dir, 'sample.mp4')
  const thumb = join(dir, 'poster.jpg')
  // Keep even the test child processes separate from the server credentials.
  const run = (bin, args) =>
    execFileSync(bin, ['-v', 'error', ...args], {
      env: { PATH: process.env.PATH },
      timeout: 30000,
      encoding: 'utf8',
    })
  run('ffmpeg', [
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=1280x720:rate=24',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=channel_layout=stereo:sample_rate=48000',
    '-t',
    '1',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-preset',
    'veryfast',
    '-threads',
    '2',
    '-c:a',
    'aac',
    '-movflags',
    '+faststart',
    clip,
  ])
  const { streams } = JSON.parse(
    run('ffprobe', ['-show_entries', 'stream=codec_name,width,height', '-of', 'json', clip]),
  )
  assert(streams.some((s) => s.codec_name === 'h264' && s.width === 1280 && s.height === 720))
  assert(streams.some((s) => s.codec_name === 'aac'))
  const mp4 = readFileSync(clip)
  assert(mp4.indexOf('moov') > 0 && mp4.indexOf('moov') < mp4.indexOf('mdat'))
  run('ffmpeg', ['-ss', '0.25', '-i', clip, '-frames:v', '1', thumb])
  assert.equal(readFileSync(thumb).readUInt16BE(), 0xffd8)
  console.log('PASS  720p H.264 + AAC, faststart MP4 and JPEG thumbnail')
}

const dir = mkdtempSync(join(tmpdir(), 'vyapardwar-check-'))
try {
  checkSettings()
  checkCodecs(dir)
  console.log('Offline checks passed locally. No Cloudflare or Firebase requests were made.')
} catch (error) {
  if (error.code === 'ENOENT') {
    console.error('Missing ' + error.path + '. Check the installation and the media setup guide.')
  } else {
    console.error('Setup check failed. ' + error.message)
  }
  process.exitCode = 1
} finally {
  rmSync(dir, { recursive: true, force: true })
}
