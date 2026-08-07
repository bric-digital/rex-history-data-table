import { test, expect } from '@playwright/test'

import {
  aggregateDomains,
  domainsSummary,
  extractSearchTerms,
  formatVisitDate,
  isHistoryVisitRecord,
  mapRecordToRow,
  visitsSummary,
  type HistoryVisitRecord,
  type VisitRow
} from '../../src/visit-rows.mjs'

function visitRecord(overrides: Record<string, unknown> = {}, dataPointId = 1): HistoryVisitRecord {
  return {
    dataPointId,
    generatorId: 'rex-history-visit',
    date: 1754400030000,
    dataPoint: {
      name: 'rex-history-visit',
      url: 'https://en.wikipedia.org/wiki/Chrome',
      domain: 'wikipedia.org',
      title: 'Chrome - Wikipedia',
      date: 1754400030000,
      visit_id: '6999',
      referring_visit_id: '6998',
      transition_type: 'link',
      ...overrides
    }
  }
}

function row(domain: string, date: number): VisitRow {
  return {
    dataPointId: 1,
    domain,
    date,
    title: '',
    url: '',
    visitId: '',
    referringVisitId: '',
    transition: '',
    searchTerms: ''
  }
}

test.describe('isHistoryVisitRecord', () => {
  test('accepts rex and legacy webmunk history generators, rejects others', () => {
    expect(isHistoryVisitRecord(visitRecord())).toBe(true)
    expect(isHistoryVisitRecord({ ...visitRecord(), generatorId: 'webmunk-history-visit' })).toBe(true)
    expect(isHistoryVisitRecord({ ...visitRecord(), generatorId: 'pdk-system-status' })).toBe(false)
  })
})

test.describe('mapRecordToRow', () => {
  test('maps every table field from the data point', () => {
    const mapped = mapRecordToRow(visitRecord())

    expect(mapped.dataPointId).toBe(1)
    expect(mapped.domain).toBe('wikipedia.org')
    expect(mapped.date).toBe(1754400030000)
    expect(mapped.title).toBe('Chrome - Wikipedia')
    expect(mapped.url).toBe('https://en.wikipedia.org/wiki/Chrome')
    expect(mapped.visitId).toBe('6999')
    expect(mapped.referringVisitId).toBe('6998')
    expect(mapped.transition).toBe('link')
    expect(mapped.searchTerms).toBe('')
  })

  test('tolerates missing optional fields', () => {
    const mapped = mapRecordToRow(visitRecord({ title: undefined, referring_visit_id: undefined }))

    expect(mapped.title).toBe('')
    expect(mapped.referringVisitId).toBe('')
  })
})

test.describe('extractSearchTerms', () => {
  test('extracts common search engine query parameters', () => {
    expect(extractSearchTerms('https://www.google.com/search?q=rex+extension')).toBe('rex extension')
    expect(extractSearchTerms('https://duckduckgo.com/?q=privacy')).toBe('privacy')
    expect(extractSearchTerms('https://search.yahoo.com/search?p=news')).toBe('news')
  })

  test('returns empty for non-search and unparseable URLs', () => {
    expect(extractSearchTerms('https://en.wikipedia.org/wiki/Chrome')).toBe('')
    expect(extractSearchTerms('CATEGORY:news')).toBe('')
    expect(extractSearchTerms('')).toBe('')
  })
})

test.describe('formatVisitDate', () => {
  test('formats like the original webhistorian table', () => {
    // 2026-08-05 08:40:30 local time
    const ms = new Date(2026, 7, 5, 8, 40, 30).getTime()
    expect(formatVisitDate(ms)).toBe('Aug 5, 2026 - 8:40:30am')
  })

  test('handles noon and midnight hours', () => {
    expect(formatVisitDate(new Date(2026, 0, 1, 0, 5, 9).getTime())).toBe('Jan 1, 2026 - 12:05:09am')
    expect(formatVisitDate(new Date(2026, 0, 1, 12, 0, 0).getTime())).toBe('Jan 1, 2026 - 12:00:00pm')
  })
})

test.describe('aggregateDomains', () => {
  test('counts visits per domain, most visited first', () => {
    const rows = [row('a.com', 1), row('b.com', 2), row('b.com', 3), row('b.com', 4), row('a.com', 5)]

    expect(aggregateDomains(rows)).toEqual([
      { domain: 'b.com', visits: 3 },
      { domain: 'a.com', visits: 2 }
    ])
  })

  test('returns empty for no rows', () => {
    expect(aggregateDomains([])).toEqual([])
  })
})

test.describe('summaries', () => {
  test('visits summary spans earliest to latest visit', () => {
    const rows = [
      row('a.com', new Date(2026, 5, 23).getTime()),
      row('b.com', new Date(2026, 7, 5).getTime())
    ]

    expect(visitsSummary(rows)).toBe('2 visits from: Jun 23, 2026 to: Aug 5, 2026')
  })

  test('domains summary counts distinct websites', () => {
    const rows = [
      row('a.com', new Date(2026, 5, 23).getTime()),
      row('a.com', new Date(2026, 7, 5).getTime())
    ]

    expect(domainsSummary(aggregateDomains(rows), rows)).toBe('1 websites visited from: Jun 23, 2026 to: Aug 5, 2026')
  })

  test('both summaries handle the empty state', () => {
    expect(visitsSummary([])).toBe('No visits collected yet')
    expect(domainsSummary([], [])).toBe('No visits collected yet')
  })
})

test.describe('blank and blocked domains', () => {
  test('filter-list hits get a blocked label instead of a blank domain', () => {
    const mapped = mapRecordToRow(visitRecord({ url: 'CATEGORY:social', domain: '', title: '' }))
    expect(mapped.domain).toBe('blocked')
  })

  test('domains table drops unusable domains and aggregates blocked', () => {
    const rows = [
      row('wikipedia.org', 1),
      row('blocked', 2),
      row('blocked', 3),
      row('', 4),
      row('not available', 5)
    ]

    expect(aggregateDomains(rows)).toEqual([
      { domain: 'blocked', visits: 2 },
      { domain: 'wikipedia.org', visits: 1 }
    ])
  })
})
