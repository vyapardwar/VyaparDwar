import { randomUUID } from 'node:crypto'
import { ApiError, requireSeller } from './auth.mjs'
import { mediaLimits as limits } from './media-config.mjs'
import { validateMetadata } from './listings.mjs'
import { storeSession, trash } from './video-jobs.mjs'
import { inspectUpload } from './inspect.mjs'

const hour = 3600_000
const pending = (s) => s.status === 'pending'
const requireSlot = (slots, id) => {
  const slot = slots.find((s) => s.slotId === id)
  if (!slot) throw new ApiError(404, 'Upload no longer available. Select the file again.')
  return slot
}
const checkLive = (s) => {
  if (!pending(s) || s.expiresAt <= Date.now())
    throw new ApiError(409, 'Upload expired. Select the file again.')
}
const missing = (e) => e.$metadata?.httpStatusCode === 404
const prefix = (kind, id) => (kind === 'image' ? 'ready/' : 'originals/') + id + '/'
const partCount = (s) => Math.ceil(s.bytes / limits.partBytes)
const partSize = (s, n) => Math.min(limits.partBytes, s.bytes - (n - 1) * limits.partBytes)

async function purge(storage, item) {
  if (item.uploadId) {
    try {
      await storage.abort(item.key, item.uploadId)
    } catch (e) {
      if (!missing(e)) throw e
    }
  }
  await storage.remove(item.key)
}

export function uploads(db, storage) {
  function edit(uid, id, fn, allowLocked = false) {
    return db.runTransaction(async (tx) => {
      await requireSeller(tx, db, uid)
      const ref = db.collection('listings').doc(id)
      const session = db.collection('mediaSessions').doc(id)
      const [listing, record] = await tx.getAll(ref, session)
      const d = listing.data()
      if (!d || d.owner !== uid) throw new ApiError(403, 'This listing is unavailable.')
      if (!d.mediaManaged || (!allowLocked && !['draft', 'returned'].includes(d.status)))
        throw new ApiError(409, 'Save this listing as a private draft before editing media.')
      const data = record.data()
      const slots =
        data?.owner === uid && data.created?.isEqual(listing.createTime) ? data.slots : []
      const save = (next, commit = false) => {
        storeSession(tx, session, uid, listing.createTime, next)
        if (!commit) return
        const photos = next.filter((s) => !pending(s) && s.kind === 'image').map((s) => s.key)
        const hasReel = next.some((s) => !pending(s) && s.kind === 'video')
        tx.update(ref, { cover: photos[0] || '', hasReel, mediaVersion: d.mediaVersion + 1 })
        tx.update(db.collection('albums').doc(id), { photos })
      }
      return fn({ tx, slots, save, ref, session, d })
    })
  }

  async function reserve(uid, id, body) {
    const { requestId = randomUUID(), replaceId, ...metadata } = body || {}
    validateMetadata(metadata)
    if (typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(requestId))
      throw new ApiError(400, 'Invalid request ID.')
    const { kind, contentType, bytes } = metadata
    const slot = await edit(uid, id, ({ slots, save, tx }) => {
      const previous = slots.find((s) => s.requestId === requestId)
      if (previous) {
        checkLive(previous)
        if (
          previous.bytes !== bytes ||
          previous.contentType !== contentType ||
          previous.replaceId !== replaceId
        )
          throw new ApiError(409, 'This upload request changed.')
        return previous
      }
      const active = slots.filter((s) => !pending(s) || s.expiresAt > Date.now())
      for (const s of slots) if (!active.includes(s)) trash(tx, db, s)
      if (replaceId) {
        const old = requireSlot(active, replaceId)
        if (
          kind !== 'video' ||
          old.kind !== 'video' ||
          pending(old) ||
          active.some((s) => s.replaceId === replaceId)
        )
          throw new ApiError(409, 'Video replacement already in progress.')
      } else if (
        active.filter((s) => s.kind === kind).length >=
        (kind === 'image' ? limits.images : limits.videos)
      ) {
        throw new ApiError(409, 'No remaining slots for this file type.')
      }
      const slotId = randomUUID()
      const mode = kind === 'video' && bytes >= limits.multipartFrom ? 'multipart' : 'single'
      const slot = {
        slotId,
        requestId,
        kind,
        key: 'incoming/' + id + '/' + slotId,
        mode,
        contentType,
        bytes,
        status: 'pending',
        expiresAt: Date.now() + hour,
        ...(replaceId ? { replaceId } : {}),
      }
      save([...active, slot])
      return slot
    })
    return {
      slotId: slot.slotId,
      mode: slot.mode,
      expiresAt: slot.expiresAt,
      partBytes: limits.partBytes,
      ...(slot.mode === 'single'
        ? { putUrl: await storage.putUrl(slot.key, slot.contentType, bytes), putExpiresIn: 300 }
        : {}),
    }
  }

  async function sign(uid, id, slotId, { parts }) {
    let slot = await edit(uid, id, ({ slots }) => requireSlot(slots, slotId))
    checkLive(slot)
    if (slot.mode === 'single')
      return { putUrl: await storage.putUrl(slot.key, slot.contentType, slot.bytes) }
    if (
      !Array.isArray(parts) ||
      !parts.length ||
      parts.length > 6 ||
      parts.some((n) => !Number.isInteger(n) || n < 1 || n > partCount(slot))
    )
      throw new ApiError(400, 'Invalid part numbers.')
    if (!slot.uploadId) {
      const created = await storage.begin(slot.key, slot.contentType)
      try {
        slot = await edit(uid, id, ({ slots, save }) => {
          const s = requireSlot(slots, slotId)
          checkLive(s)
          if (!s.uploadId) {
            s.uploadId = created
            save(slots)
          }
          return s
        })
      } finally {
        if (slot.uploadId !== created) await storage.abort(slot.key, created)
      }
    }
    return {
      urls: await Promise.all(
        parts.map((n) => storage.partUrl(slot.key, slot.uploadId, n, partSize(slot, n))),
      ),
    }
  }

  async function read(uid, id, onlyCover = false, onlyVideo = false) {
    const listing = await db.collection('listings').doc(id).get()
    const d = listing.data()
    if (
      !d?.mediaManaged ||
      (d.owner !== uid &&
        (d.status === 'draft' || !(await db.collection('admins').doc(uid).get()).exists))
    )
      throw new ApiError(403, 'This listing is private.')
    const session = (await db.collection('mediaSessions').doc(id).get()).data()
    const assets = session?.created?.isEqual(listing.createTime)
      ? session.slots.filter((s) => !pending(s))
      : []
    const photos = onlyVideo ? [] : assets.filter((s) => s.kind === 'image')
    const video = !onlyCover && assets.find((s) => s.kind === 'video')
    return {
      mediaVersion: d.mediaVersion,
      photos: await Promise.all(
        (onlyCover ? photos.slice(0, 1) : photos).map(async (s) => ({
          id: s.slotId,
          url: await storage.getUrl(s.key),
        })),
      ),
      video: video
        ? {
            id: video.slotId,
            url: await storage.getUrl(video.key),
            poster: video.posterKey ? await storage.getUrl(video.posterKey) : null,
            status: video.status,
            seconds: video.seconds,
          }
        : null,
    }
  }

  async function retry(uid, id, slotId) {
    await edit(
      uid,
      id,
      ({ slots, save }) => {
        const slot = requireSlot(slots, slotId)
        if (slot.kind !== 'video' || slot.status !== 'failed')
          throw new ApiError(409, 'Only failed videos can be retried.')
        slot.status = 'uploaded'
        delete slot.attempts
        save(slots)
      },
      true,
    )
    return read(uid, id)
  }

  async function publicVideo(id) {
    const [listing, record] = await db.getAll(
      db.collection('listings').doc(id),
      db.collection('mediaSessions').doc(id),
    )
    const data = record.data()
    if (
      !listing.get('mediaManaged') ||
      listing.get('status') !== 'active' ||
      !listing.get('hasReel') ||
      !data?.created?.isEqual(listing.createTime) ||
      data.owner !== listing.get('owner')
    )
      throw new ApiError(404, 'Video unavailable.')
    const video = data.slots.find((s) => s.kind === 'video' && !pending(s))
    if (!video || video.status === 'failed') return { status: 'unavailable' }
    if (
      video.status !== 'ready' ||
      !video.key.startsWith('ready/' + id + '/') ||
      !video.posterKey?.startsWith('ready/' + id + '/')
    )
      return { status: 'processing' }
    return {
      status: 'ready',
      url: await storage.getUrl(video.key),
      poster: await storage.getUrl(video.posterKey),
    }
  }

  async function joinParts(s) {
    if (!s.uploadId) throw new ApiError(409, 'Start uploading the video first.')
    try {
      const parts = await storage.listParts(s.key, s.uploadId)
      if (
        parts.length !== partCount(s) ||
        parts.some((p, i) => p.PartNumber !== i + 1 || p.Size !== partSize(s, i + 1) || !p.ETag)
      )
        throw new ApiError(409, 'Some video parts are incomplete. Retry the upload.')
      await storage.finish(
        s.key,
        s.uploadId,
        parts.map(({ PartNumber, ETag }) => ({ PartNumber, ETag })),
      )
    } catch (e) {
      // Completion may have succeeded even when its response was lost.
      if (!missing(e)) throw e
      await storage.head(s.key)
    }
  }

  async function complete(uid, id, slotId) {
    const slot = await edit(uid, id, ({ slots }) => requireSlot(slots, slotId))
    if (!pending(slot)) return read(uid, id)
    checkLive(slot)
    if (slot.mode === 'multipart') await joinParts(slot)
    const dest = prefix(slot.kind, id) + randomUUID() + (slot.kind === 'image' ? '.jpg' : '')
    // An interrupted request can leave a copied object behind. A successful
    // commit cancels this deletion even if its acknowledgement is lost.
    const guard = db.collection('mediaTrash').doc()
    await guard.create({ key: dest, uploadId: null, after: Date.now() + hour })
    let committed = false
    try {
      const meta = await inspectUpload(storage, slot, dest)
      committed = await edit(uid, id, ({ tx, slots, save }) => {
        const current = requireSlot(slots, slotId)
        if (!pending(current)) return false
        checkLive(current)
        if (current.replaceId) {
          const old = requireSlot(slots, current.replaceId)
          trash(tx, db, old)
        }
        tx.delete(guard)
        const asset = { slotId, kind: slot.kind, key: dest, ...meta }
        save(
          slots
            .filter((s) => s.slotId !== current.replaceId)
            .map((s) => (s.slotId === slotId ? asset : s)),
          true,
        )
        // A single PUT link can be reused until it expires. Sweep again after expiry.
        trash(tx, db, current)
        if (slot.mode === 'single') trash(tx, db, current, Date.now() + 6 * 60000)
        return true
      })
    } catch (e) {
      if (e.status === 422) await remove(uid, id, slotId, true)
      throw e
    } finally {
      if (!committed) await guard.update({ after: Date.now() }).catch(() => {})
    }
    return read(uid, id)
  }

  async function remove(uid, id, slotId, cancelOnly) {
    await edit(uid, id, ({ tx, slots, save }) => {
      const slot = slots.find((s) => s.slotId === slotId)
      if (!slot) return
      if (cancelOnly && !pending(slot)) return
      const discarded = slots.filter((s) => s === slot || s.replaceId === slotId)
      for (const s of discarded) {
        trash(tx, db, s)
        if (pending(s) && s.mode === 'single') trash(tx, db, s, Date.now() + 6 * 60000)
      }
      save(
        slots.filter((s) => !discarded.includes(s)),
        !pending(slot),
      )
    })
    return read(uid, id)
  }

  async function destroy(uid, id, body) {
    await edit(
      uid,
      id,
      ({ tx, slots, ref, session, d }) => {
        if (d.updatedAt.toMillis() !== body.updatedAt || d.mediaVersion !== body.mediaVersion)
          throw new ApiError(409, 'Listing changed. Refresh before deleting.')
        for (const s of slots) {
          trash(tx, db, s)
          if (pending(s) && s.mode === 'single') trash(tx, db, s, Date.now() + 6 * 60000)
        }
        for (const target of [
          ref,
          session,
          db.collection('albums').doc(id),
          db.collection('contacts').doc(id),
        ])
          tx.delete(target)
      },
      true,
    )
    return {}
  }
  async function publicPhoto(id, name) {
    const listing = (await db.collection('listings').doc(id).get()).data()
    if (listing?.status !== 'active' || !listing.mediaManaged)
      throw new ApiError(404, 'Photo unavailable.')
    const key = prefix('image', id) + name
    const album = (await db.collection('albums').doc(id).get()).data()
    if (!album?.photos.includes(key)) throw new ApiError(404, 'Photo unavailable.')
    return storage.getUrl(key)
  }

  let running
  async function clean() {
    const now = Date.now()
    const due = await db.collection('mediaSessions').where('nextCleanup', '<=', now).limit(25).get()
    for (const doc of due.docs) {
      await db.runTransaction(async (tx) => {
        const data = (await tx.get(doc.ref)).data()
        if (!data) return
        const keep = data.slots.filter((s) => !pending(s) || s.expiresAt > now)
        for (const s of data.slots) if (!keep.includes(s)) trash(tx, db, s)
        storeSession(tx, doc.ref, data.owner, data.created, keep)
      })
    }
    const jobs = await db.collection('mediaTrash').where('after', '<=', Date.now()).limit(50).get()
    for (const doc of jobs.docs) {
      try {
        await purge(storage, doc.data())
        await doc.ref.delete()
      } catch {
        console.warn('Media cleanup will be retried.')
      }
    }
  }
  let again = false
  function sweep() {
    if (running) {
      again = true
      return running
    }
    running = (async () => {
      try {
        do {
          again = false
          await clean()
        } while (again)
      } finally {
        running = null
      }
    })()
    return running
  }
  return { reserve, sign, complete, remove, read, destroy, publicPhoto, publicVideo, retry, sweep }
}
