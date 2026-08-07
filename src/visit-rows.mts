export interface HistoryVisitRecord {
  dataPointId?: number
  generatorId: string
  date: number
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dataPoint: Record<string, any>
}

export interface VisitRow {
  dataPointId: number
  domain: string
  date: number
  title: string
  url: string
  visitId: string
  referringVisitId: string
  transition: string
  searchTerms: string
}

export interface DomainCount {
  domain: string
  visits: number
}

const HISTORY_VISIT_GENERATORS = ['rex-history-visit', 'webmunk-history-visit']

const SEARCH_QUERY_PARAMETERS = ['q', 'query', 'p']

const MONTH_ABBREVIATIONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function isHistoryVisitRecord(record: HistoryVisitRecord): boolean {
  return HISTORY_VISIT_GENERATORS.includes(record.generatorId)
}

export function extractSearchTerms(url: string): string {
  try {
    const parsed = new URL(url)

    for (const parameter of SEARCH_QUERY_PARAMETERS) {
      const value = parsed.searchParams.get(parameter)

      if (value !== null && value.trim() !== '') {
        return value.trim()
      }
    }
  } catch {
    // Not a parseable URL (e.g. a redacted CATEGORY:... placeholder) — no search terms.
  }

  return ''
}

export function formatVisitDate(milliseconds: number): string {
  const date = new Date(milliseconds)

  let hours = date.getHours() % 12

  if (hours === 0) {
    hours = 12
  }

  const meridiem = date.getHours() < 12 ? 'am' : 'pm'
  const minutes = `${date.getMinutes()}`.padStart(2, '0')
  const seconds = `${date.getSeconds()}`.padStart(2, '0')

  return `${MONTH_ABBREVIATIONS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()} - ${hours}:${minutes}:${seconds}${meridiem}`
}

export function formatVisitDay(milliseconds: number): string {
  const date = new Date(milliseconds)

  return `${MONTH_ABBREVIATIONS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`
}

export function mapRecordToRow(record: HistoryVisitRecord): VisitRow {
  const dataPoint = record.dataPoint

  const url = `${dataPoint.url ?? ''}`

  // Filter-list hits arrive with the URL replaced by a CATEGORY placeholder
  // and the domain blanked; label them instead of showing an empty cell.
  const rawDomain = `${dataPoint.domain ?? ''}`
  const domain = url.startsWith('CATEGORY:') && rawDomain === '' ? 'blocked' : rawDomain

  return {
    dataPointId: record.dataPointId ?? -1,
    domain,
    date: typeof dataPoint.date === 'number' ? dataPoint.date : record.date,
    title: `${dataPoint.title ?? ''}`,
    url,
    visitId: `${dataPoint.visit_id ?? ''}`,
    referringVisitId: `${dataPoint.referring_visit_id ?? ''}`,
    transition: `${dataPoint.transition_type ?? ''}`,
    searchTerms: extractSearchTerms(url)
  }
}

export function aggregateDomains(rows: VisitRow[]): DomainCount[] {
  const counts = new Map<string, number>()

  for (const row of rows) {
    // Rows with no usable domain (unparseable URLs, local files) would show
    // as a blank line in the domains table; drop them. 'blocked' aggregates.
    if (row.domain === '' || row.domain === 'not available') {
      continue
    }

    counts.set(row.domain, (counts.get(row.domain) ?? 0) + 1)
  }

  return Array.from(counts.entries())
    .map(([domain, visits]) => ({ domain, visits }))
    .sort((a, b) => b.visits - a.visits)
}

export function visitsSummary(rows: VisitRow[]): string {
  if (rows.length === 0) {
    return 'No visits collected yet'
  }

  const dates = rows.map((row) => row.date)
  const earliest = Math.min(...dates)
  const latest = Math.max(...dates)

  return `${rows.length} visits from: ${formatVisitDay(earliest)} to: ${formatVisitDay(latest)}`
}

export function domainsSummary(domainCounts: DomainCount[], rows: VisitRow[]): string {
  if (rows.length === 0) {
    return 'No visits collected yet'
  }

  const dates = rows.map((row) => row.date)
  const earliest = Math.min(...dates)
  const latest = Math.max(...dates)

  return `${domainCounts.length} websites visited from: ${formatVisitDay(earliest)} to: ${formatVisitDay(latest)}`
}
