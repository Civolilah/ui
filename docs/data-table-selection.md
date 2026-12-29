# Reset bulk selection when table filters change

## Reproduction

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

The ten filter tests use ordinary assertions. They remain red until the behavior changes. The narrowing case encodes the proposed reset policy even when the product stays visible.

## Cause

In [DataTable.tsx](../src/components/DataTable.tsx), the selected ID list survives filter changes. The effect updating `selectedResources` explicitly keeps previously selected records absent from the current results. Reconciliation only runs when the number selected reaches the page size. Even one hidden selection can therefore keep the bulk menu active.

Both the header checkbox and its click handler compare counts. Matching counts say nothing about whether the visible IDs are checked. The built-in bulk request reads the retained IDs directly. Custom actions receive both the retained IDs and the retained objects.

## Proposed changes

1. **Apply the reset to bulk lists.** Track the effective search term, lifecycle, custom status, committed date ranges and column filters. Compare values after preference initialization. Normalize unordered filter values so equivalent filters do not reset selection. Ignore opening a filter, incomplete date ranges, sort order, pagination and ordinary refetches. Preserve the existing payment forms' preselected invoices, credits and manually entered amounts. These forms use the same table for allocations.
2. **Clear the entire selection on a committed filter change.** Clear even when a previously checked row still matches the narrower filter. Keep selected IDs and resources together under the current filters. Use an empty selection immediately when the filters change, then discard the previous state so clearing the search cannot resurrect it. Do this before exposing actions for the new results, including cached responses. Avoid remounting the table or resetting focus, filters or sorting.
3. **Use ID membership for Select All.** Share a single predicate between rendering and clicking the header. A nonempty page is fully selected only if every visible row ID is in the current selection. Keep existing pagination behavior separate from this change.
4. **Protect every bulk path.** Read the same current selection in the menu, built-in archive, restore and delete handlers, callback overrides and custom actions. Hide or disable bulk actions when the selection is empty or belongs to an earlier filter. Keep single-row actions scoped to their explicit row ID. Preserve the existing reset after a completed bulk action.

## Verification

Run against an isolated seeded Playwright account using the repository's test environment. The normal Playwright setup resets test data.

```sh
npx playwright test tests/e2e/data-table-selection.spec.ts tests/e2e/invoice-table-selection.spec.ts --project=chromium --workers=1 --retries=0
```

The filter assertions should fail before the fix. After the fix, all cases must pass without expected failures. In particular, the archive body must contain only B, and a filter returning zero rows must leave no bulk action available. Sorting must keep the checked product selected and post-archive refresh must clear it.

Before merging the fix, also exercise a delayed filter response, a cached return to a previous filter, custom bulk actions and payment allocations with preselected records. Verify that a previous filter's IDs cannot be submitted while new rows load.
