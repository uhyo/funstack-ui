// DateField rows that need a real engine (design/components/date-field.md 10): the browser's message
// for a text in the wrong format, in and outside a Field; a real submission by Enter and by a button;
// IME (Chromium through CDP; the other engines get the composing keydown); the announcement;
// hydration in several locales (rendered to HTML in the engine itself; that Node writes the same texts
// is read-date.browser.test.ts); the far years in the native input.
import { act, render, screen } from "@testing-library/react";
import { useEffect, useRef, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { cdp, userEvent } from "vitest/browser";
import { user } from "../__tests__/browser-user.js";
import { browserName, supportsAriaNotify } from "../__tests__/engine.js";
import { flushMicrotasks } from "../__tests__/helpers.js";
import { ActionErrorProvider } from "../action-error/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { DateField } from "./index.js";
import type { DateFieldRootSingleProps } from "./index.js";

const input = () => screen.getByTestId("input") as HTMLInputElement;
const hidden = () => input().nextElementSibling as HTMLInputElement;

/** What the engine says for a text that does not match its format, without its full stop. */
function engineMessage(): string {
  const probe = document.createElement("input");
  probe.pattern = "a";
  probe.value = "b";
  return probe.validationMessage.replace(/\.$/, "");
}

function Due(props: Partial<DateFieldRootSingleProps>) {
  return (
    <DateField.Root locale="en-GB" defaultValue="2027-01-10" {...props}>
      <DateField.Input data-testid="input" aria-label="Due" />
      <DateField.Format />
    </DateField.Root>
  );
}

async function write(text: string): Promise<void> {
  await user.clear(input());
  await user.type(input(), text);
}

describe("DateField in an engine", () => {
  it("not a date: the engine's own message and the format; the visible input is :user-invalid", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<Due />);
    await write("31/2/2027");
    await user.tab();
    expect(engineMessage()).not.toBe("");
    expect(hidden().validationMessage).toBe(`${engineMessage()}: day/month/year`);
    expect(input().validationMessage).toBe(hidden().validationMessage);
    expect(input().matches(":user-invalid")).toBe(true);
    expect(input().value).toBe("31/2/2027");
  });

  it("outside a Field the browser reports on the visible input, and nothing is submitted", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const submitted = vi.fn((event: SubmitEvent) => event.preventDefault());
    render(
      <form onSubmit={(event) => submitted(event.nativeEvent as SubmitEvent)}>
        <Due name="due" />
        <button>Send</button>
      </form>,
    );
    const reported = vi.fn((event: Event) => {
      const report = !event.defaultPrevented;
      // No bubble: Firefox's swallows the next click, also the next test's.
      event.preventDefault();
      return report;
    });
    input().addEventListener("invalid", reported);
    await write("31/2/2027");
    await user.keyboard("{Enter}");
    await user.click(screen.getByText("Send"));
    expect(submitted).not.toHaveBeenCalled();
    expect(reported).toHaveBeenCalledTimes(2);
    expect(reported.mock.results.map(({ value }) => value)).toEqual([true, true]);
  });

  // Without `ownMessage` the Field emptied the slot, and the form posted "" under the text.
  it.each([false, true])(
    "in a Field (required: %s): never submitted without the day",
    async (required) => {
      const sent: unknown[] = [];
      render(
        <Form.Root action={(data) => void sent.push(data.get("due"))}>
          <Field.Root name="due" required={required}>
            <Field.Label>Due</Field.Label>
            <Due />
            <Field.Error data-testid="error" />
          </Field.Root>
          <button>Send</button>
        </Form.Root>,
      );
      await write("31/2/2027");
      await user.click(screen.getByText("Send"));
      await flushMicrotasks();
      await user.click(input());
      await user.keyboard("{Enter}");
      await flushMicrotasks();
      expect(sent).toEqual([]);
      expect(input().value).toBe("31/2/2027");
      expect(screen.getByTestId("error").textContent).toBe(`${engineMessage()}: day/month/year`);
    },
  );

  it("in a Field: the error at the commit; the form goes out with the corrected day, by Enter", async () => {
    const sent: (FormDataEntryValue | null)[] = [];
    render(
      <Form.Root action={(data) => void sent.push(data.get("due"))}>
        <Field.Root name="due">
          <Field.Label>Due</Field.Label>
          <Due />
          <Field.Error data-testid="error" />
        </Field.Root>
        <button>Send</button>
      </Form.Root>,
    );
    await write("31/2/2027");
    await user.keyboard("{Enter}");
    await flushMicrotasks();
    expect(screen.getByTestId("error").textContent).toBe(`${engineMessage()}: day/month/year`);
    await user.click(screen.getByText("Send"));
    await flushMicrotasks();
    expect(sent).toEqual([]);
    expect(document.activeElement).toBe(input());
    await write("28/2/27");
    await user.keyboard("{Enter}");
    await vi.waitFor(() => expect(sent).toEqual(["2027-02-28"]));
    expect(screen.queryByTestId("error")).toBeNull();
    // React resets the form after its action.
    await vi.waitFor(() => expect(input().value).toBe("10/01/2027"));
  });

  // field-form.md 7.6: what the form posts is what the field shows, however an autosave is made.
  it.each(["a listener of the form", "onInput", "an effect", "a timer"])(
    "an autosave by requestSubmit() in %s, at every key: the whole day or nothing",
    async (way) => {
      const sent: string[] = [];
      function App() {
        const form = useRef<HTMLFormElement>(null);
        const [edits, setEdits] = useState(0);
        useEffect(() => {
          if (way !== "a listener of the form") return;
          const element = form.current!;
          const save = () => element.requestSubmit();
          element.addEventListener("input", save);
          return () => element.removeEventListener("input", save);
        }, []);
        useEffect(() => {
          if (edits === 0) return;
          if (way === "an effect") form.current!.requestSubmit();
          if (way !== "a timer") return;
          const timer = setTimeout(() => form.current!.requestSubmit(), 5);
          return () => clearTimeout(timer);
        }, [edits]);
        return (
          <Form.Root
            ref={form}
            autoReset={false}
            action={(data) => void sent.push(`${String(data.get("due"))} under ${input().value}`)}
            onInput={() => {
              setEdits((n) => n + 1);
              if (way === "onInput") form.current!.requestSubmit();
            }}
          >
            <Field.Root name="due">
              <Field.Label>Due</Field.Label>
              <Due defaultValue="2027-01-10" />
              {/* Without it Firefox shows a bubble, which takes the next click. */}
              <Field.Error />
            </Field.Root>
          </Form.Root>
        );
      }
      vi.spyOn(console, "warn").mockImplementation(() => {});
      render(<App />);
      await user.clear(input());
      for (const key of "10/1/2026") {
        await user.keyboard(key);
        await flushMicrotasks();
      }
      await vi.waitFor(() => expect(sent.at(-1)).toBe("2026-01-10 under 10/1/2026"));
      // The emptied field was posted too, in the ways that are in time for it; nothing between.
      expect(sent.filter((entry) => entry !== " under ")).toEqual(["2026-01-10 under 10/1/2026"]);
    },
  );

  it.each([
    ["at once", { day: 0, form: 0, fails: false }],
    ["a slow valueChangeAction", { day: 120, form: 0, fails: false }],
    ["a slow valueChangeAction whose first call fails", { day: 120, form: 0, fails: true }],
    ["a first call that fails at once", { day: 0, form: 0, fails: true }],
    ["a slow form", { day: 0, form: 120, fails: false }],
    ["a slow form whose first call fails", { day: 0, form: 120, fails: true }],
  ])(
    "the year first, an autosave at every key, %s: the last day is saved last, and no key is lost",
    async (_name, { day, form, fails }) => {
      const sent: string[] = [];
      const saved: string[] = [];
      const onError = vi.fn();
      const wait = (ms: number) =>
        ms === 0 ? undefined : new Promise((resolve) => setTimeout(resolve, ms));
      const failFirst = (calls: string[]) => {
        if (fails && calls.length === 1) throw new Error("offline");
      };
      vi.spyOn(console, "warn").mockImplementation(() => {});
      render(
        <ActionErrorProvider onError={onError}>
          <Form.Root
            autoReset={false}
            action={async (data) => {
              const value = String(data.get("due"));
              if (value !== "") sent.push(value);
              await wait(form);
              if (form > 0) failFirst(sent);
            }}
            onInput={(event) => event.currentTarget.requestSubmit()}
          >
            <Field.Root name="due">
              <Field.Label>Due</Field.Label>
              <Due
                defaultValue="2027-01-10"
                locale="ja-JP"
                valueChangeAction={async (next) => {
                  if (next === null) return;
                  saved.push(next.toString());
                  await wait(day);
                  if (form === 0) failFirst(saved);
                }}
              />
              <Field.Error />
            </Field.Root>
          </Form.Root>
        </ActionErrorProvider>,
      );
      await user.clear(input());
      for (const key of "2026/9/15") {
        await user.keyboard(key);
        await flushMicrotasks();
      }
      expect(input().value).toBe("2026/9/15");
      await vi.waitFor(() => {
        expect(saved).toEqual(["2026-09-01", "2026-09-15"]);
        expect(sent).toEqual(["2026-09-01", "2026-09-15"]);
        expect(input()).not.toHaveAttribute("data-pending");
      });
      expect(onError).toHaveBeenCalledTimes(fails ? 1 : 0);
      expect(input().value).toBe("2026/9/15");
      expect(input().selectionStart).toBe(9);
      expect(input()).not.toHaveAttribute("data-unsaved");
      await user.tab();
      expect(input().value).toBe("2026/09/15");
      expect(hidden().value).toBe("2026-09-15");
      await flushMicrotasks();
      expect(saved).toHaveLength(2);
    },
  );

  it("nothing is announced while a date is typed, also after a refusal", async () => {
    render(
      <Form.Root>
        <Field.Root name="due" validate={(value) => (value < "2027" ? "Too early" : null)}>
          <Field.Label>Due</Field.Label>
          <Due />
          <Field.Error data-testid="error" />
        </Field.Root>
        <button>Send</button>
      </Form.Root>,
    );
    await write("31/2/2027");
    await user.keyboard("{Enter}");
    await flushMicrotasks();
    const spoken: string[] = [];
    for (const target of [Element.prototype, Document.prototype]) {
      if (!("ariaNotify" in target)) continue;
      vi.spyOn(target as { ariaNotify: (text: string) => void }, "ariaNotify").mockImplementation(
        (text) => void spoken.push(text),
      );
    }
    await write("5/9/2026");
    await flushMicrotasks();
    expect(document.querySelector("[aria-live], [role=alert], [role=status], output")).toBeNull();
    expect(spoken).toEqual([]);
    expect(input().value).toBe("5/9/2026");
  });

  it("a refused text corrected with a two-digit year, then a click on Send: one click is enough", async () => {
    const sent: unknown[] = [];
    render(
      <Form.Root autoReset={false} action={(data) => void sent.push(data.get("due"))}>
        <Field.Root name="due">
          <Field.Label>Due</Field.Label>
          <Due />
          <div>
            <Field.Error data-testid="error" />
          </div>
        </Field.Root>
        <button>Send</button>
      </Form.Root>,
    );
    await write("31/2/2027");
    await user.tab();
    await vi.waitFor(() => expect(screen.getByTestId("error")).toBeVisible());
    await write("1/2/27");
    await user.click(screen.getByText("Send"));
    await vi.waitFor(() => expect(sent).toEqual(["2027-02-01"]));
  });

  it("a refused text that Escape ends takes its error along, so one click on Send is enough", async () => {
    const sent: unknown[] = [];
    render(
      <Form.Root
        autoReset={false}
        data-testid="form"
        action={(data) => void sent.push(data.get("due"))}
      >
        <Field.Root name="due">
          <Field.Label>Due</Field.Label>
          <Due defaultValue="2026-09-05" />
          <div>
            <Field.Error data-testid="error" />
          </div>
        </Field.Root>
        <button>Send</button>
      </Form.Root>,
    );
    await write("x");
    await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
    await vi.waitFor(() => expect(screen.getByTestId("error")).toBeVisible());
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(screen.queryByTestId("error")).toBeNull());
    await user.click(screen.getByText("Send"));
    await vi.waitFor(() => expect(sent).toEqual(["2026-09-05"]));
  });

  it("text put in by a script or an autofill, then a click on Send", async () => {
    const sent: unknown[] = [];
    render(
      <Form.Root autoReset={false} action={(data) => void sent.push(data.get("due"))}>
        <Field.Root name="due" required>
          <Field.Label>Due</Field.Label>
          <Due defaultValue={null} />
        </Field.Root>
        <button>Send</button>
      </Form.Root>,
    );
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      setValue.call(input(), "6/9/2026");
      input().dispatchEvent(new Event("input", { bubbles: true }));
      input().dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(input().value).toBe("06/09/2026");
    await user.click(screen.getByText("Send"));
    await vi.waitFor(() => expect(sent).toEqual(["2026-09-06"]));
  });

  it("clicking the submit button right after typing posts the typed day", async () => {
    const sent: unknown[] = [];
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          sent.push(new FormData(event.currentTarget).get("due"));
        }}
      >
        <Due name="due" />
        <button>Send</button>
      </form>,
    );
    await write("5 September 2027");
    await user.click(screen.getByText("Send"));
    expect(sent).toEqual(["2027-09-05"]);
  });

  it("the native messages for min, max and required", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<Due min="2027-01-05" max="2027-01-20" required />);
    for (const [text, flag] of [
      ["1/1/2027", "rangeUnderflow"],
      ["1/2/2027", "rangeOverflow"],
    ] as const) {
      await write(text);
      await user.tab();
      expect(hidden().validity[flag], text).toBe(true);
      expect(input().validationMessage).not.toBe("");
    }
    await user.clear(input());
    await user.tab();
    expect(hidden().validity.valueMissing).toBe(true);
  });

  it("holds every year a text can mean, from the first to the last one", async () => {
    render(<Due defaultValue={null} />);
    for (const [text, value] of [
      ["5/9/1000", "1000-09-05"],
      ["31/12/9999", "9999-12-31"],
    ] as const) {
      await write(text);
      await user.tab();
      expect(hidden().value).toBe(value);
    }
  });

  it("a year before 1000 only with a `min` that early; its own text can be edited", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { rerender } = render(<Due />);
    await write("5/9/0206");
    await user.tab();
    expect(hidden().value).toBe("");
    expect(input()).toHaveAttribute("data-unsaved");
    rerender(<Due min="0001-01-01" />);
    for (const [text, value] of [
      ["5/9/0001", "0001-09-05"],
      ["5/9/0206", "0206-09-05"],
    ] as const) {
      await write(text);
      await user.tab();
      expect(hidden().value).toBe(value);
    }
    expect(input().value).toBe("05/09/0206");
    await write(input().value.replace("05", "06"));
    await user.tab();
    expect(hidden().value).toBe("0206-09-06");
  });

  it.runIf(supportsAriaNotify)("announces the day in words", async () => {
    render(<Due />);
    const notify = vi.spyOn(
      input() as unknown as { ariaNotify: (text: string) => void },
      "ariaNotify",
    );
    await write("5/9/2027");
    await user.tab();
    expect(notify.mock.calls.map(([text]) => text)).toEqual(["Sunday, 5 September 2027"]);
  });

  it("IME: the composition is the draft; the Enter that confirms it does not commit, the next one does", async () => {
    const action = vi.fn();
    render(<Due locale="ja-JP" valueChangeAction={action} />);
    await user.clear(input());
    const typed = "２０２７年９月５日";
    if (browserName === "chromium") {
      const session = cdp();
      await act(async () => {
        await session.send("Input.imeSetComposition", {
          text: typed,
          selectionStart: typed.length,
          selectionEnd: typed.length,
        });
      });
      await vi.waitFor(() => expect(input().value).toBe(typed));
      await act(async () => {
        await session.send("Input.dispatchKeyEvent", {
          type: "keyDown",
          key: "Enter",
          code: "Enter",
          windowsVirtualKeyCode: 229,
        });
        await session.send("Input.insertText", { text: typed });
      });
    } else {
      await user.type(input(), typed);
      for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
        await act(async () => {
          input().dispatchEvent(
            new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...init }),
          );
        });
      }
    }
    await flushMicrotasks();
    expect(input().value).toBe(typed);
    expect(action).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    await flushMicrotasks();
    expect(action).toHaveBeenCalledTimes(1);
    expect(String(action.mock.calls[0]![0])).toBe("2027-09-05");
    expect(input().value).toBe("2027/09/05");
  });

  it.each(["en-US", "en-GB", "de-DE", "ja-JP", "ar-EG", "fa-IR"])(
    "hydrates in %s without a mismatch; text typed before is requested",
    async (locale) => {
      const errors = vi.spyOn(console, "error");
      const action = vi.fn();
      const recoverable = vi.fn();
      const ui = (
        <DateField.Root locale={locale} defaultValue="2027-01-10" valueChangeAction={action}>
          <DateField.Input data-testid="input" aria-label="Due" />
          <DateField.Format />
          <DateField.Value />
        </DateField.Root>
      );
      const container = document.createElement("div");
      document.body.append(container);
      container.innerHTML = renderToString(ui);
      await userEvent.fill(container.querySelector("input")!, "2027-09-05");
      // Leaves the input: what is still being typed is not committed.
      (document.activeElement as HTMLElement).blur();
      const root = await act(async () =>
        hydrateRoot(container, ui, { onRecoverableError: recoverable }),
      );
      onTestFinished(async () => {
        await act(async () => root.unmount());
        container.remove();
      });
      await flushMicrotasks();
      expect(recoverable).not.toHaveBeenCalled();
      expect(errors).not.toHaveBeenCalled();
      expect(action.mock.calls.map(([next]) => String(next))).toEqual(["2027-09-05"]);
      expect(hidden().value).toBe("2027-09-05");
    },
  );
});
