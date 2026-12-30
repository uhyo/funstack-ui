// The `disabled` branch helpers (conventions 1.2, #158): which renders take native `disabled` and
// which `aria-disabled`, and how the branch meets a pure trigger's pending `aria-disabled`. The
// parts' own tests cover the rendered behaviour; this table pins the rule in one place.
import type { ComponentPropsWithRef, ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { PlainButton } from "../__tests__/helpers.js";
import {
  availability,
  cancelClick,
  disabledButton,
  pendingAriaDisabled,
  renderElement,
} from "./render-element.js";
import type { RenderProp } from "./types.js";

type Render = RenderProp<ComponentPropsWithRef<"button">, object> | undefined;

const renders: readonly (readonly [string, Render])[] = [
  ["no render", undefined],
  ["the function form", (props) => <button {...props} />],
  ["a host <button>", <button key="b" />],
  ["a host <input>", <input key="i" type="submit" />],
  ["a component", <PlainButton key="c" />],
  ["a host <a>", <a key="a" href="#x" />],
  ["a host <div>", <div key="d" />],
];

const NATIVE = { disabled: true };
const ARIA = { disabled: undefined, "aria-disabled": true };
/** `availability` results: disabled, and enabled. */
const OFF = { disabled: true, unavailable: true };
const ON = { disabled: false, unavailable: false };

describe("disabledButton", () => {
  // [render, handlesClick true (the part's handler is the action), handlesClick false (browser)]
  const expected: Record<string, readonly [object, object]> = {
    "no render": [NATIVE, NATIVE],
    "the function form": [NATIVE, NATIVE],
    "a host <button>": [NATIVE, NATIVE],
    "a host <input>": [ARIA, NATIVE],
    "a component": [ARIA, NATIVE],
    "a host <a>": [ARIA, ARIA],
    "a host <div>": [ARIA, ARIA],
  };

  it.each(renders)("%s: the branch by who runs the click", (name, render) => {
    const [own, browser] = expected[name]!;
    expect(disabledButton(render, OFF).props).toEqual(own);
    expect(disabledButton(render, OFF, { handlesClick: false }).props).toEqual(browser);
  });

  it.each(renders)("%s: alwaysFocusable is aria-disabled in every case", (_, render) => {
    for (const handlesClick of [true, false]) {
      expect(disabledButton(render, OFF, { handlesClick, alwaysFocusable: true }).props).toEqual(
        ARIA,
      );
    }
  });

  it.each(renders)("%s: enabled owns nothing but an absent attribute", (_, render) => {
    for (const handlesClick of [true, false]) {
      const result = disabledButton(render, ON, { handlesClick });
      expect(result.props.disabled).not.toBe(true);
      expect(result.props["aria-disabled"]).toBeUndefined();
      expect(result.invoker).toBe(true);
    }
  });

  it("invoker is false only in the aria branch while disabled", () => {
    expect(disabledButton(<PlainButton />, OFF).invoker).toBe(false);
    expect(disabledButton(<PlainButton />, OFF, { handlesClick: false }).invoker).toBe(true);
    expect(disabledButton(undefined, OFF).invoker).toBe(true);
  });

  it("an unavailable part that is not natively disabled is no invoker (3.6.2 rule 5)", () => {
    // Ignoring while pending, or an outer part's `aria-disabled`: not disabled, but unavailable.
    const ignoring = { disabled: false, unavailable: true };
    expect(disabledButton(undefined, ignoring).invoker).toBe(false);
    expect(disabledButton(undefined, ignoring, { handlesClick: false }).invoker).toBe(false);
    expect(disabledButton(undefined, ignoring).props).toEqual({ disabled: false });
  });
});

describe("availability (conventions 3.6.2)", () => {
  it("joins the part's own disabled, the render element's and an outer part's", () => {
    expect(availability({}, undefined, { disabled: false })).toEqual(ON);
    expect(availability({}, undefined, { disabled: true })).toEqual(OFF);
    // Rule 3: the `render` element's `disabled`, host or component.
    expect(availability({}, <button disabled />, { disabled: false })).toEqual(OFF);
    expect(availability({}, <PlainButton disabled />, { disabled: false })).toEqual(OFF);
    expect(availability({}, <button disabled={false} />, { disabled: false })).toEqual(ON);
    // The function form has no element to read.
    expect(availability({}, () => null, { disabled: false })).toEqual(ON);
    // Rule 4: an outer part's native branch, its focusable branch or its pending `"ignore"`.
    expect(availability({ disabled: true }, undefined, { disabled: false })).toEqual(OFF);
    for (const value of [true, "true"]) {
      expect(availability({ "aria-disabled": value }, undefined, { disabled: false })).toEqual({
        disabled: false,
        unavailable: true,
      });
    }
    expect(availability({ "aria-disabled": "false" }, undefined, { disabled: false })).toEqual(ON);
  });
});

describe("renderElement's `unavailable` (conventions 3.6.2 rule 6)", () => {
  const library = vi.fn();
  const element = vi.fn();
  const pass = vi.fn();
  const render = (unavailable: Parameters<typeof renderElement>[0]["unavailable"]) =>
    renderElement<ComponentPropsWithRef<"button">, object>({
      defaultElement: "button",
      render: <button onClick={element} />,
      state: {},
      className: undefined,
      style: undefined,
      children: undefined,
      props: { onClick: pass, commandfor: "d", command: "show-modal" },
      libraryProps: { onClick: library },
      ref: undefined,
      unavailable,
    }) as ReactElement<ComponentPropsWithRef<"button"> & { commandfor?: string }>;

  it("keeps every handler while available", () => {
    const props = render(false).props;
    props.onClick?.({ preventDefault() {} } as never);
    expect([element.mock.calls.length, pass.mock.calls.length, library.mock.calls.length]).toEqual([
      1, 1, 1,
    ]);
    expect(props.commandfor).toBe("d");
  });

  it("makes cancelClick the only onClick, and drops the invoker attributes", () => {
    element.mockClear();
    pass.mockClear();
    library.mockClear();
    const props = render(true).props;
    expect(props.onClick).toBe(cancelClick);
    expect(props.commandfor).toBeUndefined();
    expect("commandfor" in props).toBe(true);
    const prevent = vi.fn();
    props.onClick?.({ preventDefault: prevent } as never);
    expect(prevent).toHaveBeenCalledOnce();
    expect(element).not.toHaveBeenCalled();
    expect(pass).not.toHaveBeenCalled();
    expect(library).not.toHaveBeenCalled();
  });

  it("takes a handler of its own (the summary Triggers)", () => {
    const own = vi.fn();
    expect(render(own).props.onClick).toBe(own);
  });

  it("ignoresNow: decided at the click, every onClick or none", () => {
    let ignoring = true;
    element.mockClear();
    pass.mockClear();
    library.mockClear();
    const props = renderElement<ComponentPropsWithRef<"button">, object>({
      defaultElement: "button",
      render: <button onClick={element} />,
      state: {},
      className: undefined,
      style: undefined,
      children: undefined,
      props: { onClick: pass },
      libraryProps: { onClick: library },
      ref: undefined,
      ignoresNow: () => ignoring,
    }) as ReactElement<ComponentPropsWithRef<"button">>;
    const prevent = vi.fn();
    props.props.onClick?.({ preventDefault: prevent } as never);
    expect(prevent).toHaveBeenCalledOnce();
    expect([element, pass, library].map((fn) => fn.mock.calls.length)).toEqual([0, 0, 0]);
    ignoring = false;
    props.props.onClick?.({ preventDefault: prevent } as never);
    expect(prevent).toHaveBeenCalledOnce();
    expect([element, pass, library].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 1]);
  });
});

describe("ignoresNow: the press", () => {
  it("is cancelled only while ignoring and for the primary button, after every onMouseDown", () => {
    let ignoring = true;
    const calls: string[] = [];
    const { props } = renderElement<ComponentPropsWithRef<"button">, object>({
      defaultElement: "button",
      render: <button onMouseDown={() => calls.push("element")} />,
      state: {},
      className: undefined,
      style: undefined,
      children: undefined,
      props: { onMouseDown: () => calls.push("pass") },
      libraryProps: {},
      ref: undefined,
      ignoresNow: () => ignoring,
    }) as ReactElement<ComponentPropsWithRef<"button">>;
    const press = (button: number) =>
      props.onMouseDown?.({ button, preventDefault: () => calls.push("cancelled") } as never);
    press(0);
    expect(calls).toEqual(["element", "pass", "cancelled"]);
    press(2);
    ignoring = false;
    press(0);
    expect(calls.slice(3)).toEqual(["element", "pass", "element", "pass"]);
  });
});

describe("pendingAriaDisabled", () => {
  it("native disabled wins over pending; the aria branch is true; else the pending rule", () => {
    expect(pendingAriaDisabled({ disabled: true }, true)).toBeUndefined();
    expect(pendingAriaDisabled({ disabled: true }, false)).toBeUndefined();
    expect(pendingAriaDisabled({ disabled: undefined, "aria-disabled": true }, false)).toBe(true);
    expect(pendingAriaDisabled({ disabled: undefined, "aria-disabled": true }, true)).toBe(true);
    expect(pendingAriaDisabled({ disabled: false }, true)).toBe(true);
    expect(pendingAriaDisabled({ disabled: false }, false)).toBeUndefined();
    expect(pendingAriaDisabled({ disabled: undefined, "aria-disabled": undefined }, true)).toBe(
      true,
    );
  });
});
