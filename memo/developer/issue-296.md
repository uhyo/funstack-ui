# #296: Tab from a Combobox / MultiSelect into a scrolling listbox (branch dev/296)

Cause: Chromium and Firefox make a scroller with no focusable content a Tab stop. The Input's
`focusout` had the List as its `relatedTarget`, which counts as inside, so nothing closed. Then
focus left the List, and no part listened for that.

Fix, in two halves:
1. `tabIndex: -1` is owned on Combobox.List / Popup and MultiSelect.List / Popup. It keeps them
   out of the Tab order, and it also satisfies axe (a scrollable region that is focusable). A
   press can't click-focus them: pointerdown and mousedown are already prevented on the Popup.
2. `usePopupFocusLeave` (internal/use-listbox-popup.ts) adds native focusin / focusout listeners
   on the popup element that run the Root's `useDeferredLeave` focusIn / focusOut. This covers a
   consumer scroller (a wrapper around the List) or focusable content in the Popup. They are
   native, not React `onBlur`, so the consumer's onFocus / onBlur on the Popup are not owned.

Mutations:
- No `tabIndex` (all four parts): 8 browser rows fail (Chromium and Firefox, scroll on the List
  and on the Popup).
- No popup listeners: the 4 wrapper rows fail in the browser, and the jsdom "focus leaving the
  Popup's content" row fails.

WebKit can't run locally, so it was checked on CI. Its wrapper row takes the one-Tab path.
