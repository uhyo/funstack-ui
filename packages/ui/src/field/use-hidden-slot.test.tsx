// The custom validity of a Field that an `<Activity>` hides (field-form.md 2.6). The rows with real
// submissions are in tabs/tabs-form.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity, StrictMode, useInsertionEffect, useLayoutEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushTasks } from "../__tests__/helpers.js";
import { Form } from "../form/index.js";
import { Field } from "./index.js";

type Mode = "visible" | "hidden";

// React does not document this. `useHiddenSlot`, `useMounted` and `useFormOwnerEvent` rely on it: if
// this row fails after an upgrade of React, listeners of hidden Fields end too early or never.
it.each([false, true])(
  "React runs the cleanup of an insertion effect at the unmount only (StrictMode: %s)",
  (strict) => {
    const log: string[] = [];
    function Child() {
      useInsertionEffect(() => {
        log.push("insertion");
        return () => void log.push("insertion cleanup");
      }, []);
      useLayoutEffect(() => {
        log.push("layout");
        return () => void log.push("layout cleanup");
      }, []);
      return null;
    }
    const app = (mode: Mode, outer: Mode = "visible", child = true) => {
      const ui = (
        <Activity mode={outer}>
          <Activity mode={mode}>{child && <Child />}</Activity>
        </Activity>
      );
      return strict ? <StrictMode>{ui}</StrictMode> : ui;
    };
    const { rerender, unmount } = render(app("visible"));
    const step = (ui: React.ReactNode) => {
      log.length = 0;
      rerender(ui);
      return [...log];
    };
    expect(step(app("hidden"))).toEqual(["layout cleanup"]);
    expect(step(app("hidden", "hidden"))).toEqual([]);
    expect(step(app("visible", "hidden"))).toEqual([]);
    expect(step(app("visible"))[0]).toBe("layout");
    // At the unmount it is told apart from a hide: the insertion effect's cleanup is first.
    log.length = 0;
    rerender(app("visible", "visible", false));
    expect(log).toEqual(["insertion cleanup", "layout cleanup"]);
    rerender(app("visible"));
    rerender(app("hidden"));
    expect(step(app("hidden", "visible", false))).toEqual(["insertion cleanup"]);
    rerender(app("visible"));
    rerender(app("hidden"));
    log.length = 0;
    unmount();
    expect(log).toEqual(["insertion cleanup"]);
  },
);

const input = (name: string) => document.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
const type = async (name: string, value: string) => {
  fireEvent.input(input(name), { target: { value } });
  await flushTasks(2);
};

describe.each(["form", "Form.Root"])("%s", (kind) => {
  function App({
    mode = "visible",
    show = true,
    validate,
  }: {
    mode?: Mode;
    show?: boolean;
    validate: (value: string, data: FormData) => string | null;
  }) {
    const children = (
      <>
        <input name="other" aria-label="other" />
        <Activity mode={mode}>
          {show && (
            <Field.Root name="x" validate={validate}>
              <Field.Control aria-label="x" defaultValue="1" />
              <Field.Error data-testid="error" />
            </Field.Root>
          )}
        </Activity>
      </>
    );
    return kind === "form" ? (
      <form data-testid="form">{children}</form>
    ) : (
      <Form.Root data-testid="form" action={() => {}}>
        {children}
      </Form.Root>
    );
  }
  afterEach(() => vi.restoreAllMocks());

  /** Listeners on forms, as `type` counts. */
  function countListeners() {
    const count = new Map<string, number>();
    const change = (type: string, by: number) => count.set(type, (count.get(type) ?? 0) + by);
    const { addEventListener, removeEventListener } = EventTarget.prototype;
    vi.spyOn(HTMLFormElement.prototype, "addEventListener").mockImplementation(function (
      this: HTMLFormElement,
      ...args: Parameters<EventTarget["addEventListener"]>
    ) {
      change(args[0], 1);
      addEventListener.apply(this, args);
    });
    vi.spyOn(HTMLFormElement.prototype, "removeEventListener").mockImplementation(function (
      this: HTMLFormElement,
      ...args: Parameters<EventTarget["removeEventListener"]>
    ) {
      change(args[0], -1);
      removeEventListener.apply(this, args);
    });
    return () => Object.fromEntries([...count].filter(([, n]) => n !== 0).sort());
  }

  it("listens while hidden, with the latest rule, and not after the unmount", async () => {
    const listeners = countListeners();
    const validate = vi.fn((_: string, data: FormData) =>
      data.get("other") === "bad" ? "No" : null,
    );
    const { rerender } = render(<App show={false} validate={validate} />);
    const none = listeners();
    rerender(<App validate={validate} />);
    const visible = listeners();

    rerender(<App mode="hidden" validate={validate} />);
    await type("other", "bad");
    expect(input("x").validationMessage).toBe("No");
    // Nothing is rendered for it.
    expect(screen.queryByTestId("error")).toBeNull();
    // Hidden again while hidden, with another rule.
    const second = vi.fn(() => "Second");
    rerender(<App mode="hidden" validate={second} />);
    await flushTasks(2);
    expect(input("x").validationMessage).toBe("Second");
    validate.mockClear();
    await type("other", "good");
    expect(validate).not.toHaveBeenCalled();

    rerender(<App validate={validate} />);
    await flushTasks(2);
    expect(listeners()).toEqual(visible);
    expect(input("x").validationMessage).toBe("");

    rerender(<App show={false} validate={validate} />);
    expect(listeners()).toEqual(none);
    rerender(<App validate={validate} />);
    rerender(<App mode="hidden" validate={validate} />);
    await flushTasks(2);
    const element = input("x");
    rerender(<App mode="hidden" show={false} validate={validate} />);
    await flushTasks(2);
    expect(listeners()).toEqual(none);
    validate.mockClear();
    await type("other", "bad");
    expect(validate).not.toHaveBeenCalled();
    expect(element.validationMessage).toBe("");
  });

  it("an unmount right after an edit: the rule does not run again", async () => {
    const validate = vi.fn(() => null);
    const { rerender } = render(<App mode="visible" validate={validate} />);
    rerender(<App mode="hidden" validate={validate} />);
    fireEvent.input(input("other"), { target: { value: "2" } });
    rerender(<App mode="hidden" show={false} validate={validate} />);
    validate.mockClear();
    await flushTasks(3);
    expect(validate).not.toHaveBeenCalled();
  });

  it("an element that was taken out of the page: not checked any more", async () => {
    const listeners = countListeners();
    const validate = vi.fn(() => null);
    const { rerender } = render(<App show={false} validate={validate} />);
    const none = listeners();
    rerender(<App validate={validate} />);
    rerender(<App mode="hidden" validate={validate} />);
    await flushTasks(2);
    input("x").remove();
    validate.mockClear();
    await type("other", "2");
    expect(validate).not.toHaveBeenCalled();
    // The control's own `reset` listener ends at its unmount.
    expect(listeners()["change"]).toBe(none["change"]);
    expect(listeners()["input"]).toBe(none["input"]);
  });

  it("a reset while hidden: checked with the values after it, unless it is cancelled", async () => {
    const validate = (_: string, data: FormData) => (data.get("other") === "bad" ? "No" : null);
    const { rerender } = render(<App validate={validate} />);
    rerender(<App mode="hidden" validate={validate} />);
    await type("other", "bad");
    const form = screen.getByTestId<HTMLFormElement>("form");
    form.addEventListener("reset", (event) => event.preventDefault(), { once: true });
    await act(async () => form.reset());
    await flushTasks(2);
    expect(input("x").validationMessage).toBe("No");
    await act(async () => form.reset());
    await flushTasks(2);
    expect(input("x").validationMessage).toBe("");
  });
});

it("a control elsewhere that does not take the text: checked with what it shows", async () => {
  const validate = (_: string, data: FormData) => (data.get("other") === "bad" ? "No" : null);
  const app = (mode: Mode) => (
    <form>
      <input name="other" value="good" onChange={() => {}} />
      <Activity mode={mode}>
        <Field.Root name="x" validate={validate}>
          <Field.Control aria-label="x" />
        </Field.Root>
      </Activity>
    </form>
  );
  const { rerender } = render(app("visible"));
  rerender(app("hidden"));
  await flushTasks(2);
  await type("other", "bad");
  expect(input("other").value).toBe("good");
  expect(input("x").validationMessage).toBe("");
});

describe("a server error of a hidden Field blocks as it did on screen", () => {
  const errors = { x: "Taken" };
  const app = (mode: Mode) => (
    <Form.Root errors={errors} action={() => {}} data-testid="form">
      <input name="other" defaultValue="1" />
      <Activity mode={mode}>
        <Field.Root name="x">
          <Field.Control aria-label="x" defaultValue="1" />
        </Field.Root>
      </Activity>
      <button type="submit" data-testid="save" onClick={(event) => event.preventDefault()} />
    </Form.Root>
  );
  const blocks = () => input("x").validationMessage === "Taken";
  const setup = () => {
    const { rerender } = render(app("visible"));
    expect(blocks()).toBe(true);
    rerender(app("hidden"));
    expect(blocks()).toBe(true);
    return screen.getByTestId<HTMLFormElement>("form");
  };

  it("until an edit, also one that is taken back", async () => {
    setup();
    await type("other", "2");
    expect(blocks()).toBe(false);
    await type("other", "1");
    expect(blocks()).toBe(false);
  });

  it("until a reset, and not after a cancelled one", async () => {
    const form = setup();
    form.addEventListener("reset", (event) => event.preventDefault(), { once: true });
    await act(async () => form.reset());
    await flushTasks(2);
    expect(blocks()).toBe(true);
    await act(async () => form.reset());
    await flushTasks(2);
    expect(blocks()).toBe(false);
  });

  it("until a submission that skips the validation", async () => {
    const form = setup();
    form.addEventListener("submit", (event) => event.preventDefault());
    fireEvent.submit(form);
    fireEvent.change(input("other"));
    await flushTasks(2);
    expect(blocks()).toBe(false);
  });

  it("until a value that was set by a script is about to be submitted", async () => {
    setup();
    input("other").value = "2";
    expect(blocks()).toBe(true);
    fireEvent.click(screen.getByTestId("save"));
    expect(blocks()).toBe(false);
  });
});
