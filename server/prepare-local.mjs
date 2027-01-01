import { setTimeout as wait } from 'node:timers/promises'
import { connectStorage } from './storage.mjs'

const storage = connectStorage(process.env, 'minio')
try {
  for (let i = 0; i < 40; i++) {
    try {
      await storage.prepare()
      console.log('Private local MinIO bucket ready.')
      break
    } catch (e) {
      if (i === 39 || e.$metadata?.httpStatusCode === 403)
        throw Error(
          'Local MinIO unavailable. Check docker compose --env-file server/.env ps and the credentials in server/.env.',
        )
      await wait(750)
    }
  }
} finally {
  storage.close()
}
