import { useRef, useState, useEffect } from 'react'
import { ImagePlus, Video, CheckCircle2 } from 'lucide-react'
import {
  acceptedImages,
  acceptedVideos,
  prepareUploads,
  transfer,
  cancelUpload,
} from './uploads.mjs'
import { privateMedia, mediaRequest } from './backend.mjs'
import { Walkthrough, useShopVideo } from './media.jsx'
import { useApp } from './ui.jsx'

export function UploadFields({ d, ensureDraft, update, busy, working, err, errors }) {
  const { t } = useApp()
  const [state, show] = useState(null)
  const task = useRef()
  const [retryNumber, setRetryNumber] = useState(0)
  const clip = useShopVideo(d, false, retryNumber)
  const locked = !['draft', 'returned'].includes(d.status)
  const setMedia = (data) => {
    update((old) => ({ ...old, ...privateMedia(data) }))
    errors((old) => ({ ...old, photos: '', reel: '' }))
  }
  useEffect(
    () => () => {
      const job = task.current
      if (!job) return
      task.current = null
      job.control.abort()
      cancelUpload(job.queue[0]).catch(() => {})
    },
    [],
  )
  async function cancel() {
    const job = task.current
    if (!job) return
    task.current = null
    job.control.abort()
    show({ kind: job.kind, label: 'Cancelling…' })
    try {
      const result = await cancelUpload(job.queue[0])
      if (result) setMedia(result)
      show(null)
    } catch {
      show({ kind: job.kind, error: 'Upload stopped. Unfinished parts will expire automatically.' })
    } finally {
      working(false)
    }
  }
  async function run(job) {
    const { queue, kind, control } = job
    working(true)
    show({ kind, label: 'Preparing upload…' })
    try {
      const draft = await ensureDraft()
      while (queue.length) {
        const result = await transfer(queue[0], draft, control.signal, (state) => {
          if (task.current === job)
            show({ ...state, count: job.total - queue.length + 1, total: job.total })
        })
        if (task.current !== job) return
        setMedia(result)
        queue.shift()
      }
      show(null)
      task.current = null
      working(false)
    } catch (e) {
      if (task.current !== job) return
      const retry = !e.status || e.status >= 500
      if (!retry) {
        await cancelUpload(queue[0]).catch(() => {})
        task.current = null
        working(false)
      }
      show({
        kind,
        error: e.status ? e.message : 'Transfer interrupted. Check your connection and retry.',
        retry,
      })
    }
  }
  function selected(event, kind) {
    const files = Array.from(event.target.files)
    event.target.value = ''
    if (!files.length || busy || task.current) return
    errors((old) => ({ ...old, photos: '', reel: '' }))
    try {
      if (kind === 'image' && d.photos.length + files.length > 8)
        throw Error('Choose up to 8 photos in total.')
      const queue = prepareUploads(files, kind, kind === 'video' ? d.videoId : undefined)
      const job = { queue, total: queue.length, control: new AbortController(), kind }
      task.current = job
      run(job)
    } catch (e) {
      show({ kind, error: e.message })
    }
  }
  async function remove(slotId, kind) {
    working(true)
    show({ kind, label: 'Removing…' })
    try {
      setMedia(await mediaRequest('listings/' + d.id + '/remove', { slotId }))
      show(null)
    } catch {
      show({ kind, error: 'Could not remove this file. Refresh and try again.' })
    } finally {
      working(false)
    }
  }
  async function retryVideo() {
    working(true)
    show({ kind: 'video', label: 'Restarting video processing…' })
    try {
      setMedia(await mediaRequest('listings/' + d.id + '/retry', { slotId: d.videoId }))
      // The same slot can be queued again with exactly the initial status.
      setRetryNumber((n) => n + 1)
      show(null)
    } catch {
      show({ kind: 'video', error: 'Could not restart processing. Refresh and try again.' })
    } finally {
      working(false)
    }
  }
  function progress(kind) {
    if (state?.kind !== kind) return null
    return (
      <div className="transfer-box">
        {state.error ? (
          <p role="alert">{state.error}</p>
        ) : (
          <div role="status">
            <span>
              {state.total > 1 ? 'Photo ' + state.count + ' of ' + state.total + ' · ' : ''}
              {state.label}
            </span>
            {state.percent != null && (
              <div className="transfer-meter">
                <progress aria-label="Upload progress" max="100" value={state.percent} />
                <b>{state.percent}%</b>
              </div>
            )}
          </div>
        )}
        {task.current && (
          <div className="transfer-actions">
            {state.retry && (
              <button type="button" className="text-link" onClick={() => run(task.current)}>
                Retry upload
              </button>
            )}
            <button type="button" className="text-link danger" onClick={cancel}>
              Cancel upload
            </button>
          </div>
        )}
      </div>
    )
  }
  const seconds = Math.ceil(d.videoSeconds || 0)
  const duration = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  return (
    <>
      {locked && (
        <p className="wide fine">
          Save as a draft and reopen it to change photos or video. This takes the listing offline
          for review.
        </p>
      )}
      <div className="wide field">
        <span>
          {t('Shop video')} · {t('Optional')}
        </span>
        {d.reel && (
          <>
            <Walkthrough file={clip.url} poster={clip.poster || d.photos[0]} />
            <div className="spread upload-saved">
              <span role="status" className={clip.status}>
                {clip.status === 'ready' && <CheckCircle2 size={17} />}
                {clip.status === 'ready'
                  ? 'Video ready'
                  : clip.status === 'failed'
                    ? 'Processing failed'
                    : 'Video processing…'}{' '}
                · {duration}
              </span>
              {!locked && (
                <button
                  type="button"
                  className="text-link danger"
                  disabled={busy}
                  onClick={() => remove(d.videoId, 'video')}
                >
                  {t('Remove video')}
                </button>
              )}
            </div>
            {clip.status === 'failed' ? (
              <div className="transfer-box">
                <p>Your original is saved. You can retry without uploading it again.</p>
                <button type="button" className="text-link" disabled={busy} onClick={retryVideo}>
                  Retry processing
                </button>
              </div>
            ) : (
              clip.status !== 'ready' && (
                <small>Upload complete. Processing continues if you leave this page.</small>
              )
            )}
          </>
        )}
        {!locked && (
          <label className="upload drop">
            <Video size={24} />
            {t(d.reel ? 'Replace video' : 'Add a walkthrough')}
            <input
              aria-label="Shop video"
              type="file"
              accept={acceptedVideos.join(',')}
              disabled={busy}
              onChange={(e) => selected(e, 'video')}
            />
          </label>
        )}
        {progress('video')}
        <small>
          MP4, MOV or WebM · Up to 5 minutes and 1 GB. Keep this tab open while uploading.
        </small>
      </div>
      <div className={'wide field ' + (err.photos ? 'error' : '')}>
        <span>
          {t('Shop photos')} · {d.photos.length} / 8
        </span>
        {!locked && d.photos.length < 8 && (
          <label className="upload drop">
            <ImagePlus size={23} />
            {t('Add photos')}
            <input
              aria-label="Shop photos"
              type="file"
              multiple
              accept={acceptedImages.join(',')}
              disabled={busy}
              onChange={(e) => selected(e, 'image')}
            />
          </label>
        )}
        {progress('image')}
        {err.photos && <small role="alert">{err.photos}</small>}
        <small>JPEG, PNG or WebP · Up to 10 MB each. The first photo is the cover.</small>
        <div className="thumbs upload-thumbs">
          {d.photos.map((url, i) => (
            <button
              key={d.photoIds[i]}
              type="button"
              disabled={busy || locked}
              aria-label={'Remove photo ' + (i + 1)}
              onClick={() => remove(d.photoIds[i], 'image')}
            >
              <img alt={'Selected photo ' + (i + 1)} src={url} />
              {!locked && <span className="thumb-remove">×</span>}
            </button>
          ))}
        </div>
        <small>
          Uploads are saved to your draft. Use Save draft to keep changes to the other fields.
        </small>
      </div>
    </>
  )
}
