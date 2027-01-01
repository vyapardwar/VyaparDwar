import { ProfileLinks } from './community.jsx'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
  UserRound,
  Mail,
  Store,
  LockKeyhole,
  CheckCircle2,
} from 'lucide-react'
import { useApp, Back, Action, InfoBox, Field } from './ui.jsx'
import * as backend from './backend.mjs'
import { friendly, validateProfile, validatePassword } from './validation.mjs'

function Password({ confirm = false, create = false }) {
  const { t } = useApp()
  const [visible, set] = useState(false)
  const label = t(confirm ? 'Confirm password' : 'Password')
  return (
    <div className="field wide">
      <label htmlFor={confirm ? 'repeat' : 'password'}>{label}</label>
      <div className="password-input">
        <input
          id={confirm ? 'repeat' : 'password'}
          name={confirm ? 'repeat' : 'password'}
          type={visible ? 'text' : 'password'}
          required
          autoComplete={create ? 'new-password' : 'current-password'}
          maxLength={create ? 128 : undefined}
          placeholder={create ? 'Enter password' : 'Your password'}
        />
        <button
          aria-label={(visible ? 'Hide ' : 'Show ') + label}
          type="button"
          onClick={() => set(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
      {create && !confirm && <small>Use 10 to 128 characters.</small>}
    </div>
  )
}
function Name({ value }) {
  const { t } = useApp()
  return (
    <Field wide label={t('Full name')}>
      <input
        name="name"
        autoComplete="name"
        defaultValue={value}
        required
        maxLength={80}
        placeholder="Your full name"
      />
    </Field>
  )
}
function Phone({ value }) {
  const { t } = useApp()
  return (
    <Field wide label={t('Phone number')} hint="Indian mobile number. No SMS will be sent.">
      <input
        name="phone"
        type="tel"
        autoComplete="tel"
        defaultValue={value}
        required
        maxLength={24}
        placeholder="+91 XXXXX XXXXX"
      />
    </Field>
  )
}
function Consent() {
  return (
    <label className="wide check-line">
      <input required name="terms" type="checkbox" />
      <span>
        I agree to the{' '}
        <a href="#terms" target="_blank" rel="noopener">
          terms
        </a>{' '}
        and{' '}
        <a href="#privacy" target="_blank" rel="noopener">
          privacy policy
        </a>
        .
      </span>
    </label>
  )
}
function ErrorMessage({ text }) {
  return text ? (
    <p className="account-error" role="alert">
      {text}
    </p>
  ) : null
}
export function Account({ override }) {
  const { route: page, param: part, origin, go, t, refresh, notify, session, action } = useApp()
  const route = override || page
  const param = override === 'verify' && session.profile?.role === 'seller' ? 'seller' : part
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  useEffect(() => {
    if (!cooldown) return
    const timer = setTimeout(() => setCooldown((n) => n - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [checked, setChecked] = useState(false)
  const register = route === 'register',
    forgot = route === 'forgot',
    verify = route === 'verify',
    finish = route === 'complete'
  const reset = route === 'reset',
    confirm = route === 'confirm'
  const role = param === 'seller' ? 'seller' : 'buyer'
  const contact = param === 'contact' && /^[A-Za-z0-9]{20}$/.test(origin || '')
  const category = role === 'seller' && /^([1-9]|1[0-4])$/.test(origin) ? origin : ''
  const target = contact ? 'contact/' + origin : category ? 'seller/' + category : role
  const destination =
    role === 'seller'
      ? category
        ? 'sell/new/' + category
        : 'dashboard'
      : contact
        ? 'business/' + origin + '/browse'
        : 'profile'
  const title = done
    ? done
    : register
      ? 'Create an account'
      : finish
        ? 'Complete your profile'
        : forgot
          ? 'Reset password'
          : verify
            ? 'Check your email'
            : reset
              ? 'Choose a new password'
              : confirm
                ? 'Verify your email'
                : 'Log in'
  useEffect(() => {
    if (!reset) return
    if (!action.code) {
      setError('Open the reset link in your email or request another link.')
      return
    }
    backend
      .checkReset(action.code)
      .then(() => setChecked(true))
      .catch((e) => setError(friendly(e)))
  }, [reset])
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const data = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true)
    setError('')
    try {
      if (forgot) {
        await backend.resetLink(data.email)
        setDone('Check your inbox')
      } else if (reset) {
        validatePassword(data.password, data.repeat)
        await backend.resetPassword(action.code, data.password)
        setDone('Password updated')
      } else if (confirm) {
        if (!action.code) throw Error('Open the verification link in your email.')
        await backend.verifyEmail(action.code)
        await refresh()
        setDone('Email verified')
      } else if (verify) {
        await backend.checkVerification()
        await refresh()
        go(destination)
      } else if (register || finish) {
        validateProfile(data)
        if (!data.terms) throw Error('Accept the terms and privacy policy to continue.')
        if (register) validatePassword(data.password, data.repeat)
        try {
          if (register) await backend.authenticate(() => backend.register(data, role))
          else await backend.createProfile(backend.current(), data, role)
        } catch (e) {
          if (register && backend.current()) {
            await refresh()
            go('complete/' + target)
            notify('Your login exists. Finish saving your profile to continue.')
            return
          }
          throw e
        }
        if (backend.current().emailVerified) {
          await refresh()
          go(destination)
          return
        }
        try {
          await backend.resend()
        } catch (e) {
          notify('We couldn’t send the email. Use Resend verification email to try again.')
        }
        await refresh()
        go('verify/' + target)
      } else {
        const result = await backend.authenticate(() => backend.login(data, role))
        await refresh()
        go(result === 'ready' ? destination : result + '/' + target)
      }
    } catch (e) {
      setError(friendly(e))
    } finally {
      setBusy(false)
    }
  }
  async function resend() {
    setBusy(true)
    setError('')
    try {
      await backend.resend()
      setCooldown(60)
      notify('Verification email sent. Check your inbox and spam folder.')
    } catch (e) {
      setError(friendly(e))
    } finally {
      setBusy(false)
    }
  }
  const Icon = done
    ? CheckCircle2
    : reset
      ? LockKeyhole
      : verify || confirm
        ? ShieldCheck
        : forgot
          ? Mail
          : UserRound
  const showRole = (register || route === 'login' || finish) && !contact
  const back = forgot
    ? 'login/' + target
    : contact
      ? 'business/' + origin + '/browse'
      : role === 'seller'
        ? 'sell'
        : 'home'
  const loginHref = 'login/' + target
  return (
    <section className="container narrow page">
      <Back to={back} />
      <form className="box form-box account" onSubmit={submit}>
        <div className="step-icon">
          <Icon />
        </div>
        <h1>{t(title)}</h1>
        {done ? (
          <>
            <p role="status">
              {forgot
                ? 'If that email is registered, a password reset link will arrive shortly. Check your spam folder too.'
                : reset
                  ? 'Use your new password the next time you log in.'
                  : 'Your email has been verified. You can now use your account.'}
            </p>
            <Action
              primary
              label={t(session.uid && !reset ? 'Profile' : 'Go to login')}
              href={session.uid && !reset ? 'profile' : loginHref}
            />
            {forgot && (
              <button type="button" className="text-link" onClick={() => setDone('')}>
                Try another email
              </button>
            )}
          </>
        ) : verify ? (
          <>
            <p>
              Look for a verification email at <strong>{session.email}</strong>, open the link, then
              return here. If you don’t see it, check spam or resend it below.
            </p>
            <ErrorMessage text={error} />
            <button className="btn primary" disabled={busy}>
              I’ve verified my email <ArrowRight size={18} />
            </button>
            <button
              type="button"
              disabled={busy || cooldown > 0}
              onClick={resend}
              className="text-link"
            >
              {cooldown ? 'Resend in ' + cooldown + 's' : 'Resend verification email'}
            </button>
            <SignOut />
          </>
        ) : confirm ? (
          <>
            <p>Confirm that this is your email address to finish setting up your account.</p>
            <ErrorMessage text={error} />
            {error && <Action label="Return to account" href="profile" />}
            <button className="btn primary" disabled={busy}>
              Verify my email
            </button>
          </>
        ) : reset ? (
          <>
            {checked ? (
              <>
                <Password create />
                <Password create confirm />
                <button className="btn primary" disabled={busy}>
                  Update password
                </button>
              </>
            ) : (
              !error && <p>Checking your link…</p>
            )}
            <ErrorMessage text={error} />
            <a className="text-link" href="#forgot">
              Request a new link
            </a>
          </>
        ) : (
          <>
            {showRole && (
              <div className="segments">
                {['buyer', 'seller'].map((v) => (
                  <button
                    type="button"
                    key={v}
                    disabled={busy}
                    aria-pressed={v === role}
                    onClick={() => go(route + '/' + v)}
                  >
                    {t(v === 'buyer' ? 'Buyer' : 'Seller')}
                  </button>
                ))}
              </div>
            )}
            {contact && <p>Use your buyer account to view seller contact details.</p>}
            {forgot && (
              <p>Enter your registered email and we’ll send you a link to choose a new password.</p>
            )}
            <div className="fields">
              {(register || finish) && <Name />}
              {finish ? (
                <p className="wide">{session.email}</p>
              ) : (
                <Field wide label={t('Email')}>
                  <input
                    name="email"
                    type="email"
                    maxLength={254}
                    placeholder="name@example.com"
                    required
                    autoComplete={register || forgot ? 'email' : 'username'}
                  />
                </Field>
              )}
              {(register || finish) && <Phone />}
              {!forgot && !finish && <Password create={register} />}
              {register && <Password create confirm />}
              {(register || finish) && <Consent />}
            </div>
            {route === 'login' && (
              <a className="text-link" href={'#forgot/' + target}>
                {t('Forgot password?')}
              </a>
            )}
            <ErrorMessage text={error} />
            <button className="btn primary w-full" disabled={busy}>
              {busy
                ? 'Please wait…'
                : t(
                    forgot
                      ? 'Send reset link'
                      : register
                        ? 'Create an account'
                        : finish
                          ? 'Save profile'
                          : 'Log in',
                  )}
              <ArrowRight size={17} />
            </button>
            {finish ? (
              <SignOut />
            ) : (
              <a
                href={'#' + (register || forgot ? 'login' : 'register') + '/' + target}
                className="text-link"
              >
                {t(register || forgot ? 'Log in' : 'Create an account')}
              </a>
            )}
          </>
        )}
      </form>
    </section>
  )
}
export function SignOut() {
  const { go, notify, t } = useApp()
  return (
    <button
      type="button"
      className="text-link"
      onClick={async () => {
        try {
          await backend.logout()
          go('home')
        } catch (e) {
          notify(friendly(e))
        }
      }}
    >
      {t('Log out')}
    </button>
  )
}
export function Profile() {
  const { session, refresh, notify, t } = useApp()
  const [busy, set] = useState(false)
  const [error, fail] = useState('')
  const p = session.profile
  async function save(e) {
    e.preventDefault()
    set(true)
    fail('')
    try {
      await backend.editProfile(Object.fromEntries(new FormData(e.currentTarget)))
      await refresh()
      notify('Profile updated.')
    } catch (e) {
      fail(friendly(e))
    } finally {
      set(false)
    }
  }
  return (
    <section className="container page narrow">
      <Back />
      <form className="box form-box account" onSubmit={save}>
        <h1>{t('Profile')}</h1>
        <InfoBox>
          {t(p.role === 'seller' ? 'Seller' : 'Buyer')} · Email verified
          <br />
          {session.email}
        </InfoBox>
        <Name value={p.name} />
        <Phone value={p.phone} />
        <ErrorMessage text={error} />
        <button className="btn primary" disabled={busy}>
          {t('Save profile')}
        </button>
        <div className="actions">
          {p.role === 'seller' && <Action icon={Store} label={t('My listings')} href="dashboard" />}

          {session.admin && <Action primary label={t('Review queue')} href="admin" />}
        </div>
        <a className="text-link" href={'#forgot/' + p.role}>
          {t('Reset password')}
        </a>
        <SignOut />
      </form>
      <div className="box profile-more">
        <ProfileLinks />
      </div>
    </section>
  )
}

const articles = {
  about: [
    'About VyaparDwar',
    [
      'What we do',
      'We help people discover running businesses in India and connect with owners and local brokers. Search by budget and neighbourhood, review the shop details and arrange a visit.',
    ],
    [
      'How sales work',
      'Sellers set their own prices. Both parties verify the business and arrange the handover offline. VyaparDwar does not collect deposits or handle sale proceeds.',
    ],
  ],
  cookies: [
    'Cookie policy',
    [
      'Remembering your choices',
      'This site saves the selected language in local storage. Firebase Authentication uses browser storage to keep you signed in.',
    ],
    [
      'Managing storage',
      'Log out before using a shared device. Clearing site data in your browser removes saved settings and can sign you out. Your account and listings remain in Firebase.',
    ],
    [
      'External services',
      'WhatsApp and other sites you open may use their own cookies and storage.',
    ],
  ],

  help: [
    'Help and safety',
    [
      'How do I contact a seller?',
      'Register as a buyer, verify your email, log in and select Show seller details on an active listing. Check the details before arranging a visit.',
    ],
    [
      'How do I list a business?',
      'Tap Sell, choose the shop type and log in with a verified seller account. Add a walkthrough if you like and at least one photo. Fill in the location, selling price, figures and handover details. You can save drafts. The review queue is private until someone approves your listing.',
    ],
    [
      'How do I find or list a broker?',
      'Open Brokers and enter your area, city or PIN. Choose List as a broker to apply with a verified account. Your business number becomes public after review. Edits require another review.',
    ],
    [
      'What video can I upload?',
      'For the best compatibility, use a short MP4. Clips up to 15 seconds and 900 KB can keep sound. Larger clips up to 100 MB are compressed to a silent preview on supported browsers. Check the preview before submitting.',
    ],
    [
      'How do I recover my account?',
      'Choose Forgot password on the login screen. Use the link in the email and log in again. If the link has expired, request another.',
    ],
    [
      'What should I check in person?',
      'Check ownership, inventory, sales records, liabilities and lease terms independently. Review does not guarantee a business or its figures. Never share a password or one-time code.',
    ],
  ],
  privacy: [
    'Privacy policy',
    [
      'Account data',
      'We use Google Firebase Authentication to manage accounts and send verification and reset emails. Firestore stores your name, email, mobile number, account type, acceptance timestamp, saved businesses and any listings. Login information and your language preference are remembered on this device. Log out on shared devices.',
    ],
    [
      'Listing visibility',
      'Approved listing details, financial figures, photos, walkthroughs and approximate location are public. Sellers share their listing contact name, optional portrait, phone number and exact address with verified-email buyers while the listing is active. Reviewers can access submitted listing details. Keep private information out of descriptions, photos and videos.',
    ],
    [
      'Brokers and support',
      'With permission, approved brokers share their name, number and service area publicly. Remove your card under Brokers. Support requests share your account email and latest message with reviewers until resolved.',
    ],
    [
      'Your choices',
      'Edit your name or mobile number on your profile. Listing contact information is saved separately. Edit or remove your listings under My listings. Removing a saved business clears it from your saved list.',
    ],
    [
      'External apps',
      'Calling a seller or using WhatsApp opens an external service. Its own privacy practices apply.',
    ],
  ],
  terms: [
    'Terms of use',
    [
      'Using the marketplace',
      'Use accurate details and only list businesses you are authorised to sell. Upload videos and photos you have permission to share. Do not publish identity documents or private contact details in your public listing.',
    ],
    [
      'Contact and review',
      'Use contact details only to discuss a genuine purchase. Do not collect, resell or spam contact information. Listings may be returned or removed during review.',
    ],
    [
      'Transactions',
      'VyaparDwar introduces buyers and sellers. Figures are seller estimates. Verify the details independently and arrange any transaction offline. This website does not collect payments.',
    ],
  ],
}
export function Help() {
  const { route } = useApp()
  const [title, ...qa] = articles[route]
  return (
    <section className="page container wizard">
      <Back />
      <div className="box article">
        <h1>{title}</h1>
        {qa.map(([q, a]) => (
          <section key={q}>
            <h3>{q}</h3>
            <p>{a}</p>
          </section>
        ))}
        <a className="text-link" href="#contact">
          Contact us <ArrowRight size={16} />
        </a>
      </div>
    </section>
  )
}
