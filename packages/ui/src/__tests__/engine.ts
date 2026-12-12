// Engine facts for `*.browser.test.tsx` files, which run on Chromium, Firefox and WebKit (see
// memo/developer/cross-engine.md). Prefer the feature checks: Playwright's WebKit build tracks
// WebKit trunk and can be ahead of the shipping Safari, so "webkit" does not mean "Safari 27.0".
import { server, userEvent } from "vitest/browser";
import { mouse } from "./browser-commands.js";

/** The Playwright engine running this file: "chromium", "firefox" or "webkit". */
export const browserName = server.browser;

/**
 * `popover="hint"` is recognised. Where it is not (Safari 27.0), the attribute value is an
 * invalid value and the element behaves, and reflects, as `popover="manual"`.
 */
export const supportsPopoverHint = (() => {
  const el = document.createElement("div");
  el.setAttribute("popover", "hint");
  return el.popover === "hint";
})();

/** Interest Invokers (`interestfor`); Chromium only as of 2026-10. */
export const supportsInterestFor =
  typeof HTMLButtonElement !== "undefined" && "interestForElement" in HTMLButtonElement.prototype;

/**
 * `:checked` matches a checked checkbox whose `indeterminate` flag is also set. False in Chromium
 * 156 (the mixed state hides `:checked`), true in Firefox 157 (memo/developer/switch-checkbox.md).
 */
export const checkedMatchesWhileIndeterminate = (() => {
  const el = document.createElement("input");
  el.type = "checkbox";
  el.checked = true;
  el.indeterminate = true;
  return el.matches(":checked");
})();

/**
 * `<dialog closedby>` (light dismiss and close-request control). Chromium 134+ and Firefox 141+;
 * Safari 27.0 lacks it (Technology Preview only), so the Dialog's JS baseline runs there.
 */
export const supportsDialogClosedBy =
  typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype;

/**
 * Native roving focus (`focusgroup`); Chromium 150+ only as of 2026-10. The IDL attribute is
 * camel-cased `focusGroup`: `"focusgroup" in HTMLElement.prototype` is always false (issue #43).
 */
export const supportsFocusgroup =
  typeof HTMLElement !== "undefined" && "focusGroup" in HTMLElement.prototype;

/**
 * Customizable select (`appearance: base-select`): Chromium 135+ and Safari 27. Firefox (default
 * prefs) renders the native select from the same markup (design/components/select.md 11).
 */
export const supportsBaseSelect =
  typeof CSS !== "undefined" && CSS.supports("appearance", "base-select");

/**
 * `<selectedcontent>` is a known element whose content the browser clones from the selected
 * option (Chromium 135+, Safari 27). Elsewhere it is a plain `HTMLElement` and stays empty.
 */
export const supportsSelectedContent = "HTMLSelectedContentElement" in globalThis;

/**
 * `Element.prototype.ariaNotify()` (Chromium 141, Firefox 150, Safari 27): Combobox announces
 * the result count with it (design/components/combobox.md 6.4). All three stable engines have it;
 * the check stays for Playwright builds that may lag.
 */
export const supportsAriaNotify =
  typeof Element !== "undefined" && "ariaNotify" in Element.prototype;

/**
 * Whether an anchored `position-area` popover lands where its keywords say when its parent box
 * has a direction different from the root's. False in Firefox (Mozilla bug 2019601, #89): the
 * inline-axis alignment inside the cell is applied mirrored, physical keywords included
 * (`bottom span-right` under a 300..500 px anchor lands at -80 instead of 300). True in Chromium
 * and WebKit. A runtime probe rather than `browserName === "firefox"` (conventions 13.3), so the
 * container-RTL rows fail, and their degraded branch can be deleted, the day the bug is fixed.
 * Evaluated at import, in the LTR test document.
 */
export const anchorPositionHonoursParentDirection = (() => {
  const island = document.createElement("div");
  island.dir = "rtl";
  const anchor = document.createElement("button");
  anchor.style.cssText =
    "position: fixed; left: 300px; top: 100px; width: 200px; height: 20px; margin: 0; padding: 0; border: 0";
  const popover = document.createElement("div");
  popover.popover = "manual";
  popover.style.cssText =
    "margin: 0; padding: 0; border: 0; width: 120px; height: 20px; position-area: bottom span-right; position-try-fallbacks: none";
  island.append(anchor, popover);
  document.body.append(island);
  try {
    popover.showPopover({ source: anchor });
    return Math.abs(popover.getBoundingClientRect().left - 300) < 1;
  } finally {
    if (popover.matches(":popover-open")) popover.hidePopover();
    island.remove();
  }
})();

/**
 * Whether a dialog's `show()` fires `beforetoggle` on the open popovers it hides (HTML: "hide
 * popovers until" with fireEvents true). True in Chromium and Firefox; false in WebKit (measured
 * 2026-12-10 on branch CI, #308): `show()` and `showModal()` pass `FireEvents::No`, so an open
 * popover is hidden with neither `beforetoggle` nor `toggle` and the library never learns of it
 * (conventions 3.9.2.1). A runtime probe, evaluated at import, so the degraded branch goes the
 * day WebKit fires them.
 */
export const dialogShowFiresPopoverEvents = (() => {
  const popover = document.createElement("div");
  popover.popover = "auto";
  const dialog = document.createElement("dialog");
  document.body.append(popover, dialog);
  let fired = false;
  popover.addEventListener("beforetoggle", (event) => {
    if ((event as ToggleEvent).newState === "closed") fired = true;
  });
  try {
    popover.showPopover();
    dialog.show();
    return fired;
  } finally {
    if (dialog.open) dialog.close();
    if (popover.matches(":popover-open")) popover.hidePopover();
    popover.remove();
    dialog.remove();
  }
})();

/**
 * `focus({ focusVisible })` is read (Chromium 145+, Firefox 104+, Safari 18.4+): the bindings
 * read the dictionary member before the method runs, so a detached element is enough.
 */
export const supportsFocusVisibleOption = (() => {
  let read = false;
  document.createElement("div").focus({
    get focusVisible() {
      read = true;
      return false;
    },
  } as FocusOptions);
  return read;
})();

let buttonFocusOnPress: Promise<boolean> | undefined;

/**
 * Whether a real mouse press focuses a `<button>`. Chromium, Firefox and Playwright's Linux
 * WebKit do; Safari on macOS does not (no CI engine runs that branch, so rows' `false` branches
 * are unverified). A row that asserts where a press leaves focus branches on this rather than on
 * the engine name (#117). Measured once, on first use, with a real press on a temporary button at
 * the viewport's top-left, and shared by the file; call it before rendering. Residue: the press
 * leaves the pointer at (20, 10) and grants transient user activation (which, for instance,
 * Dialog's `cancel` anti-abuse rule reads). Throws if something else is under that point, rather
 * than caching a wrong `false`.
 */
export function pressFocusesButtons(): Promise<boolean> {
  buttonFocusOnPress ??= (async () => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "probe";
    button.style.cssText =
      "position: fixed; top: 0; left: 0; width: 40px; height: 20px; z-index: 2147483647";
    document.body.append(button);
    try {
      const hit = document.elementFromPoint(20, 10);
      if (hit !== button) {
        throw new Error(
          `pressFocusesButtons: (20, 10) hits ${hit?.tagName ?? "nothing"}, not the probe button`,
        );
      }
      await mouse.down(20, 10);
      await mouse.up(20, 10);
      return document.activeElement === button;
    } finally {
      button.remove();
    }
  })();
  return buttonFocusOnPress;
}

let backwardTabStuck: Promise<boolean> | undefined;

/**
 * WebKit (#302, `memo/developer/issue-302-repro.html`): a press on text that is the last content
 * of a button, where the press focuses the button, makes the next Shift+Tab move nothing when any
 * element follows the button. The press sets the sequential focus navigation starting point to
 * the text node; for a backward move `Document::focusNavigationStartingNode` turns a text node
 * into the next element in tree order, which is then outside the button, and the search back
 * from it finds the focused button itself (taken for a wrap-around). Trunk's fix for a starting
 * point inside the focused element (bug 316027, 327454@main) does not reach this case. A press on
 * the padding, an element after the text inside the button, and focus by keyboard or script are
 * not affected. `true` where the bug is present; `false` where it is fixed, and where a press
 * focuses no button (Safari on macOS). Measured once, on first use, with a real click on a
 * temporary button's text and a real Shift+Tab; call it before rendering. Residue: the pointer is
 * left where the click was, with transient user activation.
 */
export function backwardTabStuckAfterContentPress(): Promise<boolean> {
  backwardTabStuck ??= (async () => {
    const host = document.createElement("div");
    host.innerHTML =
      '<button type="button">before</button><button type="button" style="padding: 12px"><span>probe</span></button><button type="button">after</button>';
    document.body.append(host);
    const [before, button] = host.querySelectorAll("button");
    const until = async (done: () => boolean, ms: number) => {
      for (const end = performance.now() + ms; !done() && performance.now() < end;) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    };
    try {
      // A Playwright click on the span's centre: the press hits the text inside the button. The
      // engine may handle the input after the command returns: wait for the focus, and give a
      // Shift+Tab time to move it.
      await userEvent.click(host.querySelector("span")!);
      await until(() => document.activeElement === button, 1000);
      const focused = document.activeElement === button;
      let after = "-";
      if (focused) {
        await userEvent.tab({ shift: true });
        await until(() => document.activeElement !== button, 200);
        after =
          document.activeElement === before
            ? "before"
            : document.activeElement === button
              ? "button"
              : String(document.activeElement?.tagName);
      }
      if (!focused) return false;
      if (after !== "button" && after !== "before") {
        throw new Error("backwardTabStuckAfterContentPress: Shift+Tab went somewhere unexpected");
      }
      return after === "button";
    } finally {
      host.remove();
    }
  })();
  return backwardTabStuck;
}
