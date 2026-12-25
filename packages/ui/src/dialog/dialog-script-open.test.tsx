// What only the dialog family has of #325 (conventions 3.9.18), for Dialog, AlertDialog and Drawer
// (jsdom): the Root's `modal` decides how a script's open is shown, and the `open` attribute, for
// which no event fires, is undone by the library with a development error. The rows every overlay
// shares are in src/__tests__/overlay-foreign-open-suite.tsx; the real `<dialog>` is covered by
// src/internal/overlay/foreign-open.browser.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { Activity, StrictMode } from "react";
import type { ComponentType } from "react";
import { describe, expect, it, vi } from "vitest";
import { AlertHarness } from "../__tests__/alert-dialog-harness.js";
import { Harness as DialogHarness } from "../__tests__/dialog-harness.js";
import { DrawerHarness } from "../__tests__/drawer-harness.js";
import { flushTasks, hydrateFromServer, setupUser, silenceErrors } from "../__tests__/helpers.js";
import type {
  OpenChangeFn,
  OverlayDetailsLike,
  OverlaySuiteHarnessProps,
} from "../__tests__/overlay-open-state-suite.js";
import type { EventLogEntry } from "../event-log/index.js";

const trigger = () => screen.getByTestId("trigger");
const popup = () => screen.getByTestId<HTMLDialogElement>("popup");
const content = () => screen.queryByTestId("content");
const isModal = () => popup().matches(":modal");
type Fn = OpenChangeFn<OverlayDetailsLike>;

const WRITTEN = "was opened by writing its `open` attribute";
const REMOVED = "`open` attribute was removed";
/** The `open` attribute errors among the logged ones. */
const attributeErrors = (error: { mock: { calls: unknown[][] } }) =>
  error.mock.calls.map(([m]) => String(m)).filter((m) => m.includes("`open` attribute"));

type OwnerHarness = ComponentType<
  OverlaySuiteHarnessProps<OverlayDetailsLike> & { modal?: boolean }
>;
const owners: readonly { name: string; Harness: OwnerHarness; canBeNonModal: boolean }[] = [
  { name: "Dialog", Harness: DialogHarness as unknown as OwnerHarness, canBeNonModal: true },
  { name: "AlertDialog", Harness: AlertHarness as unknown as OwnerHarness, canBeNonModal: false },
  { name: "Drawer", Harness: DrawerHarness as unknown as OwnerHarness, canBeNonModal: true },
];

for (const { name, Harness, canBeNonModal } of owners)
  describe(`${name}: a script opens it (#325)`, () => {
    describe("the Root's modal decides how it opens", () => {
      it("show() opens a modal one with showModal(), focus inside", async () => {
        const fact = vi.fn<Fn>();
        render(<Harness mode="uncontrolled" fact={fact} />);
        await act(async () => popup().show());
        await flushTasks(2);
        expect(popup().open).toBe(true);
        expect(isModal()).toBe(true);
        expect(popup()).toContainElement(document.activeElement as HTMLElement);
        await act(async () => popup().requestClose());
        await flushTasks(2);
        expect(popup().open).toBe(false);
        expect(fact).toHaveBeenCalledTimes(1);
        expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
      });

      if (canBeNonModal)
        it("showModal() opens a modal={false} one with show()", async () => {
          render(<Harness mode="uncontrolled" modal={false} />);
          await act(async () => popup().showModal());
          await flushTasks(2);
          expect(popup().open).toBe(true);
          expect(isModal()).toBe(false);
          expect(content()).not.toBeNull();
        });
    });

    it("a focus handler inside the library's show closes and shows it: the close keeps its value", async () => {
      const user = setupUser();
      const fact = vi.fn<Fn>();
      let once = true;
      const onFocus = () => {
        if (!once) return;
        once = false;
        popup().close("v");
        popup().showModal();
      };
      render(<Harness mode="uncontrolled" fact={fact} popup={{ onFocus } as object} />);
      await user.click(trigger());
      await flushTasks(4);
      expect(once).toBe(false);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![0]).toBe(false);
      expect(fact.mock.calls[0]![1]).toMatchObject({ returnValue: "v" });
    });

    describe("the open attribute", () => {
      it("written: closed at the Popup's next commit, one error, told to nobody", async () => {
        const error = silenceErrors();
        const action = vi.fn<Fn>();
        const fact = vi.fn<Fn>();
        const log = vi.fn<(entry: EventLogEntry) => void>();
        const props = { mode: "uncontrolled", action, fact, log } as const;
        const { rerender } = render(<Harness {...props} />);
        for (const className of ["a", "b"]) {
          popup().setAttribute("open", "");
          // Nothing hears it: the DOM is what the script made it until the Popup commits.
          await flushTasks(1);
          expect(popup().open).toBe(true);
          rerender(<Harness {...props} popup={{ className }} />);
          expect(popup().open).toBe(false);
          await flushTasks(2);
          expect(popup().open).toBe(false);
        }
        expect(attributeErrors(error)).toEqual([expect.stringContaining(`${name}.Popup: the`)]);
        expect(attributeErrors(error)[0]).toContain(WRITTEN);
        expect(action).not.toHaveBeenCalled();
        expect(fact).not.toHaveBeenCalled();
        expect(log).not.toHaveBeenCalled();
      });

      it("written, then a Trigger click: shown properly, modal, focus inside, dismissable", async () => {
        const user = setupUser();
        const error = silenceErrors();
        const fact = vi.fn<Fn>();
        render(<Harness mode="uncontrolled" fact={fact} />);
        popup().setAttribute("open", "");
        await user.click(trigger());
        await flushTasks(3);
        expect(popup().open).toBe(true);
        expect(isModal()).toBe(true);
        expect(content()).not.toBeNull();
        expect(popup()).toContainElement(document.activeElement as HTMLElement);
        expect(attributeErrors(error)).toHaveLength(1);
        expect(fact).not.toHaveBeenCalled();
        await act(async () => popup().requestClose());
        await flushTasks(2);
        expect(popup().open).toBe(false);
        expect(fact).toHaveBeenCalledTimes(1);
      });

      it("written in the same task as a close: the close's fact is told, then it is undone", async () => {
        const user = setupUser();
        const error = silenceErrors();
        const fact = vi.fn<Fn>();
        const { rerender } = render(<Harness mode="uncontrolled" fact={fact} />);
        await user.click(trigger());
        await flushTasks(2);
        popup().close();
        popup().setAttribute("open", "");
        // A commit before the `close` event: `open` says nothing while the close is under way.
        rerender(<Harness mode="uncontrolled" fact={fact} popup={{ className: "a" }} />);
        expect(popup().open).toBe(true);
        await flushTasks(3);
        expect(fact).toHaveBeenCalledTimes(1);
        expect(fact.mock.calls[0]![0]).toBe(false);
        expect(popup().open).toBe(false);
        expect(attributeErrors(error)).toHaveLength(1);
        await user.click(trigger());
        await flushTasks(2);
        expect(isModal()).toBe(true);
      });

      it("written, then a script's showModal(): refused by the platform, the Trigger still works", async () => {
        const user = setupUser();
        silenceErrors();
        render(<Harness mode="uncontrolled" />);
        popup().setAttribute("open", "");
        expect(() => popup().showModal()).toThrow(
          expect.objectContaining({ name: "InvalidStateError" }),
        );
        await user.click(trigger());
        await flushTasks(3);
        expect(isModal()).toBe(true);
      });

      it("removed: shown again at the Popup's next commit, one error, told to nobody", async () => {
        const user = setupUser();
        const error = silenceErrors();
        const fact = vi.fn<Fn>();
        const { rerender } = render(<Harness mode="uncontrolled" fact={fact} />);
        await user.click(trigger());
        await flushTasks(2);
        popup().removeAttribute("open");
        rerender(<Harness mode="uncontrolled" fact={fact} popup={{ className: "a" }} />);
        await flushTasks(2);
        expect(popup().open).toBe(true);
        expect(isModal()).toBe(true);
        expect(attributeErrors(error)).toEqual([expect.stringContaining(REMOVED)]);
        expect(fact).not.toHaveBeenCalled();
      });

      // That the page is no longer inert: foreign-open.browser.test.tsx.
      it("removed, then closed through state: really closed, no second report", async () => {
        const error = silenceErrors();
        const action = vi.fn<Fn>();
        const fact = vi.fn<Fn>();
        const props = { mode: "controlled", action, fact } as const;
        const { rerender } = render(<Harness key="a" {...props} initialOpen />);
        await flushTasks(2);
        const closeEvent = vi.fn();
        popup().addEventListener("close", closeEvent);
        popup().removeAttribute("open");
        await act(async () => screen.getByTestId("close").click());
        await flushTasks(3);
        expect(popup().open).toBe(false);
        expect(closeEvent).toHaveBeenCalledTimes(1);
        expect(attributeErrors(error)).toEqual([expect.stringContaining(REMOVED)]);
        expect(action).toHaveBeenCalledTimes(1);
        expect(fact).not.toHaveBeenCalled();
        rerender(<Harness key="a" {...props} initialOpen popup={{ className: "a" }} />);
        expect(popup().open).toBe(false);
      });
    });

    // The library's own shows and hides are never mistaken for a script's.
    describe("no error and no routed open for the library's own", () => {
      it("defaultOpen and a remount (transition set later), under StrictMode", async () => {
        const error = silenceErrors();
        const action = vi.fn<Fn>();
        const ui = (transition?: "none") => (
          <StrictMode>
            <Harness mode="uncontrolled" initialOpen action={action} popup={{ transition }} />
          </StrictMode>
        );
        const { rerender } = render(ui());
        await flushTasks(2);
        expect(popup().open).toBe(true);
        rerender(ui("none"));
        await flushTasks(2);
        expect(popup().open).toBe(true);
        expect(content()).not.toBeNull();
        expect(attributeErrors(error)).toEqual([]);
        // The remounted element is new; StrictMode's re-run of the reconciliation is a no-op.
        expect(action).not.toHaveBeenCalled();
      });

      it("open before hydration: adopted as found, one 'platform' request without an event", async () => {
        const error = silenceErrors();
        const action = vi.fn<Fn>();
        await hydrateFromServer(<Harness mode="uncontrolled" action={action} />, {
          mutate: (container) => {
            container.querySelector<HTMLDialogElement>("[data-testid=popup]")!.showModal();
          },
          inAct: true,
          flush: null,
        });
        await flushTasks(2);
        expect(popup().open).toBe(true);
        expect(isModal()).toBe(true);
        expect(content()).not.toBeNull();
        expect(action.mock.calls.map(([next, d]) => [next, d.reason, d.event])).toEqual([
          [true, "platform", undefined],
        ]);
        expect(attributeErrors(error)).toEqual([]);
      });

      it("a boundary that hides and reveals it: stepped out, shown again", async () => {
        const error = silenceErrors();
        const action = vi.fn<Fn>();
        const fact = vi.fn<Fn>();
        const ui = (mode: "visible" | "hidden") => (
          <Activity mode={mode}>
            <Harness mode="uncontrolled" initialOpen action={action} fact={fact} />
          </Activity>
        );
        const { rerender } = render(ui("visible"));
        await flushTasks(2);
        rerender(ui("hidden"));
        await flushTasks(2);
        expect(popup().open).toBe(false);
        rerender(ui("visible"));
        await flushTasks(2);
        expect(popup().open).toBe(true);
        expect(action).not.toHaveBeenCalled();
        expect(fact).not.toHaveBeenCalled();
        expect(attributeErrors(error)).toEqual([]);
      });

      it("a refused dismissal, and an inline ref re-attached at every commit", async () => {
        const error = silenceErrors();
        const action = vi.fn<Fn>();
        const ui = () => (
          <Harness
            mode="controlled"
            initialOpen
            refuseClose
            action={action}
            popup={{ ref() {} } as object}
          />
        );
        const { rerender } = render(ui());
        await flushTasks(2);
        rerender(ui());
        expect(popup().open).toBe(true);
        await act(async () => popup().requestClose());
        await flushTasks(2);
        expect(popup().open).toBe(true);
        rerender(ui());
        await flushTasks(2);
        expect(popup().open).toBe(true);
        expect(action).not.toHaveBeenCalled();
        expect(attributeErrors(error)).toEqual([]);
      });
    });
  });
