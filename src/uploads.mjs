import { mediaRequest } from './backend.mjs'

export const acceptedImages = ['image/jpeg', 'image/png', 'image/webp']
export const acceptedVideos = ['video/mp4', 'video/webm', 'video/quicktime']
export function prepareUploads(files, kind, replaceId) {
  return files.map((file) => {
    const video = kind === 'video'
    if (!(video ? acceptedVideos : acceptedImages).includes(file.type))
      throw Error(video ? 'Choose an MP4, MOV or WebM video.' : 'Choose JPEG, PNG or WebP photos.')
    if (!file.size || file.size > (video ? 1_000_000_000 : 10_000_000))
      throw Error(video ? 'Choose a video up to 1 GB.' : 'Each photo must be 10 MB or smaller.')
    return { file, kind, replaceId, requestId: crypto.randomUUID(), sent: new Set() }
  })
}

function put(url, contentType, body, signal, onProgress) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('Content-Type', contentType)
    xhr.timeout = 300000
    xhr.upload.onprogress = (e) => onProgress(e.loaded)
    const abort = () => xhr.abort()
    const error = () => reject(new TypeError('The file transfer was interrupted.'))
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.getResponseHeader('ETag')) resolve()
      else error()
    }
    xhr.onerror = xhr.ontimeout = error
    xhr.onabort = () => reject(new DOMException('Cancelled', 'AbortError'))
    xhr.onloadend = () => signal.removeEventListener('abort', abort)
    signal.addEventListener('abort', abort, { once: true })
    xhr.send(body)
  })
}
export const cancelUpload = async (job) => {
  if (job?.slot) return mediaRequest(job.path + 'cancel', { slotId: job.slot.slotId })
}
export async function transfer(job, draft, signal, report) {
  const { kind, file, replaceId, requestId, sent } = job
  job.path = 'listings/' + draft.id + '/'
  let label = 'Preparing upload'
  let percent = 0
  const show = (message) => report({ label: message, percent, kind })
  async function retry(action) {
    for (let n = 0; ; n++) {
      signal.throwIfAborted()
      try {
        return await action(n)
      } catch (e) {
        if (signal.aborted || n >= 2 || (e.status && e.status < 500)) throw e
        show('Connection interrupted. Retrying ' + (n + 1) + ' of 2…')
        await new Promise((resolve) => setTimeout(resolve, 600 * 2 ** n))
      }
    }
  }
  const request = (op, data) => mediaRequest(job.path + op, data, signal)
  show(label)
  job.slot ??= await retry(() =>
    request('reservations', {
      kind,
      bytes: file.size,
      contentType: file.type,
      requestId,
      replaceId,
    }),
  )
  const { slotId, mode, partBytes } = job.slot
  const multi = mode === 'multipart'
  const width = multi ? partBytes : file.size
  const total = Math.ceil(file.size / width)
  const bytes = (n) => Math.min(width, file.size - width * (n - 1))
  const uploading = new Map()
  function progress(n, value) {
    uploading.set(n, value)
    const sum =
      Array.from(sent).reduce((count, p) => count + bytes(p), 0) +
      [...uploading.values()].reduce((a, b) => a + b, 0)
    percent = Math.min(99, Math.floor((sum / file.size) * 100))
    show(label)
  }
  // Three parallel parts cap memory use and keep retries local to failed chunks.
  for (let start = 1; start <= total; start += 3) {
    const parts = [start, start + 1, start + 2].filter((n) => n <= total && !sent.has(n))
    if (!parts.length) continue
    label = multi
      ? 'Uploading video · ' + sent.size + ' of ' + total + ' parts'
      : 'Uploading ' + (kind === 'image' ? 'photo' : 'video')
    let links
    if (multi) links = (await retry(() => request('sign', { slotId, parts }))).urls
    const work = parts.map(async (n, i) => {
      const block = multi ? file.slice((n - 1) * width, n * width) : file
      await retry(async (attempt) => {
        let url
        if (multi)
          url = attempt ? (await request('sign', { slotId, parts: [n] })).urls[0] : links[i]
        else
          url = attempt || job.used ? (await request('sign', { slotId })).putUrl : job.slot.putUrl
        job.used = true
        await put(url, multi ? 'application/octet-stream' : file.type, block, signal, (v) =>
          progress(n, v),
        )
      })
      uploading.delete(n)
      sent.add(n)
      if (multi) label = 'Uploading video · ' + sent.size + ' of ' + total + ' parts'
      progress(n, 0)
      uploading.delete(n)
    })
    const failed = (await Promise.allSettled(work)).find((r) => r.status === 'rejected')
    if (failed) throw failed.reason
  }
  percent = 100
  show(kind === 'image' ? 'Checking photo…' : 'Checking video format and duration…')
  return retry(() => request('complete', { slotId }))
}
