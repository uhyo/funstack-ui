// A Field acts on an `invalid` event of a submission only (field-form.md 2.5, #352): a script's check
// after a refused submission does not take the focus from the field that the user types in. Real input.
import { render, screen } from "@testing-library/react";
import { useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment, sleep } from "../__tests__/browser-helpers.js";
import { onCleanup } from "../__tests__/cleanups.js";
import { Checkbox } from "../checkbox/index.js";
import { Listbox } from "../listbox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { Select } from "../select/index.js";
import { TextField } from "../text-field/index.js";
import { Field } from "./index.js";

/** The required controls; each has the test id "b" on what gets the focus. */
const CONTROLS: Record<string, ReactNode> = {
  "Field.Control": <Field.Control data-testid="b" />,
  TextField: <TextField data-testid="b" />,
  Listbox: (
    <Listbox.Root>
      <Listbox.List data-testid="b">
        <Listbox.Option value="1">One</Listbox.Option>
      </Listbox.List>
    </Listbox.Root>
  ),
  MultiSelect: (
    <MultiSelect.Root>
      <MultiSelect.Trigger data-testid="b">
        <MultiSelect.Value />
      </MultiSelect.Trigger>
      <MultiSelect.Popup>
        <MultiSelect.List>
          <MultiSelect.Option value="1">One</MultiSelect.Option>
        </MultiSelect.List>
      </MultiSelect.Popup>
    </MultiSelect.Root>
  ),
};
const NAMES = Object.keys(CONTROLS);

type When = "input" | "effect" | "timer" | "change" | "submit click";
const byId = (id: string) => screen.getByTestId<HTMLInputElement>(id);
/** The focus is in `b` (a Listbox passes it on to an option). */
const inB = () => byId("b").contains(document.activeElement);
const form = () => byId("form") as unknown as HTMLFormElement;
/** Whether each `invalid` event was cancelled, read after its dispatch; and the focus moves to `b`. */
let cancelled: boolean[];
let moves: number;
let spoken: number;
let posts: number;

beforeEach(() => {
  onCleanup(leaveActEnvironment());
  cancelled = [];
  moves = spoken = posts = 0;
  const onInvalid = (event: Event) =>
    void setTimeout(() => cancelled.push(event.defaultPrevented), 0);
  const onFocus = (event: Event) => {
    const from = (event as FocusEvent).relatedTarget as Element | null;
    if (from !== null && from.closest("[data-field=b]") !== null) return;
    if ((event.target as Element).closest("[data-field=b]") !== null) moves++;
  };
  document.addEventListener("invalid", onInvalid, true);
  document.addEventListener("focusin", onFocus, true);
  onCleanup(() => {
    document.removeEventListener("invalid", onInvalid, true);
    document.removeEventListener("focusin", onFocus, true);
  });
  const proto = Element.prototype as { ariaNotify?: (message: string) => void };
  const original = proto.ariaNotify;
  if (original !== undefined) {
    proto.ariaNotify = () => void spoken++;
    onCleanup(() => void (proto.ariaNotify = original));
  }
});

/** `a` and other fields, and the required Field `b`. `check` runs at the moments in `on`. */
function App({
  control,
  on = [],
  check = (target) => void target.checkValidity(),
  error = true,
}: {
  readonly control: string;
  readonly on?: readonly When[];
  readonly check?: (target: HTMLFormElement) => void;
  readonly error?: boolean;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [edits, setEdits] = useState(0);
  const run = (when: When) => {
    if (on.includes(when)) check(ref.current!);
  };
  const latest = useRef(run);
  useLayoutEffect(() => {
    latest.current = run;
  });
  useLayoutEffect(() => {
    if (edits > 0) latest.current("effect");
  }, [edits]);
  return (
    <form
      ref={ref}
      data-testid="form"
      onSubmit={(event) => {
        event.preventDefault();
        posts++;
      }}
      onInput={() => {
        setEdits((count) => count + 1);
        run("input");
        clearTimeout(timer.current);
        timer.current = setTimeout(() => latest.current("timer"), 10);
      }}
      onChange={() => run("change")}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.ctrlKey) ref.current!.requestSubmit();
      }}
    >
      <Field.Root name="b" required data-field="b">
        <Field.Label>B</Field.Label>
        {CONTROLS[control]}
        {error && <Field.Error data-testid="error" />}
      </Field.Root>
      <input name="a" data-testid="a" />
      <Checkbox name="c" aria-label="c" data-testid="c" />
      <Select.Root name="s" aria-label="s" data-testid="s" defaultValue="1">
        <Select.Option value="1">1</Select.Option>
        <Select.Option value="2">2</Select.Option>
      </Select.Root>
      <button type="button" data-testid="other" onClick={() => ref.current!.requestSubmit()}>
        Other
      </button>
      <button type="submit" data-testid="save" onClick={() => run("submit click")}>
        Save
      </button>
    </form>
  );
}

const WAYS: Record<string, () => Promise<void>> = {
  "a click": () => userEvent.click(byId("save")),
  Enter: async () => {
    await userEvent.click(byId("a"));
    await userEvent.keyboard("{Enter}");
  },
  "requestSubmit() of another button": () => userEvent.click(byId("other")),
  "requestSubmit() of Ctrl+Enter": async () => {
    await userEvent.click(byId("a"));
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
  },
};

async function start(ui: ReactNode): Promise<void> {
  render(ui);
  await sleep(50);
}
/** One refused submission, and the counters at zero. */
async function refused(): Promise<void> {
  await userEvent.click(byId("save"));
  await expect.poll(inB).toBe(true);
  await sleep(30);
  cancelled = [];
  moves = spoken = 0;
}

describe.each(NAMES)("%s", (control) => {
  it.each(["input", "effect", "timer"] as const)(
    "a check while the user types (%s): the text stays in its field",
    async (when) => {
      await start(<App control={control} on={[when]} />);
      await refused();
      await userEvent.click(byId("a"));
      await userEvent.keyboard("hello");
      await sleep(60);
      expect(cancelled.length).toBeGreaterThan(0);
      expect(byId("a").value).toBe("hello");
      expect(document.activeElement).toBe(byId("a"));
      expect([moves, spoken, posts]).toEqual([0, 0, 0]);
      // The error of the submission is still there.
      expect(byId("error").textContent).not.toBe("");
    },
  );

  it("a check after a click on a Checkbox and a change of a Select", async () => {
    await start(<App control={control} on={["change"]} />);
    await refused();
    await userEvent.click(byId("c"));
    await sleep(30);
    expect(cancelled.length).toBeGreaterThan(0);
    cancelled = [];
    await userEvent.selectOptions(byId("s"), "2");
    await sleep(30);
    expect(cancelled.length).toBeGreaterThan(0);
    expect(new FormData(form()).get("s")).toBe("2");
    expect(new FormData(form()).get("c")).toBe("on");
    expect([moves, spoken]).toEqual([0, 0]);
  });

  it.each(Object.keys(WAYS))("%s reports and moves the focus, each time", async (way) => {
    await start(<App control={control} on={["input", "submit click"]} />);
    for (let round = 0; round < 2; round++) {
      await userEvent.click(byId("a"));
      await userEvent.keyboard("x");
      await sleep(30);
      cancelled = [];
      moves = 0;
      await WAYS[way]!();
      await expect.poll(inB).toBe(true);
      await sleep(30);
      expect(moves).toBe(1);
      expect(cancelled.at(-1)).toBe(true);
      expect(byId("error").textContent).not.toBe("");
      expect(posts).toBe(0);
    }
  });
});

describe("an app's reportValidity()", () => {
  it.each([false, true])(
    "gets the browser's bubble and focus, after an attempt: %s",
    async (after) => {
      await start(<App control="Field.Control" />);
      if (after) await refused();
      await userEvent.click(byId("a"));
      for (const target of [form(), byId("b")]) {
        byId("a").focus();
        cancelled = [];
        target.reportValidity();
        await sleep(30);
        expect(cancelled).toEqual([false]);
        expect(document.activeElement).toBe(byId("b"));
      }
      expect(screen.queryByTestId("error") !== null).toBe(after);
      expect(spoken).toBe(0);
    },
  );

  it("a control's own check does nothing either", async () => {
    await start(<App control="Field.Control" />);
    await refused();
    byId("a").focus();
    byId("b").checkValidity();
    await sleep(30);
    expect(cancelled).toEqual([false]);
    expect(document.activeElement).toBe(byId("a"));
  });
});

it("without a Field.Error the browser reports a submission, and a check shows nothing", async () => {
  await start(<App control="Field.Control" on={["input"]} error={false} />);
  await userEvent.click(byId("save"));
  await sleep(30);
  expect(cancelled).toEqual([false]);
  expect(document.activeElement).toBe(byId("b"));
  // Not a click: in Firefox the first one closes the bubble.
  byId("a").focus();
  await userEvent.keyboard("hello");
  expect(byId("a").value).toBe("hello");
  await sleep(10);
});

it("a check does not mark the fields that the user has not touched", async () => {
  await start(<App control="Field.Control" on={["input"]} />);
  // Edited and left empty: `:user-invalid` with no submission.
  await userEvent.type(byId("b"), "x");
  await userEvent.clear(byId("b"));
  await userEvent.click(byId("c"));
  await sleep(30);
  expect(byId("b").matches(":user-invalid")).toBe(true);
  form().checkValidity();
  expect(byId("a").matches(":user-valid, :user-invalid")).toBe(false);
  await sleep(10);
});

it("several invalid Fields: a submission focuses the first once, a check none", async () => {
  await start(
    <form data-testid="form" onInput={(event) => void event.currentTarget.checkValidity()}>
      {["b", "b2", "b3"].map((name) => (
        <Field.Root key={name} name={name} required data-field="b">
          <Field.Control data-testid={name} />
          <Field.Error />
        </Field.Root>
      ))}
      <input data-testid="a" />
      <button data-testid="save">Save</button>
    </form>,
  );
  await userEvent.click(byId("save"));
  await sleep(50);
  expect(document.activeElement).toBe(byId("b"));
  expect(moves).toBe(1);
  expect(cancelled).toEqual([true, true, true]);
  await userEvent.click(byId("a"));
  await userEvent.keyboard("hello");
  await sleep(30);
  expect(byId("a").value).toBe("hello");
  expect(moves).toBe(1);
});

it.each(["elsewhere", "in the field"])(
  "refused only by `validate` at the submission, focus %s: one focus or one announcement",
  async (focus) => {
    const input: { current: HTMLInputElement | null } = { current: null };
    await start(
      <form data-testid="form" onSubmit={() => posts++}>
        <Field.Root
          name="b"
          data-field="b"
          validate={(value) => (value === "bad" ? "Refused" : null)}
        >
          <Field.Control data-testid="b" ref={input} defaultValue="good" />
          <Field.Error data-testid="error" />
        </Field.Root>
        <input data-testid="a" />
        <button data-testid="save">Save</button>
      </form>,
    );
    byId(focus === "elsewhere" ? "a" : "b").focus();
    await sleep(10);
    input.current!.value = "bad"; // no event: the browser finds nothing wrong
    moves = 0;
    await userEvent.keyboard("{Enter}");
    await sleep(50);
    expect(posts).toBe(0);
    expect(byId("error").textContent).toBe("Refused");
    expect(inB()).toBe(true);
    expect(cancelled).toEqual([true]);
    expect(moves).toBe(focus === "elsewhere" ? 1 : 0);
    if ("ariaNotify" in Element.prototype) expect(spoken).toBe(focus === "elsewhere" ? 0 : 1);
  },
);

describe("in a shadow root", () => {
  /** Renders `ui` in a shadow root; returns the lookup by test id in it. */
  async function shadow(ui: ReactNode) {
    const host = document.body.appendChild(document.createElement("div"));
    onCleanup(() => host.remove());
    const root = host.attachShadow({ mode: "open" });
    const container = root.appendChild(document.createElement("div"));
    render(ui, { container });
    await sleep(50);
    return {
      root,
      get: (id: string) => root.querySelector<HTMLInputElement>(`[data-testid="${id}"]`)!,
    };
  }

  it("a check while the user types leaves the text in its field; Save moves the focus", async () => {
    const { root, get } = await shadow(<App control="Field.Control" on={["input"]} />);
    for (let round = 0; round < 2; round++) {
      await userEvent.click(get("save"));
      await expect.poll(() => root.activeElement).toBe(get("b"));
      expect(get("error").textContent).not.toBe("");
      await userEvent.click(get("a"));
      await userEvent.keyboard("hello");
      await sleep(30);
      expect(root.activeElement).toBe(get("a"));
      expect(get("b").value).toBe("");
    }
    expect(get("a").value).toBe("hellohello");
    expect(posts).toBe(0);
  });

  it("a `noValidate` form that checks in its `onSubmit`", async () => {
    const { root, get } = await shadow(<NoValidate check="checkValidity" />);
    await userEvent.click(get("save"));
    await expect.poll(() => root.activeElement).toBe(get("b"));
    expect(get("error").textContent).not.toBe("");
  });
});

/** A form that the browser does not check: its `onSubmit` does. */
function NoValidate({
  check,
  onCheck,
}: {
  readonly check: "checkValidity" | "reportValidity";
  readonly onCheck?: (valid: boolean) => void;
}) {
  return (
    <form
      noValidate
      data-testid="form"
      onInput={(event) => void event.currentTarget[check]()}
      onSubmit={(event) => {
        event.preventDefault();
        const valid = event.currentTarget[check]();
        onCheck?.(valid);
        if (valid) posts++;
      }}
    >
      {["b", "b2"].map((name) => (
        <Field.Root key={name} name={name} required data-field="b">
          <Field.Control data-testid={name} />
          <Field.Error data-testid={name === "b" ? "error" : undefined} />
        </Field.Root>
      ))}
      <input data-testid="a" />
      <button data-testid="save">Save</button>
    </form>
  );
}

describe("a `noValidate` form", () => {
  it.each(["checkValidity", "reportValidity"] as const)(
    "%s() in its `onSubmit` is a submission, each time",
    async (check) => {
      const results: boolean[] = [];
      await start(<NoValidate check={check} onCheck={(valid) => results.push(valid)} />);
      for (const from of ["a", "b"]) {
        byId(from).focus();
        moves = spoken = 0;
        cancelled = [];
        await userEvent.keyboard("{Enter}");
        await sleep(50);
        expect(document.activeElement).toBe(byId("b"));
        expect(byId("error").textContent).not.toBe("");
        expect(moves).toBe(from === "a" ? 1 : 0);
        expect(cancelled).toEqual([true, true]);
        if ("ariaNotify" in Element.prototype) expect(spoken).toBe(from === "a" ? 0 : 1);
      }
      expect(results).toEqual([false, false]);
      expect(posts).toBe(0);
    },
  );

  it("checkValidity() while the user types is a script's check", async () => {
    await start(<NoValidate check="checkValidity" />);
    await userEvent.click(byId("save"));
    await expect.poll(inB).toBe(true);
    await userEvent.click(byId("a"));
    await userEvent.keyboard("hello");
    await sleep(30);
    expect(byId("a").value).toBe("hello");
  });
});

it.each([
  "elements",
  "requestSubmit",
  "noValidate",
  "reportValidity",
  "ownerDocument",
  "getRootNode",
])("a control named %s", async (name) => {
  const errors: unknown[] = [];
  const onError = (event: ErrorEvent) => void errors.push(event.message);
  window.addEventListener("error", onError);
  onCleanup(() => window.removeEventListener("error", onError));
  await start(
    <form data-testid="form" onInput={(event) => void event.currentTarget.checkValidity()}>
      <Field.Root name="b" data-field="b" validate={(value) => (value === "" ? "Refused" : null)}>
        <Field.Control data-testid="b" />
        <Field.Error data-testid="error" />
      </Field.Root>
      <input data-testid="a" name="a" />
      <input name={name} type="hidden" />
      <button data-testid="save">Save</button>
    </form>,
  );
  await userEvent.click(byId("save"));
  await expect.poll(inB).toBe(true);
  await sleep(30);
  expect(cancelled).toEqual([true]);
  expect(byId("error").textContent).toBe("Refused");
  await userEvent.click(byId("a"));
  await userEvent.keyboard("hello");
  await sleep(30);
  expect(byId("a").value).toBe("hello");
  // Refused by the check at the submission, which reports by itself.
  // The focus leaves `a` first: its `change` reads `b` again, and an error that shows between the press and
  // the release moves the button away from the pointer (WebKit).
  byId("save").focus();
  byId("b").value = "x";
  byId("b").dispatchEvent(new Event("input", { bubbles: true }));
  await sleep(30);
  byId("b").value = "";
  cancelled = [];
  await userEvent.click(byId("save"));
  await expect.poll(inB).toBe(true);
  expect(byId("error").textContent).toBe("Refused");
  await sleep(30);
  expect(cancelled).toEqual([true]);
  expect(errors).toEqual([]);
});

it("a required Field that appears while the user types elsewhere shows no error yet", async () => {
  function Growing() {
    const ref = useRef<HTMLFormElement>(null);
    const [text, setText] = useState("");
    useLayoutEffect(() => {
      if (text !== "") ref.current!.checkValidity();
    }, [text]);
    return (
      <form
        ref={ref}
        data-testid="form"
        onInput={(event) => {
          event.currentTarget.checkValidity();
          setText(byId("a").value);
        }}
      >
        <Field.Root name="b" required data-field="b">
          <Field.Control data-testid="b" />
          <Field.Error data-testid="error" />
        </Field.Root>
        <input data-testid="a" name="a" />
        {text.length > 1 && (
          <Field.Root name="late" required>
            <Field.Control data-testid="late" />
            <Field.Error data-testid="late-error" />
          </Field.Root>
        )}
        <button data-testid="save">Save</button>
      </form>
    );
  }
  await start(<Growing />);
  await refused();
  await userEvent.click(byId("a"));
  await userEvent.keyboard("hello");
  await sleep(50);
  expect(byId("a").value).toBe("hello");
  expect(byId("late").matches(":user-invalid")).toBe(false);
  expect(screen.queryByTestId("late-error")).toBeNull();
  // The next Save marks it.
  await userEvent.click(byId("save"));
  await expect.poll(() => screen.queryByTestId("late-error")).not.toBeNull();
});
