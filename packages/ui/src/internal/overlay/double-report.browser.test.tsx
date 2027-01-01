// B2 of the #270 audit (memo/architect/refactor-audit-2.md): the "open still pending" close of
// NavigationMenu's focus-leave rule (navigation-menu-item.tsx) and of the lost-interest rule
// (use-interest-dismiss.ts) runs when it finds the popup hidden while it is still intended open.
// Menubar and HoverCard also skip it when the browser has hidden the popup and its `toggle` has
// not arrived (`hiddenBeforeToggle()`), and since #276 so does NavigationMenu. Without it the
// close would be sent as `openChangeAction(false)` in that window, and the `toggle` then reports
// the same close as a fact: one dismissal told twice. These rows drive the window and count the
// reports.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { addStyle, flushFor, settle } from "../../__tests__/browser-helpers.js";
import { supportsInterestFor } from "../../__tests__/engine.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";
import { byKind } from "../../__tests__/by-kind.js";

type OpenChange = (open: boolean, details: { reason: string; event?: Event }) => void;

const byId = (id: string) => screen.getByTestId(id);
const shown = (id: string) => byId(id).matches(":popover-open");

/** The `false` calls of one close, by kind. */
function closeReports(action: ReturnType<typeof vi.fn>, onFact: ReturnType<typeof vi.fn>) {
  return [
    ...action.mock.calls.filter(([open]) => open === false).map(() => "openChangeAction"),
    ...onFact.mock.calls.filter(([open]) => open === false).map(() => "fact"),
  ];
}

describe("one dismissal is reported once (#270 B2)", () => {
  afterEach(async () => {
    await userEvent.unhover(document.body);
  });

  // #276: before the fix the focus-leave rule found the panel hidden and still intended open and
  // asked `openChangeAction(false)`; the `toggle` then told the same Escape as a
  // fact. The rule now skips a popup the browser has hidden whose `toggle` has
  // not arrived (`hiddenBeforeToggle()`, as Menubar's).
  it("NavigationMenu: Escape with focus in a panel opened while focus was outside the item: focus goes back outside before the toggle", async () => {
    // The panel opens (by the parent) while a button outside the nav has focus, so that button
    // is the popover's previously focused element. Focus moves into the panel; Escape (the
    // panel's close watcher) hides it and the platform moves focus back to that button at once,
    // a `focusout` leaving the item before the hide's `toggle` task.
    addStyle(".b2-panel { inset: auto; margin: 0; padding: 8px; border: 1px solid; }");
    const action = vi.fn<OpenChange>();
    const onFact = vi.fn<OpenChange>();
    const control = { setOpen: (_: boolean) => {} };
    function Harness() {
      const [open, setOpen] = useState(false);
      control.setOpen = setOpen;
      return (
        <>
          <button type="button" data-testid="elsewhere">
            Elsewhere
          </button>
          <NavigationMenu.Root aria-label="Main">
            <NavigationMenu.List>
              <NavigationMenu.Item
                open={open}
                openChangeAction={byKind(
                  (next, details) => {
                    action(next, details);
                    setOpen(next);
                  },
                  (next, details) => {
                    onFact(next, details);
                    setOpen(next);
                  },
                )}
              >
                <NavigationMenu.Trigger data-testid="trigger">Products</NavigationMenu.Trigger>
                <NavigationMenu.Popup data-testid="panel" className="b2-panel">
                  <NavigationMenu.Link href="#analytics" data-testid="link">
                    Analytics
                  </NavigationMenu.Link>
                </NavigationMenu.Popup>
              </NavigationMenu.Item>
            </NavigationMenu.List>
          </NavigationMenu.Root>
        </>
      );
    }
    render(<Harness />);
    byId("elsewhere").focus();
    await act(async () => control.setOpen(true));
    await settle(() => expect(shown("panel")).toBe(true));
    await act(async () => byId("link").focus());
    expect(byId("link")).toHaveFocus();
    // Anchor: the focus move left the Item while the panel was already hidden.
    let leftWhileHidden = false;
    byId("link").addEventListener("focusout", (event) => {
      leftWhileHidden = event.relatedTarget === byId("elsewhere") && !shown("panel");
    });
    await userEvent.keyboard("{Escape}");
    await settle(() => expect(shown("panel")).toBe(false));
    await flushFor(100);
    expect(leftWhileHidden).toBe(true);
    expect(closeReports(action, onFact)).toEqual(["fact"]);
  });

  // The same window for the lost-interest rule (use-interest-dismiss.ts) was not reached: Chromium
  // fires `loseinterest` from inside the hide, while the popup still reads as shown, so the rule
  // takes its first branch. This row stays as the guard of that order.
  it.runIf(supportsInterestFor)(
    "Popover opened by interest, light-dismissed by a press outside while interest is lost: one report",
    async () => {
      const action = vi.fn<OpenChange>();
      const onFact = vi.fn<OpenChange>();
      function Harness() {
        const [open, setOpen] = useState(false);
        return (
          <div style={{ padding: 40 }}>
            <button type="button" data-testid="interest" style={{ display: "block" }}>
              Preview
            </button>
            <div data-testid="outside" style={{ marginTop: 200, height: 40 }}>
              Outside
            </div>
            <Popover.Root
              open={open}
              openChangeAction={byKind(
                (next, details) => {
                  action(next, details);
                  setOpen(next);
                },
                (next, details) => {
                  onFact(next, details);
                  setOpen(next);
                },
              )}
            >
              <Popover.Trigger data-testid="trigger">Dates</Popover.Trigger>
              <Popover.Popup data-testid="popup">
                <Popover.Title>Dates</Popover.Title>
              </Popover.Popup>
            </Popover.Root>
          </div>
        );
      }
      render(<Harness />);
      const button = byId("interest");
      button.setAttribute("interestfor", byId("popup").id);
      // Interest is lost a long time after the pointer leaves: the press outside hides first.
      button.style.setProperty("interest-delay", "0s 400ms");
      const heard: string[] = [];
      for (const type of ["interest", "loseinterest"]) {
        byId("popup").addEventListener(type, () => heard.push(type));
      }
      await userEvent.hover(button);
      await settle(() => expect(shown("popup")).toBe(true));
      // Anchors: the open was the button's interest open, and its interest was then lost.
      expect(heard).toContain("interest");
      expect(action.mock.calls[0]?.[0]).toBe(true);
      await userEvent.click(byId("outside"));
      await settle(() => expect(shown("popup")).toBe(false));
      await settle(() => expect(heard).toContain("loseinterest"), 2000);
      await flushFor(100);
      expect(closeReports(action, onFact)).toEqual(["fact"]);
    },
  );
});
