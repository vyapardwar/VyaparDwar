export function indianMobile(value) {
  const digits = String(value ?? '')
    .trim()
    .replace(/[\s()-]/g, '')
  const local = digits.replace(/^(?:\+?91|0)(?=\d{10}$)/, '')
  return /^[6-9]\d{9}$/.test(local) ? '+91' + local : ''
}

export function validateProfile(data) {
  const name = data.name.trim()
  const phone = indianMobile(data.phone)
  if (!name || name.length > 80) throw Error('Enter your full name.')
  if (!phone) throw Error('Enter a valid 10-digit Indian mobile number.')
  return { name, phone }
}

export function validatePassword(password, repeat) {
  if (password.length < 10 || password.length > 128 || !password.trim())
    throw Error('Choose a password with 10 to 128 characters.')
  if (password !== repeat) throw Error('The passwords don’t match. Please enter them again.')
}

export function friendly(e) {
  const errors = {
    'auth/email-already-in-use':
      'Unable to create an account with that email. Try logging in or resetting your password.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/invalid-credential': 'Check your email and password and try again.',
    'auth/user-not-found': 'Check your email and password and try again.',
    'auth/wrong-password': 'Check your email and password and try again.',
    'auth/invalid-login-credentials': 'Check your email and password and try again.',
    'auth/too-many-requests': 'Too many attempts. Please wait before trying again.',
    'auth/network-request-failed': 'Check your internet connection and try again.',
    'auth/weak-password': 'Choose a longer, stronger password.',
    'auth/password-does-not-meet-requirements':
      'Choose a stronger password that meets the account requirements.',
    'auth/expired-action-code': 'This link has expired. Request a new email.',
    'auth/invalid-action-code':
      'This link has expired or has already been used. Request a new email.',
    'auth/operation-not-allowed': 'Email login is unavailable. Please try again later.',
    'auth/user-disabled': 'This account is disabled.',
    'auth/user-token-expired': 'Your session expired. Please log in again.',
    'permission-denied': 'Access denied. Check your account, email verification and permissions.',
    'resource-exhausted': 'The service is busy. Please try again later.',
    unavailable: 'The database is unavailable. Please check your connection and try again.',
  }
  return (
    errors[e?.code] ||
    (e?.constructor === Error && !e.code
      ? e.message
      : 'Could not complete this request. Please try again.')
  )
}
