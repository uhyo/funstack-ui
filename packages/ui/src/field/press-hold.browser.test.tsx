// While a press is on, the shown error of a Field does not change (design/components/field-form.md
// 2.4.1; #354, #364): an error above a button that came or went at the blur of the press would move
// the button away, and its click would be lost. With a real mouse and a real finger.
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { centre, mouse, touch } from "../__tests__/browser-commands.js";
import { leaveActEnvironment, quietPeriod, sleep } from "../__tests__/browser-helpers.js";
import { browserName } from "../__tests__/engine.js";
import { Combobox } from "../combobox/index.js";
import { DateField } from "../date-field/index.js";
import { Form } from "../form/index.js";
import type { FormErrors } from "../form/index.js";
import { Select } from "../select/index.js";
import { Field } from "./index.js";

const el = (id: string) => screen.getByTestId(id);
const input = () => el("input") as HTMLInputElement;
const save = () => el("save");
const error = () => screen.queryByTestId("error")?.textContent ?? "";
/** Everything the Field shows for its error: all of it, or none. */
const shows = () => [
  error() !== "",
  el("field").hasAttribute("data-invalid"),
  input().getAttribute("aria-invalid") === "true",
  (input().getAttribute("aria-describedby") ?? "") !== "",
];
/** As the browser writes a value: React's tracker does not see it. */
const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
const ALL = [true, true, true, true];
const NOTHING = [false, false, false, false];
const top = () => Math.round(save().getBoundingClientRect().top);

beforeEach(() => {
  leaveActEnvironment();
});
afterEach(async () => {
  await touch.releaseHeld();
  await mouse.releaseHeld();
  (document.activeElement as HTMLElement | null)?.blur();
});

type Kind = "appears" | "goes";
const onClick = vi.fn();
const onAction = vi.fn();
beforeEach(() => {
  onClick.mockClear();
  onAction.mockClear();
});

/** `goes`: the blur corrects the value, as a control that reads or drops its text there. */
function App({ kind, submits }: { kind: Kind; submits: boolean }) {
  const [text, setText] = useState("");
  return (
    <Form.Root data-testid="form" action={onAction}>
      <Field.Root name="mail" data-testid="field">
        <Field.Control
          data-testid="input"
          type="email"
          value={text}
          onChange={(event) => setText(event.currentTarget.value)}
          onBlur={() => kind === "goes" && setText("")}
          aria-label="Mail"
        />
        <Field.Error data-testid="error" style={{ height: 60 }} />
      </Field.Root>
      <input data-testid="other" aria-label="Other" defaultValue="some other text" />
      <button data-testid="save" type={submits ? "submit" : "button"} onClick={onClick}>
        Save
      </button>
    </Form.Root>
  );
}

/** Types an invalid text; for `goes`, its error is shown. */
async function start(kind: Kind, submits = false) {
  render(<App kind={kind} submits={submits} />);
  await userEvent.click(input());
  await userEvent.keyboard("abc");
  expect(shows()).toEqual(NOTHING);
  if (kind === "goes") {
    (el("form") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(shows()).toEqual(ALL));
    await sleep(50);
    expect(input()).toHaveFocus();
  }
}
const during = (kind: Kind) => (kind === "goes" ? ALL : NOTHING);
const after = (kind: Kind) => (kind === "goes" ? NOTHING : ALL);

const pointers = [
  { name: "mouse, 80 ms", down: mouse.down, up: mouse.up, wait: 80 },
  { name: "mouse, 1 s", down: mouse.down, up: mouse.up, wait: 1000 },
  ...(browserName === "chromium"
    ? [{ name: "touch", down: touch.start, up: () => touch.end(), wait: 80 }]
    : []),
];

describe.each<Kind>(["appears", "goes"])("an error that %s at the blur of a press", (kind) => {
  it.each(pointers)("$name: the button gets its click, then the error changes", async (pointer) => {
    await start(kind);
    const at = centre(save());
    const y = top();
    await pointer.down(at.x, at.y);
    await sleep(pointer.wait);
    expect(shows()).toEqual(during(kind));
    expect(top()).toBe(y);
    await pointer.up(at.x, at.y);
    await vi.waitFor(() => expect(onClick).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(shows()).toEqual(after(kind)));
    expect(top()).not.toBe(y);
  });

  it("the validity does not wait", async () => {
    await start(kind);
    const at = centre(save());
    await mouse.down(at.x, at.y);
    await vi.waitFor(() => expect(input()).not.toHaveFocus());
    await vi.waitFor(() => expect(input().validity.valid).toBe(kind === "goes"));
    expect(shows()).toEqual(during(kind));
    await mouse.up(at.x, at.y);
  });

  it("Tab: in the same task, as without a press", async () => {
    await start(kind);
    let inTask: unknown;
    input().addEventListener("blur", () => setTimeout(() => (inTask = shows()), 0));
    await userEvent.tab();
    await vi.waitFor(() => expect(inTask).toEqual(after(kind)));
  });

  it.each([
    ["a pointercancel", () => document.dispatchEvent(new PointerEvent("pointercancel"))],
    ["a key", () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift" }))],
    [
      "a pointer move without a button",
      () =>
        document.dispatchEvent(new PointerEvent("pointermove", { pointerId: pressed, buttons: 0 })),
    ],
    ["the window's blur", () => window.dispatchEvent(new Event("blur"))],
  ])("a press whose release never comes ends at %s", async (_, end) => {
    await start(kind);
    const at = centre(save());
    document.addEventListener("pointerdown", (event) => (pressed = event.pointerId), {
      once: true,
    });
    await mouse.down(at.x, at.y);
    await quietPeriod(60, "the error changes");
    expect(shows()).toEqual(during(kind));
    end();
    await vi.waitFor(() => expect(shows()).toEqual(after(kind)));
  });

  it("a drag that starts in another field holds it until the release", async () => {
    await start(kind);
    const at = centre(el("other"));
    await mouse.down(at.x, at.y);
    await mouse.move(at.x - 30, at.y);
    await quietPeriod(60, "the error changes");
    expect(shows()).toEqual(during(kind));
    await mouse.up(at.x - 30, at.y);
    await vi.waitFor(() => expect(shows()).toEqual(after(kind)));
  });
});
let pressed = 0;

it("a click that submits the invalid form: the error, then the focus, once", async () => {
  await start("appears", true);
  const focuses: unknown[] = [];
  const invalids = vi.fn();
  const at = centre(save());
  await mouse.down(at.x, at.y);
  await sleep(60);
  input().addEventListener("focus", () => focuses.push(shows()));
  new MutationObserver(invalids).observe(el("field"), { attributeFilter: ["data-invalid"] });
  await mouse.up(at.x, at.y);
  await vi.waitFor(() => expect(input()).toHaveFocus());
  await sleep(60);
  expect(focuses).toEqual([ALL]);
  expect(invalids).toHaveBeenCalledTimes(1);
  expect(onAction).not.toHaveBeenCalled();
});

it("a click that submits the corrected form posts it", async () => {
  await start("goes", true);
  const at = centre(save());
  await mouse.down(at.x, at.y);
  await sleep(60);
  await mouse.up(at.x, at.y);
  await vi.waitFor(() => expect(onAction).toHaveBeenCalledTimes(1));
  expect((onAction.mock.calls[0]![0] as FormData).get("mail")).toBe("");
});

it("a change undone before the release shows nothing", async () => {
  await start("appears");
  const shown = vi.fn();
  new MutationObserver(shown).observe(el("field"), { attributeFilter: ["data-invalid"] });
  const at = centre(save());
  await mouse.down(at.x, at.y);
  await vi.waitFor(() => expect(input().matches(":user-invalid")).toBe(true));
  // As an autofill would.
  setValue.call(input(), "a@b.c");
  input().dispatchEvent(new Event("input", { bubbles: true }));
  await sleep(60);
  await mouse.up(at.x, at.y);
  await quietPeriod(60, "the error shows");
  expect(shown).not.toHaveBeenCalled();
});

it("a result that arrives during a press shows at once, with what was held; then nothing is held", async () => {
  let finish = (_: FormErrors) => {};
  const action = () =>
    new Promise<{ errors: FormErrors }>((resolve) => {
      finish = (errors) => resolve({ errors });
    });
  render(
    <Form.Root data-testid="form" action={action}>
      <Field.Root name="name">
        <Field.Control data-testid="name" aria-label="Name" />
        <Field.Error data-testid="name-error" />
      </Field.Root>
      <Field.Root name="mail" data-testid="field">
        <Field.Control data-testid="input" type="email" aria-label="Mail" />
        <Field.Error data-testid="error" />
      </Field.Root>
      <p data-testid="save">Text</p>
    </Form.Root>,
  );
  (el("form") as HTMLFormElement).requestSubmit();
  await sleep(60);
  await userEvent.click(input());
  await userEvent.keyboard("abc");
  // Submitted once, so the error follows every key.
  await vi.waitFor(() => expect(shows()).toEqual(ALL));
  const edit = (value: string) => {
    setValue.call(input(), value);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  };
  const at = centre(save());
  await mouse.down(at.x, at.y);
  edit("a@b.c");
  await quietPeriod(60, "the error goes");
  expect(shows()).toEqual(ALL);
  // In one commit: the held change is not a commit later than the server's error.
  const together: unknown[] = [];
  const observer = new MutationObserver(() =>
    together.push([screen.queryByTestId("name-error") !== null, error() !== ""]),
  );
  observer.observe(el("form"), { childList: true, subtree: true });
  finish({ name: "Taken" });
  await vi.waitFor(() => expect(together).toEqual([[true, false]]));
  observer.disconnect();
  // The press is still on, and holds nothing any more.
  edit("abc");
  await vi.waitFor(() => expect(shows()).toEqual(ALL));
  await mouse.up(at.x, at.y);
});

it("a server error for a Field that holds: the error is there when the focus comes", async () => {
  let finish = (_: FormErrors) => {};
  const action = () =>
    new Promise<{ errors: FormErrors }>((resolve) => {
      finish = (errors) => resolve({ errors });
    });
  render(
    <Form.Root data-testid="form" action={action}>
      <Field.Root name="mail" data-testid="field">
        <Field.Control data-testid="input" type="email" aria-label="Mail" />
        <Field.Error data-testid="error" />
      </Field.Root>
      <p data-testid="save">Text</p>
    </Form.Root>,
  );
  (el("form") as HTMLFormElement).requestSubmit();
  await sleep(60);
  const at = centre(save());
  await mouse.down(at.x, at.y);
  // A change that is undone: held, and the value is the one that was sent.
  for (const value of ["abc", ""]) {
    setValue.call(input(), value);
    input().dispatchEvent(new Event("input", { bubbles: true }));
    await sleep(40);
    expect(shows()).toEqual(NOTHING);
  }
  const focuses: unknown[] = [];
  input().addEventListener("focus", () => focuses.push(shows()));
  finish({ mail: "Taken" });
  await vi.waitFor(() => expect(focuses).toEqual([ALL]));
  expect(error()).toBe("Taken");
  await mouse.up(at.x, at.y);
});

it("a Combobox's refused search: the press on Save under the error posts the selection (#364)", async () => {
  render(
    <Form.Root data-testid="form" action={onAction}>
      <Field.Root name="fruit" data-testid="field">
        <Combobox.Root defaultValue="a" defaultInputValue="Apple">
          <Combobox.Input data-testid="input" aria-label="Fruit" />
          <Combobox.Popup>
            <Combobox.List aria-label="Fruit">
              {() => <Combobox.Option value="a">Apple</Combobox.Option>}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
        <Field.Error data-testid="error" style={{ height: 60 }} />
      </Field.Root>
      <button data-testid="save">Save</button>
    </Form.Root>,
  );
  await userEvent.click(input());
  await userEvent.fill(input(), "zz");
  await userEvent.keyboard("{Escape}");
  (el("form") as HTMLFormElement).requestSubmit();
  await vi.waitFor(() => expect(shows()).toEqual(ALL));
  const at = centre(save());
  await mouse.down(at.x, at.y);
  await sleep(80);
  // The text goes back at the blur; the error, which is about the old one, waits.
  expect(input().value).toBe("Apple");
  expect(input().validity.valid).toBe(true);
  expect(shows()).toEqual(ALL);
  await mouse.up(at.x, at.y);
  await vi.waitFor(() => expect(onAction).toHaveBeenCalledTimes(1));
  expect((onAction.mock.calls[0]![0] as FormData).get("fruit")).toBe("a");
});

/** Presses the button under the Field; `before` and `after`: what shows during and after it. */
async function pressSave(before: unknown, after: unknown) {
  const at = centre(save());
  await mouse.down(at.x, at.y);
  await sleep(80);
  expect(input()).not.toHaveFocus();
  expect(shows()).toEqual(before);
  await mouse.up(at.x, at.y);
  await vi.waitFor(() => expect(onClick).toHaveBeenCalledTimes(1));
  await vi.waitFor(() => expect(shows()).toEqual(after));
}

it.runIf("Temporal" in globalThis)(
  "a DateField's refused two-digit year: the blur reads it, the error goes after the click",
  async () => {
    render(
      <Form.Root data-testid="form" action={onAction}>
        <Field.Root name="day" data-testid="field">
          <DateField.Root locale="en-US">
            <DateField.Input data-testid="input" aria-label="Day" />
          </DateField.Root>
          <Field.Error data-testid="error" style={{ height: 60 }} />
        </Field.Root>
        <button data-testid="save" onClick={onClick}>
          Save
        </button>
      </Form.Root>,
    );
    await userEvent.click(input());
    await userEvent.keyboard("1/2/27");
    (el("form") as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(shows()).toEqual(ALL));
    await pressSave(ALL, NOTHING);
    await vi.waitFor(() => expect(onAction).toHaveBeenCalledTimes(1));
    expect((onAction.mock.calls[0]![0] as FormData).get("day")).toBe("2027-01-02");
  },
);

it("a Select that the app judges at the blur: the error comes after the click", async () => {
  function Size() {
    const [left, setLeft] = useState(false);
    const rule = (value: string) => (left && value === "" ? "Pick one" : null);
    return (
      <Form.Root data-testid="form" autoReset={false} action={onAction}>
        <Field.Root name="size" data-testid="field" validate={rule}>
          <Select.Root data-testid="input" aria-label="Size" onBlur={() => setLeft(true)}>
            <Select.Option value="">None</Select.Option>
            <Select.Option value="s">Small</Select.Option>
          </Select.Root>
          <Field.Error data-testid="error" style={{ height: 60 }} />
        </Field.Root>
        <button type="button" data-testid="save" onClick={onClick}>
          Save
        </button>
      </Form.Root>
    );
  }
  render(<Size />);
  input().focus();
  // A submission marks it as touched.
  (el("form") as HTMLFormElement).requestSubmit();
  await vi.waitFor(() => expect(onAction).toHaveBeenCalledTimes(1));
  expect(shows()).toEqual(NOTHING);
  await pressSave(NOTHING, ALL);
  expect(error()).toBe("Pick one");
});
