import test from 'node:test'
import assert from 'node:assert/strict'
import { bucketCors, r2Config, storageConfig, mediaLimits } from '../server/media-config.mjs'

test('production CORS only contains the selected origins and required operations', () => {
  const [rule] = bucketCors(['https://shop.example.com'])
  assert.deepEqual(rule.AllowedOrigins, ['https://shop.example.com'])
  assert.deepEqual(rule.AllowedMethods, ['PUT', 'GET', 'HEAD'])
  assert(rule.ExposeHeaders.includes('ETag'))
  for (const bad of [
    '*',
    'https://*.example.com',
    'http://example.com',
    'https://example.com/path',
    'https://user:pass@example.com',
    'null',
  ]) {
    assert.throws(() => bucketCors([bad]))
  }
  assert.throws(() => bucketCors([]))
})

test('R2 settings reject incomplete credentials and untrusted endpoints', () => {
  const env = {
    R2_ACCOUNT_ID: 'a'.repeat(32),
    R2_BUCKET: 'vyapardwar-media-test',
    R2_ACCESS_KEY_ID: 'test-only',
    R2_SECRET_ACCESS_KEY: 'test-only',
  }
  const config = r2Config(env)
  assert.equal(config.endpoint, 'https://' + env.R2_ACCOUNT_ID + '.r2.cloudflarestorage.com')
  for (const name of Object.keys(env)) assert.throws(() => r2Config({ ...env, [name]: '' }))
  assert.throws(() => r2Config({ ...env, R2_ACCOUNT_ID: 'foreign.example/' }))
  assert.throws(() => r2Config({ ...env, R2_BUCKET: 'name/other' }))
})

test('each listing has a budget of eight images and one five-minute video', () => {
  const l = mediaLimits
  assert.deepEqual(
    [l.images, l.imageBytes, l.videos, l.videoSeconds, l.videoBytes],
    [8, 10_000_000, 1, 300, 1_000_000_000],
  )
  assert.equal(Math.ceil(l.videoBytes / l.partBytes), 60)
  assert(l.partBytes >= 5 * 1024 * 1024 && l.multipartFrom > l.partBytes)
})

test('switching storage uses only that provider’s credentials and endpoint', () => {
  const env = {
    MINIO_PORT: '9000',
    MINIO_BUCKET: 'vd-local',
    MINIO_ACCESS_KEY: 'local-test',
    MINIO_SECRET_KEY: 'local-value-for-unit-test',
    R2_BUCKET: 'vd-test',
    R2_ACCOUNT_ID: 'a'.repeat(32),
    R2_ACCESS_KEY_ID: 'cloud-test',
    R2_SECRET_ACCESS_KEY: 'cloud-value-for-unit-test',
  }
  const local = storageConfig({ ...env, STORAGE_PROVIDER: 'minio' })
  assert.equal(local.endpoint, 'http://127.0.0.1:9000')
  assert.equal(local.credentials.secretAccessKey, env.MINIO_SECRET_KEY)
  assert.equal(local.bucket, env.MINIO_BUCKET)
  const cloud = storageConfig({ ...env, STORAGE_PROVIDER: 'r2' })
  assert.equal(cloud.credentials.secretAccessKey, env.R2_SECRET_ACCESS_KEY)
  assert.equal(cloud.bucket, env.R2_BUCKET)
  assert.equal(cloud.region, 'auto')
  assert.throws(() => storageConfig(env))
  assert.throws(() =>
    storageConfig({ ...env, STORAGE_PROVIDER: 'minio', MINIO_PORT: '9000@remote.invalid' }),
  )
  assert.throws(() => storageConfig({ ...env, STORAGE_PROVIDER: 'r2', R2_SECRET_ACCESS_KEY: '' }))
})
