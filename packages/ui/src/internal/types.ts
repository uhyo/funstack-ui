import type { ReactElement, ReactNode } from "react";

/** The arrow-key axis of a composite widget (Toolbar, Tabs, ToggleGroup, Slider). */
export type Orientation = "horizontal" | "vertical";

/**
 * A callback the library runs inside a Transition. May be sync or async: the library awaits
 * whatever it returns (a thenable is awaited, anything else is ignored). The return type is
 * `unknown` rather than `void | Promise<void>` so that `(next) => save(next)` compiles when `save`
 * returns data, as Server Functions usually do (conventions 2.2).
 */
export type Action<Args extends readonly unknown[] = []> = (...args: Args) => unknown;

/**
 * The base of every `details` object an action receives (the second argument of a change action).
 */
export interface ActionDetails {
  /** The DOM event that caused the action, or `undefined` for programmatic changes. */
  readonly event: Event | undefined;
}

/**
 * What an action's `details` has and a handler's does not: the action may refuse the request
 * (conventions 2.4.1). Every action prop's `details` parameter is `<Details> & Rejectable`; the
 * named details types do not contain it, because handlers share them.
 */
export interface Rejectable {
  /**
   * Call before the action returns or its promise resolves: the request counts as rejected
   * (optimistic state reverts, uncontrolled state is not written, a trigger's container stays
   * open), and **nothing is reported**: `ActionErrorProvider` is not called. Use it after catching
   * an error and showing your own message. It does not throw, does not end pending early and cannot
   * be taken back; a call after the action settled has no effect (a development warning). A virtual
   * property, like `event`: not serialised, so a Server Function passed directly has none.
   */
  readonly reject: () => void;
}

/**
 * What the commit action of a draft control (TextField, NumberField, DateField) has besides `reject`
 * (conventions 2.4.2). Only `valueCommitAction` of the first two and DateField's `valueChangeAction` are typed
 * `<Details> & Rejectable & DraftKeepable`; on every other action the property is `undefined`.
 */
export interface DraftKeepable {
  /**
   * Call before the action returns or its promise resolves: the request is refused, as with
   * `reject()` (nothing is written or reported), and what it asked to save stays in the field as an
   * unsaved draft (`data-unsaved`). The commit key tries again. Inside a Field, `message` is shown
   * as the field's error until the user edits, retries or gives up. Wins over `reject()` in the
   * same action. A call after the action settled has no effect (a development warning). A virtual
   * property, like `reject`.
   */
  readonly keepDraft: (message?: string) => void;
}

/** An action called with the next value of a controllable state. */
export type ChangeAction<T, Details extends ActionDetails = ActionDetails> = Action<
  [next: T, details: Details & Rejectable]
>;

/**
 * A change **handler**: the library reports a fact about a state, a change it could not hold
 * (conventions 2.1, the handler rule). Called synchronously in the event that reports it, outside
 * any Transition, and not awaited: nothing is pending or optimistic for it, so `(next) =>
 * setText(next)` is an urgent update. Used by Combobox's `onInputValueChange` and OTPField's
 * `onValueChange` (the text of a controlled input). Not an action.
 *
 * It may return a promise (an `async` function, a Server Function): a rejection, like a synchronous
 * throw, is passed to `reportError`. It is not an action's error, so `ActionErrorProvider` is not
 * called, and nothing warns.
 */
export type UrgentChangeHandler<T, Details extends ActionDetails = ActionDetails> = (
  next: T,
  details: Details,
) => void;

/**
 * A handler for a fact that carries no state (a toast's `onClose`). Same rule as
 * `UrgentChangeHandler`: synchronous, outside any Transition, not awaited; a returned promise's
 * rejection or a synchronous throw goes to `reportError`.
 */
export type UrgentHandler<Details extends ActionDetails = ActionDetails> = (
  details: Details,
) => void;

/**
 * Why a change action was dispatched (conventions 2.2). One library-wide vocabulary: every
 * `<Component><State>ChangeDetails` that exposes `reason` declares it with this type.
 *
 * - `"activate"`: the user acted on a trigger part (click, Enter/Space, label click, focus in an
 *   automatic-activation mode), or on the app's own invoker button of a popup. `details.event` is
 *   the native event.
 * - `"dismiss"`: the user closed the component without acting on one of its parts: Escape, Android
 *   back, an assistive-technology dismiss gesture, or a click outside (light dismiss); also a close
 *   nobody caused through the component (script, another top-layer element, focus leaving).
 *   `details.event` is the platform's `close` event (a dialog) or closing `beforetoggle` event (a
 *   popover). On an overlay Root most such closes are facts, told to `openChangeAction` with
 *   `details.kind: "fact"` (conventions 3.9.2).
 * - `"platform"`: the state changed in the browser and the library saw no user event for it. A
 *   change the browser made (find-in-page, a form reset, restored or autofilled form state, a
 *   link into a closed section), and also anything the user did before the page was hydrated:
 *   the library finds the result at mount and cannot tell which it was. Also an overlay asked to
 *   open with no element behind it: a script's `showPopover()`, `showModal()` or `show()`
 *   (conventions 3.9.18). `details.event` is the platform's own event (`reset`, `toggle`,
 *   `beforematch`, the cancelled `beforetoggle` of an overlay's open), or `undefined` at mount.
 * - `"timeout"`: the library's own timer closed the component; no user gesture and no platform
 *   event (`event` is `undefined`). Toast's auto-dismiss is the only user.
 */
export type ChangeReason = "activate" | "dismiss" | "platform" | "timeout";

/**
 * Whether the library asks for a change or tells of one that has happened (conventions 3.9.1,
 * 16.2): `details.kind` of an overlay's `openChangeAction`, and `kind` of an event log entry.
 */
export type ChangeKind = "request" | "fact";

/**
 * One entry of the event log (conventions 16.2): plain data, passed to every
 * `EventLogProvider`'s `onEvent` above a state owner. `kind` + `component` + `state` name one
 * prop of one part (`{ kind: "request", component: "Menu", state: "open" }` is `Menu.Root`'s
 * `openChangeAction`); a request entry is an attempt, logged before the action is called.
 *
 * The entry may grow: ignore an entry whose `kind` you do not know, and fields you do not know.
 */
export interface EventLogEntry {
  /**
   * Asked (where the owner's action is or would be called) or told (a fact: a dismissal, or what
   * the browser did in JS-free mode, an open included: conventions 16.6, 16.8).
   */
  readonly kind: ChangeKind;
  /** The component as imported: `"Menu"`, `"AlertDialog"`, `"NavigationMenu"`, `"Checkbox"`. */
  readonly component: string;
  /** The state, named as its controlled prop: `"open"`, `"value"`, `"checked"`, `"sort"`. */
  readonly state: string;
  /**
   * The value asked for or reported, as the state's action receives it: `true` / `false`, an
   * item's value or `null`, an array of them, a number. **Absent when it is withheld**: the text
   * the user typed (a `TextField`, a `NumberField`, a `DateField`, a `Combobox` with `allowCustomValue`) is in
   * an entry only under a provider with `typedValues`, and never when the
   * field's input has `type="password"`, or an `autocomplete` token of a password, a one-time
   * code or a payment card (conventions 16.7). Also absent for a JS-free Accordion, which has only
   * `added` and `removed`.
   */
  readonly value?: unknown;
  /** A set-valued state only: the items this change added. Absent when `value` is withheld. */
  readonly added?: readonly string[];
  /** A set-valued state only: the items this change removed. Absent when `value` is withheld. */
  readonly removed?: readonly string[];
  /** Why (conventions 2.2). */
  readonly reason: ChangeReason;
  /** The `id`s of the `EventLogProvider`s above the owner, outermost first. */
  readonly scope: readonly string[];
}

/**
 * What a pure trigger (`Button`, `Dialog.Close`, `Popover.Close`, `Menu.Item`, `Toast.Action`)
 * or a `Form.Root` does with an activation (a submission) that arrives while its own action is
 * pending (conventions 2.5.1):
 *
 * - `"run"`: the activation runs the action again, in the same transition; the part shows
 *   `data-pending` until every run has settled and is never `aria-disabled` because of pending.
 * - `"ignore"`: the activation starts nothing and its default action (a link's navigation, a
 *   form submission, a command) is cancelled; the part renders `aria-disabled="true"`
 *   meanwhile (for a form, its `Form.Submit`).
 *
 * `"ignore"` is the default everywhere. It applies only while a promise the action returned is
 * unsettled: a synchronous action is never ignored.
 */
export type WhilePending = "run" | "ignore";

/**
 * The item value type of a Root's output positions (conventions 9.4.1): `V`, or `string` when
 * `V` is `never`. An empty array literal (`defaultValue={[]}`) infers `never`, so a set-valued
 * Root's `next`, `details.added` / `removed` and state name `InferredValue<V>`; input positions
 * (`value`, `defaultValue`) stay plain.
 *
 * It also drops function members: a state setter as the only inference site infers its
 * parameter, `SetStateAction<T>`, whose updater survives `V & string` as `((prev: T) => T) &
 * string`. So every Root's function-form state is `State<InferredValue<V>>`.
 */
export type InferredValue<V> = [V] extends [never]
  ? string
  : Exclude<V, (...args: never[]) => unknown>;

/** A prop value that is either a plain value or a function of the part's state. */
export type StateValue<T, State> = T | ((state: State) => T);

/**
 * Element polymorphism. Element form replaces the default element and the library merges its
 * props into it; function form receives the merged props and the part's state and renders
 * whatever it likes (it must spread `props` onto a DOM element).
 */
export type RenderProp<Props, State> =
  | ReactElement<Partial<Props>>
  | ((props: Props, state: State) => ReactNode);
