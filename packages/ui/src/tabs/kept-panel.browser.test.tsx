// What a part keeps while its Tabs.Panel is hidden (tabs.md 5.8). A real `display: none`, real input.
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { centre, mouse } from "../__tests__/browser-commands.js";
import { leaveActEnvironment, sleep, spyViewTransitions } from "../__tests__/browser-helpers.js";
import { StrictStyleSweep } from "../__tests__/strict-style-sweep.js";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Combobox } from "../combobox/index.js";
import { Field } from "../field/index.js";
import { Grid } from "../grid/index.js";
import { Listbox } from "../listbox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NumberField } from "../number-field/index.js";
import { OTPField } from "../otp-field/index.js";
import { RadioGroup } from "../radio-group/index.js";
import { Select } from "../select/index.js";
import { Slider } from "../slider/index.js";
import { TextField } from "../text-field/index.js";
import { createToastManager, Toast } from "../toast/index.js";
import { ToggleGroup } from "../toggle-group/index.js";
import { Tree } from "../tree/index.js";
import { Tabs } from "./index.js";
import { byKind } from "../__tests__/by-kind.js";

let select!: (value: string) => void;
/** The Tabs is in a form, and hides its panels the plain way (design 5.4). */
let inForm = false;
beforeEach(() => void (inForm = false));
function App({ children }: { children: ReactNode }) {
  const [value, setValue] = useState("a");
  select = setValue;
  const tabs = (
    <Tabs.Root value={value} valueChangeAction={(next) => setValue(next)}>
      <Tabs.List aria-label="t">
        <Tabs.Tab value="a">A</Tabs.Tab>
        <Tabs.Tab value="b">B</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="a" data-testid="panel">
        {children}
      </Tabs.Panel>
      <Tabs.Panel value="b">b</Tabs.Panel>
    </Tabs.Root>
  );
  return (
    <>
      <button data-testid="outside">outside</button>
      {inForm ? <form>{tabs}</form> : tabs}
    </>
  );
}
const panel = () => screen.getByTestId("panel");
const el = <E extends HTMLElement = HTMLInputElement>(id: string) =>
  document.querySelector<E>(`[data-testid="${id}"]`)!;
const away = async () => {
  select("b");
  await expect.poll(() => panel().checkVisibility()).toBe(false);
  await sleep(60);
};
const back = async () => {
  select("a");
  await expect.poll(() => panel().checkVisibility()).toBe(true);
  await sleep(60);
};

let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  leaveActEnvironment();
  errors = vi.spyOn(console, "error");
});
/** The Panel's elements, with their attributes in one order and what the DOM alone holds. */
const look = () =>
  [panel(), ...panel().querySelectorAll("*")]
    .map((node) => {
      const attributes = [...node.attributes]
        .filter(({ name, value }) => name !== "style" || value !== "")
        .map(({ name, value }) => `${name}="${value}"`)
        .sort();
      const { value, checked } = node as HTMLInputElement;
      return `${node.tagName} ${attributes.join(" ")} | ${value} ${checked}`;
    })
    .join("\n");

const OPTIONS = ["1", "2", "3"];
const parts: Record<string, [ReactNode, () => Promise<void>]> = {
  sweep: [
    <StrictStyleSweep />,
    // The menu it opens at the mount: a popup does not come back open (nested-popups.md 8).
    async () => {
      await userEvent.keyboard("{Escape}");
      await expect.poll(() => document.querySelector(":popover-open")).toBeNull();
    },
  ],
  controls: [
    <>
      <Checkbox aria-label="c" data-testid="c" />
      <CheckboxGroup.Root aria-label="g" defaultValue={["1"]}>
        <CheckboxGroup.Parent aria-label="all" values={OPTIONS} />
        {OPTIONS.map((o) => (
          <CheckboxGroup.Item key={o} value={o} aria-label={o} data-testid={`g${o}`} />
        ))}
      </CheckboxGroup.Root>
      <RadioGroup.Root aria-label="r">
        {OPTIONS.map((o) => (
          <RadioGroup.Item key={o} value={o} aria-label={o} data-testid={`r${o}`} />
        ))}
      </RadioGroup.Root>
      <Select.Root aria-label="s" data-testid="s">
        {OPTIONS.map((o) => (
          <Select.Option key={o} value={o}>
            {o}
          </Select.Option>
        ))}
      </Select.Root>
      <ToggleGroup.Root aria-label="tg">
        {OPTIONS.map((o) => (
          <ToggleGroup.Item key={o} value={o} data-testid={`t${o}`}>
            {o}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
    </>,
    async () => {
      for (const id of ["c", "g2", "r2", "t3"]) await userEvent.click(el(id));
      await userEvent.selectOptions(el("s"), "3");
    },
  ],
  listbox: [
    <Listbox.Root>
      <Listbox.Label>l</Listbox.Label>
      <Listbox.List data-testid="l">
        {OPTIONS.map((o) => (
          <Listbox.Option key={o} value={o} data-testid={`l${o}`}>
            {o}
          </Listbox.Option>
        ))}
      </Listbox.List>
    </Listbox.Root>,
    async () => {
      await userEvent.click(el("l1"));
      await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    },
  ],
  tree: [
    <Tree.Root selectionMode="single" defaultOpen={["1"]}>
      <Tree.List aria-label="tree">
        {OPTIONS.map((o) => (
          <Tree.Item key={o} value={o} branch>
            <Tree.Row data-testid={`tr${o}`}>{o}</Tree.Row>
            <Tree.Group>
              <Tree.Item value={`${o}x`}>
                <Tree.Row data-testid={`tr${o}x`}>{o}x</Tree.Row>
              </Tree.Item>
            </Tree.Group>
          </Tree.Item>
        ))}
      </Tree.List>
    </Tree.Root>,
    async () => {
      await userEvent.click(el("tr1x"));
    },
  ],
  grid: [
    <Grid.Root selectionMode="multiple">
      <Grid.Table aria-label="grid">
        <Grid.Body>
          {OPTIONS.map((o) => (
            <Grid.Row key={o} value={o}>
              <Grid.Cell data-testid={`g${o}`}>{o}</Grid.Cell>
              <Grid.Cell data-testid={`h${o}`}>{o}</Grid.Cell>
            </Grid.Row>
          ))}
        </Grid.Body>
      </Grid.Table>
    </Grid.Root>,
    async () => {
      await userEvent.click(el("g1"));
      await userEvent.keyboard("{ArrowDown}{ArrowRight}");
    },
  ],
  fields: [
    <>
      <Field.Root name="t">
        <Field.Label>t</Field.Label>
        <TextField data-testid="t" pattern="a*" />
        <Field.Error />
      </Field.Root>
      <Field.Root name="n">
        <Field.Label>n</Field.Label>
        <NumberField.Root max={5}>
          <NumberField.Input data-testid="n" />
        </NumberField.Root>
        <Field.Error />
      </Field.Root>
      <OTPField.Root length={3}>
        <OTPField.Input aria-label="o" data-testid="o" />
        {[0, 1, 2].map((i) => (
          <OTPField.Slot key={i} index={i} />
        ))}
      </OTPField.Root>
      <Combobox.Root selectionMode="multiple" allowCustomValue>
        <Combobox.Chips>
          {({ value }) =>
            value.map((v) => (
              <Combobox.Chip key={v} value={v}>
                {v}
              </Combobox.Chip>
            ))
          }
        </Combobox.Chips>
        <Combobox.Input aria-label="cb" data-testid="cb" />
        <Combobox.Popup>
          <Combobox.List aria-label="cbl">
            {OPTIONS.map((o) => (
              <Combobox.Option key={o} value={o}>
                {o}
              </Combobox.Option>
            ))}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
      <MultiSelect.Root>
        <MultiSelect.Trigger aria-label="ms" data-testid="ms">
          <MultiSelect.Value />
        </MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List aria-label="msl">
            {OPTIONS.map((o) => (
              <MultiSelect.Option key={o} value={o}>
                {o}
              </MultiSelect.Option>
            ))}
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    </>,
    async () => {
      await userEvent.type(el("t"), "bbb{Enter}");
      await userEvent.type(el("n"), "9{Enter}");
      await userEvent.type(el("o"), "12");
      await userEvent.type(el("cb"), "zz{Enter}q");
      await userEvent.click(el("ms"));
      await userEvent.keyboard("{ArrowDown}{Enter}");
      await userEvent.keyboard("{Escape}");
    },
  ],
};

const calls: string[] = [];
const say = (name: string) => (value: unknown) => void calls.push(`${name} ${String(value)}`);
beforeEach(() => void (calls.length = 0));
afterEach(() => mouse.releaseHeld());

describe.each([false, true])("a part comes back as it was left (in a form: %s)", (form) => {
  beforeEach(() => void (inForm = form));
  it.each(Object.keys(parts))("%s: values, active item and tab stops", async (name) => {
    const [ui, act] = parts[name]!;
    render(<App>{ui}</App>);
    await sleep(100);
    await act();
    el("outside").focus();
    await sleep(100);
    const before = look();
    await away();
    await back();
    expect(look()).toBe(before);
    expect(errors.mock.calls.map((call: unknown[]) => call[0])).toEqual([]);
  });
});

describe.each([false, true])(
  "a gesture open at the switch ends on its last value (in a form: %s)",
  (form) => {
    beforeEach(() => void (inForm = form));
    const range = () => panel().querySelector<HTMLInputElement>("input[type=range]")!;
    const slider = (
      <Slider.Root
        defaultValue={50}
        valueChangeAction={say("step")}
        valueCommitAction={say("commit")}
        data-testid="slider"
      >
        <Slider.Track
          data-testid="track"
          style={{ width: 200, height: 20, position: "relative", margin: 20 }}
        >
          <Slider.Thumb aria-label="Volume" />
        </Slider.Track>
      </Slider.Root>
    );
    const drag = async () => {
      const at = centre(el("track"));
      await mouse.down(at.x, at.y);
      await mouse.move(at.x + 30, at.y);
      await expect.poll(() => range().value).toBe("65");
      expect(el("slider")).toHaveAttribute("data-dragging");
    };

    it("a Slider drag: one commit, and the late release changes nothing", async () => {
      render(<App>{slider}</App>);
      await drag();
      await away();
      // With its effects running, at the next event (internal-hooks.md 3.8 rule 13).
      if (form) await mouse.move(5, 5);
      expect(calls).toEqual(["step 65", "commit 65"]);
      expect(el("slider")).not.toHaveAttribute("data-dragging");
      await mouse.up(5, 5);
      await back();
      expect(range().value).toBe("65");
      expect(calls).toEqual(["step 65", "commit 65"]);
      // The next drag works.
      const at = centre(el("track"));
      await mouse.down(at.x - 30, at.y);
      await mouse.up(at.x - 30, at.y);
      await expect.poll(() => calls.at(-1)).toBe("commit 35");
    });

    it("a Slider drag on a value `validate` refuses: not saved, and told on return", async () => {
      render(
        <App>
          <Field.Root name="v" validate={(value) => (Number(value) > 60 ? "Too loud" : null)}>
            {slider}
            <Field.Error data-testid="error" />
          </Field.Root>
        </App>,
      );
      await drag();
      await away();
      if (form) await mouse.move(5, 5);
      await back();
      expect(calls).toEqual(["step 65"]);
      expect(range().value).toBe("65");
      expect(el("slider")).toHaveAttribute("data-unsaved");
      // In a form the effects ran on, so the press still holds the error (field-form.md 2.4.1).
      await mouse.up(5, 5);
      await expect.poll(() => screen.queryByTestId("error")?.textContent).toBe("Too loud");
      expect(calls).toEqual(["step 65"]);
    });

    it("a held step button of a NumberField: one commit, no more steps", async () => {
      render(
        <App>
          <NumberField.Root
            defaultValue={5}
            valueChangeAction={say("step")}
            valueCommitAction={say("commit")}
          >
            <NumberField.Input aria-label="n" data-testid="n" />
            <NumberField.Increment data-testid="inc">+</NumberField.Increment>
          </NumberField.Root>
        </App>,
      );
      const at = centre(el("inc"));
      await mouse.down(at.x, at.y);
      await expect.poll(() => calls.length).toBeGreaterThan(1);
      await away();
      await expect.poll(() => calls.at(-1)).toMatch(/^commit/);
      const ended = [...calls];
      expect(ended.at(-1)).toBe(ended.at(-2)!.replace("step", "commit"));
      await sleep(500);
      await mouse.up(5, 5);
      await back();
      expect(calls).toEqual(ended);
      expect(el("n").value).toBe(ended.at(-1)!.slice("commit ".length));
      const next = centre(el("inc"));
      await mouse.click(next.x, next.y);
      await expect.poll(() => calls.length).toBe(ended.length + 2);
    });

    it("typed text with the focus in it is saved by the blur, as on any other way out", async () => {
      render(
        <App>
          <TextField aria-label="t" data-testid="t" valueCommitAction={say("text")} />
          <NumberField.Root valueCommitAction={say("number")}>
            <NumberField.Input aria-label="n" data-testid="n" />
          </NumberField.Root>
        </App>,
      );
      await userEvent.fill(el("t"), "typed");
      await away();
      await expect.poll(() => calls).toEqual(["text typed"]);
      await back();
      expect(el("t").value).toBe("typed");
      await userEvent.fill(el("n"), "8");
      await away();
      await expect.poll(() => calls).toEqual(["text typed", "number 8"]);
    });
  },
);

describe.each([false, true])("what was open (in a form: %s)", (form) => {
  beforeEach(() => void (inForm = form));
  it("a Combobox keeps the typed text and comes back closed", async () => {
    render(
      <App>
        <Combobox.Root
          valueChangeAction={say("value")}
          openChangeAction={byKind(undefined, say("open"))}
        >
          <Combobox.Input aria-label="cb" data-testid="cb" />
          <Combobox.Popup>
            <Combobox.List aria-label="cbl">
              {OPTIONS.map((o) => (
                <Combobox.Option key={o} value={o}>
                  {o}
                </Combobox.Option>
              ))}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
      </App>,
    );
    await userEvent.type(el("cb"), "2");
    await expect.poll(() => document.querySelector(":popover-open")).not.toBeNull();
    await away();
    await back();
    expect(document.querySelector(":popover-open")).toBeNull();
    // In a form its effects run, so the blur ends the search as on screen.
    expect(el("cb").value).toBe(form ? "" : "2");
    expect(el("cb")).toHaveAttribute("aria-expanded", "false");
    expect(el("cb")).not.toHaveAttribute("aria-activedescendant");
    await userEvent.click(el("cb"));
    await userEvent.keyboard("{ArrowDown}");
    await expect.poll(() => document.querySelector(":popover-open")).not.toBeNull();
  });

  it("an OTPField shows no active slot on return", async () => {
    render(
      <App>
        <OTPField.Root length={3} data-testid="otp">
          <OTPField.Input aria-label="o" data-testid="o" />
          {[0, 1, 2].map((i) => (
            <OTPField.Slot key={i} index={i} />
          ))}
        </OTPField.Root>
      </App>,
    );
    await userEvent.type(el("o"), "12");
    await expect.poll(() => el("otp").querySelector("[data-active]")).not.toBeNull();
    await away();
    await back();
    expect(el("o").value).toBe("12");
    expect(el("otp").querySelector("[data-active]")).toBeNull();
  });
});

describe("what was waiting", () => {
  it.each(["the pointer over it", "the focus in it"])(
    "a toast paused by %s: it waits while hidden, and its time runs on return",
    async (how) => {
      const manager = createToastManager();
      render(
        <App>
          <Toast.Viewport manager={manager} data-testid="viewport">
            {({ toasts }) =>
              toasts.map((toast) => (
                <Toast.Root key={toast.id} toast={toast} data-testid="toast">
                  <Toast.Title />
                </Toast.Root>
              ))
            }
          </Toast.Viewport>
        </App>,
      );
      manager.add({ title: "Saved", duration: 600 });
      await expect.poll(() => el("toast")).not.toBeNull();
      if (how === "the pointer over it") {
        const at = centre(el("toast"));
        await mouse.move(at.x, at.y);
      } else el("toast").focus();
      await expect.poll(() => el("viewport")).toHaveAttribute("data-paused");
      await away();
      await mouse.move(1, 1);
      await sleep(700);
      await back();
      expect(el("toast")).toHaveTextContent("Saved");
      expect(el("viewport")).not.toHaveAttribute("data-paused");
      await expect.poll(() => el("toast"), { timeout: 3000 }).toBeNull();
    },
  );
});

describe("view transitions", () => {
  const tabs = (
    <Tabs.Root defaultValue="a">
      <Tabs.List aria-label="t">
        <Tabs.Tab value="a">A</Tabs.Tab>
        <Tabs.Tab value="b">B</Tabs.Tab>
      </Tabs.List>
      {["a", "b"].map((value) => (
        <Tabs.Panel key={value} value={value} transition="auto" data-testid={`panel-${value}`}>
          <input name={value} defaultValue="0" data-testid={`in-${value}`} />
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
  const form = <form data-testid="form">{tabs}</form>;
  const shown = (value: string) => el(`panel-${value}`)?.checkVisibility() ?? false;

  /** The pseudo-elements that animate, without the page's own. */
  const animated = () =>
    document
      .getAnimations()
      .map(({ effect }) => (effect as KeyframeEffect).pseudoElement ?? "")
      .filter((pseudo) => pseudo.startsWith("::view-transition") && !pseudo.includes("(root)"))
      .join(" ");

  it.each([true, false])(
    "a switch back to a kept panel starts one, as the first visit does (in a form: %s)",
    async (inForm) => {
      const vt = spyViewTransitions();
      render(inForm ? form : tabs);
      for (const [at, name] of ["B", "A", "B"].entries()) {
        await userEvent.click(screen.getByRole("tab", { name }));
        await expect.poll(() => shown(name.toLowerCase())).toBe(true);
        expect(vt.transitions).toHaveLength(at + 1);
        await vt.transitions[at]!.ready;
        // The panel that goes, and the one that comes.
        expect(animated()).toContain("::view-transition-old(");
        expect(animated()).toContain("::view-transition-new(");
        await vt.transitions[at]!.finished;
      }
      expect(errors.mock.calls.map((call: unknown[]) => call[0])).toEqual([]);
    },
  );

  it.each(["being prepared", "running"])(
    "a reset while one is %s: the hidden panel is at its default",
    async (when) => {
      const element = () => el<HTMLFormElement>("form");
      let posted: unknown = null;
      const reset = async () => {
        element().reset();
        await Promise.resolve();
        await Promise.resolve();
        posted = [...new FormData(element())];
      };
      const vt = spyViewTransitions();
      render(form);
      await userEvent.fill(el("in-a"), "9");
      screen.getByRole("tab", { name: "B" }).click();
      await expect.poll(() => vt.calls()).toBe(1);
      if (when === "running") await vt.transitions[0]!.ready;
      else await vt.transitions[0]!.updateCallbackDone;
      await reset();
      expect(posted).toEqual([
        ["a", "0"],
        ["b", "0"],
      ]);
      await vt.transitions[0]!.finished.catch(() => {});
      expect(errors.mock.calls.map((call: unknown[]) => call[0])).toEqual([]);
    },
  );
});
