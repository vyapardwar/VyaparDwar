import { useState, useEffect } from 'react'
import {
  Handshake,
  ArrowRight,
  Phone,
  MapPin,
  ChevronRight,
  Store,
  BadgeHelp,
  Share2,
  CircleHelp,
  Bookmark,
  Mail,
  Info,
} from 'lucide-react'
import { useApp, Back, Action, Field, InfoBox, Modal } from './ui.jsx'
import { friendly } from './validation.mjs'
import * as api from './backend.mjs'

function useEntries(read) {
  const [rows, set] = useState(null)
  const [problem, fail] = useState('')
  const [version, refresh] = useState(0)
  useEffect(() => {
    let active = true
    fail('')
    read()
      .then((res) => {
        if (active) set(res ?? {})
      })
      .catch((e) => {
        if (active) fail(friendly(e))
      })
    return () => {
      active = false
    }
  }, [version])
  function reload() {
    refresh((v) => v + 1)
  }
  const message = problem ? (
    <div className="account-error" role="alert">
      {problem}{' '}
      <button className="text-link" onClick={reload}>
        Retry
      </button>
    </div>
  ) : rows === null ? (
    <p role="status">Loading…</p>
  ) : null
  return { rows, message, reload }
}

export function Directory({ compact = false }) {
  const { t } = useApp()
  const { rows, message } = useEntries(() => api.brokers(compact ? 'featured' : 'public'))
  const [q, set] = useState('')
  const filtered = (rows || []).filter((b) =>
    q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((term) => [b.name, b.area, b.city, b.pin].join(' ').toLowerCase().includes(term)),
  )
  const cards = compact ? filtered.slice(0, 3) : filtered
  if (compact && !cards.length)
    return (
      <section className="container broker-banner">
        <span className="broker-symbol">
          <Handshake size={25} />
        </span>
        <a href="#brokers">
          <b>{t('Find a local broker')}</b>
          <p>{t('Search by city, area or PIN')}</p>
          <ChevronRight size={21} />
        </a>
      </section>
    )
  return (
    <section className={'container directory ' + (compact ? 'compact-directory' : 'page')}>
      {!compact && <Back />}
      <div className="spread section-title">
        {compact ? <h2>{t('Featured brokers')}</h2> : <h1>{t('Brokers')}</h1>}
        {compact ? (
          <a className="text-link" href="#brokers">
            {t('View all')} <ArrowRight size={17} />
          </a>
        ) : (
          <a className="text-link" href="#broker-card">
            {t('List as a broker')} <ArrowRight size={17} />
          </a>
        )}
      </div>
      {!compact && (
        <input
          aria-label="Search brokers"
          type="search"
          placeholder={t('Search by city, area or PIN')}
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      )}
      {message ||
        (cards.length ? (
          <div className="broker-list">
            {cards.map((b) => (
              <article key={b.id} className="box">
                <div className="spread">
                  <h3>{b.name}</h3>
                  {b.featured && <span className="sample">{t('Featured')}</span>}
                </div>
                <p className="location flex items-center gap-1">
                  <MapPin size={16} />
                  {b.area}, {b.city} · {b.pin}
                </p>
                <a className="text-link" href={'tel:' + b.phone}>
                  <Phone size={17} /> {b.phone}
                </a>
              </article>
            ))}
          </div>
        ) : (
          <div className="box empty">
            <Handshake size={34} />
            <h2>{t('No brokers found')}</h2>
            {q ? (
              <button className="text-link" onClick={() => set('')}>
                {t('Clear all')}
              </button>
            ) : (
              <Action primary href="broker-card" label={t('List as a broker')} />
            )}
          </div>
        ))}
      {!compact && (
        <p className="fine">
          Check a broker’s identity and agree on fees directly. Featured placement is promotional.
        </p>
      )}
    </section>
  )
}

export function BrokerForm() {
  const { session, t, notify, go } = useApp()
  const { rows: b, message } = useEntries(api.brokerCard)
  const [error, fail] = useState('')
  const [busy, set] = useState(false)
  const [confirm, ask] = useState(false)
  async function send(e) {
    e?.preventDefault()
    set(true)
    fail('')
    try {
      if (e) await api.applyBroker(Object.fromEntries(new FormData(e.currentTarget)))
      else await api.removeBroker()
      notify(e ? 'Broker details sent for review.' : 'Broker profile removed.')
      go('brokers')
    } catch (err) {
      fail(friendly(err))
      ask(false)
    } finally {
      set(false)
    }
  }
  return (
    <section className="container narrow page">
      <Back to="brokers" />
      {message || (
        <form className="box form-box account" onSubmit={send}>
          <h1>{t('List as a broker')}</h1>
          <InfoBox>
            {b.status
              ? {
                  active: 'Your profile is public. Edits pause it until reviewed.',
                  pending: 'Your profile is in review.',
                  returned: 'Check your details and submit for review again.',
                }[b.status]
              : 'You can list one area per account. A reviewer will check your details.'}
          </InfoBox>
          {['name', 'phone', 'city', 'area', 'pin'].map((k, i) => (
            <Field label={t(['Full name', 'Phone number', 'City', 'Area', 'PIN code'][i])} key={k}>
              <input
                required
                name={k}
                type={k === 'phone' ? 'tel' : 'text'}
                inputMode={k === 'pin' ? 'numeric' : undefined}
                defaultValue={b[k] ?? session.profile[k] ?? ''}
                maxLength={[80, 24, 70, 70, 6][i]}
                pattern={k === 'pin' ? '[1-9][0-9]{5}' : '.*\\S.*'}
              />
            </Field>
          ))}
          <label className="check-line">
            <input type="checkbox" required />I agree to publish my name, phone number and service
            area in the public broker directory after approval.
          </label>
          {error && (
            <p role="alert" className="account-error">
              {error}
            </p>
          )}
          <button disabled={busy} className="btn primary">
            {t('Submit for review')}
          </button>
          {b.status && (
            <button type="button" className="text-link danger" onClick={() => ask(true)}>
              Remove broker profile
            </button>
          )}
        </form>
      )}
      {confirm && (
        <Modal title="Remove broker profile?" close={() => ask(false)}>
          <button className="btn primary" disabled={busy} onClick={() => send()}>
            Remove profile
          </button>
        </Modal>
      )}
    </section>
  )
}

export function ManageDirectory() {
  const { session, notify } = useApp()
  const { rows, message, reload } = useEntries(() => api.brokers('admin'))
  const [busy, working] = useState(false)
  async function review(b, status, featured) {
    working(true)
    try {
      await api.reviewBroker(b, status, featured)
      reload()
    } catch (err) {
      notify(friendly(err))
    } finally {
      working(false)
    }
  }
  return (
    <section className="container page wizard">
      <Back to="admin" />
      <h1>Broker reviews</h1>
      {message ||
        (!rows.length ? (
          <p>No broker applications yet.</p>
        ) : (
          <div className="desk-list">
            {rows.map((b) => (
              <article key={b.id} className="box">
                <div className="spread">
                  <h3>{b.name}</h3>
                  <b>{b.status}</b>
                </div>
                <p>
                  {b.area}, {b.city} · {b.pin} · {b.phone}
                </p>
                {session.uid !== b.id ? (
                  <div className="actions">
                    {b.status === 'pending' && (
                      <button
                        className="text-link"
                        disabled={busy}
                        onClick={() => review(b, 'active', false)}
                      >
                        Approve broker
                      </button>
                    )}
                    {b.status === 'active' && (
                      <button
                        className="text-link"
                        disabled={busy}
                        onClick={() => review(b, 'active', !b.featured)}
                      >
                        {b.featured ? 'Remove feature' : 'Feature on homepage'}
                      </button>
                    )}
                    {b.status !== 'returned' && (
                      <button
                        className="text-link danger"
                        disabled={busy}
                        onClick={() => review(b, 'returned', false)}
                      >
                        Request changes
                      </button>
                    )}
                  </div>
                ) : (
                  <p>Ask a different reviewer to check your profile.</p>
                )}
              </article>
            ))}
          </div>
        ))}
    </section>
  )
}

export function Contact() {
  const { persona, t } = useApp()
  const [status, set] = useState('')
  const [error, fail] = useState('')
  async function send(e) {
    e.preventDefault()
    set('busy')
    fail('')
    try {
      await api.requestHelp(e.currentTarget.message.value)
      set('sent')
    } catch (err) {
      fail(friendly(err))
      set('')
    }
  }
  return (
    <section className="container page narrow">
      <Back to="profile" />
      <form className="box form-box account" onSubmit={send}>
        <h1>{t('Contact us')}</h1>
        <a className="text-link" href="#help">
          {t('Help')} & FAQ <ChevronRight size={16} />
        </a>
        {status === 'sent' ? (
          <p role="status">Your message is in the VyaparDwar support inbox.</p>
        ) : !persona ? (
          <>
            <p>Log in with a verified email to message our team.</p>
            <Action label={t('Log in')} primary href="login" />
            <Action label={t('Forgot password?')} href="forgot" />
          </>
        ) : (
          <>
            <p>
              We’ll use your account email to reply. A new message replaces your previous open
              request.
            </p>
            <Field label="Message">
              <textarea
                required
                maxLength={1200}
                name="message"
                placeholder="How can we help? Leave out passwords and codes."
              />
            </Field>
            {error && (
              <p role="alert" className="account-error">
                {error}
              </p>
            )}
            <button className="btn primary" disabled={!!status}>
              Send message
            </button>
          </>
        )}
      </form>
    </section>
  )
}

export function Inbox() {
  const { notify } = useApp()
  const { rows, message, reload } = useEntries(api.inbox)
  return (
    <section className="container page wizard">
      <Back to="admin" />
      <h1>Support inbox</h1>
      {message ||
        (!rows.length ? (
          <p>No open requests.</p>
        ) : (
          <div className="desk-list">
            {rows.map((m) => (
              <article key={m.id} className="box">
                <p>{m.message}</p>
                <div className="spread">
                  <a className="text-link" href={'mailto:' + encodeURIComponent(m.email)}>
                    {m.email}
                  </a>
                  <button
                    className="text-link"
                    onClick={async () => {
                      try {
                        await api.resolveHelp(m)
                        reload()
                      } catch (err) {
                        notify(friendly(err))
                      }
                    }}
                  >
                    Mark resolved
                  </button>
                </div>
              </article>
            ))}
          </div>
        ))}
    </section>
  )
}

export function ProfileLinks() {
  const { t, notify } = useApp()
  const [share, show] = useState(false)
  const url = location.origin + location.pathname + '#register'
  async function invite() {
    try {
      if (navigator.share)
        await navigator.share({
          title: 'VyaparDwar',
          text: 'Explore shops for sale on VyaparDwar.',
          url,
        })
      else {
        await navigator.clipboard.writeText(url)
        notify('Invitation link copied.')
      }
    } catch (e) {
      if (e.name !== 'AbortError') show(true)
    }
  }
  return (
    <div className="profile-links">
      {[
        ['categories', 'Buy a business', Store],
        ['sell', 'Sell your business', Store],
        ['brokers', 'Brokers', Handshake],
        ['saved', 'Saved', Bookmark],
      ].map(([route, title, I]) => (
        <a key={route} href={'#' + route}>
          <I size={18} />
          {t(title)}
          <ChevronRight size={16} />
        </a>
      ))}
      <button type="button" onClick={invite}>
        <Share2 size={18} />
        {t('Invite a friend')}
        <ChevronRight size={16} />
      </button>
      {share && (
        <input
          aria-label="Invitation link"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
      )}
      {[
        ['about', 'About', Info],
        ['contact', 'Contact us', Mail],
        ['help', 'Help & FAQ', CircleHelp],
        ['terms', 'Terms of use', BadgeHelp],
        ['privacy', 'Privacy policy', BadgeHelp],
        ['cookies', 'Cookie policy', BadgeHelp],
      ].map(([route, title, I]) => (
        <a key={route} href={'#' + route}>
          <I size={18} />
          {t(title)}
          <ChevronRight size={16} />
        </a>
      ))}
    </div>
  )
}
