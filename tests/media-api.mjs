import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { getAuth } from 'firebase-admin/auth'
import { localApi } from '../server/api.mjs'
import { connectStorage } from '../server/storage.mjs'

const storage = connectStorage(process.env, 'minio')
const api = localApi()
const { server, db } = api
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port
const origin = 'http://127.0.0.1:4173'
async function account(role, verified = true) {
  const email = randomUUID() + '@example.com',
    password = randomUUID()
  const { uid } = await getAuth().createUser({ email, password, emailVerified: verified })
  await db
    .collection('users')
    .doc(uid)
    .set({ name: 'Media test', phone: '+919876543210', role, email })
  const result = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=test-key',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  )
  assert.equal(result.status, 200)
  return (await result.json()).idToken
}
async function request(token, path, body, from = origin) {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: {
      Origin: from,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(body),
  })
  return { status: res.status, data: await res.json() }
}
const created = async (token, path, body, status = 201) => {
  const res = await request(token, path, body)
  assert.equal(res.status, status, path + ' ' + (res.data.error || 'unexpected response'))
  return res.data
}
const draft = { category: '2' }
const image = { kind: 'image', contentType: 'image/jpeg', bytes: 10_000_000 }
const video = { kind: 'video', contentType: 'video/mp4', bytes: 1_000_000_000 }
try {
  const [seller, other, buyer, unverified] = await Promise.all([
    account('seller'),
    account('seller'),
    account('buyer'),
    account('seller', false),
  ])
  const start = '/v1/drafts'
  await created(null, start, draft, 401)
  await created('invalid', start, draft, 401)
  await created(buyer, start, draft, 403)
  await created(unverified, start, draft, 403)
  assert.equal((await request(seller, start, draft, 'https://untrusted.invalid')).status, 403)
  const fresh = await created(seller, start, draft)
  const root = '/v1/listings/' + fresh.listingId + '/'
  const record = db.collection('mediaSessions').doc(fresh.listingId)
  const listing = db.collection('listings').doc(fresh.listingId)
  const item = await created(seller, root + 'reservations', video)
  const sign = { slotId: item.slotId, parts: [1, 2] }
  for (const op of ['sign', 'complete', 'cancel', 'remove', 'media', 'retry', 'delete']) {
    await created(other, root + op, sign, 403)
    await created(buyer, root + op, sign, 403)
  }
  await created(seller, root + 'sign', { ...sign, parts: [0, 1] }, 400)
  await created(seller, root + 'sign', { ...sign, parts: [61] }, 400)
  await created(seller, root + 'sign', sign, 200)
  await created(seller, root + 'complete', sign, 409)
  const [abandoned] = (await record.get()).get('slots')
  assert.ok(abandoned.uploadId)
  await record.update({ slots: [{ ...abandoned, expiresAt: 1 }], nextCleanup: 1 })
  await api.sweep()
  await api.sweep()
  assert.equal((await record.get()).get('slots').length, 0)
  await assert.rejects(
    storage.listParts(abandoned.key, abandoned.uploadId),
    (e) => e.$metadata?.httpStatusCode === 404,
  )
  console.log(
    'PASS  Private multipart permissions, invalid part numbers and abandoned transfer cleanup',
  )
  const wrong = await created(seller, root + 'reservations', {
    kind: 'image',
    contentType: 'image/jpeg',
    bytes: 6,
  })
  let res = await fetch(wrong.putUrl, {
    method: 'PUT',
    body: Buffer.from('broken'),
    headers: { 'Content-Type': 'image/jpeg' },
  })
  assert.equal(res.status, 200)
  await created(seller, root + 'complete', { slotId: wrong.slotId }, 422)
  assert.equal((await record.get()).get('slots').length, 0)
  const valid = await (await import('node:fs/promises')).readFile('assets/shop-1.webp')
  const details = {
    kind: 'image',
    contentType: 'image/webp',
    bytes: valid.length,
    requestId: randomUUID(),
  }
  const first = await created(seller, root + 'reservations', details)
  const same = await created(seller, root + 'reservations', details)
  assert.equal(same.slotId, first.slotId)
  res = await fetch(first.putUrl, {
    method: 'PUT',
    body: valid,
    headers: { 'Content-Type': 'image/webp' },
  })
  assert.equal(res.status, 200)
  for (let i = 0; i < 2; i++) {
    const album = await created(seller, root + 'complete', { slotId: first.slotId }, 200)
    assert.equal(album.photos.length, 1)
  }
  const original = await listing.get()
  const keyName = original.get('cover')
  assert.ok(keyName.startsWith('ready/' + fresh.listingId + '/'))
  const photo = base + root + 'photos/' + keyName.split('/').at(-1)
  assert.equal((await fetch(photo)).status, 404)
  await listing.update({ status: 'active' })
  res = await fetch(photo)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('Content-Type'), 'image/jpeg')
  await listing.update({ status: 'paused' })
  assert.equal((await fetch(photo)).status, 404)
  await created(
    seller,
    root + 'delete',
    { updatedAt: original.get('updatedAt').toMillis(), mediaVersion: original.get('mediaVersion') },
    200,
  )
  await api.sweep()
  await api.sweep()
  await assert.rejects(storage.head(keyName), (e) => e.$metadata?.httpStatusCode === 404)
  console.log(
    'PASS  Spoofed image rejected, idempotent save, approved-only photos and deleted object cleanup',
  )
  const { listingId: id } = await created(seller, start, draft)
  const ref = db.collection('listings').doc(id)
  assert.equal((await ref.get()).get('status'), 'draft')
  const path = '/v1/listings/' + id + '/reservations'
  await created(other, path, image, 403)
  await created(buyer, path, image, 403)
  await created(seller, path, { ...image, key: 'incoming/override' }, 400)
  await created(seller, path, { ...image, contentType: 'image/svg+xml' }, 415)
  await created(seller, path, { ...image, bytes: image.bytes + 1 }, 413)
  await created(seller, path, { ...video, bytes: video.bytes + 1 }, 413)
  console.log('PASS  Verified seller, listing ownership, origin, declared types and sizes')
  const jpeg = Buffer.from([255, 216, 255, 217])
  const slot = await created(seller, path, { ...image, bytes: jpeg.length })
  assert.equal(slot.mode, 'single')
  const key = 'incoming/' + id + '/' + slot.slotId
  try {
    const put = (type, body) =>
      fetch(slot.putUrl, { method: 'PUT', headers: { 'Content-Type': type, Origin: origin }, body })
    assert.equal((await put('image/jpeg', jpeg)).status, 200)
    assert.equal((await storage.head(key)).ContentLength, jpeg.length)
    assert.equal((await put('image/png', jpeg)).status, 403)
    assert.equal((await put('image/jpeg', Buffer.alloc(10))).status, 403)
    assert.deepEqual((await db.collection('albums').doc(id).get()).get('photos'), [])
    console.log(
      'PASS  Private signed PUT enforces declared MIME and byte length. No auto-publication.',
    )
  } finally {
    await storage.remove(key)
  }
  for (let n = 0; n < 6; n++) await created(seller, path, image)
  for (const body of [image, video]) {
    const outcomes = await Promise.all([request(seller, path, body), request(seller, path, body)])
    assert.deepEqual(outcomes.map((r) => r.status).sort(), [201, 409])
    if (body === video) assert.equal(outcomes.find((r) => r.status === 201).data.mode, 'multipart')
  }
  const slots = (await db.collection('mediaSessions').doc(id).get()).get('slots')
  assert.equal(slots.length, 9)
  assert(!JSON.stringify(slots).includes('X-Amz-'))
  const url =
    'http://127.0.0.1:8080/v1/projects/demo-vyapardwar/databases/(default)/documents/mediaSessions/' +
    id
  for (const method of ['GET', 'PATCH']) {
    const response = await fetch(url, {
      method,
      headers: { Authorization: 'Bearer ' + seller, 'Content-Type': 'application/json' },
      ...(method === 'PATCH'
        ? { body: JSON.stringify({ fields: { slots: { arrayValue: { values: [] } } } }) }
        : {}),
    })
    assert.equal(response.status, 403)
  }
  console.log('PASS  Concurrent eighth photo and single video limits, private session rules')
  for (const status of ['pending', 'active', 'paused', 'sold', 'removed']) {
    await ref.update({ status })
    await created(seller, path, image, 409)
  }
  await ref.delete()
  await created(seller, path, image, 403)
  console.log('PASS  Locked and deleted listings rejected')
} finally {
  storage.close()
  await api.close()
}
