// The `:user-invalid` fallback (design/components/field-form.md 2.2), mapped to field-form.md 13.1.
//
// jsdom 31.1 and later implement `:user-invalid` (a submission attempt sets user validity), so the
// rest of the jsdom suite runs the real path. These rows stub `CSS.supports` to answer `false` for
// the selector, as jsdom 30 does, and check the fallback "`invalid` fired for this control and it
// is still invalid, cleared by a reset" in the Field and in the controls that report their own
// `invalid` outside a Field (MultiSelect, Listbox). Each row contrasts it with the real path where
// the two differ: `checkValidity()` is not a submission attempt, and only the real path knows.
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushMicrotasks, flushTasks } from "../__tests__/helpers.js";
import { resetUserInvalidSupport, supportsUserInvalid } from "../internal/form/validity.js";
import { Listbox } from "../listbox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { Field } from "./index.js";

const unmatched = /^\s*selector\(\s*:user-(in)?valid\s*\)\s*$/;

function stubNoUserInvalid(): void {
  const supports = CSS.supports.bind(CSS) as (...args: unknown[]) => boolean;
  vi.spyOn(CSS, "supports").mockImplementation(((...args: unknown[]) =>
    args.length === 1 && typeof args[0] === "string" && unmatched.test(args[0])
      ? false
      : supports(...args)) as typeof CSS.supports);
}

beforeEach(() => {
  resetUserInvalidSupport();
});

afterEach(() => {
  vi.restoreAllMocks();
  resetUserInvalidSupport();
});

function TestForm({ children }: { children: ReactNode }) {
  return (
    <form data-testid="form" onSubmit={(e) => e.preventDefault()}>
      {children}
      <button type="submit">Submit</button>
    </form>
  );
}

function EmailField() {
  return (
    <Field.Root name="email" required>
      <Field.Label>Email</Field.Label>
      <Field.Control type="email" data-testid="control" />
      <Field.Error data-testid="error" />
    </Field.Root>
  );
}

const form = () => screen.getByTestId("form") as HTMLFormElement;
const control = () => screen.getByTestId("control") as HTMLInputElement;

describe("supportsUserInvalid", () => {
  it("is true on this jsdom and false under the stub", () => {
    expect(supportsUserInvalid()).toBe(true);
    resetUserInvalidSupport();
    stubNoUserInvalid();
    expect(supportsUserInvalid()).toBe(false);
  });
});

describe.each([
  ["fallback", true],
  ["real :user-invalid", false],
] as const)("Field (%s)", (_name, fallback) => {
  beforeEach(() => {
    if (fallback) stubNoUserInvalid();
  });

  it("a submission attempt shows the error and focuses the control; a reset clears it", async () => {
    render(
      <TestForm>
        <EmailField />
      </TestForm>,
    );
    await flushMicrotasks();
    expect(screen.queryByTestId("error")).toBeNull();
    await act(async () => form().requestSubmit());
    await flushTasks(2);
    expect(supportsUserInvalid()).toBe(!fallback);
    expect(screen.getByTestId("error")).toHaveTextContent(control().validationMessage);
    expect(control()).toHaveAttribute("aria-invalid", "true");
    expect(document.activeElement).toBe(control());
    await act(async () => form().reset());
    await flushMicrotasks();
    expect(screen.queryByTestId("error")).toBeNull();
    expect(control()).toHaveAttribute("aria-invalid", "false");
  });

  it(`checkValidity() ${fallback ? "counts as an attempt (the fallback cannot tell)" : "shows nothing"}`, async () => {
    render(
      <TestForm>
        <EmailField />
      </TestForm>,
    );
    await flushMicrotasks();
    await act(async () => {
      expect(form().checkValidity()).toBe(false);
    });
    await flushTasks(2);
    if (fallback) {
      expect(screen.getByTestId("error")).toBeInTheDocument();
      expect(control()).toHaveAttribute("aria-invalid", "true");
    } else {
      expect(screen.queryByTestId("error")).toBeNull();
      expect(control()).toHaveAttribute("aria-invalid", "false");
    }
  });
});

describe.each([
  ["fallback", true],
  ["real :user-invalid", false],
] as const)("controls outside a Field (%s)", (_name, fallback) => {
  beforeEach(() => {
    if (fallback) stubNoUserInvalid();
  });

  it(`MultiSelect: checkValidity() ${fallback ? "focuses the Trigger" : "leaves the focus"}; a submission attempt focuses it`, async () => {
    render(
      <TestForm>
        <MultiSelect.Root name="toppings" required>
          <MultiSelect.Trigger aria-label="Toppings" data-testid="trigger">
            <MultiSelect.Value />
          </MultiSelect.Trigger>
          <MultiSelect.Popup>
            <MultiSelect.List>
              <MultiSelect.Option value="cheese">Cheese</MultiSelect.Option>
            </MultiSelect.List>
          </MultiSelect.Popup>
        </MultiSelect.Root>
      </TestForm>,
    );
    const trigger = screen.getByTestId("trigger");
    await flushMicrotasks();
    await act(async () => {
      expect(form().checkValidity()).toBe(false);
    });
    await flushTasks(2);
    expect(document.activeElement === trigger).toBe(fallback);
    await act(async () => form().requestSubmit());
    await flushTasks(2);
    expect(document.activeElement).toBe(trigger);
  });

  it(`Listbox: checkValidity() ${fallback ? "focuses the List" : "leaves the focus"}; a submission attempt focuses it`, async () => {
    render(
      <TestForm>
        <Listbox.Root name="fruits" selectionMode="multiple" required aria-label="Fruits">
          <Listbox.List data-testid="list">
            <Listbox.Option value="apple">Apple</Listbox.Option>
            <Listbox.Option value="pear">Pear</Listbox.Option>
          </Listbox.List>
        </Listbox.Root>
      </TestForm>,
    );
    const list = screen.getByTestId("list");
    const inList = () => list.contains(document.activeElement);
    await flushMicrotasks();
    await act(async () => {
      expect(form().checkValidity()).toBe(false);
    });
    await flushTasks(2);
    expect(inList()).toBe(fallback);
    await act(async () => form().requestSubmit());
    await flushTasks(2);
    expect(inList()).toBe(true);
  });
});
