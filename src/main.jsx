import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Search,
  ChevronDown,
  Globe2,
  Heart,
  Menu,
  UserRound,
  LayoutGrid,
  Store,
  House,
  PlusCircle,
  Check,
  ArrowRight,
  Handshake,
  Camera,
  PhoneCall,
  ClipboardCheck,
  ShoppingBag,
} from 'lucide-react'
import { Context, useApp, asset, Logo, Cards, Modal, Action, Back } from './ui.jsx'
import { emptyFilters } from './model.mjs'
import { languages, translate } from './language.mjs'
import { Categories, Browse, Detail } from './buyer.jsx'
import { Sell, Dashboard, Admin } from './seller.jsx'
import { Account, Profile, Help, SignOut } from './account.jsx'

import * as backend from './backend.mjs'
import { friendly } from './validation.mjs'
function Header() {
  const { t, lang, setLang, route, saved, filters, search, go, session } = useApp()
  const persona = session.uid
  const [dialog, setDialog] = useState('')
  const [term, setTerm] = useState(filters.q)
  useEffect(() => setTerm(filters.q), [filters.q, route])
  useEffect(() => setDialog(''), [route])
  function close() {
    setDialog('')
  }
  const links = [
    ['home', 'Home', House],
    ['categories', 'Buy', LayoutGrid],
    ['sell', 'Sell', PlusCircle],
    ['saved', 'Saved', Heart],
    [persona ? 'profile' : 'login', persona ? 'Profile' : 'Log in', UserRound],
  ]
  return (
    <>
      <header>
        <div className="container nav">
          <Logo />
          <form
            role="search"
            className="quick-search"
            onSubmit={(e) => {
              e.preventDefault()
              search({ q: term.trim() })
            }}
          >
            <input
              type="search"
              placeholder={t('Search businesses or locations')}
              aria-label={t('Search businesses or locations')}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
            <button className="square" aria-label={t('Search')}>
              <Search size={20} />
            </button>
          </form>
          <nav className="desktop-nav">
            <a href="#categories" className="navlink">
              <LayoutGrid size={18} />
              {t('Categories')}
            </a>
            <a href="#saved" className="navlink">
              <Heart size={19} fill={saved.length ? 'currentColor' : 'none'} />
              {t('Saved')}
              {saved.length ? ' (' + saved.length + ')' : ''}
            </a>
          </nav>
          <button
            className="navlink language"
            onClick={() => setDialog('languages')}
            aria-label={'Language, ' + languages[lang]}
          >
            <Globe2 size={19} />
            <span>{languages[lang]}</span>
            <ChevronDown size={15} />
          </button>
          <a href={persona ? '#profile' : '#login'} className="btn primary login">
            <UserRound size={18} />
            {t(persona ? 'Profile' : 'Log in')}
          </a>
          <button
            className="mobile-menu square"
            aria-label="Menu"
            onClick={() => setDialog('menu')}
          >
            <Menu />
          </button>
        </div>
      </header>
      <nav className="mobile-bottom">
        {links.map(([url, title, I]) => (
          <a
            key={url}
            className={
              route === url || (url === 'categories' && ['browse', 'business'].includes(route))
                ? 'here'
                : ''
            }
            href={'#' + url}
          >
            <I size={21} />
            {t(title)}
          </a>
        ))}
      </nav>
      {dialog === 'languages' && (
        <Modal title={t('Language')} close={close}>
          <div className="language-list">
            {Object.entries(languages).map(([code, label]) => (
              <button
                lang={code}
                key={code}
                className={lang === code ? 'selected' : ''}
                onClick={() => {
                  setLang(code)
                  close()
                }}
              >
                {label}
                {lang === code && <Check size={18} />}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {dialog === 'menu' && (
        <Modal title="VyaparDwar" close={close}>
          <div className="menu-items">
            {[
              ...links,
              ...(session.profile?.role === 'seller' ? [['dashboard', 'My listings', Store]] : []),
              ['help', 'Help', Handshake],
            ].map(([url, title, I]) => (
              <button
                key={url}
                onClick={() => {
                  close()
                  go(url)
                }}
              >
                <I size={20} />
                {t(title)}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </>
  )
}
function How() {
  const { t } = useApp()
  const [buy, setBuy] = useState(true)
  const steps = buy
    ? [
        [Search, 'Find a business', 'Search by category, location or price.'],
        [PhoneCall, 'Contact the owner', 'Log in to call or use WhatsApp.'],
        [Handshake, 'Meet and decide', 'Visit the shop and check the details.'],
      ]
    : [
        [Camera, 'List your business', 'Add photos, a price and your figures.'],
        [ClipboardCheck, 'Get approved', 'We review your listing before it goes live.'],
        [Handshake, 'Meet buyers', 'Discuss the sale and handover in person.'],
      ]
  return (
    <section className="how">
      <div className="container">
        <div className="how-title">
          <h2>{t('How it works')}</h2>
          <div className="segments">
            {['For buyers', 'For sellers'].map((word, i) => (
              <button key={i} aria-pressed={buy === !i} onClick={() => setBuy(!i)}>
                {t(word)}
              </button>
            ))}
          </div>
        </div>
        <ol className="steps">
          {steps.map(([I, name, desc], i) => (
            <li key={name}>
              <div className="step-icon">
                <I size={26} />
              </div>
              <div>
                <h3>
                  {i + 1}. {t(name)}
                </h3>
                <p>{t(desc)}</p>
              </div>
              {i < 2 && <ArrowRight className="flow" size={20} />}
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
function Home() {
  const { t, listings, search } = useApp()
  return (
    <>
      <section className="hero">
        <div
          className="hero-scene"
          aria-hidden="true"
          style={{ backgroundImage: 'url("' + asset('handover.webp') + '")' }}
        >
          <img
            src={asset('handover.webp')}
            alt=""
            className="handover-photo"
            width="1664"
            height="832"
            fetchPriority="high"
          />
        </div>
        <div className="container hero-grid">
          <div className="intro">
            <h1>
              {t('Buy or sell a running')} <span>{t('small business')}</span>
            </h1>
            <p>{t('Find an established business or a buyer for yours.')}</p>
            <div className="actions">
              <Action href="sell" icon={Store} primary label={t('Sell your business')} />
              <Action href="categories" label={t('Buy a business')} icon={ShoppingBag} />
            </div>
          </div>
        </div>
      </section>
      <How />
      <section className="container latest">
        <div className="spread section-title">
          <div className="heading-group">
            <h2>{t('Latest listings')}</h2>
          </div>
          <button className="text-link" onClick={() => search({})}>
            {t('View all')}
            <ArrowRight size={18} />
          </button>
        </div>
        {listings.length ? (
          <Cards items={listings.slice(0, 4)} />
        ) : (
          <div className="box empty">
            <Store size={30} />
            <h3>No businesses listed yet</h3>
            <p>Approved businesses will appear here.</p>
            <Action href="sell" label={t('Sell your business')} primary />
          </div>
        )}
      </section>
    </>
  )
}
function Saved() {
  const { saved, listings, t, toggle } = useApp()
  const items = listings.filter((s) => s.status === 'active' && saved.includes(s.id))
  const missing = saved.filter((id) => !items.some((s) => s.id === id))
  return (
    <section className="container page">
      <Back />
      <h1>{t('Saved')}</h1>
      {missing.map((id, i) => (
        <div className="spread box desk-row" key={id}>
          <p>Unavailable listing {i + 1}</p>
          <button className="text-link" onClick={() => toggle(id)}>
            Remove from saved
          </button>
        </div>
      ))}
      {items.length ? (
        <Cards items={items} />
      ) : (
        <div className="box empty">
          <Heart size={32} />
          <h2>{missing.length ? 'No active saved businesses' : t('No saved businesses')}</h2>
          <p>Use the heart on a listing to save it to your account.</p>
          <Action primary label={t('Buy a business')} href="categories" />
        </div>
      )}
    </section>
  )
}
function Footer() {
  const { t, session, persona } = useApp()
  return (
    <footer>
      <div className="container spread">
        <Logo />
        <div className="footer-links">
          {persona === 'seller' && <a href="#dashboard">{t('My listings')}</a>}
          <a href="#help">{t('Help')}</a>
          <a href="#privacy">Privacy</a>
          <a href="#terms">Terms</a>
          {session.admin && <a href="#admin">{t('Review queue')}</a>}
        </div>
      </div>
      <div className="container footer-note">
        Verify business details in person. All transactions take place offline.
      </div>
    </footer>
  )
}
function startingLang() {
  try {
    return Object.hasOwn(languages, localStorage.getItem('vs-language'))
      ? localStorage.getItem('vs-language')
      : 'en'
  } catch {
    return 'en'
  }
}
const screens = {
  home: Home,
  categories: Categories,
  browse: Browse,
  business: Detail,
  saved: Saved,
  login: Account,
  register: Account,
  forgot: Account,
  verify: Account,
  complete: Account,
  confirm: Account,
  reset: Account,
  profile: Profile,
  help: Help,
  privacy: Help,
  terms: Help,
  sell: Sell,
  dashboard: Dashboard,
  admin: Admin,
}

function Notice({ title, children }) {
  return (
    <section className="container page narrow">
      <Back />
      <div className="box form-box account">
        <h1>{title}</h1>
        {children}
      </div>
    </section>
  )
}
const params = new URLSearchParams(location.search)
const action = { mode: params.get('mode'), code: params.get('oobCode') }
if (action.code) {
  const screen =
    action.mode === 'resetPassword' ? 'reset' : action.mode === 'verifyEmail' ? 'confirm' : 'help'
  history.replaceState(null, '', location.pathname + '#' + screen)
}
function App() {
  const [path, setPath] = useState(location.hash.slice(1) || 'home')
  const [route, param, origin] = path.split('/')
  const [lang, setLang] = useState(startingLang)
  const [session, setSession] = useState({})
  const [ready, markReady] = useState(false)
  const [problem, setProblem] = useState('')
  const [data, setData] = useState({})
  const [filters, setFilters] = useState(emptyFilters)
  const [notice, notify] = useState('')
  const container = useRef()
  const revision = useRef(0)
  const persona = session.verified ? session.profile?.role : undefined
  const saved = session.saved || []
  const t = (key) => translate(key, lang)
  const go = (url) => {
    if (url === path) window.scrollTo(0, 0)
    else location.hash = url
  }
  const search = (vals) => {
    setFilters({ ...emptyFilters, ...vals })
    go('browse')
  }
  async function refresh(user = backend.current()) {
    const task = ++revision.current
    if (!user) setSession({})
    else setSession((prev) => (prev.uid === user.uid ? prev : {}))
    try {
      const next = await backend.session(user)
      if (task === revision.current) {
        setSession(next)
        setProblem('')
        markReady(true)
      }
    } catch (e) {
      if (task === revision.current) {
        setSession({})
        setProblem(friendly(e))
        markReady(true)
      }
      throw e
    }
  }
  useEffect(() => backend.watchUser((u) => refresh(u).catch(() => {})), [])
  const toggle = async (id) => {
    if (!persona) {
      go('login/contact/' + id)
      return
    }
    try {
      const remove = saved.includes(id)
      await backend.saveFavorite(id, remove)
      setSession((prev) =>
        prev.uid !== session.uid
          ? prev
          : {
              ...prev,
              saved: remove
                ? prev.saved.filter((s) => s !== id)
                : [...new Set([...prev.saved, id])],
            },
      )
      notify(remove ? 'Removed from saved businesses.' : 'Saved to your account.')
    } catch (e) {
      notify(friendly(e))
    }
  }
  const desk = route === 'dashboard' || (route === 'sell' && param && param !== 'new')
  const scope =
    desk && persona === 'seller'
      ? 'desk'
      : route === 'admin' && session.admin
        ? 'admin'
        : ['home', 'browse', 'business', 'saved'].includes(route)
          ? 'public'
          : null
  const key = scope
    ? JSON.stringify([path, scope, session.uid, route === 'saved' ? saved : null])
    : null
  useEffect(() => {
    let active = true
    if (!key || !ready) {
      setData({})
      return
    }
    const load = async () => {
      const listings =
        route === 'business'
          ? await backend.activeListing(param)
          : route === 'saved'
            ? await backend.bookmarkedListings(saved)
            : await backend.loadListings(scope, route === 'home')
      if (route === 'sell') {
        const i = listings.findIndex((s) => s.id === param)
        if (i !== -1) listings[i] = await backend.fullListing(listings[i])
      }
      if (route === 'business') {
        const item = listings.find((s) => s.id === param)
        if (item) item.photos = await backend.loadAlbum(item.id)
      }
      if (active) setData({ listings, key })
    }
    load().catch((e) => {
      if (active) setData({ key, error: friendly(e) })
    })
    return () => {
      active = false
    }
  }, [key, ready])
  const listings = (data.key === key && data.listings) || []
  const changeStatus = async (item, status) => {
    await backend.changeListing(item, status)
    setData((prev) =>
      prev.key !== key
        ? prev
        : {
            ...prev,
            listings:
              status === 'delete'
                ? prev.listings.filter((s) => s.id !== item.id)
                : prev.listings.map((s) => (s.id === item.id ? { ...s, status } : s)),
          },
    )
    // Refresh server timestamps so subsequent actions can check for concurrent edits.
    try {
      const items = await backend.loadListings(scope)
      setData((prev) => (prev.key === key ? { key, listings: items } : prev))
    } catch (e) {
      setData((prev) =>
        prev.key === key
          ? { key, error: 'Change saved. Refresh to get the latest listings.' }
          : prev,
      )
    }
  }
  useEffect(() => {
    document.documentElement.lang = lang
    try {
      localStorage.setItem('vs-language', lang)
    } catch {}
  }, [lang])
  useEffect(() => {
    history.scrollRestoration = 'manual'
    const move = () => setPath(location.hash.slice(1) || 'home')
    window.addEventListener('hashchange', move)
    return () => window.removeEventListener('hashchange', move)
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
    container.current.focus({ preventScroll: true })
    document.title =
      'VyaparDwar • ' +
      (route === 'home'
        ? t('Buy or sell a running') + ' ' + t('small business')
        : route.charAt(0).toUpperCase() + route.slice(1))
  }, [path])
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(''), 3500)
      return () => clearTimeout(timer)
    }
  }, [notice])
  const Screen = Object.hasOwn(screens, route) ? screens[route] : Home
  function content() {
    if (!ready)
      return (
        <p className="container page" role="status">
          Loading your account…
        </p>
      )
    const unrestricted = ['help', 'terms', 'privacy', 'forgot', 'reset', 'confirm'].includes(route)
    if (problem && !unrestricted)
      return (
        <Notice title="Couldn’t load your account">
          <p role="alert">{problem}</p>
          <button className="btn primary" onClick={() => location.reload()}>
            Retry
          </button>
          <SignOut />
        </Notice>
      )
    const privatePage =
      ['profile', 'verify', 'complete', 'saved', 'dashboard', 'admin'].includes(route) ||
      (route === 'sell' && param)
    const sellerPage = route === 'sell' || route === 'dashboard'
    if (privatePage && !session.uid)
      return (
        <Notice title="Log in to continue">
          <Action primary label="Log in" href={sellerPage ? 'login/seller' : 'login'} />
          <Action label="Create an account" href={sellerPage ? 'register/seller' : 'register'} />
        </Notice>
      )
    if (!unrestricted && session.uid && ['login', 'register'].includes(route))
      return (
        <Notice title="Your account">
          <Action primary href="profile" label="Continue to profile" />
          <SignOut />
        </Notice>
      )
    if ((privatePage || sellerPage) && session.uid) {
      if (!session.profile) return <Account key={'complete' + path} override="complete" />
      if (!session.verified) return <Account key={'verify' + path} override="verify" />
      if (['verify', 'complete'].includes(route)) return <Profile />
      if (sellerPage && persona !== 'seller')
        return (
          <Notice title="Seller account required">
            <p>You’re logged in as a buyer. Log out to use a seller account.</p>
            <SignOut />
          </Notice>
        )
      if (route === 'admin' && !session.admin)
        return (
          <Notice title="Access restricted">
            <p>Only authorised reviewers can open this page.</p>
          </Notice>
        )
    }
    if (key && data.key !== key)
      return (
        <p role="status" className="container page">
          Loading listings…
        </p>
      )
    if (key && data.error)
      return (
        <Notice title="Couldn’t load listings">
          <p role="alert">{data.error}</p>
          <button className="btn primary" onClick={() => location.reload()}>
            Retry
          </button>
        </Notice>
      )
    return <Screen key={path + (['reset', 'confirm'].includes(route) ? '' : session.uid || '')} />
  }
  return (
    <Context.Provider
      value={{
        t,
        lang,
        setLang,
        route,
        param,
        origin,
        go,
        saved,
        toggle,
        filters,
        setFilters,
        search,
        listings,
        changeStatus,
        persona,
        session,
        refresh,
        action,
        notify,
      }}
    >
      <a
        className="skip"
        href="#content"
        onClick={(e) => {
          e.preventDefault()
          container.current.focus()
        }}
      >
        Skip to content
      </a>
      <Header />
      <main id="content" tabIndex="-1" ref={container}>
        {content()}
      </main>
      <Footer />
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </Context.Provider>
  )
}
const root = createRoot(document.getElementById('root'))
backend
  .connect()
  .then(() => root.render(<App />))
  .catch(() =>
    root.render(
      <main className="container narrow page">
        <div className="box account form-box">
          <h1>VyaparDwar</h1>
          <p role="alert">
            The site couldn’t connect to its account service. Check your connection or try again
            later.
          </p>
          <button className="btn primary" onClick={() => location.reload()}>
            Retry
          </button>
        </div>
      </main>,
    ),
  )
