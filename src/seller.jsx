import { useState, useRef } from 'react'
import {
  ArrowRight,
  Check,
  Plus,
  Store,
  FileText,
  ChevronLeft,
  ShieldCheck,
  ImagePlus,
  ClipboardList,
} from 'lucide-react'
import {
  categories,
  initialListings,
  blank,
  checkStep,
  money,
  MAX,
  profit,
  roi,
  statuses,
  includes,
} from './model.mjs'
import { useApp, Field, InfoBox, Back, Modal, Action, photo } from './ui.jsx'
import { Figures, LocationFields } from './buyer.jsx'

function Review({ s }) {
  const { t } = useApp()
  return (
    <section className="review">
      <div className="review-title">
        <img src={photo(s.photos[0])} alt="" />
        <div>
          <h3>{s.title}</h3>
          <p>
            {s.area}, {s.city}, {s.state}
          </p>
          <strong>{money(+s.price)}</strong>
        </div>
      </div>
      <p>
        {t(categories[s.category])} · {s.years} {t('years')}
      </p>
      <p>{s.description}</p>
      <Figures s={s} />
      <p className="fine">{t("Estimate based on seller's figures")}</p>
      {s.photos.length > 1 && (
        <div className="thumbs">
          {s.photos.map((n) => (
            <img src={photo(n)} key={n} alt="Shop" />
          ))}
        </div>
      )}
      {[
        [t('What’s included'), s.included],
        [t('Reason for selling'), s.reason],
        [t('Handover support'), s.support],
      ].map(([label, val]) => (
        <div className="summary-row" key={label}>
          <b>{label}</b>
          <span>{val}</span>
        </div>
      ))}
    </section>
  )
}

export function Sell() {
  const { t, param, listings, setListings, go, persona, notify } = useApp()
  const edit = listings.find(
    (s) => s.id === +param && s.mine && !['sold', 'removed'].includes(s.status),
  )
  const [d, update] = useState(edit || blank)
  const [step, changeStep] = useState(0)
  const [err, errors] = useState({})
  const [selecting, select] = useState(false)
  const heading = useRef()
  const names = ['Business details', 'Location', 'Finances', 'Handover', 'Review']
  const steps = names.map(t)
  const c = (k, v) => {
    update((old) => ({ ...old, [k]: v }))
    errors((old) => ({ ...old, [k]: '' }))
  }
  const num = (k, other = {}) => ({
    inputMode: 'numeric',
    maxLength: 13,
    value: d[k],
    onChange: (e) => c(k, e.target.value.replaceAll(',', '')),
    ...other,
  })
  const setStep = (n) => {
    changeStep(n)
    errors({})
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }
  function save(status) {
    const entry = {
      ...d,
      id: edit?.id || Math.max(0, ...listings.map((s) => s.id)) + 1,
      status,
      mine: true,
    }
    setListings((old) => [entry, ...old.filter((s) => s.id !== entry.id)])
    notify(
      status === 'draft'
        ? 'Draft saved for this visit.'
        : 'Example submitted. Open Admin preview to review it.',
    )
    go('dashboard')
  }
  function next(e) {
    e.preventDefault()
    const errs = checkStep(d, step)
    if (Object.keys(errs).length) {
      errors(errs)
      requestAnimationFrame(() =>
        document.querySelector('.error input,.error select,.error textarea,.error button')?.focus(),
      )
      return
    }
    if (step === 4) {
      save('pending')
      return
    }
    setStep(step + 1)
  }
  if (!param && persona !== 'seller')
    return (
      <section className="container narrow page">
        <Back />
        <div className="box start">
          <div className="step-icon">
            <Store size={28} />
          </div>
          <h1>{t('Sell your business')}</h1>
          <p>
            {t('Register, verify your details and list for free.')} {t('Asking price')} ≤{' '}
            {money(MAX)}.
          </p>
          <ol className="start-list">
            {[
              [FileText, 'Register as seller', 'Name, email and phone number'],
              [ShieldCheck, 'Verify ownership', 'ID and proof of your business'],
              [ClipboardList, 'Add a listing', 'Photos, location, figures and handover'],
            ].map(([I, name, note]) => (
              <li key={name}>
                <I size={21} />
                <div>
                  <b>{t(name)}</b>
                  <p>{t(note)}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="actions">
            <Action primary href="register/seller" label={t('Register as seller')} />
            <Action href="login/seller" label={t('Log in')} />
          </div>
          <a className="text-link" href="#sell/new">
            {t('Preview listing form')} <ArrowRight size={17} />
          </a>
        </div>
      </section>
    )
  if (param && param !== 'new' && !edit)
    return (
      <section className="container page">
        <Back to="dashboard" />
        <h1>Listing unavailable</h1>
      </section>
    )
  return (
    <section className="container page wizard">
      {step > 0 ? (
        <button type="button" className="back" onClick={() => setStep(step - 1)}>
          <ChevronLeft size={17} />
          {t('Back')}
        </button>
      ) : (
        <Back to={edit ? 'dashboard' : 'home'} />
      )}
      <div className="spread">
        <h1>{t(edit ? 'Edit listing' : 'Sell your business')}</h1>
        <button type="button" className="text-link" onClick={() => save('draft')}>
          {t('Save draft')}
        </button>
      </div>
      <div className="progress-label">
        <span>
          {t('Step')} {step + 1} / 5
        </span>
        <b>{Math.round(((step + 1) * 100) / steps.length)}%</b>
      </div>
      <progress max="5" value={step + 1} aria-label={steps[step]} />
      <form noValidate className="box form-box" onSubmit={next}>
        <div className="spread">
          <h2 tabIndex="-1" ref={heading}>
            {steps[step]}
          </h2>
          {!edit && step === 0 && (
            <button
              className="text-link"
              type="button"
              onClick={() => {
                const { id, ...item } = initialListings[4]
                update({ ...item, mine: true, title: 'Momo cart with equipment' })
                errors({})
              }}
            >
              {t('Use example')}
            </button>
          )}
        </div>
        <p className="fine">
          {t(
            'Design preview. Use sample information only. Your changes disappear when you refresh.',
          )}
        </p>
        {step === 0 && (
          <div className="fields">
            <Field label={t('Category')} error={err.category}>
              <select value={d.category} onChange={(e) => c('category', e.target.value)}>
                <option value="">{t('Choose a category')}</option>
                {categories.slice(1).map((v, i) => (
                  <option key={v} value={i + 1}>
                    {t(v)}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={t('Years in business')}
              error={err.years}
              hint="Enter 0 for less than one year."
            >
              <input {...num('years', { placeholder: '3', maxLength: 3 })} />
            </Field>
            <Field
              label={t('Listing title')}
              wide
              error={err.title}
              hint="Leave out names, exact addresses and phone numbers."
            >
              <input
                value={d.title}
                placeholder="e.g. Running bakery near the market"
                maxLength={85}
                onChange={(e) => c('title', e.target.value)}
              />
            </Field>
            <Field wide label={t('Description')}>
              <textarea
                maxLength={650}
                value={d.description}
                placeholder="What does the business offer?"
                onChange={(e) => c('description', e.target.value)}
              />
            </Field>
            <div className={'wide field ' + (err.photos ? 'error' : '')}>
              <span>{t('Shop photos')}</span>
              <button type="button" className="upload" onClick={() => select(true)}>
                <ImagePlus size={23} />
                {t('Choose sample photos')}
              </button>
              {err.photos && <small role="alert">{err.photos}</small>}
              <small>Pick from examples. The first one is your cover. Uploads are off.</small>
              <div className="thumbs">
                {d.photos.map((n, i) => (
                  <img src={photo(n)} key={n} alt={'Selected photo ' + (i + 1)} />
                ))}
              </div>
            </div>
          </div>
        )}
        {step === 1 && (
          <div className="fields">
            <LocationFields values={d} change={c} errors={err} examples />
            <div className="wide">
              <InfoBox>
                Only signed-in buyers will be able to request these private details. The three
                fields below are locked in this preview.
              </InfoBox>
            </div>
            <Field label={t('Seller name')}>
              <input readOnly placeholder="Example owner" />
            </Field>
            <Field label={t('Phone number')}>
              <input readOnly placeholder="+91 XXXXX XXXXX" />
            </Field>
            <Field label={t('Exact address')} wide>
              <input readOnly placeholder="Shop number, building and street" />
            </Field>
          </div>
        )}
        {step === 2 && (
          <div className="fields">
            {['price', 'rent', 'sales', 'expenses'].map((k, i) => (
              <Field
                key={k}
                label={
                  t(['Asking price', 'Monthly rent', 'Monthly sales', 'Other expenses'][i]) + ' (₹)'
                }
                error={err[k]}
                hint={
                  [
                    'Maximum ' + money(MAX),
                    'Enter 0 if there is no rent.',
                    'Average monthly sales',
                    'Exclude rent to avoid counting it twice.',
                  ][i]
                }
              >
                <input {...num(k, { placeholder: ['300000', '15000', '80000', '45000'][i] })} />
              </Field>
            ))}
            <div className="math wide">
              <div>
                <span>{t('Monthly profit')}</span>
                <strong>
                  {['sales', 'rent', 'expenses'].every((k) => /^\d+$/.test(d[k]))
                    ? money(profit(d))
                    : '—'}
                </strong>
              </div>
              <div>
                <span>{t('Annual ROI')}</span>
                <strong>
                  {!Object.keys(checkStep(d, 2)).filter((k) => k !== 'loan').length
                    ? roi(d) + '%'
                    : '—'}
                </strong>
              </div>
              <p className="fine wide">
                Profit equals sales minus rent and other expenses. ROI compares annual profit with
                the asking price.
              </p>
            </div>
            <Field
              wide
              label={t('Loan or mortgage')}
              error={err.loan}
              hint="Describe the type and balance or enter None. Leave out account numbers."
            >
              <input maxLength={140} value={d.loan} onChange={(e) => c('loan', e.target.value)} />
            </Field>
          </div>
        )}
        {step === 3 && (
          <div className="fields">
            <div className="wide">
              <div className="chips">
                {includes.map((item) => (
                  <button
                    type="button"
                    key={item}
                    onClick={() => {
                      const list = d.included
                        .split(',')
                        .map((v) => v.trim())
                        .filter(Boolean)
                      c(
                        'included',
                        (list.includes(item)
                          ? list.filter((s) => s !== item)
                          : [...list, item]
                        ).join(', '),
                      )
                    }}
                  >
                    {d.included
                      .split(',')
                      .map((s) => s.trim())
                      .includes(item) ? (
                      <Check size={14} />
                    ) : (
                      <Plus size={14} />
                    )}
                    {t(item)}
                  </button>
                ))}
              </div>
            </div>
            <Field wide label={t('What’s included')} error={err.included}>
              <textarea
                maxLength={500}
                placeholder="e.g. Chairs, mirrors and remaining stock"
                value={d.included}
                onChange={(e) => c('included', e.target.value)}
              />
            </Field>
            <Field wide label={t('Reason for selling')} error={err.reason}>
              <input
                maxLength={240}
                placeholder="e.g. Relocating to another city"
                value={d.reason}
                onChange={(e) => c('reason', e.target.value)}
              />
            </Field>
            <Field wide label={t('Handover support')}>
              <select value={d.support} onChange={(e) => c('support', e.target.value)}>
                {[
                  'None',
                  '1 week',
                  '2 weeks',
                  '1 month',
                  '2 months',
                  '3 months',
                  'By agreement',
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
          </div>
        )}
        {step === 4 && (
          <>
            <Review s={d} />
            <InfoBox>
              This goes to the example review queue. It will not publish anything online.
            </InfoBox>
          </>
        )}
        <div className="spread form-end">
          <button
            type="button"
            className="text-link"
            onClick={() => (step ? setStep(step - 1) : go(edit ? 'dashboard' : 'home'))}
          >
            <ChevronLeft size={17} />
            {t('Back')}
          </button>
          <button className="btn primary">
            {t(step === 4 ? 'Submit for review' : 'Continue')}
            <ArrowRight size={18} />
          </button>
        </div>
      </form>
      {selecting && (
        <Modal title={t('Shop photos')} close={() => select(false)}>
          <div className="sample-photos">
            {initialListings.map((s, i) => (
              <button
                key={i}
                aria-pressed={d.photos.includes(i)}
                onClick={() =>
                  c(
                    'photos',
                    d.photos.includes(i) ? d.photos.filter((n) => n !== i) : [...d.photos, i],
                  )
                }
              >
                <img src={photo(i)} alt={s.title} />
                {d.photos.includes(i) && <Check size={20} />}
              </button>
            ))}
          </div>
          <button className="btn primary w-full" onClick={() => select(false)}>
            {t('Done')}
          </button>
        </Modal>
      )}
    </section>
  )
}
function ListingDesk({ admin = false }) {
  const { listings, setListings, t, notify } = useApp()
  const [scope, filter] = useState(admin ? 'pending' : 'all')
  const [modal, open] = useState(null)
  const all = listings.filter((s) => (admin ? s.status !== 'draft' : s.mine))
  const entries = all.filter((s) => scope === 'all' || s.status === scope)
  const change = (s, status) => {
    setListings((current) =>
      status === 'delete'
        ? current.filter((n) => n.id !== s.id)
        : current.map((n) => (n.id === s.id ? { ...n, status } : n)),
    )
    open(null)
    notify(status === 'delete' ? 'Example deleted' : s.title + ' · ' + statuses[status])
  }
  function actions(s) {
    const button = (name, status, condition = true, danger = false) =>
      condition && (
        <button
          className={'text-link' + (danger ? ' danger' : '')}
          onClick={() =>
            ['delete', 'sold', 'removed'].includes(status)
              ? open({ s, status, name })
              : change(s, status)
          }
        >
          {t(name)}
        </button>
      )
    return (
      <div className="row-actions">
        {admin ? (
          <>
            <button className="text-link" onClick={() => open({ s })}>
              {t('Review')}
            </button>
            {button('Approve', 'active', s.status === 'pending')}
            {button('Request changes', 'returned', s.status === 'pending')}
            {button('Remove', 'removed', ['active', 'pending', 'paused'].includes(s.status), true)}
          </>
        ) : (
          <>
            {!['sold', 'removed'].includes(s.status) && (
              <a href={'#sell/' + s.id} className="text-link">
                {t('Edit')}
              </a>
            )}
            {button('Pause', 'paused', s.status === 'active')}
            {button('Resume', 'active', s.status === 'paused')}
            {button('Mark as sold', 'sold', ['active', 'paused'].includes(s.status))}
            {button('Delete', 'delete', true, true)}
          </>
        )}
      </div>
    )
  }
  return (
    <section className="container page desk">
      <Back />
      <div className="spread">
        <h1>{t(admin ? 'Admin preview' : 'My listings')}</h1>
        {admin ? (
          <button
            onClick={() => filter(scope === 'pending' ? 'all' : 'pending')}
            className="btn outline"
          >
            {t(scope === 'pending' ? 'Show all' : 'Review queue')}
          </button>
        ) : (
          <Action primary icon={Plus} label={t('Add listing')} href="sell/new" />
        )}
      </div>
      <InfoBox>
        {admin
          ? 'Sample review queue. Check for identifying signs and contact information in photos and descriptions before approving. No private documents are available.'
          : 'Sample seller dashboard. Changes only last until you reload. Editing a listed business sends it back for review when submitted.'}
      </InfoBox>
      <div className="desk-list">
        {entries.map((s) => (
          <article className="box desk-row" key={s.id}>
            {s.photos.length ? (
              <img src={photo(s.photos[0])} alt="" />
            ) : (
              <div className="step-icon">
                <Store />
              </div>
            )}
            <div className="desk-desc">
              <h3>{s.title || 'Untitled listing'}</h3>
              <p>{[s.city, s.price && money(+s.price)].filter(Boolean).join(' · ')}</p>
            </div>
            <span className={'status ' + s.status}>{t(statuses[s.status])}</span>
            {actions(s)}
          </article>
        ))}
      </div>
      {!entries.length && (
        <div className="box empty">
          <ClipboardList size={28} />
          <h2>{admin ? 'Review queue is empty' : 'No listings yet'}</h2>
        </div>
      )}
      <a className="text-link" href={admin ? '#dashboard' : '#admin'}>
        {t(admin ? 'My listings' : 'Admin preview')}
        <ArrowRight size={16} />
      </a>
      {modal && (
        <Modal title={t(modal.name || 'Review')} close={() => open(null)}>
          {modal.status ? (
            <>
              <p>
                {modal.name} “{modal.s.title}” in this example?
              </p>
              <div className="spread form-end">
                <button className="text-link" onClick={() => open(null)}>
                  Cancel
                </button>
                <button className="btn primary" onClick={() => change(modal.s, modal.status)}>
                  {modal.name}
                </button>
              </div>
            </>
          ) : (
            <>
              <Review s={modal.s} />
              {modal.s.status === 'pending' && (
                <div className="spread form-end">
                  <button className="text-link" onClick={() => change(modal.s, 'returned')}>
                    {t('Request changes')}
                  </button>
                  <button className="btn primary" onClick={() => change(modal.s, 'active')}>
                    {t('Approve')}
                  </button>
                </div>
              )}
            </>
          )}
        </Modal>
      )}
    </section>
  )
}
export function Admin() {
  return <ListingDesk admin />
}
export function Dashboard() {
  return <ListingDesk />
}
