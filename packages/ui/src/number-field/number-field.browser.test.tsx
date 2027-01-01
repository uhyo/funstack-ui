// NumberField rows that need a real engine (design/components/number-field.md 14.2): real keys
// and the caret, real typing with a locale, the browser's own report on the visible input, a real
// submit inside a Field, Enter's implicit submission, a real wheel and the page scroll, a real
// press-and-hold, the announcements, the accessibility tree (Chromium, CDP), text typed before
// hydration, and no document view transition (also for a rejected commit). Chromium-only through
// CDP (#77): a touch press-and-hold (`Input.dispatchTouchEvent`), IME composition
// (`Input.imeSetComposition`; other engines assert the composing keydown shapes instead), and the
// absence of the "is not focusable" console error (`Log.entryAdded`, with a positive control).
// Runs in Chromium, Firefox and WebKit. Rows wait for the events they cause rather than for time
// (#71).
import { act, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { cdp, userEvent } from "vitest/browser";
import { flushMicrotasks, errorProbe, ErrorWatch, expectReported } from "../__tests__/helpers.js";
import { mouse } from "../__tests__/browser-commands.js";
import { user } from "../__tests__/browser-user.js";
import { browserName, supportsAriaNotify } from "../__tests__/engine.js";
import { ActionErrorProvider } from "../action-error/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { NumberField } from "./index.js";
import type { NumberFieldRootProps, NumberFieldValueChangeDetails } from "./index.js";
import { sleep, spyViewTransitions } from "../__tests__/browser-helpers.js";

type Fn = (next: number | null, details: Omit<NumberFieldValueChangeDetails, "valid">) => unknown;

function Fixture(props: Partial<NumberFieldRootProps>) {
  return (
    <NumberField.Root data-testid="root" locale="en-US" {...props}>
      <NumberField.Label>Quantity</NumberField.Label>
      <NumberField.Decrement data-testid="dec">−</NumberField.Decrement>
      <NumberField.Input data-testid="input" />
      <NumberField.Increment data-testid="inc" style={{ inlineSize: 40, blockSize: 30 }}>
        +
      </NumberField.Increment>
    </NumberField.Root>
  );
}

const input = () => screen.getByTestId("input") as HTMLInputElement;
const hidden = () => input().nextElementSibling as HTMLInputElement;
const inc = () => screen.getByTestId("inc");

async function focusInput(): Promise<void> {
  await act(async () => input().focus());
}

/**
 * The centre of `element` in the top-level page's viewport, which is what CDP `Input.*`
 * coordinates are in: the test runs in an iframe, so each frame's offset (and any scale) is added.
 */
function pagePoint(element: Element): { x: number; y: number } {
  const rect = element.getBoundingClientRect();
  let x = rect.left + rect.width / 2;
  let y = rect.top + rect.height / 2;
  let win: Window = window;
  while (win.frameElement !== null) {
    const frame = win.frameElement as HTMLElement;
    const box = frame.getBoundingClientRect();
    const scale = (box.width - frame.clientLeft * 2) / win.innerWidth || 1;
    x = box.left + frame.clientLeft + x * scale;
    y = box.top + frame.clientTop + y * scale;
    win = win.parent;
  }
  return { x, y };
}

/** Resolves on the next `type` event at `target` (capture), for rows that must not race it. */
function nextEvent(target: EventTarget, type: string): Promise<Event> {
  return new Promise((resolve) => {
    target.addEventListener(type, resolve, { capture: true, once: true });
  });
}

// internal-hooks.md 3.8 rule 13: the effects run, and nobody sees the steps.
it("hidden by the `hidden` attribute while a step button is held: ends on the last step", async () => {
  onTestFinished(() => mouse.releaseHeld());
  const calls: string[] = [];
  const ui = (off: boolean) => (
    <div hidden={off}>
      <Fixture
        defaultValue={5}
        valueChangeAction={(value) => void calls.push(`step ${String(value)}`)}
        valueCommitAction={(value) => void calls.push(`commit ${String(value)}`)}
      />
    </div>
  );
  const { rerender } = render(ui(false));
  const rect = inc().getBoundingClientRect();
  const at = [rect.left + rect.width / 2, rect.top + rect.height / 2] as const;
  await mouse.down(...at);
  // Past the first repeat.
  await expect.poll(() => calls.length).toBeGreaterThan(1);
  rerender(ui(true));
  await expect.poll(() => calls.at(-1)).toMatch(/^commit/);
  const ended = [...calls];
  expect(ended.at(-1)).toBe(ended.at(-2)!.replace("step", "commit"));
  await sleep(200);
  await mouse.up(...at);
  await sleep(50);
  expect(calls).toEqual(ended);
  rerender(ui(false));
  expect(input().value).toBe(ended.at(-1)!.slice("commit ".length));
  await mouse.click(...at);
  await expect.poll(() => calls.length).toBe(ended.length + 2);
});

describe("NumberField (browser)", () => {
  describe("real keys and typing", () => {
    it("Arrow, Page, Home and End step; one commit per press", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture defaultValue={50} min={0} max={100} valueCommitAction={onCommit} />);
      await focusInput();
      const expected: [string, string][] = [
        ["{ArrowUp}", "51"],
        ["{ArrowDown}", "50"],
        ["{PageUp}", "60"],
        ["{PageDown}", "50"],
        ["{Shift>}{ArrowUp}{/Shift}", "60"],
        ["{Home}", "0"],
        ["{End}", "100"],
      ];
      for (const [key, value] of expected) {
        await user.keyboard(key);
        await flushMicrotasks();
        expect(input().value, key).toBe(value);
        expect(hidden().value, key).toBe(value);
      }
      expect(onCommit).toHaveBeenCalledTimes(expected.length);
      expect(onCommit.mock.calls.every(([, d]) => d.source === "keyboard")).toBe(true);
    });

    it("Home / End without bounds move the caret", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture defaultValue={1234} valueCommitAction={onCommit} />);
      await focusInput();
      await user.keyboard("{End}");
      expect(input().selectionStart).toBe(input().value.length);
      await user.keyboard("{Home}");
      expect(input().selectionStart).toBe(0);
      expect(onCommit).not.toHaveBeenCalled();
    });

    it("1,5 under de-DE commits 1.5; under en-US it reverts", async () => {
      const onCommit = vi.fn<Fn>();
      const { unmount } = render(
        <>
          <Fixture locale="de-DE" defaultValue={1} valueCommitAction={onCommit} />
          <button type="button">next</button>
        </>,
      );
      await user.clear(input());
      await user.type(input(), "1,5");
      await user.tab();
      await flushMicrotasks();
      expect(hidden().value).toBe("1.5");
      expect(input().value).toBe("1,5");
      expect(onCommit.mock.calls[0]![0]).toBe(1.5);
      unmount();
      onCommit.mockClear();
      render(
        <>
          <Fixture locale="en-US" defaultValue={1} valueCommitAction={onCommit} />
          <button type="button">next</button>
        </>,
      );
      await user.clear(input());
      await user.type(input(), "1,5");
      await user.tab();
      await flushMicrotasks();
      expect(input().value).toBe("1");
      expect(hidden().value).toBe("1");
      expect(onCommit).not.toHaveBeenCalled();
    });
  });

  it("bare in a form: the browser reports on the visible input, never the hidden one", async () => {
    const submitted = vi.fn();
    render(
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitted();
        }}
      >
        <Fixture name="quantity" defaultValue={1} min={1} />
        <button type="submit">Save</button>{" "}
      </form>,
    );
    let hiddenFocused = false;
    hidden().addEventListener("focus", () => {
      hiddenFocused = true;
    });
    await user.clear(input());
    await user.type(input(), "0");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await flushMicrotasks();
    expect(submitted).not.toHaveBeenCalled();
    expect(hidden().validity.rangeUnderflow).toBe(true);
    expect(input().validationMessage).not.toBe("");
    expect(input().validationMessage).toBe(hidden().validationMessage);
    expect(document.activeElement).toBe(input());
    expect(input().matches(":user-invalid")).toBe(true);
    expect(hiddenFocused).toBe(false);
    // Dismiss the platform bubble: Firefox keeps it over the page and it swallows the next
    // test's clicks. Typing alone does not hide it here (the visible input stays invalid until
    // the draft commits), so commit a valid value.
    await user.clear(input());
    await user.type(input(), "5");
    await user.tab();
  });

  it.runIf(browserName === "chromium")(
    "no 'is not focusable' console error for the hidden input (CDP Log.entryAdded)",
    async () => {
      const session = cdp();
      const entries: string[] = [];
      const onEntry = (event: { entry: { text: string } }) => entries.push(event.entry.text);
      // Files share the page: `Log.enable` sends what the ones before this left in its log.
      await session.send("Log.clear");
      session.on("Log.entryAdded", onEntry);
      await session.send("Log.enable");
      try {
        render(
          <>
            <form data-testid="nf" onSubmit={(e) => e.preventDefault()}>
              <Fixture name="quantity" defaultValue={0} min={1} />
            </form>
            {/* The control: a hidden invalid control Chromium does log for. */}
            <form data-testid="control" onSubmit={(e) => e.preventDefault()}>
              <input name="plain" required style={{ display: "none" }} />
            </form>
          </>,
        );
        await flushMicrotasks();
        await act(async () => {
          (screen.getByTestId("nf") as HTMLFormElement).requestSubmit();
        });
        // The control's message arrives after any message the NumberField submission caused (one
        // ordered channel), so waiting for it bounds the wait without a timeout guess.
        await act(async () => {
          (screen.getByTestId("control") as HTMLFormElement).requestSubmit();
        });
        await vi.waitFor(() =>
          expect(entries.some((text) => text.includes("name='plain'"))).toBe(true),
        );
        expect(entries.filter((text) => text.includes("not focusable"))).toEqual([
          expect.stringContaining("name='plain'"),
        ]);
        expect(document.activeElement).toBe(input());
      } finally {
        session.off("Log.entryAdded", onEntry);
        await session.send("Log.disable");
      }
    },
  );

  it("inside a Field: a step mismatch blocks the submit on the visible input; a real + fixes it", async () => {
    const action = vi.fn<(formData: FormData) => void>();
    render(
      <Form.Root action={action}>
        <Field.Root name="quantity">
          <Field.Label>Quantity</Field.Label>
          <NumberField.Root locale="en-US" min={6} max={120} step={6} defaultValue={6}>
            <NumberField.Decrement>−</NumberField.Decrement>
            <NumberField.Input data-testid="input" />
            <NumberField.Increment data-testid="inc">+</NumberField.Increment>
          </NumberField.Root>
          <Field.Error data-testid="error">
            {({ validity, messages }) =>
              validity.stepMismatch ? "Enter a multiple of six." : messages.join(" ")
            }
          </Field.Error>
        </Field.Root>
        <Form.Submit>Save</Form.Submit>
      </Form.Root>,
    );
    await flushMicrotasks();
    const invalid: Event[] = [];
    input().addEventListener("invalid", (e) => invalid.push(e));
    let hiddenFocused = false;
    hidden().addEventListener("focus", () => {
      hiddenFocused = true;
    });
    await user.clear(input());
    await user.type(input(), "7");
    // Changed, then blurred: `:user-invalid` on the visible input shows the error at once. (Tab
    // first: a click on Save would blur too, and the error appearing between its mousedown and
    // mouseup would move the button away from the pointer in this unstyled layout.)
    await user.tab();
    await flushMicrotasks();
    expect(input().matches(":user-invalid")).toBe(true);
    expect(screen.getByTestId("error")).toHaveTextContent("Enter a multiple of six.");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await flushMicrotasks();
    expect(action).not.toHaveBeenCalled();
    expect(invalid).toHaveLength(1);
    expect(invalid[0]!.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(input());
    expect(input().matches(":user-invalid")).toBe(true);
    expect(hiddenFocused).toBe(false);
    expect(screen.getByTestId("error")).toHaveTextContent("Enter a multiple of six.");

    await user.click(inc());
    await flushMicrotasks();
    expect(input().value).toBe("12");
    expect(screen.queryByTestId("error")).toBeNull();
    expect(input().matches(":user-invalid")).toBe(false);

    await user.click(screen.getByRole("button", { name: "Save" }));
    await flushMicrotasks();
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.calls[0]![0].get("quantity")).toBe("12");
  });

  // #220 (conventions 3.3.1, design 4.1): an invalid typed value stays a draft and the hidden
  // input keeps its number, so the visible input's mirror and `:user-invalid` follow the text.
  it("an invalid typed value stays a draft: :user-invalid and the Field's error while it is kept", async () => {
    const commit = vi.fn<Fn>();
    render(
      <Field.Root name="quantity">
        <Field.Label>Quantity</Field.Label>
        <NumberField.Root locale="en-US" min={1} defaultValue={5} valueCommitAction={commit}>
          <NumberField.Input data-testid="input" />
        </NumberField.Root>
        <Field.Error data-testid="error" />
        <button type="button">Next</button>
      </Field.Root>,
    );
    await flushMicrotasks();
    await user.clear(input());
    await user.type(input(), "0");
    await user.tab();
    await flushMicrotasks();
    expect(commit).not.toHaveBeenCalled();
    expect(input().value).toBe("0");
    expect(hidden().value).toBe("0");
    expect(input().validationMessage).toBe(hidden().validationMessage);
    expect(input().validationMessage).not.toBe("");
    expect(input().matches(":user-invalid")).toBe(true);
    expect(screen.getByTestId("error")).not.toBeEmptyDOMElement();
    // Escape ends the kept draft: the saved number, valid again.
    await act(async () => input().focus());
    await user.keyboard("{Escape}");
    await flushMicrotasks();
    expect(input().value).toBe("5");
    expect(hidden().value).toBe("5");
    expect(input().validity.valid).toBe(true);
    expect(screen.queryByTestId("error")).toBeNull();
    expect(commit).not.toHaveBeenCalled();
  });

  it("Enter submits with the new value", async () => {
    const action = vi.fn<(formData: FormData) => void>();
    render(
      <Form.Root action={action}>
        <Fixture name="quantity" defaultValue={1} />
        <Form.Submit>Save</Form.Submit>
      </Form.Root>,
    );
    await user.clear(input());
    await user.type(input(), "12");
    await user.keyboard("{Enter}");
    await flushMicrotasks();
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.calls[0]![0].get("quantity")).toBe("12");
  });

  describe("wheel", () => {
    /**
     * A real wheel over `element`, inside one `act`, resolved only once the page has received the
     * `wheel` event. Playwright's `mouse.wheel` (behind `userEvent.wheel`) returns when the input
     * is sent, not when it is dispatched: Firefox delivers the wheel event to content
     * asynchronously, so under load it can arrive after the call returns, outside the `act`
     * (CI run 39111246442: the value was still `5` and React logged unwrapped updates).
     */
    async function wheelOver(element: Element, deltaY: number): Promise<void> {
      await act(async () => {
        const delivered = new Promise<void>((resolve) => {
          window.addEventListener("wheel", () => resolve(), { capture: true, once: true });
        });
        await userEvent.wheel(element, { delta: { y: deltaY } });
        await delivered;
      });
      await flushMicrotasks();
    }

    function Tall(props: Partial<NumberFieldRootProps>) {
      return (
        <div>
          <Fixture {...props} />
          <div style={{ blockSize: 4000 }} />
        </div>
      );
    }

    it("focused: steps and the page does not scroll; unfocused: the page scrolls", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Tall defaultValue={5} stepOnWheel valueCommitAction={onCommit} />);
      window.scrollTo(0, 0);
      await focusInput();
      await wheelOver(input(), -100);
      expect(input().value).toBe("6");
      expect(window.scrollY).toBe(0);
      await act(async () => input().blur());
      window.scrollTo(0, 0);
      await wheelOver(input(), 100);
      await vi.waitFor(() => expect(window.scrollY).toBeGreaterThan(0));
      expect(input().value).toBe("6");
      expect(onCommit).toHaveBeenCalledTimes(1);
      window.scrollTo(0, 0);
    });

    it("without the prop the page scrolls either way", async () => {
      render(<Tall defaultValue={5} />);
      window.scrollTo(0, 0);
      await focusInput();
      await wheelOver(input(), 100);
      await vi.waitFor(() => expect(window.scrollY).toBeGreaterThan(0));
      expect(input().value).toBe("5");
      window.scrollTo(0, 0);
    });
  });

  it.runIf(browserName === "chromium")(
    "a touch hold (CDP): repeats, one commit, no focus (no keyboard), no context menu",
    async () => {
      const onChange = vi.fn<Fn>();
      const onCommit = vi.fn<Fn>();
      render(
        <Fixture defaultValue={0} valueChangeAction={onChange} valueCommitAction={onCommit} />,
      );
      await flushMicrotasks();
      const button = inc();
      const pointerTypes: string[] = [];
      button.addEventListener("pointerdown", (e) => pointerTypes.push(e.pointerType));
      const menus: Event[] = [];
      document.addEventListener("contextmenu", (e) => menus.push(e), true);
      let inputFocused = false;
      input().addEventListener("focus", () => {
        inputFocused = true;
      });
      const session = cdp();
      const point = pagePoint(button);
      // The hold as the component sees it (#82): stamped inside the dispatch of the pointerdown
      // and the pointerup (capture listeners on the button run before React's root listener
      // starts the 400 ms timer, and before the release stops the repeats). Stamping after
      // `session.send` resolves adds each CDP round trip through the test server; under load the
      // touchStart's is the longer one, the measured hold shrinks below the real one, and the
      // bound fails while the component is correct.
      let downAt = 0;
      let upAt = 0;
      button.addEventListener("pointerdown", () => (downAt = performance.now()), true);
      button.addEventListener("pointerup", () => (upAt = performance.now()), true);
      await act(async () => {
        const down = nextEvent(button, "pointerdown");
        await session.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [point],
        });
        await down;
        await new Promise((resolve) => setTimeout(resolve, 700));
        const up = nextEvent(button, "pointerup");
        await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await up;
      });
      await flushMicrotasks();
      expect(pointerTypes).toEqual(["touch"]);
      const held = upAt - downAt;
      expect(held).toBeGreaterThanOrEqual(650);
      const value = Number(input().value);
      // One step at the press, the first repeat no earlier than 400 ms after it, each further
      // repeat no earlier than 60 ms after the previous one (chained timeouts), none after the
      // release: at least the first repeat, at most one step per interval inside the hold.
      expect(value).toBeGreaterThanOrEqual(2);
      expect(value).toBeLessThanOrEqual(2 + Math.ceil((held - 400) / 60));
      expect(onChange).toHaveBeenCalledTimes(value);
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit.mock.calls[0]![1].source).toBe("increment");
      // The press is prevented: the input never received focus, so no virtual keyboard opens.
      expect(inputFocused).toBe(false);
      expect(document.activeElement).not.toBe(input());
      // A long press may raise a context menu; during the hold it is always cancelled.
      expect(menus.every((e) => e.defaultPrevented)).toBe(true);
      expect(window.getSelection()?.toString() ?? "").toBe("");
    },
  );

  describe("IME", () => {
    it("composition is the draft; the Enter that confirms it does not commit", async () => {
      const onCommit = vi.fn<Fn>();
      render(<Fixture defaultValue={1} valueCommitAction={onCommit} />);
      await user.clear(input());
      if (browserName === "chromium") {
        const session = cdp();
        await act(async () => {
          const composed = nextEvent(input(), "compositionupdate");
          await session.send("Input.imeSetComposition", {
            text: "１２",
            selectionStart: 2,
            selectionEnd: 2,
          });
          await composed;
        });
        await flushMicrotasks();
        expect(input().value).toBe("１２");
        expect(onCommit).not.toHaveBeenCalled();
        // The confirming Enter arrives while composing (keyCode 229), then the text is inserted.
        await act(async () => {
          const keydown = nextEvent(input(), "keydown");
          await session.send("Input.dispatchKeyEvent", {
            type: "keyDown",
            key: "Enter",
            code: "Enter",
            windowsVirtualKeyCode: 229,
          });
          await keydown;
          const ended = nextEvent(input(), "compositionend");
          await session.send("Input.insertText", { text: "１２" });
          await ended;
        });
        await flushMicrotasks();
        expect(onCommit).not.toHaveBeenCalled();
        expect(input().value).toBe("１２");
        // Nothing committed, but a form would post what is on screen (field-form.md 7.6).
        expect(hidden().value).toBe("12");
      } else {
        // Without an IME driver: the composing keydown shapes the library ignores.
        await user.type(input(), "12");
        for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
          const composing = new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true,
            cancelable: true,
            ...init,
          });
          await act(async () => {
            input().dispatchEvent(composing);
          });
          expect(composing.defaultPrevented).toBe(false);
        }
        expect(onCommit).not.toHaveBeenCalled();
      }
      // Outside a composition Enter commits the full-width digits as 12.
      await user.keyboard("{Enter}");
      await flushMicrotasks();
      expect(onCommit).toHaveBeenCalledTimes(1);
      expect(onCommit.mock.calls[0]![0]).toBe(12);
      expect(hidden().value).toBe("12");
    });
  });

  it("a real hold: repeats while held, one commit, focus stays in the input", async () => {
    const onChange = vi.fn<Fn>();
    const onCommit = vi.fn<Fn>();
    render(<Fixture defaultValue={0} valueChangeAction={onChange} valueCommitAction={onCommit} />);
    await focusInput();
    let focusLeft = false;
    input().addEventListener("blur", () => {
      focusLeft = true;
    });
    let downAt = 0;
    let upAt = 0;
    inc().addEventListener("pointerdown", () => (downAt = performance.now()));
    inc().addEventListener("pointerup", () => (upAt = performance.now()));
    await user.click(inc(), { delay: 700 });
    await flushMicrotasks();
    const value = Number(input().value);
    // One step at the press, one at 400 ms, then one per 60 ms until the release: about 6 for a
    // 700 ms press. Measured against the press as the page saw it, so a loaded machine (late
    // timers, a longer press) stays within bounds: at least the first repeat, at most one step
    // per elapsed interval.
    const held = upAt - downAt;
    expect(held).toBeGreaterThanOrEqual(650);
    expect(value).toBeGreaterThanOrEqual(2);
    expect(value).toBeLessThanOrEqual(2 + Math.ceil((held - 400) / 60));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0]![0]).toBe(value);
    expect(onCommit.mock.calls[0]![1].event?.type).toBe("pointerup");
    expect(onChange).toHaveBeenCalledTimes(value);
    expect(focusLeft).toBe(false);
    expect(document.activeElement).toBe(input());
    expect(inc().matches(":focus-visible")).toBe(false);
    expect(window.getSelection()?.toString() ?? "").toBe("");
  });

  it("inside <fieldset disabled> a press on the natively disabled button does not step (#180)", async () => {
    const onChange = vi.fn<Fn>();
    const onCommit = vi.fn<Fn>();
    render(
      <fieldset disabled>
        <Fixture defaultValue={5} valueChangeAction={onChange} valueCommitAction={onCommit} />
      </fieldset>,
    );
    // The platform disables the button and the input; the part's state does not see it.
    expect(inc().matches(":disabled")).toBe(true);
    expect(inc()).not.toHaveAttribute("data-disabled");
    // `force`: Playwright otherwise waits for the button to become enabled. Chromium and Firefox
    // still dispatch `pointerdown` to a disabled button (only `click` is withheld), which is what
    // started the hold before the fix.
    await user.click(inc(), { force: true, delay: 500 });
    await user.click(screen.getByTestId("dec"), { force: true });
    await flushMicrotasks();
    expect(input().value).toBe("5");
    expect(onChange).not.toHaveBeenCalled();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("announces once per key press and once per hold release", async () => {
    if (supportsAriaNotify) {
      const notify = vi.spyOn(
        Element.prototype as unknown as { ariaNotify: (m: string) => void },
        "ariaNotify",
      );
      notify.mockImplementation(() => {});
      render(<Fixture defaultValue={1000} />);
      await focusInput();
      await user.keyboard("{ArrowUp}");
      expect(notify).toHaveBeenCalledTimes(1);
      expect(notify).toHaveBeenLastCalledWith("1,001");
      await user.click(inc(), { delay: 500 });
      await flushMicrotasks();
      expect(notify).toHaveBeenCalledTimes(2);
      expect(notify).toHaveBeenLastCalledWith(input().value);
      notify.mockRestore();
    } else {
      // A test build without ariaNotify: the step happens and nothing is announced (#113 A1).
      render(<Fixture defaultValue={1000} />);
      await focusInput();
      await user.keyboard("{ArrowUp}");
      expect(input()).toHaveValue("1,001");
      expect(document.querySelector("[aria-live]")).toBeNull();
    }
  });

  it.runIf(browserName === "chromium")(
    "accessibility tree: a textbox with no value range, an unnamed group, buttons named with the label, no hidden input",
    async () => {
      render(<Fixture defaultValue={3} />);
      type AXValue = { value?: unknown };
      type AXNode = {
        role?: AXValue;
        name?: AXValue;
        properties?: { name: string; value: AXValue }[];
        ignored?: boolean;
      };
      const session = cdp();
      type FrameTree = { frame: { id: string; url: string }; childFrames?: FrameTree[] };
      const { frameTree } = (await session.send("Page.getFrameTree")) as { frameTree: FrameTree };
      const frames: FrameTree[] = [];
      const walk = (t: FrameTree) => {
        frames.push(t);
        t.childFrames?.forEach(walk);
      };
      walk(frameTree);
      const frameId = frames.find((f) => f.frame.url === location.href)?.frame.id;
      const { nodes } = (await session.send("Accessibility.getFullAXTree", { frameId })) as {
        nodes: AXNode[];
      };
      const live = nodes.filter((n) => !n.ignored);
      const textbox = live.find((n) => n.role?.value === "textbox");
      expect(textbox?.name?.value).toBe("Quantity");
      expect(textbox?.properties?.some((p) => p.name === "valuenow")).toBe(false);
      // #216: the group has no name; the label is part of the buttons' names.
      const group = live.find((n) => n.role?.value === "group");
      expect(group).toBeDefined();
      expect(group?.name?.value ?? "").toBe("");
      const buttons = live.filter((n) => n.role?.value === "button").map((n) => n.name?.value);
      expect(buttons).toEqual(["Decrease Quantity", "Increase Quantity"]);
      expect(live.some((n) => n.role?.value === "spinbutton")).toBe(false);
    },
  );

  // field-form.md 7.6.
  it.each([
    ["at once", 0, false],
    ["a slow save", 120, false],
    ["a slow save whose first call fails", 120, true],
  ])(
    "an autosave by requestSubmit() at every key, %s: what is on screen or nothing, and no key is lost",
    async (_name, delay, fails) => {
      const posted: string[] = [];
      const saved: unknown[] = [];
      const onError = vi.fn();
      render(
        <ActionErrorProvider onError={onError}>
          <Form.Root
            autoReset={false}
            action={(data) => void posted.push(`${String(data.get("n"))} under ${input().value}`)}
            onInput={(event) => event.currentTarget.requestSubmit()}
          >
            <Field.Root name="n">
              <Fixture
                defaultValue={7}
                valueCommitAction={async (next) => {
                  saved.push(next);
                  const isFirst = saved.length === 1;
                  if (delay > 0) await sleep(delay);
                  if (fails && isFirst) throw new Error("offline");
                }}
              />
              {/* Without it Firefox shows a bubble, which takes the next click. */}
              <Field.Error />
            </Field.Root>
          </Form.Root>
        </ActionErrorProvider>,
      );
      await focusInput();
      input().select();
      for (const k of "-1.50") {
        await userEvent.keyboard(k);
        await flushMicrotasks();
      }
      await vi.waitFor(() => {
        expect(saved.at(-1)).toBe(-1.5);
        expect(posted.at(-1)).toBe("-1.5 under -1.50");
        expect(input()).not.toHaveAttribute("data-pending");
      });
      // "-" is no number; "-1." is the -1 that was saved.
      expect(posted).not.toContain("7 under -");
      expect(input().value).toBe("-1.50");
      expect(input().selectionStart).toBe(5);
      expect(onError).toHaveBeenCalledTimes(fails ? 1 : 0);
      await userEvent.tab();
      expect(input().value).toBe("-1.5");
      expect(hidden().value).toBe("-1.5");
      expect(saved.at(-1)).toBe(-1.5);
    },
  );

  it("text put in by a script or an autofill, then a click on Send", async () => {
    const sent: unknown[] = [];
    render(
      <Form.Root autoReset={false} action={(data) => void sent.push(data.get("n"))}>
        <Fixture name="n" required />
        <button>Send</button>
      </Form.Root>,
    );
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      setValue.call(input(), "1234");
      input().dispatchEvent(new Event("input", { bubbles: true }));
      input().dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(input().value).toBe("1,234");
    await user.click(screen.getByText("Send"));
    await vi.waitFor(() => expect(sent).toEqual(["1234"]));
  });

  it("a text that is no number, refused by a script's submission, then corrected and sent by one click", async () => {
    const sent: unknown[] = [];
    render(
      <Form.Root
        autoReset={false}
        data-testid="form"
        action={(data) => void sent.push(data.get("n"))}
      >
        <Field.Root name="n">
          <Fixture defaultValue={7} />
          <Field.Error data-testid="error" />
        </Field.Root>
        <button>Send</button>
      </Form.Root>,
    );
    await focusInput();
    input().select();
    await userEvent.keyboard("1x");
    expect(screen.queryByTestId("error")).toBeNull();
    await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
    await vi.waitFor(() => expect(screen.getByTestId("error")).not.toBeEmptyDOMElement());
    expect(document.activeElement).toBe(input());
    await userEvent.keyboard("{Backspace}2");
    await vi.waitFor(() => expect(screen.queryByTestId("error")).toBeNull());
    await user.click(screen.getByText("Send"));
    await vi.waitFor(() => expect(sent).toEqual(["12"]));
  });

  it.each(["{Escape}", "{Enter}", "{ArrowUp}"])(
    "a refused text that ends with %s takes its error along, so one click on Send is enough",
    async (ending) => {
      const sent: unknown[] = [];
      render(
        <Form.Root
          autoReset={false}
          data-testid="form"
          action={(data) => void sent.push(data.get("n"))}
        >
          <Field.Root name="n">
            <Fixture defaultValue={7} max={7} />
            <div>
              <Field.Error data-testid="error" />
            </div>
          </Field.Root>
          <button>Send</button>
        </Form.Root>,
      );
      await focusInput();
      input().select();
      await userEvent.keyboard("x");
      await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
      await vi.waitFor(() => expect(screen.getByTestId("error")).toBeVisible());
      await userEvent.keyboard(ending);
      await vi.waitFor(() => expect(screen.queryByTestId("error")).toBeNull());
      // Enter has submitted already.
      sent.length = 0;
      await user.click(screen.getByText("Send"));
      await vi.waitFor(() => expect(sent).toEqual(["7"]));
    },
  );

  it("text typed before hydration is adopted once with platform", async () => {
    const onCommit = vi.fn<Fn>();
    function App() {
      return (
        <NumberField.Root locale="en-US" defaultValue={1} valueCommitAction={onCommit}>
          <NumberField.Label>Quantity</NumberField.Label>
          <NumberField.Input />
        </NumberField.Root>
      );
    }
    const html = renderToString(<App />);
    const iframe = document.createElement("iframe");
    iframe.srcdoc = `<!doctype html><div id="root">${html}</div><button id="away">away</button>`;
    const loaded = new Promise((resolve) => (iframe.onload = resolve));
    document.body.append(iframe);
    await loaded;
    try {
      const container = iframe.contentDocument!.getElementById("root")!;
      const field = container.querySelector('input[type="text"]') as HTMLInputElement;
      field.focus();
      field.select();
      await userEvent.keyboard("3");
      if (field.value !== "3") {
        // WebKit may not route the real keyboard into the frame (Combobox L4 rule).
        console.warn(`[${browserName}] keyboard did not reach the iframe; typing by script`);
        field.value = "3";
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }
      field.blur();
      const recoverable: unknown[] = [];
      await act(async () => {
        hydrateRoot(container, <App />, { onRecoverableError: (e) => recoverable.push(e) });
      });
      await flushMicrotasks();
      expect(recoverable).toEqual([]);
      expect(field.value).toBe("3");
      expect((field.nextElementSibling as HTMLInputElement).value).toBe("3");
      expect(onCommit.mock.calls.map(([v, d]) => [v, d.reason, d.source, d.event])).toEqual([
        [3, "platform", null, undefined],
      ]);
    } finally {
      iframe.remove();
      window.focus();
      document.body.focus();
    }
  });

  it("never starts a document view transition", async () => {
    // "None started" also holds on an engine without the API (as before #101): opt in.
    const vt = spyViewTransitions(undefined, { allowMissing: true });
    render(<Fixture defaultValue={1} valueCommitAction={() => undefined} />);
    await focusInput();
    await user.keyboard("{ArrowUp}");
    await user.click(inc());
    await user.clear(input());
    await user.type(input(), "9");
    await user.tab();
    await flushMicrotasks();
    expect(input().value).toBe("9");
    expect(vt.calls()).toBe(0);
  });

  it.each([
    { how: "that throws (the number stays)", refuse: false, text: "2" },
    { how: "refused with reject() (rollback)", refuse: true, text: "1" },
  ])("a commit $how starts no document view transition either", async ({ refuse, text }) => {
    // "None started" also holds on an engine without the API (as before #101): opt in.
    const vt = spyViewTransitions(undefined, { allowMissing: true });
    const errors = errorProbe();
    const error = new Error("save failed");
    let settleSave!: () => void;
    const onChange = vi.fn<Fn>();
    render(
      <ErrorWatch probe={errors}>
        <Fixture
          defaultValue={1}
          valueChangeAction={onChange}
          valueCommitAction={async (_next, details) => {
            await new Promise<void>((resolve) => {
              settleSave = resolve;
            });
            if (refuse) details.reject();
            else throw error;
          }}
        />
      </ErrorWatch>,
    );
    await focusInput();
    await user.keyboard("{ArrowUp}");
    await flushMicrotasks();
    expect(input().value).toBe("2");
    expect(screen.getByTestId("root")).toHaveAttribute("data-pending");
    await act(async () => settleSave());
    await vi.waitFor(() => expect(screen.getByTestId("root")).not.toHaveAttribute("data-pending"));
    expectReported(errors, ...(refuse ? [] : [error]));
    expect(input().value).toBe(text);
    // Only the rollback tells the step channel.
    expect(onChange.mock.calls.filter(([, d]) => d.reason === "dismiss")).toHaveLength(
      refuse ? 1 : 0,
    );
    expect(document.activeElement).toBe(input());
    expect(vt.calls()).toBe(0);
  });
});
