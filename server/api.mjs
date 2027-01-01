import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { deleteApp } from 'firebase-admin/app'
import { ApiError, openLocalFirebase, verifiedUser } from './auth.mjs'
import { createDraft } from './listings.mjs'
import { uploads } from './uploads.mjs'
import { localStorage } from './storage.mjs'

async function jsonBody(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new ApiError(415, 'Send JSON metadata only.')
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > 2048) throw new ApiError(413, 'Metadata too large.')
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new ApiError(400, 'Invalid JSON.')
  }
}

export function localApi() {
  const storage = localStorage()
  const { app, auth, db, origins } = openLocalFirebase()
  const media = uploads(db, storage)
  const cleanup = () =>
    media.sweep().catch(() => console.warn('Cleanup deferred until the next sweep.'))
  const timer = setInterval(cleanup, 60_000)
  timer.unref()
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Vary', 'Origin')
    const respond = (status, data) => res.writeHead(status).end(JSON.stringify(data))
    try {
      const origin = req.headers.origin
      if (origin) {
        if (!origins.includes(origin)) throw new ApiError(403, 'Website origin rejected.')
        res.setHeader('Access-Control-Allow-Origin', origin)
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST')
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
      }
      if (req.method === 'OPTIONS') return res.writeHead(204).end()
      if (req.method === 'GET') {
        const video = /^\/v1\/listings\/([A-Za-z0-9_-]{1,100})\/video$/.exec(req.url)
        if (video) return respond(200, await media.publicVideo(video[1]))
        const photo = /^\/v1\/listings\/([A-Za-z0-9_-]{1,100})\/photos\/([a-f0-9-]{36}\.jpg)$/.exec(
          req.url,
        )
        if (!photo) throw new ApiError(404, 'Unknown photo.')
        const location = await media.publicPhoto(photo[1], photo[2])
        return res.writeHead(302, { Location: location }).end()
      }
      if (req.method !== 'POST') throw new ApiError(405, 'Use POST.')
      const uid = await verifiedUser(auth, req.headers.authorization)
      const body = await jsonBody(req)
      if (req.url === '/v1/drafts') return respond(201, await createDraft(db, uid, body))
      const match =
        /^\/v1\/listings\/([A-Za-z0-9_-]{1,100})\/(reservations|sign|complete|cancel|remove|media|retry|delete)$/.exec(
          req.url,
        )
      if (!match) throw new ApiError(404, 'Unknown route.')
      if (!body || typeof body !== 'object' || Array.isArray(body))
        throw new ApiError(400, 'Invalid request.')
      const [, id, op] = match
      if (op === 'reservations') return respond(201, await media.reserve(uid, id, body))
      if (op === 'media')
        return respond(200, await media.read(uid, id, body.coverOnly, body.videoOnly))
      if (op === 'sign') return respond(200, await media.sign(uid, id, body.slotId, body))
      try {
        if (op === 'complete' || op === 'retry') {
          const result = await media[op](uid, id, body.slotId)
          respond(200, result)
          if (result.video?.status === 'uploaded') server.emit('videoQueued')
          return
        }
        if (op === 'delete') return respond(200, await media.destroy(uid, id, body))
        return respond(200, await media.remove(uid, id, body.slotId, op === 'cancel'))
      } finally {
        void cleanup()
      }
    } catch (e) {
      if (e instanceof ApiError) respond(e.status, { error: e.message })
      else {
        console.error('Media request failed', e.code || e.name)
        respond(500, { error: 'Cannot prepare this upload. Check the local services.' })
      }
    }
  })
  return {
    server,
    db,
    sweep: media.sweep,
    async close() {
      clearInterval(timer)
      if (server.listening) await new Promise((resolve) => server.close(resolve))
      await cleanup()
      storage.close()
      await deleteApp(app)
    },
  }
}

export function startApi() {
  const port = Number(process.env.MEDIA_API_PORT)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid MEDIA_API_PORT')
  const api = localApi()
  api.server.listen(port, '127.0.0.1', () =>
    console.log('Local media API on 127.0.0.1 port ' + port),
  )
  return api
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) startApi()
