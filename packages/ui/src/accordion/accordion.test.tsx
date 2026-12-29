// Accordion tests, mapped to design/components/accordion.md section 11.
//
// What jsdom cannot observe is covered elsewhere (conventions 10.1):
// - Enter/Space on a focused <summary> synthesize a click in browsers but not in jsdom, and
//   user-event's Enter/Space click only buttons, links and inputs. Keyboard toggling is covered
//   here through the click path (the same handler); `accordion.browser.test.tsx` presses the
//   keys, in library mode and JS-free.
// - `<details name>` exclusivity is not implemented by jsdom: JS-free exclusive tests here assert
//   the attribute only; `accordion.browser.test.tsx` shows the platform closing the other item.
//   Library-mode exclusivity (which does not use `name`) is tested fully here.
// - Find-in-page cannot be simulated. The platform path is driven by `setAttribute("open", "")`,
//   which makes jsdom fire `toggle` on a macrotask exactly like a browser does.
// - ViewTransition: jsdom has no `startViewTransition`, so `transition` is smoke-tested by the
//   value-action suite; `internal/transition-boundary.browser.test.tsx` ("Accordion expand")
//   covers it in browsers. The `fsui-accordion` types are in accordion-transition-types.test.tsx.
//
// The action-prop rows shared by every value component (sync and async actions, rejection,
// overlap, superseded rejection, the post-await rule, the controlled veto, `transition`, details,
// the value/defaultValue warnings) come from __tests__/value-action-suite.tsx, run twice: multiple
// and exclusive (drivers in __tests__/drivers/accordion.tsx).
import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, Suspense, startTransition, useState } from "react";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  createSuspender,
  deferred,
  sequencedDeferreds,
  expectNotPending,
  expectPending,
  hydrateFromServer,
  renderBoth,
  setupUser,
  silenceErrors,
  silenceWarnings,
  errorProbe,
  ErrorWatch,
  expectReported,
} from "../__tests__/helpers.js";
import type { ErrorProbe } from "../__tests__/helpers.js";
import type { ControlMode } from "../__tests__/helpers.js";
import { accordionDriver, accordionExclusiveDriver } from "../__tests__/drivers/accordion.js";
import { describeValueAction } from "../__tests__/value-action-suite.js";
import { Accordion } from "./index.js";
import { describeStrictStyle } from "../__tests__/strict-style-suite.js";
import type {
  AccordionItemState,
  AccordionPanelState,
  AccordionRootState,
  AccordionTriggerState,
  AccordionValueChangeDetails,
} from "./index.js";

type AnyValue = string[] | string | null;
type ActionFn = (next: AnyValue, details: AccordionValueChangeDetails) => void | Promise<void>;

interface ItemSpec {
  value: string;
  disabled?: boolean;
  /** Render a link inside the trigger (nested interactive content). */
  link?: boolean;
}

const DEFAULT_ITEMS: readonly ItemSpec[] = [{ value: "a" }, { value: "b" }, { value: "c" }];

interface HarnessProps {
  mode: ControlMode;
  exclusive?: boolean;
  /** Initial committed value (`[]` / `null` when omitted). */
  initial?: AnyValue;
  /** The consumer's work; awaited by the harness's change action. */
  action?: ActionFn;
  /** Catch errors thrown by `action` (turns a rejection into success for the library). */
  catchErrors?: boolean;
  /** Wrap the component in an `ErrorWatch`: where its failed actions go. */
  errors?: ErrorProbe;
  /** Panel "a" renders this suspender (key "a-content") while open; everything under one Suspense. */
  suspender?: ReturnType<typeof createSuspender>;
  items?: readonly ItemSpec[];
  disabled?: boolean;
}

/**
 * Controlled/uncontrolled parity harness. The controlled variant follows "update on success"
 * (design 2.2, third example); the uncontrolled variant mirrors the committed value in a sibling
 * so both modes expose it the same way.
 */
function Harness({
  mode,
  exclusive = false,
  initial,
  action,
  catchErrors = false,
  errors,
  suspender,
  items = DEFAULT_ITEMS,
  disabled,
}: HarnessProps) {
  const initialValue: AnyValue = initial ?? (exclusive ? null : []);
  const [committed, setCommitted] = useState<AnyValue>(initialValue);
  const [error, setError] = useState<unknown>(null);

  const valueChangeAction = async (next: AnyValue, details: AccordionValueChangeDetails) => {
    try {
      await action?.(next, details);
    } catch (e) {
      if (!catchErrors) throw e;
      startTransition(() => setError(e));
      return;
    }
    startTransition(() => setCommitted(next));
  };

  const children = items.map(({ value, disabled: itemDisabled, link }) => (
    <Accordion.Item key={value} value={value} disabled={itemDisabled} data-testid={`item-${value}`}>
      <Accordion.Trigger data-testid={`trigger-${value}`}>
        {value.toUpperCase()}
        {link && (
          <a href="#somewhere" data-testid={`link-${value}`}>
            link
          </a>
        )}
      </Accordion.Trigger>
      <Accordion.Panel data-testid={`panel-${value}`}>
        {({ open }) => (
          <>
            <span data-testid={`panel-open-${value}`}>{String(open)}</span>
            {value === "a" && suspender && open && <suspender.Suspender value="a-content" />}
          </>
        )}
      </Accordion.Panel>
    </Accordion.Item>
  ));

  let accordion: ReactNode = exclusive ? (
    <Accordion.Root
      exclusive
      {...(mode === "controlled"
        ? { value: committed as string | null }
        : { defaultValue: initialValue as string | null })}
      valueChangeAction={valueChangeAction}
      disabled={disabled}
      data-testid="root"
    >
      {children}
    </Accordion.Root>
  ) : (
    <Accordion.Root
      {...(mode === "controlled"
        ? { value: committed as string[] }
        : { defaultValue: initialValue as string[] })}
      valueChangeAction={valueChangeAction}
      disabled={disabled}
      data-testid="root"
    >
      {children}
    </Accordion.Root>
  );
  if (errors) accordion = <ErrorWatch probe={errors}>{accordion}</ErrorWatch>;

  const content = (
    <>
      {accordion}
      <output data-testid="committed">{JSON.stringify(committed)}</output>
      {error !== null && <output data-testid="error">{String(error)}</output>}
    </>
  );
  return suspender ? (
    <Suspense fallback={<span data-testid="fallback">loading</span>}>{content}</Suspense>
  ) : (
    content
  );
}

const root = () => screen.getByTestId("root");
const item = (v: string) => screen.getByTestId(`item-${v}`) as HTMLDetailsElement;
const trigger = (v: string) => screen.getByTestId(`trigger-${v}`);
const panel = (v: string) => screen.getByTestId(`panel-${v}`);
const panelOpen = (v: string) => screen.getByTestId(`panel-open-${v}`);
const committed = () => JSON.parse(screen.getByTestId("committed").textContent ?? "null");

/**
 * `toggle` is dispatched from a queued task (browser and jsdom alike); run it inside `act`. jsdom
 * queues it with `setImmediate`, which a `setTimeout(0)` can race, so wait for an immediate: they
 * run in FIFO order, after the ones jsdom queued.
 */
const flushToggle = () =>
  act(async () => {
    await new Promise((resolve) => setImmediate(resolve));
  });

function expectOpenAttr(el: Element, open: boolean) {
  if (open) expect(el).toHaveAttribute("open");
  else expect(el).not.toHaveAttribute("open");
}

describeValueAction(accordionDriver);
describeValueAction(accordionExclusiveDriver);

describe("Accordion", () => {
  describe("roles and ARIA", () => {
    it("renders div > details > summary + div with no added ARIA", () => {
      render(<Harness mode="uncontrolled" />);
      expect(root().tagName).toBe("DIV");
      expect(item("a").tagName).toBe("DETAILS");
      expect(item("a").parentElement).toBe(root());
      expect(trigger("a").tagName).toBe("SUMMARY");
      expect(trigger("a")).toBe(item("a").firstElementChild);
      expect(panel("a").tagName).toBe("DIV");
      expect(panel("a").parentElement).toBe(item("a"));
      for (const el of [root(), item("a"), trigger("a"), panel("a")]) {
        expect(el).not.toHaveAttribute("role");
        for (const attr of el.getAttributeNames()) expect(attr).not.toMatch(/^aria-/);
      }
      expect(item("a")).not.toHaveAttribute("name");
    });

    it("JS-free mode: no data-open / data-pending, no handlers, browser toggles natively", async () => {
      render(
        <Accordion.Root data-testid="root">
          <Accordion.Item value="a" data-testid="item-a">
            <Accordion.Trigger data-testid="trigger-a">A</Accordion.Trigger>
            <Accordion.Panel data-testid="panel-a">Alpha</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const user = setupUser();
      expect(item("a").open).toBe(false);
      expect(item("a")).not.toHaveAttribute("data-open");
      expect(trigger("a")).not.toHaveAttribute("data-open");
      expect(root()).not.toHaveAttribute("data-pending");

      await user.click(trigger("a"));
      await flushToggle();
      expect(item("a").open).toBe(true);
      expect(item("a").matches(":open")).toBe(true);
      // Still nothing emitted: the browser owns `open` (use `:open` in CSS).
      expect(item("a")).not.toHaveAttribute("data-open");
      expect(trigger("a")).not.toHaveAttribute("data-open");

      // No click handler: the click is not default-prevented (the native toggle runs).
      const click = new MouseEvent("click", { bubbles: true, cancelable: true });
      act(() => {
        trigger("a").dispatchEvent(click);
      });
      expect(click.defaultPrevented).toBe(false);
      expect(item("a").open).toBe(false);

      // No toggle handler: a platform flip is left alone (nothing re-applied, nothing emitted).
      const consoleError = silenceErrors();
      act(() => {
        item("a").setAttribute("open", "");
      });
      await flushToggle();
      expect(item("a").open).toBe(true);
      expect(item("a")).not.toHaveAttribute("data-open");
      expect(consoleError).not.toHaveBeenCalled();
    });

    it("JS-free `exclusive` renders the same `name` on every details; library mode renders none", () => {
      const { unmount } = render(
        <Accordion.Root exclusive>
          <Accordion.Item value="a" data-testid="item-a">
            <Accordion.Trigger>A</Accordion.Trigger>
          </Accordion.Item>
          <Accordion.Item value="b" data-testid="item-b">
            <Accordion.Trigger>B</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const name = item("a").getAttribute("name");
      expect(name).toBeTruthy();
      expect(item("b")).toHaveAttribute("name", name!);
      unmount();

      // The platform's `name` group closing A is shown in accordion.browser.test.tsx.
      render(<Harness mode="uncontrolled" exclusive />);
      expect(item("a")).not.toHaveAttribute("name");
      expect(item("b")).not.toHaveAttribute("name");
    });

    it("`defaultOpen` renders `open` in JS-free mode only once", () => {
      const { rerender } = render(
        <Accordion.Root>
          <Accordion.Item value="a" defaultOpen data-testid="item-a">
            <Accordion.Trigger>A</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      expect(item("a").open).toBe(true);
      // The browser now owns the attribute: a prop change never rewrites it.
      rerender(
        <Accordion.Root>
          <Accordion.Item value="a" defaultOpen={false} data-testid="item-a">
            <Accordion.Trigger>A</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      expect(item("a").open).toBe(true);
    });

    it("`defaultOpen` is ignored and warned about in library mode", () => {
      const consoleError = silenceErrors();
      const consoleWarn = silenceWarnings();
      render(
        <Accordion.Root defaultValue={[]}>
          <Accordion.Item value="a" defaultOpen data-testid="item-a">
            <Accordion.Trigger>A</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      expect(item("a").open).toBe(false);
      // Advice (conventions 9.5): a warning, not an error.
      expect(consoleError).not.toHaveBeenCalled();
      expect(consoleWarn).toHaveBeenCalledTimes(1);
      expect(consoleWarn.mock.calls[0]?.[0]).toMatch(/`defaultOpen` is ignored in library mode/);
    });

    it("library mode: `defaultValue` / `value` drive the `open` attribute", () => {
      render(<Harness mode="uncontrolled" initial={["b"]} />);
      expectOpenAttr(item("a"), false);
      expectOpenAttr(item("b"), true);
      expect(item("b")).toHaveAttribute("data-open", "");
      expect(trigger("b")).toHaveAttribute("data-open", "");
      expect(panelOpen("b")).toHaveTextContent("true");
      expect(panelOpen("a")).toHaveTextContent("false");
    });

    it("`disabled` renders aria-disabled on the Trigger and data-disabled on every part", () => {
      render(
        <Harness
          mode="uncontrolled"
          items={[{ value: "a" }, { value: "b", disabled: true }]}
          disabled={false}
        />,
      );
      expect(trigger("b")).toHaveAttribute("aria-disabled", "true");
      expect(trigger("b")).toHaveAttribute("data-disabled", "");
      expect(item("b")).toHaveAttribute("data-disabled", "");
      expect(panel("b")).toHaveAttribute("data-disabled", "");
      expect(trigger("a")).not.toHaveAttribute("aria-disabled");
      expect(trigger("a")).not.toHaveAttribute("data-disabled");
      expect(root()).not.toHaveAttribute("data-disabled");
    });

    it("Root `disabled` disables every item", () => {
      render(<Harness mode="uncontrolled" disabled />);
      expect(root()).toHaveAttribute("data-disabled", "");
      for (const v of ["a", "b", "c"]) {
        expect(trigger(v)).toHaveAttribute("aria-disabled", "true");
        expect(item(v)).toHaveAttribute("data-disabled", "");
      }
    });

    it("passes native props through on every part", () => {
      const onPointerDown = vi.fn();
      render(
        <Accordion.Root id="acc" aria-label="FAQ" data-testid="root">
          <Accordion.Item value="a" id="item" data-testid="item-a" onPointerDown={onPointerDown}>
            <Accordion.Trigger id="trigger" title="hint" data-testid="trigger-a">
              A
            </Accordion.Trigger>
            <Accordion.Panel id="panel" lang="en" data-testid="panel-a">
              Alpha
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );
      expect(root()).toHaveAttribute("id", "acc");
      expect(root()).toHaveAttribute("aria-label", "FAQ");
      expect(item("a")).toHaveAttribute("id", "item");
      expect(trigger("a")).toHaveAttribute("title", "hint");
      expect(panel("a")).toHaveAttribute("lang", "en");
      fireEvent.pointerDown(item("a"));
      expect(onPointerDown).toHaveBeenCalledTimes(1);
    });
  });

  describe("keyboard", () => {
    // Enter/Space: see the browser-mode note at the top of this file.
    it("ArrowDown / ArrowUp move between triggers and wrap", async () => {
      render(<Harness mode="uncontrolled" />);
      const user = setupUser();
      trigger("a").focus();
      expect(trigger("a")).toHaveFocus();

      await user.keyboard("[ArrowDown]");
      expect(trigger("b")).toHaveFocus();
      await user.keyboard("[ArrowDown]");
      expect(trigger("c")).toHaveFocus();
      await user.keyboard("[ArrowDown]");
      expect(trigger("a")).toHaveFocus();
      await user.keyboard("[ArrowUp]");
      expect(trigger("c")).toHaveFocus();
      await user.keyboard("[ArrowUp]");
      expect(trigger("b")).toHaveFocus();
    });

    it("ArrowLeft / ArrowRight are not navigation keys (vertical only, also in RTL)", async () => {
      render(
        <div dir="rtl">
          <Harness mode="uncontrolled" />
        </div>,
      );
      const user = setupUser();
      trigger("b").focus();
      for (const key of ["[ArrowLeft]", "[ArrowRight]"]) {
        await user.keyboard(key);
        expect(trigger("b")).toHaveFocus();
      }
    });

    it("Home / End focus the first / last trigger", async () => {
      render(<Harness mode="uncontrolled" />);
      const user = setupUser();
      trigger("b").focus();
      await user.keyboard("[End]");
      expect(trigger("c")).toHaveFocus();
      await user.keyboard("[Home]");
      expect(trigger("a")).toHaveFocus();
    });

    it("reaches disabled triggers: they are in the sequence (conventions 3.10 rule 3)", async () => {
      const action = vi.fn<ActionFn>();
      render(
        <Harness
          mode="uncontrolled"
          action={action}
          items={[{ value: "a", disabled: true }, { value: "b" }, { value: "c", disabled: true }]}
        />,
      );
      const user = setupUser();
      trigger("b").focus();
      await user.keyboard("[ArrowDown]");
      expect(trigger("c")).toHaveFocus();
      expect(trigger("c")).toHaveAttribute("aria-disabled", "true");
      await user.keyboard("[ArrowDown]");
      expect(trigger("a")).toHaveFocus();
      await user.keyboard("[ArrowUp]");
      expect(trigger("c")).toHaveFocus();
      // Home / End go to the first / last trigger, disabled or not.
      await user.keyboard("[Home]");
      expect(trigger("a")).toHaveFocus();
      await user.keyboard("[End]");
      expect(trigger("c")).toHaveFocus();
      // Reaching a disabled trigger never dispatches.
      expect(action).not.toHaveBeenCalled();
    });

    it("loop={false} stops the arrows at the ends (conventions 3.10 rule 4)", async () => {
      render(
        <Accordion.Root loop={false} data-testid="root">
          {["a", "b"].map((v) => (
            <Accordion.Item key={v} value={v}>
              <Accordion.Trigger data-testid={`trigger-${v}`}>{v}</Accordion.Trigger>
            </Accordion.Item>
          ))}
        </Accordion.Root>,
      );
      expect(root()).not.toHaveAttribute("loop");
      const user = setupUser();
      trigger("b").focus();
      await user.keyboard("[ArrowDown]");
      expect(trigger("b")).toHaveFocus();
      await user.keyboard("[ArrowUp]");
      expect(trigger("a")).toHaveFocus();
      await user.keyboard("[ArrowUp]");
      expect(trigger("a")).toHaveFocus();
      // Home / End are not affected.
      await user.keyboard("[End]");
      expect(trigger("b")).toHaveFocus();
    });

    it.each(["altKey", "ctrlKey", "metaKey"] as const)(
      "a key with %s is left to the browser (conventions 3.10 rule 2)",
      (modifier) => {
        render(<Harness mode="uncontrolled" />);
        trigger("a").focus();
        for (const key of ["ArrowDown", "End"]) {
          // `fireEvent` returns false when the event was default-prevented.
          expect(fireEvent.keyDown(trigger("a"), { key, [modifier]: true })).toBe(true);
          expect(trigger("a")).toHaveFocus();
        }
      },
    );

    it("Shift is not a modifier for the rule", () => {
      render(<Harness mode="uncontrolled" />);
      trigger("a").focus();
      expect(fireEvent.keyDown(trigger("a"), { key: "ArrowDown", shiftKey: true })).toBe(false);
      expect(trigger("b")).toHaveFocus();
    });

    it("a consumer's onKeyDown opts out with preventDefault", () => {
      render(
        <Accordion.Root data-testid="root">
          {["a", "b"].map((v) => (
            <Accordion.Item key={v} value={v}>
              <Accordion.Trigger
                data-testid={`trigger-${v}`}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown") event.preventDefault();
                }}
              >
                {v}
              </Accordion.Trigger>
            </Accordion.Item>
          ))}
        </Accordion.Root>,
      );
      trigger("a").focus();
      fireEvent.keyDown(trigger("a"), { key: "ArrowDown" });
      expect(trigger("a")).toHaveFocus();
      fireEvent.keyDown(trigger("a"), { key: "End" });
      expect(trigger("b")).toHaveFocus();
    });

    it("moves focus with the focus ring (conventions 3.10 rule 5)", async () => {
      render(<Harness mode="uncontrolled" />);
      const focus = vi.spyOn(trigger("b"), "focus");
      const user = setupUser();
      trigger("a").focus();
      await user.keyboard("[ArrowDown]");
      expect(focus).toHaveBeenCalledWith({ focusVisible: true });
    });

    it("navigation keys do nothing outside a trigger and do not toggle", async () => {
      const action = vi.fn<ActionFn>();
      render(<Harness mode="uncontrolled" action={action} />);
      const user = setupUser();
      trigger("a").focus();
      await user.keyboard("[ArrowDown][Home][End][ArrowUp]");
      expect(action).not.toHaveBeenCalled();
      expect(item("a").open).toBe(false);

      // Keys from inside a panel are left to the content.
      const input = document.createElement("input");
      panel("a").append(input);
      input.focus();
      await user.keyboard("[ArrowDown]");
      expect(input).toHaveFocus();
    });

    it("a nested Root handles its own triggers; the outer one does not move focus again", async () => {
      render(
        <Accordion.Root data-testid="outer">
          <Accordion.Item value="o1">
            <Accordion.Trigger data-testid="trigger-o1">O1</Accordion.Trigger>
            <Accordion.Panel>
              <Accordion.Root data-testid="inner">
                <Accordion.Item value="i1">
                  <Accordion.Trigger data-testid="trigger-i1">I1</Accordion.Trigger>
                </Accordion.Item>
                <Accordion.Item value="i2">
                  <Accordion.Trigger data-testid="trigger-i2">I2</Accordion.Trigger>
                </Accordion.Item>
              </Accordion.Root>
            </Accordion.Panel>
          </Accordion.Item>
          <Accordion.Item value="o2">
            <Accordion.Trigger data-testid="trigger-o2">O2</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const user = setupUser();
      trigger("i1").focus();
      await user.keyboard("[ArrowDown]");
      expect(trigger("i2")).toHaveFocus();
      await user.keyboard("[ArrowDown]");
      expect(trigger("i1")).toHaveFocus();

      trigger("o1").focus();
      await user.keyboard("[ArrowDown]");
      expect(trigger("o2")).toHaveFocus();
    });
  });

  renderBoth("sync action", (mode) => {
    it("exclusive mode replaces the open item and closes to null", async () => {
      const action = vi.fn<ActionFn>();
      render(<Harness mode={mode} exclusive action={action} />);
      const user = setupUser();
      await user.click(trigger("a"));
      expect(action.mock.calls[0]?.[0]).toBe("a");
      await user.click(trigger("b"));
      expect(action.mock.calls[1]?.[0]).toBe("b");
      expect(item("a").open).toBe(false);
      expect(item("b").open).toBe(true);
      expect(committed()).toBe("b");
      await user.click(trigger("b"));
      expect(action.mock.calls[2]?.[0]).toBeNull();
      expect(item("b").open).toBe(false);
      expect(committed()).toBeNull();
    });

    it("a disabled item never dispatches and the click is default-prevented", async () => {
      const action = vi.fn<ActionFn>();
      render(
        <Harness
          mode={mode}
          action={action}
          items={[{ value: "a" }, { value: "b", disabled: true }]}
        />,
      );
      const user = setupUser();
      await user.click(trigger("b"));
      await act(async () => {
        trigger("b").click();
      });
      expect(action).not.toHaveBeenCalled();
      expect(item("b").open).toBe(false);
      expect(trigger("b")).not.toHaveAttribute("data-open");

      // The guard is on the item, not the whole accordion.
      await user.click(trigger("a"));
      expect(action).toHaveBeenCalledTimes(1);
    });

    it("clicking a form control inside the summary neither toggles nor dispatches", async () => {
      const action = vi.fn<ActionFn>();
      render(
        <Accordion.Root defaultValue={[]} valueChangeAction={action} data-testid="root">
          <Accordion.Item value="a" data-testid="item-a">
            <Accordion.Trigger data-testid="trigger-a">
              A
              <select data-testid="select" aria-label="pick">
                <option>one</option>
              </select>
              <textarea data-testid="textarea" aria-label="notes" />
              <span contentEditable data-testid="editable" suppressContentEditableWarning>
                edit me
              </span>
              <input data-testid="text" aria-label="text" />
              <input type="checkbox" data-testid="checkbox" aria-label="check" />
            </Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const user = setupUser();
      for (const id of ["select", "textarea", "editable", "text", "checkbox"]) {
        await user.click(screen.getByTestId(id));
        await flushToggle();
        expect(item("a").open, id).toBe(false);
        expect(action, id).not.toHaveBeenCalled();
      }
      // Controls with their own activation behaviour keep it.
      expect(screen.getByTestId("checkbox")).toBeChecked();
      void mode;
    });

    it("clicking a link inside the summary neither toggles nor dispatches", async () => {
      const action = vi.fn<ActionFn>();
      render(<Harness mode={mode} action={action} items={[{ value: "a", link: true }]} />);
      const user = setupUser();
      await user.click(screen.getByTestId("link-a"));
      expect(action).not.toHaveBeenCalled();
      expect(item("a").open).toBe(false);
      expect(trigger("a")).not.toHaveAttribute("data-open");
      // The summary itself still works.
      await user.click(trigger("a"));
      expect(action).toHaveBeenCalledTimes(1);
    });
  });

  renderBoth("async action", (mode) => {
    it("clicking again while pending reverts the intent: item no longer pending, Root still is", async () => {
      const deferreds = sequencedDeferreds(2);
      const action = vi.fn<ActionFn>(() => deferreds.next());
      render(<Harness mode={mode} action={action} />);
      const user = setupUser();

      await user.click(trigger("a"));
      await user.click(trigger("a"));
      expect(action.mock.calls.map(([next]) => next)).toEqual([["a"]]);
      expect(trigger("a")).not.toHaveAttribute("data-open");
      expectNotPending(trigger("a"));
      expectPending(root());

      await act(async () => {
        deferreds[0]!.resolve();
        deferreds[1]!.resolve();
      });
      expect(action.mock.calls.map(([next]) => next)).toEqual([["a"], []]);
      expectNotPending(root());
      expect(item("a").open).toBe(false);
    });
  });

  renderBoth("suspending content", (mode) => {
    it("keeps the item closed and pending until lazily mounted content is ready", async () => {
      const suspender = createSuspender();
      render(<Harness mode={mode} suspender={suspender} />);
      const user = setupUser();

      await user.click(trigger("a"));
      expect(trigger("a")).toHaveAttribute("data-open", "");
      expectPending(trigger("a"));
      expectPending(root());
      expect(item("a").open).toBe(false);
      expect(panelOpen("a")).toHaveTextContent("false");
      expect(screen.queryByTestId("fallback")).not.toBeInTheDocument();
      expect(screen.queryByTestId("suspender")).not.toBeInTheDocument();

      await act(async () => {
        suspender.resolve("a-content");
      });
      expect(item("a").open).toBe(true);
      expect(panelOpen("a")).toHaveTextContent("true");
      expect(screen.getByTestId("suspender")).toHaveTextContent("a-content");
      expectNotPending(trigger("a"));
      expectNotPending(root());
      expect(screen.queryByTestId("fallback")).not.toBeInTheDocument();
    });
  });

  describe("function props", () => {
    it("every part receives its documented state (library mode)", async () => {
      const d = deferred();
      const rootClass = vi.fn((s: AccordionRootState) => (s.pending ? "busy" : "idle"));
      const itemClass = vi.fn((s: AccordionItemState) => `item${s.open ? " open" : ""}`);
      const itemStyle = vi.fn((s: AccordionItemState) => ({ opacity: s.pending ? 0.5 : 1 }));
      const triggerChildren = vi.fn((s: AccordionTriggerState) =>
        s.pending ? "Opening" : s.open ? "Close" : "Open",
      );
      const panelClass = vi.fn((s: AccordionPanelState) => (s.open ? "shown" : "hidden"));
      render(
        <Accordion.Root
          defaultValue={[]}
          valueChangeAction={() => d.promise}
          className={rootClass}
          data-testid="root"
        >
          <Accordion.Item value="a" className={itemClass} style={itemStyle} data-testid="item-a">
            <Accordion.Trigger data-testid="trigger-a">{triggerChildren}</Accordion.Trigger>
            <Accordion.Panel className={panelClass} data-testid="panel-a">
              Alpha
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const user = setupUser();

      const idle: AccordionItemState = { value: "a", open: false, pending: false, disabled: false };
      expect(rootClass).toHaveBeenLastCalledWith({ value: [], pending: false, disabled: false });
      expect(itemClass).toHaveBeenLastCalledWith(idle);
      expect(itemStyle).toHaveBeenLastCalledWith(idle);
      expect(triggerChildren).toHaveBeenLastCalledWith(idle);
      expect(panelClass).toHaveBeenLastCalledWith({ value: "a", open: false, disabled: false });
      expect(root()).toHaveClass("idle");
      expect(trigger("a")).toHaveTextContent("Open");
      expect(panel("a")).toHaveClass("hidden");

      await user.click(trigger("a"));
      const inFlight: AccordionItemState = {
        value: "a",
        open: true,
        pending: true,
        disabled: false,
      };
      // `state.value` is optimistic (C-L2).
      expect(rootClass).toHaveBeenLastCalledWith({ value: ["a"], pending: true, disabled: false });
      expect(itemClass).toHaveBeenLastCalledWith(inFlight);
      expect(triggerChildren).toHaveBeenLastCalledWith(inFlight);
      // Panel state is committed: still closed.
      expect(panelClass).toHaveBeenLastCalledWith({ value: "a", open: false, disabled: false });
      expect(root()).toHaveClass("busy");
      expect(item("a")).toHaveClass("item", "open");
      expect(item("a")).toHaveStyle({ opacity: "0.5" });
      expect(trigger("a")).toHaveTextContent("Opening");
      expect(panel("a")).toHaveClass("hidden");

      await act(async () => {
        d.resolve();
      });
      expect(itemClass).toHaveBeenLastCalledWith({ ...idle, open: true });
      expect(panelClass).toHaveBeenLastCalledWith({ value: "a", open: true, disabled: false });
      expect(trigger("a")).toHaveTextContent("Close");
      expect(panel("a")).toHaveClass("shown");
    });

    it("Root `state.value` is the optimistic set in document order, an array in both modes", async () => {
      const multiple = vi.fn((s: AccordionRootState) => s.value.join(","));
      const { unmount } = render(
        <Accordion.Root defaultValue={["c", "a"]} data-testid="root">
          {(s) => (
            <>
              <output data-testid="value">{multiple(s)}</output>
              {["a", "b", "c"].map((v) => (
                <Accordion.Item key={v} value={v}>
                  <Accordion.Trigger data-testid={`trigger-${v}`}>{v}</Accordion.Trigger>
                </Accordion.Item>
              ))}
            </>
          )}
        </Accordion.Root>,
      );
      // `defaultValue` is out of order: the layout effect after the first commit sorts it.
      expect(screen.getByTestId("value")).toHaveTextContent("a,c");
      await setupUser().click(trigger("b"));
      expect(screen.getByTestId("value")).toHaveTextContent("a,b,c");
      unmount();

      const exclusive = vi.fn((s: AccordionRootState) => JSON.stringify(s.value));
      render(
        <Accordion.Root exclusive defaultValue="a" data-testid="root">
          {(s) => (
            <>
              <output data-testid="value">{exclusive(s)}</output>
              {["a", "b"].map((v) => (
                <Accordion.Item key={v} value={v}>
                  <Accordion.Trigger data-testid={`trigger-${v}`}>{v}</Accordion.Trigger>
                </Accordion.Item>
              ))}
            </>
          )}
        </Accordion.Root>,
      );
      expect(screen.getByTestId("value")).toHaveTextContent('["a"]');
      await setupUser().click(trigger("a"));
      expect(screen.getByTestId("value")).toHaveTextContent("[]");
    });

    it("JS-free mode passes `open: false` and `disabled` from the Item or Root (conventions 4.1 rule 3)", () => {
      const rootClass = vi.fn((_s: AccordionRootState) => undefined);
      const itemChildren = vi.fn((s: AccordionItemState) => (
        <>
          <Accordion.Trigger>{String(s.open)}</Accordion.Trigger>
          <Accordion.Panel>{(p) => `${String(p.open)}/${String(p.disabled)}`}</Accordion.Panel>
        </>
      ));
      render(
        <Accordion.Root disabled className={rootClass}>
          <Accordion.Item value="a" data-testid="item-a" defaultOpen>
            {itemChildren}
          </Accordion.Item>
        </Accordion.Root>,
      );
      // `false` even while the browser shows the item open: React holds no value for it.
      expect(item("a").open).toBe(true);
      expect(itemChildren).toHaveBeenLastCalledWith({
        value: "a",
        open: false,
        pending: false,
        disabled: true,
      });
      expect(rootClass).toHaveBeenLastCalledWith({ value: [], pending: false, disabled: true });
      expect(item("a")).toHaveTextContent("false");
      expect(item("a")).toHaveTextContent("false/true");
    });
  });

  describe("render prop", () => {
    function MyDetails({ ref, ...props }: ComponentPropsWithRef<"details">) {
      return <details ref={ref} data-my-details="" {...props} />;
    }

    it("element form on Item and Trigger merges props, forwards refs and keeps dispatching", async () => {
      const action = vi.fn<ActionFn>();
      const itemRef = { current: null as HTMLDetailsElement | null };
      const elementRef = { current: null as HTMLDetailsElement | null };
      const triggerRef = { current: null as HTMLElement | null };
      const order: string[] = [];
      render(
        <Accordion.Root
          defaultValue={[]}
          valueChangeAction={(next, details) => {
            order.push("library");
            action(next, details);
          }}
        >
          <Accordion.Item
            value="a"
            ref={itemRef}
            className="card"
            style={{ opacity: 0.5, color: "blue" }}
            data-testid="item-a"
            render={<MyDetails ref={elementRef} className="x" style={{ color: "red" }} />}
          >
            <Accordion.Trigger
              ref={triggerRef}
              data-testid="trigger-a"
              render={<summary className="y" onClick={() => order.push("element")} />}
            >
              A
            </Accordion.Trigger>
            <Accordion.Panel render={<section />} data-testid="panel-a">
              Alpha
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const user = setupUser();

      expect(item("a")).toHaveAttribute("data-my-details", "");
      expect(item("a")).toHaveClass("card", "x");
      expect(item("a")).toHaveStyle({ color: "rgb(255, 0, 0)", opacity: "0.5" });
      expect(itemRef.current).toBe(item("a"));
      expect(elementRef.current).toBe(item("a"));
      expect(trigger("a")).toHaveClass("y");
      expect(triggerRef.current).toBe(trigger("a"));
      expect(panel("a").tagName).toBe("SECTION");

      await user.click(trigger("a"));
      expect(order).toEqual(["element", "library"]);
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]?.[0]).toEqual(["a"]);
      expect(item("a").open).toBe(true);
      expect(trigger("a")).toHaveAttribute("data-open", "");
    });

    it("element form: library-controlled keys are owned, pass-through props lose to the element", async () => {
      render(
        <Accordion.Root defaultValue={["a"]}>
          <Accordion.Item
            value="a"
            aria-label="part"
            data-testid="item-a"
            render={<details data-open="nope" data-pending="nope" name="g" aria-label="element" />}
          >
            <Accordion.Trigger
              data-testid="trigger-a"
              render={<summary data-open="nope" aria-disabled="false" />}
            >
              A
            </Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const user = setupUser();
      expect(item("a")).toHaveAttribute("data-open", "");
      expect(item("a")).not.toHaveAttribute("data-pending");
      // A second writer of `open` (the platform's `name` group) is removed in library mode.
      expect(item("a")).not.toHaveAttribute("name");
      expect(item("a")).toHaveAttribute("aria-label", "element");
      expect(trigger("a")).toHaveAttribute("data-open", "");
      expect(trigger("a")).not.toHaveAttribute("aria-disabled");
      // The element cannot take `open` away from the library either.
      await user.click(trigger("a"));
      expect(item("a").open).toBe(false);
      // Owned key: once closed the attribute is absent, whatever the element says.
      expect(trigger("a")).not.toHaveAttribute("data-open");
    });

    it("element form in JS-free mode keeps the element's own onToggle and onClick", async () => {
      const onToggle = vi.fn();
      const onClick = vi.fn();
      render(
        <Accordion.Root>
          <Accordion.Item value="a" data-testid="item-a" render={<details onToggle={onToggle} />}>
            <Accordion.Trigger data-testid="trigger-a" render={<summary onClick={onClick} />}>
              A
            </Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const user = setupUser();
      await user.click(trigger("a"));
      await flushToggle();
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onToggle).toHaveBeenCalledTimes(1);
      expect(item("a").open).toBe(true);
    });

    it("function form receives (props, state)", async () => {
      const d = deferred();
      const renderTrigger = vi.fn(
        (props: ComponentPropsWithRef<"summary">, state: AccordionTriggerState) => (
          <summary {...props} aria-busy={state.pending || undefined}>
            {state.open ? "On" : "Off"}
          </summary>
        ),
      );
      render(
        <Accordion.Root defaultValue={[]} valueChangeAction={() => d.promise}>
          <Accordion.Item value="a" data-testid="item-a">
            <Accordion.Trigger data-testid="trigger-a" render={renderTrigger} />
          </Accordion.Item>
        </Accordion.Root>,
      );
      const user = setupUser();
      expect(trigger("a")).toHaveTextContent("Off");
      expect(renderTrigger).toHaveBeenLastCalledWith(
        expect.objectContaining({ "data-testid": "trigger-a" }),
        { value: "a", open: false, pending: false, disabled: false },
      );

      await user.click(trigger("a"));
      expect(trigger("a")).toHaveTextContent("On");
      expect(trigger("a")).toHaveAttribute("aria-busy", "true");
      expectPending(trigger("a"));
      await act(async () => {
        d.resolve();
      });
      expect(trigger("a")).not.toHaveAttribute("aria-busy");
      expect(item("a").open).toBe(true);
    });

    it("warns in development when the mounted element is not <details> / <summary>", () => {
      const consoleError = silenceErrors();
      render(
        <Accordion.Root>
          <Accordion.Item value="a" render={<div />}>
            <Accordion.Trigger render={<button type="button" />}>A</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const messages = consoleError.mock.calls.map((c) => String(c[0]));
      expect(messages.some((m) => /Accordion\.Item: expected to render a <details>/.test(m))).toBe(
        true,
      );
      expect(
        messages.some((m) => /Accordion\.Trigger: expected to render a <summary>/.test(m)),
      ).toBe(true);
    });
  });

  describe("controlled edge cases", () => {
    it("rebases the optimistic set when `value` changes externally while pending", async () => {
      const d = deferred();
      function Parent() {
        const [value, setValue] = useState<string[]>([]);
        return (
          <>
            <Accordion.Root value={value} valueChangeAction={() => d.promise} data-testid="root">
              <Accordion.Item value="a" data-testid="item-a">
                <Accordion.Trigger data-testid="trigger-a">A</Accordion.Trigger>
              </Accordion.Item>
              <Accordion.Item value="b" data-testid="item-b">
                <Accordion.Trigger data-testid="trigger-b">B</Accordion.Trigger>
              </Accordion.Item>
            </Accordion.Root>
            <button type="button" data-testid="external" onClick={() => setValue(["b"])}>
              open b
            </button>
          </>
        );
      }
      render(<Parent />);
      const user = setupUser();
      await user.click(trigger("a"));
      expect(trigger("a")).toHaveAttribute("data-open", "");
      await user.click(screen.getByTestId("external"));
      // The pending patch "open a" re-applies on top of the new committed set {b}.
      expect(trigger("a")).toHaveAttribute("data-open", "");
      expect(trigger("b")).toHaveAttribute("data-open", "");
      expect(item("b").open).toBe(true);
      expect(item("a").open).toBe(false);
      await act(async () => {
        d.resolve();
      });
      expect(trigger("a")).not.toHaveAttribute("data-open");
      expect(item("b").open).toBe(true);
      expectNotPending(root());
    });
  });

  describe("platform path (design 2.3): the browser opens a <details> itself", () => {
    it("dispatches with reason 'platform' and the `toggle` event; uncontrolled commits it", async () => {
      const action = vi.fn<ActionFn>();
      render(<Harness mode="uncontrolled" action={action} />);

      act(() => {
        item("b").setAttribute("open", "");
      });
      expect(action).not.toHaveBeenCalled(); // `toggle` is a queued task
      await flushToggle();
      expect(action).toHaveBeenCalledTimes(1);
      const [next, details] = action.mock.calls[0]!;
      expect(next).toEqual(["b"]);
      expect(details.reason).toBe("platform");
      expect(details.added).toEqual(["b"]);
      expect(details.removed).toEqual([]);
      expect(details.event?.type).toBe("toggle");
      expect(item("b").open).toBe(true);
      expect(trigger("b")).toHaveAttribute("data-open", "");
      expect(committed()).toEqual(["b"]);
      expectNotPending(root());

      // The commit echoing back through `toggle` does not dispatch again.
      await flushToggle();
      expect(action).toHaveBeenCalledTimes(1);
    });

    it("keeps the revealed content visible while pending, then re-closes it when the parent ignores it", async () => {
      const d = deferred();
      const action = vi.fn<ActionFn>(() => d.promise);
      render(
        <Accordion.Root value={[]} valueChangeAction={action} data-testid="root">
          <Accordion.Item value="a" data-testid="item-a">
            <Accordion.Trigger data-testid="trigger-a">A</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );

      act(() => {
        item("a").setAttribute("open", "");
      });
      await flushToggle();
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]?.[1].reason).toBe("platform");
      expectPending(root());
      expectPending(trigger("a"));
      expect(trigger("a")).toHaveAttribute("data-open", "");
      expect(item("a").open).toBe(true); // what the user searched for stays visible

      await act(async () => {
        d.resolve();
      });
      expect(item("a").open).toBe(false); // committed state re-applied after settle
      expect(trigger("a")).not.toHaveAttribute("data-open");
      expectNotPending(root());
      await flushToggle();
      expect(action).toHaveBeenCalledTimes(1);
    });

    it("exclusive, parent accepts: the toggled item wins over an already-open one (walkthrough 9.6)", async () => {
      const action = vi.fn<ActionFn>();
      function Parent() {
        const [value, setValue] = useState<string | null>("a");
        return (
          <Accordion.Root
            exclusive
            value={value}
            valueChangeAction={(next, details) => {
              action(next, details);
              setValue(next);
            }}
            data-testid="root"
          >
            <Accordion.Item value="a" data-testid="item-a">
              <Accordion.Trigger data-testid="trigger-a">A</Accordion.Trigger>
            </Accordion.Item>
            <Accordion.Item value="b" data-testid="item-b">
              <Accordion.Trigger data-testid="trigger-b">B</Accordion.Trigger>
            </Accordion.Item>
          </Accordion.Root>
        );
      }
      render(<Parent />);
      expect(item("a").open).toBe(true);

      act(() => {
        item("b").setAttribute("open", "");
      });
      await flushToggle();
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]?.[0]).toBe("b");
      // The item the reveal closed implicitly is reported (conventions 2.2).
      expect(action.mock.calls[0]?.[1]).toMatchObject({
        reason: "platform",
        added: ["b"],
        removed: ["a"],
      });
      expect(item("a").open).toBe(false);
      expect(item("b").open).toBe(true);
      await flushToggle(); // A's close echoes back; no new dispatch
      expect(action).toHaveBeenCalledTimes(1);
    });

    it("a platform close dispatches too", async () => {
      const action = vi.fn<ActionFn>();
      render(<Harness mode="uncontrolled" initial={["a", "b"]} action={action} />);
      act(() => {
        item("a").removeAttribute("open");
      });
      await flushToggle();
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]?.[0]).toEqual(["b"]);
      expect(action.mock.calls[0]?.[1]).toMatchObject({
        reason: "platform",
        added: [],
        removed: ["a"],
      });
      expect(committed()).toEqual(["b"]);
    });

    renderBoth("platform/user race", (mode) => {
      it("multiple: a platform open while a click is pending keeps both intents", async () => {
        const d = deferred();
        const action = vi.fn<ActionFn>(() => d.promise);
        render(<Harness mode={mode} action={action} />);
        const user = setupUser();

        await user.click(trigger("a"));
        expectPending(trigger("a"));
        act(() => {
          item("b").setAttribute("open", "");
        });
        await flushToggle();
        expect(action).toHaveBeenCalledOnce();
        expect(trigger("a")).toHaveAttribute("data-open", "");
        expect(trigger("b")).toHaveAttribute("data-open", "");

        await act(async () => {
          d.resolve();
        });
        expect(action.mock.calls.map(([next, details]) => [next, details.reason])).toEqual([
          [["a"], "activate"],
          [["a", "b"], "platform"],
        ]);
        expect(item("a").open).toBe(true);
        expect(item("b").open).toBe(true);
        expect(committed()).toEqual(["a", "b"]);
        expectNotPending(root());
      });

      it("exclusive: the platform-opened item wins over the pending click", async () => {
        const d = deferred();
        const action = vi.fn<ActionFn>(() => d.promise);
        render(<Harness mode={mode} exclusive action={action} />);
        const user = setupUser();

        await user.click(trigger("a"));
        act(() => {
          item("b").setAttribute("open", "");
        });
        await flushToggle();
        expect(action.mock.calls.map(([next]) => next)).toEqual(["a"]);
        expect(trigger("a")).not.toHaveAttribute("data-open");
        expect(trigger("b")).toHaveAttribute("data-open", "");

        await act(async () => {
          d.resolve();
        });
        expect(action.mock.calls.map(([next]) => next)).toEqual(["a", "b"]);
        expect(item("a").open).toBe(false);
        expect(item("b").open).toBe(true);
        expect(committed()).toBe("b");
      });
    });

    describe("the known value tells the library's own write from the browser's (#175)", () => {
      it("a re-open while a close is pending is dispatched, although the DOM is back at committed", async () => {
        const d = deferred();
        const action = vi.fn<ActionFn>(() => d.promise);
        render(<Harness mode="uncontrolled" initial={["a"]} action={action} />);
        await setupUser().click(trigger("a"));
        expect(item("a").open).toBe(true); // committed: still open
        // A script closes it (equal to the intended value: nothing to dispatch) ...
        act(() => {
          item("a").removeAttribute("open");
        });
        await flushToggle();
        expect(action).toHaveBeenCalledTimes(1);
        // ... and find-in-page re-opens it in a later task.
        act(() => {
          item("a").setAttribute("open", "");
        });
        await flushToggle();
        expect(action).toHaveBeenCalledTimes(1); // waits for its turn (conventions 2.5)
        expect(trigger("a")).toHaveAttribute("data-open", "");

        await act(async () => {
          d.resolve();
        });
        await flushToggle();
        expect(item("a").open).toBe(true); // the revealed content stays
        expect(committed()).toEqual(["a"]);
        expect(action.mock.calls.map(([next, details]) => [next, details.reason])).toEqual([
          [[], "activate"],
          [["a"], "platform"],
        ]);
        expectNotPending(root());
      });

      it("the mirror: a platform close while an open is pending is dispatched", async () => {
        const d = deferred();
        const action = vi.fn<ActionFn>(() => d.promise);
        render(<Harness mode="uncontrolled" action={action} />);
        await setupUser().click(trigger("a"));
        expect(item("a").open).toBe(false); // committed: still closed
        act(() => {
          item("a").setAttribute("open", "");
        });
        await flushToggle();
        expect(action).toHaveBeenCalledTimes(1);
        act(() => {
          item("a").removeAttribute("open");
        });
        await flushToggle();
        expect(action).toHaveBeenCalledTimes(1); // waits for its turn (conventions 2.5)

        await act(async () => {
          d.resolve();
        });
        await flushToggle();
        expect(item("a").open).toBe(false);
        expect(committed()).toEqual([]);
        expect(action.mock.calls.map(([next, details]) => [next, details.reason])).toEqual([
          [["a"], "activate"],
          [[], "platform"],
        ]);
      });

      it("a click between a commit and that commit's `toggle` stands: the echo is not dispatched", async () => {
        const d = deferred();
        const action = vi.fn<ActionFn>(() => d.promise);
        render(<Harness mode="uncontrolled" action={action} />);
        await setupUser().click(trigger("a"));
        const second = deferred();
        const details = item("a");
        const toggles = vi.fn();
        details.addEventListener("toggle", toggles);
        // The click runs right after React writes `open` (a microtask of the commit's task), so
        // the commit's `toggle` task is still queued: the click changes the intended value first.
        let openAtClick: boolean | undefined;
        let togglesAtClick = -1;
        const observer = new MutationObserver(() => {
          observer.disconnect();
          openAtClick = details.open;
          togglesAtClick = toggles.mock.calls.length;
          // The click's own action stays pending, so the DOM is still open when the commit's
          // `toggle` arrives: only the known value tells it from a platform change.
          action.mockImplementation(() => second.promise);
          fireEvent.click(trigger("a"));
        });
        observer.observe(details, { attributeFilter: ["open"] });

        await act(async () => {
          d.resolve();
        });
        expect(openAtClick).toBe(true); // committed and written by React
        expect(togglesAtClick).toBe(0); // its `toggle` was not delivered yet
        await flushToggle();
        expect(toggles).toHaveBeenCalled();
        expect(action.mock.calls.map(([next, details]) => [next, details.reason])).toEqual([
          [["a"], "activate"],
          [[], "activate"],
        ]);
        // The echo of `open` was not dispatched as a platform re-open; the DOM is still open.
        expect(details.open).toBe(true);
        await act(async () => {
          second.resolve();
        });
        await flushToggle();
        expect(action).toHaveBeenCalledTimes(2);
        expect(item("a").open).toBe(false);
        expect(committed()).toEqual([]);
      });
    });

    it("a disabled item is re-closed without dispatching", async () => {
      const action = vi.fn<ActionFn>();
      render(
        <Harness mode="uncontrolled" action={action} items={[{ value: "a", disabled: true }]} />,
      );
      act(() => {
        item("a").setAttribute("open", "");
      });
      await flushToggle();
      expect(action).not.toHaveBeenCalled();
      expect(item("a").open).toBe(false);
      expect(trigger("a")).not.toHaveAttribute("data-open");
    });

    it("JS-free mode: a platform open is simply the browser's business", async () => {
      const consoleError = silenceErrors();
      render(
        <Accordion.Root>
          <Accordion.Item value="a" data-testid="item-a">
            <Accordion.Trigger>A</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      act(() => {
        item("a").setAttribute("open", "");
      });
      await flushToggle();
      expect(item("a").open).toBe(true);
      expect(consoleError).not.toHaveBeenCalled();
    });
  });

  describe("hydration: clicks before hydration (design 2.3)", () => {
    /** Server-renders `ui`, "clicks" the given items before hydration, then hydrates. */
    const hydrate = (ui: ReactNode, preOpen: readonly string[]) =>
      hydrateFromServer(ui, {
        mutate: async (container) => {
          for (const v of preOpen) {
            container.querySelector(`[data-testid="item-${v}"]`)!.setAttribute("open", "");
          }
          // The clicks' `toggle` events fire long before hydration in a browser; let jsdom's
          // queued ones go by too, so they are not mistaken for new platform events after
          // hydration.
          await new Promise((resolve) => setImmediate(resolve));
        },
        flush: null,
      });

    renderBoth("library mode", (mode) => {
      it("reconciles every pre-opened item in ONE dispatch with reason 'platform' and no event", async () => {
        const consoleError = silenceErrors();
        const action = vi.fn<ActionFn>();
        await act(async () => {
          await hydrate(<Harness mode={mode} action={action} />, ["a", "b"]);
        });
        expect(action).toHaveBeenCalledTimes(1);
        const [next, details] = action.mock.calls[0]!;
        expect(next).toEqual(["a", "b"]);
        expect(details.reason).toBe("platform");
        expect(details.event).toBeUndefined();
        // The diff lists every item that changed (conventions 2.2).
        expect(details.added).toEqual(["a", "b"]);
        expect(details.removed).toEqual([]);
        expect(item("a").open).toBe(true);
        expect(item("b").open).toBe(true);
        expect(item("c").open).toBe(false);
        expect(committed()).toEqual(["a", "b"]);
        expectNotPending(root());
        // No hydration-mismatch warning: `suppressHydrationWarning` covers the `open` attribute.
        expect(consoleError).not.toHaveBeenCalled();
      });
    });

    // #153: the mount dispatch is adopted whole (the `whole` dispatch option), not replayed as the
    // one item its details name: as a patch, "a closed" would commit nothing open and lose b.
    it("uncontrolled: a close and an open before hydration commit as one whole value", async () => {
      silenceErrors();
      const action = vi.fn<ActionFn>();
      await act(async () => {
        await hydrateFromServer(<Harness mode="uncontrolled" initial={["a"]} action={action} />, {
          mutate: async (container) => {
            container.querySelector('[data-testid="item-a"]')!.removeAttribute("open");
            container.querySelector('[data-testid="item-b"]')!.setAttribute("open", "");
            await new Promise((resolve) => setImmediate(resolve));
          },
          flush: null,
        });
      });
      expect(action).toHaveBeenCalledTimes(1);
      const [next, details] = action.mock.calls[0]!;
      expect(next).toEqual(["b"]);
      expect(details.added).toEqual(["b"]);
      expect(details.removed).toEqual(["a"]);
      expect(item("a").open).toBe(false);
      expect(item("b").open).toBe(true);
      expect(trigger("b")).toHaveAttribute("data-open");
      expect(trigger("a")).not.toHaveAttribute("data-open");
      expectNotPending(root());
    });

    it("exclusive: the first pre-opened item in document order wins", async () => {
      silenceErrors();
      const action = vi.fn<ActionFn>();
      await act(async () => {
        await hydrate(<Harness mode="uncontrolled" exclusive action={action} />, ["b", "c"]);
      });
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]?.[0]).toBe("b");
      expect(item("b").open).toBe(true);
      expect(item("c").open).toBe(false);
    });

    it("a pre-opened disabled item is put back without dispatching", async () => {
      silenceErrors();
      const action = vi.fn<ActionFn>();
      await act(async () => {
        await hydrate(
          <Harness mode="uncontrolled" action={action} items={[{ value: "a", disabled: true }]} />,
          ["a"],
        );
      });
      expect(action).not.toHaveBeenCalled();
      expect(item("a").open).toBe(false);
    });

    it("JS-free mode: the browser's state stays and nothing warns", async () => {
      const consoleError = silenceErrors();
      const ui = (
        <Accordion.Root exclusive>
          <Accordion.Item value="a" data-testid="item-a">
            <Accordion.Trigger data-testid="trigger-a">A</Accordion.Trigger>
          </Accordion.Item>
          <Accordion.Item value="b" data-testid="item-b">
            <Accordion.Trigger data-testid="trigger-b">B</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>
      );
      await act(async () => {
        await hydrate(ui, ["b"]);
      });
      await flushToggle();
      expect(item("b").open).toBe(true);
      expect(item("a").open).toBe(false);
      expect(item("b")).not.toHaveAttribute("data-open");
      expect(consoleError).not.toHaveBeenCalled();
    });

    it("StrictMode: a pre-opened item stays open through the double effect run and a slow accept", async () => {
      silenceErrors();
      const d = deferred();
      const action = vi.fn<ActionFn>(() => d.promise);
      function Parent() {
        const [value, setValue] = useState<string[]>([]);
        return (
          <Accordion.Root
            value={value}
            valueChangeAction={async (next, details) => {
              await action(next, details);
              startTransition(() => setValue(next));
            }}
            data-testid="root"
          >
            <Accordion.Item value="a" data-testid="item-a">
              <Accordion.Trigger data-testid="trigger-a">A</Accordion.Trigger>
            </Accordion.Item>
          </Accordion.Root>
        );
      }
      const flips: boolean[] = [];
      await act(async () => {
        const { container } = await hydrate(
          <StrictMode>
            <Parent />
          </StrictMode>,
          ["a"],
        );
        new MutationObserver(() => {
          flips.push(container.querySelector("details")!.open);
        }).observe(container.querySelector("details")!, { attributeFilter: ["open"] });
      });
      expect(action).toHaveBeenCalledTimes(1);
      expect(item("a").open).toBe(true);
      expectPending(root());
      await act(async () => {
        d.resolve();
      });
      expect(item("a").open).toBe(true);
      expectNotPending(root());
      // The attribute never flipped off: no dev-only flash.
      expect(flips.every(Boolean)).toBe(true);
    });
  });

  // #150 review: exclusive mode is single-valued, so the latest resolved dispatch commits its
  // `next`; the item the user moved away from never comes back.
  describe("exclusive: a rejected open, then a resolved close (uncontrolled)", () => {
    it("ends with nothing open", async () => {
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const ds = sequencedDeferreds(2);
      const action = vi.fn<ActionFn>(() => ds.next());
      const errors = errorProbe();
      render(<Harness mode="uncontrolled" exclusive initial="a" action={action} errors={errors} />);
      const user = setupUser();
      await user.click(trigger("b"));
      await user.click(trigger("b"));
      const err = new Error("open b failed");
      await act(async () => ds[0]!.reject(err));
      expect(action.mock.calls.map(([next]) => next)).toEqual(["b", null]);
      await act(async () => ds[1]!.resolve());
      expectReported(errors, err);
      for (const v of ["a", "b", "c"]) {
        expectOpenAttr(item(v), false);
        expect(trigger(v)).not.toHaveAttribute("data-open");
      }
      expectNotPending(root());
    });
  });

  describe("multiple-mode value order", () => {
    it("lists open items in document order, not in the order they were opened", async () => {
      const action = vi.fn<ActionFn>();
      render(<Harness mode="uncontrolled" action={action} />);
      const user = setupUser();
      await user.click(trigger("c"));
      await user.click(trigger("a"));
      await user.click(trigger("b"));
      expect(action.mock.calls.map(([next]) => next)).toEqual([["c"], ["a", "c"], ["a", "b", "c"]]);
      expect(committed()).toEqual(["a", "b", "c"]);
    });

    // #157: document order, not the order the Items registered (mounted).
    it("an Item inserted between existing ones sorts by its place in the document", async () => {
      const action = vi.fn<ActionFn>();
      const { rerender } = render(
        <Harness mode="uncontrolled" action={action} items={[{ value: "a" }, { value: "c" }]} />,
      );
      rerender(<Harness mode="uncontrolled" action={action} />);
      const user = setupUser();
      await user.click(trigger("c"));
      await user.click(trigger("b"));
      await user.click(trigger("a"));
      expect(action.mock.calls.map(([next]) => next)).toEqual([["c"], ["b", "c"], ["a", "b", "c"]]);
      expect(committed()).toEqual(["a", "b", "c"]);
    });

    it("an Item that mounts late behind a Suspense boundary sorts by document order", async () => {
      const suspender = createSuspender();
      const action = vi.fn<(next: string[]) => void>();
      render(
        <Accordion.Root defaultValue={[]} valueChangeAction={action}>
          <Suspense fallback={null}>
            <suspender.Suspender value="late" />
            <Accordion.Item value="a">
              <Accordion.Trigger data-testid="trigger-a">A</Accordion.Trigger>
            </Accordion.Item>
          </Suspense>
          <Accordion.Item value="b">
            <Accordion.Trigger data-testid="trigger-b">B</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const user = setupUser();
      await user.click(trigger("b"));
      await act(async () => {
        suspender.resolve("late");
      });
      await user.click(trigger("a"));
      expect(action.mock.calls.map(([next]) => next)).toEqual([["b"], ["a", "b"]]);
    });
  });

  describe("dev warnings", () => {
    it("warns once when the mode changes after mount", () => {
      const consoleError = silenceErrors();
      const { rerender } = render(
        <Accordion.Root>
          <Accordion.Item value="a">
            <Accordion.Trigger>A</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      expect(consoleError).not.toHaveBeenCalled();
      rerender(
        <Accordion.Root defaultValue={[]}>
          <Accordion.Item value="a">
            <Accordion.Trigger>A</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      rerender(
        <Accordion.Root defaultValue={["a"]}>
          <Accordion.Item value="a">
            <Accordion.Trigger>A</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      expect(consoleError).toHaveBeenCalledTimes(1);
      expect(consoleError.mock.calls[0]?.[0]).toMatch(/mode changed after mount/);
    });

    // #153: like ToggleGroup, the exclusive/multiple mode is fixed at mount.
    it("JS-free: `name` keeps its mount-time presence when `exclusive` changes", () => {
      const consoleError = silenceErrors();
      const ui = (exclusive: boolean) => (
        <Accordion.Root {...(exclusive ? { exclusive: true as const } : {})}>
          <Accordion.Item value="a" data-testid="item-a">
            <Accordion.Trigger>A</Accordion.Trigger>
          </Accordion.Item>
          <Accordion.Item value="b" data-testid="item-b">
            <Accordion.Trigger>B</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>
      );
      const { rerender, unmount } = render(ui(true));
      const name = item("a").getAttribute("name");
      expect(name).toBeTruthy();
      rerender(ui(false));
      expect(item("a")).toHaveAttribute("name", name!);
      expect(item("b")).toHaveAttribute("name", name!);
      expect(consoleError.mock.calls[0]?.[0]).toMatch(/`exclusive` changed after mount/);
      unmount();
      consoleError.mockClear();
      const multiple = render(ui(false));
      multiple.rerender(ui(true));
      expect(item("a")).not.toHaveAttribute("name");
      expect(item("b")).not.toHaveAttribute("name");
      expect(consoleError).toHaveBeenCalledTimes(1);
    });

    it("warns when `exclusive` changes after mount and keeps the mounted mode", async () => {
      const consoleError = silenceErrors();
      const action = vi.fn<ActionFn>();
      const ui = (exclusive: boolean) => (
        <Accordion.Root
          // A mode switch the types forbid on purpose: the value shape follows `exclusive`.
          {...({
            exclusive,
            defaultValue: [],
            valueChangeAction: action,
          } as unknown as ComponentPropsWithRef<typeof Accordion.Root>)}
          data-testid="root"
        >
          {DEFAULT_ITEMS.map(({ value }) => (
            <Accordion.Item key={value} value={value} data-testid={`item-${value}`}>
              <Accordion.Trigger data-testid={`trigger-${value}`}>{value}</Accordion.Trigger>
            </Accordion.Item>
          ))}
        </Accordion.Root>
      );
      const { rerender } = render(ui(false));
      expect(consoleError).not.toHaveBeenCalled();
      rerender(ui(true));
      expect(consoleError).toHaveBeenCalledTimes(1);
      expect(consoleError.mock.calls[0]?.[0]).toMatch(/`exclusive` changed after mount/);
      const user = setupUser();
      await user.click(trigger("a"));
      await user.click(trigger("b"));
      // Still multiple: arrays, and both stay open.
      expect(action.mock.calls.map(([next]) => next)).toEqual([["a"], ["a", "b"]]);
      expect(item("a").open).toBe(true);
      expect(item("b").open).toBe(true);
      expect(consoleError).toHaveBeenCalledTimes(1);
    });

    it("does not warn in normal use of either mode", async () => {
      const consoleError = silenceErrors();
      const { unmount } = render(<Harness mode="uncontrolled" />);
      const user = setupUser();
      await user.click(trigger("a"));
      await flushToggle();
      unmount();
      render(
        <Accordion.Root exclusive>
          <Accordion.Item value="a" defaultOpen data-testid="item-a">
            <Accordion.Trigger data-testid="trigger-a">A</Accordion.Trigger>
            <Accordion.Panel>Alpha</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );
      await user.click(trigger("a"));
      await flushToggle();
      expect(consoleError).not.toHaveBeenCalled();
    });

    it("Trigger and Panel outside an Item throw", () => {
      silenceErrors();
      expect(() => render(<Accordion.Trigger>A</Accordion.Trigger>)).toThrow(
        /must be rendered inside an Accordion\.Item/,
      );
      expect(() => render(<Accordion.Panel>A</Accordion.Panel>)).toThrow(
        /must be rendered inside an Accordion\.Item/,
      );
    });
  });

  describe("transition prop (smoke)", () => {
    it("warns on each part that has it in JS-free mode", () => {
      const consoleError = silenceErrors();
      const consoleWarn = silenceWarnings();
      render(
        <Accordion.Root>
          <Accordion.Item value="a" transition="fsui-grow">
            <Accordion.Trigger>A</Accordion.Trigger>
            <Accordion.Panel transition="fsui-grow">Alpha</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );
      // Advice (conventions 9.5): warnings, not errors.
      expect(consoleError).not.toHaveBeenCalled();
      const messages = consoleWarn.mock.calls.map((c) => String(c[0]));
      expect(messages).toHaveLength(2);
      expect(messages.join("\n")).toMatch(/Accordion\.Item: `transition` has no effect/);
      expect(messages.join("\n")).toMatch(/Accordion\.Panel: `transition` has no effect/);
      // Both say how to select library mode (#244).
      for (const message of messages) {
        expect(message).toContain("To select library mode, pass `defaultValue={[]}`");
      }
    });

    it("the Trigger has no transition prop (conventions 5.1: all optimistic)", () => {
      render(
        <Accordion.Root defaultValue={[]}>
          <Accordion.Item value="a">
            {/* @ts-expect-error Everything a Trigger renders is optimistic: no `transition`. */}
            <Accordion.Trigger transition="fsui-grow">A</Accordion.Trigger>
          </Accordion.Item>
        </Accordion.Root>,
      );
      expect(screen.getByText("A")).toBeInTheDocument();
    });
  });

  describe("experimental_interpolateSize", () => {
    it("adds `interpolate-size: allow-keywords` to the Root style; the consumer's style wins", () => {
      let seen: ComponentPropsWithRef<"div">["style"];
      render(
        <Accordion.Root
          experimental_interpolateSize
          style={{ color: "red" }}
          render={(props) => {
            seen = props.style;
            return <div {...props} />;
          }}
        />,
      );
      expect(seen).toEqual({ interpolateSize: "allow-keywords", color: "red" });

      render(
        <Accordion.Root
          experimental_interpolateSize
          style={{ interpolateSize: "numeric-only" }}
          render={(props) => {
            seen = props.style;
            return <div {...props} />;
          }}
        />,
      );
      expect(seen).toEqual({ interpolateSize: "numeric-only" });
    });

    it("adds nothing when off", () => {
      render(<Accordion.Root data-testid="root" />);
      expect(root()).not.toHaveAttribute("style");
    });
  });

  describe("standalone Item (no Root)", () => {
    it("is a JS-free disclosure and unmounts cleanly", async () => {
      const consoleError = silenceErrors();
      const { unmount } = render(
        <Accordion.Item value="solo" data-testid="item-solo">
          <Accordion.Trigger data-testid="trigger-solo">Solo</Accordion.Trigger>
          <Accordion.Panel data-testid="panel-solo">{({ open }) => String(open)}</Accordion.Panel>
        </Accordion.Item>,
      );
      const user = setupUser();
      expect(item("solo").open).toBe(false);
      expect(panel("solo")).toHaveTextContent("false");
      await user.click(trigger("solo"));
      await flushToggle();
      expect(item("solo").open).toBe(true);
      expect(item("solo")).not.toHaveAttribute("data-open");
      unmount();
      expect(consoleError).not.toHaveBeenCalled();
    });
  });

  describe("refs", () => {
    it("attaches consumer refs on every part; callback refs may return a cleanup", () => {
      const cleanup = vi.fn();
      const itemRef = vi.fn((_node: HTMLDetailsElement) => cleanup);
      const rootRef = { current: null as HTMLDivElement | null };
      const triggerRef = { current: null as HTMLElement | null };
      const panelRef = { current: null as HTMLDivElement | null };
      const { unmount } = render(
        <Accordion.Root ref={rootRef}>
          <Accordion.Item value="a" ref={itemRef} data-testid="item-a">
            <Accordion.Trigger ref={triggerRef}>A</Accordion.Trigger>
            <Accordion.Panel ref={panelRef}>Alpha</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );
      expect(rootRef.current?.tagName).toBe("DIV");
      expect(itemRef).toHaveBeenCalledWith(item("a"));
      expect(triggerRef.current?.tagName).toBe("SUMMARY");
      expect(panelRef.current?.tagName).toBe("DIV");
      unmount();
      expect(cleanup).toHaveBeenCalledTimes(1);
      expect(rootRef.current).toBeNull();
      expect(triggerRef.current).toBeNull();
    });
  });
});

describeStrictStyle([
  {
    name: "Accordion.Root with experimental_interpolateSize",
    ui: (
      <Accordion.Root data-testid="root" experimental_interpolateSize>
        <Accordion.Item value="a">
          <Accordion.Trigger>A</Accordion.Trigger>
          <Accordion.Panel>Panel</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>
    ),
    select: (r) => r.querySelector("[data-testid=root]"),
    tokens: "interpolate-size",
  },
]);
