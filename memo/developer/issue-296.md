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

## WebKit (CI)

The first CI run failed in WebKit only:
1. The wrapper row called `byId("wrapper")` after the listbox had closed and unmounted it.
   That was a test bug, fixed with `queryByTestId`. WebKit makes no Tab stop of the wrapper.
2. In WebKit, Shift+Tab from an **open** MultiSelect's Trigger leaves focus on the Trigger: no
   focusin or focusout, and the keydown is not prevented. Probed on CI with temporary commits
   (since removed):
   - A plain `<button popovertarget>` with an open `auto` popover (source = the button) and a
     scrolling listbox: Shift+Tab reaches the previous button in WebKit, Chromium and Firefox,
     with or without tabindex=-1 on the popover or the list.
   - The real MultiSelect: stuck in WebKit when open, whether or not the label is there and even
     with every tabindex attribute stripped at runtime. Closed, it works. Chromium works in all
     cases.
   So it is pre-existing and unrelated to #296's change. The row asserts this per engine (WebKit
   + MultiSelect: focus stays, the listbox stays open, no fact). Worth its own issue: find what
   in the MultiSelect Trigger or Popup makes WebKit's backward navigation stop. Candidates are
   role=combobox / aria-activedescendant on the invoker, the hidden form `<select>`, and the
   `whileShown` invoker-press listener.

Also, in Chromium and Firefox, a scrolling listbox with no tabindex is a forward Tab stop, even
directly after its invoker (probe: tab->ll). WebKit never makes one.

## Review follow-ups (dev/296b, review-296 L1–L5)

- L1: the exception is recorded in conventions 1.5 (a focus-leave listener on a container; NavigationMenu.Item is the precedent).
- L2: the reviewer's mutation (null relatedTarget ignored + focusin dropped) had survived. Now:
  - ignoring the null relatedTarget fails the "press on nothing" row;
  - dropping focusin alone fails the new "from nowhere" row. focusIn only restarts the press tracking, and that tracking is already on when focus came from the input. So the row first blurs the input (no press held, so the tracking ends) and focuses the content in the same act.
- L4: the wrapper row asserts the first-Tab branch whenever the engine is not WebKit.

Update (#302): the WebKit Shift+Tab item above is a WebKit focus-navigation bug after a press on a button's last text (any element after the button), not the open popover; see issue-302.md.
