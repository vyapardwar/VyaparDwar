import { readFileSync } from 'node:fs'

export const mediaLimits = Object.freeze({
  images: 8,
  videos: 1,
  imageBytes: 10_000_000,
  videoBytes: 1_000_000_000,
  videoSeconds: 300,
  multipartFrom: 64 * 1024 * 1024,
  partBytes: 16 * 1024 * 1024,
})

export function bucketCors(origins) {
  const policy = JSON.parse(readFileSync(new URL('./r2-cors.test.json', import.meta.url), 'utf8'))
  if (!origins?.length) throw Error('Provide one or more exact website origins.')
  for (const origin of origins) {
    let url
    try {
      url = new URL(origin)
    } catch {
      throw Error('An origin is invalid. Use a full website origin with no path.')
    }
    const local = ['http://127.0.0.1:4173', 'http://localhost:4173'].includes(origin)
    if (url.origin !== origin || origin.includes('*') || (!local && url.protocol !== 'https:')) {
      throw Error('Use an exact HTTPS origin or the local VyaparDwar test origin.')
    }
  }
  policy[0].AllowedOrigins = [...new Set(origins)]
  return policy
}

// Read only on the server. Never include credentials or presigned links in logs.
export function r2Config(env) {
  for (const name of ['R2_ACCOUNT_ID', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY']) {
    if (!env[name]?.trim()) throw Error('Missing ' + name)
  }
  if (!/^[a-f0-9]{32}$/.test(env.R2_ACCOUNT_ID)) throw Error('Invalid R2_ACCOUNT_ID')
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(env.R2_BUCKET)) throw Error('Invalid R2_BUCKET')
  return {
    bucket: env.R2_BUCKET,
    endpoint: 'https://' + env.R2_ACCOUNT_ID + '.r2.cloudflarestorage.com',
    region: 'auto',
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
  }
}

export function storageConfig(env) {
  if (env.STORAGE_PROVIDER === 'r2') return { provider: 'r2', ...r2Config(env) }
  if (env.STORAGE_PROVIDER !== 'minio') throw Error('Set STORAGE_PROVIDER to minio or r2')
  if (!/^[1-9]\d{3,4}$/.test(env.MINIO_PORT) || +env.MINIO_PORT > 65535 || +env.MINIO_PORT < 1024)
    throw Error('Invalid MINIO_PORT')
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(env.MINIO_BUCKET || ''))
    throw Error('Invalid MINIO_BUCKET')
  if (
    !/^[a-zA-Z0-9_-]{3,64}$/.test(env.MINIO_ACCESS_KEY || '') ||
    !/^[a-zA-Z0-9_-]{16,100}$/.test(env.MINIO_SECRET_KEY || '')
  )
    throw Error('Missing or invalid MinIO credentials. Run npm run media:init in a fresh copy.')
  return {
    provider: 'minio',
    bucket: env.MINIO_BUCKET,
    endpoint: 'http://127.0.0.1:' + env.MINIO_PORT,
    region: 'us-east-1',
    credentials: { accessKeyId: env.MINIO_ACCESS_KEY, secretAccessKey: env.MINIO_SECRET_KEY },
  }
}
