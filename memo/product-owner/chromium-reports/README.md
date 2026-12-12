# Chromium reports (human tasks)

Each directory has `report.md` (plain English, with paste-ready crbug fields). The single-file repro to attach is at `memo/platform-researcher/chromium-reports/<same name>/repro.html`.

## To file at https://issues.chromium.org

| Report | Our issue | Note |
|---|---|---|
| [273-interestfor-removed-while-interested](273-interestfor-removed-while-interested/report.md) | #273 | Needs a real hover: run once by hand in desktop Chrome |
| [44-dialog-popover-modal](44-dialog-popover-modal/report.md) | #312 | Check in the DevTools Accessibility pane; search "dialog popover modal" first |
| [51-select-button-type](51-select-button-type/report.md) | #313 | Self-checking |
| [51-option-label-accessible-name](51-option-label-accessible-name/report.md) | #314 | Check in the DevTools Accessibility pane |
| [00-showpopover-during-hide](00-showpopover-during-hide/report.md) | #315 | Low priority, self-checking |

## Not to file (kept for the record)

| Report | Why |
|---|---|
| [190-view-transition-popover-exit-iframe-crash](190-view-transition-popover-exit-iframe-crash/report.md) | Duplicate; fixed in Chrome 159 |
| [92-top-layer-anchor-no-refallback-on-scroll](92-top-layer-anchor-no-refallback-on-scroll/report.md) | crbug 579632116; fixed in Chrome 159 (optionally comment there) |
| [52-selectedcontent-form-reset](52-selectedcontent-form-reset/report.md) | Fixed in Chrome 158 |
| [70-number-ax-range](70-number-ax-range/report.md) | Only DevTools shows 0/0 (optional DevTools bug) |
| [70-number-comma](70-number-comma/report.md) | Intended input filtering, allowed by spec |
| [34-checked-indeterminate](34-checked-indeterminate/report.md) | Spec conflict, open CSSWG issue #9706 |
| [58-vertical-range-arrows](58-vertical-range-arrows/report.md) | Chromium matches ARIA guidance; Firefox is the outlier |
