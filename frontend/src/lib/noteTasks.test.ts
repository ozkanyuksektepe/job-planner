import assert from 'node:assert/strict'
import { it } from 'node:test'
import { linesToTitles, TITLE_MAX, toTask } from './noteTasks'

it('makes one title per line, without list marks', () => {
  assert.deepEqual(linesToTitles('  Teklifi gönder \n\n- Fatura kes\r\n2) Ara\n- [ ] Sun\tum\n• Bak\n---\n'), [
    'Teklifi gönder',
    'Fatura kes',
    'Ara',
    'Sun um',
    'Bak',
  ])
})

it('keeps numbers and dashes that belong to the text', () => {
  assert.deepEqual(linesToTitles('15.01 toplantı\n3 kişi ara\n-5 derece'), ['15.01 toplantı', '3 kişi ara', '-5 derece'])
})

it('moves a long line to the description', () => {
  assert.deepEqual(toTask('kısa'), { title: 'kısa' })
  const long = 'kelime '.repeat(60).trim()
  const t = toTask(long)
  assert.ok(t.title.length <= TITLE_MAX && t.title.endsWith('kelime…'))
  assert.equal(t.description, long)
})
