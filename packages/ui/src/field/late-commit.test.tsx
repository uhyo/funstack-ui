// A value whose commit was refused as invalid and that becomes valid without another edit
// (conventions 3.3.1 rule 6, #329): committed once, with the reason of the refused attempt. And the
// development advice for a refusal that nobody can see. A real blur and typing in two fields are in
// late-commit.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { deferred, flushTasks } from "../__tests__/helpers.js";
import { Form } from "../form/index.js";
import { NumberField } from "../number-field/index.js";
import { OTPField } from "../otp-field/index.js";
import { Slider } from "../slider/index.js";
import { TextField } from "../text-field/index.js";
import { Field } from "./index.js";

type Commit = (next: unknown, details: { reason: string; event: Event | undefined }) => unknown;
type Validate = (value: string, formData: FormData) => string | null;

const control = () => screen.getByTestId<HTMLInputElement>("control");
const error = () => screen.queryByTestId("error");
const other = () => screen.getByTestId<HTMLInputElement>("other");
const settle = () => flushTasks(3);

const type = (element: HTMLInputElement, text: string) =>
  act(() => {
    element.focus();
    fireEvent.input(element, { target: { value: text } });
  });
const enter = () => act(async () => void fireEvent.keyDown(control(), { key: "Enter" }));

interface Kind {
  readonly name: string;
  readonly saved: number | string;
  readonly late: number | string;
  readonly ui: (props: { commit: Commit; disabled?: boolean }) => ReactNode;
  /** Makes the attempt that is refused: the value 9. */
  readonly attempt: () => Promise<void>;
  /** Ends it without a commit. */
  readonly edit: () => Promise<void>;
  readonly escape: boolean;
}

const kinds: readonly Kind[] = [
  {
    name: "TextField",
    saved: "3",
    late: "9",
    ui: ({ commit, ...rest }) => (
      <TextField data-testid="control" defaultValue="3" valueCommitAction={commit} {...rest} />
    ),
    attempt: async () => {
      type(control(), "9");
      await enter();
    },
    edit: async () => type(control(), "99"),
    escape: true,
  },
  {
    name: "NumberField",
    saved: 3,
    late: 9,
    ui: ({ commit, ...rest }) => (
      <NumberField.Root locale="en-US" defaultValue={3} valueCommitAction={commit} {...rest}>
        <NumberField.Input data-testid="control" />
      </NumberField.Root>
    ),
    attempt: async () => {
      type(control(), "9");
      await enter();
    },
    edit: async () => type(control(), "99"),
    escape: true,
  },
  {
    name: "NumberField (keys)",
    saved: 8,
    late: 9,
    ui: ({ commit, ...rest }) => (
      <NumberField.Root locale="en-US" defaultValue={8} valueCommitAction={commit} {...rest}>
        <NumberField.Input data-testid="control" />
      </NumberField.Root>
    ),
    attempt: () => act(async () => void fireEvent.keyDown(control(), { key: "ArrowUp" })),
    edit: async () => type(control(), "99"),
    escape: true,
  },
  {
    name: "Slider",
    saved: 3,
    late: 9,
    ui: ({ commit, ...rest }) => (
      <Slider.Root defaultValue={3} max={10} valueCommitAction={commit} {...rest}>
        <Slider.Track>
          <Slider.Thumb render={(props) => <span {...props} />} />
        </Slider.Track>
      </Slider.Root>
    ),
    attempt: async () => {
      type(slider(), "9");
      await act(async () => void fireEvent(slider(), new Event("change", { bubbles: true })));
    },
    // The input of a native key press, whose `change` has not come yet.
    edit: async () => type(slider(), "10"),
    escape: true,
  },
  {
    name: "OTPField",
    saved: "",
    late: "9",
    ui: ({ commit, ...rest }) => (
      <OTPField.Root length={1} completeAction={commit} {...rest}>
        <OTPField.Input data-testid="control" />
      </OTPField.Root>
    ),
    attempt: async () => type(control(), "9"),
    edit: async () => type(control(), ""),
    escape: false,
  },
];
const slider = () => screen.getByRole<HTMLInputElement>("slider");
const element = () => screen.queryByRole<HTMLInputElement>("slider") ?? control();

/** 9 is refused while the other field holds 5 or more. */
const small: Validate = (value, formData) =>
  Number(value) >= 9 && Number(formData.get("other")) >= 5 ? "Too much." : null;

describe.each(kinds)("$name", ({ ui, attempt, edit, escape, late }) => {
  function setup(wrap: (node: ReactNode) => ReactNode = (node) => node) {
    const commit = vi.fn<Commit>();
    const tree = (validate: Validate | undefined, disabled = false, initial = "5") =>
      wrap(
        <form data-testid="form">
          <Field.Root name="n" validate={validate}>
            <Field.Label>N</Field.Label>
            {ui({ commit, disabled })}
            <Field.Error data-testid="error" />
          </Field.Root>
          <input name="other" defaultValue={initial} data-testid="other" />
        </form>,
      );
    const view = render(tree(small));
    return {
      commit,
      rerender: (validate: Validate | undefined, disabled?: boolean) =>
        act(async () => view.rerender(tree(validate, disabled))),
    };
  }
  const refused = async (commit: ReturnType<typeof vi.fn<Commit>>) => {
    await attempt();
    await settle();
    expect(commit).not.toHaveBeenCalled();
    expect(error()).toHaveTextContent("Too much.");
  };

  it("another field changes: committed at that field's change, once, and the error is gone", async () => {
    const { commit } = setup();
    await refused(commit);
    act(() => other().focus());
    type(other(), "1");
    await settle();
    // Still typing: 1 may be the start of 12.
    expect(commit).not.toHaveBeenCalled();
    await act(async () => void fireEvent(other(), new Event("change", { bubbles: true })));
    await settle();
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit.mock.calls[0]![0]).toBe(late);
    expect(commit.mock.calls[0]![1].reason).toBe("activate");
    expect(commit.mock.calls[0]![1].event).toBeUndefined();
    expect(error()).toBeNull();
    expect(document.querySelector("[data-unsaved]")).toBeNull();

    // Once: later changes and a blur find nothing to commit.
    act(() => other().blur());
    await act(async () => void fireEvent.blur(element()));
    await settle();
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("the other field is only left (no change event): committed then", async () => {
    const { commit } = setup();
    await refused(commit);
    act(() => other().focus());
    type(other(), "1");
    await settle();
    expect(commit).not.toHaveBeenCalled();
    act(() => other().blur());
    await settle();
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("while the late commit is pending: not unsaved, and later renders do not repeat it", async () => {
    const { commit, rerender } = setup();
    const save = deferred();
    commit.mockImplementation(() => save.promise);
    await refused(commit);
    for (let i = 0; i < 3; i++) await rerender(() => null);
    await settle();
    expect(document.querySelector("[data-pending]")).not.toBeNull();
    expect(document.querySelector("[data-unsaved]")).toBeNull();
    expect(commit).toHaveBeenCalledTimes(1);
    await act(async () => save.resolve());
    await settle();
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("the other field ends on a value that still refuses it: nothing", async () => {
    const { commit } = setup();
    await refused(commit);
    act(() => other().focus());
    type(other(), "1");
    type(other(), "12");
    act(() => other().blur());
    await settle();
    expect(commit).not.toHaveBeenCalled();
    expect(error()).toHaveTextContent("Too much.");
  });

  it("a new `validate` accepts it", async () => {
    const { commit, rerender } = setup();
    await refused(commit);
    await rerender(() => null);
    await settle();
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit.mock.calls[0]![0]).toBe(late);
    expect(error()).toBeNull();
  });

  it("a `validate` that is a new function at every render: no loop, no call while it refuses", async () => {
    const { commit, rerender } = setup();
    await refused(commit);
    const validate = vi.fn(() => "Too much.");
    for (let i = 0; i < 5; i++) await rerender(() => validate());
    await settle();
    expect(commit).not.toHaveBeenCalled();
    expect(validate.mock.calls.length).toBeLessThan(40);
    validate.mockClear();
    await settle();
    expect(validate).not.toHaveBeenCalled();
    for (let i = 0; i < 5; i++) await rerender(() => null);
    await settle();
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("StrictMode: once", async () => {
    const { commit, rerender } = setup((node) => <StrictMode>{node}</StrictMode>);
    await refused(commit);
    await rerender(undefined);
    await settle();
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("not after an edit: the new value waits for its own commit", async () => {
    const { commit, rerender } = setup();
    await refused(commit);
    await edit();
    await rerender(undefined);
    await settle();
    expect(commit).not.toHaveBeenCalled();
  });

  it.runIf(escape)("not after Escape", async () => {
    const { commit, rerender } = setup();
    await refused(commit);
    await act(async () => void fireEvent.keyDown(element(), { key: "Escape" }));
    await rerender(undefined);
    await settle();
    expect(commit).not.toHaveBeenCalled();
  });

  it("not after a reset, nor after disabled", async () => {
    const { commit, rerender } = setup();
    await refused(commit);
    await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
    await settle();
    await rerender(undefined);
    await settle();
    expect(commit).not.toHaveBeenCalled();

    await rerender(small);
    await refused(commit);
    await rerender(small, true);
    await rerender(undefined, false);
    await settle();
    expect(commit).not.toHaveBeenCalled();
  });

  it("a late commit that is refused again by the next `validate` is a new attempt", async () => {
    const { commit, rerender } = setup();
    await refused(commit);
    await rerender(undefined);
    await settle();
    await rerender(small);
    await rerender(undefined);
    await settle();
    expect(commit).toHaveBeenCalledTimes(1);
  });
});

describe("constraint props", () => {
  it("a raised `max`: the number is saved and its error is gone; a `max` that is still too low has its own message", async () => {
    const commit = vi.fn<Commit>();
    const ui = (max: number) => (
      <Field.Root name="n">
        <Field.Label>N</Field.Label>
        <NumberField.Root locale="en-US" max={max} defaultValue={5} valueCommitAction={commit}>
          <NumberField.Input data-testid="control" />
        </NumberField.Root>
        <Field.Error data-testid="error" />
      </Field.Root>
    );
    const { rerender } = render(ui(10));
    type(control(), "50");
    await enter();
    expect(error()).not.toBeNull();
    await act(async () => rerender(ui(20)));
    await settle();
    expect(commit).not.toHaveBeenCalled();
    expect(error()).toHaveTextContent(control().validationMessage);
    await act(async () => rerender(ui(100)));
    await settle();
    expect(commit.mock.calls.map(([next]) => next)).toEqual([50]);
    expect(error()).toBeNull();
    expect(control()).not.toHaveAttribute("data-unsaved");
  });

  it("outside a Field", async () => {
    const commit = vi.fn<Commit>();
    const ui = (required: boolean) => (
      <TextField
        data-testid="control"
        aria-describedby="why"
        defaultValue="Plan"
        required={required}
        valueCommitAction={commit}
      />
    );
    const { rerender } = render(ui(true));
    type(control(), "");
    act(() => void fireEvent.blur(control()));
    await act(async () => rerender(ui(false)));
    await settle();
    expect(commit.mock.calls.map(([next]) => next)).toEqual([""]);
  });

  it("a reset to an invalid value is an attempt of the browser: committed later as `platform`", async () => {
    const commit = vi.fn<Commit>();
    const ui = (required: boolean) => (
      <form data-testid="form">
        <TextField data-testid="control" required={required} valueCommitAction={commit} />
      </form>
    );
    const { rerender } = render(ui(true));
    type(control(), "Plan");
    await enter();
    commit.mockClear();
    await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
    await settle();
    expect(control()).toHaveAttribute("data-unsaved");
    await act(async () => rerender(ui(false)));
    await settle();
    expect(commit.mock.calls.map(([next, { reason }]) => [next, reason])).toEqual([
      ["", "platform"],
    ]);
  });
});

it("a late commit that keepDraft()s or fails is not tried again by itself", async () => {
  const commit = vi.fn((_: string, details: { keepDraft: () => void }) => details.keepDraft());
  const ui = (n: number, required: boolean) => (
    <TextField
      data-testid="control"
      data-n={n}
      aria-describedby="why"
      defaultValue="Plan"
      required={required}
      valueCommitAction={commit}
    />
  );
  const { rerender } = render(ui(0, true));
  type(control(), "");
  await enter();
  await act(async () => rerender(ui(0, false)));
  await settle();
  expect(commit).toHaveBeenCalledTimes(1);
  expect(control()).toHaveAttribute("data-unsaved");
  for (let n = 1; n < 4; n++) await act(async () => rerender(ui(n, false)));
  await settle();
  expect(commit).toHaveBeenCalledTimes(1);
});

describe.each(["TextField", "NumberField"])("%s: a late commit while another runs", (name) => {
  function setup() {
    const runs = [deferred(), deferred()];
    const drafts: (() => void)[] = [];
    const commit = vi.fn((_: unknown, details: { keepDraft: (message?: string) => void }) => {
      drafts.push(() => details.keepDraft("Not saved."));
      return runs[drafts.length - 1]!.promise;
    });
    const ui = (max: number) => (
      <Field.Root name="n" validate={(value) => (Number(value) > max ? "Too much." : null)}>
        <Field.Label>N</Field.Label>
        {name === "TextField" ? (
          <TextField data-testid="control" defaultValue="3" valueCommitAction={commit} />
        ) : (
          <NumberField.Root locale="en-US" defaultValue={3} valueCommitAction={commit}>
            <NumberField.Input data-testid="control" />
          </NumberField.Root>
        )}
        <Field.Error data-testid="error" />
      </Field.Root>
    );
    const { rerender } = render(ui(5));
    /** Commits 4, then has 9 refused, then accepts it. */
    const late = async () => {
      type(control(), "4");
      await enter();
      type(control(), "9");
      await enter();
      await act(async () => rerender(ui(10)));
      await settle();
    };
    return { runs, drafts, late, values: () => commit.mock.calls.map(([next]) => Number(next)) };
  }

  it("waits for its turn (conventions 2.5)", async () => {
    const { runs, late, values } = setup();
    await late();
    expect(values()).toEqual([4]);
    expect(control()).toHaveValue("9");
    await act(async () => runs[0]!.resolve());
    await settle();
    expect(values()).toEqual([4, 9]);
    await act(async () => runs[1]!.resolve());
    await settle();
    expect(values()).toEqual([4, 9]);
    expect(control()).toHaveValue("9");
    expect(document.querySelector("[data-pending]")).toBeNull();
  });

  it("is called by the action of the moment it is committed", async () => {
    const calls: string[] = [];
    const first = deferred();
    const ui = (id: string, max: number) => {
      const commit = (next: unknown) => {
        calls.push(`${id}: ${Number(next)}`);
        return calls.length === 1 ? first.promise : undefined;
      };
      return (
        <Field.Root name="n" validate={(value) => (Number(value) > max ? "Too much." : null)}>
          {name === "TextField" ? (
            <TextField data-testid="control" defaultValue="3" valueCommitAction={commit} />
          ) : (
            <NumberField.Root locale="en-US" defaultValue={3} valueCommitAction={commit}>
              <NumberField.Input data-testid="control" />
            </NumberField.Root>
          )}
        </Field.Root>
      );
    };
    const { rerender } = render(ui("a", 5));
    for (const text of ["4", "9"]) {
      type(control(), text);
      await enter();
    }
    for (const next of [ui("b", 10), ui("c", 10)]) {
      await act(async () => rerender(next));
      await settle();
    }
    expect(calls).toEqual(["a: 4"]);
    await act(async () => first.resolve());
    await settle();
    expect(calls).toEqual(["a: 4", "b: 9"]);
  });

  it("the one before it keeps its draft: that text does not replace the newer value", async () => {
    const { runs, drafts, late, values } = setup();
    await late();
    await act(async () => {
      drafts[0]!();
      runs[0]!.resolve();
    });
    await settle();
    expect(values()).toEqual([4, 9]);
    expect(control()).toHaveValue("9");
    await act(async () => runs[1]!.resolve());
    await settle();
    expect(control()).toHaveValue("9");
    expect(document.querySelector("[data-unsaved]")).toBeNull();
  });
});

it("Slider: a commit that fails while a late one waits does not move the thumb back", async () => {
  const runs = [deferred(), deferred()];
  const commit = vi.fn((_: unknown) => runs[commit.mock.calls.length - 1]!.promise);
  const steps: unknown[] = [];
  vi.stubGlobal("reportError", vi.fn());
  const ui = (max: number) => (
    <Field.Root name="n" validate={(value) => (Number(value) > max ? "Too much." : null)}>
      <Field.Label>N</Field.Label>
      <Slider.Root
        defaultValue={3}
        max={10}
        valueChangeAction={(next, { reason }) => void steps.push([next, reason])}
        valueCommitAction={commit}
      >
        <Slider.Track>
          <Slider.Thumb />
        </Slider.Track>
      </Slider.Root>
    </Field.Root>
  );
  const { rerender } = render(ui(5));
  for (const value of ["4", "9"]) {
    type(slider(), value);
    await act(async () => void fireEvent(slider(), new Event("change", { bubbles: true })));
  }
  await act(async () => rerender(ui(10)));
  await settle();
  await act(async () => runs[0]!.reject(new Error("no")));
  await settle();
  expect(commit.mock.calls.map(([next]) => next)).toEqual([4, 9]);
  expect(slider()).toHaveValue("9");
  await act(async () => runs[1]!.resolve());
  await settle();
  expect(slider()).toHaveValue("9");
  expect(steps).toEqual([
    [4, "activate"],
    [9, "activate"],
  ]);
});

it("OTPField: a reset to the same code ends the attempt", async () => {
  const complete = vi.fn();
  const ui = (ok: boolean) => (
    <form data-testid="form">
      <Field.Root name="code" validate={() => (ok ? null : "Wrong.")}>
        <OTPField.Root length={1} defaultValue="9" completeAction={complete}>
          <OTPField.Input data-testid="control" aria-label="Code" />
        </OTPField.Root>
        <Field.Error data-testid="error" />
      </Field.Root>
    </form>
  );
  const { rerender } = render(ui(false));
  type(control(), "");
  type(control(), "9");
  await settle();
  expect(error()).toHaveTextContent("Wrong.");
  await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
  await settle();
  await act(async () => rerender(ui(true)));
  await settle();
  expect(complete).not.toHaveBeenCalled();
});

it("controlled fields of a Form.Root: the changed field is saved first", async () => {
  const calls: string[] = [];
  function App() {
    const [start, setStart] = useState("5");
    const [end, setEnd] = useState("9");
    return (
      <Form.Root action={() => {}}>
        <Field.Root name="start">
          <TextField
            aria-label="Start"
            value={start}
            valueCommitAction={(next) => {
              calls.push(`start ${next}`);
              setStart(next);
            }}
          />
          <Field.Error />
        </Field.Root>
        <Field.Root
          name="end"
          validate={(end, data) =>
            Number(end) < Number(data.get("start")) ? "End before start." : null
          }
        >
          <TextField
            aria-label="End"
            data-testid="control"
            value={end}
            valueCommitAction={(next) => {
              calls.push(`end ${next}`);
              setEnd(next);
            }}
          />
          <Field.Error data-testid="error" />
        </Field.Root>
      </Form.Root>
    );
  }
  render(<App />);
  const start = screen.getByLabelText<HTMLInputElement>("Start");
  type(control(), "3");
  await enter();
  expect(calls).toEqual([]);
  act(() => start.focus());
  type(start, "1");
  await settle();
  expect(calls).toEqual([]);
  act(() => start.blur());
  await settle();
  expect(calls).toEqual(["start 1", "end 3"]);
  expect(control().value).toBe("3");
  expect(error()).toBeNull();
});

it("NumberField: a step says nothing when it is committed late; the change channel hears it as valid", async () => {
  const said = vi.fn(() => null);
  const change = vi.fn<(next: unknown, details: { valid: boolean }) => void>();
  const ui = (ok: boolean) => (
    <Field.Root name="n" validate={() => (ok ? null : "No.")}>
      <NumberField.Root
        locale="en-US"
        defaultValue={1}
        announce={said}
        valueChangeAction={change}
        valueCommitAction={() => {}}
      >
        <NumberField.Input data-testid="control" aria-label="N" />
      </NumberField.Root>
      <Field.Error />
    </Field.Root>
  );
  const { rerender } = render(ui(false));
  await act(async () => void fireEvent.keyDown(control(), { key: "ArrowUp" }));
  expect(said).toHaveBeenCalledTimes(1);
  await act(async () => rerender(ui(true)));
  await settle();
  expect(said).toHaveBeenCalledTimes(1);
  expect(change.mock.calls.map(([next, { valid }]) => [next, valid])).toEqual([
    [2, false],
    [2, true],
  ]);
});

it("NumberField: the hidden input keeps a kept number when an older commit is refused (review M3)", async () => {
  const older = deferred();
  const save = vi.fn(async (_: number | null, details: { reject: () => void }) => {
    await older.promise;
    details.reject();
  });
  render(
    <Field.Root name="n">
      <NumberField.Root
        locale="en-US"
        max={10}
        defaultValue={5}
        valueChangeAction={() => {}}
        valueCommitAction={save}
      >
        <NumberField.Input data-testid="control" aria-label="N" />
      </NumberField.Root>
      <Field.Error data-testid="error" />
    </Field.Root>,
  );
  const hidden = document.querySelector<HTMLInputElement>('input[type="number"]')!;
  type(control(), "7");
  await enter();
  type(control(), "50");
  await enter();
  expect(hidden.value).toBe("50");
  const written = vi.spyOn(hidden, "value", "set");
  await act(async () => older.resolve());
  await settle();
  expect(written.mock.calls).toEqual([]);
  expect(hidden.value).toBe("50");
  expect(control().value).toBe("50");
  expect(error()).not.toBeNull();
});

describe("the development advice for a refusal that nobody can see", () => {
  const text = (props: object = {}) => (
    <TextField data-testid="control" aria-label="N" required defaultValue="Plan" {...props} />
  );
  const cases: readonly (readonly [string, ReactNode, number])[] = [
    ["no Field", text(), 1],
    ["no Field, described by the consumer", text({ "aria-describedby": "why" }), 0],
    ["a Field without a Field.Error", <Field.Root name="n">{text()}</Field.Root>, 1],
    [
      "a Field with a Field.Error",
      <Field.Root name="n">
        {text()}
        <Field.Error />
      </Field.Root>,
      0,
    ],
    [
      "a Field that renders its state",
      <Field.Root name="n">
        {({ messages }) => (
          <>
            {text()}
            {messages}
          </>
        )}
      </Field.Root>,
      0,
    ],
    [
      "a Field without a Field.Error, described by the consumer",
      <Field.Root name="n">{text({ "aria-describedby": "why" })}</Field.Root>,
      0,
    ],
    [
      "a Field with only a Field.Description",
      <Field.Root name="n">
        {text()}
        <Field.Description>Required</Field.Description>
      </Field.Root>,
      1,
    ],
    [
      "a function render",
      text({
        render: (props: object, state: { unsaved: boolean }) => (
          <span>
            <input {...props} />
            {state.unsaved && "Required"}
          </span>
        ),
      }),
      0,
    ],
    [
      "NumberField",
      <NumberField.Root required defaultValue={1} locale="en-US">
        <NumberField.Input data-testid="control" aria-label="N" />
      </NumberField.Root>,
      1,
    ],
    [
      "NumberField that renders its state",
      <NumberField.Root required defaultValue={1} locale="en-US">
        {() => <NumberField.Input data-testid="control" aria-label="N" />}
      </NumberField.Root>,
      0,
    ],
  ];
  it.each(cases)("%s", async (_, ui, count) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(ui);
    for (let i = 0; i < 2; i++) {
      type(control(), " ");
      type(control(), "");
      await enter();
    }
    await settle();
    expect(control()).toHaveAttribute("data-unsaved");
    expect(warn).toHaveBeenCalledTimes(count);
    if (count > 0) expect(warn.mock.calls[0]![0]).toContain("Field.Error");
    warn.mockRestore();
  });
});
