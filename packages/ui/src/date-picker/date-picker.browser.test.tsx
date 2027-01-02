// DatePicker rows that need a real engine (design/components/date-picker.md 2.1, 2.2, 3): where focus goes
// at the opening and at each kind of close, by mouse and by keys; that a slow save holds neither; the
// anchor; a popup of the browser before hydration; a real submission.
import { act, render, screen } from "@testing-library/react";
import { use, useState } from "react";
import type { ReactNode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mouse, touch } from "../__tests__/browser-commands.js";
import { leaveActEnvironment, onCleanup, sleep } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { browserName } from "../__tests__/engine.js";
import { Calendar } from "../calendar/index.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { Popover } from "../popover/index.js";
import { Tabs } from "../tabs/index.js";
import { DatePicker } from "./index.js";
import type { DatePickerOpenChangeDetails, DatePickerRootSingleProps } from "./index.js";

const SAVE = 700;
const q = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.querySelector<T>(`[data-testid="${id}"]`)!;
const input = () => q<HTMLInputElement>("input");
const isOpen = () => q("popup")?.matches(":popover-open") ?? false;
const at = () => {
  const active = document.activeElement!;
  return active.getAttribute("data-testid") ?? active.getAttribute("aria-label") ?? active.tagName;
};

function Picker({
  children,
  extra,
  keepsFocus = false,
  keepMounted = false,
  ...props
}: Omit<DatePickerRootSingleProps, "children"> & {
  readonly children?: ReactNode;
  /** The app's own content in the popup, after the days. */
  readonly extra?: ReactNode;
  /** As Safari on a Mac: a press on the button moves no focus. */
  readonly keepsFocus?: boolean;
  readonly keepMounted?: boolean;
}) {
  return (
    <DatePicker.Root
      data-testid="root"
      locale="en-US"
      today="2027-01-05"
      defaultValue="2027-01-10"
      style={{ width: 300, marginTop: 20 }}
      {...props}
    >
      <DatePicker.Label>Due</DatePicker.Label>
      <DatePicker.Input data-testid="input" />
      <DatePicker.Trigger
        data-testid="trigger"
        onMouseDown={(event) => keepsFocus && event.preventDefault()}
      >
        Open
      </DatePicker.Trigger>
      <DatePicker.Popup data-testid="popup" keepMounted={keepMounted} style={{ margin: 0 }}>
        <DatePicker.Calendar>
          <Calendar.Heading data-testid="heading" />
          <Calendar.Next data-testid="next">n</Calendar.Next>
          <Calendar.Grid>{children}</Calendar.Grid>
          {extra}
        </DatePicker.Calendar>
      </DatePicker.Popup>
    </DatePicker.Root>
  );
}

/** Without `act`, whose flushes would hide what waits for a save. */
async function mount(ui: ReactNode): Promise<void> {
  onCleanup(leaveActEnvironment());
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  onCleanup(() => {
    root.unmount();
    host.remove();
  });
  root.render(ui);
  await expect.poll(() => q("trigger")).not.toBeNull();
  await sleep(50);
}

async function press(element: Element): Promise<void> {
  const box = element.getBoundingClientRect();
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
  await mouse.move(x, y);
  await mouse.down(x, y);
  await mouse.up(x, y);
}
async function tap(element: Element): Promise<void> {
  const box = element.getBoundingClientRect();
  await touch.start(box.left + box.width / 2, box.top + box.height / 2);
  await touch.end();
}
async function write(text: string): Promise<void> {
  await user.click(input());
  input().select();
  await user.keyboard(text);
}
const opened = () => expect.poll(isOpen, { timeout: SAVE }).toBe(true);
const closed = () => expect.poll(isOpen, { timeout: SAVE }).toBe(false);
const dayAt = (label: string) => document.querySelector(`td[aria-label="${label}"]`)!;
const JAN10 = "Sunday, January 10, 2027";
const JAN11 = "Monday, January 11, 2027";

const openers = {
  "a press on the Trigger": {
    by: () => press(q("trigger")),
    returns: "trigger",
    keepsFocus: false,
  },
  "a press that takes no focus, from the Input": {
    by: () => press(q("trigger")),
    returns: "input",
    keepsFocus: true,
  },
  "Alt+ArrowDown": {
    by: () => user.keyboard("{Alt>}{ArrowDown}{/Alt}"),
    returns: "input",
    keepsFocus: false,
  },
} as const;

describe("DatePicker in an engine", () => {
  describe.each(Object.entries(openers))("opened by %s", (_name, { by, returns, keepsFocus }) => {
    const ends: readonly (readonly [string, () => Promise<unknown>, string])[] = [
      ["a click", () => press(dayAt(JAN11)), "01/11/2027"],
      ["Enter", () => user.keyboard("{ArrowRight}{Enter}"), "01/11/2027"],
      ["Space", () => user.keyboard("{ArrowRight} "), "01/11/2027"],
      ["Enter on the day that is the value", () => user.keyboard("{Enter}"), "01/10/2027"],
      ["Escape", () => user.keyboard("{Escape}"), "01/10/2027"],
    ];
    it.each(ends)(
      "focus on the chosen day; %s closes without waiting for the save, and focus returns",
      async (_how, end, text) => {
        const action = vi.fn(() => sleep(SAVE));
        const onOpen = vi.fn();
        await mount(
          <Picker keepsFocus={keepsFocus} valueChangeAction={action} openChangeAction={onOpen} />,
        );
        await user.click(input());
        await by();
        await opened();
        await expect.poll(at).toBe(JAN10);
        await end();
        await closed();
        expect(at()).toBe(returns);
        expect(input().value).toBe(text);
        if (text === "01/11/2027") expect(q("root")).toHaveAttribute("data-pending");
        // The keyup of a pick by Space lands on the Trigger; the save ends.
        await sleep(SAVE + 200);
        expect(isOpen()).toBe(false);
        expect(at()).toBe(returns);
        expect(input().value).toBe(text);
        expect(action).toHaveBeenCalledTimes(text === "01/11/2027" ? 1 : 0);
        expect(onOpen).toHaveBeenCalledTimes(2);
      },
    );

    it("a typed draft: saved once, the popup opens on that day before the save ends", async () => {
      const action = vi.fn((_next: Temporal.PlainDate | null) => sleep(SAVE));
      await mount(<Picker keepsFocus={keepsFocus} valueChangeAction={action} />);
      await write("2/15/27");
      await by();
      await opened();
      await expect.poll(at).toBe("Monday, February 15, 2027");
      expect(q("root")).toHaveAttribute("data-pending");
      expect(action.mock.calls.map(([next]) => `${next}`)).toEqual(["2027-02-15"]);
      await user.keyboard("{Escape}");
      await closed();
      expect(at()).toBe(returns);
      await sleep(SAVE);
      expect(action).toHaveBeenCalledTimes(1);
    });

    it("a text that is not a date: opens on the saved day; a pick ends the text and its error", async () => {
      await mount(
        <Field.Root name="due">
          <Picker keepsFocus={keepsFocus} />
          <Field.Error data-testid="error" />
        </Field.Root>,
      );
      await write("31/2/2026");
      await by();
      await opened();
      await expect.poll(at).toBe(JAN10);
      expect(input().value).toBe("31/2/2026");
      await user.keyboard("{Enter}");
      await closed();
      await expect.poll(() => input().value).toBe("01/10/2027");
      await expect.poll(() => q("error")).toBeNull();
    });
  });

  describe.runIf(browserName === "chromium")("by touch", () => {
    afterEach(() => touch.releaseHeld());

    it("a tap opens, a tap picks: closed before the save ends, and one request", async () => {
      const action = vi.fn((_next: Temporal.PlainDate | null) => sleep(SAVE));
      await mount(<Picker valueChangeAction={action} />);
      await tap(q("trigger"));
      await opened();
      await expect.poll(at).toBe(JAN10);
      await tap(dayAt(JAN11));
      await closed();
      expect(q("root")).toHaveAttribute("data-pending");
      expect(input().value).toBe("01/11/2027");
      expect(at()).toBe("trigger");
      await sleep(SAVE + 200);
      expect(isOpen()).toBe(false);
      expect(action.mock.calls.map(([next]) => `${next}`)).toEqual(["2027-01-11"]);
    });

    it("a tap with a typed draft saves it once and opens on it; a tap outside closes", async () => {
      const action = vi.fn((_next: Temporal.PlainDate | null) => sleep(SAVE));
      await mount(<Picker valueChangeAction={action} />);
      await write("2/15/27");
      await tap(q("trigger"));
      await opened();
      await expect.poll(at).toBe("Monday, February 15, 2027");
      await touch.start(window.innerWidth - 5, window.innerHeight - 5);
      await touch.end();
      await closed();
      await sleep(SAVE);
      expect(action.mock.calls.map(([next]) => `${next}`)).toEqual(["2027-02-15"]);
    });
  });

  it("opened by a script, with the focus elsewhere: it returns to the Trigger", async () => {
    function App() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button data-testid="other" onClick={() => setTimeout(() => setOpen(true), 50)}>
            Other
          </button>
          <Picker open={open} openChangeAction={setOpen} />
        </>
      );
    }
    await mount(<App />);
    await user.click(q("other"));
    await opened();
    await expect.poll(at).toBe(JAN10);
    await user.keyboard("{Escape}");
    await closed();
    expect(at()).toBe("trigger");
  });

  it.each([true, false])(
    "keepMounted, a typed day whose save runs: no other day gets the focus (opened before: %s)",
    async (before) => {
      const action = vi.fn((_next: Temporal.PlainDate | null) => sleep(SAVE));
      await mount(<Picker keepMounted valueChangeAction={action} />);
      if (before) {
        await user.click(q("trigger"));
        await opened();
        await user.keyboard("{Escape}");
        await closed();
      }
      await write("2/15/2027");
      const focused: string[] = [];
      const note = (event: FocusEvent) => {
        const label = (event.target as Element).closest("td")?.getAttribute("aria-label");
        if (label != null) focused.push(label);
      };
      document.addEventListener("focusin", note);
      onCleanup(() => document.removeEventListener("focusin", note));
      await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
      await opened();
      await expect.poll(at).toBe("Monday, February 15, 2027");
      await sleep(SAVE + 100);
      expect(focused).toEqual(["Monday, February 15, 2027"]);
      await user.keyboard("{Enter}");
      await closed();
      expect(input().value).toBe("02/15/2027");
      expect(action).toHaveBeenCalledTimes(1);
    },
  );

  // field-form.md 2.4.1: the error of the blur comes after the click, and moves the whole picker.
  it("with the error above: one held press on the Trigger opens, and the popup follows the field", async () => {
    await mount(
      <Field.Root name="due">
        <Field.Error data-testid="error" style={{ height: 60 }} />
        <Picker />
      </Field.Root>,
    );
    await write("soon");
    const before = q("root").getBoundingClientRect().top;
    const box = q("trigger").getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    await mouse.move(x, y);
    await mouse.down(x, y);
    await sleep(80);
    expect(q("error")).toBeNull();
    await mouse.up(x, y);
    await opened();
    await expect.poll(() => q("error")?.textContent ?? "").not.toBe("");
    await expect.poll(at).toBe(JAN10);
    await sleep(100);
    expect(isOpen()).toBe(true);
    const root = q("root").getBoundingClientRect();
    expect(root.top).toBeGreaterThan(before + 50);
    expect(Math.abs(q("popup").getBoundingClientRect().top - root.bottom)).toBeLessThan(2);
  });

  describe("focus that leaves the popup closes it, and stays where the user sent it", () => {
    async function scene() {
      const onOpen = vi.fn((_next: boolean, _details: DatePickerOpenChangeDetails) => {});
      await mount(
        <>
          <button data-testid="before">Before</button>
          <Picker openChangeAction={onOpen} />
          <button data-testid="after">After</button>
        </>,
      );
      await user.click(q("trigger"));
      await opened();
      await expect.poll(at).toBe(JAN10);
      onOpen.mockClear();
      return () => onOpen.mock.calls.map(([next, d]) => [next, d.kind, d.reason, d.event?.type]);
    }
    const LEFT = [[false, "fact", "dismiss", "focusout"]];

    // The Root is the `source` of the popup: after the popup comes what is in the Root, before it what
    // is before the Root.
    it.each([
      ["{Tab}", "input"],
      ["{Shift>}{Tab}{/Shift}", "before"],
    ])("by %s", async (keys, where) => {
      const told = await scene();
      // Backwards through Calendar.Next first.
      for (let i = 0; i < 2 && isOpen(); i++) {
        await user.keyboard(keys);
        await sleep(50);
      }
      expect(isOpen()).toBe(false);
      await sleep(100);
      expect(at()).toBe(where);
      expect(told()).toEqual(LEFT);
    });

    it("by a script, on into the page", async () => {
      const told = await scene();
      q("after").focus();
      await closed();
      await sleep(50);
      expect(at()).toBe("after");
      expect(told()).toEqual(LEFT);
    });

    it("by a click into the Input, where the user then types", async () => {
      await scene();
      await user.click(input());
      await closed();
      await user.keyboard("{End}8");
      expect(at()).toBe("input");
      expect(input().value).toBe("01/10/20278");
    });

    it("not by Tab inside the popup, nor by a month that goes with the focused day", async () => {
      const told = await scene();
      q("next").focus();
      await user.keyboard("{Enter}");
      await expect.poll(() => q("heading").textContent).toBe("February 2027");
      await user.keyboard("{Tab}{PageDown}{PageDown}");
      await expect.poll(() => q("heading").textContent).toBe("April 2027");
      await sleep(100);
      expect(isOpen()).toBe(true);
      expect(q("popup").contains(document.activeElement)).toBe(true);
      (document.activeElement as HTMLElement).blur();
      await sleep(100);
      expect(isOpen()).toBe(true);
      expect(told()).toEqual([]);
    });

    it("not by a dialog opened in the popup, nor by its close", async () => {
      await mount(
        <Picker
          closeOnPick={false}
          extra={
            <Dialog.Root>
              <Dialog.Trigger data-testid="more">More</Dialog.Trigger>
              <Dialog.Popup aria-label="More" data-testid="dialog">
                <button data-testid="in-dialog">In the dialog</button>
              </Dialog.Popup>
            </Dialog.Root>
          }
        />,
      );
      await user.click(q("trigger"));
      await opened();
      await user.keyboard("{ArrowRight}{Enter}");
      expect(isOpen()).toBe(true);
      await user.click(q("more"));
      await expect.poll(at).toBe("in-dialog");
      expect(isOpen()).toBe(true);
      await user.keyboard("{Escape}");
      await expect.poll(() => q("dialog")?.matches("[open]") ?? false).toBe(false);
      await sleep(100);
      expect(isOpen()).toBe(true);
      expect(at()).toBe("more");
    });

    it("not by a window that loses the focus: the day stays the active element", async () => {
      const told = await scene();
      document.activeElement!.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      window.dispatchEvent(new FocusEvent("blur"));
      await sleep(50);
      expect(isOpen()).toBe(true);
      expect(told()).toEqual([]);
    });

    it("not while a month loads and its days replace the busy ones", async () => {
      let load = (): void => {};
      const february = new Promise<void>((resolve) => (load = resolve));
      function Loading({ month }: { month: string }) {
        if (month !== "2027-01") use(february);
        return <Calendar.Days />;
      }
      await mount(
        <Picker>
          <Calendar.Month>{({ month }) => <Loading month={month.toString()} />}</Calendar.Month>
        </Picker>,
      );
      await user.click(q("trigger"));
      await opened();
      await expect.poll(at).toBe(JAN10);
      await user.keyboard("{PageDown}");
      await expect.poll(() => q("popup").querySelector("[data-busy]")).not.toBeNull();
      load();
      await expect.poll(() => q("popup").querySelector("[data-busy]")).toBeNull();
      await expect.poll(at).toBe("Wednesday, February 10, 2027");
      expect(isOpen()).toBe(true);
    });

    // Each takes the focus of a press on plain text inside it.
    const around: Record<string, (picker: ReactNode) => ReactNode> = {
      Dialog: (picker) => (
        <Dialog.Root defaultOpen>
          <Dialog.Popup aria-label="Task">{picker}</Dialog.Popup>
        </Dialog.Root>
      ),
      Popover: (picker) => (
        <Popover.Root defaultOpen>
          <Popover.Trigger>Task</Popover.Trigger>
          <Popover.Popup aria-label="Task">{picker}</Popover.Popup>
        </Popover.Root>
      ),
      "Tabs.Panel": (picker) => (
        <Tabs.Root defaultValue="a">
          <Tabs.List aria-label="Task">
            <Tabs.Tab value="a">A</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a">{picker}</Tabs.Panel>
        </Tabs.Root>
      ),
      "<main tabindex>": (picker) => <main tabIndex={-1}>{picker}</main>,
    };
    describe.each(Object.entries(around))("in a %s", (_name, wrap) => {
      async function inside() {
        const onOpen = vi.fn();
        await mount(
          wrap(
            <Picker
              openChangeAction={onOpen}
              extra={
                <p data-testid="text" style={{ font: "20px monospace", width: 300 }}>
                  some plain text here
                </p>
              }
            />,
          ),
        );
        await user.click(q("trigger"));
        await opened();
        await expect.poll(at).toBe(JAN10);
        onOpen.mockClear();
        return onOpen;
      }

      it("not by a press on plain text: the day has the focus again", async () => {
        const onOpen = await inside();
        await user.keyboard("{ArrowRight}");
        for (const id of ["heading", "text"]) {
          await press(q(id));
          await expect.poll(at).toBe(JAN11);
        }
        await sleep(50);
        expect(isOpen()).toBe(true);
        expect(onOpen).not.toHaveBeenCalled();
      });

      it("the user can select text", async () => {
        const onOpen = await inside();
        const box = q("text").getBoundingClientRect();
        const y = box.top + box.height / 2;
        await mouse.move(box.left + 2, y);
        await mouse.down(box.left + 2, y);
        await mouse.move(box.left + 60, y);
        await mouse.move(box.left + 120, y);
        await mouse.up(box.left + 120, y);
        await sleep(50);
        // Not its text: Firefox gives "" for it in the Dialog, where the same characters are selected.
        const { anchorNode, anchorOffset, focusOffset } = getSelection()!;
        expect(q("text").contains(anchorNode)).toBe(true);
        expect([anchorOffset, focusOffset]).toEqual([0, 10]);
        expect(isOpen()).toBe(true);
        expect(onOpen).not.toHaveBeenCalled();
        // The focus is still in the popup, and an arrow key gives it to the day.
        expect(at()).toBe("popup");
        await user.keyboard("{ArrowDown}");
        expect(at()).toBe(JAN10);
        await user.keyboard("{Escape}");
        await closed();
        expect(at()).toBe("trigger");
      });
    });

    it("a press on the Trigger closes by its click, once, and does not open it again", async () => {
      const told = await scene();
      await press(q("trigger"));
      await closed();
      await sleep(100);
      expect(isOpen()).toBe(false);
      expect(at()).toBe("trigger");
      expect(told()).toEqual([[false, "request", "activate", "click"]]);
    });
  });

  it("a click outside closes it, and leaves the focus where the press puts it", async () => {
    await mount(
      <>
        <Picker />
        <button data-testid="other" style={{ position: "fixed", right: 0, bottom: 0 }}>
          Other
        </button>
      </>,
    );
    await user.click(q("trigger"));
    await opened();
    await press(q("other"));
    await closed();
    expect(at()).not.toBe("trigger");
  });

  it("the popup is below the Root, at its start", async () => {
    await mount(<Picker />);
    await user.click(q("trigger"));
    await opened();
    const [root, popup] = [q("root"), q("popup")].map((e) => e.getBoundingClientRect());
    expect(Math.abs(popup!.left - root!.left)).toBeLessThan(2);
    expect(Math.abs(popup!.top - root!.bottom)).toBeLessThan(2);
  });

  it("a month that is loading: the popup opens, and focus gets to the day when the month is there", async () => {
    let done!: () => void;
    const loaded = new Promise<void>((resolve) => void (done = resolve));
    function Days() {
      use(loaded);
      return <Calendar.Days />;
    }
    await mount(
      <Picker>
        <Calendar.Weekdays />
        <Calendar.Month>
          <Days />
        </Calendar.Month>
      </Picker>,
    );
    await user.click(q("trigger"));
    await opened();
    expect(q("popup").contains(document.activeElement)).toBe(true);
    done();
    await expect.poll(at).toBe(JAN10);
  });

  it("a submission right after the pick posts the picked day", async () => {
    const posted = vi.fn();
    await mount(
      <Form.Root action={(data: FormData) => posted(data.getAll("due"))}>
        <Field.Root name="due">
          <Picker valueChangeAction={() => sleep(SAVE)} />
        </Field.Root>
        <button data-testid="send">Send</button>
      </Form.Root>,
    );
    await user.click(q("trigger"));
    await opened();
    await user.keyboard("{ArrowRight}{Enter}");
    q("send").click();
    await expect.poll(() => posted.mock.calls, { timeout: 3 * SAVE }).toEqual([[["2027-01-11"]]]);
  });

  it("opened before hydration: it stays open, and the calendar picks after it", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    onCleanup(() => host.remove());
    const action = vi.fn((_next: Temporal.PlainDate | null) => {});
    const ui = <Picker valueChangeAction={action} />;
    host.innerHTML = renderToString(ui);
    await user.click(q("trigger"));
    expect(isOpen()).toBe(true);
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => void (root = hydrateRoot(host, ui)));
    onCleanup(() => act(() => root.unmount()));
    await expect.poll(() => dayAt(JAN11)).not.toBeNull();
    expect(isOpen()).toBe(true);
    await user.click(dayAt(JAN11));
    await expect.poll(isOpen).toBe(false);
    expect(action.mock.calls.map(([next]) => `${next}`)).toEqual(["2027-01-11"]);
    expect(screen.getByTestId<HTMLInputElement>("input").value).toBe("01/11/2027");
  });

  it("the Calendar is named by its Heading, the popup by the Label", async () => {
    render(<Picker defaultOpen />);
    await expect.poll(isOpen).toBe(true);
    expect(screen.getByRole("dialog", { name: "Due" })).toBe(q("popup"));
    expect(screen.getByRole("grid", { name: "January 2027" })).toBeVisible();
  });
});
