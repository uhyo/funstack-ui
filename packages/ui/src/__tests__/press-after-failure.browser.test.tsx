// A press in the first task after a failure (conventions 2.5 rule 7): the refused change has left the
// screen by then, so nothing is built on it. No event can come between the failure and the undo.
import { render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { Accordion } from "../accordion/index.js";
import { ActionErrorProvider } from "../action-error/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Checkbox } from "../checkbox/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Combobox } from "../combobox/index.js";
import { Grid } from "../grid/index.js";
import { Listbox } from "../listbox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NumberField } from "../number-field/index.js";
import { Popover } from "../popover/index.js";
import { Slider } from "../slider/index.js";
import { ToggleGroup } from "../toggle-group/index.js";
import { Toggle } from "../toggle/index.js";
import { Tree } from "../tree/index.js";
import { leaveActEnvironment, sleep } from "./browser-helpers.js";
import { onCleanup } from "./cleanups.js";
import { deferred } from "./helpers.js";
import type { Deferred } from "./helpers.js";

type Action = (next: unknown) => Promise<void>;

interface Row {
  readonly name: string;
  /** The state prop, `"value"` by default. */
  readonly state?: string;
  readonly initial: unknown;
  readonly ui: (props: Record<string, unknown>, action: Action) => ReactNode;
  /** What the press on `b` asks for once the press on `a` has failed. */
  readonly next: unknown;
  /** `a` itself is pressed again. */
  readonly same?: boolean;
  /** A click by default. */
  readonly press?: (element: HTMLElement) => void;
}

const VALUES = ["a", "b"];

const rows: readonly Row[] = [
  {
    name: "CheckboxGroup",
    initial: [],
    next: ["b"],
    ui: (props, action) => (
      <CheckboxGroup.Root aria-label="G" {...props} valueChangeAction={action}>
        {VALUES.map((v) => (
          <CheckboxGroup.Item key={v} value={v} aria-label={v} data-testid={v} />
        ))}
      </CheckboxGroup.Root>
    ),
  },
  {
    name: "ToggleGroup",
    initial: [],
    next: ["b"],
    ui: (props, action) => (
      <ToggleGroup.Root aria-label="G" {...props} valueChangeAction={action}>
        {VALUES.map((v) => (
          <ToggleGroup.Item key={v} value={v} data-testid={v}>
            {v}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
    ),
  },
  {
    name: "Accordion",
    initial: [],
    next: ["b"],
    ui: (props, action) => (
      <Accordion.Root {...props} valueChangeAction={action}>
        {VALUES.map((v) => (
          <Accordion.Item key={v} value={v}>
            <Accordion.Trigger data-testid={v}>{v}</Accordion.Trigger>
            <Accordion.Panel>Panel</Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    ),
  },
  {
    name: "Listbox",
    initial: [],
    next: ["b"],
    ui: (props, action) => (
      <Listbox.Root selectionMode="multiple" {...props} valueChangeAction={action}>
        <Listbox.List aria-label="L">
          {VALUES.map((v) => (
            <Listbox.Option key={v} value={v} data-testid={v}>
              {v}
            </Listbox.Option>
          ))}
        </Listbox.List>
      </Listbox.Root>
    ),
  },
  {
    name: "MultiSelect",
    initial: [],
    next: ["b"],
    ui: (props, action) => (
      <MultiSelect.Root defaultOpen {...props} valueChangeAction={action}>
        <MultiSelect.Trigger aria-label="M" />
        <MultiSelect.Popup>
          <MultiSelect.List aria-label="M">
            {VALUES.map((v) => (
              <MultiSelect.Option key={v} value={v} data-testid={v}>
                {v}
              </MultiSelect.Option>
            ))}
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
  {
    name: "Combobox, multiple",
    initial: [],
    next: ["b"],
    ui: (props, action) => (
      <Combobox.Root selectionMode="multiple" defaultOpen {...props} valueChangeAction={action}>
        <Combobox.Input aria-label="C" />
        <Combobox.Popup>
          <Combobox.List aria-label="C">
            {VALUES.map((v) => (
              <Combobox.Option key={v} value={v} data-testid={v}>
                {v}
              </Combobox.Option>
            ))}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    name: "Grid",
    initial: [],
    next: ["b"],
    ui: (props, action) => (
      <Grid.Root selectionMode="multiple" {...props} valueChangeAction={action}>
        <Grid.Table aria-label="G">
          <Grid.Body>
            {VALUES.map((v) => (
              <Grid.Row key={v} value={v} data-testid={v}>
                <Grid.Cell>{v}</Grid.Cell>
              </Grid.Row>
            ))}
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>
    ),
  },
  {
    name: "Tree",
    initial: [],
    next: ["b"],
    ui: (props, action) => (
      <Tree.Root selectionMode="multiple" {...props} valueChangeAction={action}>
        <Tree.List aria-label="T">
          {VALUES.map((v) => (
            <Tree.Item key={v} value={v}>
              <Tree.Row data-testid={v}>{v}</Tree.Row>
            </Tree.Item>
          ))}
        </Tree.List>
      </Tree.Root>
    ),
  },
  {
    name: "Toggle",
    state: "pressed",
    initial: false,
    next: true,
    same: true,
    ui: (props, action) => (
      <Toggle data-testid="a" {...props} pressedChangeAction={action}>
        a
      </Toggle>
    ),
  },
  {
    name: "Checkbox",
    state: "checked",
    initial: false,
    next: true,
    same: true,
    ui: (props, action) => (
      <Checkbox data-testid="a" aria-label="a" {...props} checkedChangeAction={action} />
    ),
  },
  {
    name: "Popover",
    state: "open",
    initial: false,
    next: true,
    same: true,
    ui: (props, action) => (
      <Popover.Root {...props} openChangeAction={action}>
        <Popover.Trigger data-testid="a">a</Popover.Trigger>
        <Popover.Popup aria-label="P">P</Popover.Popup>
      </Popover.Root>
    ),
  },
  {
    name: "Collapsible",
    state: "open",
    initial: false,
    next: true,
    same: true,
    ui: (props, action) => (
      <Collapsible.Root {...props} openChangeAction={action}>
        <Collapsible.Trigger data-testid="a">a</Collapsible.Trigger>
        <Collapsible.Panel>P</Collapsible.Panel>
      </Collapsible.Root>
    ),
  },
  // `details.reject()`: a commit that throws keeps its number as the draft (2.4.2).
  {
    name: "NumberField",
    initial: 5,
    next: 6,
    same: true,
    ui: (props, action) => (
      <NumberField.Root
        {...props}
        valueCommitAction={(next, details) => action(next).catch(() => details.reject())}
      >
        <NumberField.Input aria-label="N" />
        <NumberField.Increment data-testid="a">+</NumberField.Increment>
      </NumberField.Root>
    ),
  },
  {
    name: "Slider",
    initial: 5,
    next: 6,
    same: true,
    // As a key press: the browser steps from the value that the input has.
    press: (thumb) => {
      const input = thumb.querySelector("input")!;
      input.stepUp();
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    ui: (props, action) => (
      <Slider.Root {...props} valueCommitAction={action}>
        <Slider.Track>
          <Slider.Thumb aria-label="S" data-testid="a" />
        </Slider.Track>
      </Slider.Root>
    ),
  },
];

/** Runs `run` in a task that is queued now: before any task that React queues from now on. */
function inNextTask(run: () => void): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      run();
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

describe.each(rows)("$name: a press in the first task after a failure", (row) => {
  it.each(["controlled", "uncontrolled"] as const)("%s", async (mode) => {
    onCleanup(leaveActEnvironment());
    const calls: { readonly next: unknown; readonly answer: Deferred<void> }[] = [];
    const state = row.state ?? "value";
    function App(): ReactNode {
      const [value, setValue] = useState(row.initial);
      const props =
        mode === "controlled"
          ? { [state]: value }
          : { [`default${state[0]!.toUpperCase()}${state.slice(1)}`]: row.initial };
      return (
        <ActionErrorProvider onError={() => {}}>
          {row.ui(props, async (next) => {
            const answer = deferred();
            calls.push({ next, answer });
            await answer.promise;
            startTransition(() => setValue(next));
          })}
        </ActionErrorProvider>
      );
    }
    render(<App />);
    await sleep(50);
    const press = row.press ?? ((element: HTMLElement) => element.click());
    press(screen.getByTestId("a"));
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    await sleep(50);
    const pressed = inNextTask(() => press(screen.getByTestId(row.same ? "a" : "b")));
    calls[0]!.answer.reject(new Error("offline"));
    await pressed;
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    calls[1]!.answer.resolve();
    expect(calls[1]!.next).toEqual(row.next);
  });
});
