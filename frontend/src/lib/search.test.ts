import assert from 'node:assert/strict'
import { it } from 'node:test'
import { fold, highlightParts, snippet } from './search'
import { normalizeTag } from './tags'

// The same cases as TestFold in backend/internal/store/search_test.go: both must agree.
it('folds like the server', () => {
  const cases = {
    Müşteri: 'musteri',
    İSTANBUL: 'istanbul',
    ISPARTA: 'isparta',
    'Çağrı ÖZ': 'cagri oz',
    'Gözden Geç': 'gozden gec',
  }
  for (const [text, want] of Object.entries(cases)) assert.equal(fold(text), want)
})

it('highlights in the original text', () => {
  assert.deepEqual(highlightParts('Yeni Müşteri', ['musteri']), [
    { text: 'Yeni ', hit: false },
    { text: 'Müşteri', hit: true },
  ])
})

it('cuts a long text around the match', () => {
  const s = snippet(`${'a '.repeat(200)}hedef ${'b '.repeat(200)}`, ['hedef'])
  assert.ok(s.startsWith('…') && s.endsWith('…') && s.includes('hedef') && s.length < 200)
})

it('normalizes tags', () => {
  const cases = { '@Telefon': 'telefon', '#IŞIK': 'ışık', 'iki kelime': 'iki-kelime', 'a/b': '', '@': '', ['x'.repeat(33)]: '' }
  for (const [text, want] of Object.entries(cases)) assert.equal(normalizeTag(text), want, text)
})
