import $ from 'jquery'

import { REXExtensionModule } from '@bric/rex-core/extension'
import { type REXUIDefinition } from '@bric/rex-core/common'

import './jquery-global.mjs'
// Import the ES-module source, not the package main: bootstrap-table ships a UMD
// dist but declares "type": "module", so bundlers parse the UMD as ESM and its
// global fallback crashes on an undefined top-level `this`. The source expects a
// global jQuery, provided by the shim import above.
import 'bootstrap-table/src/bootstrap-table.js'
import 'bootstrap-table/dist/bootstrap-table.min.css'

import {
  DomainCount,
  VisitRow,
  aggregateDomains,
  domainsSummary,
  formatVisitDate,
  isHistoryVisitRecord,
  mapRecordToRow,
  visitsSummary,
  type HistoryVisitRecord
} from './visit-rows.mjs'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const bootstrapTable = (selector: string): any => $(selector)

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function pageSkeleton(): string {
  return '<div class="container-fluid py-3" id="history-data-table">' +
    '  <h1 id="data-table-title">All Visits</h1>' +
    '  <h5 class="text-muted" id="data-table-subtitle"></h5>' +
    '  <div class="d-none" id="data-table-intro"></div>' +
    '  <ul class="nav nav-tabs mt-3" id="data-table-tabs">' +
    '    <li class="nav-item"><a class="nav-link active" href="#" id="data-table-tab-visits">All Visits</a></li>' +
    '    <li class="nav-item"><a class="nav-link" href="#" id="data-table-tab-domains">Domains</a></li>' +
    '  </ul>' +
    '  <div class="pt-3" id="data-table-pane-visits">' +
    '    <div id="visits-toolbar">' +
    '      <button class="btn btn-danger" id="delete-visits-btn" disabled>' +
    '        <i class="bi bi-x-lg me-1"></i><span id="delete-visits-label">Delete</span>' +
    '      </button>' +
    '    </div>' +
    '    <table id="all-visits-table"></table>' +
    '  </div>' +
    '  <div class="pt-3 d-none" id="data-table-pane-domains">' +
    '    <div id="domains-toolbar">' +
    '      <button class="btn btn-danger" id="delete-domains-btn" disabled>' +
    '        <i class="bi bi-x-lg me-1"></i><span id="delete-domains-label">Delete</span>' +
    '      </button>' +
    '    </div>' +
    '    <table id="domains-table"></table>' +
    '  </div>' +
    '</div>'
}

function visitDetailFormatter(_index: number, row: VisitRow): string {
  const detailRow = (label: string, value: string): string => {
    return '<div class="row">' +
      `  <div class="col-md-2 text-md-end"><strong>${label}:</strong></div>` +
      `  <div class="col-md-10">${value}</div>` +
      '</div>'
  }

  const escapedUrl = escapeHtml(row.url)

  return detailRow('Title', escapeHtml(row.title)) +
    detailRow('Domain', escapeHtml(row.domain)) +
    detailRow('Search Terms', escapeHtml(row.searchTerms)) +
    detailRow('Date', formatVisitDate(row.date)) +
    detailRow('URL', `<a href="${escapedUrl}" target="_blank" rel="noreferrer">${escapedUrl}</a>`) +
    detailRow('ID', escapeHtml(row.visitId)) +
    detailRow('Reference ID', escapeHtml(row.referringVisitId)) +
    detailRow('Transition', escapeHtml(row.transition))
}

function fetchRecords(): Promise<HistoryVisitRecord[]> {
  return chrome.runtime.sendMessage({ messageType: 'getLocalDownloadRecords' })
    .then((records: HistoryVisitRecord[] | undefined) => records ?? [])
}

// Researchers explain the table in their own words (e.g. how the lists shape
// what is collected) via history_data_table.intro_html. Same trust model as
// welcome_content: configuration HTML is study-controlled, rendered as-is.
function loadIntro(): void {
  Promise.resolve(chrome.runtime.sendMessage({ messageType: 'fetchConfiguration' }))
    .then((configuration: Record<string, unknown> | undefined) => {
      const section = configuration?.['history_data_table'] as Record<string, unknown> | undefined
      const introHtml = section?.['intro_html']

      const container = document.getElementById('data-table-intro')

      if (typeof introHtml === 'string' && introHtml.length > 0 && container !== null) {
        container.innerHTML = introHtml
        container.classList.remove('d-none')
      }
    })
    .catch((error) => {
      console.warn('[rex-history-data-table] Unable to load intro text:', error)
    })
}

function deletePoints(dataPointIds: number[]): Promise<void> {
  return chrome.runtime.sendMessage({ messageType: 'deleteLocalDownloadPoints', dataPointIds })
    .then(() => undefined)
}

function updateDeleteButton(buttonId: string, labelId: string, count: number, noun: string): void {
  $(`#${buttonId}`).prop('disabled', count === 0)

  if (count === 0) {
    $(`#${labelId}`).text('Delete')
  } else {
    $(`#${labelId}`).text(`Remove ${count} Checked ${noun}${count === 1 ? '' : 's'}`)
  }
}

function buildVisitsTable(rows: VisitRow[], onSelectionChange: () => void): void {
  bootstrapTable('#all-visits-table').bootstrapTable({
    columns: [{
      field: 'state',
      checkbox: true
    }, {
      field: 'domain',
      title: 'Domain',
      sortable: true,
      escape: true
    }, {
      field: 'date',
      title: 'Date',
      sortable: true,
      sorter: (a: number, b: number) => a - b,
      formatter: (value: number) => formatVisitDate(value)
    }, {
      field: 'title',
      title: 'Title',
      sortable: true,
      escape: true
    }, {
      field: 'url',
      title: 'URL',
      escape: true
    }],
    data: rows,
    striped: true,
    pagination: true,
    pageSize: 20,
    search: true,
    sortName: 'date',
    sortOrder: 'desc',
    detailView: true,
    detailFormatter: visitDetailFormatter,
    checkboxHeader: false,
    toolbar: '#visits-toolbar',
    uniqueId: 'dataPointId',
    onCheck: onSelectionChange,
    onUncheck: onSelectionChange,
    onCheckAll: onSelectionChange,
    onUncheckAll: onSelectionChange
  })
}

function buildDomainsTable(domainCounts: DomainCount[], onSelectionChange: () => void): void {
  bootstrapTable('#domains-table').bootstrapTable({
    columns: [{
      field: 'state',
      checkbox: true
    }, {
      field: 'domain',
      title: 'Domain',
      sortable: true,
      escape: true
    }, {
      field: 'visits',
      title: 'Visits',
      sortable: true,
      sorter: (a: number, b: number) => a - b
    }],
    data: domainCounts,
    striped: true,
    pagination: true,
    pageSize: 20,
    search: true,
    sortName: 'visits',
    sortOrder: 'desc',
    checkboxHeader: false,
    toolbar: '#domains-toolbar',
    uniqueId: 'domain',
    onCheck: onSelectionChange,
    onUncheck: onSelectionChange,
    onCheckAll: onSelectionChange,
    onUncheckAll: onSelectionChange
  })
}

function activateTab(tab: 'visits' | 'domains', rows: VisitRow[], domainCounts: DomainCount[]): void {
  const isVisits = tab === 'visits'

  $('#data-table-tab-visits').toggleClass('active', isVisits)
  $('#data-table-tab-domains').toggleClass('active', !isVisits)
  $('#data-table-pane-visits').toggleClass('d-none', !isVisits)
  $('#data-table-pane-domains').toggleClass('d-none', isVisits)

  if (isVisits) {
    $('#data-table-title').text('All Visits')
    $('#data-table-subtitle').text(visitsSummary(rows))
    bootstrapTable('#all-visits-table').bootstrapTable('resetView')
  } else {
    $('#data-table-title').text('Domains Visited')
    $('#data-table-subtitle').text(domainsSummary(domainCounts, rows))
    bootstrapTable('#domains-table').bootstrapTable('resetView')
  }
}

export class HistoryDataTableExtensionModule extends REXExtensionModule {
  setup(): void {}

  fetchHtmlInterface(identifier: string): string | null {
    if (identifier !== 'data-table') {
      return null
    }

    return '<div class="col-12" id="data-table-screen">' +
      '<div class="mb-3">' +
        '<button class="btn btn-outline-secondary btn-sm" id="back-to-main">' +
          '<i class="bi bi-arrow-left me-1"></i>Back to Main' +
        '</button>' +
      '</div>' +
      '<div id="data-table-root"></div>' +
    '</div>'
  }

  activateInterface(uiDefinition: REXUIDefinition): boolean {
    if (uiDefinition.identifier !== 'data-table') {
      return false
    }

    this.waitForElement('#data-table-root')
      .then((root) => renderHistoryDataTable(root as HTMLElement))
      .catch((error: unknown) => {
        console.error('[rex-history-data-table] Failed to render:', error)
      })

    return true
  }

  private waitForElement(selector: string): Promise<Element> {
    return new Promise((resolve) => {
      const existing = document.querySelector(selector)

      if (existing !== null) {
        resolve(existing)
        return
      }

      const observer = new MutationObserver(() => {
        const found = document.querySelector(selector)

        if (found !== null) {
          observer.disconnect()
          resolve(found)
        }
      })

      observer.observe(document.body, {
        childList: true,
        subtree: true
      })
    })
  }
}

export default new HistoryDataTableExtensionModule()

export function renderHistoryDataTable(container: HTMLElement): Promise<void> {
  return fetchRecords()
    .then((records) => {
      const rows = records.filter(isHistoryVisitRecord).map(mapRecordToRow)
      const domainCounts = aggregateDomains(rows)

      container.innerHTML = pageSkeleton()

      loadIntro()

      const visitSelections = (): VisitRow[] => bootstrapTable('#all-visits-table').bootstrapTable('getSelections')
      const domainSelections = (): DomainCount[] => bootstrapTable('#domains-table').bootstrapTable('getSelections')

      buildVisitsTable(rows, () => {
        updateDeleteButton('delete-visits-btn', 'delete-visits-label', visitSelections().length, 'Visit')
      })

      buildDomainsTable(domainCounts, () => {
        updateDeleteButton('delete-domains-btn', 'delete-domains-label', domainSelections().length, 'Domain')
      })

      $('#data-table-subtitle').text(visitsSummary(rows))

      $('#data-table-tab-visits').on('click', (event) => {
        event.preventDefault()
        activateTab('visits', rows, domainCounts)
      })

      $('#data-table-tab-domains').on('click', (event) => {
        event.preventDefault()
        activateTab('domains', rows, domainCounts)
      })

      $('#delete-visits-btn').on('click', () => {
        const doomed = visitSelections().map((row) => row.dataPointId)

        if (doomed.length === 0) {
          return
        }

        if (confirm('Do you want to PERMANENTLY remove the checked visits from the locally collected data?')) {
          deletePoints(doomed)
            .then(() => renderHistoryDataTable(container))
            .catch((error) => { console.error('[rex-history-data-table] Delete failed:', error) })
        }
      })

      $('#delete-domains-btn').on('click', () => {
        const doomedDomains = domainSelections().map((selection) => selection.domain)
        const doomed = rows
          .filter((row) => doomedDomains.includes(row.domain))
          .map((row) => row.dataPointId)

        if (doomed.length === 0) {
          return
        }

        if (confirm('Do you want to PERMANENTLY remove all visits to the checked domains from the locally collected data?')) {
          deletePoints(doomed)
            .then(() => renderHistoryDataTable(container))
            .catch((error) => { console.error('[rex-history-data-table] Delete failed:', error) })
        }
      })
    })
}
