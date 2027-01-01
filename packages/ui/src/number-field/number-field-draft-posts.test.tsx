// The form posts what the field shows, or is refused (design/components/field-form.md 7.6;
// number-field.md 4.1). The driver of the autosaves is number-field.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  blur,
  hidden,
  inc,
  input,
  key,
  root,
  typeText,
} from "../__tests__/drivers/number-field.js";
import { deferred, flushMicrotasks, hydrateFromServer } from "../__tests__/helpers.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import type { DraftKeepable, Rejectable } from "../internal/types.js";
import { NumberField } from "./index.js";
import type { NumberFieldRootProps } from "./index.js";

type Commit = (next: number | null, details: Rejectable & DraftKeepable) => unknown;

/** At 5, in a form; controlled: a parent that adopts the number when the action has succeeded. */
function Harness({
  isControlled = false,
  commit,
  ...props
}: Omit<NumberFieldRootProps, "value" | "defaultValue" | "valueCommitAction"> & {
  isControlled?: boolean;
  commit?: Commit;
}) {
  const [value, setValue] = useState<number | null>(5);
  return (
    <form data-testid="form">
      <NumberField.Root
        data-testid="root"
        name="n"
        locale="en-US"
        {...(isControlled ? { value } : { defaultValue: 5 })}
        valueCommitAction={async (next, details) => {
          if ((await commit?.(next, details)) === false) return;
          startTransition(() => setValue(next));
        }}
        {...props}
      >
        <NumberField.Input data-testid="input" aria-label="N" />
        <NumberField.Increment data-testid="inc" />
      </NumberField.Root>
    </form>
  );
}
const form = () => screen.getByTestId<HTMLFormElement>("form");
const asked = (commit: ReturnType<typeof vi.fn<Commit>>) => commit.mock.calls.map(([next]) => next);

/** What a submission posts now, or `refused`. */
async function submitted(): Promise<string> {
  let sent = "refused";
  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    sent = String(new FormData(form()).get("n"));
  };
  form().addEventListener("submit", onSubmit);
  await act(async () => form().requestSubmit());
  form().removeEventListener("submit", onSubmit);
  await flushMicrotasks(3);
  return sent;
}

describe.each([
  ["uncontrolled", false],
  ["controlled", true],
])("NumberField: a submission while the user types (%s)", (_name, isControlled) => {
  it.each([
    ["12", "12"],
    ["1,234.5", "1234.5"],
    ["12.", "12"],
    ["", ""],
    ["12abc", "refused"],
    ["1,5", "refused"],
    ["-", "refused"],
  ])("%s: %s", async (text, result) => {
    const commit = vi.fn<Commit>();
    render(<Harness isControlled={isControlled} commit={commit} />);
    typeText(text);
    expect(commit).not.toHaveBeenCalled();
    expect(await submitted()).toBe(result);
    expect(asked(commit).map(String)).toEqual(
      result === "refused" ? [] : [result === "" ? "null" : result],
    );
    // The text under the caret is as typed.
    expect(input().value).toBe(text);
    expect(input()).not.toHaveAttribute("data-unsaved");
  });

  it("the next keys go on from the text; the blur re-formats it and requests nothing more", async () => {
    const commit = vi.fn<Commit>();
    render(<Harness isControlled={isControlled} commit={commit} />);
    typeText("1.50");
    expect(await submitted()).toBe("1.5");
    expect(await submitted()).toBe("1.5");
    expect(input().value).toBe("1.50");
    typeText("1.505");
    expect(await submitted()).toBe("1.505");
    typeText("1234");
    expect(await submitted()).toBe("1234");
    expect(input().value).toBe("1234");
    blur();
    await flushMicrotasks();
    expect(input().value).toBe("1,234");
    expect(hidden().value).toBe("1234");
    expect(asked(commit)).toEqual([1.5, 1.505, 1234]);
  });

  it("a step goes on from the submitted number", async () => {
    const commit = vi.fn<Commit>();
    render(<Harness isControlled={isControlled} commit={commit} />);
    typeText("12");
    await submitted();
    key("ArrowUp");
    await flushMicrotasks();
    expect(asked(commit)).toEqual([12, 13]);
    expect(input().value).toBe("13");
    expect(hidden().value).toBe("13");
  });

  it("details.reject() of a submission's number: back to the saved one, unless the user typed on", async () => {
    let gate = deferred();
    const commit = vi.fn<Commit>(async (_next, details) => {
      await gate.promise;
      details.reject();
      return false;
    });
    render(<Harness isControlled={isControlled} commit={commit} />);
    typeText("12");
    await submitted();
    await act(async () => gate.resolve());
    await flushMicrotasks(3);
    expect(input().value).toBe("5");
    expect(hidden().value).toBe("5");
    gate = deferred();
    typeText("12");
    await submitted();
    typeText("123");
    await act(async () => gate.resolve());
    await flushMicrotasks(3);
    expect(input().value).toBe("123");
    expect(hidden().value).toBe("123");
  });

  it.each(["in the event", "after an await"])(
    "after details.reject() %s the next submission posts the saved number",
    async (when) => {
      const commit = vi.fn<Commit>((_next, details) => {
        if (when === "in the event") return (details.reject(), false);
        return Promise.resolve().then(() => (details.reject(), false));
      });
      const heard: unknown[] = [];
      render(
        <Harness
          isControlled={isControlled}
          commit={commit}
          valueChangeAction={(next) => void heard.push(next)}
        />,
      );
      typeText("12");
      expect(await submitted()).toBe("12");
      await flushMicrotasks(3);
      expect(input().value).toBe("5");
      expect(hidden().value).toBe("5");
      expect(root()).not.toHaveAttribute("data-unsaved");
      expect(await submitted()).toBe("5");
      expect(asked(commit)).toEqual([12]);
      expect(heard).toEqual(isControlled ? [12] : [12, 5]);
    },
  );
});

describe("NumberField: the form posts what the field shows, or is refused", () => {
  it("required, min, max and step speak for the text on screen", async () => {
    render(<Harness required min={2} max={100} step={2} />);
    for (const [text, flag] of [
      ["", "valueMissing"],
      ["1", "rangeUnderflow"],
      ["102", "rangeOverflow"],
      ["3", "stepMismatch"],
    ] as const) {
      typeText(text);
      expect(hidden().validity[flag], text).toBe(true);
      expect(await submitted()).toBe("refused");
    }
    typeText("4");
    expect(await submitted()).toBe("4");
  });

  it("a listener of the form that submits at every input finds the number of that input", () => {
    const sent: string[] = [];
    render(<Harness />);
    form().addEventListener("input", () => {
      sent.push(form().checkValidity() ? String(new FormData(form()).get("n")) : "refused");
    });
    for (const text of ["-", "-1", "-1.", "-1.5", "-1.5x"]) typeText(text);
    expect(sent).toEqual(["refused", "-1", "-1", "-1.5", "refused"]);
  });

  it("a text that is no number still goes back to the saved one at the blur and at Enter, and blocks nothing then", async () => {
    const commit = vi.fn<Commit>();
    render(<Harness commit={commit} />);
    for (const end of [blur, () => void key("Enter")]) {
      typeText("abc");
      expect(hidden().validity.customError).toBe(true);
      end();
      // In the event itself: an implicit submission follows the Enter.
      expect(hidden().value).toBe("5");
      expect(hidden().validity.valid).toBe(true);
      expect(input().validity.valid).toBe(true);
      expect(input().value).toBe("5");
      expect(await submitted()).toBe("5");
    }
    expect(commit).not.toHaveBeenCalled();
  });

  it("Escape, a reset and a step that changes nothing put the hidden input back", async () => {
    render(<Harness max={5} />);
    typeText("abc");
    expect(key("Escape")).toBe(false);
    expect(hidden().value).toBe("5");
    typeText("abc");
    await act(async () => form().reset());
    await flushMicrotasks();
    expect(hidden().value).toBe("5");
    expect(hidden().validity.valid).toBe(true);
    typeText("abc");
    key("ArrowUp");
    expect(hidden().value).toBe("5");
    expect(await submitted()).toBe("5");
  });

  // An implicit submission, or a shortcut of the app, can follow in the same event.
  it.each(["Enter", "Escape", "ArrowUp"])("%s puts it back in the key event itself", (name) => {
    render(<Harness max={5} />);
    typeText("abc");
    let seen: unknown;
    act(() => {
      fireEvent.keyDown(input(), { key: name });
      seen = [hidden().value, hidden().validity.valid, input().validity.valid];
    });
    expect(seen).toEqual(["5", true, true]);
  });

  it("noValidate: a text that is no number posts nothing and stays", async () => {
    const commit = vi.fn<Commit>();
    render(<Harness commit={commit} />);
    form().noValidate = true;
    typeText("abc");
    expect(await submitted()).toBe("");
    expect(input().value).toBe("abc");
    expect(commit).not.toHaveBeenCalled();
  });

  it("a text that arrives without the focus is committed at once, and not announced", async () => {
    const commit = vi.fn<Commit>();
    const announce = vi.fn(() => "said");
    render(<Harness commit={commit} announce={announce} />);
    act(() => void fireEvent.input(input(), { target: { value: "1234" } }));
    await flushMicrotasks();
    expect(asked(commit)).toEqual([1234]);
    expect(input().value).toBe("1,234");
    expect(await submitted()).toBe("1234");
    expect(announce).not.toHaveBeenCalled();
  });

  it("after a submission Escape has nothing to revert, and is not consumed", async () => {
    render(<Harness />);
    typeText("1.50");
    await submitted();
    expect(key("Escape")).toBe(true);
    expect(input().value).toBe("1.50");
    typeText("1.507");
    expect(key("Escape")).toBe(false);
    expect(input().value).toBe("1.5");
  });

  it("the number of a submission fails: the text stays, unsaved; a blur does not try again", async () => {
    const commit = vi.fn<Commit>((_next, details) => (details.keepDraft(), false));
    render(<Harness commit={commit} />);
    typeText("1.50");
    await submitted();
    expect(input().value).toBe("1.50");
    expect(root()).toHaveAttribute("data-unsaved", "");
    blur();
    await flushMicrotasks();
    expect(input().value).toBe("1.50");
    expect(hidden().value).toBe("1.5");
    expect(commit).toHaveBeenCalledTimes(1);
    key("Enter");
    await flushMicrotasks();
    expect(commit).toHaveBeenCalledTimes(2);
  });

  it("a parent that does not adopt the number is not asked again by the blur", async () => {
    const commit = vi.fn<Commit>(() => false);
    render(<Harness isControlled commit={commit} />);
    typeText("12");
    await submitted();
    await submitted();
    expect(input().value).toBe("12");
    blur();
    await flushMicrotasks();
    expect(input().value).toBe("5");
    expect(hidden().value).toBe("5");
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("the buttons step from the text, and from the saved number when it is none", () => {
    render(<Harness max={5} />);
    expect(inc()).toBeDisabled();
    typeText("4");
    expect(inc()).toBeEnabled();
    typeText("abc");
    expect(inc()).toBeDisabled();
  });

  it("inside a Field: a text that is no number blocks without an error, until a submission is refused for it", async () => {
    const onSubmit = vi.fn();
    const validate = vi.fn((_value: string) => null);
    render(
      <Form.Root data-testid="form" autoReset={false} action={(data) => onSubmit(data.get("n"))}>
        <Field.Root name="n" required validate={validate}>
          <Field.Label>N</Field.Label>
          <NumberField.Root locale="en-US" defaultValue={5} min={2}>
            <NumberField.Input data-testid="input" />
          </NumberField.Root>
          <Field.Error data-testid="error">
            {({ validity }) =>
              validity.badInput && !validity.valueMissing ? "no number" : "other"
            }
          </Field.Error>
        </Field.Root>
      </Form.Root>,
    );
    const error = () => screen.queryByTestId("error");
    typeText("1");
    blur();
    await flushMicrotasks();
    expect(error()).toHaveTextContent("other");
    validate.mockClear();
    typeText("12a");
    await flushMicrotasks();
    expect(error()).toBeNull();
    expect(validate).not.toHaveBeenCalled();
    await act(async () => form().requestSubmit());
    await flushMicrotasks(3);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(error()).toHaveTextContent("no number");
    typeText("12");
    await flushMicrotasks();
    expect(error()).toBeNull();
    await act(async () => form().requestSubmit());
    await flushMicrotasks(3);
    expect(onSubmit).toHaveBeenCalledWith("12");
  });

  it("a parent that takes every step and refuses a submission's one: the saved number is back", async () => {
    render(
      <form data-testid="form">
        <NumberField.Root
          name="n"
          locale="en-US"
          value={5}
          valueChangeAction={(_next, details) => details.reject()}
        >
          <NumberField.Input data-testid="input" aria-label="N" />
        </NumberField.Root>
      </form>,
    );
    typeText("12");
    await submitted();
    await flushMicrotasks(3);
    expect(input().value).toBe("5");
    expect(await submitted()).toBe("5");
  });

  // Otherwise the blur of a press on Send removes it, the button moves and the click is lost.
  it.each([
    ["abc", "Escape"],
    ["abc", "Enter"],
    ["abc", "ArrowUp"],
    ["1", "Escape"],
    ["3", "Escape"],
  ])("inside a Field: the error of a refused %s goes with the text at %s", async (text, name) => {
    render(
      <Form.Root data-testid="form" autoReset={false}>
        <Field.Root name="n" validate={(value) => (value === "3" ? "Not 3" : null)}>
          <NumberField.Root locale="en-US" defaultValue={6} min={2} max={6}>
            <NumberField.Input data-testid="input" aria-label="N" />
          </NumberField.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
      </Form.Root>,
    );
    await flushMicrotasks();
    typeText(text);
    await act(async () => form().requestSubmit());
    await flushMicrotasks(3);
    expect(screen.getByTestId("error")).toBeInTheDocument();
    key(name);
    await flushMicrotasks();
    expect(input().value).toBe("6");
    expect(screen.queryByTestId("error")).toBeNull();
    expect(input()).toHaveAttribute("aria-invalid", "false");
  });

  describe("text typed before hydration, on a server that writes another locale", () => {
    const hydrate = async (text: string, change?: (visible: HTMLInputElement) => void) => {
      const commit = vi.fn<Commit>();
      const ui = (locale: string) => (
        <NumberField.Root name="n" locale={locale} defaultValue={1234.5} valueCommitAction={commit}>
          <NumberField.Input data-testid="input" aria-label="N" />
        </NumberField.Root>
      );
      await hydrateFromServer(ui("de-DE"), {
        client: ui("en-US"),
        mutate: (container) => {
          const visible = container.querySelector<HTMLInputElement>('input[type="text"]')!;
          expect(visible.value).toBe("1.234,5");
          visible.value = text;
          change?.(visible);
        },
      });
      return commit;
    };

    it("is read as the user saw the numbers: 1,5 and 1.500", async () => {
      expect(asked(await hydrate("1,5"))).toEqual([1.5]);
      expect(input().value).toBe("1.5");
      expect(input()).toHaveAttribute("data-locale", "en-US");
    });
    it("1.500 is fifteen hundred there, not 1.5", async () => {
      expect(asked(await hydrate("1.500"))).toEqual([1500]);
      expect(input().value).toBe("1,500");
    });

    it("the server's own text is no edit", async () => {
      expect(await hydrate("1.234,5")).not.toHaveBeenCalled();
      expect(input().value).toBe("1,234.5");
      expect(hidden().value).toBe("1234.5");
    });

    it("still being typed: the rest of it too, until the commit", async () => {
      const commit = await hydrate("1.5", (visible) => visible.focus());
      expect(hidden().value).toBe("");
      typeText("1.500");
      expect(hidden().value).toBe("1500");
      blur();
      await flushMicrotasks();
      expect(asked(commit)).toEqual([1500]);
      expect(input().value).toBe("1,500");
      // From here on the browser's.
      typeText("1.5");
      blur();
      await flushMicrotasks();
      expect(asked(commit)).toEqual([1500, 1.5]);
    });

    it.each([null, "xx-nope-1"])(
      "a locale that is not known (%s): no number, never a wrong one",
      async (locale) => {
        const change = (visible: HTMLInputElement) => {
          if (locale === null) visible.removeAttribute("data-locale");
          else visible.setAttribute("data-locale", locale);
        };
        expect(await hydrate("1.500", change)).not.toHaveBeenCalled();
        expect(input().value).toBe("1,234.5");
        expect(hidden().value).toBe("1234.5");
      },
    );
  });
});
