# FRICTION.md: Workbench on `@funstack/ui` 0.1.0-beta.10

Stack: Next.js 16.4.6 (App Router, Turbopack, `cacheComponents: true`), React 19.3.1, TypeScript 5.9.
Verification: Playwright 1.65.2 scripts in `e2e/`, run against `next dev` (port 3919) and `next start` (port 3920) in Chromium and Firefox. WebKit could not launch (see F10). Raw outputs: `../containers-{chromium,firefox}-{dev,prod}.txt`, `../axe-dev.txt`.

I read the installed skill first, then `concepts/nextjs.md`, `components/popover.md` (whole "Popups inside a popup" section), `dialog.md`, `drawer.md`, `menu.md`, `toast.md`, `combobox.md` (palette recipe), `transitions.md#closed-popups` and the anatomy and props of every component I used. I never opened the compiled JS.

## Findings

### F1. bug: a popup open at hydration inside a container open at hydration: one Escape closes both layers

- **Doing:** "Defaults at mount" checks (`/lab/defaults?which=…`, `components/Defaults.tsx`).
- **Expected:** "Escape closes the innermost popup only" (`components/popover.md#nested-popups`), "One Escape closes one layer" (skill, `concepts/browser-owned-state.md`). Radix and Base UI close one layer per Escape.
- **Happened:** in Chromium and Firefox, dev and prod, the first Escape closes both layers when both were `defaultOpen` in the server-rendered page:

  | Outer (`defaultOpen`)                                           | Inner (`defaultOpen`)                       | First Escape                                                                                                   |
  | --------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
  | Popover                                                         | Popover (with or without a focusable child) | closes both. `onOpenChange(false, dismiss)` for inner, then outer                                              |
  | modal Dialog                                                    | Menu                                        | closes both. Firefox reports both. **Chromium reports only the Dialog**: the Menu's `onOpenChange` never fires |
  | modal Dialog                                                    | Popover                                     | closes both. Firefox reports both. Chromium reports only the Dialog                                            |
  | non-modal Dialog                                                | Popover                                     | correct (closes only the Popover)                                                                              |
  | Popover `defaultOpen`                                           | Popover opened by click                     | correct                                                                                                        |
  | the same pages reached by **client navigation** (`router.push`) |                                             | correct                                                                                                        |

  So it is the hydration path. The plain platform does not do this: I checked raw `<dialog popover>` nesting and `showModal()` + `showPopover()` without user activation (`../cw.mjs`, `../cw2.mjs`), and one Escape closed one layer in both engines.

- **Docs:** they say nothing about it. The docs promise one layer per Escape.
- **Workaround:** don't nest `defaultOpen` popups in server-rendered pages. Open the inner one from an effect or a click.
- **Repro** (a Client Component page, loaded with a full page load):
  ```tsx
  <Popover.Root defaultOpen onOpenChange={(o, d) => console.log("outer", d.reason)}>
    <Popover.Trigger>Outer</Popover.Trigger>
    <Popover.Popup aria-label="outer">
      <Popover.Root defaultOpen onOpenChange={(o, d) => console.log("inner", d.reason)}>
        <Popover.Trigger>Inner</Popover.Trigger>
        <Popover.Popup aria-label="inner">
          <input aria-label="x" />
        </Popover.Popup>
      </Popover.Root>
    </Popover.Popup>
  </Popover.Root>
  ```
  Press Escape once: both close, and the console shows `inner dismiss`, `outer dismiss`.

### F2. docs: "throw to keep the dialog open" in `Dialog.Form` takes down the whole Next page

- **Doing:** the "Request changes" nested modal: `Dialog.Form action={async (fd) => { try { await api() } catch (e) { toast(); throw e } }}`.
- **Expected:** the `closeOnSettle` row says "throw to keep the dialog open", and the `action` row says "A rejection leaves the dialog open."
- **Happened:** the thrown error went to the nearest Error Boundary. With no boundary of my own, that was Next's root boundary, and the whole page became "This page couldn't load" (`pageerror: Request changes failed (simulated 503)`).
- **Docs:** they misled me. The rows read as if throwing were a local control-flow tool. The Error Boundary is mentioned elsewhere (skill item 4, `concepts/nextjs.md`), but not next to "throw".
- **Workaround:** `useActionState` returns `{ error }`, and `render={<Form.Root error={state.error} />}` plus `<Form.Error />`, as in the `concepts/nextjs.md` dialog recipe. This works: the dialog stays open, the message shows, and a retry succeeds and closes it.

### F3. DX: one synchronous action prop makes a part wait behind every unrelated save

- **Doing:** I added a logging `valueChangeAction={(v) => log(v)}` to the detail Tabs. Settings is a controlled Dialog with `openChangeAction={setOpen}`, so that code can close it.
- **Measured** (`e2e/held.mjs`, 1.5 s saves):
  - Settings opened 1516 ms after the click while a row Assign save was pending.
  - A Tabs panel switch took 1527 ms while a Status save was pending (28 ms when idle).
  - The uncontrolled row Menu opened in 61 ms.
  - The app-opened detail Dialog (`setOpen(true)` urgent, `onOpenChange` only) opened in 56 ms.
- **Docs:** the skill (item 3) and `concepts/action-props.md` say this exactly, so it is not a surprise to a careful reader. Still, nothing in development flags it, and a logger or analytics hook is the most natural thing to pass. Radix and Base UI have no such coupling between unrelated widgets.
- **Workaround:** keep logging in `onOpenChange` only. Don't pass `openChangeAction` unless a request must be vetoable.

### F4. docs: wrong callback order for "a pointer press on the outer Close part"

- `components/popover.md#nested-popups`: "A press inside the outer popup but outside the inner one, the outer Close part pressed with the pointer included, closes the inner one … before the click closes the outer one."
- **Observed**, every time, in both engines (lab Popover, detail Dialog `✕`, Settings `✕`): `outer openChangeAction(false, activate)` is logged **before** `inner onOpenChange(false, dismiss)`. The hide order may be as documented, but `toggle` is async, so the inner fact reaches JS after the outer request.
- This matters to code that branches on "was something open inside when we closed". Either document the callback order, or deliver the inner fact first.

### F5. docs: the skill's two-step-mount sentence leaves out "with `transition`"

- **Doing:** a component that reads `Popover.Popup`'s `ref` in `useLayoutEffect` and `useEffect` (`components/Lab.tsx` `RefReader` and `ClientRefReader`).
- **Results** (dev and prod, Chromium and Firefox):
  - Hydrated Popups: the ref is set in both effects, with or without `transition`.
  - Popups mounted on the client **without** `transition`: the ref is set.
  - Popups mounted on the client **with** `transition` (even `"none"`): the ref is `null` in both effects.
- **Docs:** `concepts/transitions.md#closed-popups` and the `transition` prop row describe this exactly ("Not affected: … a Popup without `transition`"), and I was prepared. The skill says it for every overlay Popup that mounts closed, without the condition. The real trap is that adding `transition` later silently breaks existing mount-effect code. A development warning when a ref is read before the element exists can't be done, so the prop docs are the right place, and they have it.

### F6. docs: a context-menu region rendered as `role="listitem"` breaks list semantics (axe)

- `Menu.ContextTrigger render={<div role="listitem" />}`, with the `Menu.Popup` and `AlertDialog` "next to the region" as the docs ask, inside `role="list"`.
- axe reports `aria-required-children (critical)` on the list whenever the menu is open.
- `context-menu.md` covers `<tr>` ("put it inside a cell") but not ARIA lists or `<ul>`. Workaround: put the Popup inside the region element. Docs nit.

### F7. DX: popups come back with their container, but focus does not

- Route away (Next's Activity) and back, a Suspense re-suspend, an own `<Activity>`, a collapsed then expanded Collapsible: in every case the inner popup comes back as documented ("without moving focus"), but focus is on `<body>`.
- For a **Menu** that is odd: an open `role="menu"` with focus outside it, so arrow keys do nothing until the user clicks. Escape still closes it, correctly.
- Expected (Radix and React Aria): a menu restored without focus would close, or take focus.
- This matches the docs, so it is a DX nit, not a bug.

### F8. nit: `Menu.RadioItem` keeps the menu open by default

- "Move to → Atlas" left the whole menu stack open after the save. This is documented (`closeOnActivate`, default `false`) and right for view options, but for a submenu that is really a command, `closeOnActivate` is easy to miss.

### F9. observation: a drag that dismisses the Drawer gives a popup inside it no `onOpenChange`

- With the Due popover open in the mobile Drawer, a swipe down closes the Drawer (`onOpenChange(false, dismiss)`, the swipe's `pointerup`). The popover is unmounted with the content and never reports.
- A press and a release in different places is not a light dismiss, so this is consistent with the platform. The nested-popups section could mention it next to "a press outside both closes both".

### F10. environment: WebKit

- Playwright WebKit fails to launch on this WSL2 host: missing `libgtk-4.so.1`, `libgraphene-1.0.so.0`, `libevent-2.1.so.7`, `libopus.so.0`, GStreamer libraries. Not tested.

### F11. my own mistake, still worth a line in the docs: `display` on a popup class

- `.card { display: grid }` on `HoverCard.Popup` overrides the UA's `[popover]:not(:popover-open) { display: none }`, so every row showed an empty card.
- Fix: `.card:popover-open { display: grid }`. The docs' CSS samples avoid it, and Drawer's starter stylesheet does it right, but the Styling sections never say it.

## Containers table

Measured in Chromium and Firefox, dev and prod. The results were identical across the four runs, apart from timing and one stray HoverCard dismiss when the mouse crossed a row. "No cb" means no `onOpenChange` and no `openChangeAction` fired for the inner popup.

| Container → inner                                                     | How the container went away                 | Inner popup                                                        | Callbacks                                                                  | Focus after                                  | Escape and outside click afterwards                                | Inert or stray top layer | Matches docs       |
| --------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------ | ------------------------ | ------------------ |
| Detail non-modal Dialog → Due Popover                                 | Escape                                      | Esc 1 closes the Popover, Esc 2 the Dialog                         | due `dismiss`, then detail `onOpenChange dismiss`                          | Popover trigger, then the row title (opener) | correct                                                            | none                     | yes                |
| same                                                                  | outside click (page)                        | Popover closes, Dialog stays (no `lightDismiss`)                   | due `dismiss`                                                              | body                                         | –                                                                  | none                     | yes                |
| same                                                                  | `✕` Close part (pointer)                    | both close                                                         | detail `openChangeAction(false, activate)` **then** due `dismiss`          | opener                                       | –                                                                  | none                     | order differs (F4) |
| same                                                                  | controlled `open={false}` from code         | leaves with it; gone on reopen (no `keepMounted`, remounts closed) | no cb                                                                      | opener                                       | Esc then closes the Dialog                                         | none                     | yes                |
| same                                                                  | route away (Alt+2) and back                 | hidden on /activity, **back** with the Dialog                      | no cb                                                                      | body                                         | Esc on /activity does nothing; after return Esc closes the Popover | none                     | yes (F7)           |
| Detail Tabs (`keepMounted`) → Comments Popover                        | tab switch away (keyboard) and back         | hidden, comes back                                                 | no cb                                                                      | stays on the Tab                             | Esc closes the Popover, then the Dialog                            | none                     | yes                |
| JS-free Accordion → help Popover                                      | collapse (Enter on summary), expand         | hidden, comes back                                                 | no cb                                                                      | summary                                      | Esc closes the Popover                                             | none                     | yes                |
| JS-free Accordion → priority Menu                                     | moving focus to the summary                 | Menu closes (focus left) before the collapse                       | `dismiss`                                                                  | summary                                      | –                                                                  | none                     | yes (menu rule)    |
| library Collapsible → checklist Menu                                  | same                                        | same                                                               | `dismiss`                                                                  | summary                                      | –                                                                  | none                     | yes                |
| controlled Collapsible (lab) → Popover                                | `open={false}` and back from code           | hidden, comes back                                                 | no cb                                                                      | body                                         | Esc closes it                                                      | none                     | yes                |
| Detail Dialog → nested modal "Request changes" → Combobox             | Esc ×4                                      | listbox → text revert → modal → detail                             | `rc-reviewer dismiss`, (none), `request-changes dismiss`, `detail dismiss` | input, input, opener button, row title       | correct                                                            | none                     | yes                |
| same                                                                  | detail closed from code with the modal open | modal gone; not back on reopen                                     | no cb                                                                      | opener                                       | –                                                                  | **not inert** afterwards | yes                |
| Settings modal Dialog (`keepMounted`) → Theme Popover                 | Escape ×2                                   | layer by layer                                                     | theme `dismiss`, settings `dismiss`                                        | trigger → Settings button                    | correct                                                            | none                     | yes                |
| same                                                                  | `✕` (pointer)                               | both close; Popover closed on reopen                               | settings `openChangeAction(false)` then theme `dismiss`                    | Settings button                              | –                                                                  | none                     | order (F4)         |
| same                                                                  | backdrop click                              | only the Popover closes (Dialog has no `lightDismiss`)             | theme `dismiss`                                                            | dialog element                               | –                                                                  | none                     | yes                |
| same                                                                  | `open={false}` from code, then `true`       | hidden, **comes back** (`keepMounted`)                             | no cb                                                                      | inside the Popover on return                 | Esc closes the Popover, then Settings                              | none                     | yes                |
| Settings → Density Menu                                               | same                                        | Menu comes back open                                               | no cb                                                                      | Menu item                                    | –                                                                  | none                     | yes                |
| Settings Tabs → Popover                                               | tab switch (keyboard) and back              | hidden, comes back                                                 | no cb                                                                      | Tab                                          | Esc closes it                                                      | none                     | yes                |
| Settings Tabs → digest Combobox                                       | moving focus to the Tab                     | listbox closes (focus left)                                        | `dismiss`                                                                  | Tab                                          | –                                                                  | none                     | yes                |
| Board row → delete AlertDialog (modal)                                | route away (Alt+2) and back                 | hidden (page **not** inert on /activity), comes back modal         | no cb                                                                      | Cancel (the modal takes focus)               | Esc closes it                                                      | none                     | yes                |
| Board row Menu + submenu                                              | route away and back                         | both come back (with the page, about 750 ms in dev and prod)       | no cb                                                                      | body, with an open menu (F7)                 | Esc closes it                                                      | none                     | yes                |
| NavigationMenu panel → Popover                                        | Esc ×2                                      | layer by layer                                                     | help `dismiss`, nav `dismiss`                                              | –                                            | correct                                                            | none                     | yes                |
| same                                                                  | panel Trigger click                         | both close; Popover closed on reopen (unmounted)                   | help `dismiss`                                                             | Views                                        | –                                                                  | none                     | yes                |
| same                                                                  | focus leaves the panel                      | panel closes; inner unmounted                                      | nav `dismiss` only                                                         | –                                            | –                                                                  | none                     | yes                |
| lab controlled Popover → Popover                                      | outer `open={false}` from code              | leaves; not back (remount)                                         | no cb                                                                      | outer Trigger                                | –                                                                  | none                     | yes                |
| same                                                                  | outer Close by keyboard                     | same                                                               | outer `openChangeAction(false)` only                                       | outer Trigger                                | –                                                                  | none                     | yes                |
| lab non-modal Dialog → Menu + submenu                                 | `open={false}` from code                    | submenu closes, as documented                                      | submenu `dismiss`                                                          | Trigger                                      | –                                                                  | none                     | yes                |
| own `<Activity>` → Popover                                            | hidden, visible                             | hidden, comes back                                                 | no cb                                                                      | body                                         | Esc while hidden does nothing; after return Esc closes it          | none                     | yes                |
| Suspense re-suspend (urgent update) → Popover                         | fallback, then content                      | hidden with the content, comes back                                | no cb                                                                      | body                                         | Esc closes it                                                      | none                     | yes                |
| Mobile Drawer → Due Popover                                           | swipe down                                  | Drawer closes, Popover unmounted                                   | detail `dismiss` only                                                      | opener                                       | –                                                                  | none                     | F9                 |
| `defaultOpen` Popover → `defaultOpen` Popover (hydrated)              | Escape                                      | **both close on one Escape**                                       | inner `dismiss`, outer `dismiss`                                           | outer Trigger                                | **wrong layer**                                                    | none                     | **no (F1)**        |
| `defaultOpen` modal Dialog → `defaultOpen` Menu (hydrated)            | Escape                                      | **both close**                                                     | Chromium: dialog only; Firefox: both                                       | body                                         | **wrong**                                                          | none                     | **no (F1)**        |
| `defaultOpen` Tabs `keepMounted` hidden panel → `defaultOpen` Popover | select the tab                              | not shown until its tab is selected, then shown                    | no cb                                                                      | –                                            | Esc closes it                                                      | none                     | yes                |

No case left an element inert, or an invisible popup in the top layer. My `topLayer` probe checks `checkVisibility()` and hidden or inert ancestors, and found nothing.

## Other verification

- `tsc --noEmit`: passes (one round of fixes, only for Next's generated `PageProps` and `LayoutProps`). `next build`: passes. `/`, `/activity` and `/lab/defaults` are partially prerendered.
- **Pending and rollback** (`e2e/saves.mjs`, failure mode forced) work as documented, in both engines, dev and prod:
  - Select, MultiSelect, Combobox, a `Popover.Close` day picker, `AlertDialog.Action` and a toast Undo all show `data-pending` and roll back on `details.reject()`.
  - The AlertDialog stays open on failure. A failed Undo keeps its toast with the "Could not undo" text.
- **Clicks right after a Suspense reveal** (`e2e/reveal-click.mjs`): 24 clicks on a row's menu as soon as the row streamed in (Chromium 30–60 ms after attach, Firefox 60–110 ms). Every click opened the menu with all 4 items, in both engines, dev and prod.
- **axe-core** (Chromium, 16 states with popups open):
  - F6 (my list markup plus the Popup placement).
  - A `landmark-banner-is-top-level` from my own `<header>` inside a dialog.
  - Everything else is clean: menus, submenus, HoverCard, Tooltip, AlertDialog, Drawer, Combobox, MultiSelect, nested modal, NavigationMenu and palette.
- **Console:**
  - The library logged nothing during normal use, in any engine, dev or prod.
  - Deliberate misuse (`/lab/misuse`) logged two `console.error`s, both precise, with the fix in the message: "`Popover.Root`: `open` is set without `onOpenChange` … Pass `onOpenChange={setOpen}` …" and "`Dialog.Popup`: the dialog has no accessible name …".
  - Firefox's own warning, "The execution of microtasks on this page was reordered…", is not from the library.
  - `Error in input stream`, React #412 and "The server could not finish this Suspense boundary" appear only when my scripts navigate during a stream. Not from the library.
- **Mobile** (390×844): screenshots in `screenshots/mobile-*.png`. The Drawer, the Popover inside it, the nested modal, Settings and the row menu with its submenu all work. The submenu flips to the left and overlaps its parent at that width.

## What was pleasant

- The nested-popup model is the best documented I have used. Almost every row of the table above was predicted by one paragraph of `popover.md#nested-popups`, including the surprising parts (hidden but still open, no callback, focus unmoved).
- `keepMounted` Settings restoring an open Popover and Menu after a close from code is genuinely nice.
- The modal AlertDialog survives Next's Activity correctly: the page is not left inert, and the dialog is modal again with focus on Cancel when you come back.
- Rollback with `details.reject()` worked first time for every control. `toast.update` plus `reject()` for a failed Undo is a good pattern.
- No provider, subpath imports, native `<select>`, `<details>` and popovers.
- The types caught nothing because I made no type mistakes: `Select.Root<Status>` and `Menu.RadioGroup<Priority>` gave typed `next` with no casts.
- The development errors are short and actionable.

## How the skill felt

Dense but accurate. It is front-loaded with rules that only make sense after a day with the library (item 3 is one huge paragraph). Everything it claimed held up in testing except the missing `transition` condition (F5). The pointers to `concepts/nextjs.md` and the palette recipe saved real time. I would like a short "nested popups" bullet in the mental model with the 4-row summary: hidden containers keep inner popups, library closes keep them, dismissals report them, Escape goes one layer.

## Top 5 changes I'd want

1. Fix F1 (`defaultOpen` nested popups at hydration: one Escape closes two layers; Chromium drops the inner fact).
2. Reword `Dialog.Form`'s "throw to keep the dialog open" (F2): point at `useActionState` and `Form.Root error`, and say a throw reaches an Error Boundary.
3. A development warning, or at least a devtools-visible hint, when a part's transition is held by another component's pending action for more than about 500 ms (F3).
4. Deliver nested `onOpenChange` facts before the outer request on a pointer Close (F4), or document the real order.
5. Close (or focus) a restored Menu that comes back from a hidden container without focus (F7), and mention ARIA lists in the context-menu docs (F6).

## Verdict

I would ship an internal production app on this beta. A public one waits on F1 (wrong Escape layering for popups open at hydration) and needs care with F3's held transitions. Nothing else blocks.
