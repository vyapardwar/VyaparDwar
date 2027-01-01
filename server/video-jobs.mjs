import { randomUUID } from 'node:crypto'
import { FieldPath } from 'firebase-admin/firestore'
import { transcode } from './transcode.mjs'

const lease = 30 * 60_000
const maxAttempts = 3
const source = (s) => s.kind === 'video' && ['uploaded', 'processing'].includes(s.status)

// Keep the job and the original in the same server-only session. Every edit
// (including photo uploads) recalculates the two independent work indexes.
export function storeSession(tx, ref, owner, created, slots) {
  const expiry = slots.filter((s) => s.status === 'pending').map((s) => s.expiresAt)
  const video = slots.find(source)
  tx.set(ref, {
    owner,
    created,
    slots,
    ...(expiry.length ? { nextCleanup: Math.min(...expiry) } : {}),
    ...(video ? { nextVideo: video.due ?? 0 } : {}),
  })
}

export function trash(tx, db, slot, after = Date.now()) {
  for (const key of [slot.key, slot.posterKey].filter(Boolean)) {
    tx.set(db.collection('mediaTrash').doc(), { key, uploadId: slot.uploadId || null, after })
  }
}

// One startup pass for local Step 3 uploads which predate the nextVideo index.
export async function indexOriginals(db) {
  const page = db.collection('mediaSessions').orderBy(FieldPath.documentId()).limit(100)
  let cursor
  for (;;) {
    const { docs } = await (cursor ? page.startAfter(cursor) : page).get()
    for (const doc of docs) {
      if (doc.get('nextVideo') != null || !doc.get('slots')?.some(source)) continue
      await db.runTransaction(async (tx) => {
        const record = (await tx.get(doc.ref)).data()
        if (record && record.nextVideo == null && record.slots.some(source))
          storeSession(tx, doc.ref, record.owner, record.created, record.slots)
      })
    }
    if (docs.length < 100) return
    cursor = docs.at(-1)
  }
}

function outputs(id, token) {
  const base = 'ready/' + id + '/' + token
  return { key: base + '.mp4', posterKey: base + '.jpg' }
}
function guards(db, id, token) {
  return Object.values(outputs(id, token)).map((key, i) => ({
    key,
    ref: db.collection('mediaTrash').doc(token + '-' + i),
  }))
}
function valid(data, listing) {
  return (
    data &&
    listing.get('mediaManaged') &&
    data.owner === listing.get('owner') &&
    data.created.isEqual(listing.createTime)
  )
}

async function claim(db, ref) {
  return db.runTransaction(async (tx) => {
    const [snap, listing] = await tx.getAll(ref, db.collection('listings').doc(ref.id))
    const data = snap.data()
    if (!data || data.nextVideo == null || data.nextVideo > Date.now()) return
    const slot = data.slots.find(source)
    if (!valid(data, listing) || !slot || !slot.key.startsWith('originals/' + ref.id + '/')) {
      const { nextVideo, ...rest } = data
      tx.set(ref, rest)
      return
    }
    if ((slot.attempts || 0) >= maxAttempts) {
      slot.status = 'failed'
      delete slot.token
      delete slot.due
      storeSession(tx, ref, data.owner, data.created, data.slots)
      return
    }
    const token = randomUUID()
    Object.assign(slot, {
      status: 'processing',
      token,
      due: Date.now() + lease,
      attempts: (slot.attempts || 0) + 1,
    })
    storeSession(tx, ref, data.owner, data.created, data.slots)
    // Reserve cleanup before writing either output. A killed process leaves
    // these in place. No other attempt can ever reuse these keys.
    for (const { key, ref: guard } of guards(db, ref.id, token))
      tx.create(guard, { key, uploadId: null, after: slot.due + lease })
    return { ...slot, dest: outputs(ref.id, token) }
  })
}

async function finish(db, ref, job, success) {
  return db.runTransaction(async (tx) => {
    const pending = guards(db, ref.id, job.token)
    const [snap, listing, ...markers] = await tx.getAll(
      ref,
      db.collection('listings').doc(ref.id),
      ...pending.map((x) => x.ref),
    )
    const data = snap.data()
    const slot = data?.slots.find(
      (s) => s.slotId === job.slotId && s.token === job.token && s.key === job.key,
    )
    // A transaction retry after a lost commit acknowledgement must never
    // schedule deletion of a ready MP4.
    if (data?.slots.some((s) => s.key === job.dest.key)) return 'ready'
    const current = slot && valid(data, listing) && slot.due > Date.now()
    const publish = current && success && markers.every((m) => m.exists)
    for (const { key, ref: guard } of pending) {
      if (publish) tx.delete(guard)
      else tx.set(guard, { key, uploadId: null, after: Date.now() })
    }
    if (!current) return 'stale'
    delete slot.token
    delete slot.due
    if (publish) {
      // The same atomic commit switches readers to both outputs and makes
      // the original eligible for the existing retryable deletion sweep.
      trash(tx, db, slot)
      Object.assign(slot, job.dest, { status: 'ready' })
      delete slot.attempts
    } else if (slot.attempts < maxAttempts) {
      slot.status = 'uploaded'
      slot.due = Date.now() + 15_000 * slot.attempts
    } else slot.status = 'failed'
    storeSession(tx, ref, data.owner, data.created, data.slots)
    return slot.status
  })
}

export async function processNext(db, storage) {
  const result = await db
    .collection('mediaSessions')
    .where('nextVideo', '<=', Date.now())
    .limit(1)
    .get()
  if (result.empty) return null
  const ref = result.docs[0].ref
  const job = await claim(db, ref)
  if (!job) return 'skipped'
  let success = false
  try {
    await transcode(storage, job)
    success = true
  } catch (e) {
    console.warn('Video conversion failed. Original kept.', e.stage || e.code || e.name)
  }
  // If Firestore is unavailable, leave the lease and cleanup guards intact.
  return finish(db, ref, job, success)
}
