// NumberField `details.keepDraft()` (#300; design/components/number-field.md 2.4 and 4.1, "A
// refused commit that keeps the draft"; the test plan of the CHANGELOG entry "#300:
// `details.keepDraft()`"). Browser rows are in number-field.browser.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { Activity, startTransition, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  blur,
  hidden,
  inc,
  input,
  key,
  Parts,
  press,
  root,
  typeText,
} from "../__tests__/drivers/number-field.js";
import {
  deferred,
  expectNotPending,
  expectPending,
  flushMicrotasks,
  renderBoth,
  silenceErrors,
} from "../__tests__/helpers.js";
import type { ControlMode } from "../__tests__/helpers.js";
import { Field } from "../field/index.js";
import type { DraftKeepable, Rejectable } from "../internal/types.js";
import { NumberField } from "./index.js";
import type {
  NumberFieldRootProps,
  NumberFieldState,
  NumberFieldValueChangeDetails,
  NumberFieldValueCommitDetails,
} from "./index.js";

type Change = (next: number | null, details: NumberFieldValueChangeDetails) => unknown;
type Commit = (
  next: number | null,
  details: NumberFieldValueCommitDetails & Rejectable & DraftKeepable,
) => unknown;

/**
 * A cart line at 1, uncontrolled, or controlled by a parent that adopts only what was saved
 * (the commit action returned `true`).
 */
function Line({
  mode,
  commit,
  change,
  seen,
  adoptSteps = false,
  ...props
}: Omit<NumberFieldRootProps, "value" | "defaultValue"> & {
  mode: ControlMode;
  commit: Commit;
  change?: Change;
  seen?: NumberFieldState[];
  adoptSteps?: boolean;
}) {
  const [value, setValue] = useState<number | null>(1);
  return (
    <form data-testid="form">
      <NumberField.Root
        data-testid="root"
        name="qty"
        locale="en-US"
        {...(mode === "controlled" ? { value } : { defaultValue: 1 })}
        valueChangeAction={(next, details) => {
          change?.(next, details);
          if (adoptSteps) startTransition(() => setValue(next));
        }}
        valueCommitAction={async (next, details) => {
          const saved = await commit(next, details);
          if (saved === true && mode === "controlled") startTransition(() => setValue(next));
        }}
        className={(state) => {
          seen?.push(state);
          return undefined;
        }}
        {...props}
      >
        <Parts />
      </NumberField.Root>
    </form>
  );
}

const keep: Commit = async (_next, details) => {
  details.keepDraft();
};

function expectUnsaved(on: boolean): void {
  for (const el of [root(), input()]) {
    if (on) expect(el).toHaveAttribute("data-unsaved", "");
    else expect(el).not.toHaveAttribute("data-unsaved");
  }
}

const dismissals = (change: ReturnType<typeof vi.fn<Change>>) =>
  change.mock.calls.filter(([, d]) => d.reason === "dismiss").map(([n]) => n);

renderBoth("NumberField: details.keepDraft() (#300)", (mode) => {
  it("typed commit refused: format(next) as shown while pending, saved value, hidden input holds the draft, no dismiss", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const errors = silenceErrors();
    const change = vi.fn<Change>();
    const seen: NumberFieldState[] = [];
    const d = deferred();
    render(
      <Line
        mode={mode}
        change={change}
        seen={seen}
        commit={async (_n, details) => {
          await d.promise;
          details.keepDraft();
        }}
      />,
    );
    // Non-canonical text: the commit shows `12` while pending, and `12` is what comes back.
    typeText("12.0");
    blur();
    expectPending(root());
    expect(input().value).toBe("12");
    expectUnsaved(false);
    const from = seen.length;
    await act(async () => d.resolve());
    await flushMicrotasks(2);
    expect(input().value).toBe("12");
    expect(seen.at(-1)).toMatchObject({ value: 1, text: "12", unsaved: true, pending: false });
    expectUnsaved(true);
    expectNotPending(root());
    expect(hidden().value).toBe("12");
    expect(new FormData(screen.getByTestId("form") as HTMLFormElement).get("qty")).toBe("12");
    expect(dismissals(change)).toEqual([]);
    expect(seen.slice(from).map((s) => s.text)).not.toContain("1");
    expect(reportError).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });

  it.each(["ArrowUp", "button", "wheel"] as const)(
    "stepped commit refused (%s): the draft is format(next); a further step uses it as base",
    async (how) => {
      const commit = vi.fn<Commit>(keep);
      render(<Line mode={mode} commit={commit} stepOnWheel />);
      input().focus();
      if (how === "ArrowUp") key("ArrowUp");
      else if (how === "button") press(inc());
      else
        act(() => {
          input().dispatchEvent(
            new WheelEvent("wheel", { deltaY: -1, bubbles: true, cancelable: true }),
          );
        });
      await flushMicrotasks(3);
      expect(commit).toHaveBeenCalledTimes(1);
      expect(input().value).toBe("2");
      expectUnsaved(true);
      key("ArrowUp");
      expect(commit).toHaveBeenCalledTimes(2);
      expect(commit.mock.calls[1]![0]).toBe(3);
      expectUnsaved(false);
      await flushMicrotasks(3);
      expect(input().value).toBe("3");
      expectUnsaved(true);
    },
  );

  it("retry: Enter on the unchanged text is one step and one commit; a blur nothing; Enter then blur is one", async () => {
    const change = vi.fn<Change>();
    const commit = vi.fn<Commit>(keep);
    render(<Line mode={mode} commit={commit} change={change} />);
    typeText("12");
    blur();
    await flushMicrotasks(3);
    expectUnsaved(true);
    input().focus();
    blur();
    await flushMicrotasks(2);
    expect(commit).toHaveBeenCalledTimes(1);
    const steps = change.mock.calls.length;
    key("Enter");
    blur();
    expect(commit).toHaveBeenCalledTimes(2);
    expect(commit.mock.calls[1]![0]).toBe(12);
    expect(change.mock.calls.length).toBe(steps + 1);
    expect(change.mock.calls.at(-1)![0]).toBe(12);
    await flushMicrotasks(3);
    expect(commit).toHaveBeenCalledTimes(2);
    expectUnsaved(true);
  });

  it("the end of the kept draft: Escape, disabled, readOnly each send one dismiss of the shown number", async () => {
    for (const end of ["Escape", "disabled", "readOnly"] as const) {
      const change = vi.fn<Change>();
      const { rerender, unmount } = render(<Line mode={mode} commit={keep} change={change} />);
      typeText("12");
      blur();
      await flushMicrotasks(3);
      expect(dismissals(change)).toEqual([]);
      if (end === "Escape") {
        expect(key("Escape")).toBe(false);
      } else {
        rerender(<Line mode={mode} commit={keep} change={change} {...{ [end]: true }} />);
      }
      await flushMicrotasks(2);
      expect(input().value).toBe("1");
      expect(hidden().value).toBe("1");
      expectUnsaved(false);
      expect(dismissals(change)).toEqual([1]);
      unmount();
    }
  });

  it("a reset whose target is the shown number sends one dismiss", async () => {
    const change = vi.fn<Change>();
    render(<Line mode={mode} commit={keep} change={change} />);
    typeText("12");
    blur();
    await flushMicrotasks(3);
    await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
    await flushMicrotasks(3);
    expect(input().value).toBe("1");
    expectUnsaved(false);
    expect(dismissals(change)).toEqual([1]);
  });

  it("an edit sends no dismiss, moves the hidden input back and keeps data-unsaved", async () => {
    const change = vi.fn<Change>();
    render(<Line mode={mode} commit={keep} change={change} />);
    typeText("12");
    blur();
    await flushMicrotasks(3);
    typeText("13");
    expect(hidden().value).toBe("1");
    expectUnsaved(true);
    expect(dismissals(change)).toEqual([]);
  });

  it("a draft opened before the settle stays and is not data-unsaved; a superseded commit: nothing", async () => {
    const d = deferred();
    render(
      <Line
        mode={mode}
        commit={async (next, details) => {
          if (next === 12) {
            await d.promise;
            details.keepDraft();
          }
        }}
      />,
    );
    typeText("12");
    blur();
    typeText("13");
    await act(async () => d.resolve());
    await flushMicrotasks(2);
    expect(input().value).toBe("13");
    expectUnsaved(false);
  });

  it("with reject() in the same action: kept, one warning; after the settle: no effect, one warning", async () => {
    const errors = silenceErrors();
    let late: Parameters<Commit>[1] | undefined;
    const { unmount } = render(
      <Line
        mode={mode}
        commit={async (_n, details) => {
          details.reject();
          details.keepDraft();
        }}
      />,
    );
    typeText("12");
    blur();
    await flushMicrotasks(3);
    expect(input().value).toBe("12");
    expectUnsaved(true);
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0]![0])).toMatch(/^NumberField\.Root: the action called both/);
    unmount();
    render(
      <Line
        mode={mode}
        commit={(_n, details) => {
          late = details;
        }}
      />,
    );
    typeText("12");
    blur();
    await flushMicrotasks(3);
    act(() => late!.keepDraft());
    await flushMicrotasks(2);
    expectUnsaved(false);
    expect(errors).toHaveBeenCalledTimes(2);
    expect(String(errors.mock.calls[1]![0])).toMatch(/`details\.keepDraft\(\)` was called after/);
  });

  it("an adopt-every-step parent: not data-unsaved, Escape not consumed", async () => {
    render(<Line mode={mode} commit={keep} adoptSteps />);
    typeText("12");
    blur();
    await flushMicrotasks(3);
    expect(input().value).toBe("12");
    if (mode === "controlled") {
      expectUnsaved(false);
      expect(key("Escape")).toBe(true);
    }
  });
});

describe("NumberField: details.keepDraft() rows per mode (#300)", () => {
  it("the invalid kept draft carries data-unsaved on Root and Input, from its settle", async () => {
    const d = deferred();
    render(<Line mode="uncontrolled" commit={() => d.promise} min={1} />);
    typeText("0");
    blur();
    expectUnsaved(false);
    await act(async () => d.resolve());
    expectUnsaved(true);
    typeText("-1");
    expectUnsaved(true);
    key("Escape");
    expectUnsaved(false);
  });

  it("keepDraft(message) inside a Field: the message is its error until the edit", async () => {
    render(
      <Field.Root name="qty">
        <NumberField.Root
          data-testid="root"
          locale="en-US"
          defaultValue={1}
          valueCommitAction={async (_n, details) => details.keepDraft("Not saved")}
        >
          <Parts />
        </NumberField.Root>
        <Field.Error data-testid="error" />
      </Field.Root>,
    );
    typeText("12");
    blur();
    await flushMicrotasks(3);
    expect(screen.getByTestId("error")).toHaveTextContent("Not saved");
    expect(input()).toHaveAttribute("aria-invalid", "true");
    expect(root()).toHaveAttribute("data-invalid", "");
    expect(hidden().validity.valid).toBe(true);
    typeText("13");
    expect(screen.queryByTestId("error")).toBeNull();
    expectUnsaved(true);
  });

  it("a parent that adopts every step: nothing unsaved, so no message", async () => {
    function Adopting() {
      const [value, setValue] = useState<number | null>(1);
      return (
        <Field.Root name="qty">
          <NumberField.Root
            data-testid="root"
            locale="en-US"
            value={value}
            valueChangeAction={(next) => startTransition(() => setValue(next))}
            valueCommitAction={async (_n, details) => details.keepDraft("Not saved")}
          >
            <Parts />
          </NumberField.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
      );
    }
    render(<Adopting />);
    typeText("12");
    blur();
    await flushMicrotasks(3);
    expect(input().value).toBe("12");
    expectUnsaved(false);
    expect(screen.queryByTestId("error")).toBeNull();
    expect(input()).toHaveAttribute("aria-invalid", "false");
    expect(root()).not.toHaveAttribute("data-invalid");
  });

  it("the message leaves at a step", async () => {
    render(
      <Field.Root name="qty">
        <NumberField.Root
          data-testid="root"
          locale="en-US"
          defaultValue={1}
          valueCommitAction={async (_n, details) => details.keepDraft("Not saved")}
        >
          <Parts />
        </NumberField.Root>
        <Field.Error data-testid="error" />
      </Field.Root>,
    );
    typeText("12");
    blur();
    await flushMicrotasks(3);
    expect(screen.getByTestId("error")).toHaveTextContent("Not saved");
    input().focus();
    key("ArrowUp");
    expect(screen.queryByTestId("error")).toBeNull();
  });
});

describe("NumberField: keepDraft() review rows (#300)", () => {
  it("a superseded writing commit that keeps changes nothing, with no draft open (the seq check)", async () => {
    const gate = deferred();
    const commit = vi.fn<Commit>(async (next, details) => {
      if (next === 12) {
        await gate.promise;
        details.keepDraft();
      }
    });
    render(<Line mode="uncontrolled" commit={commit} />);
    typeText("12");
    blur();
    input().focus();
    key("ArrowUp");
    expect(commit).toHaveBeenCalledTimes(2);
    expect(commit.mock.calls[1]![0]).toBe(13);
    await flushMicrotasks(3);
    await act(async () => gate.resolve());
    await flushMicrotasks(3);
    expect(input().value).toBe("13");
    expectUnsaved(false);
  });

  it("an invalid stateless commit with keepDraft(m) in a Field: the message shows", async () => {
    render(
      <Field.Root name="qty">
        <NumberField.Root
          data-testid="root"
          locale="en-US"
          defaultValue={1}
          min={1}
          valueCommitAction={async (_n, details) => details.keepDraft("Not saved")}
        >
          <Parts />
        </NumberField.Root>
        <Field.Error data-testid="error" />
      </Field.Root>,
    );
    typeText("0");
    blur();
    await flushMicrotasks(3);
    expectUnsaved(true);
    expect(screen.getByTestId("error").textContent).toContain("Not saved");
  });

  function Host({
    show = true,
    hidden = false,
    commit,
  }: {
    show?: boolean;
    hidden?: boolean;
    commit: Commit;
  }) {
    return (
      <Field.Root name="qty" data-testid="host">
        <Activity mode={hidden ? "hidden" : "visible"}>
          {show && (
            <NumberField.Root
              data-testid="root"
              locale="en-US"
              defaultValue={1}
              min={1}
              valueCommitAction={commit}
            >
              <Parts />
            </NumberField.Root>
          )}
        </Activity>
        <Field.Error data-testid="error" />
      </Field.Root>
    );
  }

  for (const [name, text] of [
    ["a writing commit", "12"],
    ["an invalid stateless commit", "0"],
  ] as const) {
    for (const leave of ["unmounted", "hidden"] as const) {
      it(`${name}, ${leave} before the settle: no message on the Field`, async () => {
        const gate = deferred();
        const commit: Commit = async (_n, details) => {
          await gate.promise;
          details.keepDraft("Not saved");
        };
        const { rerender } = render(<Host commit={commit} />);
        typeText(text);
        blur();
        rerender(
          leave === "unmounted" ? (
            <Host commit={commit} show={false} />
          ) : (
            <Host commit={commit} hidden />
          ),
        );
        await act(async () => gate.resolve());
        await flushMicrotasks(3);
        expect(screen.queryByTestId("error")).toBeNull();
        expect(screen.getByTestId("host")).not.toHaveAttribute("data-invalid");
        if (leave === "hidden") {
          rerender(<Host commit={commit} />);
          await flushMicrotasks(2);
          expect(screen.queryByTestId("error")).toBeNull();
          expect(input()).not.toHaveAttribute("data-unsaved");
        }
      });
    }
  }
});
