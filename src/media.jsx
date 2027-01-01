import { useState, useEffect, useRef } from 'react'
import { Images, ChevronLeft, ChevronRight } from 'lucide-react'
import { Modal, useApp } from './ui.jsx'
import { loadReel, videoState } from './backend.mjs'

// Watch only the current clip. Never replace unsaved form fields or the
// URL of a playing preview on each check. Stop polling on a terminal state.
export function useShopVideo(s, publicView = false, retryNumber = 0) {
  const [result, setResult] = useState(null)
  const enabled = Boolean(__MEDIA_API__ && s.mediaManaged && s.hasReel && s.id)
  const { id, videoId, videoStatus } = s
  const identity = [id, videoId, videoStatus, publicView, s.mediaVersion, retryNumber].join('/')
  useEffect(() => {
    setResult(null)
    if (!enabled || (!publicView && !['uploaded', 'processing'].includes(videoStatus))) return
    const control = new AbortController()
    let timer,
      delay = 2000
    async function check() {
      try {
        const data = await videoState(id, publicView, control.signal)
        if (control.signal.aborted || (!publicView && data?.id !== videoId)) return
        if (!data || !['processing', 'uploaded'].includes(data.status)) {
          setResult({ identity, ...(data || { status: 'unavailable' }) })
          return
        }
      } catch (error) {
        if (control.signal.aborted) return
        if (error.status === 401 || error.status === 403) return
      }
      timer = setTimeout(check, delay)
      delay = Math.min(delay * 1.5, 15000)
    }
    timer = setTimeout(check, publicView ? 0 : 1200)
    return () => {
      control.abort()
      clearTimeout(timer)
    }
  }, [enabled, identity, publicView, id, videoId, videoStatus])
  if (enabled && result?.identity === identity) return result
  return publicView
    ? { status: 'processing' }
    : { status: s.videoStatus, url: s.reel, poster: s.videoPoster }
}

export function Walkthrough({ file, id, poster, autoplay = false, paused = false }) {
  const [url, setUrl] = useState('')
  const [error, fail] = useState(false)
  const player = useRef()
  useEffect(() => {
    let active = true,
      source
    setUrl('')
    fail(false)
    if (typeof file === 'string') {
      setUrl(file)
      return
    }
    const task = file ? Promise.resolve(file) : loadReel(id)
    task
      .then((blob) => {
        if (active) {
          source = URL.createObjectURL(blob)
          setUrl(source)
        }
      })
      .catch(() => active && fail(true))
    return () => {
      active = false
      if (source) URL.revokeObjectURL(source)
    }
  }, [file, id])
  useEffect(() => {
    if (paused) player.current?.pause()
  }, [paused, url])
  if (error)
    return (
      <div className="clip-error" role="alert">
        Video unavailable. Check the photos or try another browser.
      </div>
    )
  return (
    <video
      className="walkthrough"
      ref={player}
      aria-label="Shop walkthrough"
      poster={poster}
      src={url || undefined}
      muted
      autoPlay={
        autoplay && !paused && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      }
      playsInline
      loop
      controls
      onError={() => url && fail(true)}
    />
  )
}

export function Showcase({ s }) {
  const { t } = useApp()
  const [shot, show] = useState(null)
  const start = useRef()
  const clip = useShopVideo(s, true)
  const playable = s.hasReel && (!s.mediaManaged || clip.status === 'ready')
  const move = (by) => show((n) => (n + by + s.photos.length) % s.photos.length)
  useEffect(() => {
    if (shot === null) return
    function key(e) {
      if (e.key === 'ArrowRight') move(1)
      if (e.key === 'ArrowLeft') move(-1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [shot, s.photos.length])
  return (
    <div className={'showcase ' + (playable ? 'with-reel' : '')}>
      {playable ? (
        <Walkthrough
          id={s.id}
          file={clip.url}
          poster={clip.poster || s.photos[0]}
          autoplay
          paused={shot !== null}
        />
      ) : (
        <button className="lead-photo" onClick={() => show(0)}>
          <img src={s.photos[0]} alt={s.title} />
        </button>
      )}
      <button className="photo-stack" onClick={() => show(0)} aria-label={t('Open photos')}>
        <div>
          {s.photos
            .slice()
            .reverse()
            .map((n, i) => (
              <img key={i} src={n} alt="" />
            ))}
        </div>
        <span>
          <Images size={18} />
          {s.photos.length} {t(s.photos.length === 1 ? 'photo' : 'photos')}
        </span>
      </button>
      {s.hasReel && s.mediaManaged && !playable && (
        <p className="fine wide" role="status">
          {clip.status === 'unavailable'
            ? 'Video unavailable. You can still view the photos.'
            : 'Video processing…'}
        </p>
      )}
      {shot !== null && (
        <Modal
          title={t('Shop photos') + ' · ' + (shot + 1) + ' / ' + s.photos.length}
          close={() => show(null)}
        >
          <div
            className="lightbox"
            onTouchStart={(e) => {
              start.current = e.touches[0].clientX
            }}
            onTouchEnd={(e) => {
              const dx = e.changedTouches[0].clientX - start.current
              if (Math.abs(dx) > 45) move(dx > 0 ? -1 : 1)
            }}
          >
            <img src={s.photos[shot]} alt={s.title + ' ' + (shot + 1)} />
            {s.photos.length > 1 && (
              <div className="spread">
                <button className="square" aria-label="Previous photo" onClick={() => move(-1)}>
                  <ChevronLeft />
                </button>
                <div className="thumbs">
                  {s.photos.map((n, i) => (
                    <button key={i} aria-pressed={shot === i} onClick={() => show(i)}>
                      <img src={n} alt={'Photo ' + (i + 1)} />
                    </button>
                  ))}
                </div>
                <button className="square" aria-label="Next photo" onClick={() => move(1)}>
                  <ChevronRight />
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
