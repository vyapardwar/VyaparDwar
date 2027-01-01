import { readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
const file = new URL('./.env', import.meta.url)
const config = readFileSync(new URL('./media.env.example', import.meta.url), 'utf8')
  .replace(/^MINIO_ACCESS_KEY=$/m, 'MINIO_ACCESS_KEY=vd' + randomBytes(8).toString('hex'))
  .replace(/^MINIO_SECRET_KEY=$/m, 'MINIO_SECRET_KEY=' + randomBytes(24).toString('hex'))
try {
  writeFileSync(file, config, { flag: 'wx', mode: 0o600 })
  console.log('Created private server/.env for local MinIO. No R2 credentials are required.')
} catch (e) {
  if (e.code !== 'EEXIST') throw e
  console.log('Kept existing server/.env. Compare it with server/media.env.example if upgrading.')
}
