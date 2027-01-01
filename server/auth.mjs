import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { initializeApp } from 'firebase-admin/app'
import { bucketCors } from './media-config.mjs'

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// Unverified emulator ID tokens must never be accepted by a publicly deployed service.
export function openLocalFirebase() {
  const env = process.env
  if (
    env.FIREBASE_PROJECT_ID !== 'demo-vyapardwar' ||
    env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
    env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' ||
    env.NODE_ENV === 'production'
  )
    throw Error('This build requires both local Firebase emulators and demo-vyapardwar.')
  const [cors] = bucketCors(env.APP_ORIGINS?.split(','))
  if (
    cors.AllowedOrigins.some((x) => !['http://127.0.0.1:4173', 'http://localhost:4173'].includes(x))
  )
    throw Error('Only local website origins are allowed with emulators.')
  const app = initializeApp({ projectId: env.FIREBASE_PROJECT_ID })
  return { app, auth: getAuth(app), db: getFirestore(app), origins: cors.AllowedOrigins }
}

export async function verifiedUser(auth, header) {
  const token = /^Bearer ([^\s]+)$/.exec(header || '')?.[1]
  if (!token) throw new ApiError(401, 'Log in first.')
  let claims
  try {
    claims = await auth.verifyIdToken(token, true)
  } catch {
    throw new ApiError(401, 'Sign in again.')
  }
  if (claims.email_verified !== true) throw new ApiError(403, 'Verify your email first.')
  return claims.uid
}

export async function requireSeller(tx, db, uid) {
  const user = await tx.get(db.collection('users').doc(uid))
  if (user.data()?.role !== 'seller') throw new ApiError(403, 'A seller account is required.')
  return user.data()
}
