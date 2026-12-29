// Explicit opt-in check against the real project. No user, email or write is created.
import assert from 'node:assert/strict'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, validatePassword } from 'firebase/auth'
import {
  getFirestore,
  getDocs,
  getDoc,
  doc,
  collection,
  query,
  where,
  orderBy,
  limit,
  setLogLevel,
} from 'firebase/firestore/lite'
import config from '../firebase.client.json' with { type: 'json' }
setLogLevel('silent')
const app = initializeApp(config)
try {
  const db = getFirestore(app)
  const auth = getAuth(app)
  const [latest, policy] = await Promise.all([
    getDocs(
      query(
        collection(db, 'listings'),
        where('status', '==', 'active'),
        orderBy('updatedAt', 'desc'),
        limit(4),
      ),
    ),
    validatePassword(auth, 'synthetic'),
    assert.rejects(getDoc(doc(db, 'listings', 'verifyEmptyBookmark1')), {
      code: 'permission-denied',
    }),
    assert.rejects(getDoc(doc(db, 'users', 'privacy-check-does-not-exist')), {
      code: 'permission-denied',
    }),
  ])
  assert.ok(latest.size <= 4 && latest.docs.every((record) => record.data().status === 'active'))
  assert.equal(policy.passwordPolicy.customStrengthOptions.minPasswordLength, 10)
  assert.equal(policy.isValid, false)
  console.log(
    'PASS · ' +
      config.projectId +
      ' · public query returned ' +
      latest.size +
      ' active listings, unavailable bookmark protected, private profile read denied, 10-character password minimum verified.',
  )
} finally {
  await deleteApp(app)
}
