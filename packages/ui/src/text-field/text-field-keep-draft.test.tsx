// TextField `details.keepDraft()` (#300; design/components/text-field.md 5 and 14, the
// `keepDraft()` and "Inside a Field, `keepDraft(message)`" rows; conventions 2.4.2, 3.3.1 rule 9).
// The browser rows (real keys, the caret, `tooShort` after the settle, a form submitted while
// unsaved) are in text-field.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity, Profiler, startTransition, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { field } from "../__tests__/drivers/text-field.js";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectReported,
  expectNotPending,
  expectPending,
  flushMicrotasks,
  flushTasks,
  renderBoth,
  silenceErrors,
} from "../__tests__/helpers.js";
import type { ControlMode } from "../__tests__/helpers.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { isEscapeRequest } from "../internal/escape-key.js";
import type { DraftKeepable, Rejectable } from "../internal/types.js";
import { TextField } from "./index.js";
import type { TextFieldProps, TextFieldState, TextFieldValueCommitDetails } from "./index.js";

type Details = TextFieldValueCommitDetails & Rejectable & DraftKeepable;
/** The test's save: returns `true` when it saved (a controlled parent then adopts). */
type Fn = (next: string, details: Details) => unknown;

function typeText(text: string): void {
  act(() => {
    fireEvent.change(field(), { target: { value: text } });
  });
}

function blur(): void {
  act(() => {
    fireEvent.blur(field());
  });
}

function key(k: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: k,
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  act(() => {
    field().dispatchEvent(event);
  });
  return event;
}

/**
 * Uncontrolled from `initial`, or a controlled parent that adopts only what was saved (the
 * action returned `true`). `adopt` records every adoption; `seen` every render's state.
 */
function Notes({
  mode,
  initial = "Plan",
  action,
  adopt,
  seen,
  outside,
  ...props
}: Omit<TextFieldProps, "value" | "defaultValue" | "valueCommitAction"> & {
  mode: ControlMode;
  initial?: string;
  action: Fn;
  adopt?: (next: string) => void;
  seen?: TextFieldState[];
  outside?: string;
}) {
  const [value, setValue] = useState(initial);
  const shown = outside ?? value;
  return (
    <TextField
      aria-label="Notes"
      {...(mode === "controlled" ? { value: shown } : { defaultValue: initial })}
      valueCommitAction={async (next, details) => {
        const saved = await action(next, details);
        if (saved === true && mode === "controlled") {
          adopt?.(next);
          startTransition(() => setValue(next));
        }
      }}
      className={(state) => {
        seen?.push(state);
        return undefined;
      }}
      {...props}
    />
  );
}

const keep: Fn = async (_next, details) => {
  details.keepDraft();
};

function expectUnsaved(on: boolean): void {
  if (on) expect(field()).toHaveAttribute("data-unsaved", "");
  else expect(field()).not.toHaveAttribute("data-unsaved");
}

renderBoth("TextField: details.keepDraft() (#300)", (mode) => {
  it("after the settle: the text stays as a kept draft, unsaved, nothing written or reported", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const errors = silenceErrors();
    const seen: TextFieldState[] = [];
    const adopt = vi.fn();
    const d = deferred();
    const action = vi.fn<Fn>(async (_next, details) => {
      await d.promise;
      details.keepDraft();
    });
    render(<Notes mode={mode} action={action} adopt={adopt} seen={seen} />);
    typeText("Report");
    blur();
    expectPending(field());
    expectUnsaved(false);
    const from = seen.length;
    await act(async () => d.resolve());
    await flushMicrotasks(2);
    expect(field().value).toBe("Report");
    expectNotPending(field());
    expectUnsaved(true);
    expect(seen.at(-1)).toMatchObject({
      value: "Plan",
      text: "Report",
      unsaved: true,
      pending: false,
    });
    // The trap of the plan: no render between the dispatch and the settle shows the saved text.
    expect(seen.slice(from).map((s) => s.text)).not.toContain("Plan");
    expect(action).toHaveBeenCalledTimes(1);
    expect(adopt).not.toHaveBeenCalled();
    expect(reportError).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });

  it("a synchronous action that calls it: no render shows the saved text either", async () => {
    const seen: TextFieldState[] = [];
    render(<Notes mode={mode} action={(_n, d) => d.keepDraft()} seen={seen} />);
    typeText("Report");
    const from = seen.length;
    blur();
    await flushMicrotasks(2);
    expect(field().value).toBe("Report");
    expectUnsaved(true);
    expect(seen.slice(from).map((s) => s.text)).not.toContain("Plan");
  });

  it("retry: a blur dispatches nothing; the commit key dispatches the same text once", async () => {
    let fail = true;
    const d = deferred();
    const action = vi.fn<Fn>(async (_next, details) => {
      if (action.mock.calls.length === 2) await d.promise;
      if (fail) details.keepDraft();
      else return true;
    });
    render(<Notes mode={mode} action={action} />);
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    expectUnsaved(true);
    // Tab through it, click in and out: nothing.
    field().focus();
    blur();
    await flushMicrotasks(2);
    expect(action).toHaveBeenCalledTimes(1);
    expectUnsaved(true);
    // Enter: the retry, unsaved off while it is pending; a blur after it adds nothing.
    key("Enter");
    blur();
    expect(action).toHaveBeenCalledTimes(2);
    expect(action.mock.calls[1]![0]).toBe("Report");
    expectPending(field());
    expectUnsaved(false);
    expect(field().value).toBe("Report");
    await act(async () => d.resolve());
    await flushMicrotasks(2);
    expect(action).toHaveBeenCalledTimes(2);
    expectUnsaved(true);
    // A third try succeeds: written, not unsaved.
    fail = false;
    key("Enter");
    await flushMicrotasks(3);
    expect(action).toHaveBeenCalledTimes(3);
    expectUnsaved(false);
    expect(field().value).toBe("Report");
    // Written: Escape has nothing to revert.
    expect(key("Escape").defaultPrevented).toBe(false);
    expect(field().value).toBe("Report");
  });

  it("an edit keeps data-unsaved; its blur dispatches the new text", async () => {
    const action = vi.fn<Fn>(keep);
    render(<Notes mode={mode} action={action} />);
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    typeText("Reports");
    expectUnsaved(true);
    blur();
    expect(action).toHaveBeenCalledTimes(2);
    expect(action.mock.calls[1]![0]).toBe("Reports");
    expectUnsaved(false);
    await flushMicrotasks(2);
    expectUnsaved(true);
  });

  it("Escape: the saved text, the mark leaves, nothing dispatched, the key consumed", async () => {
    const action = vi.fn<Fn>(keep);
    render(<Notes mode={mode} action={action} />);
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    const event = key("Escape");
    expect(event.defaultPrevented).toBe(true);
    expect(isEscapeRequest(event)).toBe(false);
    expect(field().value).toBe("Plan");
    expectUnsaved(false);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("a blur between the refusal and the commit of its rollback leaves the draft", async () => {
    const d = deferred();
    render(
      <Notes
        mode={mode}
        action={async (_next, details) => {
          await d.promise;
          details.keepDraft();
        }}
      />,
    );
    typeText("New");
    key("Enter");
    await act(async () => {
      d.resolve();
      await flushMicrotasks(5);
      fireEvent.blur(field());
    });
    expect(field().value).toBe("New");
    expectUnsaved(true);
  });

  it("typing the saved text back and blurring clears it with no dispatch", async () => {
    const action = vi.fn<Fn>(keep);
    render(<Notes mode={mode} action={action} />);
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    typeText("Plan");
    expectUnsaved(false);
    blur();
    await flushMicrotasks(2);
    expect(action).toHaveBeenCalledTimes(1);
    expectUnsaved(false);
    expect(field().value).toBe("Plan");
  });

  it("a draft opened before the settle stays and is not data-unsaved", async () => {
    const d = deferred();
    render(
      <Notes
        mode={mode}
        action={async (_n, details) => {
          await d.promise;
          details.keepDraft();
        }}
      />,
    );
    typeText("Report");
    blur();
    typeText("Reporting");
    await act(async () => d.resolve());
    await flushMicrotasks(2);
    expect(field().value).toBe("Reporting");
    expectUnsaved(false);
  });

  it("on a superseded dispatch: nothing", async () => {
    const first = deferred();
    const second = deferred();
    const action = vi.fn<Fn>(async (next, details) => {
      if (next === "A") {
        await first.promise;
        details.keepDraft();
        return;
      }
      await second.promise;
      return true;
    });
    render(<Notes mode={mode} action={action} />);
    typeText("A");
    blur();
    typeText("B");
    blur();
    await act(async () => first.resolve());
    await flushMicrotasks(2);
    expect(field().value).toBe("B");
    expectUnsaved(false);
    await act(async () => second.resolve());
    await flushMicrotasks(3);
    expect(field().value).toBe("B");
    expectUnsaved(false);
  });

  it.each(["keepDraft first", "reject first"])(
    "with reject() in the same action (%s): the text is kept, one development warning",
    async (order) => {
      const errors = silenceErrors();
      render(
        <Notes
          mode={mode}
          action={async (_n, details) => {
            if (order === "keepDraft first") {
              details.keepDraft();
              details.reject();
            } else {
              details.reject();
              details.keepDraft();
            }
          }}
        />,
      );
      typeText("Report");
      blur();
      await flushMicrotasks(2);
      expect(field().value).toBe("Report");
      expectUnsaved(true);
      expect(errors).toHaveBeenCalledTimes(1);
      expect(String(errors.mock.calls[0]![0])).toMatch(
        /^TextField: the action called both `details\.keepDraft\(\)` and `details\.reject\(\)`/,
      );
    },
  );

  it("called after the settle: no effect, one warning", async () => {
    const errors = silenceErrors();
    let late: Details | undefined;
    render(
      <Notes
        mode={mode}
        action={(_n, details) => {
          late = details;
        }}
      />,
    );
    typeText("Report");
    blur();
    await flushMicrotasks(3);
    act(() => {
      late!.keepDraft("Not saved");
      late!.keepDraft("Not saved");
    });
    await flushMicrotasks(2);
    expectUnsaved(false);
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0]![0])).toMatch(
      /^TextField: `details\.keepDraft\(\)` was called after the action settled/,
    );
  });

  // Conventions 2.4.2: a failed commit costs the user nothing they typed.
  it.each<[string, Fn]>([
    ["a rejection", () => Promise.reject(new Error("no"))],
    [
      "a synchronous throw",
      () => {
        throw new Error("no");
      },
    ],
    [
      "a throw after keepDraft()",
      async (_n, details) => {
        details.keepDraft();
        throw new Error("no");
      },
    ],
    [
      "a throw after reject()",
      async (_n, details) => {
        details.reject();
        throw new Error("no");
      },
    ],
  ])("%s keeps the text like keepDraft(), and is reported once", async (_label, fail) => {
    const consoleError = silenceErrors();
    const errors = errorProbe();
    const seen: TextFieldState[] = [];
    const action = vi.fn<Fn>(fail);
    render(
      <ErrorWatch probe={errors}>
        <Notes mode={mode} action={action} seen={seen} />
      </ErrorWatch>,
    );
    typeText("Report");
    const from = seen.length;
    blur();
    await flushTasks(2);
    expectReported(errors, new Error("no"));
    expect(consoleError).not.toHaveBeenCalled();
    expect(field().value).toBe("Report");
    expectUnsaved(true);
    expect(seen.at(-1)).toMatchObject({ value: "Plan", text: "Report", pending: false });
    expect(seen.slice(from).map((s) => s.text)).not.toContain("Plan");
    // A blur does not try again; the commit key does.
    blur();
    expect(action).toHaveBeenCalledTimes(1);
    action.mockImplementation(async () => true);
    key("Enter");
    await flushTasks(2);
    expect(action.mock.calls.map(([next]) => next)).toEqual(["Report", "Report"]);
    expect(field().value).toBe("Report");
    expectUnsaved(false);
    expect(errors.reported).toHaveBeenCalledOnce();
  });

  it("a rejection after the user typed more: the newer draft stays, the error is reported", async () => {
    const errors = errorProbe();
    const d = deferred();
    render(
      <ErrorWatch probe={errors}>
        <Notes mode={mode} action={() => d.promise} />
      </ErrorWatch>,
    );
    typeText("Report");
    blur();
    typeText("Reports");
    const err = new Error("no");
    await act(async () => d.reject(err));
    await flushTasks(2);
    expectReported(errors, err);
    expect(field().value).toBe("Reports");
    expectUnsaved(false);
    key("Escape");
    expect(field().value).toBe("Plan");
  });

  it("a reset and disabled / readOnly turning on drop it, through an edit too", async () => {
    const { rerender } = render(<Notes mode={mode} action={keep} />);
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    rerender(<Notes mode={mode} action={keep} disabled />);
    expect(field().value).toBe("Plan");
    expectUnsaved(false);
    rerender(<Notes mode={mode} action={keep} />);
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    typeText("Reports");
    rerender(<Notes mode={mode} action={keep} readOnly />);
    expect(field().value).toBe("Plan");
    expectUnsaved(false);
  });

  it("the parent that adopts and calls it: the adopted value, not data-unsaved", async () => {
    render(
      <Notes
        mode={mode}
        action={async (_n, details) => {
          details.keepDraft("Not saved");
          return true;
        }}
      />,
    );
    typeText("Report");
    blur();
    await flushMicrotasks(3);
    expect(field().value).toBe("Report");
    if (mode === "controlled") {
      expectUnsaved(false);
      // Not the field's: the draft equals the shown value.
      expect(key("Escape").defaultPrevented).toBe(false);
    } else {
      expectUnsaved(true);
    }
  });

  it('keepDraft("m") outside a Field: as without a message, no warning', async () => {
    const errors = silenceErrors();
    render(<Notes mode={mode} action={async (_n, d) => d.keepDraft("Not saved")} />);
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    expectUnsaved(true);
    expect(field()).not.toHaveAttribute("aria-invalid");
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("TextField: details.keepDraft() per mode (#300)", () => {
  it("controlled: a value changed from outside does not replace it; Escape then shows the new value", async () => {
    const { rerender } = render(<Notes mode="controlled" action={keep} />);
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    rerender(<Notes mode="controlled" action={keep} outside="From elsewhere" />);
    expect(field().value).toBe("Report");
    expectUnsaved(true);
    // The parent's urgent change has a deferred render to finish first (memo: an Escape in the
    // same task is not rendered in jsdom, with or without keepDraft).
    await flushMicrotasks(2);
    key("Escape");
    expect(field().value).toBe("From elsewhere");
  });

  it("invalid text never reaches the action: kept and unsaved from the commit on, in both modes", async () => {
    for (const mode of ["uncontrolled", "controlled"] as const) {
      const action = vi.fn<Fn>(keep);
      const { unmount } = render(<Notes mode={mode} action={action} required />);
      typeText("");
      blur();
      await flushMicrotasks(2);
      expect(field().value).toBe("");
      expectUnsaved(true);
      // Invalid and unchanged: neither a blur nor the key dispatches it again (3.3.1 rule 5).
      key("Enter");
      blur();
      await flushMicrotasks(2);
      expect(action).not.toHaveBeenCalled();
      unmount();
    }
  });

  it("an invalid kept draft carries data-unsaved from its commit, through an edit, until it ends", async () => {
    render(<Notes mode="uncontrolled" action={() => {}} minLength={3} pattern=".{3,}" />);
    typeText("ab");
    blur();
    expectNotPending(field());
    expectUnsaved(true);
    typeText("abc");
    expectUnsaved(true);
    key("Escape");
    expectUnsaved(false);
  });

  it("an invalid kept draft with no action: unsaved at the commit", () => {
    render(<TextField aria-label="Notes" defaultValue="Plan" pattern=".{3,}" />);
    typeText("ab");
    blur();
    expectUnsaved(true);
    expectNotPending(field());
  });

  it("a refused form reset leaves the reset text as the draft", async () => {
    const action = vi.fn<Fn>(async (next, details) => {
      if (details.reason === "platform") details.keepDraft();
      return next;
    });
    render(
      <form data-testid="form">
        <Notes mode="uncontrolled" initial="Plan" action={action} name="notes" />
      </form>,
    );
    typeText("Report");
    blur();
    await flushMicrotasks(3);
    expect(field().value).toBe("Report");
    await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
    await flushMicrotasks(3);
    expect(action.mock.calls.map(([n, d]) => [n, d.reason])).toEqual([
      ["Report", "activate"],
      ["Plan", "platform"],
    ]);
    expect(field().value).toBe("Plan");
    expectUnsaved(true);
  });

  it("keepDraft is a virtual property of the commit action's details only", async () => {
    let seen: Details | undefined;
    render(
      <Notes
        mode="uncontrolled"
        action={(_n, details) => {
          seen = details;
        }}
      />,
    );
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    expect(typeof seen!.keepDraft).toBe("function");
    expect("keepDraft" in seen!).toBe(true);
    expect(Object.keys(seen!)).toEqual(["reason", "valid"]);
    expect(JSON.stringify(seen)).toBe('{"reason":"activate","valid":true}');
  });
});

describe("TextField: keepDraft(message) inside a Field (#300)", () => {
  function InField({
    action,
    error = true,
    errors,
    ...props
  }: Omit<TextFieldProps, "valueCommitAction"> & {
    action: Fn;
    error?: boolean;
    errors?: Record<string, string>;
  }) {
    return (
      <Form.Root data-testid="form" errors={errors}>
        <Field.Root name="title" data-testid="field">
          <Field.Label>Title</Field.Label>
          <TextField defaultValue="Plan" valueCommitAction={action} {...props} />
          {error && <Field.Error data-testid="error" />}
        </Field.Root>
      </Form.Root>
    );
  }

  const refuse: Fn = async (_n, details) => {
    details.keepDraft("Not saved. Press Enter to try again.");
  };

  function errorId(): string | undefined {
    const ids = field().getAttribute("aria-describedby")?.split(" ") ?? [];
    return ids.find((id) => document.getElementById(id)?.dataset.testid === "error");
  }

  it("a parent that adopted the value: nothing unsaved, so no message (tied to data-unsaved)", async () => {
    function Adopting() {
      const [value, setValue] = useState("Plan");
      return (
        <Field.Root name="title">
          <Field.Label>Title</Field.Label>
          <TextField
            value={value}
            valueCommitAction={async (next, details) => {
              await Promise.resolve();
              startTransition(() => setValue(next));
              details.keepDraft("Not saved");
            }}
          />
          <Field.Error data-testid="error" />
        </Field.Root>
      );
    }
    render(<Adopting />);
    typeText("Report");
    blur();
    await flushMicrotasks(3);
    expect(field().value).toBe("Report");
    expect(field()).not.toHaveAttribute("data-unsaved");
    expect(screen.queryByTestId("error")).toBeNull();
    expect(field()).toHaveAttribute("aria-invalid", "false");
    expect(field()).not.toHaveAttribute("data-invalid");
  });

  it("after the settle: the message is the field's error, with no constraint", async () => {
    const submit = vi.fn((e: Event) => e.preventDefault());
    render(<InField action={refuse} />);
    const form = screen.getByTestId("form") as HTMLFormElement;
    form.addEventListener("submit", submit);
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    expect(screen.getByTestId("error")).toHaveTextContent("Not saved. Press Enter to try again.");
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveAttribute("data-invalid", "");
    expect(screen.getByTestId("field")).toHaveAttribute("data-invalid", "");
    expect(errorId()).toBeDefined();
    // Not a constraint.
    expect(field().validity.valid).toBe(true);
    expect(field().validationMessage).toBe("");
    act(() => form.requestSubmit());
    expect(submit).toHaveBeenCalledTimes(1);
    // No focus moved.
    expect(document.activeElement).not.toBe(field());
  });

  it("the message and data-unsaved arrive in one commit, and leave the error id dangling in none", async () => {
    // `onRender` runs in each commit, after the DOM was written: one record per commit.
    const records: { unsaved: boolean; message: boolean; dangling: boolean }[] = [];
    const record = () => {
      const el = screen.queryByLabelText("Title");
      if (el === null) return;
      const ids = (el.getAttribute("aria-describedby") ?? "").split(" ").filter(Boolean);
      const error = screen.queryByTestId("error");
      records.push({
        unsaved: el.hasAttribute("data-unsaved"),
        message: error !== null && error.textContent !== "",
        dangling: ids.some((id) => document.getElementById(id) === null),
      });
    };
    render(
      <Profiler id="field" onRender={record}>
        <InField action={refuse} />
      </Profiler>,
    );
    await flushMicrotasks();
    // Mount: the Field assumes its optional parts mounted until the first commit (4.2).
    records.length = 0;
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    typeText("Reports");
    await flushMicrotasks(2);
    const firstUnsaved = records.findIndex((r) => r.unsaved);
    expect(firstUnsaved).toBeGreaterThan(-1);
    // The commit that shows data-unsaved shows the message.
    expect(records[firstUnsaved]!.message).toBe(true);
    // The message is never shown without the mark, and no commit lists a missing id.
    for (const r of records) {
      if (r.message) expect(r.unsaved).toBe(true);
      expect(r.dangling).toBe(false);
    }
    // The keystroke's commit removed the message and kept the mark.
    expect(records.at(-1)).toEqual({ unsaved: true, message: false, dangling: false });
  });

  it("the message leaves at the first keystroke (data-unsaved stays)", async () => {
    render(<InField action={refuse} />);
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    typeText("Reports");
    expect(screen.queryByTestId("error")).toBeNull();
    expect(field()).toHaveAttribute("aria-invalid", "false");
    expectUnsaved(true);
  });

  it("the message leaves at a retry's dispatch; a second refusal shows its own; none after none", async () => {
    let message: string | undefined = "First";
    const d = deferred();
    const action = vi.fn<Fn>(async (_n, details) => {
      if (action.mock.calls.length === 2) await d.promise;
      details.keepDraft(message);
    });
    render(<InField action={action} />);
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    expect(screen.getByTestId("error")).toHaveTextContent("First");
    message = "Second";
    key("Enter");
    expect(screen.queryByTestId("error")).toBeNull();
    // The retry's `valid` does not see the message.
    await act(async () => d.resolve());
    await flushMicrotasks(2);
    expect(screen.getByTestId("error")).toHaveTextContent("Second");
    message = undefined;
    key("Enter");
    await flushMicrotasks(3);
    expect(screen.queryByTestId("error")).toBeNull();
    expectUnsaved(true);
  });

  it.each(["Escape", "reset", "disabled", "readOnly"] as const)(
    "the message leaves on %s",
    async (how) => {
      const { rerender } = render(<InField action={refuse} />);
      typeText("Report");
      blur();
      await flushMicrotasks(2);
      expect(screen.getByTestId("error")).not.toBeNull();
      if (how === "Escape") key("Escape");
      else if (how === "reset") {
        await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
        await flushMicrotasks(3);
      } else rerender(<InField action={refuse} {...{ [how]: true }} />);
      expect(screen.queryByTestId("error")).toBeNull();
      expect(field()).toHaveAttribute("aria-invalid", "false");
    },
  );

  it("with a server error shown: both messages, the refusal first; the user's edit dismisses both", async () => {
    let state: string[] = [];
    function Tree({ initial }: { initial: string }) {
      return (
        <Form.Root errors={{ title: "Taken." }} data-testid="form">
          <Field.Root
            name="title"
            className={(s) => {
              state = [...s.messages];
              return undefined;
            }}
          >
            <Field.Label>Title</Field.Label>
            <TextField
              defaultValue={initial}
              valueCommitAction={async (_n, details) => details.keepDraft("Not saved")}
            />
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form.Root>
      );
    }
    const { rerender } = render(<Tree initial="Plan" />);
    expect(state).toEqual(["Taken."]);
    // A refusal with no edit of the control: a form reset to a new target the action refuses.
    rerender(<Tree initial="Other" />);
    await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
    await flushMicrotasks(3);
    expect(field().value).toBe("Other");
    expect(state).toEqual(["Not saved", "Taken."]);
    expect(screen.getByTestId("error")).toHaveTextContent("Not saved Taken.");
    typeText("Others");
    // The refusal leaves in the keystroke's own commit; the server error once the Field applied
    // the edit.
    expect(state).toEqual(["Taken."]);
    await flushMicrotasks();
    expect(state).toEqual([]);
    expect(screen.queryByTestId("error")).toBeNull();
  });

  it("without a Field.Error: data-invalid and aria-invalid, no error id", async () => {
    render(<InField action={refuse} error={false} />);
    typeText("Report");
    blur();
    await flushMicrotasks(2);
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveAttribute("data-invalid", "");
    expect(field().getAttribute("aria-describedby") ?? "").toBe("");
  });

  it("with a :user-invalid text as well: both messages, the refusal first", async () => {
    let state: string[] = [];
    const ui = (pattern?: string) => (
      <form data-testid="form">
        <Field.Root
          name="title"
          className={(s) => {
            state = [...s.messages];
            return undefined;
          }}
        >
          <Field.Label>Title</Field.Label>
          <TextField
            defaultValue="Plan"
            pattern={pattern}
            valueCommitAction={async (_n, details) => details.keepDraft("Not saved")}
          />
        </Field.Root>
      </form>
    );
    const { rerender } = render(ui());
    // Valid text the action refused, then a constraint that it no longer meets: a submission
    // attempt makes it `:user-invalid` (jsdom's synthetic typing and blur do not).
    typeText("ab");
    blur();
    await flushMicrotasks(2);
    rerender(ui(".{3,}"));
    act(() => {
      (screen.getByTestId("form") as HTMLFormElement).requestSubmit();
    });
    await flushMicrotasks(2);
    expect(state[0]).toBe("Not saved");
    expect(state.length).toBe(2);
  });
});

// Review 300 item 2: a refusal that settles after the control left its Field (unmounted, or hidden
// by an `<Activity>`) has no effect (conventions 2.4.2 items 2 and 12); and a message already shown
// leaves with the control (`useFieldControl`'s unmount cleanup).
describe("TextField: keepDraft(message) after the control left its Field (#300)", () => {
  function Host({
    show = true,
    hidden = false,
    action,
    required = false,
  }: {
    show?: boolean;
    hidden?: boolean;
    action: Fn;
    required?: boolean;
  }) {
    return (
      <Field.Root name="title" data-testid="host">
        <Field.Label>Title</Field.Label>
        <Activity mode={hidden ? "hidden" : "visible"}>
          {show && <TextField defaultValue="Plan" required={required} valueCommitAction={action} />}
        </Activity>
        <Field.Error data-testid="error" />
      </Field.Root>
    );
  }

  const host = () => screen.getByTestId("host");

  for (const [name, text, required] of [["a writing commit", "Report", false]] as const) {
    it(`${name}: unmounted before the settle, no message on the Field`, async () => {
      const gate = deferred();
      const action: Fn = async (_n, details) => {
        await gate.promise;
        details.keepDraft("Not saved");
      };
      const { rerender } = render(<Host action={action} required={required} />);
      typeText(text);
      blur();
      rerender(<Host action={action} required={required} show={false} />);
      await act(async () => gate.resolve());
      await flushMicrotasks(3);
      expect(screen.queryByTestId("error")).toBeNull();
      expect(host()).not.toHaveAttribute("data-invalid");
    });

    it(`${name}: hidden by an Activity before the settle, no message, kept on reveal`, async () => {
      const gate = deferred();
      const action: Fn = async (_n, details) => {
        await gate.promise;
        details.keepDraft("Not saved");
      };
      const { rerender } = render(<Host action={action} required={required} />);
      typeText(text);
      blur();
      rerender(<Host action={action} required={required} hidden />);
      await act(async () => gate.resolve());
      await flushMicrotasks(3);
      expect(screen.queryByTestId("error")).toBeNull();
      expect(host()).not.toHaveAttribute("data-invalid");
      rerender(<Host action={action} required={required} />);
      await flushMicrotasks(2);
      // Kept for the user who comes back (conventions 2.4.2 rule 5).
      expect(screen.getByTestId("error")).toHaveTextContent("Not saved");
      expect(field()).toHaveAttribute("data-unsaved");
      expect(field()).toHaveValue(text);
    });
  }

  it("a message already shown is there again when an Activity shows the control again", async () => {
    const action: Fn = async (_n, details) => details.keepDraft("Not saved");
    const { rerender } = render(<Host action={action} />);
    typeText("Report");
    blur();
    await flushMicrotasks(3);
    rerender(<Host action={action} hidden />);
    await flushMicrotasks(3);
    expect(host()).not.toHaveAttribute("data-invalid");
    rerender(<Host action={action} />);
    await flushMicrotasks(3);
    expect(screen.getByTestId("error")).toHaveTextContent("Not saved");
    expect(field()).toHaveAttribute("data-unsaved");
  });

  it("a message already shown leaves when the control unmounts", async () => {
    const action: Fn = async (_n, details) => details.keepDraft("Not saved");
    const { rerender } = render(<Host action={action} />);
    typeText("Report");
    blur();
    await flushMicrotasks(3);
    expect(screen.getByTestId("error")).toHaveTextContent("Not saved");
    rerender(<Host action={action} show={false} />);
    expect(screen.queryByTestId("error")).toBeNull();
    expect(host()).not.toHaveAttribute("data-invalid");
  });
});
