import { useState, useEffect, useRef } from 'react'
import { Images, ChevronLeft, ChevronRight } from 'lucide-react'
import { Modal, useApp } from './ui.jsx'
import { loadReel } from './backend.mjs'

export function Walkthrough({ file, id, poster, autoplay = false, paused = false }) {
  const [url, setUrl] = useState('')
  const [error, fail] = useState(false)
  const player = useRef()
  useEffect(() => {
    let active = true,
      source
    setUrl('')
    fail(false)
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
    <div className={'showcase ' + (s.hasReel ? 'with-reel' : '')}>
      {s.hasReel ? (
        <Walkthrough id={s.id} poster={s.photos[0]} autoplay paused={shot !== null} />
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
