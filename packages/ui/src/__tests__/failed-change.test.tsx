// A failed change of a value while another action is pending (conventions 2.5 rule 7): the change
// leaves the screen at once, and the next activation asks for it again. React holds the optimistic
// value until the other action has settled too. The overlays are in `overlay-failed-change.test.tsx`.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Accordion } from "../accordion/index.js";
import { ActionErrorProvider } from "../action-error/index.js";
import { Button } from "../button/index.js";
import { Checkbox } from "../checkbox/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Calendar } from "../calendar/index.js";
import { DateField } from "../date-field/index.js";
import { DatePicker } from "../date-picker/index.js";
import { Combobox } from "../combobox/index.js";
import { Grid } from "../grid/index.js";
import type { GridSort } from "../grid/index.js";
import { Listbox } from "../listbox/index.js";
import { Menu } from "../menu/index.js";
import { NumberField } from "../number-field/index.js";
import { RadioGroup } from "../radio-group/index.js";
import { Select } from "../select/index.js";
import { Slider } from "../slider/index.js";
import { Switch } from "../switch/index.js";
import { Tabs } from "../tabs/index.js";
import { TextField } from "../text-field/index.js";
import { ToggleGroup } from "../toggle-group/index.js";
import { Toggle } from "../toggle/index.js";
import { Tree } from "../tree/index.js";
import { setNativeValue } from "./drivers/slider.js";
import { deferred, flushTasks } from "./helpers.js";
import type { Deferred } from "./helpers.js";
import { hasTemporal } from "./temporal.js";

// The value types differ per control; the rows only pass them on.
// oxlint-disable-next-line typescript/no-explicit-any
type Change = (next: any, details: { readonly reject: () => void }) => Promise<void> | void;

/** One event after another. */
type Press = (() => void) | readonly (() => void)[];

interface Control<T = unknown> {
  readonly name: string;
  readonly initial: T;
  /** Every value it can get, for the controls with a popup. */
  readonly values?: readonly T[];
  /** `value`: controlled; `initial`: uncontrolled. `prop(name)` gives `name` or `defaultName`. */
  readonly ui: (value: Record<string, unknown>, action: Change) => ReactNode;
  /** The state prop, `"value"` by default. */
  readonly state?: string;
  /** Default: a click on `part`. */
  readonly press?: Press;
  /** A second change, made while the first one runs: another value than the first asks for. */
  readonly pressOther?: Press;
  /** `details.reject()` alone: a failure keeps the text (conventions 2.4.2). */
  readonly keepsText?: boolean;
  /** Its action writes no state: only a controlled value can be undone. */
  readonly controlledOnly?: boolean;
}

const part = (id = "part"): HTMLElement => screen.getByTestId(id);
const click =
  (id = "part") =>
  (): void =>
    void fireEvent.click(part(id));
const key = (name: string) => (): void => {
  part().focus();
  fireEvent.keyDown(part(), { key: name });
  fireEvent.keyUp(part(), { key: name });
};
const type = (text: string) => (): void => {
  const input = part() as HTMLInputElement;
  input.focus();
  setNativeValue(input, text);
  fireEvent.input(input);
  fireEvent.keyDown(input, { key: "Enter" });
};
const day = (n: string) => (): void =>
  void fireEvent.click(screen.getByRole("cell", { name: new RegExp(` ${n}, `) }));
const slide = (value: string) => (): void => {
  const input = part().querySelector("input")!;
  setNativeValue(input, value);
  fireEvent.input(input);
  fireEvent.change(input);
};

const controls: readonly Control[] = [
  {
    name: "Toggle",
    state: "pressed",
    initial: false,
    ui: (value, action) => (
      <Toggle data-testid="part" {...value} pressedChangeAction={action}>
        B
      </Toggle>
    ),
  },
  {
    name: "Switch",
    state: "checked",
    initial: false,
    ui: (value, action) => (
      <Switch data-testid="part" aria-label="S" {...value} checkedChangeAction={action} />
    ),
  },
  {
    name: "Checkbox",
    state: "checked",
    initial: false,
    ui: (value, action) => (
      <Checkbox data-testid="part" aria-label="C" {...value} checkedChangeAction={action} />
    ),
  },
  {
    name: "Collapsible",
    state: "open",
    initial: false,
    ui: (value, action) => (
      <Collapsible.Root {...value} openChangeAction={action}>
        <Collapsible.Trigger data-testid="part">More</Collapsible.Trigger>
        <Collapsible.Panel>Panel</Collapsible.Panel>
      </Collapsible.Root>
    ),
  },
  {
    name: "Accordion, exclusive",
    initial: ["a"],
    ui: (value, action) => (
      <Accordion.Root exclusive {...value} valueChangeAction={action as never}>
        {["a", "b", "c"].map((item) => (
          <Accordion.Item key={item} value={item}>
            <Accordion.Trigger data-testid={item === "b" ? "part" : item}>{item}</Accordion.Trigger>
            <Accordion.Panel>Panel</Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    ),
    pressOther: click("c"),
  },
  {
    name: "Tabs",
    initial: "a",
    ui: (value, action) => (
      <Tabs.Root {...value} valueChangeAction={action}>
        <Tabs.List aria-label="T">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b" data-testid="part">
            B
          </Tabs.Tab>
          <Tabs.Tab value="c" data-testid="c">
            C
          </Tabs.Tab>
        </Tabs.List>
        {/* As one rendered with the value, which has no panel of a tab that was visited before. */}
        <Tabs.Panel value="a" keepMounted={false}>
          Panel A
        </Tabs.Panel>
        <Tabs.Panel value="b" keepMounted={false}>
          Panel B
        </Tabs.Panel>
        <Tabs.Panel value="c" keepMounted={false}>
          Panel C
        </Tabs.Panel>
      </Tabs.Root>
    ),
    pressOther: click("c"),
  },
  {
    name: "RadioGroup",
    initial: "a",
    ui: (value, action) => (
      <RadioGroup.Root aria-label="R" {...value} valueChangeAction={action}>
        <RadioGroup.Item value="a" aria-label="A" />
        <RadioGroup.Item value="b" aria-label="B" data-testid="part" />
        <RadioGroup.Item value="c" aria-label="C" data-testid="c" />
      </RadioGroup.Root>
    ),
    pressOther: click("c"),
  },
  {
    name: "Select",
    initial: "a",
    ui: (value, action) => (
      <Select.Root aria-label="S" data-testid="part" {...value} valueChangeAction={action}>
        <Select.Option value="a">A</Select.Option>
        <Select.Option value="b">B</Select.Option>
        <Select.Option value="c">C</Select.Option>
      </Select.Root>
    ),
    press: () => void fireEvent.change(part(), { target: { value: "b" } }),
    pressOther: () => void fireEvent.change(part(), { target: { value: "c" } }),
  },
  {
    name: "ToggleGroup, exclusive",
    initial: ["a"],
    ui: (value, action) => (
      <ToggleGroup.Root exclusive aria-label="G" {...value} valueChangeAction={action as never}>
        <ToggleGroup.Item value="a">A</ToggleGroup.Item>
        <ToggleGroup.Item value="b" data-testid="part">
          B
        </ToggleGroup.Item>
        <ToggleGroup.Item value="c" data-testid="c">
          C
        </ToggleGroup.Item>
      </ToggleGroup.Root>
    ),
    pressOther: click("c"),
  },
  ...(hasTemporal
    ? [
        {
          name: "Calendar",
          initial: "2027-01-10",
          ui: (value, action) => (
            <Calendar.Root locale="en-US" {...value} valueChangeAction={action}>
              <Calendar.Grid aria-label="Due">
                <Calendar.Month>
                  <Calendar.Days>
                    {(date) => (
                      <Calendar.Day date={date} data-testid={{ 15: "part", 20: "c" }[date.day]} />
                    )}
                  </Calendar.Days>
                </Calendar.Month>
              </Calendar.Grid>
            </Calendar.Root>
          ),
          pressOther: click("c"),
        } satisfies Control,
      ]
    : []),
  {
    name: "Listbox",
    initial: "a",
    ui: (value, action) => (
      <Listbox.Root selectionMode="single" {...value} valueChangeAction={action}>
        <Listbox.List aria-label="L">
          <Listbox.Option value="a">A</Listbox.Option>
          <Listbox.Option value="b" data-testid="part">
            B
          </Listbox.Option>
          <Listbox.Option value="c" data-testid="c">
            C
          </Listbox.Option>
        </Listbox.List>
      </Listbox.Root>
    ),
    pressOther: click("c"),
  },
  {
    name: "Combobox",
    initial: "a",
    values: ["a", "b", "c"],
    ui: (value, action) => (
      <Combobox.Root
        defaultInputValue={String(value.value ?? value.defaultValue).toUpperCase()}
        {...value}
        valueChangeAction={action}
      >
        <Combobox.Input aria-label="F" />
        <Combobox.Trigger data-testid="open">Open</Combobox.Trigger>
        <Combobox.Popup>
          <Combobox.List aria-label="F">
            <Combobox.Option value="a">A</Combobox.Option>
            <Combobox.Option value="b" data-testid="part">
              B
            </Combobox.Option>
            <Combobox.Option value="c" data-testid="c">
              C
            </Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
    press: [click("open"), click()],
    pressOther: [click("open"), click("c")],
  },
  {
    name: "Tree, single",
    initial: "a",
    ui: (value, action) => (
      <Tree.Root selectionMode="single" {...value} valueChangeAction={action}>
        <Tree.List aria-label="T">
          {["a", "b", "c"].map((item) => (
            <Tree.Item key={item} value={item}>
              <Tree.Row data-testid={item === "b" ? "part" : item}>{item}</Tree.Row>
            </Tree.Item>
          ))}
        </Tree.List>
      </Tree.Root>
    ),
    pressOther: click("c"),
  },
  {
    name: "Grid, single",
    initial: "a",
    ui: (value, action) => (
      <Grid.Root selectionMode="single" {...value} valueChangeAction={action}>
        <Grid.Table aria-label="T">
          <Grid.Body>
            {["a", "b", "c"].map((item) => (
              <Grid.Row key={item} value={item} data-testid={item === "b" ? "part" : item}>
                <Grid.Cell>{item}</Grid.Cell>
              </Grid.Row>
            ))}
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>
    ),
    pressOther: click("c"),
  },
  {
    name: "Grid sort",
    state: "sort",
    initial: null satisfies GridSort | null,
    ui: (value, action) => (
      <Grid.Root selectionMode="none" {...value} sortChangeAction={action}>
        <Grid.Table aria-label="T">
          <Grid.Head>
            <Grid.Row>
              <Grid.ColumnHeader column="name">
                <Grid.SortTrigger data-testid="part">Name</Grid.SortTrigger>
              </Grid.ColumnHeader>
              <Grid.ColumnHeader column="size">
                <Grid.SortTrigger data-testid="c">Size</Grid.SortTrigger>
              </Grid.ColumnHeader>
            </Grid.Row>
          </Grid.Head>
          <Grid.Body />
        </Grid.Table>
      </Grid.Root>
    ),
    pressOther: click("c"),
  },
  {
    name: "Menu.CheckboxItem",
    state: "checked",
    initial: false,
    ui: (value, action) => (
      <Menu.Root defaultOpen>
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Popup>
          <Menu.CheckboxItem data-testid="part" {...value} checkedChangeAction={action}>
            Wrap
          </Menu.CheckboxItem>
        </Menu.Popup>
      </Menu.Root>
    ),
  },
  {
    name: "Menu.RadioGroup",
    initial: "a",
    values: ["a", "b", "c"],
    ui: (value, action) => (
      <Menu.Root defaultOpen>
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Popup>
          <Menu.RadioGroup aria-label="S" {...value} valueChangeAction={action}>
            <Menu.RadioItem value="a">A</Menu.RadioItem>
            <Menu.RadioItem value="b" data-testid="part">
              B
            </Menu.RadioItem>
            <Menu.RadioItem value="c" data-testid="c">
              C
            </Menu.RadioItem>
          </Menu.RadioGroup>
        </Menu.Popup>
      </Menu.Root>
    ),
    pressOther: click("c"),
  },
  {
    name: "Slider commit",
    initial: 1,
    ui: (value, action) => (
      <Slider.Root {...value} valueCommitAction={action}>
        <Slider.Track>
          <Slider.Thumb aria-label="V" data-testid="part" />
        </Slider.Track>
      </Slider.Root>
    ),
    press: slide("5"),
    pressOther: slide("7"),
  },
  {
    name: "Slider, valueChangeAction alone",
    initial: 1,
    ui: (value, action) => (
      <Slider.Root {...value} valueChangeAction={action}>
        <Slider.Track>
          <Slider.Thumb aria-label="V" data-testid="part" />
        </Slider.Track>
      </Slider.Root>
    ),
    press: slide("5"),
    pressOther: slide("7"),
    controlledOnly: true,
  },
  {
    name: "NumberField, valueChangeAction alone",
    initial: 1,
    ui: (value, action) => (
      <NumberField.Root {...value} valueChangeAction={action}>
        <NumberField.Input data-testid="part" aria-label="N" />
        <NumberField.Increment data-testid="up">+</NumberField.Increment>
      </NumberField.Root>
    ),
    press: key("ArrowUp"),
    pressOther: key("ArrowUp"),
    controlledOnly: true,
  },
  {
    name: "NumberField commit, a step",
    initial: 1,
    ui: (value, action) => (
      <NumberField.Root {...value} valueCommitAction={action}>
        <NumberField.Input data-testid="part" aria-label="N" />
      </NumberField.Root>
    ),
    press: key("ArrowUp"),
    keepsText: true,
  },
  {
    name: "TextField",
    initial: "a",
    ui: (value, action) => (
      <TextField data-testid="part" aria-label="N" {...value} valueCommitAction={action} />
    ),
    press: type("b"),
    pressOther: type("c"),
    keepsText: true,
  },
  ...(hasTemporal
    ? [
        {
          name: "DateField",
          initial: "2027-01-10",
          ui: (value, action) => (
            <DateField.Root locale="en-US" {...value} valueChangeAction={action}>
              <DateField.Input data-testid="part" aria-label="N" />
            </DateField.Root>
          ),
          press: type("01/15/2027"),
          pressOther: type("01/20/2027"),
          keepsText: true,
        } satisfies Control,
        {
          name: "DatePicker, a pick",
          initial: "2027-01-10",
          ui: (value, action) => (
            <DatePicker.Root
              locale="en-US"
              defaultOpen
              closeOnPick={false}
              {...value}
              valueChangeAction={action}
            >
              <DatePicker.Input data-testid="part" aria-label="N" />
              <DatePicker.Popup aria-label="N">
                <DatePicker.Calendar>
                  <Calendar.Heading />
                  <Calendar.Grid />
                </DatePicker.Calendar>
              </DatePicker.Popup>
            </DatePicker.Root>
          ),
          press: day("15"),
          pressOther: day("20"),
          values: ["2027-01-10", "2027-01-15", "2027-01-20"],
        } satisfies Control,
      ]
    : []),
];

/**
 * What the control shows and exposes, without what is about being pending. Not a column
 * header's sort, which is about the rows and follows the settled one (grid.md).
 */
function look(): string {
  const all = [...document.querySelectorAll<HTMLElement>("#control :not(th)")];
  return JSON.stringify(
    all.map((el) => [
      ...["aria-checked", "aria-pressed", "aria-selected", "aria-valuenow"].map((a) =>
        el.getAttribute(a),
      ),
      ...["data-checked", "data-pressed", "data-selected", "data-open", "data-sort"].map((a) =>
        el.getAttribute(a),
      ),
      (el as HTMLInputElement).checked,
      (el as HTMLInputElement).value,
    ]),
  );
}

async function activate(press: Press = click()): Promise<void> {
  for (const step of typeof press === "function" ? [press] : press) {
    await act(async () => step());
    await flushTasks(3);
  }
}

const error = new Error("offline");

async function setup(
  control: Control,
  mode: "controlled" | "uncontrolled",
  fails: "a rejection" | "details.reject()",
) {
  const other = deferred();
  const calls: { readonly next: unknown; readonly answer: Deferred<void> }[] = [];
  const reported = vi.fn();
  /** What the control showed in the task of the commit that showed the message. */
  let withMessage: string | null = null;
  const name = control.state ?? "value";
  function App(): ReactNode {
    const [value, setValue] = useState(control.initial);
    const [message, setMessage] = useState("");
    return (
      <ActionErrorProvider
        onError={(failure) => {
          reported(failure);
          setMessage("Not saved");
        }}
      >
        <Button action={() => other.promise}>Other</Button>
        <p
          ref={(el) => {
            // After the synchronous render of the items that follows the Root's commit.
            if (el !== null) queueMicrotask(() => (withMessage ??= look()));
          }}
          key={message}
          hidden={message === ""}
        >
          {message}
        </p>
        <div id="control">
          {control.ui(
            mode === "controlled"
              ? { [name]: value }
              : { [`default${name[0]!.toUpperCase()}${name.slice(1)}`]: control.initial },
            async (next, details) => {
              const answer = deferred();
              calls.push({ next, answer });
              const first = calls.length === 1;
              await answer.promise;
              if (first && fails === "details.reject()") details.reject();
              else setValue(next);
            },
          )}
        </div>
      </ActionErrorProvider>
    );
  }
  render(<App />);
  await flushTasks(3);
  await act(async () => void fireEvent.click(screen.getByText("Other")));
  withMessage = null;
  return {
    calls,
    reported,
    withMessage: () => withMessage,
    press: (press = control.press) => activate(press),
    fail: async () => {
      const { answer } = calls[0]!;
      await act(async () => (fails === "a rejection" ? answer.reject(error) : answer.resolve()));
      await flushTasks(3);
    },
    succeed: async () => {
      await act(async () => calls.at(-1)!.answer.resolve());
      await flushTasks(3);
    },
    endOther: async () => {
      await act(async () => other.resolve());
      await flushTasks(3);
    },
  };
}

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe.each(controls)("$name: a failed change while another action is pending", (control) => {
  const failures = control.keepsText
    ? (["details.reject()"] as const)
    : (["a rejection", "details.reject()"] as const);
  const modes = control.controlledOnly
    ? (["controlled"] as const)
    : (["controlled", "uncontrolled"] as const);
  describe.each(modes)("%s", (mode) => {
    it.each(failures)("%s: undone at once, then asked again", async (fails) => {
      const { calls, press, fail, succeed, endOther, reported, withMessage } = await setup(
        control,
        mode,
        fails,
      );
      const before = look();
      await press();
      const asked = look();
      expect(asked).not.toBe(before);
      await fail();
      expect(look()).toBe(before);
      expect(reported.mock.calls.map(([failure]) => failure)).toEqual(
        fails === "a rejection" ? [error] : [],
      );
      // The message comes with the undo, not before it.
      if (fails === "a rejection") expect(withMessage()).toBe(before);
      await press();
      expect(calls).toHaveLength(2);
      expect(calls[1]!.next).toEqual(calls[0]!.next);
      expect(look()).toBe(asked);
      await succeed();
      await endOther();
      expect(look()).toBe(asked);
    });

    it.runIf(control.pressOther !== undefined).each(failures)(
      "%s: a newer change that waits stays on screen",
      async (fails) => {
        const { calls, press, fail, succeed, endOther } = await setup(control, mode, fails);
        await press();
        await press(control.pressOther);
        const newer = look();
        await fail();
        expect(look()).toBe(newer);
        expect(calls).toHaveLength(2);
        await succeed();
        expect(look()).toBe(newer);
        await endOther();
        expect(look()).toBe(newer);
      },
    );
  });

  it.each(failures)("%s: a parent that adopted the value before keeps it", async (fails) => {
    const other = deferred();
    const answer = deferred();
    const name = control.state ?? "value";
    function App(): ReactNode {
      const [value, setValue] = useState(control.initial);
      return (
        <ActionErrorProvider onError={() => {}}>
          <Button action={() => other.promise}>Other</Button>
          <div id="control">
            {control.ui({ [name]: value }, async (next, details) => {
              setValue(next);
              await answer.promise;
              if (fails === "a rejection") throw error;
              details.reject();
            })}
          </div>
        </ActionErrorProvider>
      );
    }
    render(<App />);
    await flushTasks(3);
    await act(async () => void fireEvent.click(screen.getByText("Other")));
    await activate(control.press);
    const asked = look();
    await act(async () => answer.resolve());
    await flushTasks(3);
    expect(look()).toBe(asked);
    await act(async () => other.resolve());
    await flushTasks(3);
    expect(look()).toBe(asked);
  });
});

it.each(controls.filter(({ keepsText }) => keepsText))(
  "$name: a failure that keeps the text never changes it on screen",
  async (control) => {
    const { press, fail, endOther, reported } = await setup(control, "uncontrolled", "a rejection");
    await press();
    const text = (part() as HTMLInputElement).value;
    const seen = new Set<string>();
    const observe = setInterval(() => seen.add((part() as HTMLInputElement).value), 0);
    await fail();
    expect(reported).toHaveBeenCalledTimes(1);
    await endOther();
    clearInterval(observe);
    expect([...seen]).toEqual([text]);
    expect((part() as HTMLInputElement).value).toBe(text);
  },
);

it.each(controls.filter(({ controlledOnly }) => controlledOnly))(
  "$name: a step action that throws at once",
  async (control) => {
    const other = deferred();
    render(
      <ActionErrorProvider onError={() => {}}>
        <Button action={() => other.promise}>Other</Button>
        <div id="control">
          {control.ui({ value: control.initial }, () => {
            throw error;
          })}
        </div>
      </ActionErrorProvider>,
    );
    await flushTasks(3);
    await act(async () => void fireEvent.click(screen.getByText("Other")));
    const before = look();
    await activate(control.press);
    expect(look()).toBe(before);
    await act(async () => other.resolve());
  },
);

/** mulberry32: the same sequence on every run. */
function randomOf(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PARENTS = ["uncontrolled", "plain", "transition"] as const;

/**
 * Random changes, answers and failures, with another action pending for a part of the time. After
 * every step the control shows the last change that did not fail, whatever else is pending.
 */
async function randomRun(
  control: Control,
  parent: (typeof PARENTS)[number],
  seed: number,
  lookOf: (value: unknown) => Promise<string>,
): Promise<void> {
  const random = randomOf(seed);
  const name = control.state ?? "value";
  const other = deferred();
  const trace: string[] = [];
  let saved = control.initial;
  let running: { readonly next: unknown; readonly answer: Deferred<boolean> } | null = null;
  let calls = 0;
  function App(): ReactNode {
    const [value, setValue] = useState(control.initial);
    return (
      <ActionErrorProvider onError={() => {}}>
        <Button action={() => other.promise}>Other</Button>
        <div id="control">
          {control.ui(
            parent === "uncontrolled"
              ? { [`default${name[0]!.toUpperCase()}${name.slice(1)}`]: control.initial }
              : { [name]: value },
            async (next, details) => {
              calls++;
              expect(running, "one call at a time").toBeNull();
              const answer = deferred<boolean>();
              running = { next, answer };
              trace.push(`call ${JSON.stringify(next)}`);
              const ok = await answer.promise;
              running = null;
              if (!ok) {
                if (control.keepsText || seed % 2 === 0) return details.reject();
                throw error;
              }
              saved = next;
              if (parent === "transition") startTransition(() => setValue(next));
              else setValue(next);
            },
          )}
        </div>
      </ActionErrorProvider>
    );
  }
  const view = render(<App />);
  await flushTasks(2);
  let pending = random() < 0.7;
  if (pending) await act(async () => void fireEvent.click(screen.getByText("Other")));
  /** A press made while a call runs: its value is not known before its own call. */
  let waits = false;
  for (let i = 0; i < 10 || running !== null; i++) {
    const draw = i < 10 ? random() : 0;
    const before = calls;
    if (running !== null && draw < 0.55) {
      const ok = random() < 0.5;
      trace.push(ok ? "succeeds" : "fails");
      await act(async () => (running as { answer: Deferred<boolean> }).answer.resolve(ok));
      if (calls > before) waits = false;
    } else if (pending && draw < 0.6) {
      trace.push("the other action ends");
      pending = false;
      await act(async () => other.resolve());
    } else {
      trace.push("press");
      waits = running !== null;
      await activate(random() < 0.5 ? control.press : control.pressOther);
    }
    await flushTasks(2);
    if (waits && running !== null) continue;
    waits = false;
    const value = running === null ? saved : (running as { next: unknown }).next;
    expect(look(), trace.join(", ")).toBe(await lookOf(value));
  }
  await act(async () => other.resolve());
  await flushTasks(2);
  expect(look(), `${trace.join(", ")}, end`).toBe(await lookOf(saved));
  view.unmount();
}

describe("random changes and failures agree with the model", () => {
  const rows = controls.filter(({ pressOther }) => pressOther !== undefined);
  describe.each(rows)("$name", (control) => {
    const parents = PARENTS.filter(
      (parent) => !control.controlledOnly || parent !== "uncontrolled",
    );
    it.each(parents)("%s: 12 sequences", async (parent) => {
      const looks = new Map<string, string>();
      /** The control at rest with `value`, in a page of its own. */
      const lookOf = async (value: unknown): Promise<string> => {
        const key = JSON.stringify(value);
        if (!looks.has(key)) {
          const page = document.createElement("section");
          document.body.append(page);
          const shown = document.getElementById("control");
          if (shown !== null) shown.id = "elsewhere";
          const view = render(
            <div id="control">{control.ui({ [control.state ?? "value"]: value }, () => {})}</div>,
            { container: page },
          );
          await flushTasks(2);
          looks.set(key, look());
          view.unmount();
          page.remove();
          if (shown !== null) shown.id = "control";
        }
        return looks.get(key)!;
      };
      // Before the run: a second page would close a popup of the first.
      if (control.values !== undefined) for (const value of control.values) await lookOf(value);
      for (let seed = 1; seed <= 12; seed++) {
        try {
          await randomRun(control, parent, seed, lookOf);
        } catch (failure) {
          throw new Error(`seed ${seed}: ${(failure as Error).message}`, { cause: failure });
        }
      }
    });
  });
});
