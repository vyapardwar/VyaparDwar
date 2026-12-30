import { Showcase } from './media.jsx'
import { loadContact } from './backend.mjs'
import { friendly } from './validation.mjs'
import { useState } from 'react'
import {
  LayoutGrid,
  Coffee,
  Scissors,
  ShoppingBasket,
  Shirt,
  Soup,
  GraduationCap,
  Candy,
  Smartphone,
  Dumbbell,
  Store,
  Wrench,
  Factory,
  Monitor,
  Layers,
  SlidersHorizontal,
  MapPin,
  Phone,
  MessageCircle,
  LockKeyhole,
  Search,
  ArrowRight,
  X,
} from 'lucide-react'
import { Back, Action, Save, Field, Cards, useApp, photo, Modal } from './ui.jsx'
import {
  emptyFilters,
  MAX,
  annual,
  money,
  profit,
  roi,
  categories,
  matches,
  budgets,
  states,
  placeFields,
} from './model.mjs'
const icons = [
  LayoutGrid,
  Coffee,
  Scissors,
  ShoppingBasket,
  Shirt,
  Soup,
  GraduationCap,
  Candy,
  Smartphone,
  Dumbbell,
  Store,
  Wrench,
  Factory,
  Monitor,
  Layers,
]
const shortNames = [
  'All businesses',
  'Cafés',
  'Salons',
  'Kirana',
  'Clothing',
  'Street food',
  'Coaching',
  'Sweet shops',
  'Mobiles',
  'Gyms',
  'Retail',
  'Repairs',
  'Factories',
  'Online',
  'Other',
]
export function ShopGrid({ onChoose, compact = false, chosen }) {
  const { t, lang } = useApp()
  return (
    <div className="shop-grid">
      {categories.slice(1, compact ? 9 : undefined).map((label, j) => {
        const i = j + 1,
          Icon = icons[i]
        return (
          <button
            type="button"
            key={i}
            aria-label={t(label)}
            aria-pressed={chosen === undefined ? undefined : chosen === String(i)}
            onClick={() => onChoose(String(i))}
          >
            {j < 8 ? (
              <img src={'assets/shop-' + j + '.webp'} width="200" height="150" alt="" />
            ) : (
              <span className="shop-icon">
                <Icon />
              </span>
            )}
            <span>{t(['en', 'hi'].includes(lang) ? shortNames[i] : label)}</span>
          </button>
        )
      })}
    </div>
  )
}
export function Categories() {
  const { t, search } = useApp()
  return (
    <section className="container page shop-picker">
      <Back />
      <div className="spread">
        <h1>{t('Buy a business')}</h1>
        <button className="text-link" onClick={() => search({})}>
          {t('View all')} <ArrowRight size={17} />
        </button>
      </div>
      <p className="lead">{t('Choose a category')}</p>
      <ShopGrid onChoose={(category) => search({ category })} />
      <button className="btn outline" onClick={() => search({})}>
        <LayoutGrid size={18} />
        {t('All businesses')}
      </button>
    </section>
  )
}
export function LocationFields({ values, change, errors = {}, examples = false }) {
  const { t } = useApp()
  const hints = { city: 'Pune', area: 'Koregaon Park', pin: '411001', landmark: 'Osho Garden' }
  return Object.entries(placeFields).map(([key, label]) => (
    <Field key={key} label={t(label)} error={errors[key]}>
      {key === 'state' ? (
        <select value={values.state} onChange={(e) => change(key, e.target.value)}>
          <option value="">{examples ? t('Choose state') : t('All states')}</option>
          {states.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      ) : (
        <input
          type="text"
          maxLength={key === 'pin' ? 6 : 70}
          inputMode={key === 'pin' ? 'numeric' : undefined}
          placeholder={(examples ? 'e.g. ' : '') + hints[key]}
          value={values[key]}
          onChange={(e) => change(key, e.target.value)}
        />
      )}
    </Field>
  ))
}
function FilterForm({ onApply }) {
  const { filters, setFilters, t } = useApp()
  const [f, set] = useState(filters)
  const [error, showError] = useState('')
  const change = (k, v) => {
    set((old) => ({ ...old, [k]: v }))
    showError('')
  }
  function apply(e) {
    e.preventDefault()
    if (
      [f.min, f.max].some((x) => x !== '' && (!/^\d+$/.test(x) || +x > MAX)) ||
      +(f.min || 0) > +(f.max || MAX)
    ) {
      showError('Enter a range from ₹0 to ₹35,00,000, with the lower price first.')
      return
    }
    if (f.pin && !/^[1-9]\d{5}$/.test(f.pin)) {
      showError('Enter a six-digit PIN code.')
      return
    }
    setFilters(f)
    onApply()
  }
  const range = budgets
    .slice(1)
    .findIndex((n, i) => String(budgets[i]) === f.min && String(n) === f.max)
  return (
    <form className="filter-form" noValidate onSubmit={apply}>
      <div className="spread">
        <h3>{t('Filters')}</h3>
        <button
          type="button"
          className="text-link"
          onClick={() => {
            set(emptyFilters)
            showError('')
            setFilters(emptyFilters)
          }}
        >
          {t('Clear all')}
        </button>
      </div>
      <Field label={t('Category')}>
        <select value={f.category} onChange={(e) => change('category', e.target.value)}>
          {categories.map((c, i) => (
            <option value={i || ''} key={c}>
              {t(c)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('Price range')}>
        <select
          value={range}
          onChange={(e) => {
            let i = +e.target.value
            change('min', i < 0 ? '' : String(budgets[i]))
            change('max', i < 0 ? '' : String(budgets[i + 1]))
          }}
        >
          <option value="-1">{t('Custom range')}</option>
          {budgets.slice(1).map((n, i) => (
            <option value={i} key={n}>
              {money(budgets[i])} – {money(n)}
            </option>
          ))}
        </select>
      </Field>
      <div className="pair">
        {['min', 'max'].map((k, i) => (
          <Field label={t(i ? 'Max (₹)' : 'Min (₹)')} key={k}>
            <input
              inputMode="numeric"
              placeholder={i ? '35,00,000' : '0'}
              value={f[k]}
              onChange={(e) => change(k, e.target.value.replaceAll(',', ''))}
            />
          </Field>
        ))}
      </div>
      <LocationFields values={f} change={change} />
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      <button className="btn primary">{t('Apply filters')}</button>
    </form>
  )
}
export function Browse() {
  const { listings, filters, setFilters, t, search } = useApp()
  const [sort, setSort] = useState('latest')
  const [open, setOpen] = useState(false)
  const results = listings.filter((s) =>
    matches({ ...s, description: [s.description, t(categories[s.category])].join(' ') }, filters),
  )
  if (sort !== 'latest')
    results.sort((a, b) => (sort === 'high' ? b.price - a.price : a.price - b.price))
  const clear = () => search({})
  const chips = Object.entries(filters).filter(([, v]) => v !== '')
  return (
    <section className="container page">
      <Back to="categories">{t('Categories')}</Back>
      <div className="spread">
        <h1>{t(categories[+filters.category])}</h1>
      </div>
      <div className="results-layout">
        <aside className="box filters">
          <FilterForm key={JSON.stringify(filters)} onApply={() => window.scrollTo(0, 0)} />
        </aside>
        <div className="results">
          <div className="spread sort">
            <button className="btn outline mobile-filter" onClick={() => setOpen(true)}>
              <SlidersHorizontal size={18} />
              {t('Filters')}
            </button>
            <span aria-live="polite">
              {results.length} {t('found')}
            </span>
            <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="latest">{t('Latest first')}</option>
              <option value="low">{t('Lowest price')}</option>
              <option value="high">{t('Highest price')}</option>
            </select>
          </div>
          {chips.length > 0 && (
            <div className="chips">
              {chips.map(([k, v]) => (
                <button key={k} onClick={() => setFilters({ ...filters, [k]: '' })}>
                  {k === 'category'
                    ? t(categories[v])
                    : k === 'min' || k === 'max'
                      ? t(k === 'min' ? 'Min (₹)' : 'Max (₹)') + ' ' + money(+v)
                      : v}
                  <X size={14} />
                </button>
              ))}
            </div>
          )}
          {results.length ? (
            <Cards items={results} />
          ) : (
            <div className="box empty">
              <Search size={30} />
              <h2>{t('No matching businesses')}</h2>
              <p>Try a different city or clear your filters. Only active businesses appear here.</p>
              <button className="btn primary" onClick={clear}>
                {t('Clear all')}
              </button>
            </div>
          )}
        </div>
      </div>
      {open && (
        <Modal title={t('Search')} close={() => setOpen(false)}>
          <FilterForm
            onApply={() => {
              setOpen(false)
              window.scrollTo(0, 0)
            }}
          />
        </Modal>
      )}
    </section>
  )
}
export function Figures({ s }) {
  const { t } = useApp()
  return (
    <div className="figures">
      {[
        ...(s.sqft ? [[t('Shop area'), Number(s.sqft).toLocaleString('en-IN') + ' sq ft']] : []),
        [t('Annual revenue'), money(annual(s))],
        [t('Monthly sales'), money(Math.round(annual(s) / 12))],
        ...(s.stockValue != null && s.stockValue !== ''
          ? [[t('Stock included'), money(+s.stockValue)]]
          : []),
        [t('Monthly rent'), money(+s.rent)],
        [t('Other expenses'), money(+s.expenses)],
        [t('Monthly profit'), money(profit(s))],
        [t('Annual ROI'), roi(s) === null ? '—' : roi(s) + '%'],
        [t('Loan or mortgage'), /^\d+$/.test(s.loan) ? money(+s.loan) + ' outstanding' : s.loan],
      ].map(([label, value]) => (
        <div key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
}
export function Detail() {
  const { t, listings, param, origin, persona, notify } = useApp()
  const s = listings.find((it) => it.id === param && it.status === 'active')
  const [contact, setContact] = useState(null)
  const [busy, setBusy] = useState(false)
  const to = ['home', 'browse', 'saved'].includes(origin) ? origin : 'browse'
  if (!s)
    return (
      <section className="page container">
        <Back />
        <h1>This listing is unavailable</h1>
        <Action href="categories" label={t('Buy a business')} primary />
      </section>
    )
  async function reveal() {
    setBusy(true)
    try {
      setContact(await loadContact(s.id))
    } catch (e) {
      notify(friendly(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="container page">
      <Back to={to}>
        {t(to === 'home' ? 'Home' : to === 'saved' ? 'Saved' : 'Back to results')}
      </Back>
      <div className="details shop-detail">
        <Showcase s={s} />
        <article className="box summary">
          <div className="spread">
            <span className="sample">{s.otherCategory || t(categories[s.category])}</span>
            <Save id={s.id} />
          </div>
          <h1>{s.title}</h1>
          <p className="location flex items-center gap-1">
            <MapPin size={17} />
            {s.area}, {s.city}, {s.state} · {s.pin}
          </p>
          <p className="big-price">
            {money(+s.price)} <small>{t('Asking price')}</small>
          </p>
          <Figures s={s} />
          <p className="fine">{t("Estimate based on seller's figures")}</p>
          <p className="fine">
            ROI is one year’s estimated profit as a percentage of the asking price, after rent and
            other expenses.
          </p>
          <div className="contact">
            {!persona ? (
              <>
                <Action
                  primary
                  icon={LockKeyhole}
                  label={t('Log in to contact seller')}
                  href={'login/contact/' + s.id}
                />
                <p className="fine">{t('Name, phone and address are private.')}</p>
              </>
            ) : persona !== 'buyer' && !s.mine ? (
              <p>Log in with a buyer account to see the seller’s contact details.</p>
            ) : !contact ? (
              <button className="btn primary w-full" disabled={busy} onClick={reveal}>
                Show seller details
              </button>
            ) : (
              <>
                <p>
                  {contact.portrait && (
                    <img className="portrait" src={contact.portrait} alt="Seller" />
                  )}
                  <strong>{contact.sellerName}</strong>
                  <br />
                  {contact.sellerPhone} · Unverified phone
                  <br />
                  {contact.address}
                </p>
                <div className="actions">
                  <a className="btn primary" href={'tel:' + contact.sellerPhone}>
                    <Phone size={17} />
                    {t('Call seller')}
                  </a>
                  <a
                    className="btn outline"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={
                      'https://wa.me/' +
                      contact.sellerPhone.slice(1) +
                      '?text=' +
                      encodeURIComponent(
                        'Hi, is your business “' +
                          s.title +
                          '” in ' +
                          s.city +
                          ' on VyaparDwar still available?',
                      )
                    }
                  >
                    <MessageCircle size={17} />
                    WhatsApp
                  </a>
                </div>
              </>
            )}
          </div>
        </article>
        <div className="box handover">
          <h2>{t('About the business')}</h2>
          <p>
            {s.description || s.otherCategory || t(categories[s.category])} · {s.years} {t('years')}
          </p>
          <h3>{t('What’s included')}</h3>
          <p>{s.included}</p>
          <h3>{t('Reason for selling')}</h3>
          <p>{s.reason}</p>
          <h3>{t('Handover support')}</h3>
          <p>{s.support}</p>
          <a className="text-link" href="#help">
            Meeting a seller safely <ArrowRight size={16} />
          </a>
        </div>
      </div>
    </section>
  )
}
