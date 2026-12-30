import { initialListings } from './fixtures.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { languages } from '../src/language.mjs'
const languageList = Object.keys(languages)
import {
  categories,
  checkStep,
  MAX,
  profit,
  roi,
  emptyFilters,
  matches,
  money,
} from '../src/model.mjs'
import { translate } from '../src/language.mjs'
const salon = initialListings[1]
test('Asking price must be positive and no more than 35 lakh', () => {
  for (const price of ['0', 0, -1, 3500001, '', '₹330', '12.5', '3e4', Infinity])
    assert.ok(checkStep({ ...salon, price }, 2).price)
  for (const price of [1, 10000, 700000, 3499999, 3500000])
    assert.deepEqual(checkStep({ ...salon, price }, 2), {})
  assert.equal(money(MAX), '₹35,00,000')
})
test('Profit, annual ROI and losses use rent once', () => {
  assert.equal(profit(salon), 20000)
  assert.equal(roi(salon), 80)
  assert.equal(roi({ ...salon, price: 0 }), null)
  assert.equal(profit(initialListings[7]), -2000)
  assert.equal(roi(initialListings[7]), -25.3)
  assert.equal(roi({ ...salon, expenses: 65000 }), 0)
})
test('All example listings satisfy four stages of validation', () => {
  for (const s of initialListings) for (let i = 0; i < 4; i++) assert.deepEqual(checkStep(s, i), {})
  assert.ok(checkStep({ ...salon, pin: '1234' }, 1).pin)
  assert.ok(checkStep({ ...salon, photos: [] }, 0).photos)
  assert.ok(checkStep({ ...salon, reason: '' }, 3).reason)
})
test('Independent filters combine across Indian states', () => {
  const found = (f) =>
    initialListings.filter((s) => matches(s, { ...emptyFilters, ...f })).map((s) => s.id)
  assert.deepEqual(found({ state: 'Maharashtra' }), [1, 6])
  assert.deepEqual(found({ q: 'Pune cafe', min: '500000', max: '650000' }), [1])
  assert.deepEqual(found({ q: 'Pune', max: '300000' }), [6])
  assert.deepEqual(
    found({ city: 'dehradun', pin: '248001', landmark: 'clock', area: 'rajpur', category: '2' }),
    [2],
  )
  assert.deepEqual(found({ state: 'Delhi', city: 'Pune' }), [])
  for (const status of ['pending', 'paused', 'sold', 'draft', 'removed', 'returned'])
    assert.equal(matches({ ...salon, status }, emptyFilters), false)
})
test('Homepage and category titles in all languages', () => {
  assert.equal(languageList.length, 11)
  for (const l of languageList)
    for (const k of [
      'Buy a business',
      'Sell your business',
      'How it works',
      'Monthly profit',
      'Annual ROI',
      ...categories,
    ]) {
      assert.ok(translate(k, l))
      if (l !== 'en') assert.notEqual(translate(k, l), k)
    }
})

test('Shop details require accurate dimensions, amounts, custom categories and a loan choice', () => {
  const shop = {
    ...salon,
    category: '14',
    otherCategory: 'Pet grooming',
    annualRevenue: '960003',
    stockValue: '0',
    loan: 'None',
    sqft: '425',
  }
  for (let i = 0; i < 4; i++) assert.deepEqual(checkStep(shop, i), {})
  assert.equal(profit(shop), 20000)
  assert.equal(roi(shop), 80)
  assert.ok(checkStep({ ...shop, otherCategory: ' ' }, 0).otherCategory)
  assert.ok(checkStep({ ...shop, sqft: '-20' }, 1).sqft)
  for (const key of ['stockValue', 'loan', 'annualRevenue']) {
    for (const value of ['', '-10', '1.2', '10000000000'])
      assert.ok(checkStep({ ...shop, [key]: value }, 2)[key])
  }
  assert.ok(matches(shop, { ...emptyFilters, q: 'Pet grooming', category: '14', pin: '248001' }))
})
