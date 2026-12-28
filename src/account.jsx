import { useState } from 'react'
import {
  ArrowRight,
  ShieldCheck,
  FileCheck2,
  UserRound,
  Mail,
  Phone,
  Store,
  Check,
} from 'lucide-react'
import { useApp, Back, Action, InfoBox, Field } from './ui.jsx'
const proof = [
  'Government-issued ID',
  'Proof of ownership or business activity',
  'GST certificate, if applicable',
  'Rental agreement, if applicable',
]
export function Account() {
  const { route, param, origin, go, t, setPersona } = useApp()
  const [reset, showReset] = useState(false)
  const [checked, set] = useState([])
  const register = route === 'register',
    verify = route === 'verify',
    forgot = route === 'forgot'
  const seller = param === 'seller'
  const contact = param === 'contact' && /^\d+$/.test(origin || '')
  const target = seller ? 'seller' : contact ? 'contact/' + origin : 'buyer'
  const title = register
    ? 'Create an account'
    : verify
      ? 'Verification'
      : forgot
        ? 'Reset password'
        : 'Log in'
  const back = verify
    ? 'register/' + target
    : forgot
      ? 'login/' + target
      : contact
        ? 'business/' + origin + '/browse'
        : seller
          ? 'sell'
          : 'home'
  function proceed() {
    if (forgot) {
      showReset(true)
      return
    }
    if (register) {
      go('verify/' + target)
      return
    }
    if (verify) {
      go('login/' + target)
      return
    }
    setPersona(seller ? 'seller' : 'buyer')
    go(seller ? 'sell/new' : contact ? 'business/' + origin + '/browse' : 'profile')
  }
  return (
    <section className="container narrow page">
      <Back to={back} />
      <article className="box form-box account">
        <div className="step-icon">
          {verify ? <ShieldCheck /> : forgot ? <Mail /> : <UserRound />}
        </div>
        <h1>{t(title)}</h1>
        {!verify && !forgot && !contact && (
          <div className="segments">
            {['buyer', 'seller'].map((v) => (
              <button key={v} aria-pressed={v === target} onClick={() => go(route + '/' + v)}>
                {t(v === 'seller' ? 'Seller' : 'Buyer')}
              </button>
            ))}
          </div>
        )}
        <InfoBox>
          Design preview only. Fields are locked and use examples. No login, uploads or emails are
          sent.
        </InfoBox>
        {verify ? (
          <div className="checklist">
            <div>
              <Mail size={18} /> Verify email by link
            </div>
            {seller && (
              <>
                <div>
                  <Phone size={18} /> Verify phone with a one-time code
                </div>
                <h3>Seller documents</h3>
                <p className="fine">
                  Select a document to preview the attached state. No files will be requested.
                </p>
                {proof.map((label, i) => (
                  <button
                    key={i}
                    aria-pressed={checked.includes(i)}
                    onClick={() =>
                      set(checked.includes(i) ? checked.filter((a) => a !== i) : [...checked, i])
                    }
                  >
                    <FileCheck2 size={19} />
                    <span>{label}</span>
                    {checked.includes(i) ? <Check size={18} /> : <span>+</span>}
                  </button>
                ))}
                <p className="fine">
                  Small businesses without formal paperwork can request a manual review with
                  alternative proof.
                </p>
              </>
            )}
          </div>
        ) : reset ? (
          <p role="status">
            The live site will send a reset link if the email is registered. No email was sent in
            the preview.
          </p>
        ) : (
          <div className="fields">
            {register && (
              <Field wide label={t('Full name')}>
                <input placeholder="Your full name" readOnly />
              </Field>
            )}
            <Field wide label={t('Email')}>
              <input placeholder="name@example.com" readOnly />
            </Field>
            {register && (
              <Field wide label={t('Phone number')}>
                <input placeholder="+91 XXXXX XXXXX" readOnly />
              </Field>
            )}
            {!forgot && (
              <Field wide label={t('Password')}>
                <input readOnly placeholder="••••••••••••" type="password" autoComplete="off" />
              </Field>
            )}
            {register && (
              <>
                <Field wide label={t('Confirm password')}>
                  <input type="password" autoComplete="off" readOnly placeholder="••••••••••••" />
                </Field>
                <label className="wide check-line">
                  <input type="checkbox" disabled />I agree to the terms and privacy policy
                </label>
              </>
            )}
          </div>
        )}
        {!register && !forgot && !verify && (
          <a className="text-link" href={'#forgot/' + target}>
            {t('Forgot password?')}
          </a>
        )}
        {reset ? (
          <Action primary label={t('Back')} href={'login/' + target} />
        ) : (
          <button className="btn primary w-full" onClick={proceed}>
            {t(
              forgot
                ? 'Preview reset'
                : register
                  ? 'Preview verification'
                  : verify
                    ? 'Go to login'
                    : seller
                      ? 'Preview listing form'
                      : contact
                        ? 'Preview contact options'
                        : 'Preview buyer profile',
            )}
            <ArrowRight size={17} />
          </button>
        )}
        {!forgot && !verify && (
          <a href={'#' + (register ? 'login' : 'register') + '/' + target} className="text-link">
            {t(register ? 'Log in' : 'Create an account')}
          </a>
        )}
      </article>
    </section>
  )
}
export function Profile() {
  const { persona, setPersona, go, t } = useApp()
  return (
    <section className="container page narrow">
      <Back />
      <div className="box form-box account">
        <h1>{t('Profile')}</h1>
        <InfoBox>
          {persona === 'seller' ? 'Seller' : 'Buyer'} profile preview. No personal data has been
          collected.
        </InfoBox>
        <Field label={t('Full name')}>
          <input readOnly placeholder="Your full name" />
        </Field>
        <Field label={t('Email')}>
          <input readOnly placeholder="name@example.com" />
        </Field>
        <Field label={t('Phone number')}>
          <input readOnly placeholder="+91 XXXXX XXXXX" />
        </Field>
        <div className="actions">
          <Action icon={Store} label={t('My listings')} href="dashboard" />
          <Action primary label={t('Saved')} href="saved" />
        </div>
        <button
          className="text-link"
          onClick={() => {
            setPersona('')
            go('home')
          }}
        >
          {t('Leave preview profile')}
        </button>
      </div>
    </section>
  )
}
const articles = {
  help: [
    'Help and safety',
    [
      'How can I buy a business?',
      'Choose a category or search for a city. Open a listing to compare the asking price, rent, sales, profit and support.',
    ],
    [
      'What should I check in person?',
      'Inspect the stock and equipment. Ask to see sales records, bills, outstanding loan details and rent receipts. Confirm any rental transfer with the landlord.',
    ],
    [
      'How do I protect my details?',
      'Avoid including names, phone numbers, street addresses or identifiable paperwork in public text and photos.',
    ],
    [
      'How does payment work?',
      'The platform connects buyers and sellers. Agree on the terms offline. Never share a password or one-time code.',
    ],
  ],
  privacy: [
    'Privacy in this preview',
    [
      'What is stored?',
      'Only your language preference can be remembered on this device. Sample data and edits are held in this tab until you reload.',
    ],
    [
      'What stays private?',
      'The preview has no real accounts, private addresses, document uploads or contact information. Use example listing details only.',
    ],
    [
      'Before launch',
      'The live service will need its own privacy notice, including storage, deletion and contact arrangements.',
    ],
  ],
  terms: [
    'Preview terms',
    [
      'Example data',
      'This offline design contains illustrative listings. They are unavailable for sale. The figures show how the calculator works.',
    ],
    [
      'Marketplace role',
      'Buyers and sellers will contact each other and agree on a deal offline. No payments are accepted here.',
    ],
    ['Before launch', 'Live marketplace terms will be provided separately.'],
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
      </div>
    </section>
  )
}
