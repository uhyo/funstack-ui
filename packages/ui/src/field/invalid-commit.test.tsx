// A commit of invalid typed text (#329, conventions 3.3.1; the row "Invalid commit" of testing.md
// 10.1): typed text in TextField and NumberField, controlled and uncontrolled, refused by a native
// constraint and by a Field's `validate`; then platform commits, step gestures, Slider and OTPField. No action hears it, the text stays, and the Field shows and speaks why.
// Escape, reset, overlap and the preview channel are in the component's own files; the real
// `:user-invalid` and the caret are in invalid-commit.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { onCleanup } from "../__tests__/cleanups.js";
import {
  deferred,
  flushMicrotasks,
  flushTasks,
  hydrateFromServer,
  setupUser,
  errorProbe,
  ErrorWatch,
  expectReported,
} from "../__tests__/helpers.js";
import { EventLogProvider } from "../event-log/index.js";
import { Form } from "../form/index.js";
import { isActionPending } from "../internal/action/pending-actions.js";
import { NumberField } from "../number-field/index.js";
import { OTPField } from "../otp-field/index.js";
import { Slider } from "../slider/index.js";
import { TextField } from "../text-field/index.js";
import { Field } from "./index.js";

type Call = (next: unknown, details: { readonly reason: string }) => void;
interface Constraint {
  readonly native: boolean;
  /** Lifts the constraint. */
  readonly off?: boolean;
}

interface Case {
  readonly name: string;
  readonly saved: string;
  readonly bad: string;
  readonly good: string;
  readonly textarea?: boolean;
  readonly control: (props: {
    mode: "controlled" | "uncontrolled";
    constraint: Constraint;
    change: Call;
    commit: Call;
    onValue: (value: string) => void;
  }) => ReactNode;
}

function TextCase({
  mode,
  constraint,
  commit,
  onValue,
  textarea = false,
}: Parameters<Case["control"]>[0] & { textarea?: boolean }) {
  const [value, setValue] = useState("Plan");
  return (
    <TextField
      {...(mode === "controlled" ? { value } : { defaultValue: "Plan" })}
      {...(textarea && { render: <textarea /> })}
      {...(constraint.native && !constraint.off && { required: true })}
      valueCommitAction={(next, details) => {
        commit(next, details);
        setValue(next);
      }}
      className={(state) => {
        onValue(state.value);
        return undefined;
      }}
    />
  );
}

function NumberCase({ mode, constraint, change, commit, onValue }: Parameters<Case["control"]>[0]) {
  const [value, setValue] = useState<number | null>(5);
  return (
    <NumberField.Root
      locale="en-US"
      {...(mode === "controlled" ? { value } : { defaultValue: 5 })}
      {...(constraint.native && !constraint.off && { min: 1 })}
      valueChangeAction={change}
      valueCommitAction={(next, details) => {
        commit(next, details);
        setValue(next);
      }}
      className={(state) => {
        onValue(String(state.value));
        return undefined;
      }}
    >
      <NumberField.Input />
    </NumberField.Root>
  );
}

const cases: readonly Case[] = [
  {
    name: "TextField",
    saved: "Plan",
    bad: "",
    good: "Report",
    control: (props) => <TextCase {...props} />,
  },
  {
    name: "TextField textarea",
    saved: "Plan",
    bad: "",
    good: "Report",
    textarea: true,
    control: (props) => <TextCase {...props} textarea />,
  },
  {
    name: "NumberField",
    saved: "5",
    bad: "0",
    good: "7",
    control: (props) => <NumberCase {...props} />,
  },
];

const spoken = vi.fn<(message: string) => void>();
beforeEach(() => {
  spoken.mockClear();
  Object.defineProperty(Element.prototype, "ariaNotify", { value: spoken, configurable: true });
  onCleanup(() => {
    delete (Element.prototype as { ariaNotify?: unknown }).ariaNotify;
  });
});

const field = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Title" });
const error = () => screen.queryByTestId("error");
function type(text: string): void {
  act(() => {
    fireEvent.change(field(), { target: { value: text } });
  });
}
const enter = (init: object = {}) =>
  act(async () => void fireEvent.keyDown(field(), { key: "Enter", ...init }));
const leave = () => act(async () => void fireEvent.blur(field()));

for (const testCase of cases)
  for (const mode of ["uncontrolled", "controlled"] as const)
    for (const native of [true, false])
      describe(`${testCase.name}, ${mode}, refused by ${native ? "a native constraint" : "validate"}`, () => {
        const { saved, bad, good } = testCase;
        const commitKey = () => enter(testCase.textarea ? { ctrlKey: true } : {});

        function setup() {
          const change = vi.fn<Call>();
          const commit = vi.fn<Call>();
          const log = vi.fn();
          let value = "";
          const ui = (off = false) => (
            <EventLogProvider onEvent={log}>
              <form data-testid="form" onSubmit={(event) => event.preventDefault()}>
                <Field.Root
                  name="title"
                  data-testid="field"
                  validate={native || off ? undefined : (v) => (v === bad ? "Refused." : null)}
                >
                  <Field.Label>Title</Field.Label>
                  {testCase.control({
                    mode,
                    constraint: { native, off },
                    change,
                    commit,
                    onValue: (next) => (value = next),
                  })}
                  <Field.Error data-testid="error" />
                </Field.Root>
              </form>
            </EventLogProvider>
          );
          const { rerender } = render(ui());
          field().focus();
          const untouched = () => {
            expect(change).not.toHaveBeenCalled();
            expect(commit).not.toHaveBeenCalled();
            expect(log).not.toHaveBeenCalled();
            expect(value).toBe(saved);
          };
          return { change, commit, log, untouched, lift: () => rerender(ui(true)) };
        }

        for (const how of ["the commit key", "a blur"] as const)
          it(`${how}: nothing is called or pending; the text stays, unsaved, with its error`, async () => {
            const { untouched } = setup();
            type(bad);
            await (how === "a blur" ? leave() : commitKey());
            expect(isActionPending()).toBe(false);
            await flushTasks(2);
            untouched();
            expect(field()).toHaveValue(bad);
            expect(field()).toHaveAttribute("data-unsaved", "");
            expect(field()).not.toHaveAttribute("data-pending");
            expect(error()).not.toBeEmptyDOMElement();
            if (!native) expect(error()).toHaveTextContent("Refused.");
            expect(field()).toHaveAttribute("aria-invalid", "true");
            expect(field().getAttribute("aria-describedby")).toContain(error()!.id);
            // Focus stayed after a key, so nothing reads the description: spoken once.
            expect(spoken.mock.calls).toEqual(how === "a blur" ? [] : [[error()!.textContent]]);
          });

        it("committed again unchanged: still nothing is called; a key speaks the error again", async () => {
          const { untouched } = setup();
          type(bad);
          await commitKey();
          await flushTasks(2);
          await commitKey();
          await flushTasks(2);
          await leave();
          await flushTasks(2);
          untouched();
          expect(field()).toHaveValue(bad);
          expect(spoken).toHaveBeenCalledTimes(2);
        });

        it("corrected: the error leaves while typing, and the next commit is a normal one", async () => {
          const { commit } = setup();
          type(bad);
          await commitKey();
          type(good);
          await flushTasks(2);
          expect(field()).toHaveAttribute("data-unsaved", "");
          if (testCase.name !== "NumberField") expect(error()).toBeNull();
          await commitKey();
          await flushTasks(2);
          expect(commit).toHaveBeenCalledTimes(1);
          expect(commit.mock.calls[0]![1]).toMatchObject({ reason: "activate", valid: true });
          expect(field()).toHaveValue(good);
          expect(field()).not.toHaveAttribute("data-unsaved");
          expect(error()).toBeNull();
        });

        it("made valid by a lifted constraint: the unchanged text commits", async () => {
          const { commit, lift } = setup();
          type(bad);
          await commitKey();
          lift();
          await leave();
          await flushTasks(2);
          expect(commit).toHaveBeenCalledTimes(1);
          expect(field()).not.toHaveAttribute("data-unsaved");
          expect(error()).toBeNull();
        });

        it("Escape: the saved text, no error, nothing called", async () => {
          const { untouched } = setup();
          type(bad);
          await commitKey();
          act(() => void fireEvent.keyDown(field(), { key: "Escape" }));
          await flushMicrotasks();
          untouched();
          expect(field()).toHaveValue(saved);
          expect(field()).not.toHaveAttribute("data-unsaved");
          expect(error()).toBeNull();
        });

        it("a form reset: the saved text, no error; the error of a later draft waits for its commit", async () => {
          const { untouched } = setup();
          type(bad);
          await commitKey();
          await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
          await flushTasks(2);
          untouched();
          expect(field()).toHaveValue(saved);
          expect(error()).toBeNull();
          type(bad);
          await flushTasks(2);
          expect(error()).toBeNull();
        });
      });

describe("an invalid commit and the Field", () => {
  const Title = ({ show = true }: { show?: boolean }) => (
    <Field.Root name="title" required data-testid="field">
      <Field.Label>Title</Field.Label>
      {show && <TextField defaultValue="Plan" />}
      <Field.Error data-testid="error" />
    </Field.Root>
  );

  it("a control that unmounts takes the error with it", async () => {
    const { rerender } = render(<Title />);
    type("");
    await leave();
    expect(error()).not.toBeNull();
    rerender(<Title show={false} />);
    expect(error()).toBeNull();
    expect(screen.getByTestId("field")).not.toHaveAttribute("data-invalid");
    rerender(<Title />);
    expect(error()).toBeNull();
  });

  it("Enter that also submits the form: the message is spoken once", async () => {
    const submit = vi.fn();
    render(
      <Form.Root action={submit}>
        <Title />
        <button type="submit">Save</button>
      </Form.Root>,
    );
    const user = setupUser();
    await user.clear(field());
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(submit).not.toHaveBeenCalled();
    expect(field()).toHaveFocus();
    expect(spoken.mock.calls).toEqual([[error()!.textContent]]);
  });

  it("Enter where the submission skips validation: spoken by the commit", async () => {
    const submit = vi.fn();
    render(
      <Form.Root action={submit}>
        <Title />
        <button type="submit" formNoValidate>
          Save
        </button>
      </Form.Root>,
    );
    const user = setupUser();
    await user.clear(field());
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(spoken).toHaveBeenCalledTimes(1);
  });

  it("without a Field.Error: marked invalid, nothing spoken", async () => {
    render(
      <Field.Root name="title" required>
        <Field.Label>Title</Field.Label>
        <TextField defaultValue="Plan" />
      </Field.Root>,
    );
    type("");
    await enter();
    await flushTasks(2);
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(spoken).not.toHaveBeenCalled();
  });

  it("steps on from an error that is shown: spoken once", async () => {
    render(
      <form>
        <Field.Root name="qty" validate={(v) => (Number(v) > 5 ? "Five at most." : null)}>
          <Field.Label>Title</Field.Label>
          <NumberField.Root locale="en-US" defaultValue={5} announce={() => null}>
            <NumberField.Input />
          </NumberField.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
      </form>,
    );
    for (let i = 0; i < 2; i++) {
      act(() => void fireEvent.keyDown(field(), { key: "ArrowUp" }));
      await flushTasks(2);
    }
    expect(field()).toHaveValue("7");
    expect(error()).toHaveTextContent("Five at most.");
    expect(spoken.mock.calls).toEqual([["Five at most."]]);
  });
});

async function reset(): Promise<void> {
  await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
  await flushTasks(2);
}

// A reset is not the user's entry (conventions 3.3.1 rule 10): every control is in
// `__tests__/reset-to-invalid.test.tsx`. Text typed before hydration is.
describe("a platform commit of an invalid value", () => {
  for (const mode of ["uncontrolled", "controlled"] as const) {
    it(`TextField, ${mode}: a reset to an empty required field: the action hears it, nothing is unsaved`, async () => {
      const commit = vi.fn<Call>();
      // Controlled: the reset target is the saved text of a parent that had saved nothing yet.
      const Reset = () => {
        const [value, setValue] = useState("");
        return (
          <form data-testid="form">
            <Field.Root name="title" required>
              <Field.Label>Title</Field.Label>
              <TextField
                {...(mode === "controlled" ? { value, defaultValue: undefined } : {})}
                valueCommitAction={(next, details) => {
                  commit(next, details);
                  setValue(next);
                }}
              />
              <Field.Error data-testid="error" />
            </Field.Root>
          </form>
        );
      };
      render(<Reset />);
      type("Plan");
      await leave();
      await flushTasks(2);
      expect(commit).toHaveBeenCalledTimes(1);
      await reset();
      expect(commit).toHaveBeenCalledTimes(2);
      expect(commit.mock.calls[1]).toEqual(["", { reason: "platform", valid: false }]);
      expect(isActionPending()).toBe(false);
      expect(field()).toHaveValue("");
      expect(field()).not.toHaveAttribute("data-unsaved");
      expect(error()).toBeNull();
      act(() => void fireEvent.keyDown(field(), { key: "Escape" }));
      expect(field()).toHaveValue("");
    });
  }

  it("NumberField: both channels hear the reset, and no draft is left", async () => {
    const change = vi.fn<Call>();
    const commit = vi.fn<Call>();
    render(
      <form data-testid="form">
        <NumberField.Root
          locale="en-US"
          defaultValue={0}
          min={1}
          valueChangeAction={change}
          valueCommitAction={commit}
        >
          <NumberField.Input aria-label="Title" />
        </NumberField.Root>
      </form>,
    );
    type("5");
    await leave();
    await flushTasks(2);
    await reset();
    const heard = (action: typeof change) =>
      action.mock.calls.map(([next, d]) => [next, d.reason, (d as { valid?: boolean }).valid]);
    const both = [
      [5, "activate", true],
      [0, "platform", false],
    ];
    expect(heard(commit)).toEqual(both);
    expect(field()).toHaveValue("0");
    expect(field()).not.toHaveAttribute("data-unsaved");
    act(() => void fireEvent.keyDown(field(), { key: "Escape" }));
    await flushTasks(2);
    expect(field()).toHaveValue("0");
    expect(heard(change)).toEqual(both);
  });

  it("text typed before hydration that is invalid is kept, not saved", async () => {
    const commit = vi.fn<Call>();
    const app = (
      <TextField
        aria-label="Title"
        pattern="[a-z]+"
        defaultValue="plan"
        valueCommitAction={commit}
      />
    );
    await hydrateFromServer(app, {
      mutate: (container) => {
        container.querySelector("input")!.value = "PLAN";
      },
    });
    await flushTasks(2);
    expect(commit).not.toHaveBeenCalled();
    expect(field()).toHaveValue("PLAN");
    expect(field()).toHaveAttribute("data-unsaved", "");
  });
});

// A gesture of steps that ends on a number `validate` refuses (conventions 3.3.1 rules 7 and 8).
describe("a NumberField step gesture refused by validate", () => {
  function Quantity({
    adopt = false,
    value,
    ...props
  }: { adopt?: boolean; value?: number } & Partial<
    Omit<ComponentProps<typeof NumberField.Root>, "value">
  >) {
    const [state, setState] = useState<number | null>(5);
    return (
      <form data-testid="form">
        <Field.Root name="qty" validate={(v) => (Number(v) > 5 ? "Five at most." : null)}>
          <Field.Label>Title</Field.Label>
          <NumberField.Root
            data-testid="root"
            locale="en-US"
            {...(adopt ? { value: value ?? state } : { defaultValue: 5 })}
            {...props}
            valueChangeAction={(next, details) => {
              void props.valueChangeAction?.(next, details);
              if (adopt) setState(next);
            }}
          >
            <NumberField.Input />
            <NumberField.Increment data-testid="inc">+</NumberField.Increment>
          </NumberField.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
      </form>
    );
  }
  const arrow = async (key: string) => {
    act(() => void fireEvent.keyDown(field(), { key }));
    await flushTasks(2);
  };
  const reasons = (change: { mock: { calls: Parameters<Call>[] } }) =>
    change.mock.calls.map(([next, d]) => [next, d.reason]);

  it("the number stays, unsaved, with its error; steps go on from it; Escape ends it", async () => {
    const change = vi.fn<Call>();
    const commit = vi.fn<Call>();
    render(<Quantity valueChangeAction={change} valueCommitAction={commit} />);
    field().focus();
    await arrow("ArrowUp");
    expect(field()).toHaveValue("6");
    expect(screen.getByTestId("root")).toHaveAttribute("data-unsaved", "");
    expect(error()).toHaveTextContent("Five at most.");
    await arrow("ArrowUp");
    expect(field()).toHaveValue("7");
    // A blur commits nothing more, and speaks nothing.
    spoken.mockClear();
    await leave();
    expect(spoken).not.toHaveBeenCalled();
    await arrow("Escape");
    expect(field()).toHaveValue("5");
    expect(error()).toBeNull();
    expect(commit).not.toHaveBeenCalled();
    expect(reasons(change)).toEqual([
      [6, "activate"],
      [7, "activate"],
      [5, "dismiss"],
    ]);
  });

  it("a step to a valid number commits; back on the saved one it tells the change channel only", async () => {
    const change = vi.fn<Call>();
    const commit = vi.fn<Call>();
    render(<Quantity valueChangeAction={change} valueCommitAction={commit} />);
    await arrow("ArrowUp");
    await arrow("ArrowDown");
    expect(commit).not.toHaveBeenCalled();
    expect(reasons(change)).toEqual([
      [6, "activate"],
      [5, "dismiss"],
    ]);
    expect(screen.getByTestId("root")).not.toHaveAttribute("data-unsaved");
    await arrow("ArrowUp");
    type("3");
    await enter();
    await flushTasks(2);
    expect(commit.mock.calls.map(([next]) => next)).toEqual([3]);
  });

  it("while the step's action is unsettled, state.value is the saved number", async () => {
    const seen: unknown[] = [];
    const d = deferred();
    render(
      <Quantity
        valueChangeAction={() => d.promise}
        className={(state) => {
          seen.push([state.value, state.text]);
          return undefined;
        }}
      />,
    );
    await arrow("ArrowUp");
    expect(seen.at(-1)).toEqual([5, "6"]);
    await act(async () => d.resolve());
  });

  it("a parent that adopts every step has nothing unsaved, and its next value is shown", async () => {
    const { rerender } = render(<Quantity adopt />);
    await arrow("ArrowUp");
    expect(field()).toHaveValue("6");
    expect(screen.getByTestId("root")).not.toHaveAttribute("data-unsaved");
    expect(error()).toHaveTextContent("Five at most.");
    await act(async () => rerender(<Quantity adopt value={2} />));
    expect(field()).toHaveValue("2");
  });
});

describe("a Slider gesture refused by validate", () => {
  type Values = number | readonly number[];
  const thumbs = () => screen.getAllByRole<HTMLInputElement>("slider");
  const rootOf = () => screen.getByTestId("slider");

  function Range({
    mode = "uncontrolled",
    value,
    limit = 60,
    ...props
  }: {
    mode?: "uncontrolled" | "controlled" | "adopts";
    value?: Values;
    limit?: number;
    change?: Call;
    commit?: (next: unknown, details: unknown) => unknown;
    disabled?: boolean;
    readOnly?: boolean;
    orientation?: "vertical";
    seen?: (state: { value: unknown; unsaved: boolean }) => void;
  }) {
    const { change, commit, seen, ...rest } = props;
    const [state, setState] = useState(50);
    return (
      <form data-testid="form">
        <Field.Root name="volume" validate={(v) => (Number(v) > limit ? "Too loud." : null)}>
          <Field.Label>Volume</Field.Label>
          <Slider.Root
            data-testid="slider"
            {...(mode === "uncontrolled"
              ? { defaultValue: 50 }
              : { value: (value as number | undefined) ?? state })}
            {...rest}
            className={(s) => {
              seen?.({ value: s.value, unsaved: s.unsaved });
              return undefined;
            }}
            valueChangeAction={(next, details) => {
              change?.(next, details);
              if (mode === "adopts") setState(next);
            }}
            valueCommitAction={async (next, details) => {
              await commit?.(next, details);
              if (mode === "controlled") startTransition(() => setState(next));
            }}
          >
            <Slider.Track>
              <Slider.Thumb />
            </Slider.Track>
          </Slider.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
      </form>
    );
  }
  const move = async (to: number) => {
    act(() => void fireEvent.change(thumbs()[0]!, { target: { value: String(to) } }));
    act(() => void fireEvent(thumbs()[0]!, new Event("change", { bubbles: true })));
    await flushTasks(2);
  };
  const escape = () => {
    let event!: KeyboardEvent;
    act(() => {
      event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
      thumbs()[0]!.dispatchEvent(event);
    });
    return event;
  };
  const reasons = (change: { mock: { calls: Parameters<Call>[] } }) =>
    change.mock.calls.map(([next, d]) => [next, d.reason]);

  for (const mode of ["uncontrolled", "controlled"] as const) {
    it(`${mode}: not committed; the thumb stays, unsaved, with the error; Escape returns it`, async () => {
      const change = vi.fn<Call>();
      const commit = vi.fn();
      const seen = vi.fn();
      const log = vi.fn();
      render(
        <EventLogProvider onEvent={log}>
          <Range mode={mode} change={change} commit={commit} seen={seen} />
        </EventLogProvider>,
      );
      thumbs()[0]!.focus();
      await move(80);
      expect(commit).not.toHaveBeenCalled();
      expect(log).not.toHaveBeenCalled();
      expect(isActionPending()).toBe(false);
      expect(rootOf()).not.toHaveAttribute("data-pending");
      expect(rootOf()).toHaveAttribute("data-unsaved", "");
      expect(seen).toHaveBeenLastCalledWith({ value: 80, unsaved: true });
      expect(thumbs()[0]).toHaveValue("80");
      expect(error()).toHaveTextContent("Too loud.");
      expect(thumbs()[0]).toHaveAttribute("aria-invalid", "true");
      // The next gesture starts from there, and the error is not spoken at every step.
      await move(81);
      expect(thumbs()[0]).toHaveValue("81");
      expect(commit).not.toHaveBeenCalled();
      expect(spoken.mock.calls).toEqual([["Too loud."]]);

      expect(escape().defaultPrevented).toBe(true);
      await flushTasks(2);
      expect(thumbs()[0]).toHaveValue("50");
      expect(rootOf()).not.toHaveAttribute("data-unsaved");
      expect(error()).toBeNull();
      expect(reasons(change)).toEqual([
        [80, "activate"],
        [81, "activate"],
        [50, "dismiss"],
      ]);
      // Nothing left to undo: the key is not the slider's.
      expect(escape().defaultPrevented).toBe(false);
    });

    it(`${mode}: a gesture to a valid value commits; one back to the saved value does not`, async () => {
      const commit = vi.fn();
      render(<Range mode={mode} commit={commit} />);
      await move(80);
      await move(55);
      expect(commit).toHaveBeenCalledExactlyOnceWith(55, expect.anything());
      expect(thumbs()[0]).toHaveValue("55");
      expect(rootOf()).not.toHaveAttribute("data-unsaved");
      expect(error()).toBeNull();
      await move(80);
      await move(55);
      expect(commit).toHaveBeenCalledTimes(1);
      expect(rootOf()).not.toHaveAttribute("data-unsaved");
    });
  }

  // Stepped and committed in one event, before react-dom has written the input.
  it("vertical, ArrowRight: the error of the new value is spoken", async () => {
    render(<Range limit={50} orientation="vertical" />);
    act(() => void fireEvent.keyDown(thumbs()[0]!, { key: "ArrowRight" }));
    await flushTasks(2);
    expect(thumbs()[0]).toHaveValue("51");
    expect(spoken.mock.calls).toEqual([["Too loud."]]);
  });

  it("a reset to the saved value, disabled and readOnly end it with one dismiss", async () => {
    const change = vi.fn<Call>();
    const { rerender } = render(<Range change={change} />);
    const ends = [
      () => reset(),
      async () => rerender(<Range change={change} disabled />),
      async () => rerender(<Range change={change} readOnly />),
    ];
    for (const end of ends) {
      rerender(<Range change={change} />);
      await move(80);
      change.mockClear();
      await end();
      await flushTasks(2);
      expect(thumbs()[0]).toHaveValue("50");
      expect(rootOf()).not.toHaveAttribute("data-unsaved");
      expect(reasons(change)).toEqual([[50, "dismiss"]]);
    }
  });

  it("a reset to a value validate refuses: it is the value, with no error", async () => {
    const commit = vi.fn();
    const { rerender } = render(<Range commit={commit} />);
    await move(20);
    expect(commit).toHaveBeenCalledTimes(1);
    rerender(<Range commit={commit} limit={30} />);
    await reset();
    expect(commit).toHaveBeenCalledTimes(2);
    expect(commit.mock.calls[1]).toEqual([50, { reason: "platform", thumb: null, valid: false }]);
    expect(thumbs()[0]).toHaveValue("50");
    expect(rootOf()).not.toHaveAttribute("data-unsaved");
    expect(error()).toBeNull();
    escape();
    expect(thumbs()[0]).toHaveValue("50");
  });

  it("a reset to the unsaved value on the thumb makes it the value", async () => {
    const commit = vi.fn();
    const { rerender } = render(<Range commit={commit} />);
    await move(20);
    rerender(<Range commit={commit} limit={30} />);
    await move(50);
    expect(rootOf()).toHaveAttribute("data-unsaved", "");
    expect(commit).toHaveBeenCalledTimes(1);
    await reset();
    expect(commit.mock.calls.map(([next]) => next)).toEqual([20, 50]);
    expect(thumbs()[0]).toHaveValue("50");
    expect(rootOf()).not.toHaveAttribute("data-unsaved");
    expect(error()).toBeNull();
  });

  it("an earlier commit that fails meanwhile does not move the kept thumb; Escape shows the saved value", async () => {
    const errors = errorProbe();
    const d = deferred();
    const change = vi.fn<Call>();
    render(
      <ErrorWatch probe={errors}>
        <Range change={change} commit={() => d.promise} />
      </ErrorWatch>,
    );
    await move(55);
    await move(80);
    await act(async () => d.reject(new Error("no")));
    await flushTasks(3);
    expectReported(errors, expect.objectContaining({ message: "no" }));
    expect(thumbs()[0]).toHaveValue("80");
    expect(rootOf()).toHaveAttribute("data-unsaved", "");
    escape();
    await flushTasks(2);
    expect(thumbs()[0]).toHaveValue("50");
    expect(reasons(change).slice(2)).toEqual([[50, "dismiss"]]);
  });

  it("a parent that adopts every step: nothing unsaved, and its next value is shown", async () => {
    const commit = vi.fn();
    const { rerender } = render(<Range mode="adopts" commit={commit} />);
    await move(80);
    expect(commit).not.toHaveBeenCalled();
    expect(rootOf()).not.toHaveAttribute("data-unsaved");
    expect(error()).toHaveTextContent("Too loud.");
    await act(async () => rerender(<Range mode="adopts" commit={commit} value={10} />));
    expect(thumbs()[0]).toHaveValue("10");
  });
});

describe("an OTPField code refused by validate", () => {
  function Code({
    submitOnComplete = false,
    complete,
  }: {
    submitOnComplete?: boolean;
    complete: Call;
  }) {
    return (
      <form data-testid="form" onSubmit={(event) => event.preventDefault()}>
        <Field.Root name="code" validate={(v) => (v === "1234" ? "Expired." : null)}>
          <Field.Label>Title</Field.Label>
          <OTPField.Root length={4} completeAction={complete} submitOnComplete={submitOnComplete}>
            <OTPField.Input />
          </OTPField.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
      </form>
    );
  }

  for (const submitOnComplete of [false, true])
    it(`is not completed; the code stays and the error is shown and spoken once (submitOnComplete: ${submitOnComplete})`, async () => {
      const complete = vi.fn<Call>();
      render(<Code complete={complete} submitOnComplete={submitOnComplete} />);
      const user = setupUser();
      await user.click(field());
      await user.keyboard("1234");
      await flushTasks(2);
      expect(complete).not.toHaveBeenCalled();
      expect(field()).toHaveValue("1234");
      expect(error()).toHaveTextContent("Expired.");
      expect(spoken.mock.calls).toEqual([["Expired."]]);
      await user.keyboard("{Backspace}5");
      await flushTasks(2);
      expect(complete.mock.calls.map(([next]) => next)).toEqual(["1235"]);
      expect(error()).toBeNull();
    });
});
