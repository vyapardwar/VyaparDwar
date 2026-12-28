// The data below is fictional. No seller identities or contact details are included.
export const MAX = 3500000
export const budgets = [0, 50000, 100000, 300000, 500000, 700000, 1000000, 1500000, 2500000, MAX]
export const money = (n) => (n < 0 ? '−' : '') + '₹' + Math.abs(n).toLocaleString('en-IN')
export const profit = (s) => Number(s.sales) - Number(s.rent) - Number(s.expenses)
export const roi = (s) =>
  Number(s.price) > 0 ? Math.round(((profit(s) * 1200) / Number(s.price)) * 10) / 10 : null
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
const fixtures = [
  [
    'Neighbourhood café',
    'Koregaon Park',
    'Pune',
    'Maharashtra',
    '411001',
    'Osho Garden',
    650000,
    26000,
    180000,
    129000,
    'Coffee machine, grinder, tables, chairs and kitchen equipment',
    'Moving to another city',
    '2 months',
    4,
  ],
  [
    'Unisex salon',
    'Rajpur Road',
    'Dehradun',
    'Uttarakhand',
    '248001',
    'Clock Tower',
    300000,
    15000,
    80000,
    45000,
    'Four styling chairs, mirrors, wash station and salon equipment',
    'Family commitments',
    '1 month',
    3,
  ],
  [
    'Kirana store',
    'Indiranagar',
    'Bengaluru',
    'Karnataka',
    '560038',
    'Indiranagar Metro',
    480000,
    20000,
    250000,
    211000,
    'Shelves, weighing scales, refrigerator and current stock',
    'Retirement',
    '2 months',
    8,
  ],
  [
    'Clothing boutique',
    'Malviya Nagar',
    'Jaipur',
    'Rajasthan',
    '302017',
    'World Trade Park',
    550000,
    18000,
    120000,
    85000,
    'Clothing racks, mannequins, furniture and current inventory',
    'Changing careers',
    '1 month',
    5,
  ],
  [
    'Steamed momo stall',
    'Lajpat Nagar',
    'New Delhi',
    'Delhi',
    '110024',
    'Central Market',
    45000,
    4500,
    41000,
    31200,
    'Mobile stall, steamers, stove, utensils and recipes',
    'Returning to hometown',
    '2 weeks',
    2,
  ],
  [
    'Tuition centre',
    'Kothrud',
    'Pune',
    'Maharashtra',
    '411038',
    'City Pride',
    175000,
    13000,
    54000,
    32000,
    'Student desks, whiteboard, reference books and teaching material',
    'Moving abroad',
    '1 month',
    5,
  ],
  [
    'Traditional sweet shop',
    'Bapu Nagar',
    'Jaipur',
    'Rajasthan',
    '302015',
    'Central Park',
    1200000,
    32000,
    280000,
    211000,
    'Display cabinets, utensils and cooking equipment',
    'Retirement',
    '2 months',
    11,
  ],
  [
    'Phone accessories shop',
    'Paltan Bazaar',
    'Dehradun',
    'Uttarakhand',
    '248001',
    'Doon Library',
    95000,
    12500,
    39000,
    28500,
    'Glass cabinets, phone cases, chargers and headphones',
    'Recent operating losses',
    '2 weeks',
    2,
  ],
]
export const initialListings = fixtures.map(
  (
    [
      title,
      area,
      city,
      state,
      pin,
      landmark,
      price,
      rent,
      sales,
      expenses,
      included,
      reason,
      support,
      years,
    ],
    i,
  ) => ({
    id: i + 1,
    category: String(i + 1),
    photos: [i],
    title,
    area,
    city,
    state,
    pin,
    landmark,
    price,
    rent,
    sales,
    expenses,
    included,
    reason,
    support,
    years,
    loan: i === 3 ? 'Business loan, ₹70,000 outstanding' : 'None',
    description: '',
    status: 'active',
    mine: i === 1,
  }),
)
export const reviewExample = {
  ...initialListings[6],
  id: 9,
  title: 'Mithai counter',
  status: 'pending',
  area: 'Vaishali Nagar',
  pin: '302021',
  landmark: 'Amrapali Circle',
  price: 875000,
}
export const blank = {
  title: '',
  category: '',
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
  loan: 'None',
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
    if (!d.photos.length) e.photos = 'Choose at least one sample photo.'
    if (!e.years && !/^\d{1,3}$/.test(String(d.years))) e.years = 'Enter zero or more years.'
  }
  if (n === 1) {
    required(['state', 'city', 'area', 'pin'])
    if (!/^[1-9]\d{5}$/.test(d.pin)) e.pin = 'Enter a six-digit PIN code, like 248001.'
  }
  if (n === 2) {
    for (const k of ['price', 'sales', 'rent', 'expenses']) {
      if (!/^\d{1,10}$/.test(d[k])) e[k] = 'Use whole rupees, like 15000. Enter 0 if none.'
    }
    if (!/^\d+$/.test(d.price) || Number(d.price) < 1 || Number(d.price) > MAX)
      e.price = 'Enter an asking price between ₹1 and ' + money(MAX) + '.'
    required(['loan'])
  }
  if (n === 3) required(['included', 'reason', 'support'])
  return e
}
