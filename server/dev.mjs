import { fork } from 'node:child_process'
import { startApi } from './api.mjs'
if (!process.argv.includes('--emulators')) throw Error('Use npm run start:media for local tests.')
const api = startApi()
await import('../serve.mjs')
if (process.env.MEDIA_WORKER !== 'off') {
  const child = fork(new URL('./worker.mjs', import.meta.url), [], { execArgv: [] })
  api.server.on('videoQueued', () => {
    if (child.connected) child.send('queued', () => {})
  })
  let stopping = false
  child.on('exit', () => {
    if (!stopping) console.warn('Video worker stopped. Restart npm run start:media to resume.')
  })
  for (const event of ['SIGINT', 'SIGTERM'])
    process.once(event, async () => {
      if (stopping) return
      stopping = true
      if (child.connected) child.disconnect()
      console.log('Waiting for the current video job to finish…')
      if (child.exitCode === null && !child.signalCode)
        await new Promise((resolve) => child.once('exit', resolve))
      await api.close()
      process.exit(0)
    })
}
