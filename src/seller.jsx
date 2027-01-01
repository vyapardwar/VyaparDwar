import { UploadFields } from './upload-fields.jsx'
import { Walkthrough, useShopVideo } from './media.jsx'
import { prepareReel } from './reel.mjs'
import { saveListing, fullListing, openMediaDraft } from './backend.mjs'
import { indianMobile, friendly } from './validation.mjs'
import { readPhoto, coverPhoto } from './photos.mjs'
import { useState, useRef } from 'react'
import {
  ArrowRight,
  Check,
  Plus,
  Store,
  Video,
  ChevronLeft,
  UserRound,
  ImagePlus,
  ClipboardList,
} from 'lucide-react'
import {
  categories,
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
import { ShopGrid, Figures, LocationFields } from './buyer.jsx'

function QuickPick({
  name,
  label,
  value,
  change,
  choices,
  error,
  hint,
  format = (n) => n,
  max = 10,
  wide = false,
}) {
  const { t } = useApp()
  const normal = choices.map(String)
  const [manual, setManual] = useState(!!value && !normal.includes(String(value)))
  const custom = manual || (!!value && !normal.includes(String(value)))
  return (
    <div className={'field ' + (error ? 'error ' : '') + (wide ? 'wide' : '')}>
      <span>{label}</span>
      <select
        aria-label={label}
        name={name}
        value={custom ? 'custom' : value}
        onChange={(e) => {
          const other = e.target.value === 'custom'
          setManual(other)
          change(name, other ? '' : e.target.value)
        }}
      >
        <option value="">{t('Select')}</option>
        {normal.map((v) => (
          <option key={v} value={v}>
            {format(Number(v))}
          </option>
        ))}
        <option value="custom">{t('Enter exact value')}</option>
      </select>
      {custom && (
        <input
          autoFocus
          aria-label={t('Enter exact value') + ' · ' + label}
          inputMode="numeric"
          value={value}
          maxLength={max}
          placeholder={t('Enter exact value')}
          onChange={(e) => change(name, e.target.value.replaceAll(',', '').trim())}
        />
      )}
      {error ? <small role="alert">{error}</small> : hint && <small>{hint}</small>}
    </div>
  )
}
function Review({ s }) {
  const clip = useShopVideo(s)
  const { t } = useApp()
  return (
    <section className="review">
      {s.reel && <Walkthrough file={clip.url} poster={clip.poster || s.photos[0]} />}
      {s.mediaManaged && s.hasReel && clip.status !== 'ready' && (
        <p role="status">
          {clip.status === 'failed'
            ? 'Video processing failed. The seller can retry from Edit.'
            : 'Video processing…'}
        </p>
      )}
      <div className="review-title">
        <img src={photo(s.photos[0])} alt="" />
        <div>
          <h3>{s.title}</h3>
          <p>
            {s.area}, {s.city}, {s.state} · {s.pin}
          </p>
          <strong>{money(+s.price)}</strong>
        </div>
      </div>
      <p>
        {s.otherCategory || t(categories[s.category])} · {s.years} {t('years')}
      </p>
      <p>{s.description}</p>
      <Figures s={s} />
      <p>
        {s.portrait && <img className="portrait" src={s.portrait} alt="Seller" />}
        <b>Listing contact</b>
        <br />
        {s.sellerName} · {s.sellerPhone} (unverified)
        <br />
        {s.address}
      </p>
      <p className="fine">{t("Estimate based on seller's figures")}</p>
      {s.photos.length > 1 && (
        <div className="thumbs">
          {s.photos.map((n, i) => (
            <img src={photo(n)} key={i} alt="Shop" />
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
  const { t, param, origin, listings, session, go, persona, notify } = useApp()
  const edit = listings.find(
    (s) => s.id === param && s.mine && !['sold', 'removed'].includes(s.status),
  )
  const chosen = param === 'new' && /^([1-9]|1[0-4])$/.test(origin) ? origin : ''
  const [d, update] = useState(() => ({
    ...blank,
    category: chosen,
    sellerName: session.profile?.name || '',
    sellerPhone: session.profile?.phone || '',
    address: '',
    ...edit,
    annualRevenue: edit?.annualRevenue ?? (edit?.sales ? String(+edit.sales * 12) : ''),
  }))
  const [step, changeStep] = useState(chosen || edit?.category ? 0 : -1)
  const [progress, setProgress] = useState('')
  const [hasLoan, setHasLoan] = useState(!!d.loan && d.loan !== 'None')
  const [writeReason, setWriteReason] = useState(false)
  const reasons = [
    'Moving to another city',
    'Family commitments',
    'Retirement',
    'Starting another business',
    'Health reasons',
    'Financial reasons',
  ]
  const [err, errors] = useState({})
  const [busy, working] = useState(false)
  const [failure, fail] = useState('')
  const heading = useRef()
  const names = ['Show your shop', 'Location', 'Finances', 'Handover', 'Review']
  const steps = names.map(t)
  const c = (k, v) => {
    update((old) => ({ ...old, [k]: v }))
    errors((old) => ({ ...old, [k]: '' }))
  }
  const pick = (name, label, choices, extra = {}) => (
    <QuickPick
      key={name}
      name={name}
      label={t(label)}
      choices={choices}
      value={d[name]}
      change={c}
      error={err[name]}
      {...extra}
    />
  )
  const managed = !!__MEDIA_API__ && (!edit || edit.mediaManaged)
  const draftRequest = useRef(null)
  async function ensureDraft() {
    if (!managed || d.id) return d
    try {
      draftRequest.current ??= openMediaDraft(d.category)
      const ref = await draftRequest.current
      update((old) => ({ ...old, ...ref }))
      return { ...d, ...ref }
    } catch (error) {
      draftRequest.current = null
      throw error
    }
  }
  async function attach(e, field) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    working(true)
    errors((old) => ({ ...old, [field]: '' }))
    try {
      const result =
        field === 'reel'
          ? await prepareReel(file, setProgress)
          : await coverPhoto(await readPhoto(file))
      c(field, result)
    } catch (err) {
      errors((old) => ({ ...old, [field]: friendly(err) }))
    } finally {
      working(false)
      setProgress('')
    }
  }
  const setStep = (n) => {
    changeStep(n)
    errors({})
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }
  async function save(status) {
    if (busy) return
    working(true)
    fail('')
    try {
      if (managed) await saveListing(await ensureDraft(), status, '')
      else await saveListing(d, status, await coverPhoto(d.photos[0]))
      notify(status === 'draft' ? 'Draft saved.' : 'Your business has been submitted for review.')
      go('dashboard')
    } catch (e) {
      fail(friendly(e))
      heading.current?.scrollIntoView({ block: 'center' })
    } finally {
      working(false)
    }
  }
  async function choose(e) {
    const files = Array.from(e.target.files)
    e.target.value = ''
    if (files.length + d.photos.length > 3) {
      errors((old) => ({ ...old, photos: 'Choose up to three photos.' }))
      return
    }
    if (!files.length) return
    working(true)
    try {
      const next = [...d.photos]
      for (const file of files) next.push(await readPhoto(file))
      c('photos', next)
    } catch (e) {
      errors((old) => ({ ...old, photos: friendly(e) }))
    } finally {
      working(false)
    }
  }
  function next(e) {
    e.preventDefault()
    if (busy) return
    fail('')
    const errs = checkStep(d, step)
    if (step === 1) {
      if (!d.sellerName.trim()) errs.sellerName = 'Enter your contact name.'
      if (!indianMobile(d.sellerPhone)) errs.sellerPhone = 'Enter a valid Indian mobile number.'
      if (!d.address.trim()) errs.address = 'Enter the shop address.'
    }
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
    if (
      step === 2 &&
      Number(d.stockValue) > 0 &&
      !d.included.split(',').some((i) => i.trim() === 'Stock')
    ) {
      const updated = ['Stock', d.included].filter(Boolean).join(', ')
      if (updated.length <= 500) c('included', updated)
    }
    setStep(step + 1)
  }
  if (step === -1 && (!param || param === 'new' || edit))
    return (
      <section className="container page shop-picker">
        <Back to={edit ? 'dashboard' : 'home'} />
        <h1>{t('What are you selling?')}</h1>
        <p className="lead">{t('Choose your shop type to add a video and photos.')}</p>
        <ShopGrid
          chosen={d.category}
          onChoose={(key) => {
            c('category', key)
            if (key !== '14') c('otherCategory', '')
            setStep(0)
          }}
        />
        {persona === 'seller' && (
          <a className="text-link" href="#dashboard">
            {t('My listings')} <ArrowRight size={16} />
          </a>
        )}
      </section>
    )
  if (persona !== 'seller')
    return (
      <section className="container narrow page">
        <button type="button" className="back" onClick={() => setStep(-1)}>
          <ChevronLeft size={17} />
          {t('Change category')}
        </button>
        <div className="box start">
          <div className="step-icon">
            <Store size={26} />
          </div>
          <h1>{t(categories[d.category])}</h1>
          <p>{t('Use a verified seller account to upload your shop video and photos.')}</p>
          <div className="actions">
            <Action
              primary
              href={'register/seller/' + d.category}
              label={t('Register as seller')}
            />
            <Action href={'login/seller/' + d.category} label={t('Log in')} />
          </div>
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
      <button type="button" className="back" disabled={busy} onClick={() => setStep(step - 1)}>
        <ChevronLeft size={17} />
        {t('Back')}
      </button>
      <div className="spread">
        <h1>{t(edit ? 'Edit listing' : 'Sell your business')}</h1>
        <button type="button" className="text-link" disabled={busy} onClick={() => save('draft')}>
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
      <form noValidate className="box form-box shop-form" onSubmit={next}>
        <div className="spread">
          <h2 tabIndex="-1" ref={heading}>
            {steps[step]}
          </h2>
        </div>
        <p className="fine">
          {t('Keep private details out of public descriptions, videos and photos.')}
        </p>
        {failure && (
          <p className="account-error" role="alert">
            {failure}
          </p>
        )}
        {step === 0 && (
          <div className="fields">
            <div className="spread wide selected-shop">
              <b>{t(categories[d.category])}</b>
              <button
                type="button"
                className="text-link"
                disabled={busy}
                onClick={() => setStep(-1)}
              >
                {t('Change category')}
              </button>
            </div>
            {d.category === '14' && (
              <Field label={t('Shop type')} error={err.otherCategory} wide>
                <input
                  name="otherCategory"
                  value={d.otherCategory}
                  onChange={(e) => c('otherCategory', e.target.value)}
                  maxLength={55}
                  placeholder="e.g. Pet grooming studio"
                />
              </Field>
            )}
            {managed ? (
              <UploadFields {...{ d, ensureDraft, update, busy, working, err, errors }} />
            ) : (
              <>
                <div className={'wide field ' + (err.reel ? 'error' : '')}>
                  <span>
                    {t('Shop video')} · {t('Optional')}
                  </span>
                  {d.reel && (
                    <>
                      <Walkthrough file={d.reel} poster={d.photos[0]} />
                      <button
                        type="button"
                        className="text-link danger"
                        disabled={busy}
                        onClick={() => c('reel', null)}
                      >
                        {t('Remove video')}
                      </button>
                    </>
                  )}
                  <label className="upload drop">
                    <Video size={24} />
                    {t(d.reel ? 'Replace video' : 'Add a walkthrough')}
                    <input
                      aria-label="Shop video"
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      disabled={busy}
                      onChange={(e) => attach(e, 'reel')}
                    />
                  </label>
                  {progress && <p role="status">{progress}</p>}
                  {err.reel && <small role="alert">{err.reel}</small>}
                  <small>
                    Up to 100 MB. Clips over 900 KB or 15 seconds become silent previews of the
                    first 15 seconds.
                  </small>
                </div>
                <div className={'wide field ' + (err.photos ? 'error' : '')}>
                  <span>{t('Shop photos')}</span>
                  <label className="upload drop">
                    <ImagePlus size={23} />
                    {t('Add photos')}
                    <input
                      aria-label="Shop photos"
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp"
                      disabled={busy || d.photos.length >= 3}
                      onChange={choose}
                    />
                  </label>
                  {err.photos && <small role="alert">{err.photos}</small>}
                  <small>
                    Choose up to 3 JPEG, PNG or WebP photos, 8 MB each. The first is the cover.
                    Click a photo to remove it.
                  </small>
                  <div className="thumbs">
                    {d.photos.map((n, i) => (
                      <button
                        key={i}
                        type="button"
                        disabled={busy}
                        aria-label={'Remove photo ' + (i + 1)}
                        onClick={() =>
                          c(
                            'photos',
                            d.photos.filter((_, j) => i !== j),
                          )
                        }
                      >
                        <img alt={'Selected photo ' + (i + 1)} src={n} />
                        <span className="thumb-remove">×</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
            <Field label={t('Listing title')} error={err.title} wide>
              <input
                name="title"
                maxLength={85}
                value={d.title}
                placeholder="e.g. Running bakery near the market"
                onChange={(e) => c('title', e.target.value)}
              />
            </Field>
            {pick(
              'years',
              'Years in business',
              Array.from({ length: 21 }, (_, i) => i),
              { max: 3, format: (v) => (v === 0 ? 'Under 1 year' : v), wide: true },
            )}
            <Field wide label={t('Description') + ' · ' + t('Optional')}>
              <textarea
                maxLength={650}
                value={d.description}
                placeholder="What does the business offer?"
                onChange={(e) => c('description', e.target.value)}
              />
            </Field>
          </div>
        )}
        {step === 1 && (
          <div className="fields">
            <LocationFields values={d} change={c} errors={err} examples />
            {pick(
              'sqft',
              'Shop area',
              [
                50, 80, 100, 120, 150, 200, 250, 300, 400, 500, 600, 750, 800, 1000, 1200, 1500,
                2000, 2500, 3000, 5000,
              ],
              { max: 7, format: (n) => n + ' sq ft' },
            )}
            <div className="wide">
              <InfoBox>
                Reviewers and buyers with verified email addresses can see these details. Buyers
                have access only while the listing is active.
              </InfoBox>
            </div>
            <div className="field wide">
              <span>
                {t('Seller photo')} · {t('Optional')}
              </span>
              {d.portrait ? (
                <div className="actions">
                  <img className="portrait" src={d.portrait} alt="Seller" />
                  <button
                    type="button"
                    className="text-link danger"
                    onClick={() => c('portrait', '')}
                  >
                    {t('Remove')}
                  </button>
                </div>
              ) : (
                <label className="upload drop">
                  <UserRound size={21} />
                  {t('Add seller photo')}
                  <input
                    aria-label="Seller photo"
                    type="file"
                    accept="image/jpeg,image/webp,image/png"
                    disabled={busy}
                    onChange={(e) => attach(e, 'portrait')}
                  />
                </label>
              )}
              {err.portrait && (
                <small role="alert" className="danger">
                  {err.portrait}
                </small>
              )}
            </div>
            <Field label={t('Seller name')} error={err.sellerName}>
              <input
                maxLength={80}
                value={d.sellerName}
                onChange={(e) => c('sellerName', e.target.value)}
                autoComplete="name"
              />
            </Field>
            <Field label={t('Phone number')} error={err.sellerPhone}>
              <input
                type="tel"
                maxLength={24}
                value={d.sellerPhone}
                onChange={(e) => c('sellerPhone', e.target.value)}
                autoComplete="tel"
              />
            </Field>
            <Field label={t('Exact address')} error={err.address} wide>
              <input
                maxLength={250}
                value={d.address}
                onChange={(e) => c('address', e.target.value)}
                placeholder="Shop number, building and street"
              />
            </Field>
          </div>
        )}
        {step === 2 && (
          <div className="fields">
            {pick(
              'price',
              'Asking price',
              [
                10000,
                25000,
                50000,
                75000,
                100000,
                150000,
                200000,
                250000,
                300000,
                400000,
                500000,
                700000,
                1000000,
                1500000,
                2000000,
                2500000,
                3000000,
                MAX,
              ],
              { format: money, hint: 'Maximum ' + money(MAX) },
            )}
            {pick(
              'rent',
              'Monthly rent',
              [
                0, 3000, 5000, 8000, 10000, 12000, 15000, 20000, 25000, 30000, 40000, 50000, 75000,
                100000,
              ],
              { format: money },
            )}
            {pick(
              'annualRevenue',
              'Annual revenue',
              [
                0, 100000, 200000, 300000, 500000, 600000, 1000000, 1200000, 1500000, 2000000,
                2500000, 3000000, 5000000, 7500000, 10000000,
              ],
              { format: money, hint: 'Total sales for the last 12 months.' },
            )}
            {pick(
              'expenses',
              'Other monthly expenses',
              [
                0, 5000, 10000, 15000, 20000, 30000, 40000, 50000, 75000, 100000, 150000, 200000,
                300000, 500000,
              ],
              { format: money, hint: 'Include costs of goods and wages. Leave out rent.' },
            )}
            {pick(
              'stockValue',
              'Stock included',
              [
                0, 5000, 10000, 20000, 25000, 50000, 75000, 100000, 150000, 200000, 300000, 500000,
                1000000,
              ],
              { format: money, hint: 'Value of goods included in this sale. Choose ₹0 if none.' },
            )}
            <div className="field">
              <span>{t('Outstanding loan?')}</span>
              <div className="segments">
                {[false, true].map((v) => (
                  <button
                    type="button"
                    key={String(v)}
                    aria-pressed={v ? !!hasLoan : d.loan === 'None'}
                    onClick={() => {
                      setHasLoan(v)
                      c('loan', v ? '' : 'None')
                    }}
                  >
                    {t(v ? 'Yes' : 'No')}
                  </button>
                ))}
              </div>
              {!hasLoan && err.loan && (
                <small className="danger" role="alert">
                  {err.loan}
                </small>
              )}
            </div>
            {hasLoan &&
              pick(
                'loan',
                'Outstanding balance',
                [10000, 25000, 50000, 100000, 200000, 300000, 500000, 1000000],
                { format: money, wide: true },
              )}
            <div className="math wide">
              <div>
                <span>{t('Monthly profit')}</span>
                <strong>
                  {['annualRevenue', 'rent', 'expenses'].every((k) => /^\d+$/.test(d[k]))
                    ? money(profit(d))
                    : '—'}
                </strong>
              </div>
              <div>
                <span>{t('Annual ROI')}</span>
                <strong>
                  {['price', 'annualRevenue', 'rent', 'expenses'].every((k) =>
                    /^\d+$/.test(d[k]),
                  ) && +d.price > 0
                    ? roi(d) + '%'
                    : '—'}
                </strong>
              </div>
              <p className="fine wide">
                Estimated monthly profit uses annual revenue divided by 12, less rent and expenses.
                ROI compares annual profit with the asking price.
              </p>
            </div>
          </div>
        )}
        {step === 3 && (
          <div className="fields">
            <div className="wide">
              <h3>{t('What’s included')}</h3>
              <div className="chips">
                {includes.map((item) => (
                  <button
                    type="button"
                    key={item}
                    aria-pressed={d.included
                      .split(',')
                      .map((s) => s.trim())
                      .includes(item)}
                    onClick={() => {
                      const list = d.included
                        .split(',')
                        .map((v) => v.trim())
                        .filter(Boolean)
                      if (item === 'Stock' && list.includes(item) && Number(d.stockValue) > 0) {
                        notify('Set stock value to ₹0 in Finances to remove stock.')
                        return
                      }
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
            <div className="field wide">
              <span>{t('Reason for selling')}</span>
              <select
                name="reason"
                aria-label={t('Reason for selling')}
                value={
                  writeReason || (d.reason && !reasons.includes(d.reason)) ? 'custom' : d.reason
                }
                onChange={(e) => {
                  setWriteReason(e.target.value === 'custom')
                  c('reason', e.target.value === 'custom' ? '' : e.target.value)
                }}
              >
                <option value="">{t('Select')}</option>
                {reasons.map((r) => (
                  <option key={r}>{r}</option>
                ))}
                <option value="custom">{t('Other')}</option>
              </select>
              {(writeReason || (d.reason && !reasons.includes(d.reason))) && (
                <input
                  maxLength={240}
                  aria-label="Other reason"
                  value={d.reason}
                  onChange={(e) => c('reason', e.target.value)}
                />
              )}
              {err.reason && (
                <small role="alert" className="danger">
                  {err.reason}
                </small>
              )}
            </div>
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
              By submitting, you agree to share your contact details with buyers who have verified
              their email once your listing is approved.
            </InfoBox>
          </>
        )}
        <div className="spread form-end">
          <button
            type="button"
            className="text-link"
            disabled={busy}
            onClick={() => setStep(step - 1)}
          >
            <ChevronLeft size={17} />
            {t('Back')}
          </button>
          <button disabled={busy} className="btn primary">
            {t(step === 4 ? 'Submit for review' : 'Continue')}
            <ArrowRight size={18} />
          </button>
        </div>
      </form>
    </section>
  )
}
function ListingDesk({ admin = false }) {
  const { listings, changeStatus, t, notify, session } = useApp()
  const [scope, filter] = useState(admin ? 'pending' : 'all')
  const [modal, open] = useState(null)
  const all = listings.filter((s) => (admin ? s.status !== 'draft' : s.mine))
  const entries = all.filter((s) => scope === 'all' || s.status === scope)
  const [busy, setBusy] = useState(false)
  const change = async (s, status) => {
    if (busy) return
    setBusy(true)
    try {
      await changeStatus(s, status)
      open(null)
      notify(status === 'delete' ? 'Listing deleted.' : s.title + ' · ' + statuses[status])
    } catch (e) {
      open(null)
      notify(friendly(e))
    } finally {
      setBusy(false)
    }
  }
  async function review(s) {
    setBusy(true)
    try {
      open({ s: await fullListing(s) })
    } catch (e) {
      notify(friendly(e))
    } finally {
      setBusy(false)
    }
  }
  function actions(s) {
    const button = (name, status, condition = true, danger = false) =>
      condition && (
        <button
          disabled={busy}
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
            <button className="text-link" disabled={busy} onClick={() => review(s)}>
              {t('Review')}
            </button>
            {button(
              'Remove',
              'removed',
              !s.mine && ['active', 'pending', 'paused'].includes(s.status),
              true,
            )}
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
        <h1>{t(admin ? 'Review queue' : 'My listings')}</h1>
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
          ? 'Check the full video, photos, public text and contact details. Check ownership and phone details independently before approval. You cannot approve your own listings.'
          : 'Saving an edit takes a business offline until it is approved again.'}
      </InfoBox>
      {admin && (
        <div className="actions review-actions">
          <Action href="broker-review" label="Broker reviews" />
          <Action href="inbox" label="Support inbox" />
        </div>
      )}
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
      {!admin && session.admin && (
        <a className="text-link" href="#admin">
          {t('Review queue')} <ArrowRight size={16} />
        </a>
      )}
      {modal && (
        <Modal title={t(modal.name || 'Review')} close={() => open(null)}>
          {modal.status ? (
            <>
              <p>
                {modal.name} “{modal.s.title}”?
              </p>
              <div className="spread form-end">
                <button className="text-link" onClick={() => open(null)}>
                  Cancel
                </button>
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={() => change(modal.s, modal.status)}
                >
                  {modal.name}
                </button>
              </div>
            </>
          ) : (
            <>
              <Review s={modal.s} />
              {!modal.s.mine && modal.s.status === 'pending' && (
                <div className="spread form-end">
                  <button
                    className="text-link"
                    disabled={busy}
                    onClick={() => change(modal.s, 'returned')}
                  >
                    {t('Request changes')}
                  </button>
                  <button
                    className="btn primary"
                    disabled={busy}
                    onClick={() => change(modal.s, 'active')}
                  >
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
