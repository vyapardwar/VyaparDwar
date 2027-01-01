import { createContext, useContext, useRef, useEffect } from 'react'
import { ArrowLeft, Heart, MapPin, Video, X, Info } from 'lucide-react'
import { money, profit } from './model.mjs'
export const Context = createContext(null)
export const useApp = () => useContext(Context)
export const asset = (name) => 'assets/' + name
export const photo = (n) => n
export function Logo() {
  return (
    <a className="brand" href="#home" aria-label="VyaparDwar">
      <img width="38" height="38" src={asset('store.svg')} alt="" />
      Vyapar<span>Dwar</span>
    </a>
  )
}
export function Back({ to = 'home', children }) {
  const { t } = useApp()
  return (
    <a className="back inline-flex items-center gap-2" href={'#' + to}>
      <ArrowLeft size={18} />
      {children || t('Back')}
    </a>
  )
}
export function InfoBox({ children }) {
  return (
    <div className="note flex gap-3">
      <Info size={19} className="shrink-0" />
      <div>{children}</div>
    </div>
  )
}
export function Modal({ title, children, close }) {
  const ref = useRef()
  useEffect(() => {
    const modal = ref.current
    modal.showModal()
    return () => modal.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      aria-labelledby="modal-title"
    >
      <div className="dialog-pad">
        <div className="spread">
          <h2 id="modal-title">{title}</h2>
          <button className="square" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Save({ id }) {
  const { saved, toggle, t } = useApp()
  const on = saved.includes(id)
  return (
    <button
      className={'save square' + (on ? ' on' : '')}
      aria-label={t(on ? 'Remove from saved' : 'Save business')}
      title={t(on ? 'Remove from saved' : 'Save business')}
      aria-pressed={on}
      onClick={() => toggle(id)}
    >
      <Heart size={20} fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}
export function Card({ s }) {
  const { t, route } = useApp()
  return (
    <article className="listing">
      <div className="cover">
        <img alt="" width="680" height="450" loading="lazy" src={photo(s.photos[0])} />
        {s.hasReel && !s.mediaManaged && (
          <span className="has-reel">
            <Video size={15} /> {t('Video')}
          </span>
        )}
        <Save id={s.id} />
      </div>
      <div className="card-inner">
        <h3>
          <a href={'#business/' + s.id + '/' + route}>{s.title}</a>
        </h3>
        <p className="location flex items-center gap-1">
          <MapPin size={15} />
          {s.area}, {s.city}
        </p>
        <div className="price-line">
          <strong>{money(+s.price)}</strong>
          <span>{t('Asking price')}</span>
        </div>
        <div className="profit-line">
          <span>{t('Monthly profit')}</span>
          <b>{money(profit(s))}</b>
        </div>
      </div>
    </article>
  )
}
export function Cards({ items }) {
  return (
    <div className="card-grid">
      {items.map((s) => (
        <Card s={s} key={s.id} />
      ))}
    </div>
  )
}
export function Field({ label, hint, error, children, wide = false }) {
  return (
    <label className={'field' + (wide ? ' wide' : '') + (error ? ' error' : '')}>
      <span>{label}</span>
      {children}
      {error ? <small role="alert">{error}</small> : hint && <small>{hint}</small>}
    </label>
  )
}
export function Action({ label, href, icon: Icon, primary = false }) {
  return (
    <a className={'btn ' + (primary ? 'primary' : 'outline')} href={'#' + href}>
      {Icon && <Icon size={20} />}
      {label}
    </a>
  )
}
