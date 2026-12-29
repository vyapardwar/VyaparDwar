// Local Firestore + Auth emulator integration checks. Never touches a real project.
import assert from 'node:assert/strict'
import { initializeApp, deleteApp } from 'firebase/app'
import {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  applyActionCode,
  reload,
} from 'firebase/auth'
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  updateDoc,
  setDoc,
  serverTimestamp,
  writeBatch,
  collection,
  getDocs,
} from 'firebase/firestore/lite'
import { initialListings } from './fixtures.mjs'
const projectId = 'demo-vyapardwar'
const base = 'http://127.0.0.1:9099'
const apps = []
const run = Date.now()
let checks = 0
async function denied(op) {
  await assert.rejects(op, (e) => e.code === 'permission-denied')
  checks++
}
async function member(id, role, verify = true) {
  const app = initializeApp({ projectId, apiKey: 'test-key' }, id)
  apps.push(app)
  const auth = getAuth(app)
  connectAuthEmulator(auth, base, { disableWarnings: true })
  const db = getFirestore(app)
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  if (!role) return { db }
  const email = id + run + '@example.com'
  const { user } = await createUserWithEmailAndPassword(auth, email, 'For-emulator-use-' + run)
  const ref = doc(db, 'users', user.uid)
  const profile = {
    name: 'Test Member',
    role,
    phone: '+919876543210',
    email,
    createdAt: serverTimestamp(),
    acceptedAt: serverTimestamp(),
    policyVersion: 1,
  }
  await denied(setDoc(ref, { ...profile, role: 'admin' }))
  await denied(setDoc(ref, { ...profile, phone: 'invalid' }))
  await setDoc(ref, profile)
  if (verify) {
    await sendEmailVerification(user)
    const { oobCodes } = await (
      await fetch(base + '/emulator/v1/projects/' + projectId + '/oobCodes')
    ).json()
    await applyActionCode(auth, oobCodes.find((i) => i.email === email).oobCode)
    await reload(user)
    await user.getIdToken(true)
  }
  return { db, uid: user.uid, ref }
}
function writeListing(actor, id, status, price = '300000') {
  const batch = writeBatch(actor.db)
  const editedAt = serverTimestamp()
  const { mine, photos, id: ignored, ...listing } = initialListings[1]
  const cover = 'data:image/jpeg;base64,/9j/AA=='
  const data = Object.fromEntries(Object.entries(listing).map(([k, v]) => [k, String(v)]))
  batch.set(doc(actor.db, 'listings', id), {
    ...data,
    price,
    status,
    owner: actor.uid,
    cover,
    editedAt,
    updatedAt: editedAt,
  })
  batch.set(doc(actor.db, 'contacts', id), {
    name: 'Test shop',
    phone: '+919876543210',
    address: 'Private shop address',
    editedAt,
  })
  batch.set(doc(actor.db, 'albums', id), { photos: [cover], editedAt })
  return batch.commit()
}
try {
  const guest = await member('guest')
  const seller = await member('seller', 'seller')
  const other = await member('other', 'seller')
  const buyer = await member('buyer', 'buyer')
  const waiting = await member('waiting', 'buyer', false)
  const admin = await member('reviewer', 'buyer')
  const grant = await fetch(
    'http://127.0.0.1:8080/v1/projects/' +
      projectId +
      '/databases/(default)/documents/admins/' +
      admin.uid,
    {
      method: 'PATCH',
      headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { reviewer: { booleanValue: true } } }),
    },
  )
  assert.ok(grant.ok)
  await denied(getDoc(doc(buyer.db, 'users', seller.uid)))
  await denied(getDoc(doc(guest.db, 'users', seller.uid)))
  await denied(getDocs(collection(admin.db, 'users')))
  await denied(setDoc(doc(buyer.db, 'admins', buyer.uid), { reviewer: true }))
  await denied(updateDoc(buyer.ref, { role: 'seller' }))
  await denied(updateDoc(buyer.ref, { admin: true }))
  await denied(updateDoc(buyer.ref, { email: 'changed@example.com' }))
  const id = 'check' + run
  const read = (actor, col) => getDoc(doc(actor.db, col, id))
  const status = (actor, s) =>
    updateDoc(doc(actor.db, 'listings', id), { status: s, updatedAt: serverTimestamp() })
  await denied(writeListing(buyer, id, 'pending'))
  await denied(writeListing(seller, id, 'active'))
  await denied(writeListing(seller, id, 'pending', '3500001'))
  await writeListing(seller, id, 'draft')
  await denied(read(admin, 'listings'))
  await denied(read(admin, 'contacts'))
  await writeListing(seller, id, 'pending')
  await denied(read(buyer, 'contacts'))
  await denied(read(guest, 'listings'))
  await denied(read(other, 'albums'))
  await denied(status(seller, 'active'))
  await denied(status(other, 'active'))
  await status(admin, 'active')
  const publicListing = (await read(guest, 'listings')).data()
  assert.equal(publicListing.status, 'active')
  assert.ok(!('phone' in publicListing) && !('address' in publicListing))
  assert.ok((await read(buyer, 'contacts')).exists())
  await denied(read(guest, 'contacts'))
  await denied(read(waiting, 'contacts'))
  await denied(read(other, 'contacts'))
  await denied(
    updateDoc(doc(seller.db, 'contacts', id), {
      phone: '+919000000000',
      editedAt: serverTimestamp(),
    }),
  )
  await denied(updateDoc(doc(seller.db, 'listings', id), { title: 'Changed after approval' }))
  await denied(status(other, 'paused'))
  await status(seller, 'paused')
  await denied(read(buyer, 'contacts'))
  console.log(
    'Passed ' +
      checks +
      ' access-denial checks plus allowed seller, reviewer, public and buyer operations.',
  )
} finally {
  await Promise.all(apps.map(deleteApp))
}
