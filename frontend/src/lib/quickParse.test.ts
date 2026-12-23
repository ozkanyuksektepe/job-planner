import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { matchTemplates, parseQuickAdd, templateTitle, type ParseKind } from './quickParse'

const TODAY = new Date(2026, 11, 22) // a Tuesday

const projects = [
  { id: 1, name: 'Web Sitesi', color: '#111111', archived: false },
  { id: 2, name: 'Web', color: '#222222', archived: false },
  { id: 3, name: 'Çağrı Merkezi', color: '#333333', archived: false },
  { id: 4, name: 'Eski İş', color: '#444444', archived: true },
]
const templates = [
  { id: 1, name: 'Fatura Kontrol', title: 'Faturaları kontrol et' },
  { id: 2, name: 'Fatura', title: 'Fatura kes' },
]

const parse = (text: string, ignore: ParseKind[] = [], today = TODAY) =>
  parseQuickAdd(text, projects, today, new Set(ignore), templates)

/** Each text gives this date, and leaves only "Rapor" as the title. */
function dates(cases: Record<string, string>, today = TODAY) {
  for (const [text, want] of Object.entries(cases)) {
    const r = parse(`Rapor ${text}`, [], today)
    assert.equal(r.date?.key, want, text)
    assert.equal(r.title, 'Rapor', text)
  }
}

describe('plain text', () => {
  it('is the title as it is', () => {
    assert.deepEqual(parse('Müşteriyi ara'), { title: 'Müşteriyi ara', tags: [] })
    assert.deepEqual(parse('   '), { title: '', tags: [] })
  })
  it('loses only extra spaces', () => assert.equal(parse('  Rapor   yaz ').title, 'Rapor yaz'))
})

describe('dates', () => {
  it('reads day words', () =>
    dates({
      bugün: '2026-12-22',
      yarın: '2026-12-23',
      'YARIN,': '2026-12-23',
      yarin: '2026-12-23',
      'öbür gün': '2026-12-24',
      'yarından sonra': '2026-12-24',
    }))
  it('takes a weekday as the next one, never today', () =>
    dates({ çarşamba: '2026-12-23', pazartesi: '2026-12-28', Pazar: '2026-12-27', salı: '2026-12-29' }))
  it('reads numbers and month names', () =>
    dates({
      '25.12': '2026-12-25',
      '25/12': '2026-12-25',
      '15.01.2028': '2028-01-15',
      '25 aralık': '2026-12-25',
      '15 oca': '2027-01-15',
      '15 ocak 2028': '2028-01-15',
      '3 Ağustos': '2027-08-03',
    }))
  it('moves a passed day to next year, but not today', () =>
    dates({ '21.12': '2027-12-21', '22.12': '2026-12-22', '1 ocak': '2027-01-01' }))
  it('keeps a passed day with its year', () => dates({ '01.02.2026': '2026-02-01' }))
  it('leaves impossible days in the title', () => {
    for (const text of ['31.02', '14.30', '32 ocak', '0.5']) {
      const r = parse(`Rapor ${text}`)
      assert.equal(r.date, undefined, text)
      assert.equal(r.title, `Rapor ${text}`)
    }
  })
  it('never turns 29 February into 1 March', () => {
    dates({ '29 şubat': '2028-02-29' }, new Date(2028, 0, 10))
    for (const text of ['29 şubat', '29.02']) {
      const r = parse(`Rapor ${text}`, [], new Date(2028, 2, 5))
      assert.equal(r.date, undefined, text)
    }
  })
  it('takes the first date only', () => {
    const r = parse('yarın cuma sunumu')
    assert.equal(r.date?.key, '2026-12-23')
    assert.equal(r.title, 'cuma sunumu')
  })
})

describe('times and durations', () => {
  const times: Record<string, string> = { '14:00': '14:00', '9:30': '09:30', 'saat 9': '09:00', 'saat 9:30,': '09:30' }
  for (const [text, want] of Object.entries(times))
    it(`reads the time in "${text}"`, () => {
      const r = parse(`Toplantı ${text}`)
      assert.equal(r.time, want)
      assert.equal(r.title, 'Toplantı')
    })
  it('leaves what is no time', () => {
    for (const text of ['25:00', '12:75', 'saat 24', 'saat kaç']) {
      const r = parse(`Soru ${text}`)
      assert.equal(r.time, undefined, text)
      assert.equal(r.title, `Soru ${text}`)
    }
  })

  const durations: Record<string, number> = {
    '30dk': 30, '45 dk': 45, '2sa': 120, '2 saat': 120, '1,5 saat': 90, '1.5 sa': 90, '45 dakika': 45, '24 saat': 1440,
  }
  for (const [text, want] of Object.entries(durations))
    it(`reads the duration in "${text}"`, () => {
      const r = parse(`Toplantı ${text}`)
      assert.equal(r.estimate?.minutes, want)
      assert.equal(r.title, 'Toplantı')
      assert.equal(r.date, undefined)
      assert.equal(r.time, undefined)
    })
  it('leaves durations out of range', () => {
    for (const text of ['0 dk', '25 saat', '3 elma']) assert.equal(parse(`Al ${text}`).title, `Al ${text}`)
  })
  it('tells "2 saat" from "saat 2"', () => {
    const r = parse('Toplantı 2 saat saat 14')
    assert.deepEqual([r.estimate?.minutes, r.time, r.title], [120, '14:00', 'Toplantı'])
  })
})

describe('project, priority, tags', () => {
  it('finds a project by the start of its name', () => {
    assert.equal(parse('x #çağrı').project?.id, 3)
    assert.equal(parse('x #cagrimerkezi').project?.id, 3)
    assert.equal(parse('x #websitesi').project?.id, 1)
  })
  it('prefers the exact name', () => assert.equal(parse('x #web').project?.id, 2))
  it('leaves unknown and archived projects in the title', () => {
    assert.equal(parse('x #yok').title, 'x #yok')
    assert.equal(parse('x #eski').title, 'x #eski')
    assert.equal(parse('x #').title, 'x #')
  })
  it('reads priorities', () => {
    const want = { '!yüksek': 3, '!3': 3, '!orta': 2, '!2': 2, '!düşük': 1, '!DÜŞÜK': 1, '!1': 1 }
    for (const [text, value] of Object.entries(want)) assert.equal(parse(`x ${text}`).priority?.value, value, text)
  })
  it('leaves other words with "!"', () => {
    for (const text of ['!acil', '!4', '!', '!constructor']) {
      const r = parse(`x ${text}`)
      assert.equal(r.priority, undefined, text)
      assert.equal(r.title, `x ${text}`)
    }
  })
  it('collects tags once each, at most 10', () => {
    const r = parse('x @Telefon @bekliyor, @telefon')
    assert.deepEqual([r.tags, r.title], [['telefon', 'bekliyor'], 'x'])
    const many = parse(Array.from({ length: 11 }, (_, i) => `@t${i}`).join(' '))
    assert.deepEqual([many.tags.length, many.title], [10, '@t10'])
  })
  it('leaves an e-mail address alone', () => assert.equal(parse('Yaz ali@ornek.com').title, 'Yaz ali@ornek.com'))
  it('allows punctuation after a word', () => {
    const r = parse('Ara #web, !yüksek, +fatura.')
    assert.deepEqual([r.project?.id, r.priority?.value, r.template?.id, r.title], [2, 3, 2, 'Ara'])
  })
})

describe('templates', () => {
  it('prefers the exact name, then the start', () => {
    assert.deepEqual(matchTemplates('fatura', templates).map((t) => t.id), [2, 1])
    assert.equal(parse('+faturak').template?.id, 1)
    assert.equal(parse('+yok').title, '+yok')
  })
  it('adds the rest to its title', () => {
    assert.equal(templateTitle(templates[1], ' ACME '), 'Fatura kes – ACME')
    assert.equal(templateTitle(templates[1], '  '), 'Fatura kes')
  })
})

it('reads everything at once, in any order', () => {
  const r = parse('!orta yarın Müşteri 14:00 toplantısı #web 1,5 saat @ofis')
  assert.equal(r.title, 'Müşteri toplantısı')
  assert.deepEqual(
    [r.priority?.value, r.date?.key, r.time, r.project?.id, r.estimate?.minutes, r.tags],
    [2, '2026-12-23', '14:00', 2, 90, ['ofis']],
  )
})

it('keeps what the user dismissed as text', () => {
  const text = 'yarın 14:00 30dk #web !orta @ofis +fatura'
  const all: ParseKind[] = ['date', 'time', 'estimate', 'project', 'priority', 'tags', 'template']
  assert.deepEqual(parse(text, all), { title: text, tags: [] })
  const r = parse(text, ['date'])
  assert.deepEqual([r.date, r.title, r.time], [undefined, 'yarın', '14:00'])
})

it('does not guess a date, time or duration in a long pasted text', () => {
  const filler = Array.from({ length: 20 }, (_, i) => `kelime${i}`).join(' ')
  const text = `11/11 yarın saat 9 30dk ${filler}`
  const r = parse(`${text} #web !yüksek`)
  assert.deepEqual([r.date, r.time, r.estimate, r.title], [undefined, undefined, undefined, text])
  assert.deepEqual([r.project?.id, r.priority?.value], [2, 3])
})
