// The public props, state and details types of `Combobox.Root` (design/components/combobox.md 3,
// 15.2), apart from its implementation in combobox-root.tsx, which re-exports them.
import type { ReactNode } from "react";
import type {
  ActionDetails,
  ChangeAction,
  ChangeKind,
  ChangeReason,
  InferredValue,
  StateValue,
  UrgentChangeHandler,
} from "../internal/types.js";

/** Details passed as the second argument of `Combobox.Root`'s `valueChangeAction`. */
export interface ComboboxValueChangeDetails extends ActionDetails {
  /**
   * `"activate"`: the user accepted an option (Enter, click; `details.event` is the `keydown` or
   * `click`), committed free text with `allowCustomValue` (Enter: the `keydown`; focus leaving:
   * the `focusout`), or pressed Clear (`click`).
   * `"platform"`: a form reset (`details.event` is the `reset` event).
   */
  readonly reason: ChangeReason;
  /** `true` when `next` is free text committed under `allowCustomValue`, not an option's value. */
  readonly custom: boolean;
  /**
   * The control would be valid holding this value: the Input's `required` (a selection) and,
   * inside a Field, `validate` for the next value. Other constraints on the Input (`pattern`,
   * `minLength`) describe the typed text and are not included. Not a server error. Information
   * only: the change is dispatched either way (conventions 2.2).
   */
  readonly valid: boolean;
}

/** Details passed as the second argument of `Combobox.Root`'s `onInputValueChange`. */
export interface ComboboxInputValueChangeDetails extends ActionDetails {
  /**
   * `"activate"`: typing (the `input` event), an accepted option's label, Clear.
   * `"dismiss"`: a revert: focus left with unmatched text, the selection rolled back, or Escape
   * with the listbox closed and edited text (the `keydown`).
   * `"platform"`: form reset (the `reset` event), or text found in the input at mount
   * (`undefined`).
   */
  readonly reason: ChangeReason;
}

/** Details passed as the second argument of `Combobox.Root`'s `openChangeAction` and `onOpenChange`. */
export interface ComboboxOpenChangeDetails extends ActionDetails {
  /**
   * `"request"`: asked, before the change. What the action returns is awaited, and
   * `details.reject()` refuses. `"fact"`: told, after the listbox closed (a dismissal). Not
   * awaited; on a controlled Root, `details.reject()` shows it again. A call with `true` is
   * always a request.
   */
  readonly kind: ChangeKind;
  /**
   * `"activate"`: typing, ArrowDown / ArrowUp / Alt+ArrowDown, the Trigger, a click on the input
   * with `openOnClick`, an accepted option (the close after it), Alt+ArrowUp, a foreign
   * invoker; in multiple mode, a chip taking focus while an open is on its way (the cancel).
   * `"dismiss"`: Escape, light dismiss, focus leaving the combobox, another top-layer element.
   * `"platform"`: a script's `showPopover()` (`event` is the cancelled `beforetoggle`), or the
   * popup was found open on mount (only script can cause it; `event` is `undefined`).
   */
  readonly reason: ChangeReason;
}

/** State of `Combobox.Root`, passed to the function forms of `announce` and `children`. */
export interface ComboboxRootState<V extends string = string> {
  /** Optimistic selection. Content rendered from it must not suspend. */
  readonly value: V | null;
  /** The text in the input (urgent). */
  readonly inputValue: string;
  /** The deferred text the mounted results are for. */
  readonly query: string;
  /** `inputValue !== query`: the results shown are for an older text. */
  readonly stale: boolean;
  /** The value of the option `aria-activedescendant` points at, or `null`. */
  readonly activeValue: V | null;
  /** Optimistic open state. */
  readonly open: boolean;
  /** A `valueChangeAction` or `openChangeAction` dispatched through this Combobox is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop, or the enclosing Field's. */
  readonly disabled: boolean;
  /** The `readOnly` prop, or the enclosing Field's (`data-readonly`). */
  readonly readOnly: boolean;
}

/** Details passed as the second argument of `valueChangeAction` in multiple mode (design 15.2). */
export interface ComboboxMultipleValueChangeDetails<
  V extends string = string,
> extends ActionDetails {
  /**
   * `"activate"`: the user toggled an option (Enter, click), added free text
   * (`allowCustomValue`), removed a chip (Backspace or Delete: the `keydown`; `ChipRemove`: the
   * `click`) or pressed Clear.
   * `"platform"`: a form reset (`details.event` is the `reset` event).
   */
  readonly reason: ChangeReason;
  /** Values this dispatch added, in the order they join the value. */
  readonly added: readonly V[];
  /** Values this dispatch removed, in value order. */
  readonly removed: readonly V[];
  /** `true` when `added` is free text committed under `allowCustomValue`. */
  readonly custom: boolean;
  /**
   * The control would be valid holding this value: the Input's `required` ("at least one")
   * and, inside a Field, `validate` for the next selection. Not a server error. Information
   * only: the change is dispatched either way (conventions 2.2).
   */
  readonly valid: boolean;
}

/** State of `Combobox.Root selectionMode="multiple"`: as `ComboboxRootState`, with the selection as a list. */
export interface ComboboxMultipleRootState<V extends string = string> extends Omit<
  ComboboxRootState<V>,
  "value"
> {
  /** Optimistic selection, in pick order. Content rendered from it must not suspend. */
  readonly value: readonly V[];
}

/** The props `Combobox.Root` has in both modes (design 15.2). */
export interface ComboboxRootBaseProps {
  /**
   * Controlled input text. `undefined`: uncontrolled.
   *
   * Single selection: a change you make on your own (not in answer to `onInputValueChange`, and
   * not to `""`) renames the selection, so focus leaving keeps it, as after a language switch.
   * Transform typed text in `onInputValueChange`, not in an effect: a change in a later render is
   * read as the selection's name. Set `value` and `inputValue` in the same update: a text that
   * commits before its value (the value set in a transition, the text urgently) renames the old
   * selection.
   */
  inputValue?: string;
  /**
   * Initial input text. Single selection: pass the selected value's label when `defaultValue`
   * is set (the library never derives the text from the value). In multiple mode the text is only
   * a search and usually starts empty; the chips show the selection.
   *
   * @defaultValue `""`
   */
  defaultInputValue?: string;
  /**
   * The urgent lane, a handler and not an action: called synchronously, outside any Transition,
   * on every change of the text (typing, and the library's own writes: an accepted option's
   * label, a revert, Clear, a form reset, text typed before hydration). Not awaited; nothing is
   * pending for it. A controlled parent updates its state in the body (an urgent update, which is
   * what a controlled text input needs). It may return a promise; a rejection, like a throw,
   * goes to `reportError` (the rule of every `on*` handler). A fetch that results should render
   * belongs in a transition (`useDeferredValue` of `inputValue`).
   */
  onInputValueChange?: UrgentChangeHandler<string, ComboboxInputValueChangeDetails>;

  /**
   * Controlled open state. `undefined`: uncontrolled. A controlled Root needs one callback:
   * `openChangeAction={setOpen}` or `onOpenChange={setOpen}`, each alone, hears every change, also
   * when the browser closes the listbox without asking (development warns when both are missing).
   */
  open?: boolean;
  /**
   * Initial open state when uncontrolled. Opens after hydration.
   *
   * @defaultValue `false`
   */
  defaultOpen?: boolean;
  /**
   * Requests: awaited for opens and for the close after an accepted option (or the
   * Trigger, or Alt+ArrowUp; in multiple mode, the cancel of an open still on its way when a
   * chip takes focus). A dismissal goes to `onOpenChange`; without
   * that prop it is told here (`false`, `"dismiss"`), in its event and not awaited: the listbox is
   * closed already. On a controlled Root it stays closed until a returned promise settles, and
   * `details.reject()` shows it again.
   */
  openChangeAction?: ChangeAction<boolean, ComboboxOpenChangeDetails>;
  /**
   * Facts: the listbox was closed without the library closing it on request (Escape, focus
   * leaving the input, a click outside, Clear while open, a foreign invoker, script). Always
   * `false`, except on a controlled Root without `openChangeAction`: it is also told each open a
   * part asks for. Called synchronously in the closing `beforetoggle` (the listbox still shown),
   * outside any Transition, and not awaited: nothing is pending.
   * Controlled: set your state **directly** here (`onOpenChange={setOpen}`); a parent that keeps
   * `open={true}` gets the listbox re-opened. May return a promise; a rejection or a throw goes
   * to `reportError`.
   */
  onOpenChange?: UrgentChangeHandler<boolean, ComboboxOpenChangeDetails>;

  /**
   * Free text is a value: Enter with no active option, or focus leaving with text that is not
   * the selected option's label, dispatches the text with `details.custom: true` (empty text
   * dispatches `null`). When `false`, unmatched text reverts to the selection's label when focus
   * leaves. In multiple mode: Enter with no active option (the key prevented, listbox open or
   * closed) or focus leaving **adds** the text as a value (`added: [text]`, `custom: true`) and
   * clears it; text already selected adds nothing. When `false`, unmatched text is cleared.
   *
   * @defaultValue `false`
   */
  allowCustomValue?: boolean;
  /**
   * Make an option active by itself, so that Enter picks it (APG "automatic selection"). After an
   * edit, the first enabled option, when the results for the text are there; an Enter pressed
   * earlier waits for them. In single mode, the selected option when the listbox opens on the
   * selection's own text. Nothing while the text is blank or was put there by the app. With
   * `selectionMode="multiple"`, Enter on the option that typing made active only adds it. If the
   * List keeps older options while it loads, render a `Status` in it, or set `false`. `false`:
   * only the arrow keys and the pointer make an option active.
   *
   * Off by default for free text in single mode: Enter then keeps the typed text, as Tab and
   * leaving the field do. The default follows `allowCustomValue` when that changes.
   *
   * @defaultValue `true`; `false` in single mode with `allowCustomValue`
   */
  autoHighlight?: boolean;
  /**
   * Open the listbox on a pointer click in the input (not on focus).
   *
   * @defaultValue `false`
   */
  openOnClick?: boolean;
  /**
   * Wrap from the last option to the first and back with the arrow keys.
   *
   * @defaultValue `false`
   */
  loop?: boolean;

  /**
   * Form participation through a hidden input with this name (value `""` for `null`); in
   * multiple mode, one hidden input per value (nothing posted for an empty selection).
   */
  name?: string;
  /** The `form` attribute of the hidden input(s). */
  form?: string;
  /**
   * Disables the Input, Trigger and Clear (and, in multiple mode, every `ChipRemove`); nothing
   * dispatches for user interaction.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * The selection is shown, focusable and submitted, and cannot be changed: the Input renders
   * native `readonly` (its text stays selectable), the popup never opens, the Trigger, Clear and
   * every `ChipRemove` are disabled, and nothing dispatches (`allowCustomValue` commits nothing).
   * The hidden inputs are not disabled. Inside a `Field.Root`, the Field's `readOnly` also
   * applies.
   *
   * @defaultValue `false`
   */
  readOnly?: boolean;
}

/**
 * Props of `Combobox.Root` with a single selection (the default): `value` is `string | null`.
 *
 * @see https://ui.funstack.work/components/combobox
 */
export interface ComboboxRootSingleProps<V extends string = string> extends ComboboxRootBaseProps {
  /**
   * One value (the default). `"multiple"` switches to a list of values (see
   * `ComboboxRootMultipleProps`). Fixed at mount.
   *
   * @defaultValue `"single"`
   */
  selectionMode?: "single";
  /** @deprecated Use `selectionMode`. Removed before 1.0. */
  multiple?: false;
  /** Controlled selection. `null`: nothing selected. `undefined`: uncontrolled. */
  value?: V | null;
  /**
   * Initial selection in uncontrolled mode.
   *
   * @defaultValue `null`
   */
  defaultValue?: V | null;
  /**
   * Runs inside the Root's transition when the user accepts an option, commits free text
   * (`allowCustomValue`), presses Clear, or the form resets. Awaited; the listbox closes in the
   * commit that ends it; a rejection rolls the input text and `data-selected` back and leaves
   * the listbox open. May be a Server Function. A `setState` after your own `await` needs
   * `startTransition`.
   */
  valueChangeAction?: ChangeAction<V | null, ComboboxValueChangeDetails>;
  /**
   * The message `ariaNotify()` announces on the List when the results settle, from the number
   * of mounted options. Override for localisation or a richer message; return `null` to announce
   * nothing. Ignored where `ariaNotify` is missing.
   *
   * @defaultValue English: `"No results"`, `"1 result"`, `"N results"`
   */
  announce?: (count: number, state: ComboboxRootState<InferredValue<V>>) => string | null;
  /** Multiple mode only: a type error here (the union's excess-property check would let it through). */
  announceRemoved?: never;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, ComboboxRootState<InferredValue<V>>>;
}

/**
 * Props of `Combobox.Root selectionMode="multiple"`: the selection is a list of values shown as chips
 * (`Combobox.Chips`). A pick toggles the option, clears the text and leaves the listbox open.
 *
 * @see https://ui.funstack.work/components/combobox
 */
export interface ComboboxRootMultipleProps<
  V extends string = string,
> extends ComboboxRootBaseProps {
  /** The selection is a list of values, shown as chips. Fixed at mount. */
  selectionMode: "multiple";
  /** @deprecated Use `selectionMode="multiple"`. Removed before 1.0. */
  multiple?: true;
  /**
   * Controlled selection. `[]`: nothing selected. `undefined`: uncontrolled. The order is the
   * chip order; duplicates are ignored.
   */
  value?: readonly V[];
  /**
   * Initial selection in uncontrolled mode; also the form-reset target (the latest value).
   *
   * @defaultValue `[]`
   */
  defaultValue?: readonly V[];
  /**
   * Runs inside the Root's transition for every change of the selection. `next` is the whole
   * intended selection as a fresh array; `details.added` / `details.removed` say what this
   * dispatch changed. Awaited; a rejection rolls this change back (the chip, `data-selected`)
   * and nothing else. May be a Server Function. Persist the diff, not `next`: `next` can contain
   * an earlier change that fails later.
   */
  valueChangeAction?: ChangeAction<
    InferredValue<V>[],
    ComboboxMultipleValueChangeDetails<InferredValue<V>>
  >;
  /**
   * The message `ariaNotify()` announces on the Input when chips are removed outside the
   * listbox (Backspace, Delete, `ChipRemove`, Clear), from the removed chips' labels. Return
   * `null` to announce nothing. Ignored where `ariaNotify` is missing.
   *
   * @defaultValue English: the labels joined with `", "`, then `" removed"`
   */
  announceRemoved?: (
    labels: readonly string[],
    state: ComboboxMultipleRootState<InferredValue<V>>,
  ) => string | null;
  /** See {@link ComboboxRootSingleProps.announce}. */
  announce?: (count: number, state: ComboboxMultipleRootState<InferredValue<V>>) => string | null;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, ComboboxMultipleRootState<InferredValue<V>>>;
}

/**
 * The deprecated spelling of the multiple variant, `<Combobox.Root multiple>` (design 15.2):
 * `multiple: true` required, `selectionMode` optional. Kept through the beta so existing code
 * compiles (editors strike `multiple` through); not exported under a name of its own.
 */
export type ComboboxRootDeprecatedMultipleProps<V extends string = string> = Omit<
  ComboboxRootMultipleProps<V>,
  "selectionMode" | "multiple"
> & {
  selectionMode?: "multiple";
  /** @deprecated Use `selectionMode="multiple"`. Removed before 1.0. */
  multiple: true;
};

/**
 * Props of `Combobox.Root`, discriminated on `selectionMode`.
 *
 * @see https://ui.funstack.work/components/combobox
 */
export type ComboboxRootProps<V extends string = string> =
  | ComboboxRootSingleProps<V>
  | ComboboxRootMultipleProps<V>
  | ComboboxRootDeprecatedMultipleProps<V>;
