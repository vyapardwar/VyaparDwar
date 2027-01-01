export const MAX = 3500000
export const budgets = [0, 50000, 100000, 300000, 500000, 700000, 1000000, 1500000, 2500000, MAX]
export const money = (n) => (n < 0 ? '−' : '') + '₹' + Math.abs(n).toLocaleString('en-IN')
export const annual = (s) => (s.annualRevenue ? Number(s.annualRevenue) : Number(s.sales) * 12)
export const annualProfit = (s) => annual(s) - (Number(s.rent) + Number(s.expenses)) * 12
export const profit = (s) => Math.round(annualProfit(s) / 12)
export const roi = (s) =>
  Number(s.price) > 0 ? Math.round(((annualProfit(s) * 100) / Number(s.price)) * 10) / 10 : null
export const statuses = {
  draft: 'Draft',
  pending: 'In review',
  active: 'Listed',
  paused: 'Paused',
  returned: 'Changes requested',
  sold: 'Sold',
  removed: 'Removed',
}
export const categories = [
  'All businesses',
  'Cafés & restaurants',
  'Salon & beauty',
  'Kirana & grocery',
  'Clothing & fashion',
  'Street food',
  'Coaching & tuition',
  'Sweet shops',
  'Mobile & electronics',
  'Gyms & fitness',
  'Retail stores',
  'Repair services',
  'Manufacturing',
  'Online businesses',
  'Other businesses',
]
export const states = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
]
export const placeFields = {
  state: 'State',
  city: 'City',
  area: 'Area',
  pin: 'PIN code',
  landmark: 'Nearby landmark',
}
export const emptyFilters = {
  q: '',
  category: '',
  min: '',
  max: '',
  ...Object.fromEntries(Object.keys(placeFields).map((k) => [k, ''])),
}
export const includes = [
  'Furniture',
  'Equipment',
  'Stock',
  'Customer introductions',
  'Rental arrangement',
  'Training',
]
export const blank = {
  title: '',
  category: '',
  otherCategory: '',
  sqft: '',
  annualRevenue: '',
  stockValue: '',
  description: '',
  photos: [],
  years: '',
  area: '',
  city: '',
  state: '',
  pin: '',
  landmark: '',
  price: '',
  sales: '',
  rent: '',
  expenses: '',
  loan: '',
  reason: '',
  included: '',
  support: '1 month',
  mine: true,
  status: 'draft',
}
function norm(a) {
  return String(a ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}
export function matches(s, f) {
  if (
    s.status !== 'active' ||
    (f.category && s.category !== f.category) ||
    s.price < Number(f.min || 0) ||
    s.price > Number(f.max || MAX)
  )
    return false
  if (
    !Object.keys(placeFields).every((k) =>
      k === 'state' ? !f[k] || s[k] === f[k] : norm(s[k]).includes(norm(f[k])),
    )
  )
    return false
  const text = norm(
    [
      s.title,
      s.otherCategory,
      categories[s.category],
      s.city,
      s.state,
      s.area,
      s.pin,
      s.landmark,
      s.description,
    ].join(' '),
  )
  return norm(f.q)
    .split(/\s+/)
    .every((w) => text.includes(w))
}
export function checkStep(d, n) {
  const e = {}
  const required = (keys) =>
    keys.forEach((k) => {
      if (!String(d[k] ?? '').trim()) e[k] = 'Please fill in this field.'
    })
  if (n === 0) {
    required(['category', 'title', 'years'])
    if (!/^([1-9]|1[0-4])$/.test(d.category)) e.category = 'Select a shop type.'
    if (d.category === '14') required(['otherCategory'])
    if (!d.photos.length) e.photos = 'Choose at least one shop photo.'
    if (!e.years && !/^\d{1,3}$/.test(String(d.years))) e.years = 'Enter zero or more years.'
  }
  if (n === 1) {
    required(['state', 'city', 'area', 'pin'])
    if ('sqft' in d && !/^[1-9]\d{0,6}$/.test(d.sqft))
      e.sqft = 'Select the floor area or enter a whole number.'
    if (!/^[1-9]\d{5}$/.test(d.pin)) e.pin = 'Enter a six-digit PIN code, like 248001.'
  }
  if (n === 2) {
    for (const k of [
      'price',
      ...('annualRevenue' in d ? ['annualRevenue', 'stockValue'] : ['sales']),
      'rent',
      'expenses',
    ]) {
      if (!/^\d{1,10}$/.test(d[k])) e[k] = 'Use whole rupees, like 15000. Enter 0 if none.'
    }
    if (!/^\d+$/.test(d.price) || Number(d.price) < 1 || Number(d.price) > MAX)
      e.price = 'Enter an asking price between ₹1 and ' + money(MAX) + '.'
    required(['loan'])
    if ('annualRevenue' in d && d.loan !== 'None' && !/^[1-9]\d{0,9}$/.test(d.loan))
      e.loan = 'Choose No or enter the outstanding balance.'
  }
  if (n === 3) required(['included', 'reason', 'support'])
  return e
}
