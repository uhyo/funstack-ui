# #288 notes: app-level event log

Accepted by the user on 2026-12-06 with a smaller entry (`kind`, `component`, `state`, `value`,
`reason`, `scope`; no `part`, `prop`, `details`, `event`) and written into the rules:
conventions 16, `design/CHANGELOG.md` #288 entry. Plan: `memo/architect/288-plan.md`. The
proposal file is deleted (commits 02ad8c86, 9eb7b0b9). What follows is the first round's notes;
where they mention `details` or `prop` they are superseded.

Proposal: `design/proposals/288-event-log.md` (branch `docs/288`). Replaces `onOpenChangeRequest` (#282), which the user withdrew before release (a
developer reverts it on `dev/282-revert`; at the time of writing master still has its rules and
code, so the proposal cites no section that the revert removes).

## What I checked

- `CSPProvider` (`packages/ui/src/csp/csp-provider.tsx`, `internal/csp-context.ts`) is the
  library's only provider: a `"use client"` module with its own subpath, also exported from the
  root entry. The event log follows that shape.
- `use-overlay-root.ts`: `send` (every dispatched request, awaited or urgent), the `factOnly`
  branch of `requestClose` (the controlled close with no action, which then arrives as a fact
  through `notifyClosed`), `notifyClosed` (every fact). Two emit points cover the overlays:
  `send` and `notifyClosed`. The `factOnly` close needs no emit of its own, which is what makes
  "no change reported twice" fall out of the code.
- HoverCard opens from a timer (`use-hover-card-interest.ts`), so "synchronous in the event" is
  not true for every entry.

## Reasoning kept out of the proposal

- Why the log does not weaken the model the way #282 did: #282 put the observer on the
  component, where it had to be defined against the other two props (hence "asked, then told").
  The log has no relation to define: it is a list of the calls of the two channels.
- `details` as one field, not flat `reason` / `event`: the entry then has no field whose
  meaning could drift from the prop's docs. Cost: `entry.details.reason` is one level deeper.
- `kind` values use the conventions' own words (request, fact). `"commit"` as a kind was
  considered for `<state>CommitAction` and dropped: a commit action is a request, and `prop`
  tells it apart.
- Identity: an element was the first idea. Roots without an element, and popups whose element
  is not mounted while closed, make it `null` in the common case.
- Bubbling order innermost first is arbitrary but must be fixed; innermost first matches DOM
  bubbling.
- Context value shape for the implementation: `{ emit(entry), scope }`, where a nested provider
  builds `scope` once per `id` change and `emit` calls its own handler (through a ref) and then
  the parent's `emit`. A provider with neither `onEvent` nor `id` could return its children.
- Privacy is the real risk of the later phases: an app-level logger that receives every text
  value by default will end up shipping OTP codes to an analytics vendor. v1 has only booleans.
- Not measured: the cost claims (one context read, a null check) are by construction, not from
  a benchmark.

## If approved

- conventions: a short section for the channel (the entry, timing, scope), the handler list and
  type-guard allow-list (`EventLogProviderProps.onEvent`), packaging (the new subpath),
  `overlay-open-state.md` (where entries are emitted); `docs/vision.md` sentence; CHANGELOG.
- Docs: a concept page, and the "Logging without waiting" callout points to it.

## Second round (the minimal entry)

- Derivability of part and prop from `kind` + `component` + `state`, checked by grepping every
  `*Action` and `on*` prop in `packages/ui/src`: holds for the nine overlay owners. Fails for
  pure triggers (`action` on `Menu.Item`, `Dialog.Close`, `Popover.Close`, `AlertDialog.Action`,
  `Toast.Action`, Button) and for Slider / NumberField (`valueChangeAction` and
  `valueCommitAction`). Not checked: whether a Checkbox inside a CheckboxGroup dispatches on
  both owners (a later-phase question: it would be two entries for one click).
- The hook's `component` option is `"dialog"` for AlertDialog, so the entry's name cannot come
  from it.
- The Server Function cost: one call per entry is certain; "a framework may run them one at a
  time" is from memory of Next.js queueing Server Actions, not verified here.
