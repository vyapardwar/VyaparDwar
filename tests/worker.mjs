import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { localApi } from '../server/api.mjs'
import { connectStorage } from '../server/storage.mjs'
import { createDraft } from '../server/listings.mjs'
import { uploads } from '../server/uploads.mjs'
import { processNext, indexOriginals } from '../server/video-jobs.mjs'

const storage = connectStorage(process.env, 'minio')
const api = localApi()
const { db, server } = api
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const dir = mkdtempSync(join(tmpdir(), 'vd-worker-check-'))
const owner = randomUUID()
const media = uploads(db, storage)
const tools = { env: { PATH: process.env.PATH }, timeout: 30000 }
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-threads', '2', ...args], tools)
const absent = (key) =>
  assert.rejects(storage.head(key), (e) => e.$metadata?.httpStatusCode === 404)
const video = (record) =>
  record.get('slots').find((s) => s.kind === 'video' && s.status !== 'pending')
async function upload(id, file, replaceId) {
  const bytes = readFileSync(file)
  const contentType = file.endsWith('.mov') ? 'video/quicktime' : 'video/mp4'
  const slot = await media.reserve(owner, id, {
    kind: 'video',
    bytes: bytes.length,
    contentType,
    replaceId,
  })
  const put = await fetch(slot.putUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: bytes,
  })
  assert.equal(put.status, 200)
  const saved = await media.complete(owner, id, slot.slotId)
  assert.equal(saved.video.status, 'uploaded')
  const session = await db.collection('mediaSessions').doc(id).get()
  assert.equal(session.get('nextVideo'), 0)
  return video(session)
}
async function checkFiles(slot, width, height, audio) {
  assert.equal(slot.status, 'ready')
  assert.match(slot.key, /^ready\/.*\.mp4$/)
  assert.match(slot.posterKey, /^ready\/.*\.jpg$/)
  const results = []
  for (const key of [slot.key, slot.posterKey]) {
    const file = join(dir, key.split('/').at(-1))
    const obj = await storage.read(key)
    const bytes = Buffer.from(await obj.Body.transformToByteArray())
    writeFileSync(file, bytes)
    const { streams } = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file], tools),
    )
    assert.deepEqual([streams[0].width, streams[0].height], [width, height])
    results.push(streams.map((s) => s.codec_name))
    ff('-xerror', '-i', file, '-f', 'null', '-')
    if (key === slot.key) {
      assert.equal(obj.ContentType, 'video/mp4')
      assert(bytes.indexOf('moov') > 0 && bytes.indexOf('moov') < bytes.indexOf('mdat'))
    } else assert.equal(obj.ContentType, 'image/jpeg')
  }
  assert.deepEqual(results, [audio ? ['h264', 'aac'] : ['h264'], ['mjpeg']])
}
try {
  const wide = join(dir, 'wide.mp4'),
    silent = join(dir, 'silent.mp4'),
    phone = join(dir, 'phone.mov')
  ff(
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=1920x1080:rate=12',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=48000:cl=stereo',
    '-t',
    '1',
    '-c:a',
    'aac',
    '-c:v',
    'libx264',
    '-threads',
    '2',
    '-preset',
    'ultrafast',
    wide,
  )
  ff('-display_rotation:v:0', '90', '-i', wide, '-an', '-c:v', 'copy', phone)
  ff(
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=180x320:rate=12',
    '-t',
    '1',
    '-c:v',
    'libx264',
    '-threads',
    '2',
    silent,
  )
  await db
    .collection('users')
    .doc(owner)
    .set({ name: 'Worker check', phone: '+919999999999', role: 'seller' })
  const { listingId: id } = await createDraft(db, owner, { category: '2' })
  const ref = db.collection('mediaSessions').doc(id)
  const listing = db.collection('listings').doc(id)
  const url = 'http://127.0.0.1:' + server.address().port + '/v1/listings/' + id + '/video'
  const source = await upload(id, wide)
  const v = (await listing.get()).get('mediaVersion')
  assert.equal((await fetch(url)).status, 404)
  // Simulate a pre-worker Step 3 draft.
  const { nextVideo, ...old } = (await ref.get()).data()
  await ref.set(old)
  await indexOriginals(db)
  await listing.update({ status: 'active' })
  assert.deepEqual(await (await fetch(url)).json(), { status: 'processing' })
  const outcomes = await Promise.all([processNext(db, storage), processNext(db, storage)])
  assert.equal(outcomes.filter((s) => s === 'ready').length, 1)
  const ready = video(await ref.get())
  await checkFiles(ready, 1280, 720, true)
  assert.equal((await listing.get()).get('mediaVersion'), v)
  const publicClip = await (await fetch(url)).json()
  assert.equal(publicClip.status, 'ready')
  assert(!JSON.stringify(publicClip).includes('originals/'))
  const range = await fetch(publicClip.url, { headers: { Range: 'bytes=0-31' } })
  assert.equal(range.status, 206)
  assert.equal((await range.arrayBuffer()).byteLength, 32)
  await listing.update({ status: 'paused' })
  assert.equal((await fetch(url)).status, 404)
  await listing.update({ status: 'draft' })
  const unavailable = uploads(db, {
    ...storage,
    remove: async (key) => {
      if (key === source.key) throw Error('simulated cleanup interruption')
      await storage.remove(key)
    },
  })
  await unavailable.sweep()
  await storage.head(source.key)
  await media.sweep()
  await absent(source.key)
  await storage.head(ready.key)
  await storage.head(ready.posterKey)
  console.log(
    'PASS  Step 3 backfill, competing workers, 1080p → 720p H.264/AAC, faststart, poster, approved-only seeking and deletion retry',
  )
  const next = await upload(id, silent, ready.slotId)
  await media.sweep()
  await absent(ready.key)
  await absent(ready.posterKey)
  const partial = []
  const broken = {
    ...storage,
    save: async (key, body, type, n) => {
      partial.push(key)
      await storage.head(next.key)
      if (type === 'image/jpeg') return storage.save(key, Buffer.alloc(n), type, n)
      return storage.save(key, body, type, n)
    },
  }
  for (let i = 1; i <= 3; i++) {
    assert.equal(await processNext(db, broken), i < 3 ? 'uploaded' : 'failed')
    await media.sweep()
    await storage.head(next.key)
    for (const key of partial) await absent(key)
    const current = await ref.get()
    assert.equal(video(current).key, next.key)
    if (i < 3) {
      assert(current.get('nextVideo') > Date.now())
      await ref.update({ nextVideo: 0 })
    }
  }
  assert.equal(await processNext(db, storage), null)
  await media.retry(owner, id, next.slotId)
  await assert.rejects(media.retry(owner, id, next.slotId), (e) => e.status === 409)
  assert.equal(await processNext(db, storage), 'ready')
  await media.sweep()
  await absent(next.key)
  const small = video(await ref.get())
  await checkFiles(small, 180, 320, false)
  console.log(
    'PASS  Corrupt read-back with matching size rejected, partial files removed, original kept, manual retry, silent input and no upscaling',
  )
  const rotated = await upload(id, phone, small.slotId)
  await ref.update({
    slots: [{ ...rotated, status: 'processing', token: randomUUID(), attempts: 1, due: 1 }],
    nextVideo: 1,
  })
  await indexOriginals(db)
  assert.equal(await processNext(db, storage), 'ready')
  const portrait = video(await ref.get())
  await checkFiles(portrait, 720, 1280, false)
  await media.sweep()
  await absent(rotated.key)
  console.log(
    'PASS  Expired worker lease recovered and rotated phone MOV converted to portrait 720×1280',
  )
  const oldJob = await upload(id, silent, portrait.slotId)
  let replacement
  const orphan = []
  assert.equal(
    await processNext(db, {
      ...storage,
      save: async (key, ...args) => {
        orphan.push(key)
        if (!replacement) replacement = await upload(id, silent, oldJob.slotId)
        return storage.save(key, ...args)
      },
    }),
    'stale',
  )
  await media.sweep()
  assert.equal(video(await ref.get()).key, replacement.key)
  await storage.head(replacement.key)
  for (const key of orphan) await absent(key)
  const snap = await listing.get()
  assert.equal(
    await processNext(db, {
      ...storage,
      save: async (key, ...args) => {
        orphan.push(key)
        if (key.endsWith('.jpg'))
          await media.destroy(owner, id, {
            mediaVersion: snap.get('mediaVersion'),
            updatedAt: snap.get('updatedAt').toMillis(),
          })
        return storage.save(key, ...args)
      },
    }),
    'stale',
  )
  await media.sweep()
  assert(!(await ref.get()).exists)
  for (const key of [...orphan, replacement.key, oldJob.key, portrait.key, portrait.posterKey])
    await absent(key)
  assert.equal((await fetch(url)).status, 404)
  console.log(
    'PASS  In-flight replacement and deletion ignore obsolete results and remove both files',
  )
} finally {
  await api.close()
  storage.close()
  rmSync(dir, { recursive: true, force: true })
}
