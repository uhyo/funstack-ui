// The second press of a double click on a pick (conventions 3.9.21, #371), with real input.
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, inject, it, vi } from "vitest";
import type { TestContext } from "vitest";
import { server, userEvent } from "vitest/browser";
import { AlertDialog } from "../../alert-dialog/index.js";
import { Calendar } from "../../calendar/index.js";
import { Combobox } from "../../combobox/index.js";
import { DatePicker } from "../../date-picker/index.js";
import { Dialog } from "../../dialog/index.js";
import { Drawer } from "../../drawer/index.js";
import { Menu } from "../../menu/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { Popover } from "../../popover/index.js";
import {
  addStyle,
  leaveActEnvironment,
  onCleanup,
  quietPeriod,
  sleep,
} from "../../__tests__/browser-helpers.js";
import { mouse, touch } from "../../__tests__/browser-commands.js";
import { deferred } from "../../__tests__/helpers.js";

const el = (id: string): HTMLElement => screen.getByTestId(id);
const isOpen = () => el("popup").matches(":popover-open, dialog[open]");

/** The events of a press that anything in the page heard, `type target`. */
let heard: string[] = [];
/** The time of the last `click` and of the last `pointerdown`, heard before the guard. */
const last = { click: 0, pointerdown: 0 };
const PRESS = ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "focusin"];

beforeEach(() => {
  leaveActEnvironment();
  // The option and what lies under it (`.under`) have the same box, far from the rest.
  const removeStyle = addStyle(`
    .under { position: fixed; left: 100px; top: 100px; width: 120px; height: 60px; }
    .aside { position: fixed; left: 400px; top: 10px; }
    .input { position: fixed; left: 400px; top: 60px; }
    .save { position: fixed; left: 10px; top: 200px; }
    .popup { position: fixed !important; inset: 90px auto auto 90px !important;
      position-area: none !important; position-try: none !important; box-sizing: border-box;
      margin: 0 !important; padding: 10px; border: 0; width: 140px !important;
      height: 80px !important; max-height: none !important; }
    .option { display: block; width: 120px; height: 60px; padding: 0; border: 0; }
    .label { display: block; height: 60px; }`);
  const onEvent = (event: Event) => (last[event.type as keyof typeof last] = event.timeStamp);
  for (const type of Object.keys(last)) window.addEventListener(type, onEvent, true);
  return () => {
    removeStyle();
    for (const type of Object.keys(last)) window.removeEventListener(type, onEvent, true);
  };
});
afterEach(async () => {
  await mouse.releaseHeld();
  if (server.browser === "chromium") await touch.releaseHeld();
});

interface PartProps {
  readonly triggerClass?: string;
  readonly transition?: string;
  readonly openChangeAction?: (open: boolean, details: { reject: () => void }) => void;
}

function MenuPart({ triggerClass = "aside", transition, openChangeAction }: PartProps) {
  return (
    <Menu.Root openChangeAction={openChangeAction}>
      <Menu.Trigger data-testid="trigger" className={triggerClass}>
        Open
      </Menu.Trigger>
      <Menu.Popup data-testid="popup" className="popup" transition={transition}>
        <Menu.Item data-testid="option" className="option" action={() => {}}>
          Pick
        </Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  );
}

function ComboboxPart({ triggerClass = "aside", transition, openChangeAction }: PartProps) {
  return (
    <Combobox.Root openChangeAction={openChangeAction}>
      <Combobox.Input aria-label="Fruit" className="input" data-testid="input" />
      <Combobox.Trigger data-testid="trigger" aria-label="Open" className={triggerClass} />
      <Combobox.Popup data-testid="popup" className="popup" transition={transition}>
        <Combobox.List>
          <Combobox.Option data-testid="option" className="option" value="apple">
            Apple
          </Combobox.Option>
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

const popupProps = { "data-testid": "popup", className: "popup", "aria-label": "Popup" } as const;
const triggerProps = { "data-testid": "trigger", className: "aside", children: "Open" } as const;
/** A day is the option. */
function DatePickerPart({ triggerClass = "aside", transition, openChangeAction }: PartProps) {
  return (
    <DatePicker.Root
      aria-label="Due"
      locale="en-US"
      today="2027-01-05"
      defaultValue="2027-01-10"
      openChangeAction={openChangeAction}
    >
      <DatePicker.Input aria-label="Due" className="input" />
      <DatePicker.Trigger data-testid="trigger" className={triggerClass} />
      <DatePicker.Popup data-testid="popup" className="popup" transition={transition}>
        <DatePicker.Calendar>
          <Calendar.Grid>
            <Calendar.Month>
              <Calendar.Days>
                {(date) => (
                  <Calendar.Day
                    date={date}
                    {...(date.toString() === "2027-01-12" && {
                      "data-testid": "option",
                      className: "under",
                    })}
                  />
                )}
              </Calendar.Days>
            </Calendar.Month>
          </Calendar.Grid>
        </DatePicker.Calendar>
      </DatePicker.Popup>
    </DatePicker.Root>
  );
}

const closeProps = { "data-testid": "option", className: "option", children: "Close" } as const;
const library = { openChangeAction: () => {} };

const center = (id: string) => {
  const { left, top, width, height } = el(id).getBoundingClientRect();
  return { x: Math.round(left + width / 2), y: Math.round(top + height / 2) };
};

/** Shows the popup and picks the option with the mouse. Returns where. */
async function pick(ui: ReactNode): Promise<{ x: number; y: number }> {
  render(ui);
  el("trigger").focus();
  el("trigger").click();
  await vi.waitFor(() => expect(isOpen()).toBe(true));
  await sleep(50);
  await vi.waitFor(() => expect(document.activeViewTransition ?? null).toBeNull());
  const at = center("option");
  expect(el("popup").contains(document.elementFromPoint(at.x, at.y))).toBe(true);
  await mouse.click(at.x, at.y);
  await vi.waitFor(() => expect(isOpen()).toBe(false));
  return at;
}

/** Hears what the page hears from now on. */
function listen(): void {
  heard = [];
  const onEvent = (event: Event) => {
    const target = event.target as HTMLElement;
    heard.push(`${event.type} ${target.dataset["testid"] ?? target.localName}`);
  };
  for (const type of PRESS) {
    document.addEventListener(type, onEvent, true);
    onCleanup(() => document.removeEventListener(type, onEvent, true));
  }
}

const focusIsBack = () =>
  document.activeElement !== document.body && document.activeElement!.checkVisibility();

/**
 * Runs `press` right after the pick. On a slow machine the press can come later than the 500 ms of
 * the rule, and the row says nothing: a failure in CI, skipped elsewhere.
 */
async function pressAgain(context: TestContext, press: () => Promise<unknown>): Promise<void> {
  const picked = last.click;
  const before = last.pointerdown;
  // The focus returns a moment after the popup is hidden. It is not of the press.
  await vi.waitFor(() => expect(focusIsBack()).toBe(true), { interval: 5 });
  listen();
  await press();
  const gap = last.pointerdown - picked;
  expect(last.pointerdown).toBeGreaterThan(before);
  if (gap <= 500) return;
  const late = `the second press came ${Math.round(gap)} ms after the pick`;
  if (inject("strictInputTiming")) throw new Error(late);
  context.skip(late);
}

const Delete = ({ action }: { action: () => void }) => (
  <button type="button" data-testid="delete" className="under" onClick={action}>
    Delete
  </button>
);

describe.each([
  ["Menu", MenuPart, "trigger"],
  ["Combobox", ComboboxPart, "input"],
  ["DatePicker", DatePickerPart, "trigger"],
] as const)("%s", (_name, Part, focused) => {
  it("the second press reaches nothing under the option, and the focus stays", async (context) => {
    const remove = vi.fn();
    const at = await pick(
      <>
        <Part />
        <Delete action={remove} />
      </>,
    );
    await vi.waitFor(() => expect(document.activeElement).toBe(el(focused)));
    await pressAgain(context, () => mouse.click(at.x, at.y));
    await quietPeriod(50, "an event of the press");
    expect(heard).toEqual([]);
    expect(remove).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(el(focused));
    // Only that one press: the third one is as always.
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
  });

  it("a press later than 500 ms reaches it", async () => {
    const remove = vi.fn();
    const at = await pick(
      <>
        <Part />
        <Delete action={remove} />
      </>,
    );
    await sleep(Math.max(0, last.click + 550 - performance.now()));
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
  });

  it("a press 10 px away reaches it", async (context) => {
    const at = await pick(
      <>
        <Part />
        <Delete action={() => {}} />
      </>,
    );
    await pressAgain(context, () => mouse.click(at.x + 10, at.y));
    expect(heard).toContain("click delete");
  });

  it("a right click reaches it", async (context) => {
    const at = await pick(
      <>
        <Part />
        <Delete action={() => {}} />
      </>,
    );
    await pressAgain(context, () => mouse.click(at.x, at.y, "right"));
    expect(heard).toContain("pointerdown delete");
  });

  it("the Trigger under the option does not open it again; a key does", async (context) => {
    const at = await pick(<Part triggerClass="under" />);
    expect(document.elementFromPoint(at.x, at.y)?.closest("[data-testid=trigger]")).not.toBeNull();
    await pressAgain(context, () => mouse.click(at.x, at.y));
    await quietPeriod(100, "the popup opens again");
    expect(heard).toEqual([]);
    expect(isOpen()).toBe(false);
    el("trigger").focus();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(isOpen()).toBe(true));
  });

  it("the Trigger under the option opens it again by a press 600 ms after the pick", async () => {
    const at = await pick(<Part triggerClass="under" />);
    await sleep(Math.max(0, last.click + 600 - performance.now()));
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(isOpen()).toBe(true));
  });

  it("with a view transition, the focus stays", async (context) => {
    addStyle("::view-transition-group(*) { animation-duration: 300ms; }");
    const at = await pick(
      <>
        <Part transition="fade" />
        <Delete action={() => {}} />
      </>,
    );
    await vi.waitFor(() => expect(document.activeElement).toBe(el(focused)));
    await pressAgain(context, () => mouse.click(at.x, at.y));
    await quietPeriod(50, "the focus moves");
    expect(heard).toEqual([]);
    expect(document.activeElement).toBe(el(focused));
  });

  it("a second press that becomes a drag ends with its release", async (context) => {
    const remove = vi.fn();
    const at = await pick(
      <>
        <Part />
        <Delete action={remove} />
      </>,
    );
    await pressAgain(context, () => mouse.flick(at, { x: at.x + 200, y: at.y + 100 }, 4));
    await sleep(20);
    expect(heard).toEqual([]);
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
  });

  it("a second press that is held longer than 500 ms", async (context) => {
    const remove = vi.fn();
    const at = await pick(
      <>
        <Part />
        <Delete action={remove} />
      </>,
    );
    await pressAgain(context, () => mouse.down(at.x, at.y));
    await sleep(700);
    // Not awaited: it waits for the `pointerup`, which the guard stops.
    void mouse.up(at.x, at.y);
    await sleep(200);
    await quietPeriod(50, "the release or the `click`");
    expect(heard).toEqual([]);
    expect(remove).not.toHaveBeenCalled();
  });

  // A DatePicker tells its close as a fact, which cannot be refused (date-picker.md 2).
  it.runIf(Part !== DatePickerPart)(
    "a close that the action refuses leaves the popup its presses",
    async (context) => {
      render(
        <Part
          openChangeAction={(open, details) => {
            if (!open) details.reject();
          }}
        />,
      );
      el("trigger").click();
      await vi.waitFor(() => expect(isOpen()).toBe(true));
      await sleep(50);
      const at = center("option");
      await mouse.click(at.x, at.y);
      await sleep(50);
      expect(isOpen()).toBe(true);
      await pressAgain(context, () => mouse.click(at.x, at.y));
      expect(heard).toContain("click option");
    },
  );

  // Real touch input exists in Chromium only.
  it.runIf(server.browser === "chromium")("the second tap of a double tap", async (context) => {
    const remove = vi.fn();
    render(
      <>
        <Part />
        <Delete action={remove} />
      </>,
    );
    el("trigger").click();
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    await sleep(50);
    const at = center("option");
    await touch.start(at.x, at.y);
    await touch.end();
    await vi.waitFor(() => expect(isOpen()).toBe(false));
    await pressAgain(context, async () => {
      await touch.start(at.x, at.y);
      await touch.end();
    });
    await quietPeriod(350, "the late `mousedown` and `click` of the tap");
    expect(heard).toEqual([]);
    expect(remove).not.toHaveBeenCalled();
    await touch.start(at.x, at.y);
    await touch.end();
    await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
  });
});

it("a MultiSelect stays open at a pick: the second press meets the option again", async () => {
  const change = vi.fn();
  render(
    <MultiSelect.Root valueChangeAction={change}>
      <MultiSelect.Trigger {...triggerProps} aria-label="Fruit" />
      <MultiSelect.Popup data-testid="popup" className="popup">
        <MultiSelect.List>
          <MultiSelect.Option data-testid="option" className="option" value="apple">
            Apple
          </MultiSelect.Option>
        </MultiSelect.List>
      </MultiSelect.Popup>
    </MultiSelect.Root>,
  );
  el("trigger").click();
  await vi.waitFor(() => expect(isOpen()).toBe(true));
  await sleep(50);
  const at = center("option");
  await mouse.click(at.x, at.y);
  await mouse.click(at.x, at.y);
  await vi.waitFor(() => expect(change).toHaveBeenCalledTimes(2));
  expect(isOpen()).toBe(true);
});

it("a Menu item that opens a dialog: its button under the pointer is not pressed", async (context) => {
  const confirm = vi.fn();
  const at = await pick(
    <Dialog.Root>
      <Menu.Root>
        <Menu.Trigger data-testid="trigger" className="aside">
          Open
        </Menu.Trigger>
        <Menu.Popup data-testid="popup" className="popup">
          <Menu.Item
            data-testid="option"
            className="option"
            action={() => (el("dialog") as HTMLDialogElement).showModal()}
          >
            Delete…
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
      <Dialog.Popup data-testid="dialog" aria-label="Sure?">
        <button type="button" data-testid="confirm" className="under" onClick={confirm}>
          Delete
        </button>
      </Dialog.Popup>
    </Dialog.Root>,
  );
  expect(document.elementFromPoint(at.x, at.y)).toBe(el("confirm"));
  await pressAgain(context, () => mouse.click(at.x, at.y));
  await quietPeriod(50, "a press in the dialog");
  expect(heard).toEqual([]);
  expect(confirm).not.toHaveBeenCalled();
});

/** `option` is the button that closes the popup, over the Delete button of the page. */
const closes: readonly [string, ReactNode][] = [
  ...(["library", "JS-free"] as const).flatMap((mode): [string, ReactNode][] => {
    const root = mode === "library" ? library : {};
    return [
      [
        `Dialog.Close, ${mode}`,
        <Dialog.Root {...root}>
          <Dialog.Trigger {...triggerProps} />
          <Dialog.Popup {...popupProps}>
            <Dialog.Close {...closeProps} />
          </Dialog.Popup>
        </Dialog.Root>,
      ],
      [
        `Popover.Close, ${mode}`,
        <Popover.Root {...root}>
          <Popover.Trigger {...triggerProps} />
          <Popover.Popup {...popupProps}>
            <Popover.Close {...closeProps} />
          </Popover.Popup>
        </Popover.Root>,
      ],
      [
        `a <form method="dialog">, ${mode}`,
        <Dialog.Root {...root}>
          <Dialog.Trigger {...triggerProps} />
          <Dialog.Popup {...popupProps}>
            <form method="dialog">
              <button {...closeProps} />
            </form>
          </Dialog.Popup>
        </Dialog.Root>,
      ],
    ];
  }),
  [
    "Dialog.Close with an async action",
    <Dialog.Root {...library}>
      <Dialog.Trigger {...triggerProps} />
      <Dialog.Popup {...popupProps}>
        <Dialog.Close {...closeProps} action={() => sleep(30)} />
      </Dialog.Popup>
    </Dialog.Root>,
  ],
  [
    "Drawer.Close",
    <Drawer.Root {...library}>
      <Drawer.Trigger {...triggerProps} />
      <Drawer.Popup {...popupProps}>
        <Drawer.Close {...closeProps} />
      </Drawer.Popup>
    </Drawer.Root>,
  ],
  ...(["Cancel", "Action"] as const).map((part): [string, ReactNode] => {
    const Button = AlertDialog[part];
    return [
      `AlertDialog.${part}`,
      <AlertDialog.Root {...library}>
        <AlertDialog.Trigger {...triggerProps} />
        <AlertDialog.Popup {...popupProps}>
          <Button {...closeProps} />
        </AlertDialog.Popup>
      </AlertDialog.Root>,
    ];
  }),
];

/** Another element while pending, as a spinner is. It fills the button. */
const label = ({ pending }: { pending: boolean }) =>
  pending ? (
    <i key="busy" className="label" />
  ) : (
    <b key="idle" data-testid="idle" className="label" />
  );
const SubmitLabel = () => label(useFormStatus());
const labelProps = { ...closeProps, "aria-label": "Close", children: label } as const;

const changing: readonly [string, (action: () => Promise<void>) => ReactNode][] = [
  [
    "a Dialog.Close",
    (action) => (
      <Dialog.Root {...library}>
        <Dialog.Trigger {...triggerProps} />
        <Dialog.Popup {...popupProps}>
          <Dialog.Close {...labelProps} action={action} />
        </Dialog.Popup>
      </Dialog.Root>
    ),
  ],
  [
    "a Popover.Close",
    (action) => (
      <Popover.Root {...library}>
        <Popover.Trigger {...triggerProps} />
        <Popover.Popup {...popupProps}>
          <Popover.Close {...labelProps} action={action} />
        </Popover.Popup>
      </Popover.Root>
    ),
  ],
  [
    "an AlertDialog.Action",
    (action) => (
      <AlertDialog.Root {...library}>
        <AlertDialog.Trigger {...triggerProps} />
        <AlertDialog.Popup {...popupProps}>
          <AlertDialog.Action {...labelProps} action={action} />
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  ],
  [
    "the submit button of a Dialog.Form",
    (action) => (
      <Dialog.Root {...library}>
        <Dialog.Trigger {...triggerProps} />
        <Dialog.Popup {...popupProps}>
          <Dialog.Form action={action}>
            <button {...closeProps} aria-label="Save">
              <SubmitLabel />
            </button>
          </Dialog.Form>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  ],
];

describe("a button that closes its popup", () => {
  it.for(closes)("%s: the second press reaches nothing", async ([, part], context) => {
    const remove = vi.fn();
    const at = await pick(
      <>
        {part}
        <Delete action={remove} />
      </>,
    );
    await pressAgain(context, () => mouse.click(at.x, at.y));
    await quietPeriod(50, "an event of the press");
    expect(heard).toEqual([]);
    expect(remove).not.toHaveBeenCalled();
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
  });

  const form = (ms: number, remove: () => void) => (
    <>
      <Dialog.Root {...library}>
        <Dialog.Trigger {...triggerProps} />
        <Dialog.Popup {...popupProps}>
          <Dialog.Form action={() => sleep(ms)}>
            <button {...closeProps} />
          </Dialog.Form>
        </Dialog.Popup>
      </Dialog.Root>
      <Delete action={remove} />
    </>
  );

  it("a Dialog.Form that closes within the time", async (context) => {
    const remove = vi.fn();
    const at = await pick(form(100, remove));
    await pressAgain(context, () => mouse.click(at.x, at.y));
    await quietPeriod(50, "an event of the press");
    expect(heard).toEqual([]);
    expect(remove).not.toHaveBeenCalled();
  });

  it("a Dialog.Form that closes later: the next press is the user's", async () => {
    const remove = vi.fn();
    const at = await pick(form(600, remove));
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
  });

  // The clicked element has left the popup by the time of the close.
  it.for(changing)("%s whose label changes while pending", async ([, part], context) => {
    const remove = vi.fn();
    const work = deferred();
    render(
      <>
        {part(() => work.promise)}
        <Delete action={remove} />
      </>,
    );
    el("trigger").click();
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    await sleep(50);
    const at = center("option");
    const clicked = document.elementFromPoint(at.x, at.y)!;
    expect(clicked).toBe(el("idle"));
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(clicked.isConnected).toBe(false));
    expect(isOpen()).toBe(true);
    work.resolve();
    await vi.waitFor(() => expect(isOpen()).toBe(false));
    await pressAgain(context, () => mouse.click(at.x, at.y));
    await quietPeriod(50, "an event of the press");
    expect(heard).toEqual([]);
    expect(remove).not.toHaveBeenCalled();
  });

  it("a Dialog.Close in a popover that has left the dialog", async (context) => {
    const remove = vi.fn();
    const work = deferred();
    render(
      <>
        <Dialog.Root {...library}>
          <Dialog.Trigger data-testid="open">Edit</Dialog.Trigger>
          <Dialog.Popup data-testid="dialog" aria-label="Edit">
            <Popover.Root {...library}>
              <Popover.Trigger {...triggerProps} />
              <Popover.Popup {...popupProps}>
                <Dialog.Close {...closeProps} action={() => work.promise} />
              </Popover.Popup>
            </Popover.Root>
          </Dialog.Popup>
        </Dialog.Root>
        <Delete action={remove} />
      </>,
    );
    const dialog = el("dialog") as HTMLDialogElement;
    el("open").click();
    await vi.waitFor(() => expect(dialog.open).toBe(true));
    el("trigger").click();
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    await sleep(50);
    const at = center("option");
    const clicked = el("option");
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(clicked).toHaveAttribute("data-pending"));
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(clicked.isConnected).toBe(false));
    expect(dialog.open).toBe(true);
    work.resolve();
    await vi.waitFor(() => expect(dialog.open).toBe(false));
    await pressAgain(context, () => mouse.click(at.x, at.y));
    await quietPeriod(50, "an event of the press");
    expect(heard).toEqual([]);
    expect(remove).not.toHaveBeenCalled();
  });

  it("a dialog that closes late does not end the wait of a newer click", async (context) => {
    const remove = vi.fn();
    const work = deferred();
    render(
      <>
        <Dialog.Root {...library}>
          <Dialog.Trigger data-testid="open">Edit</Dialog.Trigger>
          <Dialog.Popup data-testid="dialog" aria-label="Edit">
            <Popover.Root {...library}>
              <Popover.Trigger {...triggerProps} />
              {/* Kept: the clicked Save is still in the dialog when that closes. */}
              <Popover.Popup {...popupProps} keepMounted>
                <Popover.Close {...closeProps} />
                <Dialog.Close data-testid="save" className="save" action={() => work.promise}>
                  Save
                </Dialog.Close>
              </Popover.Popup>
            </Popover.Root>
          </Dialog.Popup>
        </Dialog.Root>
        <Delete action={remove} />
      </>,
    );
    const dialog = el("dialog") as HTMLDialogElement;
    el("open").click();
    await vi.waitFor(() => expect(dialog.open).toBe(true));
    el("trigger").click();
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    await sleep(50);
    const [save, at] = [center("save"), center("option")];
    expect(document.elementFromPoint(save.x, save.y)).toBe(el("save"));
    await mouse.click(save.x, save.y);
    await vi.waitFor(() => expect(el("save")).toHaveAttribute("data-pending"));
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(isOpen()).toBe(false));
    expect(dialog.open).toBe(true);
    work.resolve();
    await vi.waitFor(() => expect(dialog.open).toBe(false));
    await pressAgain(context, () => mouse.click(at.x, at.y));
    await quietPeriod(50, "an event of the press");
    expect(heard).toEqual([]);
    expect(remove).not.toHaveBeenCalled();
  });

  it.each(["library", "JS-free"] as const)("closed by a key, %s: a press there", async (mode) => {
    const remove = vi.fn();
    render(
      <>
        {closes.find(([name]) => name === `Dialog.Close, ${mode}`)![1]}
        <Delete action={remove} />
      </>,
    );
    el("trigger").click();
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    const at = center("option");
    el("option").focus();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(isOpen()).toBe(false));
    await mouse.click(at.x, at.y);
    await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
  });
});
