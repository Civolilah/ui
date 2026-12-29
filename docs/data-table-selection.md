# Bulk selection is limited to the current page

## Current behavior

Changing the search, lifecycle, status, date range, column filters, sort direction, page or page size clears bulk selection. A background refresh retains checked IDs still on the page. A completed bulk operation clears the selection.

The header is checked only when every visible ID is selected. Payment tables use `withoutAllBulkActions` to keep invoice and credit allocations across searches, including manually edited amounts.

## Original reproduction

On the Products list, filter for A, check A, and replace the filter with B. B is unchecked, yet Select All stays checked and the bulk menu remains available. Check B and choose Archive. The browser sends both A and B. Clearing the search before archiving also brings back A's checkmark.

The regression test intercepts the archive request and checks the exact ID array. The separate archive control uses the test API to verify the ordinary post-action refresh. The original header mismatch and hidden archive target were also reproduced on the base branch.

## Chromium results at e790468d6

| Scenario | Observed result |
| --- | --- |
| Switch between single matches or two groups of three | Select All remained checked with no checked rows. |
| Clear the search or narrow it to the checked product | The old product remained selected. |
| Search with no matches or switch to Archived | The bulk menu remained available with no results. |
| Check B after filtering out A, then archive | The outgoing ID list contained A and B. |
| Filter invoices by status, date range or assigned user | The bulk menu remained available with only an unchecked invoice visible. |
| Highlighting and Select All, row menus, sorting, normal archive refresh | All four controls passed. |

All ten filter cases failed before the fix. The narrowing case verifies that the selection clears even when the checked product stays visible. The sorting test now requires selection to clear in both directions.

## Original cause

In the original [DataTable.tsx](../src/components/DataTable.tsx), selected IDs survived filter changes. The effect updating `selectedResources` kept records absent from the current results. Reconciliation only ran when the number selected reached the page size. Even one hidden selection could keep the bulk menu active.

The header and its click handler compared the selection count to the row count. Disjoint sets of the same size made Select All appear checked. The built-in bulk request used the retained IDs directly. Custom actions received both the retained IDs and the retained objects.

## Verification

Run against isolated seeded Playwright accounts. The normal Playwright setup resets test data.

```sh
npx playwright test tests/e2e/data-table-selection.spec.ts tests/e2e/invoice-table-selection.spec.ts tests/e2e/payment-table-selection.spec.ts --project=chromium --workers=1 --retries=0
```

The product tests cover switching results, empty searches, delayed responses, sorting, page size, navigation back to a cached page, row actions and the exact archive payload. The invoice tests cover status, date range and assigned user. The payment tests verify that hiding an allocation, selecting another record and clearing the search preserves both checkboxes and the edited amount.
