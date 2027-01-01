// No directive: DOM helpers with no React (conventions 7.1). What the user gets when a hidden control needs
// them and its Tabs refuses to show it (design/components/tabs.md 5.5 point 5).
import { announce } from "../announce.js";
import { adviseOnce } from "../dev-warn.js";
import { isRendered } from "../is-rendered.js";
import { labelTextOf } from "./field-label.js";
import type { ValidatableElement } from "./validity.js";

/** Where the focus is or belongs; `lost`: it is to be moved to `element`. */
interface Place {
  readonly element: HTMLElement;
  readonly lost: boolean;
  /** The selected tab, for the advice. */
  readonly tab: HTMLElement | null;
}

/**
 * `focused` had the focus at the request. `null`: the user has moved on meanwhile, as the answer can take
 * as long as the action. A focus that the request itself took away (an outer tab has changed, and the
 * button that was pressed is hidden) belongs to `tab`, the selected tab of the Root that refused.
 */
export function placeAfterRefusal(
  { body, activeElement: active }: Document,
  focused: Element | null,
  tab: HTMLElement | null,
): Place | null {
  const atStart = active === focused;
  if (focused !== null && !isRendered(focused) && (atStart || active === null || active === body)) {
    return { element: tab ?? body, lost: tab !== null, tab };
  }
  return atStart ? { element: (focused as HTMLElement | null) ?? body, lost: false, tab } : null;
}

/** Nothing on screen can take the focus for `control`: says its name and `message`, once. */
export function announceHidden(
  control: Element,
  message: string,
  { element, lost, tab }: Place,
  before = "",
): void {
  if (lost) element.focus();
  const name = labelTextOf(control as ValidatableElement);
  const named = name === "" ? message : `${name}: ${message}`;
  announce(element, before === "" ? named : `${before} ${named}`);
  adviseOnce(
    `tabs-refused:${tab?.id}`,
    "Tabs.Root: a submission was refused because of a field in a hidden Panel, and the change to " +
      'its tab (`reason: "platform"`) was refused too. The user sees nothing of this. Let that ' +
      "change through, or show a message that says why the tab cannot open.",
  );
}
