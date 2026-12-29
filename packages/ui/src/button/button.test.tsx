// Button tests (jsdom), mapped to design/components/button.md section 13 (rows 1-19; row 20 is in
// src/__tests__/directives.test.ts, rows 21-26 in button.browser.test.tsx).
//
// Button: no controlled state, so the controlled-parity, optimistic, platform-path, urgent-action,
// continuous-control and inside-a-Field rows are N/A. The overlap and superseded-rejection rows
// are required in `whilePending="run"` mode (row 5c) and N/A under the default
// `whilePending="ignore"`, where a Button never has two of its own runs in flight (rows 5 and 6;
// design/components/button.md 18.5, conventions 2.5.1).
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef, startTransition, Suspense, useState, useTransition } from "react";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  createSuspender,
  deferred,
  sequencedDeferreds,
  expectNotPending,
  expectPending,
  flushMicrotasks,
  hydrateFromServer,
  setupUser,
  silenceErrors,
  PlainButton,
  recordClicks,
  errorProbe,
  ErrorWatch,
  expectReported,
} from "../__tests__/helpers.js";
import { Dialog } from "../dialog/index.js";
import { Form } from "../form/index.js";
import * as root from "../index.js";
import { Toggle } from "../toggle/index.js";
import { Toolbar } from "../toolbar/index.js";
import { Button } from "./index.js";
import type { ButtonActionDetails, ButtonProps, ButtonState } from "./index.js";

const button = (name: string) => screen.getByRole("button", { name });

/** Dispatches a cancelable click on `el` inside `act` and returns it. */
function click(el: Element): MouseEvent {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true });
  act(() => {
    el.dispatchEvent(event);
  });
  return event;
}

describe("Button", () => {
  describe("roles and ARIA (row 1)", () => {
    it('renders <button type="button"> with no role and no state attributes', () => {
      render(<Button>Save</Button>);
      const el = button("Save");
      expect(el.tagName).toBe("BUTTON");
      expect(el).toHaveAttribute("type", "button");
      expect(el).not.toHaveAttribute("role");
      expect(el).not.toHaveAttribute("aria-disabled");
      expect(el).not.toHaveAttribute("data-pending");
      expect(el).not.toHaveAttribute("data-disabled");
      expect(el).not.toBeDisabled();
    });

    it('type is "submit" with a function formAction; a consumer type wins', () => {
      render(
        <form>
          <Button formAction={() => {}}>A</Button>
          <Button formAction="/go">B</Button>
          <Button type="submit">C</Button>
          <Button type="reset">D</Button>
          <Button formAction={() => {}} type="submit">
            E
          </Button>
        </form>,
      );
      expect(button("A")).toHaveAttribute("type", "submit");
      expect(button("B")).toHaveAttribute("type", "submit");
      expect(button("C")).toHaveAttribute("type", "submit");
      expect(button("D")).toHaveAttribute("type", "reset");
      expect(button("E")).toHaveAttribute("type", "submit");
    });

    // review item 2
    it("a component render element gets type=button and does not submit a form", async () => {
      function MyButton(props: ComponentPropsWithRef<"button">) {
        return <button {...props} className="my" />;
      }
      const action = vi.fn();
      const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
      render(
        <form
          ref={(form) => {
            form?.addEventListener("submit", onSubmit);
          }}
        >
          <Button action={action} render={<MyButton />}>
            Mine
          </Button>
        </form>,
      );
      expect(button("Mine")).toHaveAttribute("type", "button");
      await setupUser().click(button("Mine"));
      expect(action).toHaveBeenCalledTimes(1);
      expect(onSubmit).not.toHaveBeenCalled();
    });

    // review fold F1
    it("disabled on a component render element: aria-disabled, no disabled", async () => {
      const action = vi.fn();
      render(
        <Button disabled action={action} render={<PlainButton />}>
          Mine
        </Button>,
      );
      expect(button("Mine")).toHaveAttribute("aria-disabled", "true");
      expect(button("Mine")).not.toBeDisabled();
      expect(button("Mine")).toHaveAttribute("data-disabled", "");
      await setupUser().click(button("Mine"));
      expect(click(button("Mine")).defaultPrevented).toBe(true);
      expect(action).not.toHaveBeenCalled();
    });

    it("a link gets no type; a render <button type=submit> is overridden (owned)", () => {
      render(
        <>
          <Button render={<a href="#go" />}>Link</Button>
          <Button render={<button type="submit" />}>Owned</Button>
        </>,
      );
      expect(screen.getByText("Link").tagName).toBe("A");
      expect(screen.getByText("Link")).not.toHaveAttribute("type");
      expect(button("Owned")).toHaveAttribute("type", "button");
    });

    it("disabled: native disabled + data-disabled, no aria-disabled", () => {
      render(<Button disabled>Off</Button>);
      expect(button("Off")).toBeDisabled();
      expect(button("Off")).toHaveAttribute("data-disabled", "");
      expect(button("Off")).not.toHaveAttribute("aria-disabled");
    });

    it("focusableWhenDisabled: aria-disabled, no native disabled, data-disabled", () => {
      render(
        <Button disabled focusableWhenDisabled render={<button disabled />}>
          Off
        </Button>,
      );
      expect(button("Off")).toHaveAttribute("aria-disabled", "true");
      expect(button("Off")).not.toBeDisabled();
      expect(button("Off")).toHaveAttribute("data-disabled", "");
      // focusableWhenDisabled alone (not disabled) changes nothing.
    });

    it("a disabled non-<button> render element is aria-disabled, without disabled", () => {
      const action = vi.fn();
      render(
        <Button disabled action={action} render={<a href="#x" />}>
          Link
        </Button>,
      );
      const link = screen.getByText("Link");
      expect(link).toHaveAttribute("aria-disabled", "true");
      expect(link).not.toHaveAttribute("disabled");
      expect(link).toHaveAttribute("data-disabled", "");
      expect(click(link).defaultPrevented).toBe(true);
      expect(action).not.toHaveBeenCalled();
    });

    it("focusableWhenDisabled without disabled renders no aria-disabled", () => {
      render(<Button focusableWhenDisabled>On</Button>);
      expect(button("On")).not.toHaveAttribute("aria-disabled");
      expect(button("On")).not.toHaveAttribute("data-disabled");
    });

    it("aria-disabled is not a prop, and a render element's is removed (owned)", () => {
      // Not in ButtonProps (row 18). JSX does not type-check hyphenated attributes, so a stray
      // one passes through and does what it says (conventions 3.6.2 rule 4: it is how an outer
      // part marks the element): it stays, and the Button refuses the click.
      const action = vi.fn();
      render(
        <Button {...{ "aria-disabled": true }} action={action}>
          Typed
        </Button>,
      );
      expect(button("Typed")).toHaveAttribute("aria-disabled", "true");
      expect(fireEvent.click(button("Typed"))).toBe(false);
      expect(action).not.toHaveBeenCalled();
      render(<Button render={<button aria-disabled="true" />}>Owned</Button>);
      expect(button("Owned")).not.toHaveAttribute("aria-disabled");
    });
  });

  describe("sync action (row 2)", () => {
    it("click, Enter and Space each call action once with the native event", async () => {
      const action = vi.fn<(d: ButtonActionDetails) => void>();
      render(<Button action={action}>Go</Button>);
      const user = setupUser();
      await user.click(button("Go"));
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0].event).toBeInstanceOf(MouseEvent);
      expect(action.mock.calls[0]![0].event?.type).toBe("click");
      button("Go").focus();
      await user.keyboard("{Enter}");
      expect(action).toHaveBeenCalledTimes(2);
      await user.keyboard(" ");
      expect(action).toHaveBeenCalledTimes(3);
      expect(action.mock.calls[2]![0].event?.type).toBe("click");
    });

    it("disabled (both spellings) never dispatches; a disabled link click is cancelled", async () => {
      const action = vi.fn();
      render(
        <>
          <Button action={action} disabled>
            Native
          </Button>
          <Button action={action} disabled focusableWhenDisabled>
            Focusable
          </Button>
          <Button action={action} disabled render={<a href="#no" />}>
            Link
          </Button>
        </>,
      );
      const user = setupUser();
      await user.click(button("Native"));
      await user.click(button("Focusable"));
      button("Focusable").focus();
      await user.keyboard("{Enter} ");
      expect(click(button("Focusable")).defaultPrevented).toBe(true);
      expect(click(screen.getByText("Link")).defaultPrevented).toBe(true);
      expect(action).not.toHaveBeenCalled();
    });

    it("a Button without action starts no transition", () => {
      render(<Button>Plain</Button>);
      const event = click(button("Plain"));
      expect(event.defaultPrevented).toBe(false);
      expectNotPending(button("Plain"));
      expect(button("Plain")).not.toHaveAttribute("aria-disabled");
    });
  });

  describe("async action (row 3)", () => {
    it('"run": data-pending, no aria-disabled while it runs; focus stays; then all invert', async () => {
      const d = deferred();
      render(
        <Button action={() => d.promise} whilePending="run">
          {(s) => (s.pending ? "Saving" : "Save")}
        </Button>,
      );
      await setupUser().click(button("Save"));
      const el = button("Saving");
      expectPending(el);
      expect(el).not.toHaveAttribute("aria-disabled");
      expect(el).not.toHaveAttribute("data-disabled");
      expect(document.activeElement).toBe(el);
      await act(async () => {
        d.resolve();
      });
      expectNotPending(button("Save"));
      expect(button("Save")).not.toHaveAttribute("aria-disabled");
    });

    it("default: data-pending and aria-disabled while it runs; focus stays; then all invert", async () => {
      const d = deferred();
      const states: ButtonState[] = [];
      render(
        <Button action={() => d.promise}>
          {(s) => {
            states.push(s);
            return s.pending ? "Saving" : "Save";
          }}
        </Button>,
      );
      const user = setupUser();
      await user.click(button("Save"));
      const el = button("Saving");
      expectPending(el);
      expect(el).toHaveAttribute("aria-disabled", "true");
      expect(el).not.toHaveAttribute("data-disabled");
      expect(el).not.toBeDisabled();
      expect(states.at(-1)).toEqual({ pending: true, disabled: false });
      expect(document.activeElement).toBe(el);
      await act(async () => {
        d.resolve();
      });
      expectNotPending(button("Save"));
      expect(button("Save")).not.toHaveAttribute("aria-disabled");
      expect(states.at(-1)).toEqual({ pending: false, disabled: false });
      expect(document.activeElement).toBe(button("Save"));
    });
  });

  describe("rejection (row 4)", () => {
    it("is reported; the Button stays, focused, and runs again", async () => {
      const d = deferred();
      const errors = errorProbe();
      render(
        <>
          <ErrorWatch probe={errors}>
            <Button action={() => d.promise}>Go</Button>
          </ErrorWatch>
          <Button>Other</Button>
        </>,
      );
      await setupUser().click(button("Go"));
      const err = new Error("failed");
      await act(async () => {
        d.reject(err);
      });
      expectReported(errors, err);
      expect(errors.reported.mock.calls[0]![1]).toEqual({ component: "Button", scope: [] });
      expectNotPending(button("Go"));
      expect(button("Go")).toHaveFocus();
      expectNotPending(button("Other"));
      await setupUser().click(button("Go"));
      expect(errors.reported).toHaveBeenCalledTimes(2);
    });

    // #207 (conventions 2.4.1): a Button has no continuation, so reject() only ends pending.
    it("details.reject(): data-pending ends, nothing is reported", async () => {
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const d = deferred();
      const errors = errorProbe();
      render(
        <ErrorWatch probe={errors}>
          <Button
            action={async (details) => {
              await d.promise;
              details.reject();
            }}
          >
            Go
          </Button>
        </ErrorWatch>,
      );
      await setupUser().click(button("Go"));
      expectPending(button("Go"));
      await act(async () => d.resolve());
      expectNotPending(button("Go"));
      expectReported(errors);
      expect(reportError).not.toHaveBeenCalled();
    });

    it("caught inside: the action resolves and the next click runs (no stuck guard)", async () => {
      const deferreds = sequencedDeferreds(2);
      const action = vi.fn(async () => {
        try {
          await deferreds.next();
        } catch {
          // The consumer's inline error.
        }
      });
      render(<Button action={action}>Go</Button>);
      const user = setupUser();
      await user.click(button("Go"));
      await act(async () => {
        deferreds[0]!.reject(new Error("x"));
      });
      expectNotPending(button("Go"));
      await user.click(button("Go"));
      expect(action).toHaveBeenCalledTimes(2);
      expectPending(button("Go"));
      await act(async () => {
        deferreds[1]!.resolve();
      });
      expectNotPending(button("Go"));
    });
  });

  describe.each([
    ["default", undefined],
    ['"ignore"', "ignore"],
  ] as const)("re-entry is ignored, %s (row 5)", (_label, whilePending) => {
    it("a second click, Enter and Space while pending are ignored and cancelled", async () => {
      const d = deferred();
      const action = vi.fn(() => d.promise);
      render(
        <Button action={action} whilePending={whilePending}>
          Go
        </Button>,
      );
      const clicks = recordClicks();
      const user = setupUser();
      await user.click(button("Go"));
      expect(clicks).toEqual([false]);
      await user.click(button("Go"));
      button("Go").focus();
      await user.keyboard("{Enter}");
      await user.keyboard(" ");
      expect(action).toHaveBeenCalledTimes(1);
      expect(clicks).toEqual([false, true, true, true]);
      expect(button("Go")).toHaveAttribute("aria-disabled", "true");
      await act(async () => {
        d.resolve();
      });
      await user.click(button("Go"));
      expect(action).toHaveBeenCalledTimes(2);
      expect(clicks.at(-1)).toBe(false);
    });

    it("two clicks in one task call the action once (the counter of unsettled promises)", () => {
      const d = deferred();
      const action = vi.fn(() => d.promise);
      render(
        <Button action={action} whilePending={whilePending}>
          Go
        </Button>,
      );
      let second!: MouseEvent;
      act(() => {
        button("Go").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
        second = new MouseEvent("click", { bubbles: true, cancelable: true });
        button("Go").dispatchEvent(second);
      });
      expect(action).toHaveBeenCalledTimes(1);
      expect(second.defaultPrevented).toBe(true);
    });

    it("a rendered link's second click while pending is cancelled, the first was not", async () => {
      const d = deferred();
      const action = vi.fn(() => d.promise);
      render(
        <Button action={action} whilePending={whilePending} render={<a href="#go" />}>
          Link
        </Button>,
      );
      const link = screen.getByText("Link");
      expect(click(link).defaultPrevented).toBe(false);
      expect(click(link).defaultPrevented).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
      await act(async () => {
        d.resolve();
      });
    });

    it("with commandfor / command present, the second click is cancelled", async () => {
      const d = deferred();
      const action = vi.fn(() => d.promise);
      render(
        <Button action={action} whilePending={whilePending} commandfor="p" command="toggle-popover">
          Go
        </Button>,
      );
      expect(button("Go")).toHaveAttribute("commandfor", "p");
      expect(button("Go")).toHaveAttribute("command", "toggle-popover");
      expect(click(button("Go")).defaultPrevented).toBe(false);
      expect(click(button("Go")).defaultPrevented).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
      await act(async () => {
        d.resolve();
      });
    });
  });

  describe('every activation runs, whilePending="run" (row 5b)', () => {
    const whilePending = "run";
    it("a second click, Enter and Space while pending each run again and are not cancelled", async () => {
      const deferreds = sequencedDeferreds(4);
      const action = vi.fn(() => deferreds.next());
      render(
        <Button action={action} whilePending={whilePending}>
          Go
        </Button>,
      );
      const clicks = recordClicks();
      const user = setupUser();
      await user.click(button("Go"));
      await user.click(button("Go"));
      button("Go").focus();
      await user.keyboard("{Enter}");
      await user.keyboard(" ");
      expect(action).toHaveBeenCalledTimes(4);
      expect(clicks).toEqual([false, false, false, false]);
      expectPending(button("Go"));
      expect(button("Go")).not.toHaveAttribute("aria-disabled");
      expect(document.activeElement).toBe(button("Go"));
      // Out of order: pending stays until the last run settled.
      for (const i of [3, 0, 2]) {
        await act(async () => {
          deferreds[i]!.resolve();
        });
        expectPending(button("Go"));
        expect(button("Go")).not.toHaveAttribute("aria-disabled");
      }
      await act(async () => {
        deferreds[1]!.resolve();
      });
      expectNotPending(button("Go"));
    });

    it("two clicks in one task call the action twice", () => {
      const d = deferred();
      const action = vi.fn(() => d.promise);
      render(
        <Button action={action} whilePending={whilePending}>
          Go
        </Button>,
      );
      let second!: MouseEvent;
      act(() => {
        button("Go").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
        second = new MouseEvent("click", { bubbles: true, cancelable: true });
        button("Go").dispatchEvent(second);
      });
      expect(action).toHaveBeenCalledTimes(2);
      expect(second.defaultPrevented).toBe(false);
    });

    it("a rendered link's second click while pending is not cancelled", () => {
      const d = deferred();
      const action = vi.fn(() => d.promise);
      render(
        <Button action={action} whilePending={whilePending} render={<a href="#go" />}>
          Link
        </Button>,
      );
      const link = screen.getByText("Link");
      expect(click(link).defaultPrevented).toBe(false);
      expect(click(link).defaultPrevented).toBe(false);
      expect(action).toHaveBeenCalledTimes(2);
      expect(link).not.toHaveAttribute("aria-disabled");
    });
  });

  // Conventions 10.1 Overlap and Superseded rejection rows: required in "run" mode (#146), where
  // a Button's runs overlap; N/A under "ignore" (never two runs in flight).
  describe('overlap and superseded rejection, "run" mode (row 5c)', () => {
    function setupRuns(count: number) {
      const errors = errorProbe();
      const deferreds = sequencedDeferreds(count);
      const action = vi.fn(() => deferreds.next());
      render(
        <ErrorWatch probe={errors}>
          <Button action={action} whilePending="run">
            Go
          </Button>
        </ErrorWatch>,
      );
      for (let i = 0; i < count; i++) click(button("Go"));
      expect(action).toHaveBeenCalledTimes(count);
      return { errors, deferreds };
    }

    it.each([
      ["while the newer run is pending", false],
      ["after the newer run resolved", true],
    ] as const)("an older run's rejection %s is reported once", async (_l, newerFirst) => {
      const { errors, deferreds } = setupRuns(2);
      if (newerFirst) {
        await act(async () => {
          deferreds[1]!.resolve();
        });
      }
      const older = new Error("older");
      await act(async () => {
        deferreds[0]!.reject(older);
      });
      if (!newerFirst) {
        expectPending(button("Go"));
        await act(async () => {
          deferreds[1]!.resolve();
        });
      }
      expectReported(errors, older);
      expectNotPending(button("Go"));
    });

    it("the latest run's rejection is reported once, before the older run settled", async () => {
      const { errors, deferreds } = setupRuns(2);
      const latest = new Error("latest");
      await act(async () => {
        deferreds[1]!.reject(latest);
      });
      // At once: it does not wait for the older run.
      expectReported(errors, latest);
      await act(async () => {
        deferreds[0]!.resolve();
      });
      expectReported(errors, latest);
      expectNotPending(button("Go"));
    });

    it("a burst of three: every rejection is reported, each once and as it arrives", async () => {
      const { errors, deferreds } = setupRuns(3);
      const first = new Error("first");
      const second = new Error("second");
      await act(async () => {
        deferreds[0]!.reject(first);
        deferreds[1]!.reject(second);
      });
      expectReported(errors, first, second);
      expectPending(button("Go"));
      const latest = new Error("latest");
      await act(async () => {
        deferreds[2]!.reject(latest);
      });
      expectReported(errors, first, second, latest);
      expectNotPending(button("Go"));
    });
  });

  describe("whilePending changes while a run pends (row 5d)", () => {
    it('"run" to "ignore": aria-disabled with the re-render, the next click is ignored; back: it runs', async () => {
      const deferreds = sequencedDeferreds(2);
      const action = vi.fn(() => deferreds.next());
      const view = render(
        <Button action={action} whilePending="run">
          Go
        </Button>,
      );
      click(button("Go"));
      expect(button("Go")).not.toHaveAttribute("aria-disabled");
      view.rerender(
        <Button action={action} whilePending="ignore">
          Go
        </Button>,
      );
      expect(button("Go")).toHaveAttribute("aria-disabled", "true");
      expect(click(button("Go")).defaultPrevented).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
      view.rerender(
        <Button action={action} whilePending="run">
          Go
        </Button>,
      );
      expect(button("Go")).not.toHaveAttribute("aria-disabled");
      expect(click(button("Go")).defaultPrevented).toBe(false);
      expect(action).toHaveBeenCalledTimes(2);
      await act(async () => {
        deferreds[0]!.resolve();
        deferreds[1]!.resolve();
      });
      expectNotPending(button("Go"));
    });
  });

  describe("settled-but-held commit (row 6)", () => {
    function Other({ other }: { other: { promise: Promise<void> } }) {
      const [pending, start] = useTransition();
      return (
        <button
          type="button"
          data-pending={pending ? "" : undefined}
          onClick={() =>
            start(async () => {
              await other.promise;
            })
          }
        >
          Other
        </button>
      );
    }

    it("default: a click in the held window runs the action again, and aria-disabled is gone (the guard is the counter)", async () => {
      const other = deferred();
      const mine = deferred();
      const action = vi.fn(() => mine.promise);
      render(
        <>
          <Other other={other} />
          <Button action={action}>Go</Button>
        </>,
      );
      const user = setupUser();
      await user.click(button("Other"));
      await user.click(button("Go"));
      await act(async () => {
        mine.resolve();
      });
      // React holds the commit that ends the Button's transition until every async action is done:
      // the Button still looks pending, but its own promise has settled, and it says so.
      expectPending(button("Go"));
      expect(button("Go")).not.toHaveAttribute("aria-disabled");
      let event!: MouseEvent;
      await act(async () => {
        event = new MouseEvent("click", { bubbles: true, cancelable: true });
        button("Go").dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(false);
      expect(action).toHaveBeenCalledTimes(2);
      expect(button("Go")).not.toHaveAttribute("aria-disabled");
      await act(async () => {
        other.resolve();
      });
      expectNotPending(button("Go"));
      expectNotPending(button("Other"));
      expect(button("Go")).not.toHaveAttribute("aria-disabled");
    });

    it.each([
      ["default", undefined],
      ['"run"', "run"],
    ] as const)(
      "%s: a non-awaiting action counts every click under an unrelated pending action",
      async (_label, whilePending) => {
        const other = deferred();
        const increment = vi.fn();
        render(
          <>
            <Other other={other} />
            <Button
              whilePending={whilePending}
              action={() => {
                increment();
              }}
            >
              +1
            </Button>
          </>,
        );
        const user = setupUser();
        await user.click(button("Other"));
        await user.click(button("+1"));
        await user.click(button("+1"));
        await user.click(button("+1"));
        expect(increment).toHaveBeenCalledTimes(3);
        expect(button("+1")).not.toHaveAttribute("aria-disabled");
        // The held commit keeps the attributes until the unrelated action settles.
        expectPending(button("+1"));
        await act(async () => {
          other.resolve();
        });
        expectNotPending(button("+1"));
      },
    );
  });

  describe("two Buttons (row 7)", () => {
    it("A pending does not block B; both clear after both resolve", async () => {
      const da = deferred();
      const db = deferred();
      const a = vi.fn(() => da.promise);
      const b = vi.fn(() => db.promise);
      render(
        <>
          <Button action={a}>A</Button>
          <Button action={b}>B</Button>
        </>,
      );
      const user = setupUser();
      await user.click(button("A"));
      await user.click(button("B"));
      expect(b).toHaveBeenCalledTimes(1);
      expectPending(button("A"));
      expectPending(button("B"));
      await act(async () => {
        da.resolve();
      });
      await act(async () => {
        db.resolve();
      });
      expectNotPending(button("A"));
      expectNotPending(button("B"));
    });
  });

  describe("suspending content (row 8)", () => {
    it("old content stays, data-pending stays until it resolves; a click meanwhile runs again", async () => {
      const suspender = createSuspender();
      suspender.resolve("a");
      const action = vi.fn();
      function App() {
        const [value, setValue] = useState("a");
        return (
          <>
            <Button
              action={() => {
                action();
                setValue("b");
              }}
            >
              Go
            </Button>
            <Suspense fallback={<span data-testid="fallback" />}>
              <suspender.Suspender value={value} />
            </Suspense>
          </>
        );
      }
      render(<App />);
      const user = setupUser();
      await user.click(button("Go"));
      expect(screen.getByTestId("suspender")).toHaveTextContent("a");
      expect(screen.queryByTestId("fallback")).toBeNull();
      expectPending(button("Go"));
      // The action itself settled; only the render suspends, so the guard (the counter of unsettled promises)
      // is clear and a click starts a new run (design walkthrough 7).
      let event!: MouseEvent;
      await act(async () => {
        event = new MouseEvent("click", { bubbles: true, cancelable: true });
        button("Go").dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(false);
      expect(action).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("suspender")).toHaveTextContent("a");
      await act(async () => {
        suspender.resolve("b");
      });
      expect(screen.getByTestId("suspender")).toHaveTextContent("b");
      expectNotPending(button("Go"));
    });
  });

  describe("function props and render (row 9)", () => {
    it("className / style / children receive the state and agree with the attributes", async () => {
      const d = deferred();
      render(
        <Button
          action={() => d.promise}
          className={(s) => (s.pending ? "is-pending" : "idle")}
          style={(s) => ({ opacity: s.pending ? 0.5 : 1 })}
        >
          {(s) => (s.pending ? "Saving" : "Save")}
        </Button>,
      );
      expect(button("Save")).toHaveClass("idle");
      await setupUser().click(button("Save"));
      const el = button("Saving");
      expect(el).toHaveClass("is-pending");
      expect(el.style.opacity).toBe("0.5");
      expectPending(el);
      await act(async () => {
        d.resolve();
      });
    });

    it("element render merges className / style, keeps dispatch and guard, forwards ref", async () => {
      const d = deferred();
      const action = vi.fn(() => d.promise);
      const ref = createRef<HTMLButtonElement>();
      const elementRef = createRef<HTMLButtonElement>();
      render(
        <Button
          ref={ref}
          action={action}
          whilePending="ignore"
          className="mine"
          style={{ color: "red" }}
          render={<button ref={elementRef} className="el" style={{ margin: "1px" }} />}
        >
          Go
        </Button>,
      );
      const el = button("Go");
      expect(el).toHaveClass("mine", "el");
      expect(el.style.color).toBe("red");
      expect(el.style.margin).toBe("1px");
      expect(ref.current).toBe(el);
      expect(elementRef.current).toBe(el);
      click(el);
      expect(click(el).defaultPrevented).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
      await act(async () => {
        d.resolve();
      });
    });

    it("function render gets (props, state); a component that spreads props works", async () => {
      const action = vi.fn();
      const render2 = vi.fn((props: ComponentPropsWithRef<"button">, state: ButtonState) => (
        <button {...props} data-state={state.pending ? "p" : "i"} />
      ));
      function MyButton(props: ComponentPropsWithRef<"button">) {
        return <button {...props} className="my" />;
      }
      render(
        <>
          <Button action={action} render={render2}>
            Fn
          </Button>
          <Button action={action} render={<MyButton />}>
            Mine
          </Button>
        </>,
      );
      expect(button("Fn")).toHaveAttribute("type", "button");
      expect(button("Fn")).toHaveAttribute("data-state", "i");
      expect(render2.mock.calls[0]![1]).toEqual({ pending: false, disabled: false });
      expect(button("Mine")).toHaveClass("my");
      const user = setupUser();
      await user.click(button("Fn"));
      await user.click(button("Mine"));
      expect(action).toHaveBeenCalledTimes(2);
    });

    it("pass-through onFocus / onPointerEnter / onKeyDown fire while pending", async () => {
      const d = deferred();
      const onFocus = vi.fn();
      const onPointerEnter = vi.fn();
      const onKeyDown = vi.fn();
      render(
        <>
          <button type="button">elsewhere</button>
          <Button
            action={() => d.promise}
            onFocus={onFocus}
            onPointerEnter={onPointerEnter}
            onKeyDown={onKeyDown}
          >
            Go
          </Button>
        </>,
      );
      const user = setupUser();
      await user.click(button("Go"));
      expectPending(button("Go"));
      onFocus.mockClear();
      onPointerEnter.mockClear();
      act(() => button("elsewhere").focus());
      await user.unhover(button("Go"));
      await user.hover(button("Go"));
      act(() => button("Go").focus());
      await user.keyboard("a");
      expect(onFocus).toHaveBeenCalledTimes(1);
      expect(onPointerEnter).toHaveBeenCalledTimes(1);
      expect(onKeyDown).toHaveBeenCalled();
      await act(async () => {
        d.resolve();
      });
    });
  });

  describe("consumer state after await (row 10)", () => {
    it('"run": commits once per click, runs resolved out of order', async () => {
      const deferreds = sequencedDeferreds(3);
      function Counter() {
        const [count, setCount] = useState(0);
        return (
          <>
            <Button
              whilePending="run"
              action={async () => {
                await deferreds.next();
                startTransition(() => setCount((c) => c + 1));
              }}
            >
              Add
            </Button>
            <output data-testid="count">{count}</output>
          </>
        );
      }
      render(<Counter />);
      const user = setupUser();
      await user.click(button("Add"));
      await user.click(button("Add"));
      await user.click(button("Add"));
      expect(deferreds.calls).toBe(3);
      await act(async () => {
        deferreds[2]!.resolve();
      });
      await act(async () => {
        deferreds[0]!.resolve();
      });
      expectPending(button("Add"));
      await act(async () => {
        deferreds[1]!.resolve();
      });
      expect(screen.getByTestId("count")).toHaveTextContent("3");
      expectNotPending(button("Add"));
    });

    it("default: commits once per accepted click", async () => {
      const deferreds = sequencedDeferreds(2);
      function Counter() {
        const [count, setCount] = useState(0);
        return (
          <>
            <Button
              action={async () => {
                await deferreds.next();
                startTransition(() => setCount((c) => c + 1));
              }}
            >
              Add
            </Button>
            <output data-testid="count">{count}</output>
          </>
        );
      }
      render(<Counter />);
      const user = setupUser();
      await user.click(button("Add"));
      await user.click(button("Add"));
      await user.click(button("Add"));
      await act(async () => {
        deferreds[0]!.resolve();
      });
      expect(screen.getByTestId("count")).toHaveTextContent("1");
      await user.click(button("Add"));
      await act(async () => {
        deferreds[1]!.resolve();
      });
      expect(screen.getByTestId("count")).toHaveTextContent("2");
      expect(deferreds.calls).toBe(2);
    });
  });

  describe("formAction (rows 11-13)", () => {
    it('"run": a second click on a pending submitter submits again, not cancelled', async () => {
      const deferreds = sequencedDeferreds(2);
      const a = vi.fn<(formData: FormData) => Promise<void>>(() => deferreds.next());
      render(
        <form action={() => {}}>
          <Button formAction={a} whilePending="run">
            A
          </Button>
        </form>,
      );
      const user = setupUser();
      await user.click(button("A"));
      expectPending(button("A"));
      expect(button("A")).not.toHaveAttribute("aria-disabled");
      let second!: MouseEvent;
      await act(async () => {
        second = new MouseEvent("click", { bubbles: true, cancelable: true });
        button("A").dispatchEvent(second);
      });
      expect(second.defaultPrevented).toBe(false);
      expect(a).toHaveBeenCalledTimes(2);
      expect(button("A")).not.toHaveAttribute("aria-disabled");
      await act(async () => {
        deferreds[0]!.resolve();
      });
      // React's form status stays pending until every overlapping submission has finished.
      expectPending(button("A"));
      expect(button("A")).not.toHaveAttribute("aria-disabled");
      await act(async () => {
        deferreds[1]!.resolve();
      });
      expectNotPending(button("A"));
    });

    it("default, per-submitter pending: own submissions only; the form channel on Form.Submit", async () => {
      const da = deferred();
      const db = deferred();
      const a = vi.fn<(formData: FormData) => Promise<void>>(() => da.promise);
      const b = vi.fn<(formData: FormData) => Promise<void>>(() => db.promise);
      const seen: unknown[] = [];
      function Probe() {
        const status = useFormStatus();
        if (status.pending) seen.push(status.action);
        return null;
      }
      render(
        <form action={() => {}}>
          <Probe />
          <Form.Submit>Publish</Form.Submit>
          <Button formAction={a}>A</Button>
          <Button formAction={b}>B</Button>
        </form>,
      );
      expect(button("A")).toHaveAttribute("type", "submit");
      expect(button("B")).toHaveAttribute("type", "submit");
      const user = setupUser();
      await user.click(button("A"));
      expect(a).toHaveBeenCalledTimes(1);
      expect(seen.at(-1)).toBe(a);
      expectPending(button("A"));
      expect(button("A")).toHaveAttribute("aria-disabled", "true");
      expectNotPending(button("B"));
      expect(button("B")).not.toHaveAttribute("aria-disabled");
      expectPending(button("Publish"));

      // Again while pending: ignored, cancelled.
      expect(click(button("A")).defaultPrevented).toBe(true);
      expect(a).toHaveBeenCalledTimes(1);

      // B while A pends: B's own submission runs; A stays pending although the form status now
      // names `b` (#154).
      await user.click(button("B"));
      expect(b).toHaveBeenCalledTimes(1);
      expect(seen.at(-1)).toBe(b);
      expectPending(button("B"));
      expectPending(button("A"));
      expect(button("A")).toHaveAttribute("aria-disabled", "true");
      expectPending(button("Publish"));
      await act(async () => {
        da.resolve();
      });
      // React holds the form status until every overlapping submission has finished, and the
      // submitters with it.
      expectPending(button("A"));
      expectPending(button("B"));
      expect(button("B")).toHaveAttribute("aria-disabled", "true");
      expectPending(button("Publish"));
      await act(async () => {
        db.resolve();
      });
      expectNotPending(button("A"));
      expectNotPending(button("B"));
      expectNotPending(button("Publish"));
    });

    for (const order of ["a first", "b first"] as const) {
      it(`two submitters with different functions: each pending until both finished (${order}, #154)`, async () => {
        const da = deferred();
        const db = deferred();
        const a = vi.fn<(formData: FormData) => Promise<void>>(() => da.promise);
        const b = vi.fn<(formData: FormData) => Promise<void>>(() => db.promise);
        render(
          <form action={() => {}}>
            <Button formAction={a}>A</Button>
            <Button formAction={b}>B</Button>
          </form>,
        );
        const user = setupUser();
        await user.click(button("A"));
        expectPending(button("A"));
        expectNotPending(button("B"));
        await user.click(button("B"));
        expect(a).toHaveBeenCalledTimes(1);
        expect(b).toHaveBeenCalledTimes(1);
        expectPending(button("A"));
        expectPending(button("B"));
        const [first, second] = order === "a first" ? [da, db] : [db, da];
        await act(async () => {
          first.resolve();
        });
        expectPending(button("A"));
        expectPending(button("B"));
        await act(async () => {
          second.resolve();
        });
        expectNotPending(button("A"));
        expectNotPending(button("B"));
        // The latch is released: a later submission by B alone leaves A idle.
        const db2 = deferred();
        b.mockImplementation(() => db2.promise);
        await user.click(button("B"));
        expectPending(button("B"));
        expectNotPending(button("A"));
        await act(async () => {
          db2.resolve();
        });
        expectNotPending(button("B"));
      });
    }

    for (const change of ["a URL formAction", "an action"] as const) {
      it(`the latch ends when formAction stops being a function (${change}, #154 review F1)`, async () => {
        const da = deferred();
        const db = deferred();
        const a = vi.fn<(formData: FormData) => Promise<void>>(() => da.promise);
        const b = vi.fn<(formData: FormData) => Promise<void>>(() => db.promise);
        const act2 = vi.fn();
        function App({ switched }: { switched: boolean }) {
          return (
            <form action={() => {}}>
              {switched ? (
                change === "an action" ? (
                  <Button action={act2}>A</Button>
                ) : (
                  <Button formAction="/elsewhere">A</Button>
                )
              ) : (
                <Button formAction={a}>A</Button>
              )}
              <Button formAction={b}>B</Button>
            </form>
          );
        }
        const { rerender } = render(<App switched={false} />);
        const user = setupUser();
        await user.click(button("A"));
        await user.click(button("B"));
        // The form status names b; A is pending through the latch only.
        expectPending(button("A"));
        rerender(<App switched />);
        expectNotPending(button("A"));
        expect(button("A")).not.toHaveAttribute("aria-disabled");
        if (change === "an action") {
          expect(click(button("A")).defaultPrevented).toBe(false);
          expect(act2).toHaveBeenCalledTimes(1);
        } else {
          // Not cancelled by the guard; stop jsdom from attempting the navigation.
          let preventedByButton: boolean | undefined;
          const guard = (e: Event) => {
            preventedByButton = e.defaultPrevented;
            e.preventDefault();
          };
          document.addEventListener("click", guard);
          click(button("A"));
          document.removeEventListener("click", guard);
          expect(preventedByButton).toBe(false);
        }
        await act(async () => {
          da.resolve();
          db.resolve();
        });
        expectNotPending(button("A"));
      });
    }

    it("the form's own action submitted while A runs: A stays pending (#154)", async () => {
      const da = deferred();
      const df = deferred();
      const a = vi.fn<(formData: FormData) => Promise<void>>(() => da.promise);
      const own = vi.fn<(formData: FormData) => Promise<void>>(() => df.promise);
      render(
        <form action={own}>
          <Button formAction={a}>A</Button>
          <Form.Submit>Publish</Form.Submit>
        </form>,
      );
      const user = setupUser();
      await user.click(button("A"));
      expectPending(button("A"));
      await user.click(button("Publish"));
      expect(own).toHaveBeenCalledTimes(1);
      expectPending(button("A"));
      expectPending(button("Publish"));
      await act(async () => {
        da.resolve();
      });
      expectPending(button("A"));
      await act(async () => {
        df.resolve();
      });
      expectNotPending(button("A"));
      expectNotPending(button("Publish"));
    });

    it("default: A, B, then A again is cancelled while the first run of a is in flight (#154)", async () => {
      const da = deferred();
      const db = deferred();
      const a = vi.fn<(formData: FormData) => Promise<void>>(() => da.promise);
      const b = vi.fn<(formData: FormData) => Promise<void>>(() => db.promise);
      render(
        <form action={() => {}}>
          <Button formAction={a}>A</Button>
          <Button formAction={b}>B</Button>
        </form>,
      );
      const user = setupUser();
      await user.click(button("A"));
      await user.click(button("B"));
      expect(button("A")).toHaveAttribute("aria-disabled", "true");
      expect(click(button("A")).defaultPrevented).toBe(true);
      await act(async () => {});
      expect(a).toHaveBeenCalledTimes(1);
      // Still cancelled after b settled: a has not.
      await act(async () => {
        db.resolve();
      });
      expect(click(button("A")).defaultPrevented).toBe(true);
      expect(a).toHaveBeenCalledTimes(1);
      await act(async () => {
        da.resolve();
      });
      expectNotPending(button("A"));
      expect(button("A")).not.toHaveAttribute("aria-disabled");
    });

    it("a click whose submission validation cancels never latches (#154)", async () => {
      const db = deferred();
      const a = vi.fn<(formData: FormData) => Promise<void>>(() => Promise.resolve());
      const b = vi.fn<(formData: FormData) => Promise<void>>(() => db.promise);
      const pendings: boolean[] = [];
      render(
        <form action={() => {}}>
          <input name="title" required aria-label="Title" />
          <Button
            formAction={a}
            className={({ pending }) => {
              pendings.push(pending);
              return undefined;
            }}
          >
            A
          </Button>
          <Button formAction={b}>B</Button>
        </form>,
      );
      const user = setupUser();
      await user.click(button("A"));
      expect(a).not.toHaveBeenCalled();
      expectNotPending(button("A"));
      await user.type(screen.getByRole("textbox", { name: "Title" }), "Draft");
      await user.click(button("B"));
      expect(b).toHaveBeenCalledTimes(1);
      expectPending(button("B"));
      expectNotPending(button("A"));
      expect(pendings).not.toContain(true);
      await act(async () => {
        db.resolve();
      });
      expectNotPending(button("B"));
      expectNotPending(button("A"));
    });

    it("inside Form.Root: the Button's function runs, not the form's; the form shows pending", async () => {
      const d = deferred();
      const mine = vi.fn<(formData: FormData) => Promise<void>>(() => d.promise);
      const formAction = vi.fn();
      render(
        <Form.Root action={formAction} data-testid="form">
          <Form.Submit>Publish</Form.Submit>
          <Button formAction={mine}>Draft</Button>
        </Form.Root>,
      );
      // react-dom's URL for a function formAction, which Form.Root's submitter check keys on.
      expect(button("Draft")).toHaveAttribute("formaction");
      const user = setupUser();
      await user.click(button("Draft"));
      expect(mine).toHaveBeenCalledTimes(1);
      expect(formAction).not.toHaveBeenCalled();
      expectPending(screen.getByTestId("form"));
      expectPending(button("Draft"));
      await act(async () => {
        d.resolve();
      });
      expectNotPending(screen.getByTestId("form"));
      expectNotPending(button("Draft"));
      await user.click(button("Publish"));
      await act(async () => {});
      expect(formAction).toHaveBeenCalledTimes(1);
      expect(mine).toHaveBeenCalledTimes(1);
    });

    it("default: an inline formAction keeps pending across a parent re-render (submittedWith)", async () => {
      const d = deferred();
      const calls = vi.fn();
      function App() {
        const [n, setN] = useState(0);
        return (
          <form>
            <output data-testid="n">{n}</output>
            <button type="button" onClick={() => setN((x) => x + 1)}>
              rerender
            </button>
            <Button
              formAction={(fd) => {
                calls(fd);
                return d.promise;
              }}
            >
              Draft
            </Button>
          </form>
        );
      }
      render(<App />);
      const user = setupUser();
      await user.click(button("Draft"));
      expectPending(button("Draft"));
      await user.click(button("rerender"));
      expect(screen.getByTestId("n")).toHaveTextContent("1");
      expectPending(button("Draft"));
      expect(click(button("Draft")).defaultPrevented).toBe(true);
      expect(calls).toHaveBeenCalledTimes(1);
      await act(async () => {
        d.resolve();
      });
      expectNotPending(button("Draft"));
    });

    it("a stable formAction keeps pending across a parent re-render too", async () => {
      const d = deferred();
      const stable = vi.fn<(formData: FormData) => Promise<void>>(() => d.promise);
      function App() {
        const [n, setN] = useState(0);
        return (
          <form>
            <button type="button" onClick={() => setN((x) => x + 1)}>
              rerender {n}
            </button>
            <Button formAction={stable}>Draft</Button>
          </form>
        );
      }
      render(<App />);
      const user = setupUser();
      await user.click(button("Draft"));
      await user.click(screen.getByText(/rerender/));
      expectPending(button("Draft"));
      await act(async () => {
        d.resolve();
      });
      expectNotPending(button("Draft"));
    });

    it("a plain type=submit Button does not read the form channel", async () => {
      const d = deferred();
      render(
        <form action={() => d.promise}>
          <Button type="submit">Send</Button>
        </form>,
      );
      await setupUser().click(button("Send"));
      expectNotPending(button("Send"));
      expect(button("Send")).not.toHaveAttribute("aria-disabled");
      await act(async () => {
        d.resolve();
      });
    });
  });

  describe("development warnings (row 14)", () => {
    let error: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      error = silenceErrors();
    });
    const ours = () =>
      error.mock.calls.filter((c: unknown[]) => String(c[0]).startsWith("Button:")).length;

    it("action + formAction logs once", () => {
      const { rerender } = render(
        <form>
          <Button action={() => {}} formAction={() => {}}>
            X
          </Button>
        </form>,
      );
      rerender(
        <form>
          <Button action={() => {}} formAction={() => {}}>
            X
          </Button>
        </form>,
      );
      expect(ours()).toBe(1);
      expect(String(error.mock.calls[0]![0])).toMatch(/`action` and `formAction`/);
    });

    it.each(["submit", "reset"] as const)("action + type=%s warns once", (type) => {
      const { rerender } = render(
        <Button action={() => {}} type={type}>
          X
        </Button>,
      );
      rerender(
        <Button action={() => {}} type={type}>
          Y
        </Button>,
      );
      expect(ours()).toBe(1);
      expect(String(error.mock.calls[0]![0])).toContain(`type="${type}"`);
    });

    it("no warning for formAction alone, type=submit alone, commandfor + action", () => {
      render(
        <form>
          <Button formAction={() => {}}>A</Button>
          <Button type="submit">B</Button>
          <Button action={() => {}} commandfor="x" command="show-modal">
            C
          </Button>
        </form>,
      );
      expect(ours()).toBe(0);
    });
  });

  describe("Trigger-wrapped (row 15)", () => {
    function flush() {
      return act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }

    it('"run": a second click on Dialog.Trigger render={<Button action />} runs the action again', async () => {
      const deferreds = sequencedDeferreds(2);
      const a = vi.fn(() => deferreds.next());
      render(
        <Dialog.Root defaultOpen={false}>
          <Dialog.Trigger render={<Button action={a} whilePending="run" />}>Edit</Dialog.Trigger>
          <Dialog.Popup data-testid="popup">
            <Dialog.Title>Edit</Dialog.Title>
          </Dialog.Popup>
        </Dialog.Root>,
      );
      await setupUser().click(button("Edit"));
      await flush();
      click(screen.getByText("Edit", { selector: "button" }));
      expect(a).toHaveBeenCalledTimes(2);
      expect(screen.getByText("Edit", { selector: "button" })).not.toHaveAttribute("aria-disabled");
      await act(async () => {
        deferreds[0]!.resolve();
        deferreds[1]!.resolve();
      });
      await flush();
      expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(true);
    });

    // #206, design/components/button.md 5 and 16: on the urgent path (an uncontrolled Root with
    // no `openChangeAction`) the open is not held by the Button's pending action; on the
    // awaited path it is entangled with it.
    it("default, Dialog.Trigger render={<Button action />}, urgent path: one click runs the action and the dialog opens at once", async () => {
      const d = deferred();
      const a = vi.fn(() => d.promise);
      const clicks = recordClicks();
      render(
        <Dialog.Root defaultOpen={false}>
          <Dialog.Trigger render={<Button action={a} />}>Edit</Dialog.Trigger>
          <Dialog.Popup data-testid="popup">
            <Dialog.Title>Edit</Dialog.Title>
          </Dialog.Popup>
        </Dialog.Root>,
      );
      const user = setupUser();
      await user.click(button("Edit"));
      await flush();
      expect(a).toHaveBeenCalledTimes(1);
      // The Trigger cancelled the click (its command) before the Button's handler ran.
      expect(clicks).toEqual([true]);
      expect(button("Edit")).toHaveAttribute("data-open", "");
      // The Button's own action is still pending; the dialog is open already.
      expectPending(button("Edit"));
      expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(true);
      // While `a` pends, a second click does not run it again (and the open is intended).
      click(screen.getByText("Edit", { selector: "button" }));
      expect(a).toHaveBeenCalledTimes(1);
      await act(async () => {
        d.resolve();
      });
      await flush();
      expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(true);
    });

    it("default, Dialog.Trigger render={<Button action />}, awaited path: the open waits for the action", async () => {
      const d = deferred();
      const a = vi.fn(() => d.promise);
      const clicks = recordClicks();
      render(
        <Dialog.Root defaultOpen={false} openChangeAction={async () => {}}>
          <Dialog.Trigger render={<Button action={a} />}>Edit</Dialog.Trigger>
          <Dialog.Popup data-testid="popup">
            <Dialog.Title>Edit</Dialog.Title>
          </Dialog.Popup>
        </Dialog.Root>,
      );
      const user = setupUser();
      await user.click(button("Edit"));
      await flush();
      expect(a).toHaveBeenCalledTimes(1);
      expect(clicks).toEqual([true]);
      // The open is a transition dispatched in the same event as `a`, so React entangles the
      // two: the Trigger shows the optimistic `data-open` at once, but `showModal()` waits for
      // the commit, which waits for `a` (recorded in memo/developer/button.md).
      expect(button("Edit")).toHaveAttribute("data-open", "");
      expectPending(button("Edit"));
      expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(false);
      // While `a` pends, a second click does not run it again.
      click(screen.getByText("Edit", { selector: "button" }));
      expect(a).toHaveBeenCalledTimes(1);
      await act(async () => {
        d.resolve();
      });
      await flush();
      expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(true);
    });

    it("with a non-awaiting action the dialog opens in the same commit", async () => {
      const a = vi.fn();
      render(
        <Dialog.Root defaultOpen={false}>
          <Dialog.Trigger
            render={
              <Button
                action={() => {
                  a();
                }}
              />
            }
          >
            Edit
          </Dialog.Trigger>
          <Dialog.Popup data-testid="popup">
            <Dialog.Title>Edit</Dialog.Title>
          </Dialog.Popup>
        </Dialog.Root>,
      );
      await setupUser().click(button("Edit"));
      await flush();
      expect(a).toHaveBeenCalledTimes(1);
      expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(true);
    });

    it("Button render={<Dialog.Trigger />} works likewise", async () => {
      const a = vi.fn();
      render(
        <Dialog.Root defaultOpen={false}>
          <Button action={a} render={<Dialog.Trigger />}>
            Edit
          </Button>
          <Dialog.Popup data-testid="popup">
            <Dialog.Title>Edit</Dialog.Title>
          </Dialog.Popup>
        </Dialog.Root>,
      );
      await setupUser().click(button("Edit"));
      await flush();
      expect(a).toHaveBeenCalledTimes(1);
      expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(true);
    });
  });

  describe("Toolbar (row 16)", () => {
    function Editor({ action }: { action: () => void }) {
      return (
        <Toolbar.Root aria-label="Editor">
          <Button action={action}>Cut</Button>
          <Button action={action} disabled>
            Copy
          </Button>
          <Button action={action} tabIndex={-1}>
            Hidden
          </Button>
          <Toolbar.Separator />
          <Toggle>Bold</Toggle>
          <button type="button">Plain</button>
        </Toolbar.Root>
      );
    }

    function press(target: Element, key: string) {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      act(() => {
        target.dispatchEvent(event);
      });
    }

    it("a disabled Button is aria-disabled, reached by the arrows, never dispatches", async () => {
      const action = vi.fn();
      render(<Editor action={action} />);
      expect(button("Copy")).toHaveAttribute("aria-disabled", "true");
      expect(button("Copy")).not.toBeDisabled();
      expect(button("Copy")).toHaveAttribute("data-disabled", "");
      act(() => button("Cut").focus());
      press(button("Cut"), "ArrowRight");
      expect(document.activeElement).toBe(button("Copy"));
      await setupUser().keyboard("{Enter} ");
      expect(click(button("Copy")).defaultPrevented).toBe(true);
      expect(action).not.toHaveBeenCalled();
      // A tabIndex={-1} item is skipped by the arrows (pass-through, as any item).
      press(button("Copy"), "ArrowRight");
      expect(document.activeElement).toBe(button("Bold"));
      press(button("Bold"), "ArrowRight");
      expect(document.activeElement).toBe(button("Plain"));
    });

    it("Toolbar has no Button member (type and runtime)", () => {
      expect("Button" in Toolbar).toBe(false);
      // @ts-expect-error -- Toolbar.Button was removed (design/components/button.md 7.3)
      expect(Toolbar.Button).toBeUndefined();
    });
  });

  describe("details (row 17)", () => {
    it("exposes `event` as a virtual, non-own property", async () => {
      const action = vi.fn<(d: ButtonActionDetails) => void>();
      render(<Button action={action}>Go</Button>);
      await setupUser().click(button("Go"));
      const details = action.mock.calls[0]![0];
      expect(details.event?.type).toBe("click");
      expect("event" in details).toBe(true);
      expect(Object.keys(details)).toEqual([]);
      expect(JSON.stringify(details)).toBe("{}");
    });

    it("can be passed straight to a Server-Function-shaped action", async () => {
      const serverFn = vi.fn(async (_details: ButtonActionDetails) => {});
      render(<Button action={serverFn}>Go</Button>);
      await setupUser().click(button("Go"));
      expect(serverFn).toHaveBeenCalledTimes(1);
      expect(JSON.parse(JSON.stringify(serverFn.mock.calls[0]))).toEqual([{}]);
    });
  });

  describe("types (row 18)", () => {
    it("ButtonProps", () => {
      expectTypeOf<ButtonProps>().not.toHaveProperty("onClick");
      expectTypeOf<ButtonProps>().not.toHaveProperty("aria-disabled");
      expectTypeOf<NonNullable<ButtonProps["type"]>>().toEqualTypeOf<
        "button" | "submit" | "reset"
      >();
      expectTypeOf<(fd: FormData) => Promise<void>>().toMatchTypeOf<
        NonNullable<ButtonProps["formAction"]>
      >();
      expectTypeOf<string>().toMatchTypeOf<NonNullable<ButtonProps["formAction"]>>();
      expectTypeOf<ButtonState>().toEqualTypeOf<{
        readonly pending: boolean;
        readonly disabled: boolean;
      }>();
      expectTypeOf<root.ButtonProps>().toEqualTypeOf<ButtonProps>();
      expectTypeOf<root.ButtonState>().toEqualTypeOf<ButtonState>();
      expectTypeOf<root.ButtonActionDetails>().toEqualTypeOf<ButtonActionDetails>();
      // whilePending (#146): the shared union, exported from the root.
      expectTypeOf<NonNullable<ButtonProps["whilePending"]>>().toEqualTypeOf<"run" | "ignore">();
      expectTypeOf<root.WhilePending>().toEqualTypeOf<"run" | "ignore">();
      expectTypeOf<NonNullable<ButtonProps["whilePending"]>>().toEqualTypeOf<root.WhilePending>();
      // @ts-expect-error -- not a boolean
      void (<Button whilePending />);
      // @ts-expect-error -- not a boolean
      void (<Button whilePending={false} />);
      // @ts-expect-error -- no other string
      void (<Button whilePending="queue" />);
      expect(root.Button).toBe(Button);
    });
  });

  // #158 (conventions 1.2): where the click's effect is the browser's own (submit, reset, a
  // JS-free invoker) and the element may be a button, `disabled` is native, also with a component
  // render: `aria-disabled` stops nothing before hydration.
  describe("disabled with a browser-run click (#158)", () => {
    const fn = () => {};
    const browserRun = [
      ['type="submit"', { type: "submit" }, "submit"],
      ['type="reset"', { type: "reset" }, "reset"],
      ["a function formAction (submit by default)", { formAction: fn }, "submit"],
      ["a URL formAction (submit by default)", { formAction: "/save" }, "submit"],
    ] as const satisfies readonly (readonly [string, ButtonProps, string])[];

    /** Records the form's submit / reset events (cancelled, so jsdom does not navigate). */
    function listen(container: Element): string[] {
      const events: string[] = [];
      const form = container.querySelector("form")!;
      for (const type of ["submit", "reset"]) {
        form.addEventListener(type, (event) => {
          events.push(type);
          event.preventDefault();
        });
      }
      return events;
    }

    const inForm = (props: ButtonProps): ReactNode => (
      <form>
        <Button render={<PlainButton />} {...props}>
          Go
        </Button>
      </form>
    );

    it.each(browserRun)(
      "%s, component render: an enabled one submits before hydration (the control)",
      async (_, props, event) => {
        const error = silenceErrors();
        let before: string[] = [];
        await hydrateFromServer(inForm(props), {
          mutate: (container) => {
            const events = listen(container);
            container.querySelector("button")!.click();
            before = [...events];
          },
        });
        expect(before).toEqual([event]);
        expect(error).not.toHaveBeenCalled();
      },
    );

    it.each(browserRun)(
      "%s, component render: native disabled before and after hydration, never runs",
      async (_, props) => {
        const error = silenceErrors();
        let before: string[] = [];
        const { container } = await hydrateFromServer(inForm({ ...props, disabled: true }), {
          mutate: (container) => {
            const el = container.querySelector("button")!;
            expect(el).toBeDisabled();
            expect(el).not.toHaveAttribute("aria-disabled");
            expect(el).toHaveAttribute("data-disabled", "");
            const events = listen(container);
            el.click();
            before = [...events];
          },
        });
        expect(before).toEqual([]);
        const events = listen(container);
        const el = button("Go");
        expect(el).toBeDisabled();
        expect(el).not.toHaveAttribute("aria-disabled");
        expect(el).toHaveAttribute("data-disabled", "");
        await setupUser().click(el);
        el.click();
        await flushMicrotasks();
        expect(events).toEqual([]);
        expect(error).not.toHaveBeenCalled();
      },
    );

    it("a function render and a host <input> render are natively disabled too", () => {
      render(
        <form>
          <Button disabled type="submit" render={(props) => <button {...props} />}>
            Fn
          </Button>
          <Button disabled type="submit" render={<input type="submit" value="Input" />} />
        </form>,
      );
      for (const el of [button("Fn"), button("Input")]) {
        expect(el).toBeDisabled();
        expect(el).not.toHaveAttribute("aria-disabled");
      }
    });

    // Review L4: the Button owns no `type` on an `<input>`, so the input's own type decides.
    it("a host <input type=submit> render with no type prop: native disabled before and after hydration", async () => {
      const error = silenceErrors();
      let before: string[] = [];
      const ui = (
        <form>
          <Button disabled render={<input type="submit" value="Input" />} />
          <Button disabled render={<input type="button" value="Plain" />} />
        </form>
      );
      const { container } = await hydrateFromServer(ui, {
        mutate: (container) => {
          const el = container.querySelector('input[type="submit"]')!;
          expect(el).toBeDisabled();
          expect(el).not.toHaveAttribute("aria-disabled");
          const events = listen(container);
          (el as HTMLInputElement).click();
          before = [...events];
        },
      });
      expect(before).toEqual([]);
      const events = listen(container);
      expect(button("Input")).toBeDisabled();
      expect(button("Input")).not.toHaveAttribute("aria-disabled");
      await setupUser().click(button("Input"));
      expect(events).toEqual([]);
      // An `<input type="button">` does nothing native: the Button's own branch (aria-disabled).
      expect(button("Plain")).toHaveAttribute("aria-disabled", "true");
      expect(button("Plain")).not.toBeDisabled();
      expect(error).not.toHaveBeenCalled();
    });

    // #158 L2 (user decision): with `action` too, a click the browser also acts on is browser-run.
    it.each([
      ['type="submit"', { type: "submit" }],
      ['type="reset"', { type: "reset" }],
      ["commandfor / command", { commandfor: "x", command: "show-modal" }],
      ["popoverTarget", { popoverTarget: "y" }],
    ] as const satisfies readonly (readonly [string, ButtonProps])[])(
      "action with %s, component render: native disabled before and after hydration, never runs",
      async (_, props) => {
        silenceErrors(); // action + a submitting type warns in development
        const action = vi.fn();
        let before: string[] = [];
        const { container } = await hydrateFromServer(
          inForm({ ...props, action, disabled: true }),
          {
            mutate: (container) => {
              const el = container.querySelector("button")!;
              expect(el).toBeDisabled();
              expect(el).not.toHaveAttribute("aria-disabled");
              const events = listen(container);
              el.click();
              before = [...events];
            },
          },
        );
        expect(before).toEqual([]);
        const events = listen(container);
        const el = button("Go");
        expect(el).toBeDisabled();
        expect(el).not.toHaveAttribute("aria-disabled");
        expect(el).toHaveAttribute("data-disabled", "");
        await setupUser().click(el);
        await flushMicrotasks();
        expect(events).toEqual([]);
        expect(action).not.toHaveBeenCalled();
      },
    );

    it("an enabled action Button with type=submit, component render, submits before hydration (the control)", async () => {
      silenceErrors();
      let before: string[] = [];
      await hydrateFromServer(inForm({ type: "submit", action: () => {} }), {
        mutate: (container) => {
          const events = listen(container);
          container.querySelector("button")!.click();
          before = [...events];
        },
      });
      expect(before).toEqual(["submit"]);
    });

    it("a JS-free invoker (commandfor, popoverTarget), component render: native disabled", () => {
      render(
        <>
          <Button disabled commandfor="x" command="show-modal" render={<PlainButton />}>
            Command
          </Button>
          <Button disabled popoverTarget="y" render={<PlainButton />}>
            Popover
          </Button>
        </>,
      );
      for (const el of [button("Command"), button("Popover")]) {
        expect(el).toBeDisabled();
        expect(el).not.toHaveAttribute("aria-disabled");
      }
    });

    it("unchanged: with action, a plain type=button, a host link: aria-disabled and a cancelled click", () => {
      const action = vi.fn();
      render(
        <>
          <Button disabled action={action} render={<PlainButton />}>
            Action
          </Button>
          <Button disabled render={<PlainButton />}>
            Plain
          </Button>
          <Button disabled formAction={fn} render={<a href="#x" />}>
            Link
          </Button>
        </>,
      );
      for (const el of [button("Action"), button("Plain"), screen.getByText("Link")]) {
        expect(el).toHaveAttribute("aria-disabled", "true");
        expect(el).not.toHaveAttribute("disabled");
        expect(el).toHaveAttribute("data-disabled", "");
        expect(click(el).defaultPrevented).toBe(true);
      }
      expect(action).not.toHaveBeenCalled();
    });

    it.each(browserRun)(
      "unchanged: %s with focusableWhenDisabled or inside a Toolbar stays focusable (aria-disabled), never runs",
      async (_, props) => {
        render(
          <form>
            <Button disabled focusableWhenDisabled render={<PlainButton />} {...props}>
              Focusable
            </Button>
            <Toolbar.Root aria-label="Tools">
              <Button disabled {...props}>
                Tool
              </Button>
            </Toolbar.Root>
          </form>,
        );
        const events = listen(document.body);
        const user = setupUser();
        for (const el of [button("Focusable"), button("Tool")]) {
          expect(el).toHaveAttribute("aria-disabled", "true");
          expect(el).not.toBeDisabled();
          expect(el).toHaveAttribute("data-disabled", "");
          await user.click(el);
          expect(click(el).defaultPrevented).toBe(true);
        }
        await flushMicrotasks();
        expect(events).toEqual([]);
      },
    );

    // Native `disabled` wins over the pending `aria-disabled` (#158 decision).
    it("pending and then disabled, a host <button> with action, while focused: aria-disabled; after the blur: native disabled, no aria-disabled", async () => {
      const d = deferred();
      const action = vi.fn(() => d.promise);
      const ui = (disabled: boolean) => (
        <Button action={action} disabled={disabled}>
          Go
        </Button>
      );
      const { rerender } = render(ui(false));
      await setupUser().click(button("Go"));
      expect(button("Go")).toHaveAttribute("aria-disabled", "true");
      rerender(ui(true));
      expectPending(button("Go"));
      // Disabled while focused (design 5.3, #329).
      expect(button("Go")).not.toBeDisabled();
      expect(button("Go")).toHaveAttribute("aria-disabled", "true");
      act(() => button("Go").blur());
      expect(button("Go")).toBeDisabled();
      expect(button("Go")).not.toHaveAttribute("aria-disabled");
      await act(async () => d.resolve());
      expectNotPending(button("Go"));
      expect(button("Go")).toBeDisabled();
      expect(button("Go")).not.toHaveAttribute("aria-disabled");
    });

    it("pending and then disabled, a component-render formAction submitter, while focused: aria-disabled; after the blur: native disabled, no aria-disabled", async () => {
      const d = deferred();
      const submit = vi.fn<(formData: FormData) => Promise<void>>(() => d.promise);
      const ui = (disabled: boolean) => (
        <form action={() => {}}>
          <Button formAction={submit} disabled={disabled} render={<PlainButton />}>
            Go
          </Button>
        </form>
      );
      const { rerender } = render(ui(false));
      await setupUser().click(button("Go"));
      expectPending(button("Go"));
      expect(button("Go")).toHaveAttribute("aria-disabled", "true");
      rerender(ui(true));
      expectPending(button("Go"));
      // Disabled while focused (design 5.3, #329).
      expect(button("Go")).not.toBeDisabled();
      expect(button("Go")).toHaveAttribute("aria-disabled", "true");
      act(() => button("Go").blur());
      expect(button("Go")).toBeDisabled();
      expect(button("Go")).not.toHaveAttribute("aria-disabled");
      await act(async () => d.resolve());
      expectNotPending(button("Go"));
      expect(submit).toHaveBeenCalledTimes(1);
    });

    it("pending and disabled in a focusable branch: aria-disabled stays", async () => {
      const d = deferred();
      const action = vi.fn(() => d.promise);
      const ui = (disabled: boolean) => (
        <Button action={action} disabled={disabled} focusableWhenDisabled>
          Go
        </Button>
      );
      const { rerender } = render(ui(false));
      await setupUser().click(button("Go"));
      rerender(ui(true));
      expectPending(button("Go"));
      expect(button("Go")).not.toBeDisabled();
      expect(button("Go")).toHaveAttribute("aria-disabled", "true");
      await act(async () => d.resolve());
      expect(button("Go")).toHaveAttribute("aria-disabled", "true");
    });
  });

  // Design 5.3 (#329). Every other part: render-sweep.test.tsx; real engines: the browser file.
  describe("disabled while focused", () => {
    it("the state is `disabled` and `:disabled` does not match until the blur; another Button is natively disabled", () => {
      const ui = (disabled: boolean) => (
        <>
          <Button disabled={disabled}>{(state) => (state.disabled ? "off" : "on")}</Button>
          <Button disabled={disabled}>Other</Button>
        </>
      );
      const { rerender } = render(ui(false));
      const el = button("on");
      act(() => el.focus());
      rerender(ui(true));
      expect(el).toHaveTextContent("off");
      expect(el).toHaveFocus();
      expect(el).not.toBeDisabled();
      expect(button("Other")).toBeDisabled();
      expect(button("Other")).not.toHaveAttribute("aria-disabled");
    });

    it("a blur of the window (the element is still the active one) changes nothing", () => {
      const { rerender } = render(<Button>Go</Button>);
      act(() => button("Go").focus());
      rerender(<Button disabled>Go</Button>);
      fireEvent.blur(button("Go"));
      expect(button("Go")).toHaveFocus();
      expect(button("Go")).not.toBeDisabled();
      expect(button("Go")).toHaveAttribute("aria-disabled", "true");
    });

    it("enabled, focus moved away, disabled again: natively disabled at once", () => {
      const { rerender } = render(<Button>Go</Button>);
      act(() => button("Go").focus());
      rerender(<Button disabled>Go</Button>);
      rerender(<Button>Go</Button>);
      act(() => button("Go").blur());
      rerender(<Button disabled>Go</Button>);
      expect(button("Go")).toBeDisabled();
      expect(button("Go")).not.toHaveAttribute("aria-disabled");
    });

    it("composed with an overlay Trigger: the Button still knows that it is disabled", () => {
      const ui = (disabled: boolean) => (
        <Dialog.Root>
          <Dialog.Trigger
            disabled={disabled}
            render={<Button>{(state) => (state.disabled ? "off" : "on")}</Button>}
          />
          <Dialog.Popup aria-label="Edit">Form</Dialog.Popup>
        </Dialog.Root>
      );
      const { rerender } = render(ui(false));
      const el = button("on");
      act(() => el.focus());
      rerender(ui(true));
      expect(el).toHaveTextContent("off");
      expect(el).toHaveFocus();
      expect(el).not.toBeDisabled();
      expect(el).toHaveAttribute("aria-disabled", "true");
      act(() => el.blur());
      expect(el).toBeDisabled();
    });
  });

  describe("SSR markup (row 19)", () => {
    it("server HTML has type=button and no pending state; hydration matches", async () => {
      const error = silenceErrors();
      const fn = () => {};
      const ui: ReactNode = (
        <form>
          <Button action={() => {}}>Go</Button>
          <Button formAction={fn}>Draft</Button>
        </form>
      );
      const html = renderToString(ui);
      const host = document.createElement("div");
      host.innerHTML = html;
      const [go, draft] = [...host.querySelectorAll("button")];
      expect(go).toHaveAttribute("type", "button");
      expect(go).not.toHaveAttribute("aria-disabled");
      expect(go).not.toHaveAttribute("data-pending");
      expect(draft).toHaveAttribute("type", "submit");
      expect(draft).toHaveAttribute("formaction");
      document.body.append(host);
      const recoverable = vi.fn();
      await act(async () => {
        hydrateRoot(host, ui, { onRecoverableError: recoverable });
      });
      expect(recoverable).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
      host.remove();
    });
  });
});
