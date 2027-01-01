import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { connectStorage } from '../server/storage.mjs'
import { mediaLimits } from '../server/media-config.mjs'
const expected = process.argv.includes('--r2-test') ? 'r2' : 'minio'
if (expected === 'r2' && !process.env.R2_BUCKET?.endsWith('-test'))
  throw Error('Only use an isolated bucket with a -test suffix.')
const storage = connectStorage(process.env, expected)
const origin = process.env.APP_ORIGINS.split(',')[0]
const prefix = 'incoming/test/' + randomUUID()
const single = prefix + '/one'
const multi = prefix + '/two'
const failed = prefix + '/cancelled'
const contentType = 'application/octet-stream'
const check = (v, msg) => assert.ok(v, msg)
const request = (url, options) =>
  fetch(url, { redirect: 'error', signal: AbortSignal.timeout(90000), ...options })
async function upload(url, body, headers = {}) {
  const res = await request(url, {
    method: 'PUT',
    headers: { Origin: origin, 'Content-Type': contentType, ...headers },
    body,
  })
  if (!res.ok)
    throw Error(
      'Signed test upload failed with HTTP ' +
        res.status +
        ' ' +
        ((await res.text()).match(/<Code>([a-zA-Z]+)<.Code>/)?.[1] || ''),
    )
  assert.equal(res.headers.get('access-control-allow-origin'), origin)
  check(
    res.headers.get('access-control-expose-headers')?.toLowerCase().split(/[, ]+/).includes('etag'),
    'Browser cannot read the part ETag',
  )
  const tag = res.headers.get('etag')
  check(tag, 'Missing ETag')
  return tag
}
let open, cancelled
try {
  const data = Buffer.from('VyaparDwar disposable storage test')
  const url = await storage.putUrl(single, contentType, data.length)
  const headers = {
    Origin: origin,
    'Access-Control-Request-Method': 'PUT',
    'Access-Control-Request-Headers': 'content-type',
  }
  const pre = await request(url, { method: 'OPTIONS', headers })
  check(
    pre.ok && pre.headers.get('access-control-allow-origin') === origin,
    'Check bucket CORS for the test website',
  )
  const foreign = await request(url, {
    method: 'OPTIONS',
    headers: { ...headers, Origin: 'https://untrusted.invalid' },
  })
  check(
    !foreign.headers.get('access-control-allow-origin'),
    'Untrusted website allowed by storage CORS',
  )
  // The upload capability must be bound to the declared type and length on this provider.
  for (const [type, body] of [
    ['text/plain', data],
    [contentType, data.subarray(1)],
  ]) {
    const denied = await request(url, { method: 'PUT', headers: { 'Content-Type': type }, body })
    check([400, 403].includes(denied.status), 'Storage accepted mismatched signed upload metadata')
  }
  await upload(url, data, { 'Content-Type': contentType })
  const download = await storage.getUrl(single)
  const unsigned = await request(download.split('?')[0])
  check([401, 403, 404].includes(unsigned.status), 'The test bucket must be private')
  const read = await request(download, { headers: { Origin: origin } })
  assert.equal(read.headers.get('access-control-allow-origin'), origin)
  assert.deepEqual(Buffer.from(await read.arrayBuffer()), data)
  console.log('PASS  Restricted CORS, private bucket, signed PUT and GET, browser-readable ETags')
  const part = Buffer.alloc(mediaLimits.partBytes, 83)
  open = await storage.begin(multi, contentType)
  await upload(await storage.partUrl(multi, open, 1, part.length), part)
  const first = await upload(await storage.partUrl(multi, open, 1, part.length), part)
  const second = await upload(await storage.partUrl(multi, open, 2, data.length), data)
  await storage.finish(multi, open, [
    { PartNumber: 1, ETag: first },
    { PartNumber: 2, ETag: second },
  ])
  open = undefined
  assert.equal((await storage.head(multi)).ContentLength, part.length + data.length)
  const range = await request(await storage.getUrl(multi), {
    headers: { Origin: origin, Range: 'bytes=' + part.length + '-' },
  })
  assert.equal(range.status, 206)
  assert.deepEqual(Buffer.from(await range.arrayBuffer()), data)
  console.log('PASS  Multipart retry, ordered completion, verified byte length and ranged playback')
  cancelled = await storage.begin(failed, contentType)
  await upload(await storage.partUrl(failed, cancelled, 1, data.length), data)
  await storage.abort(failed, cancelled)
  cancelled = undefined
  await assert.rejects(storage.head(failed), (e) => e.$metadata?.httpStatusCode === 404)
  console.log('PASS  Aborted an unfinished multipart upload')
} finally {
  try {
    await Promise.all([
      open && storage.abort(multi, open),
      cancelled && storage.abort(failed, cancelled),
      storage.remove(single),
      storage.remove(multi),
    ])
    for (const key of [single, multi])
      await assert.rejects(storage.head(key), (e) => e.$metadata?.httpStatusCode === 404)
    console.log('PASS  Test files removed')
  } finally {
    storage.close()
  }
}
