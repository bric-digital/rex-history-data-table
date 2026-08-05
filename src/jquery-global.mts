// bootstrap-table's source expects jQuery on the global object (its own build
// injects it). This shim must be imported before bootstrap-table.
import $ from 'jquery'

Object.assign(globalThis, { $, jQuery: $ })
