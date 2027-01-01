import { FieldValue } from 'firebase-admin/firestore'
import { blank } from '../src/model.mjs'
import { mediaLimits as limits } from './media-config.mjs'
import { ApiError, requireSeller } from './auth.mjs'

function exactFields(body, names) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).length !== names.length ||
    !names.every((n) => Object.hasOwn(body, n))
  )
    throw new ApiError(400, 'Invalid request fields.')
}

export async function createDraft(db, uid, body) {
  exactFields(body, ['category'])
  if (typeof body.category !== 'string' || !/^([1-9]|1[0-4])$/.test(body.category))
    throw new ApiError(400, 'Choose a valid shop category.')
  const ref = db.collection('listings').doc()
  const { mine, photos, ...fields } = blank
  await db.runTransaction(async (tx) => {
    const seller = await requireSeller(tx, db, uid)
    const editedAt = FieldValue.serverTimestamp()
    tx.create(ref, {
      ...fields,
      category: body.category,
      owner: uid,
      cover: '',
      mediaManaged: true,
      mediaVersion: 0,
      hasReel: false,
      status: 'draft',
      editedAt,
      updatedAt: editedAt,
    })
    tx.create(db.collection('albums').doc(ref.id), { photos: [], editedAt })
    tx.create(db.collection('contacts').doc(ref.id), {
      name: seller.name,
      phone: seller.phone,
      address: '',
      portrait: '',
      editedAt,
    })
  })
  return { listingId: ref.id }
}

const formats = {
  image: ['image/jpeg', 'image/png', 'image/webp'],
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
}
export function validateMetadata(body) {
  exactFields(body, ['kind', 'contentType', 'bytes'])
  const { kind, contentType, bytes } = body
  if (!['image', 'video'].includes(kind) || !formats[kind].includes(contentType))
    throw new ApiError(415, 'Unsupported media format.')
  if (
    !Number.isSafeInteger(bytes) ||
    bytes < 1 ||
    bytes > (kind === 'video' ? limits.videoBytes : limits.imageBytes)
  )
    throw new ApiError(413, 'Invalid file size.')
}
