// NumberField tests (jsdom), mapped to design/components/number-field.md section 14.1. jsdom has
// full ICU and native constraint validation for `type="number"`, no `:user-invalid` (the Field's
// fallback), no `ariaNotify` (a stub covers that branch; without it nothing is announced), no
// layout. Pointer capture is polyfilled; the hold uses fake timers.
//
// "both" rows run over three wrappers: uncontrolled, a controlled parent that adopts every step,
// and a controlled "update on commit success" parent.
//
// Covered by `number-field.browser.test.tsx` instead: real keys and caret, the native report on
// the visible input, a real wheel and page scroll, a real hold with focus staying put, the
// accessibility tree, `startViewTransition` never called.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, useActionState, useState } from "react";
import type { ComponentPropsWithRef, ReactElement, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CommitFixture,
  describeCommitAction,
  eachCommitMode,
} from "../__tests__/commit-action-suite.js";
import type { CommitFixtureProps } from "../__tests__/commit-action-suite.js";
import {
  blur,
  dec,
  hidden,
  inc,
  input,
  key,
  numberFieldDriver,
  Parts,
  pointer,
  press,
  root,
  typeText,
} from "../__tests__/drivers/number-field.js";
import {
  deferred,
  expectNotPending,
  expectPending,
  setupUser,
  PlainButton,
  flushMicrotasks,
  flushTasks,
  hydrateFromServer,
  silenceErrors,
  silenceWarnings,
} from "../__tests__/helpers.js";
import { capturedPointers } from "../__tests__/pointer-capture-shim.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { isEscapeRequest } from "../internal/escape-key.js";
import { unrelatedAction } from "../__tests__/unrelated-action.js";
import type { Rejectable } from "../internal/types.js";
import { NumberField } from "./index.js";
import { describeStrictStyle } from "../__tests__/strict-style-suite.js";
import type {
  NumberFieldButtonState,
  NumberFieldRootProps,
  NumberFieldState,
  NumberFieldValueChangeDetails,
  NumberFieldValueCommitDetails,
} from "./index.js";

type Fn = (next: number | null, details: NumberFieldValueChangeDetails) => unknown;

afterEach(() => {
  vi.useRealTimers();
  document.documentElement.lang = "";
});

// --- Helpers -------------------------------------------------------------------------------------

type FixtureProps = Omit<
  CommitFixtureProps<
    number | null,
    NumberFieldValueChangeDetails,
    NumberFieldValueChangeDetails,
    NumberFieldRootProps
  >,
  "initial"
> & { initial?: number | null };

/** The suite's three wrappers (uncontrolled, adopt, commit) around an en-US field at 1. */
function Fixture({ initial = 1, ...props }: FixtureProps) {
  return <CommitFixture driver={numberFieldDriver} initial={initial} {...props} />;
}

// The two-channel commit rows (async commit, rejection, rollback, no snap under suspending
// content, overlap, superseded rejections, suspending content, mount reconciliation, form reset,
// the post-await rule) come from __tests__/commit-action-suite.tsx with the driver
// __tests__/drivers/number-field.tsx.
describeCommitAction(numberFieldDriver);

// --- Roles and ARIA ------------------------------------------------------------------------------

describe("NumberField", () => {
  describe("roles and ARIA", () => {
    it("renders the section 1 markup", () => {
      render(
        <form>
          <NumberField.Root
            data-testid="root"
            name="quantity"
            defaultValue={1}
            min={1}
            max={99}
            required
            locale="en-US"
            aria-labelledby="extra"
          >
            <Parts />
          </NumberField.Root>
        </form>,
      );
      const label = screen.getByTestId("label");
      expect(root()).toHaveAttribute("role", "group");
      // The group has no name of its own (#216); the consumer's aria-labelledby passes through.
      expect(root().getAttribute("aria-labelledby")).toBe("extra");
      expect(root()).not.toHaveAttribute("aria-label");
      expect(label).toHaveAttribute("for", input().id);
      expect(input().type).toBe("text");
      expect(input()).not.toHaveAttribute("role");
      for (const attr of [
        "aria-valuenow",
        "aria-valuemin",
        "aria-valuemax",
        "aria-roledescription",
      ]) {
        expect(input()).not.toHaveAttribute(attr);
      }
      expect(input()).toHaveAttribute("inputmode", "decimal");
      expect(input()).toHaveAttribute("autocomplete", "off");
      expect(input()).toHaveAttribute("autocorrect", "off");
      expect(input()).toHaveAttribute("spellcheck", "false");
      expect(input()).not.toHaveAttribute("name");
      expect(input()).not.toHaveAttribute("required");
      expect(input().value).toBe("1");
      const h = hidden();
      expect(h.type).toBe("number");
      expect(h.name).toBe("quantity");
      expect(h).toHaveAttribute("min", "1");
      expect(h).toHaveAttribute("max", "99");
      expect(h).toHaveAttribute("step", "1");
      expect(h.required).toBe(true);
      expect(h).toHaveAttribute("aria-hidden", "true");
      expect(h).toHaveAttribute("tabindex", "-1");
      expect(h.value).toBe("1");
      for (const [button, name] of [
        [inc(), "Increase"],
        [dec(), "Decrease"],
      ] as const) {
        expect(button).toHaveAttribute("type", "button");
        expect(button).toHaveAttribute("tabindex", "-1");
        expect(button).toHaveAttribute("aria-controls", input().id);
        expect(button).toHaveAttribute("aria-label", name);
        expect(button.id).not.toBe("");
        expect(button.getAttribute("aria-labelledby")).toBe(`${button.id} ${label.id}`);
      }
      expect(inc().id).not.toBe(dec().id);
      // At min: the next step down would change nothing.
      expect(dec()).toBeDisabled();
      expect(dec()).toHaveAttribute("data-disabled", "");
      expect(inc()).toBeEnabled();
      expect(screen.getByRole("textbox", { name: "Quantity" })).toBe(input());
      expect(screen.getByRole("button", { name: "Increase Quantity" })).toBe(inc());
      expect(screen.getByRole("button", { name: "Decrease Quantity" })).toBe(dec());
    });

    it("inputmode follows the 8.5 rule and a consumer's inputMode replaces it", () => {
      render(
        <>
          <NumberField.Root locale="en-US" format={{ maximumFractionDigits: 0 }}>
            <NumberField.Input data-testid="a" />
          </NumberField.Root>
          <NumberField.Root locale="en-US" format={{ maximumFractionDigits: 0 }} step={0.5}>
            <NumberField.Input data-testid="b" />
          </NumberField.Root>
          <NumberField.Root locale="en-US">
            <NumberField.Input data-testid="c" inputMode="text" />
          </NumberField.Root>
        </>,
      );
      expect(screen.getByTestId("a")).toHaveAttribute("inputmode", "numeric");
      expect(screen.getByTestId("b")).toHaveAttribute("inputmode", "decimal");
      expect(screen.getByTestId("c")).toHaveAttribute("inputmode", "text");
    });

    it("a consumer aria-label replaces the word and keeps the label; aria-labelledby replaces the whole", () => {
      render(
        <NumberField.Root locale="de-DE">
          <NumberField.Label data-testid="label">Menge</NumberField.Label>
          <NumberField.Increment data-testid="inc" aria-label="Erhöhen" />
          <NumberField.Decrement data-testid="dec" aria-labelledby="x" />
          <NumberField.Input />
          <span id="x">Weniger</span>
        </NumberField.Root>,
      );
      const label = screen.getByTestId("label");
      expect(inc()).toHaveAttribute("aria-label", "Erhöhen");
      expect(inc()).toHaveAttribute("aria-labelledby", `${inc().id} ${label.id}`);
      expect(inc()).toHaveAccessibleName("Erhöhen Menge");
      expect(dec()).not.toHaveAttribute("aria-label");
      expect(dec()).toHaveAttribute("aria-labelledby", "x");
      expect(dec()).toHaveAccessibleName("Weniger");
    });

    it("two Increments in one Root get distinct default ids", () => {
      render(
        <NumberField.Root locale="en-US">
          <NumberField.Label data-testid="label">Quantity</NumberField.Label>
          <NumberField.Increment data-testid="a" />
          <NumberField.Increment data-testid="b" />
          <NumberField.Input data-testid="input" />
        </NumberField.Root>,
      );
      const a = screen.getByTestId("a");
      const b = screen.getByTestId("b");
      expect(a.id).not.toBe(b.id);
      expect(b).toHaveAttribute("aria-labelledby", `${b.id} ${screen.getByTestId("label").id}`);
      expect(b).toHaveAccessibleName("Increase Quantity");
    });

    it("a consumer id replaces the default and is used in the self-reference", () => {
      render(
        <NumberField.Root locale="en-US">
          <Parts />
        </NumberField.Root>,
      );
      const defaultId = inc().id;
      expect(defaultId).not.toBe("");
      render(
        <NumberField.Root locale="en-US">
          <NumberField.Label data-testid="label2">Quantity</NumberField.Label>
          <NumberField.Increment data-testid="plus" id="plus" />
          <NumberField.Input data-testid="input2" />
        </NumberField.Root>,
      );
      const plus = screen.getByTestId("plus");
      expect(plus.id).toBe("plus");
      expect(plus).toHaveAttribute("aria-labelledby", `plus ${screen.getByTestId("label2").id}`);
      expect(plus).toHaveAccessibleName("Increase Quantity");
    });

    it("without a label the buttons have no aria-labelledby and the short name", () => {
      render(
        <NumberField.Root locale="en-US">
          <NumberField.Decrement data-testid="dec" />
          <NumberField.Input data-testid="input" aria-label="Quantity" />
          <NumberField.Increment data-testid="inc" />
        </NumberField.Root>,
      );
      for (const button of [inc(), dec()]) {
        expect(button.id).not.toBe("");
        expect(button).not.toHaveAttribute("aria-labelledby");
      }
      expect(inc()).toHaveAccessibleName("Increase");
      expect(dec()).toHaveAccessibleName("Decrease");
    });

    it("a Label mounted later adds its token; unmounting it removes the token", () => {
      function Toggle({ shown }: { shown: boolean }) {
        return (
          <NumberField.Root locale="en-US">
            {shown && <NumberField.Label data-testid="label">Quantity</NumberField.Label>}
            <NumberField.Input data-testid="input" aria-label="Quantity" />
            <NumberField.Increment data-testid="inc" />
          </NumberField.Root>
        );
      }
      const { rerender } = render(<Toggle shown={false} />);
      expect(inc()).not.toHaveAttribute("aria-labelledby");
      rerender(<Toggle shown />);
      expect(inc()).toHaveAttribute(
        "aria-labelledby",
        `${inc().id} ${screen.getByTestId("label").id}`,
      );
      expect(inc()).toHaveAccessibleName("Increase Quantity");
      rerender(<Toggle shown={false} />);
      expect(inc()).not.toHaveAttribute("aria-labelledby");
      expect(inc()).toHaveAccessibleName("Increase");
    });

    it("the Root has no name; a consumer's aria-label passes through", () => {
      render(
        <>
          <NumberField.Root data-testid="root" locale="en-US">
            <Parts />
          </NumberField.Root>
          <NumberField.Root data-testid="named" locale="en-US" aria-label="Order">
            <NumberField.Input aria-label="Quantity" />
          </NumberField.Root>
        </>,
      );
      expect(root()).toHaveAttribute("role", "group");
      expect(root()).not.toHaveAttribute("aria-labelledby");
      expect(root()).not.toHaveAttribute("aria-label");
      expect(root()).toHaveAccessibleName("");
      const named = screen.getByTestId("named");
      expect(named).toHaveAttribute("aria-label", "Order");
      expect(named).not.toHaveAttribute("aria-labelledby");
      expect(screen.getByRole("group", { name: "Order" })).toBe(named);
    });

    it("inside a Field with only Field.Label, the Field's label names the buttons", async () => {
      render(
        <Field.Root>
          <Field.Label data-testid="field-label">Quantity</Field.Label>
          <NumberField.Root data-testid="root" locale="en-US">
            <NumberField.Decrement data-testid="dec" />
            <NumberField.Input data-testid="input" />
            <NumberField.Increment data-testid="inc" />
          </NumberField.Root>
        </Field.Root>,
      );
      await flushMicrotasks();
      const fieldLabel = screen.getByTestId("field-label");
      expect(root()).not.toHaveAttribute("aria-labelledby");
      expect(inc()).toHaveAttribute("aria-labelledby", `${inc().id} ${fieldLabel.id}`);
      expect(inc()).toHaveAccessibleName("Increase Quantity");
      expect(dec()).toHaveAccessibleName("Decrease Quantity");
      expect(screen.getByRole("textbox", { name: "Quantity" })).toBe(input());
    });

    it("server render: the button ids and the Field label's token are in the HTML; hydrates without a warning", async () => {
      const consoleError = silenceErrors();
      const ui = (
        <Field.Root>
          <Field.Label>Quantity</Field.Label>
          <NumberField.Root data-testid="root" locale="en-US" defaultValue={1}>
            <NumberField.Label data-testid="label">Qty</NumberField.Label>
            <NumberField.Decrement data-testid="dec" />
            <NumberField.Input data-testid="input" />
            <NumberField.Increment data-testid="inc" />
          </NumberField.Root>
        </Field.Root>
      );
      let serverInc: { id: string; labelledBy: string | null } | undefined;
      await hydrateFromServer(ui, {
        mutate: (c) => {
          const button = c.querySelector('[data-testid="inc"]') as HTMLElement;
          serverInc = { id: button.id, labelledBy: button.getAttribute("aria-labelledby") };
        },
      });
      // The server has no layout effects, so NumberField.Label's token joins after hydration; the
      // Field's label id is known at render time.
      const fieldLabelId = screen.getByText("Quantity").id;
      expect(serverInc?.id).toBe(inc().id);
      expect(serverInc?.labelledBy).toBe(`${inc().id} ${fieldLabelId}`);
      expect(inc()).toHaveAttribute(
        "aria-labelledby",
        `${inc().id} ${screen.getByTestId("label").id} ${fieldLabelId}`,
      );
      expect(consoleError).not.toHaveBeenCalled();
    });

    it("warns for render type number, NaN, min > max, lang disagreement and an empty aria-label", () => {
      const consoleError = silenceErrors();
      const consoleWarn = silenceWarnings();
      document.documentElement.lang = "de";
      render(
        <>
          <NumberField.Root value={Number.NaN} min={5} max={1}>
            <NumberField.Input render={<input type="number" />} />
            <NumberField.Increment aria-label="" />
          </NumberField.Root>
        </>,
      );
      const messages = consoleError.mock.calls.map((c) => String(c[0]));
      // Advice (conventions 9.5): the ignored render type is a warning, the rest are errors.
      expect(consoleWarn.mock.calls.some((c) => String(c[0]).includes('type="number"'))).toBe(true);
      expect(messages.some((m) => m.includes("finite number"))).toBe(true);
      expect(messages.some((m) => m.includes("greater than `max`"))).toBe(true);
      expect(messages.some((m) => m.includes('lang="de"'))).toBe(true);
      expect(messages.some((m) => m.includes('aria-label=""'))).toBe(true);
    });

    it("does not warn about lang with a locale prop", () => {
      const consoleError = silenceErrors();
      document.documentElement.lang = "de";
      render(
        <NumberField.Root locale="en-US">
          <NumberField.Input />
        </NumberField.Root>,
      );
      expect(consoleError).not.toHaveBeenCalled();
    });

    it("warns for compact notation", () => {
      const consoleError = silenceErrors();
      render(
        <NumberField.Root locale="en-US" format={{ notation: "compact" }}>
          <NumberField.Input />
        </NumberField.Root>,
      );
      expect(consoleError.mock.calls.some((c) => String(c[0]).includes("compact"))).toBe(true);
    });

    it("throws for a part outside a Root", () => {
      silenceErrors();
      expect(() => render(<NumberField.Input />)).toThrow(/inside a NumberField.Root/);
    });
  });

  // --- Typing (both) -------------------------------------------------------------------------------

  eachCommitMode("typing", (mode) => {
    it("keeps a draft per keystroke and commits on blur, once each, with the focusout", async () => {
      const onChange = vi.fn<Fn>();
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode={mode} onChange={onChange} onCommit={onCommit} />);
      const user = setupUser();
      await user.click(input());
      await user.clear(input());
      await user.type(input(), "42");
      expect(input().value).toBe("42");
      expect(hidden().value).toBe("1");
      expect(onChange).not.toHaveBeenCalled();
      expect(onCommit).not.toHaveBeenCalled();
      expectNotPending(root());
      await user.tab();
      await flushMicrotasks();
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onCommit).toHaveBeenCalledTimes(1);
      const [next, details] = onCommit.mock.calls[0]!;
      expect(next).toBe(42);
      expect(details.reason).toBe("activate");
      expect(details.source).toBe("input");
      expect(details.event?.type).toBe("focusout");
      expect(onChange.mock.calls[0]![0]).toBe(42);
      expect(onChange.mock.calls[0]![1].source).toBe("input");
      expect(hidden().value).toBe("42");
      expect(input().value).toBe("42");
      if (mode !== "uncontrolled") expect(screen.getByTestId("parent")).toHaveTextContent("42");
    });

    it("Enter commits with the keydown, not prevented", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode={mode} onCommit={onCommit} />);
      typeText("7");
      const notPrevented = key("Enter");
      await flushMicrotasks();
      expect(notPrevented).toBe(true);
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit.mock.calls[0]![0]).toBe(7);
      expect(onCommit.mock.calls[0]![1].event?.type).toBe("keydown");
    });

    it("an Enter with keyCode 229 (WebKit's composition-confirming keydown) does nothing", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode={mode} onCommit={onCommit} />);
      typeText("１２");
      key("Enter", { keyCode: 229 });
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
      expect(input().value).toBe("１２");
    });

    it("composition handlers pass through to the visible input", () => {
      const start = vi.fn();
      const end = vi.fn();
      render(
        <NumberField.Root locale="en-US">
          <NumberField.Input
            data-testid="input"
            onCompositionStart={start}
            onCompositionEnd={end}
          />
        </NumberField.Root>,
      );
      fireEvent.compositionStart(input());
      fireEvent.compositionEnd(input());
      expect(start).toHaveBeenCalledTimes(1);
      expect(end).toHaveBeenCalledTimes(1);
    });

    it("Enter during an IME composition does nothing", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode={mode} onCommit={onCommit} />);
      typeText("7");
      key("Enter", { isComposing: true });
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
      expect(input().value).toBe("7");
    });

    it("unparsable text reverts with no dispatch; empty commits null", async () => {
      const onChange = vi.fn<Fn>();
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode={mode} onChange={onChange} onCommit={onCommit} />);
      typeText("abc");
      blur();
      await flushMicrotasks();
      expect(input().value).toBe("1");
      expect(onCommit).not.toHaveBeenCalled();
      typeText("1,5");
      blur();
      await flushMicrotasks();
      expect(input().value).toBe("1");
      expect(onCommit).not.toHaveBeenCalled();
      typeText("");
      blur();
      await flushMicrotasks();
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit.mock.calls[0]![0]).toBeNull();
      expect(input().value).toBe("");
      expect(hidden().value).toBe("");
    });

    it("a draft equal to the value dispatches nothing and re-formats", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode={mode} onCommit={onCommit} />);
      typeText("1.0");
      blur();
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
      expect(input().value).toBe("1");
    });

    it("typed values are neither clamped nor snapped; the hidden input reports them", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode={mode} onCommit={onCommit} rootProps={{ min: 0, max: 10, step: 2 }} />);
      typeText("11");
      blur();
      await flushMicrotasks();
      expect(onCommit.mock.calls[0]![0]).toBe(11);
      expect(hidden().validity.rangeOverflow).toBe(true);
      typeText("3");
      blur();
      await flushMicrotasks();
      expect(onCommit.mock.calls[1]![0]).toBe(3);
      expect(hidden().validity.stepMismatch).toBe(true);
      expect(input().validationMessage).toBe(hidden().validationMessage);
      expect(input().validity.customError).toBe(true);
    });

    it("disabled dispatches nothing; readOnly is native", async () => {
      const onCommit = vi.fn<Fn>();
      const { rerender } = render(
        <Fixture mode={mode} onCommit={onCommit} rootProps={{ disabled: true }} />,
      );
      expect(input()).toBeDisabled();
      expect(hidden()).toBeDisabled();
      key("ArrowUp");
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
      rerender(<Fixture mode={mode} onCommit={onCommit} rootProps={{ readOnly: true }} />);
      expect(input()).toHaveAttribute("readonly");
      expect(hidden()).toHaveAttribute("readonly");
      expect(inc()).toBeDisabled();
      key("ArrowUp");
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
    });
  });

  // --- Keyboard (both) -----------------------------------------------------------------------------

  eachCommitMode("keyboard", (mode) => {
    it("each 4.2 row is a step + commit with the keydown and source keyboard", async () => {
      const onChange = vi.fn<Fn>();
      const onCommit = vi.fn<Fn>();
      render(
        <Fixture
          mode={mode}
          initial={50}
          onChange={onChange}
          onCommit={onCommit}
          rootProps={{ min: 0, max: 100, largeStep: 5 }}
        />,
      );
      const rows: [string, KeyboardEventInit, number][] = [
        ["ArrowUp", {}, 51],
        ["ArrowDown", {}, 50],
        ["ArrowUp", { shiftKey: true }, 55],
        ["ArrowDown", { shiftKey: true }, 50],
        ["PageUp", {}, 55],
        ["PageDown", {}, 50],
        ["Home", {}, 0],
        ["End", {}, 100],
      ];
      for (const [k, init, expected] of rows) {
        const notPrevented = key(k, init);
        await flushMicrotasks();
        expect(notPrevented, k).toBe(false);
        expect(input().value, k).toBe(String(expected));
        expect(hidden().value, k).toBe(String(expected));
      }
      expect(onCommit.mock.calls.map((c) => c[0])).toEqual(rows.map((r) => r[2]));
      expect(onChange.mock.calls.map((c) => c[0])).toEqual(rows.map((r) => r[2]));
      for (const [, details] of onCommit.mock.calls) {
        expect(details.source).toBe("keyboard");
        expect(details.reason).toBe("activate");
        expect(details.event?.type).toBe("keydown");
      }
    });

    it("Shift+Home / Shift+End keep their native text selection", async () => {
      const onCommit = vi.fn<Fn>();
      render(
        <Fixture mode={mode} initial={5} onCommit={onCommit} rootProps={{ min: 0, max: 10 }} />,
      );
      expect(key("Home", { shiftKey: true })).toBe(true);
      expect(key("End", { shiftKey: true })).toBe(true);
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
      expect(input().value).toBe("5");
    });

    it("Home / End without bounds are not handled", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode={mode} onCommit={onCommit} />);
      expect(key("Home")).toBe(true);
      expect(key("End")).toBe(true);
      expect(key("ArrowUp", { altKey: true })).toBe(true);
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
    });

    it("parses an open draft first; empty steps from 0", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode={mode} onCommit={onCommit} />);
      typeText("5");
      key("ArrowUp");
      await flushMicrotasks();
      expect(input().value).toBe("6");
      expect(onCommit.mock.calls[0]![0]).toBe(6);
      typeText("");
      key("ArrowDown");
      await flushMicrotasks();
      expect(input().value).toBe("-1");
    });

    it("auto-repeat dispatches per event; keys on a button do nothing", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode={mode} onCommit={onCommit} />);
      key("ArrowUp");
      key("ArrowUp", { repeat: true });
      key("ArrowUp", { repeat: true });
      await flushMicrotasks();
      expect(onCommit).toHaveBeenCalledTimes(3);
      expect(input().value).toBe("4");
      expect(key("ArrowUp", {}, inc())).toBe(true);
      await flushMicrotasks();
      expect(onCommit).toHaveBeenCalledTimes(3);
    });
  });

  // --- Hold ----------------------------------------------------------------------------------------

  describe("hold", () => {
    it("steps at the press, after 400 ms, then every 60 ms; commits once at the release", async () => {
      vi.useFakeTimers();
      const onChange = vi.fn<Fn>();
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode="uncontrolled" onChange={onChange} onCommit={onCommit} />);
      const notPrevented = pointer("pointerDown", inc());
      expect(notPrevented).toBe(false);
      expect(capturedPointers.get(1)).toBe(inc());
      expect(input().value).toBe("2");
      expect(onCommit).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(399));
      expect(input().value).toBe("2");
      act(() => vi.advanceTimersByTime(1));
      expect(input().value).toBe("3");
      act(() => vi.advanceTimersByTime(120));
      expect(input().value).toBe("5");
      expect(hidden().value).toBe("5");
      pointer("pointerUp", inc());
      await act(async () => {
        await vi.runOnlyPendingTimersAsync();
      });
      expect(onChange.mock.calls.map((c) => c[0])).toEqual([2, 3, 4, 5]);
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit.mock.calls[0]![0]).toBe(5);
      expect(onCommit.mock.calls[0]![1].source).toBe("increment");
      expect(onCommit.mock.calls[0]![1].event?.type).toBe("pointerup");
      // The release stops the timers.
      act(() => vi.advanceTimersByTime(1000));
      expect(input().value).toBe("5");
    });

    it.each(["pointerCancel", "lostpointercapture", "blur"] as const)(
      "%s ends the hold and commits",
      async (end) => {
        vi.useFakeTimers();
        const onCommit = vi.fn<Fn>();
        render(<Fixture mode="uncontrolled" onCommit={onCommit} />);
        pointer("pointerDown", dec());
        act(() => {
          if (end === "pointerCancel") {
            fireEvent.pointerCancel(dec(), { pointerId: 1 });
          } else if (end === "lostpointercapture") {
            dec().dispatchEvent(Object.assign(new Event("lostpointercapture"), { pointerId: 1 }));
          } else {
            window.dispatchEvent(new Event("blur"));
          }
        });
        await act(async () => {
          await vi.runOnlyPendingTimersAsync();
        });
        expect(onCommit).toHaveBeenCalledTimes(1);
        expect(onCommit.mock.calls[0]![0]).toBe(0);
      },
    );

    it("a hold reaching max ends itself and commits", async () => {
      vi.useFakeTimers();
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode="uncontrolled" onCommit={onCommit} rootProps={{ max: 3 }} />);
      pointer("pointerDown", inc());
      act(() => vi.advanceTimersByTime(400));
      expect(input().value).toBe("3");
      await act(async () => {
        await vi.runOnlyPendingTimersAsync();
      });
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit.mock.calls[0]![0]).toBe(3);
      expect(inc()).toBeDisabled();
      expect(inc()).toHaveAttribute("data-disabled", "");
    });

    it("+ then − back to the start commits nothing; a second pointer is ignored", async () => {
      const onCommit = vi.fn<Fn>();
      const onChange = vi.fn<Fn>();
      render(<Fixture mode="uncontrolled" onCommit={onCommit} onChange={onChange} />);
      pointer("pointerDown", inc());
      pointer("pointerDown", inc(), { pointerId: 2 });
      pointer("pointerUp", inc(), { pointerId: 2 });
      expect(input().value).toBe("2");
      pointer("pointerUp", inc());
      await flushMicrotasks();
      expect(onCommit).toHaveBeenCalledTimes(1);
      press(dec());
      await flushMicrotasks();
      expect(onCommit).toHaveBeenCalledTimes(2);
      expect(onCommit.mock.calls[1]![0]).toBe(1);
    });

    it("a press whose first tick steps nothing shows the current value, not an earlier gesture's", async () => {
      const onCommit = vi.fn<Fn>();
      function External() {
        const [value, setValue] = useState<number | null>(1);
        return (
          <>
            <NumberField.Root
              data-testid="root"
              locale="en-US"
              value={value}
              valueChangeAction={(next) => setValue(next)}
              valueCommitAction={onCommit}
            >
              <Parts />
            </NumberField.Root>
            <button type="button" onClick={() => setValue(10)}>
              set 10
            </button>
          </>
        );
      }
      render(<External />);
      // An earlier gesture leaves its value (2) behind.
      key("ArrowUp");
      await flushMicrotasks();
      expect(input().value).toBe("2");
      fireEvent.click(screen.getByText("set 10"));
      expect(input().value).toBe("10");
      // From the draft 9, + reaches 10: the shown value, so the first tick steps nothing.
      typeText("9");
      pointer("pointerDown", inc());
      expect(input().value).toBe("10");
      pointer("pointerUp", inc());
      await flushMicrotasks();
      expect(input().value).toBe("10");
      expect(onCommit).toHaveBeenCalledTimes(1);
    });

    it("contextmenu during the hold is prevented; not otherwise", () => {
      render(<Fixture mode="uncontrolled" />);
      expect(fireEvent.contextMenu(inc())).toBe(true);
      pointer("pointerDown", inc());
      expect(fireEvent.contextMenu(inc())).toBe(false);
      pointer("pointerUp", inc());
    });

    it("a click with detail 0 and no pointerdown steps and commits once; a click after a hold is ignored", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode="uncontrolled" onCommit={onCommit} />);
      act(() => {
        fireEvent.click(inc(), { detail: 0 });
      });
      await flushMicrotasks();
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit.mock.calls[0]![1].source).toBe("increment");
      expect(onCommit.mock.calls[0]![1].event?.type).toBe("click");
      expect(input().value).toBe("2");
      pointer("pointerDown", inc());
      pointer("pointerUp", inc());
      act(() => {
        fireEvent.click(inc(), { detail: 0 });
      });
      await flushMicrotasks();
      expect(onCommit).toHaveBeenCalledTimes(2);
      expect(input().value).toBe("3");
      act(() => {
        fireEvent.click(inc(), { detail: 1 });
      });
      await flushMicrotasks();
      expect(onCommit).toHaveBeenCalledTimes(2);
    });

    it("while a draft is open the bound state follows the draft", async () => {
      const onCommit = vi.fn<Fn>();
      render(
        <Fixture mode="uncontrolled" initial={99} onCommit={onCommit} rootProps={{ max: 99 }} />,
      );
      expect(inc()).toBeDisabled();
      typeText("50");
      expect(inc()).toBeEnabled();
      press(inc());
      await flushMicrotasks();
      expect(input().value).toBe("51");
      expect(onCommit.mock.calls[0]![0]).toBe(51);
      // An unparsable draft: the shown value decides.
      typeText("abc");
      expect(inc()).toBeEnabled();
      typeText("99");
      expect(inc()).toBeDisabled();
    });

    it("disabled, readOnly and at-bound buttons do nothing", async () => {
      const onCommit = vi.fn<Fn>();
      const { rerender } = render(
        <Fixture mode="uncontrolled" onCommit={onCommit} rootProps={{ disabled: true }} />,
      );
      press(inc());
      act(() => {
        fireEvent.click(inc(), { detail: 0 });
      });
      rerender(<Fixture mode="uncontrolled" onCommit={onCommit} rootProps={{ readOnly: true }} />);
      press(inc());
      rerender(<Fixture mode="uncontrolled" onCommit={onCommit} rootProps={{ min: 1 }} />);
      expect(dec()).toBeDisabled();
      press(dec());
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
    });

    it("inside <fieldset disabled> neither a host nor a span button steps (#180)", async () => {
      const onChange = vi.fn<Fn>();
      const ui = (disabled: boolean) => (
        <fieldset disabled={disabled}>
          <NumberField.Root defaultValue={5} locale="en-US" valueChangeAction={onChange}>
            <NumberField.Label>Quantity</NumberField.Label>
            <NumberField.Input data-testid="input" />
            <NumberField.Increment data-testid="inc">+</NumberField.Increment>
            <NumberField.Decrement data-testid="dec" render={<span />}>
              −
            </NumberField.Decrement>
          </NumberField.Root>
        </fieldset>
      );
      const { rerender } = render(ui(true));
      // The platform's disabled state; the part's own does not see it (conventions 3.6).
      expect(inc()).toBeDisabled();
      expect(inc()).not.toHaveAttribute("data-disabled");
      expect(dec()).not.toHaveAttribute("aria-disabled");
      press(inc());
      // The span is not disabled itself; the visible input is.
      expect(pointer("pointerDown", dec())).toBe(false);
      pointer("pointerUp", dec());
      act(() => {
        fireEvent.click(dec(), { detail: 0 });
      });
      await flushMicrotasks();
      expect(input().value).toBe("5");
      expect(onChange).not.toHaveBeenCalled();
      rerender(ui(false));
      press(inc());
      await flushMicrotasks();
      expect(input().value).toBe("6");
    });

    // #83
    describe("disabled on component renders (design/components/button.md 17.3)", () => {
      const cases = [
        ["the prop", { disabled: true }, {}],
        ["readOnly", {}, { readOnly: true }],
        ["the bound", {}, { max: 1 }],
      ] as const;

      function Box({
        own,
        rootProps,
        element,
        onChange,
      }: {
        own: { disabled?: boolean };
        rootProps: Partial<NumberFieldRootProps>;
        element?: ReactElement<ComponentPropsWithRef<"button">>;
        onChange: Fn;
      }) {
        return (
          <NumberField.Root
            data-testid="root"
            locale="en-US"
            defaultValue={1}
            valueChangeAction={onChange}
            {...rootProps}
          >
            <NumberField.Input data-testid="input" />
            <NumberField.Increment data-testid="inc" {...own} render={element}>
              +
            </NumberField.Increment>
          </NumberField.Root>
        );
      }

      it.each(cases)(
        "disabled by %s with a component render: aria-disabled, no step on click or hold",
        async (_, own, rootProps) => {
          vi.useFakeTimers();
          const onChange = vi.fn<Fn>();
          render(
            <Box own={own} rootProps={rootProps} element={<PlainButton />} onChange={onChange} />,
          );
          expect(inc()).toHaveAttribute("aria-disabled", "true");
          expect(inc()).not.toHaveAttribute("disabled");
          expect(inc()).toHaveAttribute("data-disabled", "");
          pointer("pointerDown", inc());
          act(() => {
            vi.advanceTimersByTime(1000);
          });
          pointer("pointerUp", inc());
          let notCancelled = true;
          act(() => {
            notCancelled = fireEvent.click(inc(), { detail: 0 });
          });
          expect(notCancelled).toBe(false); // cancelled: a link render does not navigate
          // A pointer click (`detail > 0`) is cancelled too (wave 9 review L2).
          act(() => {
            notCancelled = fireEvent.click(inc(), { detail: 1 });
          });
          expect(notCancelled).toBe(false);
          await flushMicrotasks();
          expect(onChange).not.toHaveBeenCalled();
          expect(input().value).toBe("1");
        },
      );

      it.each(cases)(
        "disabled by %s with a component render: a press keeps focus in the input",
        async (_, own, rootProps) => {
          render(
            <Box
              own={own}
              rootProps={rootProps}
              element={<PlainButton />}
              onChange={vi.fn<Fn>()}
            />,
          );
          act(() => input().focus());
          expect(pointer("pointerDown", inc())).toBe(false); // the press is cancelled
          pointer("pointerUp", inc());
          const user = setupUser();
          await user.pointer({ keys: "[MouseLeft]", target: inc() });
          expect(document.activeElement).toBe(input());
        },
      );

      it.each(cases)(
        "disabled by %s with a host button: native disabled (unchanged)",
        (_, own, rootProps) => {
          render(<Box own={own} rootProps={rootProps} onChange={vi.fn<Fn>()} />);
          expect(inc()).toBeDisabled();
          expect(inc()).not.toHaveAttribute("aria-disabled");
        },
      );
    });

    it("data-pending lands on the button whose gesture is pending", async () => {
      const d = deferred();
      render(<Fixture mode="uncontrolled" onCommit={() => d.promise} />);
      press(inc());
      await flushMicrotasks();
      expectPending(inc());
      expectNotPending(dec());
      expectPending(root());
      expectPending(input());
      expectPending(screen.getByTestId("label"));
      await act(async () => d.resolve());
      expectNotPending(inc());
      expectNotPending(root());
    });

    it("focus stays where it was (no focus call)", () => {
      render(<Fixture mode="uncontrolled" />);
      input().focus();
      press(inc());
      expect(document.activeElement).toBe(input());
    });
  });

  // --- Wheel ---------------------------------------------------------------------------------------

  describe("wheel", () => {
    function wheel(deltaY: number): boolean {
      let result = true;
      act(() => {
        result = input().dispatchEvent(new WheelEvent("wheel", { deltaY, cancelable: true }));
      });
      return result;
    }

    it("steps per event while focused, prevented, source wheel", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode="uncontrolled" onCommit={onCommit} rootProps={{ stepOnWheel: true }} />);
      expect(wheel(-1)).toBe(true);
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
      input().focus();
      expect(wheel(-1)).toBe(false);
      expect(wheel(-3)).toBe(false);
      expect(wheel(1)).toBe(false);
      await flushMicrotasks();
      expect(onCommit.mock.calls.map((c) => c[0])).toEqual([2, 3, 2]);
      expect(onCommit.mock.calls[0]![1].source).toBe("wheel");
    });

    it("does nothing without the prop", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture mode="uncontrolled" onCommit={onCommit} />);
      input().focus();
      expect(wheel(-1)).toBe(true);
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
    });

    it("the listener is non-passive", () => {
      const spy = vi.spyOn(HTMLInputElement.prototype, "addEventListener");
      render(<Fixture mode="uncontrolled" rootProps={{ stepOnWheel: true }} />);
      expect(spy).toHaveBeenCalledWith("wheel", expect.any(Function), { passive: false });
    });
  });

  // --- Hidden input and the mirror -----------------------------------------------------------------

  describe("hidden input and the mirror", () => {
    it("is written synchronously in the event and re-applied after commits", async () => {
      let inEvent = "";
      render(<Fixture mode="uncontrolled" rootProps={{ max: 5 }} />);
      input().addEventListener("keydown", () => {
        queueMicrotask(() => {
          inEvent = hidden().value;
        });
      });
      key("ArrowUp");
      expect(hidden().value).toBe("2");
      await flushMicrotasks();
      expect(inEvent).toBe("2");
    });

    it("mirrors the hidden input's validity; a changed max re-mirrors", async () => {
      const { rerender } = render(
        <Fixture mode="uncontrolled" initial={8} rootProps={{ max: 10 }} />,
      );
      expect(input().validationMessage).toBe("");
      expect(input().validity.valid).toBe(true);
      rerender(<Fixture mode="uncontrolled" initial={8} rootProps={{ max: 5 }} />);
      expect(hidden().validity.rangeOverflow).toBe(true);
      expect(input().validationMessage).toBe(hidden().validationMessage);
      expect(input().validity.customError).toBe(true);
      rerender(<Fixture mode="uncontrolled" initial={8} rootProps={{ max: 10 }} />);
      expect(input().validationMessage).toBe("");
    });

    it("defaultValue attribute is the reset target (uncontrolled latest, controlled mount-time)", () => {
      function Latest() {
        const [d, setD] = useState(1);
        return (
          <>
            <NumberField.Root defaultValue={d} locale="en-US">
              <NumberField.Input data-testid="input" />
            </NumberField.Root>
            <button type="button" onClick={() => setD(9)}>
              change
            </button>
          </>
        );
      }
      render(<Latest />);
      fireEvent.click(screen.getByText("change"));
      expect(hidden().getAttribute("value")).toBe("9");
      expect(hidden().value).toBe("1");
    });

    it("a reset clears a draft even when the value is already the target (no dispatch)", async () => {
      const onCommit = vi.fn<Fn>();
      render(
        <form data-testid="form">
          <Fixture mode="uncontrolled" onCommit={onCommit} rootProps={{ name: "quantity" }} />
        </form>,
      );
      typeText("8");
      await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
      await flushMicrotasks();
      expect(input().value).toBe("1");
      expect(hidden().value).toBe("1");
      // The draft is gone, not only overwritten in the DOM: the blur has nothing to commit.
      blur();
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
      expect(input().value).toBe("1");
    });

    it("the hidden input is autocomplete=off (no form-state restoration the text does not show)", () => {
      render(<Fixture mode="uncontrolled" />);
      expect(hidden()).toHaveAttribute("autocomplete", "off");
    });

    it("a step finer than the format is rounded like a typed value: text and FormData agree", async () => {
      const onCommit = vi.fn<Fn>();
      render(
        <form data-testid="form">
          <Fixture
            mode="uncontrolled"
            onCommit={onCommit}
            rootProps={{
              name: "price",
              step: 0.001,
              format: { style: "currency", currency: "EUR" },
            }}
          />
        </form>,
      );
      // 1 + 0.001 = 1.001, which the euro format shows as €1.00: rounded to 1, no change.
      key("ArrowUp");
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
      expect(hidden().value).toBe("1");
      key("PageUp");
      await flushMicrotasks();
      // + 0.01 (10 steps): €1.01, and the form posts 1.01.
      expect(input().value).toBe("€1.01");
      expect(onCommit.mock.calls[0]![0]).toBe(1.01);
      expect(new FormData(screen.getByTestId("form") as HTMLFormElement).get("price")).toBe("1.01");
    });

    it("a step that rounds to the shown value is a no-op: no valueChangeAction, no commit", async () => {
      const onChange = vi.fn<Fn>();
      const onCommit = vi.fn<Fn>();
      render(
        <Fixture
          mode="uncontrolled"
          onChange={onChange}
          onCommit={onCommit}
          rootProps={{ step: 0.4, format: { maximumFractionDigits: 0 } }}
        />,
      );
      // 1 + 0.4 = 1.4, which the format shows as 1: the shown value, so nothing happened.
      key("ArrowUp");
      await flushMicrotasks();
      expect(onChange).not.toHaveBeenCalled();
      expect(onCommit).not.toHaveBeenCalled();
      expect(input().value).toBe("1");
      expect(hidden().value).toBe("1");
    });

    it("invalid on the hidden input is always cancelled; on the visible not (bare)", () => {
      const ref = { current: null as HTMLInputElement | null };
      render(
        <NumberField.Root required locale="en-US">
          <NumberField.Input data-testid="input" hiddenInputRef={ref} />
        </NumberField.Root>,
      );
      expect(ref.current).toBe(hidden());
      const hiddenInvalid = new Event("invalid", { cancelable: true });
      hidden().dispatchEvent(hiddenInvalid);
      expect(hiddenInvalid.defaultPrevented).toBe(true);
      const visibleInvalid = new Event("invalid", { cancelable: true });
      input().dispatchEvent(visibleInvalid);
      expect(visibleInvalid.defaultPrevented).toBe(false);
      expect(hidden().validity.valueMissing).toBe(true);
      expect(input().validationMessage).toBe(hidden().validationMessage);
    });
  });

  // --- Steps and commits ---------------------------------------------------------------------------

  describe("steps run in transitions", () => {
    it("without a valueChangeAction a step starts no transition; the text holds until the commit", async () => {
      vi.useFakeTimers();
      render(
        <NumberField.Root data-testid="root" locale="en-US" value={1}>
          <Parts />
        </NumberField.Root>,
      );
      pointer("pointerDown", inc());
      expectNotPending(root());
      expect(input().value).toBe("2");
      act(() => vi.advanceTimersByTime(400));
      expect(input().value).toBe("3");
      pointer("pointerUp", inc());
      await act(async () => {
        await vi.runOnlyPendingTimersAsync();
      });
      // A non-adopting controlled parent: back to `value`, once.
      expect(input().value).toBe("1");
    });
  });

  // --- Draft revert (design 4.2, conventions 15) ---------------------------------------------------

  describe("draft revert (Escape)", () => {
    function escape(init: KeyboardEventInit = {}): KeyboardEvent {
      const event = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
        composed: true,
        ...init,
      });
      act(() => {
        input().dispatchEvent(event);
      });
      return event;
    }

    eachCommitMode("Escape", (mode) => {
      it("an edited draft: the text returns, nothing dispatched, prevented and consumed", () => {
        const onChange = vi.fn<Fn>();
        const onCommit = vi.fn<Fn>();
        render(<Fixture mode={mode} onChange={onChange} onCommit={onCommit} />);
        typeText("57");
        const event = escape();
        expect(input().value).toBe("1");
        expect(hidden().value).toBe("1");
        expect(event.defaultPrevented).toBe(true);
        expect(isEscapeRequest(event)).toBe(false);
        blur();
        expect(onChange).not.toHaveBeenCalled();
        expect(onCommit).not.toHaveBeenCalled();
      });

      it("a draft whose text differs from the shown text (1.0 over 1) is reverted", () => {
        render(<Fixture mode={mode} />);
        typeText("1.0");
        expect(escape().defaultPrevented).toBe(true);
        expect(input().value).toBe("1");
      });

      it("no draft, or a draft showing the same text: untouched", () => {
        render(<Fixture mode={mode} />);
        const first = escape();
        expect(first.defaultPrevented).toBe(false);
        expect(isEscapeRequest(first)).toBe(true);
        // A draft that ends on the value's text (React drops a change to the same text).
        typeText("12");
        typeText("1");
        const second = escape();
        expect(second.defaultPrevented).toBe(false);
        expect(isEscapeRequest(second)).toBe(true);
      });
    });

    eachCommitMode("form reset, then an edit", (mode) => {
      it("an edit after a reset back to the old text opens a draft (react-dom's value tracker)", async () => {
        const onCommit = vi.fn<Fn>();
        render(
          <form data-testid="form">
            <Fixture mode={mode} onCommit={onCommit} />
          </form>,
        );
        typeText("5");
        blur();
        await flushMicrotasks();
        await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
        await flushMicrotasks();
        expect(input().value).toBe("1");
        typeText("5");
        expect(input().value).toBe("5");
        blur();
        await flushMicrotasks();
        expect(onCommit.mock.calls.map(([n, d]) => [n, d.reason])).toEqual([
          [5, "activate"],
          [1, "platform"],
          [5, "activate"],
        ]);
      });
    });

    it("already prevented, or composing: untouched", () => {
      render(<Fixture mode="uncontrolled" />);
      typeText("5");
      const prevent = (e: Event) => e.preventDefault();
      input().addEventListener("keydown", prevent);
      escape();
      input().removeEventListener("keydown", prevent);
      expect(input().value).toBe("5");
      expect(escape({ isComposing: true }).defaultPrevented).toBe(false);
      expect(escape({ keyCode: 229 }).defaultPrevented).toBe(false);
      expect(input().value).toBe("5");
    });

    it("inside a non-modal Dialog: the first Escape reverts and the dialog stays, the second closes", async () => {
      render(
        <Dialog.Root defaultOpen modal={false}>
          <Dialog.Popup data-testid="popup" aria-label="Quantity">
            <NumberField.Root locale="en-US" defaultValue={1}>
              <NumberField.Input data-testid="input" aria-label="Quantity" />
            </NumberField.Root>
          </Dialog.Popup>
        </Dialog.Root>,
      );
      await flushTasks(2);
      const dialog = screen.getByTestId("popup") as HTMLDialogElement;
      expect(dialog.open).toBe(true);
      typeText("5");
      escape();
      await flushTasks(1);
      expect(input().value).toBe("1");
      expect(dialog.open).toBe(true);
      escape();
      await flushTasks(1);
      expect(dialog.open).toBe(false);
    });
  });

  describe("rollback with the field mounted", () => {
    function Parent({ d, onChange }: { d: Promise<void>; onChange?: Fn }) {
      const [value, setValue] = useState<number | null>(1);
      return (
        <>
          <NumberField.Root
            data-testid="root"
            locale="en-US"
            value={value}
            valueChangeAction={onChange}
            valueCommitAction={async (next) => {
              try {
                await d;
                startTransition(() => setValue(next));
              } catch {
                // The parent keeps its value.
              }
            }}
          >
            <Parts />
          </NumberField.Root>
          <output data-testid="parent">{String(value)}</output>
        </>
      );
    }

    it("a draft open at the rollback stays open and commits later", async () => {
      const d = deferred();
      render(<Parent d={d.promise} />);
      typeText("5");
      blur();
      await flushMicrotasks();
      typeText("7");
      await act(async () => d.reject(new Error("x")));
      expect(input().value).toBe("7");
      expect(hidden().value).toBe("1");
    });
  });

  describe("no snap", () => {
    it("between two ticks with a sync step action the text shows the last tick", async () => {
      vi.useFakeTimers();
      const onChange = vi.fn<Fn>();
      render(<Fixture mode="uncontrolled" onChange={onChange} />);
      pointer("pointerDown", inc());
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10);
      });
      expect(input().value).toBe("2");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(400);
      });
      expect(input().value).toBe("3");
      pointer("pointerUp", inc());
      await act(async () => {
        await vi.runOnlyPendingTimersAsync();
      });
      expect(input().value).toBe("3");
    });
  });

  // --- Platform paths ------------------------------------------------------------------------------

  const hydrate = (ui: ReactNode, mutate: (container: HTMLElement) => void) =>
    hydrateFromServer(ui, { mutate });

  const visibleIn = (c: HTMLElement) => c.querySelector('input[type="text"]') as HTMLInputElement;

  eachCommitMode("mount reconciliation", (mode) => {
    it("focused, unparsable text at hydration stays as the draft (never overwritten under the caret)", async () => {
      const onCommit = vi.fn<Fn>();
      await hydrate(<Fixture mode={mode} onCommit={onCommit} />, (c) => {
        visibleIn(c).value = "12,";
        visibleIn(c).focus();
      });
      expect(onCommit).not.toHaveBeenCalled();
      expect(input().value).toBe("12,");
      expect(document.activeElement).toBe(input());
      expect(hidden().value).toBe("1");
      // The blur resolves it by the ordinary rule: `12,` is not a number under en-US, so it reverts.
      blur();
      await flushMicrotasks();
      expect(onCommit).not.toHaveBeenCalled();
      expect(input().value).toBe("1");
    });

    it("a focused input adopts the text as the draft; the blur commits", async () => {
      const onCommit = vi.fn<Fn>();
      await hydrate(<Fixture mode={mode} onCommit={onCommit} />, (c) => {
        visibleIn(c).value = "6";
        visibleIn(c).focus();
      });
      expect(onCommit).not.toHaveBeenCalled();
      expect(input().value).toBe("6");
      blur();
      await flushMicrotasks();
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit.mock.calls[0]![0]).toBe(6);
    });

    it("another locale's text for the same value: no dispatch, the text is re-synced", async () => {
      const onCommit = vi.fn<Fn>();
      await hydrate(<Fixture mode={mode} initial={1234.5} onCommit={onCommit} />, (c) => {
        visibleIn(c).value = "1.234,5";
      });
      expect(onCommit).not.toHaveBeenCalled();
      expect(input().value).toBe("1,234.5");
    });
  });

  describe("forms", () => {
    it("posts String(value), nothing when disabled, '' when empty; honours form", () => {
      render(
        <>
          <form data-testid="f" id="f" />
          <form data-testid="g">
            <NumberField.Root name="a" defaultValue={1.5} locale="de-DE">
              <NumberField.Input />
            </NumberField.Root>
            <NumberField.Root name="b" defaultValue={2} disabled>
              <NumberField.Input />
            </NumberField.Root>
            <NumberField.Root name="c">
              <NumberField.Input />
            </NumberField.Root>
            <NumberField.Root name="d" defaultValue={4} form="f">
              <NumberField.Input />
            </NumberField.Root>
          </form>
        </>,
      );
      const data = new FormData(screen.getByTestId("g") as HTMLFormElement);
      expect(data.get("a")).toBe("1.5");
      expect(data.get("b")).toBeNull();
      expect(data.get("c")).toBe("");
      expect(data.get("d")).toBeNull();
      expect([...data.keys()]).toEqual(["a", "c"]);
      expect(new FormData(screen.getByTestId("f") as HTMLFormElement).get("d")).toBe("4");
    });

    it("Enter's implicit submission sees the committed value", async () => {
      const seen: (string | null)[] = [];
      render(
        <form
          data-testid="form"
          onSubmit={(e) => {
            e.preventDefault();
            seen.push(new FormData(e.currentTarget).get("quantity") as string | null);
          }}
        >
          <NumberField.Root name="quantity" defaultValue={1} locale="en-US">
            <NumberField.Input data-testid="input" />
          </NumberField.Root>
          <button type="submit">save</button>
        </form>,
      );
      const user = setupUser();
      await user.click(input());
      await user.clear(input());
      await user.type(input(), "12{Enter}");
      expect(seen).toEqual(["12"]);
    });
  });

  // --- Inside a Field ------------------------------------------------------------------------------

  describe("inside a Field.Root", () => {
    it("wiring", async () => {
      render(
        <Field.Root name="quantity" disabled required>
          <Field.Label data-testid="field-label">Quantity</Field.Label>
          <NumberField.Root data-testid="root" locale="en-US" aria-labelledby="consumer">
            <NumberField.Label data-testid="label">Qty</NumberField.Label>
            <NumberField.Decrement data-testid="dec" />
            <NumberField.Input data-testid="input" aria-describedby="own" />
            <NumberField.Increment data-testid="inc" />
          </NumberField.Root>
          <Field.Description data-testid="desc">Packs of six.</Field.Description>
        </Field.Root>,
      );
      await flushMicrotasks();
      const fieldLabel = screen.getByTestId("field-label");
      expect(fieldLabel).toHaveAttribute("for", input().id);
      expect(screen.getByTestId("label")).toHaveAttribute("for", input().id);
      expect(hidden().name).toBe("quantity");
      expect(hidden().required).toBe(true);
      expect(input()).not.toHaveAttribute("name");
      expect(input()).not.toHaveAttribute("required");
      expect(input()).toBeDisabled();
      expect(hidden()).toBeDisabled();
      expect(inc()).toBeDisabled();
      expect(dec()).toBeDisabled();
      expect(input()).toHaveAttribute("aria-describedby", `own ${screen.getByTestId("desc").id}`);
      expect(input()).toHaveAttribute("aria-invalid", "false");
      expect(hidden()).not.toHaveAttribute("aria-invalid");
      // The group is unnamed (#216): only the consumer's aria-labelledby. The buttons carry the
      // labels, the part's first, the Field's second.
      expect(root().getAttribute("aria-labelledby")).toBe("consumer");
      for (const button of [inc(), dec()]) {
        expect(button.getAttribute("aria-labelledby")).toBe(
          `${button.id} ${screen.getByTestId("label").id} ${fieldLabel.id}`,
        );
      }
    });

    it("flags come from the hidden input; the visible mirrors", async () => {
      let seen: { stepMismatch: boolean; message: string } | undefined;
      render(
        <form data-testid="form">
          <Field.Root name="quantity">
            <NumberField.Root locale="en-US" min={6} max={120} step={6} defaultValue={6}>
              <NumberField.Input data-testid="input" />
            </NumberField.Root>
            <Field.Error>
              {({ validity, messages }) => {
                seen = { stepMismatch: validity.stepMismatch, message: messages[0] ?? "" };
                return validity.stepMismatch ? "Enter a multiple of six." : messages.join(" ");
              }}
            </Field.Error>
          </Field.Root>
        </form>,
      );
      typeText("7");
      blur();
      await flushMicrotasks();
      // A submission attempt (jsdom's synthetic typing does not set user validity) shows it.
      act(() => {
        (screen.getByTestId("form") as HTMLFormElement).requestSubmit();
      });
      await flushMicrotasks();
      expect(seen?.stepMismatch).toBe(true);
      expect(seen?.message).toBe(hidden().validationMessage);
      expect(input().validationMessage).toBe(hidden().validationMessage);
      expect(input().validity.customError).toBe(true);
      expect(screen.getByText("Enter a multiple of six.")).toBeInTheDocument();
    });

    it("the slot is on the hidden input; validate reads the hidden value, not the draft", async () => {
      const validate = vi.fn((v: string) => (Number(v) % 6 === 0 ? null : "Sold in packs of six."));
      render(
        <form>
          <Field.Root name="quantity" validate={validate}>
            <NumberField.Root locale="en-US" defaultValue={6}>
              <NumberField.Input data-testid="input" />
            </NumberField.Root>
          </Field.Root>
        </form>,
      );
      await flushMicrotasks();
      validate.mockClear();
      typeText("7");
      await flushMicrotasks();
      expect(validate).toHaveBeenLastCalledWith("6", expect.any(FormData));
      blur();
      await flushMicrotasks();
      expect(validate).toHaveBeenLastCalledWith("7", expect.any(FormData));
      expect(hidden().validity.customError).toBe(true);
      expect(hidden().validationMessage).toBe("Sold in packs of six.");
      expect(input().validationMessage).toBe("Sold in packs of six.");
    });

    it("submit attempt: the hidden invalid is cancelled always; the visible when a Field.Error is mounted; focus goes to the visible input", async () => {
      render(
        <form data-testid="form">
          <Field.Root name="quantity" required>
            <NumberField.Root locale="en-US">
              <NumberField.Input data-testid="input" />
            </NumberField.Root>
            <Field.Error />
          </Field.Root>
          <input data-testid="other" />
        </form>,
      );
      screen.getByTestId("other").focus();
      const events: Event[] = [];
      const record = (e: Event) => events.push(e);
      input().addEventListener("invalid", record);
      hidden().addEventListener("invalid", record);
      await act(async () => {
        (screen.getByTestId("form") as HTMLFormElement).requestSubmit();
      });
      await flushMicrotasks();
      const visibleEvent = events.find((e) => e.target === input());
      const hiddenEvent = events.find((e) => e.target === hidden());
      expect(hiddenEvent?.defaultPrevented).toBe(true);
      expect(visibleEvent?.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(input());
    });

    it("without a Field.Error the visible invalid is not cancelled", async () => {
      render(
        <form data-testid="form">
          <Field.Root name="quantity" required>
            <NumberField.Root locale="en-US">
              <NumberField.Input data-testid="input" />
            </NumberField.Root>
          </Field.Root>
        </form>,
      );
      const events: Event[] = [];
      input().addEventListener("invalid", (e) => events.push(e));
      await act(async () => {
        (screen.getByTestId("form") as HTMLFormElement).requestSubmit();
      });
      expect(events[0]?.defaultPrevented).toBe(false);
    });

    it("a server error is dismissed by a + press; a platform reset keeps a shown server error", async () => {
      render(
        <Form.Root data-testid="form" errors={{ quantity: "Only 24 left." }}>
          <Field.Root name="quantity" data-testid="field">
            <NumberField.Root data-testid="root" locale="en-US" defaultValue={1}>
              <Parts />
            </NumberField.Root>
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form.Root>,
      );
      await flushMicrotasks();
      expect(screen.getByTestId("error")).toHaveTextContent("Only 24 left.");
      expect(input()).toHaveAttribute("aria-invalid", "true");
      expect(root()).toHaveAttribute("data-invalid", "");
      expect(input()).toHaveAttribute("data-invalid", "");
      expect(hidden().validationMessage).toBe("Only 24 left.");
      expect(input().validationMessage).toBe("Only 24 left.");
      press(inc());
      await flushMicrotasks();
      expect(screen.queryByTestId("error")).toBeNull();
      expect(input().validationMessage).toBe("");
    });

    // #270 safety net (use-step-commit.ts `takeEdit`, SC8): the edit mark is consumed by the
    // change it describes; a later change the parent makes is not an edit.
    it("a + press dismisses a server error; the next settle's error then stays through the parent's own value change", async () => {
      const control = { setValue: (_: number) => {} };
      const messages = ["Only 24 left.", "Only 3 left."];
      function Controlled() {
        const [value, setValue] = useState(1);
        control.setValue = setValue;
        const [state, formAction] = useActionState(
          async (): Promise<{ errors?: Record<string, string> }> => ({
            errors: { quantity: messages.shift() ?? "" },
          }),
          {},
        );
        return (
          <Form.Root data-testid="form" action={formAction} errors={state.errors}>
            <Field.Root name="quantity">
              <NumberField.Root
                data-testid="root"
                locale="en-US"
                value={value}
                valueCommitAction={(next) => setValue(next ?? 0)}
              >
                <Parts />
              </NumberField.Root>
              <Field.Error data-testid="error" />
            </Field.Root>
          </Form.Root>
        );
      }
      const submit = () =>
        act(async () => (screen.getByTestId("form") as HTMLFormElement).requestSubmit());
      render(<Controlled />);
      await submit();
      await flushMicrotasks();
      expect(screen.getByTestId("error")).toHaveTextContent("Only 24 left.");
      press(inc());
      await flushMicrotasks();
      expect(input().value).toBe("2");
      expect(screen.queryByTestId("error")).toBeNull();
      await submit();
      await flushMicrotasks();
      expect(screen.getByTestId("error")).toHaveTextContent("Only 3 left.");
      // Not an edit: the step core's mark was consumed by the + press's own change.
      await act(async () => control.setValue(10));
      await flushMicrotasks();
      expect(input().value).toBe("10");
      expect(screen.getByTestId("error")).toHaveTextContent("Only 3 left.");
    });

    it("a platform reset notifies with edit = false: a shown server error stays", async () => {
      const onCommit = vi.fn<Fn>();
      function Latest() {
        const [d, setD] = useState(1);
        return (
          <Form.Root data-testid="form" errors={{ quantity: "Only 24 left." }}>
            <Field.Root name="quantity">
              <NumberField.Root
                data-testid="root"
                locale="en-US"
                defaultValue={d}
                valueCommitAction={onCommit}
              >
                <Parts />
              </NumberField.Root>
              <Field.Error data-testid="error" />
            </Field.Root>
            <button type="button" onClick={() => setD(5)}>
              change default
            </button>
          </Form.Root>
        );
      }
      render(<Latest />);
      await flushMicrotasks();
      fireEvent.click(screen.getByText("change default"));
      await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
      await flushMicrotasks();
      expect(onCommit).toHaveBeenCalledWith(5, expect.objectContaining({ reason: "platform" }));
      expect(input().value).toBe("5");
      expect(screen.getByTestId("error")).toHaveTextContent("Only 24 left.");
    });

    it("two channels: the commit pends on Root, Input and button; the Field's data-pending follows the form", async () => {
      const d = deferred();
      render(
        <Field.Root name="quantity" data-testid="field">
          <NumberField.Root
            data-testid="root"
            locale="en-US"
            defaultValue={1}
            valueCommitAction={() => d.promise}
          >
            <Parts />
          </NumberField.Root>
        </Field.Root>,
      );
      press(inc());
      await flushMicrotasks();
      expectPending(root());
      expectPending(input());
      expectPending(inc());
      expectNotPending(screen.getByTestId("field"));
      await act(async () => d.resolve());
    });

    it("Field.Root required: the hidden input is required; an empty commit is valueMissing, mirrored", async () => {
      render(
        <Field.Root name="quantity" required data-testid="field">
          <NumberField.Root locale="en-US" defaultValue={1}>
            <NumberField.Input data-testid="input" />
          </NumberField.Root>
        </Field.Root>,
      );
      await flushMicrotasks();
      expect(screen.getByTestId("field")).toHaveAttribute("data-required", "");
      typeText("");
      blur();
      await flushMicrotasks();
      expect(hidden().validity.valueMissing).toBe(true);
      expect(input().validationMessage).toBe(hidden().validationMessage);
      expect(input().validationMessage).not.toBe("");
    });
  });

  // --- Announcements -------------------------------------------------------------------------------

  describe("announcements", () => {
    it("ariaNotify on the visible input per key press, wheel, click and hold release; never per tick or for a typed commit", async () => {
      const notify = vi.fn();
      (Element.prototype as unknown as { ariaNotify?: unknown }).ariaNotify = notify;
      try {
        vi.useFakeTimers();
        render(
          <Fixture
            mode="uncontrolled"
            initial={1000}
            rootProps={{
              stepOnWheel: true,
              announce: (value, state) => (value === 1003 ? null : `now ${state.text}`),
            }}
          />,
        );
        key("ArrowUp");
        expect(notify).toHaveBeenLastCalledWith("now 1,001");
        expect(notify.mock.contexts[0]).toBe(input());
        input().focus();
        act(() => {
          input().dispatchEvent(new WheelEvent("wheel", { deltaY: -1, cancelable: true }));
        });
        expect(notify).toHaveBeenLastCalledWith("now 1,002");
        act(() => {
          fireEvent.click(inc(), { detail: 0 });
        });
        // 1003: the consumer's `announce` returned null.
        expect(notify).toHaveBeenCalledTimes(2);
        pointer("pointerDown", inc());
        act(() => vi.advanceTimersByTime(520));
        expect(notify).toHaveBeenCalledTimes(2);
        pointer("pointerUp", inc());
        expect(notify).toHaveBeenCalledTimes(3);
        expect(notify).toHaveBeenLastCalledWith("now 1,007");
        typeText("5");
        blur();
        expect(notify).toHaveBeenCalledTimes(3);
        await act(async () => {
          await vi.runOnlyPendingTimersAsync();
        });
      } finally {
        delete (Element.prototype as unknown as { ariaNotify?: unknown }).ariaNotify;
      }
    });

    // #113 A1
    it("without ariaNotify, steps announce nothing and insert no live region", () => {
      vi.useFakeTimers();
      render(<Fixture mode="uncontrolled" />);
      expect(() => key("ArrowUp")).not.toThrow();
      act(() => vi.advanceTimersByTime(2000));
      expect(input()).toHaveValue("2");
      expect(document.querySelector('[role="status"], [aria-live]')).toBeNull();
    });
  });

  // --- Function props / render ---------------------------------------------------------------------

  describe("function props and render", () => {
    it("every part receives its documented state", async () => {
      const d = deferred();
      const buttonStates: NumberFieldButtonState[] = [];
      render(
        <NumberField.Root
          data-testid="root"
          locale="en-US"
          defaultValue={5}
          max={6}
          required
          valueCommitAction={() => d.promise}
          className={(s) => (s.pending ? "pending" : "idle")}
        >
          {(s: NumberFieldState) => (
            <>
              <span data-testid="text">{`${s.text}|${String(s.value)}|${s.required}`}</span>
              <NumberField.Label data-testid="label" className={(l) => `label-${l.text}`}>
                Q
              </NumberField.Label>
              <NumberField.Input
                data-testid="input"
                style={(i) => ({ width: `${i.text.length}ch` })}
              />
              <NumberField.Increment
                data-testid="inc"
                className={(b) => {
                  buttonStates.push(b);
                  return b.disabled ? "off" : "on";
                }}
              >
                {(b) => (b.pending ? "…" : "+")}
              </NumberField.Increment>
            </>
          )}
        </NumberField.Root>,
      );
      expect(screen.getByTestId("text")).toHaveTextContent("5|5|true");
      expect(screen.getByTestId("label")).toHaveClass("label-5");
      expect(input().style.width).toBe("1ch");
      expect(inc()).toHaveClass("on");
      press(inc());
      await flushMicrotasks();
      expect(root()).toHaveClass("pending");
      expect(inc()).toHaveTextContent("…");
      expect(inc()).toHaveClass("off");
      expect(buttonStates.at(-1)).toEqual({ pending: true, disabled: true, readOnly: false });
      await act(async () => d.resolve());
      expect(root()).toHaveClass("idle");
    });

    it("render: a search input keeps the handlers and the hidden sibling; a button rendered as <a> gets no type", async () => {
      const onCommit = vi.fn<Fn>();
      render(
        <NumberField.Root locale="en-US" defaultValue={1} valueCommitAction={onCommit}>
          <NumberField.Input
            data-testid="input"
            render={<input type="search" className="x" />}
            className="y"
          />
          <NumberField.Increment data-testid="inc" render={<a href="#inc" />} />
        </NumberField.Root>,
      );
      expect(input().type).toBe("search");
      expect(input()).toHaveClass("x");
      expect(input()).toHaveClass("y");
      expect(hidden().type).toBe("number");
      expect(inc()).not.toHaveAttribute("type");
      expect(inc().tagName).toBe("A");
      key("ArrowUp");
      await flushMicrotasks();
      expect(onCommit).toHaveBeenCalledWith(2, expect.anything());
    });
  });
});

// #220, conventions 3.3.1 and design 4.1: an uncontrolled commit of an invalid typed value calls
// both actions, writes nothing and keeps the draft; the hidden input holds the draft's number.
describe("NumberField: an invalid typed value stays a draft (#220)", () => {
  type CommitFn = (
    next: number | null,
    details: NumberFieldValueCommitDetails & Rejectable,
  ) => unknown;

  function Inline({
    change,
    commit,
    seen,
    ...props
  }: Omit<NumberFieldRootProps, "valueChangeAction" | "valueCommitAction"> & {
    change?: Fn;
    commit?: CommitFn;
    seen?: NumberFieldState[];
  }) {
    return (
      <form data-testid="form">
        <Field.Root name="qty">
          <NumberField.Root
            data-testid="root"
            locale="en-US"
            defaultValue={5}
            min={1}
            className={(state) => {
              seen?.push(state);
              return undefined;
            }}
            {...(change === undefined ? {} : { valueChangeAction: change })}
            {...(commit === undefined ? {} : { valueCommitAction: commit })}
            {...props}
          >
            <Parts />
          </NumberField.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
      </form>
    );
  }

  it("typed out of range: both actions with valid: false, the draft stays, state.value and the hidden input", async () => {
    const change = vi.fn<Fn>();
    const commit = vi.fn<CommitFn>();
    const seen: NumberFieldState[] = [];
    render(<Inline change={change} commit={commit} seen={seen} />);
    input().focus();
    typeText("0");
    key("Enter");
    await flushMicrotasks(2);
    expect(change).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(change.mock.calls[0]![0]).toBe(0);
    expect(commit.mock.calls[0]![0]).toBe(0);
    expect(JSON.stringify(change.mock.calls[0]![1])).toBe(
      '{"reason":"activate","source":"input","valid":false}',
    );
    expect(commit.mock.calls[0]![1].valid).toBe(false);
    expect(input().value).toBe("0");
    expect(seen.at(-1)).toMatchObject({ value: 5, text: "0", pending: false });
    expect(hidden().value).toBe("0");
    expect(hidden().validity.rangeUnderflow).toBe(true);
    expect(input().validationMessage).toBe(hidden().validationMessage);
    expect(input().validationMessage).not.toBe("");
    // Blur on the unchanged draft: nothing more.
    blur();
    await flushMicrotasks();
    expect(commit).toHaveBeenCalledTimes(1);
    expect(input().value).toBe("0");
    expect(hidden().value).toBe("0");
    // A submission attempt shows the Field's error for the draft.
    act(() => (screen.getByTestId("form") as HTMLFormElement).requestSubmit());
    await flushMicrotasks();
    expect(screen.getByTestId("error")).not.toBeEmptyDOMElement();
    expect(new FormData(screen.getByTestId("form") as HTMLFormElement).get("qty")).toBe("0");
  });

  it("pending: data-pending on the Root during the invalid dispatch", async () => {
    const d = deferred();
    render(<Inline commit={() => d.promise} />);
    typeText("0");
    blur();
    expectPending(root());
    await act(async () => d.resolve());
    expectNotPending(root());
    expect(input().value).toBe("0");
  });

  it("a later failure rolls back to the saved number, not to the invalid one", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const commit = vi.fn<CommitFn>(async (next, details) => {
      if (!details.valid) return;
      if (next === 7) details.reject();
    });
    render(<Inline commit={commit} />);
    typeText("0");
    blur();
    await flushMicrotasks();
    typeText("7");
    blur();
    await flushMicrotasks(2);
    expect(commit).toHaveBeenCalledTimes(2);
    expect(input().value).toBe("5");
    expect(hidden().value).toBe("5");
    expect(reportError).not.toHaveBeenCalled();
  });

  it("empty with required: the empty draft is kept, hidden empty and valueMissing", async () => {
    const commit = vi.fn<CommitFn>();
    const seen: NumberFieldState[] = [];
    render(<Inline commit={commit} required seen={seen} />);
    typeText("");
    blur();
    await flushMicrotasks();
    expect(commit).toHaveBeenCalledExactlyOnceWith(null, expect.anything());
    expect(commit.mock.calls[0]![1].valid).toBe(false);
    expect(input().value).toBe("");
    expect(hidden().value).toBe("");
    expect(hidden().validity.valueMissing).toBe(true);
    expect(seen.at(-1)).toMatchObject({ value: 5, text: "" });
  });

  it("Escape on a kept draft: the saved number, the hidden input back to it, consumed", async () => {
    render(<Inline commit={() => undefined} />);
    input().focus();
    typeText("0");
    key("Enter");
    await flushMicrotasks();
    const notPrevented = key("Escape");
    expect(notPrevented).toBe(false);
    expect(input().value).toBe("5");
    expect(hidden().value).toBe("5");
    expect(hidden().validity.valid).toBe(true);
    expect(input().validationMessage).toBe("");
  });

  it("an edit that is still invalid dispatches again; a lifted constraint makes it a normal commit", async () => {
    const commit = vi.fn<CommitFn>();
    const seen: NumberFieldState[] = [];
    const { rerender } = render(<Inline commit={commit} seen={seen} />);
    typeText("0");
    blur();
    await flushMicrotasks();
    typeText("-1");
    blur();
    await flushMicrotasks();
    expect(commit.mock.calls.map(([n, d]) => [n, d.valid])).toEqual([
      [0, false],
      [-1, false],
    ]);
    rerender(<Inline commit={commit} seen={seen} min={-5} />);
    blur();
    await flushMicrotasks();
    expect(commit.mock.calls.map(([n, d]) => [n, d.valid])).toEqual([
      [0, false],
      [-1, false],
      [-1, true],
    ]);
    expect(seen.at(-1)).toMatchObject({ value: -1, text: "-1" });
  });

  it("a step from a kept draft: steps from the parsed draft, a normal gesture, the draft is gone", async () => {
    const commit = vi.fn<CommitFn>();
    const seen: NumberFieldState[] = [];
    render(<Inline commit={commit} seen={seen} max={10} />);
    input().focus();
    typeText("0");
    key("Enter");
    await flushMicrotasks();
    key("ArrowUp");
    await flushMicrotasks();
    expect(commit.mock.calls.map(([n, d]) => [n, d.source, d.valid])).toEqual([
      [0, "input", false],
      [1, "keyboard", true],
    ]);
    expect(input().value).toBe("1");
    expect(hidden().value).toBe("1");
    expect(seen.at(-1)).toMatchObject({ value: 1, text: "1" });
  });

  it("a step made invalid by validate is written as before", async () => {
    const commit = vi.fn<CommitFn>();
    const seen: NumberFieldState[] = [];
    render(
      <form>
        <Field.Root name="qty" validate={(v) => (v === "6" ? "Not six." : null)}>
          <NumberField.Root
            locale="en-US"
            defaultValue={5}
            valueCommitAction={commit}
            className={(state) => {
              seen.push(state);
              return undefined;
            }}
          >
            <Parts />
          </NumberField.Root>
        </Field.Root>
      </form>,
    );
    press(inc());
    await flushMicrotasks();
    expect(commit.mock.calls[0]![1].valid).toBe(false);
    expect(seen.at(-1)).toMatchObject({ value: 6, text: "6" });
    expect(hidden().value).toBe("6");
  });

  it("reset: the kept draft is dropped, the hidden input holds the reset target", async () => {
    const commit = vi.fn<CommitFn>();
    render(<Inline commit={commit} />);
    typeText("0");
    blur();
    await flushMicrotasks();
    await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
    await flushMicrotasks();
    expect(input().value).toBe("5");
    expect(hidden().value).toBe("5");
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it.each(["readOnly", "disabled"] as const)("%s turning on drops the kept draft", async (prop) => {
    const commit = vi.fn<CommitFn>();
    const { rerender } = render(<Inline commit={commit} />);
    typeText("0");
    blur();
    await flushMicrotasks();
    rerender(<Inline commit={commit} {...{ [prop]: true }} />);
    expect(input().value).toBe("5");
    expect(hidden().value).toBe("5");
    rerender(<Inline commit={commit} />);
    expect(input().value).toBe("5");
  });

  it("return details.reject() on the invalid dispatch: the draft is dropped, one dismiss notice", async () => {
    const change = vi.fn<Fn>();
    render(<Inline change={change} commit={async (_n, details) => details.reject()} />);
    typeText("0");
    blur();
    await flushMicrotasks(3);
    expect(input().value).toBe("5");
    expect(hidden().value).toBe("5");
    expect(change.mock.calls.map(([n, d]) => [n, d.reason, d.valid])).toEqual([
      [0, "activate", false],
      [5, "dismiss", true],
    ]);
  });

  it("a rejection after the user typed more: the newer draft stays, no dismiss notice", async () => {
    const change = vi.fn<Fn>();
    const d = deferred();
    render(
      <Inline
        change={change}
        commit={async (_n, details) => {
          await d.promise;
          details.reject();
        }}
      />,
    );
    typeText("0");
    blur();
    typeText("3");
    await act(async () => d.resolve());
    await flushMicrotasks();
    expect(input().value).toBe("3");
    expect(change).toHaveBeenCalledTimes(1);
  });

  it("overlap: valid A in flight, invalid B, A resolves: the value is A, the input shows B", async () => {
    const a = deferred();
    const seen: NumberFieldState[] = [];
    render(
      <Inline
        seen={seen}
        commit={async (next) => {
          if (next === 8) await a.promise;
        }}
      />,
    );
    typeText("8");
    blur();
    typeText("0");
    blur();
    await flushMicrotasks();
    expect(hidden().value).toBe("0");
    await act(async () => a.resolve());
    await flushMicrotasks();
    expect(input().value).toBe("0");
    expect(hidden().value).toBe("0");
    expect(seen.at(-1)).toMatchObject({ value: 8, text: "0", pending: false });
    key("Escape");
    expect(input().value).toBe("8");
    expect(hidden().value).toBe("8");
  });

  it("controlled: unchanged, the draft is cleared and a non-adopting parent shows its value", async () => {
    const commit = vi.fn<CommitFn>();
    render(<Inline commit={commit} defaultValue={undefined} value={5} />);
    typeText("0");
    blur();
    await flushMicrotasks();
    expect(commit.mock.calls[0]![1].valid).toBe(false);
    expect(input().value).toBe("5");
    expect(hidden().value).toBe("5");
  });

  it("no action prop: the invalid draft is kept; a valid one commits", async () => {
    const seen: NumberFieldState[] = [];
    render(<Inline seen={seen} />);
    typeText("0");
    blur();
    await flushMicrotasks();
    expect(input().value).toBe("0");
    expect(seen.at(-1)).toMatchObject({ value: 5, text: "0" });
    typeText("3");
    blur();
    await flushMicrotasks();
    expect(seen.at(-1)).toMatchObject({ value: 3, text: "3" });
    expect(hidden().value).toBe("3");
  });

  // #251 (conventions 2.3, "Action prop means the consumer's"): with no `valueCommitAction`
  // there is no commit to run for an invalid draft, so nothing is pending for a save elsewhere.
  it("no action prop, a save pending elsewhere: the invalid draft is kept and nothing is pending", async () => {
    const unrelated = unrelatedAction();
    const user = setupUser();
    const seen: NumberFieldState[] = [];
    render(
      <>
        <unrelated.Unrelated />
        <Inline seen={seen} />
      </>,
    );
    await unrelated.start(user);
    input().focus();
    typeText("0");
    blur();
    await flushMicrotasks(2);
    expect(unrelated.busy()).toBe(true);
    expect(input().value).toBe("0");
    expect(seen.at(-1)).toMatchObject({ value: 5, text: "0", pending: false });
    expectNotPending(screen.getByTestId("root"));
    await unrelated.settle();
    expect(input().value).toBe("0");
  });

  it("valueChangeAction only: it hears the invalid draft with valid: false; the draft is kept, nothing is committed", async () => {
    const change = vi.fn<Fn>();
    const seen: NumberFieldState[] = [];
    render(<Inline change={change} seen={seen} />);
    input().focus();
    typeText("0");
    blur();
    await flushMicrotasks(2);
    expect(change).toHaveBeenCalledTimes(1);
    expect(change.mock.calls[0]![0]).toBe(0);
    expect(change.mock.calls[0]![1].valid).toBe(false);
    expect(input().value).toBe("0");
    expect(seen.at(-1)).toMatchObject({ value: 5, text: "0", pending: false });
  });

  // The preview channel ends on the shown value (design 4.1): a kept draft whose number
  // valueChangeAction heard, ended without a step of its own, sends one "dismiss".
  describe("the preview channel ends on the shown value", () => {
    const heard = (change: ReturnType<typeof vi.fn<Fn>>) =>
      change.mock.calls.map(([n, d]) => [n, d.reason, d.valid]);

    async function keep(change: ReturnType<typeof vi.fn<Fn>>, props = {}) {
      const view = render(<Inline change={change} commit={() => undefined} {...props} />);
      input().focus();
      typeText("0");
      key("Enter");
      await flushMicrotasks();
      expect(heard(change)).toEqual([[0, "activate", false]]);
      return view;
    }

    it("Escape: one dismiss of the saved number", async () => {
      const change = vi.fn<Fn>();
      await keep(change);
      key("Escape");
      await flushMicrotasks();
      expect(heard(change)).toEqual([
        [0, "activate", false],
        [5, "dismiss", true],
      ]);
      expect(change.mock.calls[1]![1].source).toBeNull();
    });

    it.each(["readOnly", "disabled"] as const)("%s turning on: one dismiss", async (prop) => {
      const change = vi.fn<Fn>();
      const { rerender } = await keep(change);
      rerender(<Inline change={change} commit={() => undefined} {...{ [prop]: true }} />);
      await flushMicrotasks();
      expect(heard(change).slice(1)).toEqual([[5, "dismiss", true]]);
      expect(input().value).toBe("5");
    });

    it("a reset to the shown value: one dismiss", async () => {
      const change = vi.fn<Fn>();
      await keep(change);
      await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
      await flushMicrotasks();
      expect(heard(change).slice(1)).toEqual([[5, "dismiss", true]]);
    });

    it("a reset to another value: its own platform step, no dismiss", async () => {
      const change = vi.fn<Fn>();
      const commit = vi.fn<CommitFn>();
      render(<Inline change={change} commit={commit} />);
      typeText("8");
      blur();
      await flushMicrotasks();
      typeText("0");
      blur();
      await flushMicrotasks();
      await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
      await flushMicrotasks();
      expect(heard(change)).toEqual([
        [8, "activate", true],
        [0, "activate", false],
        [5, "platform", true],
      ]);
      expect(input().value).toBe("5");
    });

    it("an edit sends none; a step reports itself", async () => {
      const change = vi.fn<Fn>();
      await keep(change, { max: 10 });
      typeText("2");
      await flushMicrotasks();
      expect(change).toHaveBeenCalledTimes(1);
      key("Escape");
      await flushMicrotasks();
      // An ordinary draft was never heard: its Escape sends nothing.
      expect(change).toHaveBeenCalledTimes(1);
      typeText("0");
      key("Enter");
      await flushMicrotasks();
      key("ArrowUp");
      await flushMicrotasks();
      expect(heard(change)).toEqual([
        [0, "activate", false],
        [0, "activate", false],
        [1, "activate", true],
      ]);
    });

    it("controlled: nothing kept, no dismiss", async () => {
      const change = vi.fn<Fn>();
      render(<Inline change={change} defaultValue={undefined} value={5} />);
      input().focus();
      typeText("0");
      key("Enter");
      await flushMicrotasks();
      key("Escape");
      await flushMicrotasks();
      expect(heard(change)).toEqual([[0, "activate", false]]);
    });
  });

  describe("a writing commit A in flight, then a kept draft S", () => {
    function setupOverlap() {
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const change = vi.fn<Fn>();
      const a = deferred();
      const s = deferred();
      render(
        <Inline
          change={change}
          commit={async (next, details) => {
            if (next === 8) {
              try {
                await a.promise;
              } catch {
                details.reject();
              }
              return;
            }
            try {
              await s.promise;
            } catch {
              details.reject();
            }
          }}
        />,
      );
      typeText("8");
      blur();
      typeText("0");
      blur();
      return { change, a, s };
    }
    const dismisses = (change: ReturnType<typeof vi.fn<Fn>>) =>
      change.mock.calls.filter(([, d]) => d.reason === "dismiss").map(([n]) => n);

    it("S rejects, then A rejects: exactly one dismiss, of the saved number", async () => {
      const { change, a, s } = setupOverlap();
      await act(async () => s.reject(new Error("s")));
      await flushMicrotasks(2);
      await act(async () => a.reject(new Error("a")));
      await flushMicrotasks(2);
      expect(dismisses(change)).toEqual([5]);
      expect(input().value).toBe("5");
    });

    it("A rejects, then S rejects: exactly one dismiss, of the saved number", async () => {
      const { change, a, s } = setupOverlap();
      await act(async () => a.reject(new Error("a")));
      await flushMicrotasks(2);
      await act(async () => s.reject(new Error("s")));
      await flushMicrotasks(2);
      expect(dismisses(change)).toEqual([5]);
      expect(input().value).toBe("5");
    });

    it("S rejects, then A resolves: one dismiss, of A, once A is written", async () => {
      const { change, a, s } = setupOverlap();
      await act(async () => s.reject(new Error("s")));
      await flushMicrotasks(2);
      expect(dismisses(change)).toEqual([]);
      await act(async () => a.resolve());
      await flushMicrotasks(2);
      expect(dismisses(change)).toEqual([8]);
      expect(input().value).toBe("8");
    });
  });

  // #270 safety net (use-step-commit.ts, SC11): a stateless rejection reports the end of its
  // kept draft only when no writing commit began after it. A writing commit that does not drop the
  // kept draft: the release of a hold that was held while the draft was typed and committed.
  it("a kept draft S, then a hold's release commits W (the draft stays), S rejects, W resolves: no dismiss notice", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const change = vi.fn<Fn>();
    const s = deferred();
    const w = deferred();
    const commit = vi.fn<CommitFn>(async (next, details) => {
      if (next === 0) {
        try {
          await s.promise;
        } catch {
          details.reject();
        }
        return;
      }
      await w.promise;
    });
    render(<Inline change={change} commit={commit} />);
    // The press steps 5 → 6 and holds; the text typed meanwhile is out of range (min 1).
    pointer("pointerDown", inc());
    expect(input().value).toBe("6");
    typeText("0");
    key("Enter");
    await flushMicrotasks();
    expect(commit.mock.calls.map(([n]) => n)).toEqual([0]);
    pointer("pointerUp", inc());
    await flushMicrotasks();
    expect(commit.mock.calls.map(([n]) => n)).toEqual([0, 6]);
    await act(async () => s.reject(new Error("s")));
    await flushMicrotasks(2);
    await act(async () => w.resolve());
    await flushMicrotasks(2);
    expect(change.mock.calls.filter(([, d]) => d.reason === "dismiss")).toEqual([]);
    expect(input().value).toBe("6");
  });

  // #270 safety net (use-step-commit.ts `commitStateless`): the stateless dispatch holds `live` on
  // screen, so it must show what is shown now, not an earlier gesture's value (here a + press
  // whose commit was rejected). Today every path that changes the shown value also writes `live`
  // (the rollback's "dismiss" step runs while the commit still holds), so this row pins the
  // outcome rather than the `setLive` call (memo/developer/refactor-270-tests.md, SC9).
  it("an invalid draft committed while its action pends shows the value, not an earlier rejected gesture's", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const seen: NumberFieldState[] = [];
    const s = deferred();
    render(
      <Inline
        seen={seen}
        commit={async (next, details) => {
          if (next === 6) details.reject();
          else await s.promise;
        }}
      />,
    );
    press(inc());
    await flushMicrotasks(3);
    expect(seen.at(-1)).toMatchObject({ value: 5, pending: false });
    typeText("0");
    key("Enter");
    await flushMicrotasks();
    expect(seen.at(-1)).toMatchObject({ value: 5, text: "0", pending: true });
    await act(async () => s.resolve());
    await flushMicrotasks(2);
    expect(seen.at(-1)).toMatchObject({ value: 5, text: "0", pending: false });
  });
});

// #200, the consistency alignment (conventions 3.6, 4.1 rule 5, 9.5).
describe("NumberField alignment rows", () => {
  it("state.invalid equals data-invalid on the Root and the Input", async () => {
    let seen: NumberFieldState | undefined;
    render(
      <Form.Root errors={{ qty: "Too many" }}>
        <Field.Root name="qty">
          <Field.Label>Quantity</Field.Label>
          <NumberField.Root
            data-testid="root"
            className={(s: NumberFieldState) => {
              seen = s;
              return "";
            }}
          >
            <NumberField.Input data-testid="input" />
          </NumberField.Root>
        </Field.Root>
      </Form.Root>,
    );
    await act(async () => {});
    expect(root()).toHaveAttribute("data-invalid", "");
    expect(input()).toHaveAttribute("data-invalid", "");
    expect(seen?.invalid).toBe(true);
  });

  it("state.invalid is false outside a Field", () => {
    const className = vi.fn<(s: NumberFieldState) => string>(() => "");
    render(
      <NumberField.Root className={className}>
        <NumberField.Input aria-label="Quantity" />
      </NumberField.Root>,
    );
    expect(className).toHaveBeenLastCalledWith(expect.objectContaining({ invalid: false }));
  });

  it.each(["own", "field"] as const)(
    "disabled submission (%s): the hidden input posts nothing",
    async (source) => {
      const field = (disabled: boolean) => (
        <NumberField.Root name="qty" defaultValue={3} disabled={disabled}>
          <NumberField.Input aria-label="Quantity" />
        </NumberField.Root>
      );
      const ui =
        source === "own" ? (
          field(true)
        ) : (
          <Field.Root name="qty" disabled>
            {field(false)}
          </Field.Root>
        );
      render(<form data-testid="form">{ui}</form>);
      await act(async () => {});
      expect([...new FormData(screen.getByTestId("form") as HTMLFormElement)]).toEqual([]);
    },
  );

  it("an Input with no NumberField.Label and no other name warns once", async () => {
    const error = silenceErrors();
    render(
      <>
        <NumberField.Root>
          <NumberField.Input />
        </NumberField.Root>
        <NumberField.Root>
          <NumberField.Label>Named</NumberField.Label>
          <NumberField.Input />
        </NumberField.Root>
        <NumberField.Root>
          <NumberField.Input aria-label="Named too" />
        </NumberField.Root>
      </>,
    );
    await act(async () => {});
    const calls = error.mock.calls.filter(([m]) => String(m).includes("no accessible name"));
    expect(calls).toHaveLength(1);
    expect(String(calls[0]?.[0])).toMatch(/^NumberField\.Input: /);
  });
});

// Conventions 4.1 rule 2: the Label's state is the Root's, `invalid` included.
describe("NumberField.Label data-invalid", () => {
  it("renders data-invalid while the Field shows an error", async () => {
    render(
      <Form.Root errors={{ qty: "Too many" }}>
        <Field.Root name="qty">
          <NumberField.Root>
            <NumberField.Label data-testid="nf-label">Quantity</NumberField.Label>
            <NumberField.Input />
          </NumberField.Root>
        </Field.Root>
      </Form.Root>,
    );
    await act(async () => {});
    expect(screen.getByTestId("nf-label")).toHaveAttribute("data-invalid", "");
  });

  it("renders no data-invalid outside a Field", () => {
    render(
      <NumberField.Root>
        <NumberField.Label data-testid="nf-label">Quantity</NumberField.Label>
        <NumberField.Input />
      </NumberField.Root>,
    );
    expect(screen.getByTestId("nf-label")).not.toHaveAttribute("data-invalid");
  });
});

describeStrictStyle([
  {
    name: "NumberField's hidden <input type=number>",
    ui: (
      <NumberField.Root defaultValue={3} name="count">
        <NumberField.Label>Count</NumberField.Label>
        <NumberField.Input />
      </NumberField.Root>
    ),
    select: (r) => r.querySelector("input[type=number]"),
    tokens: "visually-hidden",
  },
]);
