import { setTimeout as delay } from 'node:timers/promises'
import { deleteApp } from 'firebase-admin/app'
import { openLocalFirebase } from './auth.mjs'
import { localStorage } from './storage.mjs'
import { processNext, indexOriginals } from './video-jobs.mjs'
import { uploads } from './uploads.mjs'

const { app, db } = openLocalFirebase()
const storage = localStorage()
const { sweep } = uploads(db, storage)
// A completion signal wakes this process promptly. A slower fallback query
// recovers missed notifications, due retries and expired leases.
let stop = false,
  notified = false,
  wake
function signal() {
  notified = true
  wake?.()
}
process.on('message', (message) => {
  if (message === 'queued') signal()
})
for (const event of ['SIGINT', 'SIGTERM', 'disconnect'])
  process.once(event, () => {
    stop = true
    signal()
  })
async function waitForWork() {
  if (notified || stop) return
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 15000)
    wake = () => {
      clearTimeout(timer)
      resolve()
    }
  })
  wake = null
}
let indexed = false
try {
  console.log('Local video worker started.')
  while (!stop) {
    try {
      if (!indexed) {
        await indexOriginals(db)
        indexed = true
      }
      notified = false
      const state = await processNext(db, storage)
      if (state) {
        console.log('Local video job:', state)
        await sweep()
      } else await waitForWork()
    } catch (e) {
      console.warn('Video worker waiting for local services.', e.code || e.name)
      await delay(5000)
    }
  }
} finally {
  storage.close()
  await deleteApp(app)
}
