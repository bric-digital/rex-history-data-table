# rex-history-data-table

Current release: `v0.1.1`. Versions follow rex-core's rule: [RELEASING.md](https://github.com/bric-digital/rex-core/blob/main/RELEASING.md).

REX module that renders locally collected browser-history visits as a searchable,
sortable data table, so researchers and participants can inspect the data an
extension has collected without any backend server.

Ported from the original WebHistorian data-table visualization, rebuilt on
Bootstrap 5 and [bootstrap-table](https://bootstrap-table.com/) (MIT).

## What it shows

- **All Visits tab** — one row per collected visit with sortable Domain, Date, and
  Title columns plus the URL. Each row expands (+) to a detail view: Title, Domain,
  Search Terms (derived from search-engine URLs), Date, URL, ID, Reference ID,
  and Transition.
- **Domains tab** — visit counts aggregated per domain, most visited first.
- **Search** across all columns, pagination, and a count/date-range summary header.
- **Delete** — checkbox rows (or whole domains) and remove them permanently from
  the locally collected data. Deletion removes collected data points, not browser
  history.

## Requirements

The host extension must bundle [rex-local-download](https://github.com/bric-digital/rex-local-download),
which stores collected data points in IndexedDB and answers the messages this
module sends (`getLocalDownloadRecords`, `deleteLocalDownloadPoints`). Bootstrap 5
CSS comes from the host extension, as with other REX front-end modules.

## Usage

Add the dependency:

```json
"@bric/rex-history-data-table": "github:bric-digital/rex-history-data-table#main"
```

Create a full-page entry in the host extension (the table is designed for a full
browser tab, not the popup):

```html
<!-- data-table.html -->
<div id="data-table-root"></div>
<script src="js/dataTable/bundle.js"></script>
```

```ts
// data-table entry point
import 'bootstrap/dist/css/bootstrap.min.css'
import 'bootstrap-icons/font/bootstrap-icons.css'
import { renderHistoryDataTable } from '@bric/rex-history-data-table/extension'

renderHistoryDataTable(document.getElementById('data-table-root')!)
```

Open it from your extension UI with
`chrome.tabs.create({ url: chrome.runtime.getURL('data-table.html') })`.

## Development

```bash
npm install
npm test        # unit tests for the pure row/aggregation logic
npm run build   # tsc
npm run lint
```

The DOM rendering path is exercised end to end by the
[rex-demo](https://github.com/bric-digital/rex-demo) Playwright suite.
