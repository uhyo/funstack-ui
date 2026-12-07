// `details.keepDraft()` with real keys (#300; text-field.md 14 browser row, the NumberField rows of
// the CHANGELOG entry "#300: `details.keepDraft()`"): the caret and the selection are where they
// were after the settle, the library writes no text (so `tooShort` keeps flagging text kept by
// it), a real Tab through the unsaved field dispatches nothing, a real Enter (and Ctrl+Enter in a
// textarea) retries, and a form submitted while the field is unsaved posts the kept text. Runs
// in Chromium, Firefox and WebKit.
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { quietPeriod, settle } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { flushMicrotasks } from "../__tests__/helpers.js";
import { NumberField } from "../number-field/index.js";
import type { DraftKeepable, Rejectable } from "../internal/types.js";
import { TextField } from "./index.js";
import type { TextFieldValueCommitDetails } from "./index.js";

type Fn = (
  next: string,
  details: TextFieldValueCommitDetails & Rejectable & DraftKeepable,
) => unknown;

const field = () => screen.getByTestId("field") as HTMLInputElement | HTMLTextAreaElement;

/** Counts the writes to the element's `value` (react-dom's value tracker stays in the chain). */
function spyValueWrites(element: HTMLElement): { count: number } {
  const writes = { count: 0 };
  let owner: object | null = element;
  let descriptor: PropertyDescriptor | undefined;
  while (owner !== null && descriptor === undefined) {
    descriptor = Object.getOwnPropertyDescriptor(owner, "value");
    owner = Object.getPrototypeOf(owner) as object | null;
  }
  const inner = descriptor!;
  Object.defineProperty(element, "value", {
    configurable: true,
    enumerable: inner.enumerable ?? false,
    get() {
      return inner.get!.call(this);
    },
    set(next: string) {
      writes.count += 1;
      inner.set!.call(this, next);
    },
  });
  return writes;
}

/** A save that fails until `ok.current` is set; a controlled parent adopts what was saved. */
function Notes({
  action,
  controlled = false,
  textarea = false,
  minLength,
}: {
  action: Fn;
  controlled?: boolean;
  textarea?: boolean;
  minLength?: number;
}) {
  const [value, setValue] = useState("Plan");
  return (
    <form data-testid="form" onSubmit={(event) => event.preventDefault()}>
      <TextField
        data-testid="field"
        aria-label="Notes"
        name="notes"
        minLength={minLength}
        {...(controlled ? { value } : { defaultValue: "Plan" })}
        {...(textarea ? { render: <textarea rows={3} /> } : {})}
        valueCommitAction={async (next, details) => {
          const saved = await action(next, details);
          if (saved === true) setValue(next);
        }}
      />
      <button type="button">Next</button>
    </form>
  );
}

const refuse: Fn = async (_next, details) => {
  await Promise.resolve();
  details.keepDraft();
};

describe("TextField: keepDraft() with real keys (#300)", () => {
  it("the caret and the text stay through the settle; no value write; Tab dispatches nothing; Enter retries", async () => {
    const action = vi.fn<Fn>(refuse);
    render(<Notes action={action} />);
    await flushMicrotasks();
    await user.click(field());
    await user.keyboard("{ControlOrMeta>}a{/ControlOrMeta}Report");
    field().setSelectionRange(2, 2);
    const writes = spyValueWrites(field());
    await user.keyboard("{Enter}");
    await settle(() => expect(field()).toHaveAttribute("data-unsaved", ""));
    expect(action).toHaveBeenCalledTimes(1);
    expect(field().value).toBe("Report");
    expect(writes.count).toBe(0);
    expect(document.activeElement).toBe(field());
    expect([field().selectionStart, field().selectionEnd]).toEqual([2, 2]);
    // A real Tab out and back in: nothing dispatched, the draft stays.
    await user.tab();
    await user.tab({ shift: true });
    await quietPeriod(100, "a blur must not retry");
    expect(action).toHaveBeenCalledTimes(1);
    expect(field().value).toBe("Report");
    // A real Enter: the retry.
    await user.keyboard("{Enter}");
    await settle(() => expect(action).toHaveBeenCalledTimes(2));
    expect(action.mock.calls[1]![0]).toBe("Report");
    await settle(() => expect(field()).toHaveAttribute("data-unsaved", ""));
    expect(writes.count).toBe(0);
  });

  it("minLength text kept by it still matches :invalid (tooShort): the text was not rewritten", async () => {
    // Controlled, so the invalid text takes the writing path (cleared, optimistic, restored).
    render(<Notes action={refuse} controlled minLength={5} />);
    await flushMicrotasks();
    await user.click(field());
    await user.keyboard("{ControlOrMeta>}a{/ControlOrMeta}ab");
    expect(field().validity.tooShort).toBe(true);
    await user.tab();
    await settle(() => expect(field()).toHaveAttribute("data-unsaved", ""));
    expect(field().value).toBe("ab");
    expect(field().validity.tooShort).toBe(true);
    expect(field().matches(":invalid")).toBe(true);
  });

  for (const modifier of ["Control", "Meta"] as const) {
    it(`a textarea: a real ${modifier}+Enter retries`, async () => {
      const action = vi.fn<Fn>(refuse);
      render(<Notes action={action} textarea />);
      await flushMicrotasks();
      await user.click(field());
      await user.keyboard("{ControlOrMeta>}a{/ControlOrMeta}Line");
      await user.tab();
      await settle(() => expect(field()).toHaveAttribute("data-unsaved", ""));
      await user.click(field());
      await user.keyboard(`{${modifier}>}{Enter}{/${modifier}}`);
      await settle(() => expect(action).toHaveBeenCalledTimes(2));
      expect(action.mock.calls[1]![0]).toBe("Line");
      await quietPeriod(100, "no line after the commit");
      expect(field().value).toBe("Line");
    });
  }

  it("a form submitted while the field is data-unsaved posts the kept text", async () => {
    render(<Notes action={refuse} />);
    await flushMicrotasks();
    await user.click(field());
    await user.keyboard("{ControlOrMeta>}a{/ControlOrMeta}Report");
    await user.tab();
    await settle(() => expect(field()).toHaveAttribute("data-unsaved", ""));
    const form = screen.getByTestId("form") as HTMLFormElement;
    const posted: (FormDataEntryValue | null)[] = [];
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      posted.push(new FormData(form).get("notes"));
    });
    form.requestSubmit();
    expect(posted).toEqual(["Report"]);
  });
});

describe("NumberField: keepDraft() with real keys (#300)", () => {
  function Line({ action }: { action: (next: number | null) => void }) {
    return (
      <form data-testid="form" onSubmit={(event) => event.preventDefault()}>
        <NumberField.Root
          locale="en-US"
          name="qty"
          defaultValue={1}
          valueCommitAction={async (next, details) => {
            action(next);
            await Promise.resolve();
            details.keepDraft();
          }}
        >
          <NumberField.Input data-testid="field" aria-label="Quantity" />
        </NumberField.Root>
        <button type="button">Next</button>
      </form>
    );
  }

  it("typed text kept, the caret stays; Tab nothing; Enter retries; the form posts the draft", async () => {
    const action = vi.fn<(next: number | null) => void>();
    render(<Line action={action} />);
    await flushMicrotasks();
    await user.click(field());
    await user.keyboard("{ControlOrMeta>}a{/ControlOrMeta}12");
    field().setSelectionRange(1, 1);
    await user.keyboard("{Enter}");
    await settle(() => expect(field()).toHaveAttribute("data-unsaved", ""));
    expect(action.mock.calls).toEqual([[12]]);
    expect(field().value).toBe("12");
    expect([field().selectionStart, field().selectionEnd]).toEqual([1, 1]);
    await user.tab();
    await user.tab({ shift: true });
    await quietPeriod(100, "a blur must not retry");
    expect(action).toHaveBeenCalledTimes(1);
    await user.keyboard("{Enter}");
    await settle(() => expect(action).toHaveBeenCalledTimes(2));
    await settle(() => expect(field()).toHaveAttribute("data-unsaved", ""));
    const form = screen.getByTestId("form") as HTMLFormElement;
    expect(new FormData(form).get("qty")).toBe("12");
  });

  // Non-canonical text (conventions 2.4.2 item 4): the typed commit shows `format(next)` from its
  // dispatch, and the refusal puts back that same text, so the caret set after the dispatch stays.
  for (const [typed, shown, posted] of [
    ["12.0", "12", "12"],
    ["1200", "1,200", "1200"],
  ] as const) {
    it(`non-canonical ${typed}: ${shown} from the dispatch, kept through the settle with the caret`, async () => {
      const action = vi.fn<(next: number | null) => void>();
      render(<Line action={action} />);
      await flushMicrotasks();
      await user.click(field());
      await user.keyboard(`{ControlOrMeta>}a{/ControlOrMeta}${typed}`);
      await user.keyboard("{Enter}");
      expect(field().value).toBe(shown);
      field().setSelectionRange(1, 1);
      await settle(() => expect(field()).toHaveAttribute("data-unsaved", ""));
      expect(field().value).toBe(shown);
      expect([field().selectionStart, field().selectionEnd]).toEqual([1, 1]);
      expect(document.activeElement).toBe(field());
      const form = screen.getByTestId("form") as HTMLFormElement;
      expect(new FormData(form).get("qty")).toBe(posted);
    });
  }
});
