import { initializeApp } from 'firebase/app'
import {
  initializeAuth,
  browserLocalPersistence,
  indexedDBLocalPersistence,
  browserSessionPersistence,
  connectAuthEmulator,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendEmailVerification,
  sendPasswordResetEmail,
  reload,
  applyActionCode,
  verifyPasswordResetCode,
  confirmPasswordReset,
} from 'firebase/auth'
import {
  getFirestore,
  Bytes,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  collection,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  runTransaction,
} from 'firebase/firestore/lite'
import { blank } from './model.mjs'
import { validateProfile, indianMobile } from './validation.mjs'

let auth, db
export async function connect() {
  let config = __WEB_CONFIG__
  if (__LOCAL_TEST__) {
    if (location.hostname !== '127.0.0.1') throw Error('Local test only.')
    config = { apiKey: 'test-key', projectId: 'demo-vyapardwar', appId: 'test-app' }
  } else if (!config) {
    // Supplied by Firebase Hosting for the project serving the site.
    const response = await fetch('/__/firebase/init.json', { cache: 'no-store' })
    if (!response.ok) throw Error('Firebase web configuration unavailable.')
    config = await response.json()
  }
  if (!config?.apiKey || !config.projectId) throw Error('Firebase configuration is incomplete.')
  const app = initializeApp(config)
  auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
  })
  db = getFirestore(app)
  if (__LOCAL_TEST__) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }
  await auth.authStateReady()
}
// Wait for the profile commit and role check before rendering a new session.
let authenticating = false
export const watchUser = (fn) =>
  onAuthStateChanged(auth, (user) => {
    if (!authenticating) fn(user)
  })
export async function authenticate(fn) {
  authenticating = true
  try {
    return await fn()
  } finally {
    authenticating = false
  }
}
export const logout = () => signOut(auth)
export const current = () => auth.currentUser
export async function mediaRequest(path, body = {}, signal) {
  const token = await current().getIdToken()
  const response = await fetch(__MEDIA_API__ + '/v1/' + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
    signal,
  })
  const data = await response.json()
  if (!response.ok)
    throw Object.assign(new Error(data.error || 'Upload request failed.'), {
      status: response.status,
    })
  return data
}
export async function openMediaDraft(category) {
  const { listingId } = await mediaRequest('drafts', { category })
  const draft = await getDoc(doc(db, 'listings', listingId))
  if (!draft.exists() || draft.data().owner !== current().uid) throw Error('Draft unavailable.')
  return {
    id: draft.id,
    updatedAt: draft.data().updatedAt,
    mediaManaged: true,
    mediaVersion: draft.data().mediaVersion,
  }
}
export function privateMedia(data) {
  return {
    photos: data.photos.map((p) => p.url),
    photoIds: data.photos.map((p) => p.id),
    reel: data.video?.url || null,
    videoId: data.video?.id,
    videoStatus: data.video?.status,
    videoPoster: data.video?.poster,
    videoSeconds: data.video?.seconds,
    hasReel: !!data.video,
    mediaVersion: data.mediaVersion,
  }
}
function preview(id, photo) {
  return __MEDIA_API__ && photo?.startsWith('ready/')
    ? __MEDIA_API__ + '/v1/listings/' + id + '/photos/' + photo.split('/').at(-1)
    : photo
}
function userRef(user = auth.currentUser) {
  return doc(db, 'users', user.uid)
}
export async function session(user) {
  if (!user) return {}
  const [profile, admin, saved] = await Promise.all([
    getDoc(userRef(user)),
    user.emailVerified && getDoc(doc(db, 'admins', user.uid)),
    user.emailVerified && getDocs(collection(userRef(user), 'saved')),
  ])
  return {
    uid: user.uid,
    email: user.email,
    verified: user.emailVerified,
    profile: profile.data(),
    admin: !!admin && admin.exists(),
    saved: saved ? saved.docs.map((s) => s.id) : [],
  }
}
export async function createProfile(user, data, role) {
  const profile = validateProfile(data)
  if (!data.terms) throw Error('Accept the terms and privacy policy to continue.')
  await setDoc(userRef(user), {
    ...profile,
    email: user.email,
    role,
    policyVersion: 1,
    acceptedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  })
}
export const editProfile = (data) => updateDoc(userRef(), validateProfile(data))
export async function register(data, role) {
  const { user } = await createUserWithEmailAndPassword(auth, data.email.trim(), data.password)
  await createProfile(user, data, role)
}
export async function login(data, role) {
  const { user } = await signInWithEmailAndPassword(auth, data.email.trim(), data.password)
  let p
  try {
    p = (await getDoc(userRef(user))).data()
  } catch (e) {
    await logout()
    throw e
  }
  if (p && p.role !== role) {
    await logout()
    throw Error(
      'This email is registered as a ' +
        p.role +
        '. Select ' +
        (p.role === 'buyer' ? 'Buyer' : 'Seller') +
        ' to log in.',
    )
  }
  return !p ? 'complete' : user.emailVerified ? 'ready' : 'verify'
}
export async function checkVerification() {
  const user = current()
  if (!user) throw Error('Please log in again.')
  await reload(user)
  await user.getIdToken(true)
  if (!user.emailVerified) throw Error('Open the link in your verification email, then try again.')
}
function returnToSite() {
  // Use Firebase's default hosted action when visiting an unlisted deployment hostname.
  // Do not let a random preview hostname prevent recovery emails from being sent.
  const origin = location.origin
  const host = location.hostname
  if (__LOCAL_TEST__) return { url: origin + '/' }
  const id = auth.app.options.projectId
  const official = ['vyapardwar.vercel.app', id + '.web.app', id + '.firebaseapp.com']
  if (host === 'localhost' || (location.protocol === 'https:' && official.includes(host)))
    return { url: origin + '/' }
  return undefined
}
export const resend = () => sendEmailVerification(current(), returnToSite())
export async function resetLink(email) {
  try {
    await sendPasswordResetEmail(auth, email.trim(), returnToSite())
  } catch (e) {
    if (!['auth/user-not-found', 'auth/user-disabled'].includes(e.code)) throw e
  }
}
// Optional branded handler. The standard Firebase email handler works without any template changes.
export const checkReset = (code) => verifyPasswordResetCode(auth, code)
export async function resetPassword(code, password) {
  await confirmPasswordReset(auth, code, password)
  await logout()
}
export async function verifyEmail(code) {
  await applyActionCode(auth, code)
  if (current()) {
    await reload(current())
    await current().getIdToken(true)
  }
}
export async function saveFavorite(id, remove) {
  const ref = doc(userRef(), 'saved', id)
  if (remove) return deleteDoc(ref)
  return setDoc(ref, { createdAt: serverTimestamp() })
}
export async function activeListing(id) {
  if (!/^[a-zA-Z0-9]{20}$/.test(id || '')) return []
  try {
    const snap = await getDoc(doc(db, 'listings', id))
    const d = snap.data()
    return d?.status === 'active' ? [summary(snap)] : []
  } catch (e) {
    if (e.code === 'permission-denied') return []
    throw e
  }
}
function summary(item) {
  const d = item.data()
  return {
    ...d,
    id: item.id,
    photos: d.cover ? [preview(item.id, d.cover)] : [],
    mine: current()?.uid === d.owner,
  }
}
const newestFirst = (a, b) => b.updatedAt.toMillis() - a.updatedAt.toMillis()

// Only read live bookmarks. An empty list does not need a database request.
export async function bookmarkedListings(ids) {
  // A paused, deleted or rejected item must not break access to other saved items.
  const result = []
  for (let offset = 0; offset < ids.length; offset += 8) {
    const page = await Promise.all(ids.slice(offset, offset + 8).map(activeListing))
    result.push(...page.flat())
  }
  return result.sort(newestFirst)
}
export async function loadListings(scope = 'public', latest = false) {
  const ref = collection(db, 'listings')
  const filter =
    scope === 'desk'
      ? where('owner', '==', current().uid)
      : scope === 'admin'
        ? where('status', 'in', ['pending', 'active', 'paused', 'returned', 'removed', 'sold'])
        : where('status', '==', 'active')
  let snapshot
  try {
    snapshot = await getDocs(
      latest ? query(ref, filter, orderBy('updatedAt', 'desc'), limit(4)) : query(ref, filter),
    )
  } catch (e) {
    if (!latest || e.code !== 'failed-precondition') throw e
    // The first deployment can take a few minutes to finish indexing.
    snapshot = await getDocs(query(ref, filter))
  }
  const records = snapshot.docs.map(summary).sort(newestFirst)
  if (__MEDIA_API__ && (scope === 'desk' || scope === 'admin')) {
    await Promise.all(
      records
        .filter((s) => s.mediaManaged && s.cover)
        .map(async (s) => {
          const result = await mediaRequest('listings/' + s.id + '/media', { coverOnly: true })
          s.photos = result.photos.map((p) => p.url)
        }),
    )
  }
  return records
}
export async function loadContact(id) {
  const contact = (await getDoc(doc(db, 'contacts', id))).data()
  if (!contact) throw Error('Contact information is unavailable.')
  return {
    sellerName: contact.name,
    sellerPhone: contact.phone,
    address: contact.address,
    portrait: contact.portrait || '',
  }
}
export async function loadAlbum(id) {
  const album = (await getDoc(doc(db, 'albums', id))).data()
  if (!album) throw Error('Photos are unavailable.')
  return album.photos.map((n) => preview(id, n))
}
export async function videoState(id, publicView, signal) {
  const path = 'listings/' + id + '/'
  if (!publicView) return (await mediaRequest(path + 'media', { videoOnly: true }, signal)).video
  const response = await fetch(__MEDIA_API__ + '/v1/' + path + 'video', {
    signal,
    redirect: 'error',
  })
  if (response.status === 404) return { status: 'unavailable' }
  if (!response.ok) throw Error('Video status unavailable')
  return response.json()
}
export async function loadReel(id) {
  const clip = (await getDoc(doc(db, 'reels', id))).data()
  if (!clip) throw Error('The walkthrough is unavailable.')
  return new Blob([clip.data.toUint8Array()], { type: clip.mime })
}
export async function fullListing(listing) {
  if (__MEDIA_API__ && listing.mediaManaged) {
    const [assets, contact] = await Promise.all([
      mediaRequest('listings/' + listing.id + '/media'),
      loadContact(listing.id),
    ])
    return { ...listing, ...contact, ...privateMedia(assets) }
  }
  const [photos, details, reel] = await Promise.all([
    loadAlbum(listing.id),
    loadContact(listing.id),
    listing.hasReel ? loadReel(listing.id) : null,
  ])
  return { ...listing, ...details, photos, reel }
}
async function unchanged(tx, ref, item) {
  const snap = await tx.get(ref)
  if (
    !snap.exists() ||
    !snap.data().updatedAt.isEqual(item.updatedAt) ||
    (snap.data().mediaManaged && snap.data().mediaVersion !== item.mediaVersion)
  )
    throw Error('This listing changed. Refresh the page before continuing.')
}
export async function saveListing(item, status, cover) {
  const ref = item.id ? doc(db, 'listings', item.id) : doc(collection(db, 'listings'))
  const editable = Object.keys(blank).filter((k) => !['mine', 'status', 'photos'].includes(k))
  const fields = Object.fromEntries(editable.map((k) => [k, String(item[k] ?? '').trim()]))
  fields.sales = fields.annualRevenue ? String(Math.round(+fields.annualRevenue / 12)) : ''
  if (fields.category !== '14') fields.otherCategory = ''
  const clip = !item.mediaManaged &&
    item.reel && {
      mime: item.reel.type,
      data: Bytes.fromUint8Array(new Uint8Array(await item.reel.arrayBuffer())),
    }
  const editedAt = serverTimestamp()
  await runTransaction(db, async (tx) => {
    if (item.id) await unchanged(tx, ref, item)
    if (item.mediaManaged) {
      tx.update(ref, { ...fields, status, editedAt, updatedAt: editedAt })
    } else {
      if (clip) tx.set(doc(db, 'reels', ref.id), { ...clip, editedAt })
      else if (item.hasReel) tx.delete(doc(db, 'reels', ref.id))
      tx.set(ref, {
        ...fields,
        hasReel: !!clip,
        status,
        cover,
        owner: current().uid,
        editedAt,
        updatedAt: editedAt,
      })
      tx.set(doc(db, 'albums', ref.id), { photos: item.photos, editedAt })
    }
    tx.set(doc(db, 'contacts', ref.id), {
      name: item.sellerName.trim(),
      phone: indianMobile(item.sellerPhone) || item.sellerPhone.trim(),
      address: item.address.trim(),
      portrait: item.portrait || '',
      editedAt,
    })
  })
}
export async function changeListing(item, status) {
  if (__MEDIA_API__ && item.mediaManaged && status === 'delete') {
    return mediaRequest('listings/' + item.id + '/delete', {
      updatedAt: item.updatedAt.toMillis(),
      mediaVersion: item.mediaVersion,
    })
  }
  const ref = doc(db, 'listings', item.id)
  await runTransaction(db, async (tx) => {
    await unchanged(tx, ref, item)
    if (status === 'delete') {
      if (item.hasReel) tx.delete(doc(db, 'reels', item.id))
      tx.delete(doc(db, 'albums', item.id))
      tx.delete(doc(db, 'contacts', item.id))
      tx.delete(ref)
    } else tx.update(ref, { status, updatedAt: serverTimestamp() })
  })
}

export async function brokers(scope = 'public') {
  const rows = collection(db, 'brokers')
  const snapshot = await getDocs(
    scope === 'admin'
      ? rows
      : scope === 'featured'
        ? query(rows, where('status', '==', 'active'), where('featured', '==', true), limit(3))
        : query(rows, where('status', '==', 'active')),
  )
  return snapshot.docs
    .map((d) => ({ ...d.data(), id: d.id }))
    .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name))
}
export async function brokerCard() {
  return (await getDoc(doc(db, 'brokers', current().uid))).data()
}
export async function applyBroker(values) {
  await setDoc(doc(db, 'brokers', current().uid), {
    ...validateProfile(values),
    city: values.city.trim(),
    area: values.area.trim(),
    pin: values.pin.trim(),
    featured: false,
    status: 'pending',
    updatedAt: serverTimestamp(),
  })
}
export const removeBroker = () => deleteDoc(doc(db, 'brokers', current().uid))
export async function reviewBroker(broker, status, featured = false) {
  const ref = doc(db, 'brokers', broker.id)
  return runTransaction(db, async (tx) => {
    await unchanged(tx, ref, broker)
    tx.update(ref, { status, featured, updatedAt: serverTimestamp() })
  })
}
export async function requestHelp(message) {
  await setDoc(doc(db, 'support', current().uid), {
    message: message.trim(),
    email: current().email,
    updatedAt: serverTimestamp(),
  })
}
export async function inbox() {
  const entries = await getDocs(collection(db, 'support'))
  return entries.docs.map((d) => ({ ...d.data(), id: d.id })).sort(newestFirst)
}
export const resolveHelp = (item) =>
  runTransaction(db, async (tx) => {
    const ref = doc(db, 'support', item.id)
    const entry = await tx.get(ref)
    if (!entry.exists() || !entry.data().updatedAt.isEqual(item.updatedAt))
      throw Error('The request changed. Refresh before resolving.')
    tx.delete(ref)
  })
