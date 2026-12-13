# jsdom 31.1 `setPointerCapture` and consumers' tests (2026-12-13)

Follow-up of #268 / the jsdom 31.2.0 bump. jsdom 31.1 added `setPointerCapture`,
`releasePointerCapture`, `hasPointerCapture` (`lib/jsdom/living/nodes/Element-impl.js`): any pointer
id but the mouse's (1) throws `NotFoundError`; id 1 returns silently and never captures
(`hasPointerCapture(1)` stays false). Our own suite is shielded by
`src/__tests__/pointer-capture-shim.ts` (installed over the native methods in jsdom).

## Library call sites: all guarded, nothing throws

- `internal/pointer-capture.ts` `capturePointer` (try/catch, returns false on a throw): Combobox
  Input press, Menu.Popup open at a point, Menu.ContextTrigger press-drag-release, swipe start.
- `number-field/use-step-button.ts`, `slider/slider-root.tsx`: own try/catch around
  `setPointerCapture`.
- `internal/swipe.ts` `clear()`: `hasPointerCapture` / `releasePointerCapture` in try/catch.
- `menu/menu-gestures.ts`: `elementFromPoint` is feature-checked (jsdom has none).

## Consumer check (built package, no shim)

Scratch consumer: `npm pack --ignore-scripts` of `packages/ui` at ffc5ba6d, installed with React
19.3, @testing-library/react + user-event (latest), vitest 5.1.2; our popover and dialog shims as
the consumer's polyfills (jsdom has no Popover API, no `showModal`); a spy logging every capture
call, uncaught errors and `console.error`. Same file on jsdom 30.1.3 and 31.2.0. Drivers:
`fireEvent` without `pointerId` (jsdom's default 0), `fireEvent` with `pointerId: 1`, user-event
(mouse pointer id 1; its `contextmenu` carries id 0).

| Scenario | 31.2.0 capture call | Outcome vs 30.1.3 |
| --- | --- | --- |
| Slider thumb press-move-release | id 0 throws (caught); id 1 no-op | same (value from zero-size rect, same in both) |
| NumberField Increment press/hold, click | same | same (value 2) |
| Menu.ContextTrigger right press, release on item | id 0 throws (caught) / id 1 no-op | same (opens; release does not activate: no `elementFromPoint`) |
| Menu.Trigger click, item click | none | same |
| Combobox: open by typing, press Input again | id 0 throws (caught) / id 1 no-op | same (stays open) |
| Drawer swipe down 200 px (mocked popup rect) | id 0 throws (caught) / id 1 no-op | **id 1: swipe now dismisses on 31.1+**; jsdom 30 never did (no method: TypeError caught, the swipe never starts); id 0: never |
| Toast | no pointer code (no swipe) | n/a |

No uncaught error and no `console.error` from capture in any row (only the expected "Menu.Popup has
no accessible name" dev error of the bare test markup). So no library fix is needed. The one change
is an improvement: a Drawer swipe driven with pointer id 1 (user-event, or `fireEvent` with
`pointerId: 1`) and a mocked `getBoundingClientRect` now works in jsdom, as in a browser. With
`fireEvent`'s default id 0 it does not start, which is also what a browser does with a synthetic
pointer that is not active.

## Is it a jsdom bug? No

Pointer Events 3, `setPointerCapture`: "If the pointerId provided as the method's argument does
not match any of the active pointers, then throw a NotFoundError"; "If the pointer is not in the
active buttons state ... terminate these steps". jsdom has one active pointer (the mouse, id 1)
whose buttons are never down, so throwing for other ids and doing nothing for id 1 is conformant.
Browsers also throw for the id of a synthetic `PointerEvent` (`capturePointer`'s comment). The
release note says as much ("jsdom's simulated mouse has no pressed buttons, so capture is never
set"). Nothing to report upstream. A feature request ("let dispatched pointer events make pointers
active") would be a design change jsdom has not signalled interest in; not drafted.
