// Conventions 2.3, "A request that is not answered yet": a controlled owner's action is called in
// the event while a save is pending, returns no promise, and sets the state in a transition (a
// router, `startTransition`, a `useActionState` dispatch). React holds that update until the save
// ends; the control must show what was asked for meanwhile, and the next request must build on it.
// The saves are real pending actions, not a raised count: only then does React hold anything.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, useActionState, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deferred, flushTasks } from "../../__tests__/helpers.js";
import { ActionErrorProvider } from "../../action-error/index.js";
import { Button } from "../../button/index.js";
import { CheckboxGroup } from "../../checkbox-group/index.js";
import { Dialog } from "../../dialog/index.js";
import { Menu } from "../../menu/index.js";
import { Menubar } from "../../menubar/index.js";
import { Popover } from "../../popover/index.js";
import { Slider } from "../../slider/index.js";
import { Tabs } from "../../tabs/index.js";
import { Toggle } from "../../toggle/index.js";
import type { ActionDetails } from "../types.js";
import { isActionPending } from "./pending-actions.js";
import { useControllableAction } from "./use-controllable-action.js";
import type { ControllableAction } from "./use-controllable-action.js";
import { byKind } from "../../__tests__/by-kind.js";

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
});

const parents = ["setState", "startTransition", "useActionState"] as const;
type Parent = (typeof parents)[number];

/** The parent's state, and the function its action calls with the new value. */
function useParent<T>(parent: Parent, initial: T): [T, (next: T) => void] {
  const [state, setState] = useState(initial);
  const [queued, dispatch] = useActionState(async (_: Awaited<T>, next: T) => {
    await Promise.resolve();
    return next as Awaited<T>;
  }, initial as Awaited<T>);
  if (parent === "useActionState") {
    return [queued as T, (next) => startTransition(() => dispatch(next))];
  }
  if (parent === "startTransition") return [state, (next) => startTransition(() => setState(next))];
  return [state, setState];
}

interface Scene {
  readonly ui: (props: { parent: Parent; called: (next: unknown) => void }) => ReactNode;
  /** What the control shows. */
  readonly shown: () => unknown;
  readonly pending: () => boolean;
  /** Each step: a click, what is asked for, what shows then. */
  readonly steps: readonly {
    readonly name: string;
    readonly asks: unknown;
    readonly shows: unknown;
  }[];
}

const button = (name: string) => screen.getByRole("button", { name, hidden: true });
const has = (element: Element, attribute: string) => element.hasAttribute(attribute);

const scenes: Record<string, Scene> = {
  Toggle: {
    ui: function ToggleScene({ parent, called }) {
      const [pressed, set] = useParent(parent, false);
      return (
        <Toggle pressed={pressed} pressedChangeAction={(next) => (called(next), set(next))}>
          Bold
        </Toggle>
      );
    },
    shown: () => button("Bold").getAttribute("aria-pressed") === "true",
    pending: () => has(button("Bold"), "data-pending"),
    steps: [
      { name: "Bold", asks: true, shows: true },
      { name: "Bold", asks: false, shows: false },
    ],
  },
  Tabs: {
    ui: function TabsScene({ parent, called }) {
      const [tab, set] = useParent<string | null>(parent, "A");
      return (
        <Tabs.Root value={tab} valueChangeAction={(next) => (called(next), set(next))}>
          <Tabs.List aria-label="T">
            {["A", "B", "C"].map((name) => (
              <Tabs.Tab key={name} value={name}>
                {name}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          {["A", "B", "C"].map((name) => (
            <Tabs.Panel key={name} value={name}>
              Panel {name}
            </Tabs.Panel>
          ))}
        </Tabs.Root>
      );
    },
    shown: () => screen.getByRole("tab", { selected: true }).textContent,
    pending: () => has(screen.getByRole("tab", { selected: true }), "data-pending"),
    steps: [
      { name: "C", asks: "C", shows: "C" },
      { name: "B", asks: "B", shows: "B" },
    ],
  },
  CheckboxGroup: {
    ui: function GroupScene({ parent, called }) {
      const [value, set] = useParent<string[]>(parent, []);
      return (
        <CheckboxGroup.Root
          aria-label="G"
          value={value}
          valueChangeAction={(next) => (called(next), set(next))}
        >
          <CheckboxGroup.Item value="x" aria-label="X" />
          <CheckboxGroup.Item value="y" aria-label="Y" />
        </CheckboxGroup.Root>
      );
    },
    shown: () =>
      screen
        .getAllByRole<HTMLInputElement>("checkbox")
        .filter((box) => box.checked)
        .map((box) => box.value),
    pending: () => has(screen.getByRole("group"), "data-pending"),
    steps: [
      { name: "X", asks: ["x"], shows: ["x"] },
      { name: "Y", asks: ["x", "y"], shows: ["x", "y"] },
      { name: "X", asks: ["y"], shows: ["y"] },
    ],
  },
  Dialog: {
    ui: function DialogScene({ parent, called }) {
      const [open, set] = useParent(parent, false);
      return (
        <Dialog.Root
          open={open}

          openChangeAction={byKind((next) => (called(next), set(next)), set)}
          modal={false}
        >
          <Dialog.Trigger>Edit</Dialog.Trigger>
          <Dialog.Popup>
            <Dialog.Title>Edit</Dialog.Title>
          </Dialog.Popup>
        </Dialog.Root>
      );
    },
    shown: () => has(button("Edit"), "data-open"),
    pending: () => has(button("Edit"), "data-pending"),
    steps: [{ name: "Edit", asks: true, shows: true }],
  },
  Popover: {
    ui: function PopoverScene({ parent, called }) {
      const [open, set] = useParent(parent, false);
      return (
        <Popover.Root
          open={open}

          openChangeAction={byKind((next) => (called(next), set(next)), set)}
        >
          <Popover.Trigger>More</Popover.Trigger>
          <Popover.Popup>
            <Popover.Title>More</Popover.Title>
          </Popover.Popup>
        </Popover.Root>
      );
    },
    shown: () => has(button("More"), "data-open"),
    pending: () => has(button("More"), "data-pending"),
    steps: [
      { name: "More", asks: true, shows: true },
      { name: "More", asks: false, shows: false },
    ],
  },
};

function click(name: string): void {
  const element =
    screen.queryByRole("tab", { name }) ?? screen.queryByRole("checkbox", { name }) ?? button(name);
  act(() => element.click());
}

describe("a controlled owner whose parent sets the state in a transition, during a save", () => {
  for (const [name, scene] of Object.entries(scenes)) {
    for (const parent of parents) {
      for (let clicks = 1; clicks <= scene.steps.length; clicks++) {
        it(`${name}, ${parent}, ${clicks} click(s): shows each request, asks for the right value, ends right`, async () => {
          const save = deferred();
          const called = vi.fn();
          render(
            <>
              <Button action={() => save.promise}>Save</Button>
              <scene.ui parent={parent} called={called} />
            </>,
          );
          click("Save");
          const initial = scene.shown();
          for (const step of scene.steps.slice(0, clicks)) {
            click(step.name);
            expect(called).toHaveBeenLastCalledWith(step.asks);
            expect(scene.shown()).toEqual(step.shows);
            // An ordinary `setState` is the answer: nothing is pending. Nor is a request that cancels the
            // one before it: the parent's value is what is shown.
            const back = JSON.stringify(scene.shown()) === JSON.stringify(initial);
            expect(scene.pending()).toBe(parent !== "setState" && !back);
          }
          expect(called).toHaveBeenCalledTimes(clicks);
          expect(isActionPending()).toBe(true);
          await act(async () => save.resolve());
          expect(scene.shown()).toEqual(scene.steps[clicks - 1]!.shows);
          expect(scene.pending()).toBe(false);
        });
      }
    }
  }

  it("Menu.Item: its own action runs once, and a controlled menu asks for its close once", async () => {
    const save = deferred();
    const moved = vi.fn();
    const asked = vi.fn();
    function Scene() {
      const [open, setOpen] = useState(true);
      const [place, setPlace] = useState("inbox");
      return (
        <>
          <Button action={() => save.promise}>Save</Button>
          <output>{place}</output>
          <Menu.Root
            open={open}

            openChangeAction={byKind((next) => {
              asked(next);
              startTransition(() => setOpen(next));
            }, setOpen)}
          >
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Popup>
              <Menu.Item
                action={() => {
                  moved();
                  startTransition(() => setPlace("archive"));
                }}
              >
                Archive
              </Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </>
      );
    }
    render(<Scene />);
    await act(async () => {});
    click("Save");
    const item = screen.getByRole("menuitem", { hidden: true });
    act(() => item.click());
    expect(moved).toHaveBeenCalledTimes(1);
    expect(asked.mock.calls).toEqual([[false]]);
    expect(button("Actions")).not.toHaveAttribute("data-open");
    expect(button("Actions")).toHaveAttribute("data-pending", "");
    await act(async () => save.resolve());
    expect(screen.getByRole("status")).toHaveTextContent("archive");
    expect(asked).toHaveBeenCalledTimes(1);
    expect(button("Actions")).not.toHaveAttribute("data-pending");
    expect(button("Actions")).not.toHaveAttribute("data-open");
  });

  it("a Slider whose parent adopts the steps: the commit asks for what the parent has, nothing is pending", async () => {
    const save = deferred();
    function Scene() {
      const [value, setValue] = useState<readonly number[]>([10, 50]);
      return (
        <>
          <Button action={() => save.promise}>Save</Button>
          <Slider.Root
            aria-label="Price"
            data-testid="slider"
            value={value}
            valueChangeAction={(next) => setValue(next)}
            valueCommitAction={() => {}}
          >
            <Slider.Track>
              <Slider.Thumb aria-label="From" />
              <Slider.Thumb aria-label="To" />
            </Slider.Track>
          </Slider.Root>
        </>
      );
    }
    render(<Scene />);
    click("Save");
    const thumb = screen.getAllByRole<HTMLInputElement>("slider")[0]!;
    act(() => thumb.focus());
    fireEvent.input(thumb, { target: { value: "20" } });
    fireEvent.change(thumb, { target: { value: "20" } });
    expect(thumb.value).toBe("20");
    expect(screen.getByTestId("slider")).not.toHaveAttribute("data-pending");
    await act(async () => save.resolve());
    expect(thumb.value).toBe("20");
  });
});

/** An owner whose parent does with each request what the request says. */
type Mode = "now" | "transition" | "refuse";
interface Step extends ActionDetails {
  readonly mode: Mode;
  readonly change: string;
}
const toggled = (set: string, change: string) => {
  const rest = [...set].filter((item) => item !== change[1]);
  return (change[0] === "+" ? [...rest, change[1]!] : rest).sort().join("");
};

function setup(kind: "single" | "set") {
  const save = deferred();
  const owner: { current: ControllableAction<string, Step> | null } = { current: null };
  const parent: { set: (value: string) => void } = { set: () => {} };
  const frames: string[] = [];
  const apply = (value: string, change: string) =>
    kind === "single" ? change : toggled(value, change);
  function Owner() {
    const [value, setValue] = useState("");
    parent.set = setValue;
    const hook = useControllableAction<string, Step>({
      controlled: value,
      defaultValue: undefined,
      initialValue: "",
      action: (_next, { change, mode }) => {
        if (mode === "refuse") return;
        const adopt = () => setValue((prev) => apply(prev, change));
        if (mode === "now") adopt();
        else startTransition(adopt);
      },
      ...(kind === "set" && {
        reducer: (prev: string, _next: string, { change }: Step) => toggled(prev, change),
      }),
      warn: { component: "Owner", prop: "value" },
      log: undefined,
    });
    owner.current = hook;
    useLayoutEffect(() => {
      // Not the frame in which the content only has to catch up (`deferred`).
      const waits = hook.pending && hook.committed === hook.deferred;
      const frame = `${hook.optimistic}${waits ? "…" : ""}`;
      if (frames.at(-1) !== frame) frames.push(frame);
    });
    return null;
  }
  render(
    <>
      <Button action={() => save.promise}>Save</Button>
      <Owner />
    </>,
  );
  act(() => screen.getByRole("button").click());
  return {
    frames,
    save,
    apply,
    parent,
    shown: () => owner.current!.optimistic,
    value: () => owner.current!.committed,
    pending: () => owner.current!.pending,
    dispatch: (change: string, mode: Mode, base = owner.current!.optimistic) =>
      owner.current!.dispatch(apply(base, change), {
        reason: "activate",
        event: undefined,
        change,
        mode,
      } as Step),
  };
}

describe("what ends a request", () => {
  it("an ordinary setState: one frame, without pending", async () => {
    const { frames, dispatch, save } = setup("single");
    act(() => dispatch("a", "now"));
    act(() => dispatch("b", "now"));
    await act(async () => save.resolve());
    expect(frames).toEqual(["", "a", "b"]);
  });

  it("a transition: the request with pending, then the value", async () => {
    const { frames, dispatch, save } = setup("single");
    act(() => dispatch("a", "transition"));
    await act(async () => save.resolve());
    expect(frames).toEqual(["", "a…", "a"]);
  });

  it("a refusal: the request shows until the save ends", async () => {
    const { frames, dispatch, save } = setup("single");
    act(() => dispatch("a", "refuse"));
    await act(async () => save.resolve());
    expect(frames).toEqual(["", "a…", ""]);
  });

  it("a parent that adopts another value wins at once", async () => {
    for (const kind of ["single", "set"] as const) {
      const { frames, dispatch, save, parent } = setup(kind);
      act(() => {
        dispatch(kind === "single" ? "a" : "+a", "refuse");
        parent.set("z");
      });
      await act(async () => save.resolve());
      expect(frames, kind).toEqual(["", "z"]);
      document.body.replaceChildren();
    }
  });

  it("an update of the app to the same value, for another reason, ends it", async () => {
    for (const kind of ["single", "set"] as const) {
      const { frames, dispatch, save, parent } = setup(kind);
      act(() => dispatch(kind === "single" ? "a" : "+a", "transition"));
      act(() => parent.set("a"));
      // It is over for good: when the app then takes the value away, the request does not return.
      act(() => parent.set(""));
      expect(frames, kind).toEqual(["", "a…", "a", ""]);
      await act(async () => save.resolve());
      expect(frames.at(-1), kind).toBe("");
      document.body.replaceChildren();
    }
  });

  it("two requests in one task, one adopted at once and one held", async () => {
    for (const modes of [
      ["now", "transition"],
      ["transition", "now"],
    ] as const) {
      const single = setup("single");
      act(() => {
        single.dispatch("a", modes[0]);
        single.dispatch("b", modes[1]);
      });
      expect(single.shown()).toBe("b");
      await act(async () => single.save.resolve());
      expect(single.value()).toBe("b");
      document.body.replaceChildren();
      const set = setup("set");
      act(() => {
        set.dispatch("+a", modes[0]);
        set.dispatch("+b", modes[1], "a");
      });
      expect(set.shown()).toBe("ab");
      await act(async () => set.save.resolve());
      expect(set.value()).toBe("ab");
      document.body.replaceChildren();
    }
  });
});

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

// #329 step 4: an older awaited dispatch asked for the same value as the request. That is no answer
// of the parent's: taken as one, the next render showed the parent's old value.
describe("a request for the value an older awaited dispatch asked for", () => {
  function Scene({ first, save }: { first: Promise<void>; save: Promise<void> }) {
    const [speed, setSpeed] = useState(1);
    const [, rerender] = useState(0);
    const calls = useRef(0);
    const hook = useControllableAction<number, ActionDetails>({
      controlled: speed,
      defaultValue: undefined,
      initialValue: 1,
      action: (next) => {
        if (calls.current++ === 0) return first;
        startTransition(() => setSpeed(next));
        return undefined;
      },
      warn: { component: "Owner", prop: "value" },
      log: undefined,
    });
    return (
      <ActionErrorProvider onError={() => {}}>
        <Button action={() => save}>Save</Button>
        <button
          type="button"
          onClick={({ nativeEvent }) => hook.dispatch(2, { event: nativeEvent })}
        >
          Two
        </button>
        <button type="button" onClick={() => rerender((n) => n + 1)}>
          Again
        </button>
        <output data-pending={hook.pending}>{hook.optimistic}</output>
      </ActionErrorProvider>
    );
  }

  it("shows at every render until the parent's update lands, though the older one failed", async () => {
    const first = deferred();
    const save = deferred();
    vi.spyOn(globalThis, "reportError").mockImplementation(() => {});
    render(<Scene first={first.promise} save={save.promise} />);
    const shown = () => screen.getByRole("status");
    click("Save");
    click("Two");
    click("Two");
    expect(shown()).toHaveTextContent("2");
    click("Again");
    expect(shown()).toHaveTextContent("2");
    await act(async () => first.reject(new Error("no")));
    click("Again");
    expect(shown()).toHaveTextContent("2");
    expect(shown()).toHaveAttribute("data-pending", "true");
    await act(async () => save.resolve());
    expect(shown()).toHaveTextContent("2");
    expect(shown()).toHaveAttribute("data-pending", "false");
  });
});

// #329 step 4: a controlled overlay whose parent leaves `open` as it was. The library cannot tell a
// refusal from an answer the save holds, so it asks once; `details.reject()` says which it is.
describe("a request of an overlay that changes nothing, during a save", () => {
  type Answer = (next: boolean, details: { reject: () => void }) => unknown;
  function scene(initial: boolean, answer: Answer) {
    const asked = vi.fn<Answer>(answer);
    const save = deferred();
    const ref: { current: HTMLDialogElement | null } = { current: null };
    function Scene() {
      const [open] = useState(initial);
      return (
        <>
          <Button action={() => save.promise}>Save</Button>
          <Dialog.Root
            open={open}
            openChangeAction={(next, details) => asked(next, details)}
            modal={false}
          >
            <Dialog.Trigger>Edit</Dialog.Trigger>
            <Dialog.Popup ref={ref}>
              <Dialog.Title>Unsaved changes</Dialog.Title>
              <Dialog.Close>Close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Root>
        </>
      );
    }
    render(<Scene />);
    click("Save");
    return { asked, save, dialog: () => ref.current! };
  }

  const nexts = (fn: { mock: { calls: [boolean, ...unknown[]][] } }) =>
    fn.mock.calls.map(([next]) => next);

  it("details.reject(): every later click on Close asks again; two clicks in one task ask once", async () => {
    const { asked, save, dialog } = scene(true, (_next, details) => details.reject());
    for (const times of [1, 2, 3]) {
      await act(async () => button("Close").click());
      expect(asked).toHaveBeenCalledTimes(times);
      expect(dialog().open).toBe(true);
      expect(button("Edit")).toHaveAttribute("data-open", "");
    }
    await act(async () => save.resolve());
    expect(dialog().open).toBe(true);
  });

  it("no reject(): a second click asks nothing until the save has settled", async () => {
    const { asked, save, dialog } = scene(true, () => undefined);
    click("Close");
    await act(async () => {});
    click("Close");
    expect(nexts(asked)).toEqual([false]);
    await act(async () => save.resolve());
    expect(dialog().open).toBe(true);
    expect(button("Edit")).toHaveAttribute("data-open", "");
    click("Close");
    expect(nexts(asked)).toEqual([false, false]);
    await act(async () => {});
  });

  it("a Close part of a popup that is hidden asks nothing while the parent has not answered a dismissal", async () => {
    const told = deferred();
    const { asked, save, dialog } = scene(true, () => told.promise);
    await act(async () => dialog().requestClose());
    expect(dialog().open).toBe(false);
    click("Close");
    expect(asked).toHaveBeenCalledTimes(1);
    await act(async () => told.resolve());
    await act(async () => save.resolve());
    expect(dialog().open).toBe(true);
  });

  it("a dismissal answered in the parent's transition, which the save holds: never shown again", async () => {
    const save = deferred();
    const told = deferred();
    const show = vi.spyOn(HTMLDialogElement.prototype, "show");
    function Scene() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <Button action={() => save.promise}>Save</Button>
          <Dialog.Root
            open={open}
            openChangeAction={async (next) => {
              await told.promise;
              startTransition(() => setOpen(next));
            }}
            modal={false}
          >
            <Dialog.Popup data-testid="held-popup" aria-label="Edit" />
          </Dialog.Root>
        </>
      );
    }
    render(<Scene />);
    const dialog = screen.getByTestId<HTMLDialogElement>("held-popup");
    click("Save");
    await act(async () => dialog.requestClose());
    show.mockClear();
    await act(async () => told.resolve());
    await act(async () => {});
    expect(dialog.open).toBe(false);
    await act(async () => save.resolve());
    await act(async () => {});
    expect(dialog.open).toBe(false);
    expect(show).not.toHaveBeenCalled();
    show.mockRestore();
  });

  it("a script's showModal() that the parent refuses with reject() can be asked for again", async () => {
    const { asked, save, dialog } = scene(false, (_next, details) => details.reject());
    for (const times of [1, 2]) {
      await act(async () => dialog().show());
      expect(nexts(asked)).toEqual(Array.from({ length: times }, () => true));
      expect(dialog().open).toBe(false);
    }
    await act(async () => save.resolve());
    expect(button("Edit")).not.toHaveAttribute("data-open");
  });

  // Menu.Trigger's own guards (menu-trigger.tsx): a repeated arrow key, and a repeated switch in a
  // Menubar, ask nothing and leave no focus target behind for an open that brings none of its own.
  for (const inBar of [false, true])
    it(`${inBar ? "a Menubar switch" : "an arrow key"} repeated while the save holds the open: asked once, forgotten`, async () => {
      const save = deferred();
      const asked = vi.fn<Answer>();
      const popup: { current: HTMLDivElement | null } = { current: null };
      function Edit() {
        const [open, setOpen] = useState(false);
        return (
          <Menu.Root
            open={open}
            openChangeAction={(next, details) => {
              asked(next, details);
              if (asked.mock.calls.length > 1) setOpen(next); // refuses the first
            }}
          >
            <Menu.Trigger>Edit</Menu.Trigger>
            <Menu.Popup ref={popup}>
              <Menu.Item>Undo</Menu.Item>
              <Menu.Item>Redo</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        );
      }
      const file = (
        <Menu.Root open openChangeAction={() => {}}>
          <Menu.Trigger>File</Menu.Trigger>
          <Menu.Popup>
            <Menu.Item>New</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      );
      render(
        <>
          <Button action={() => save.promise}>Save</Button>
          {inBar ? (
            <Menubar aria-label="Main">
              {file}
              <Edit />
            </Menubar>
          ) : (
            <Edit />
          )}
        </>,
      );
      await act(async () => {});
      click("Save");
      const role = inBar ? "menuitem" : "button";
      const edit = screen.getByRole(role, { name: "Edit", hidden: true });
      const press = (element: HTMLElement, key: string) =>
        act(async () => {
          element.focus();
          fireEvent.keyDown(element, { key });
        });
      if (inBar) {
        // From File to Edit, File asked for again, and to Edit a second time.
        const other = screen.getByRole(role, { name: "File", hidden: true });
        await press(other, "ArrowRight");
        await press(other, "ArrowDown");
        await press(other, "ArrowRight");
      } else {
        await press(edit, "ArrowDown");
        await press(edit, "ArrowUp");
      }
      expect(nexts(asked)).toEqual([true]);
      await act(async () => save.resolve());
      await act(async () => popup.current!.showPopover());
      await flushTasks(2);
      expect(nexts(asked)).toEqual([true, true]);
      expect(screen.getByRole("menuitem", { name: "Undo" })).toHaveFocus();
    });
});

describe("random parents: adopt at once, adopt in a transition, refuse", () => {
  for (const kind of ["single", "set"] as const) {
    it(`${kind}-valued: 200 sequences of a real save show every request and end right`, async () => {
      for (let seed = 1; seed <= 200; seed++) {
        const random = randomOf(seed);
        const { dispatch, shown, value, pending, save } = setup(kind);
        let expected = "";
        let final = "";
        const story: string[] = [];
        for (let i = 0; i < 8; i++) {
          const mode = (["now", "transition", "refuse"] as const)[Math.floor(random() * 3)]!;
          const item = "abc"[Math.floor(random() * 3)]!;
          const change = kind === "single" ? item : `${expected.includes(item) ? "-" : "+"}${item}`;
          if (kind === "single" && item === expected) continue;
          const next = kind === "single" ? change : toggled(expected, change);
          story.push(`${change} ${mode}`);
          act(() => dispatch(change, mode));
          expected = next;
          if (mode !== "refuse") final = kind === "single" ? change : toggled(final, change);
          expect(shown(), `seed ${seed}: ${story.join(", ")}`).toBe(expected);
        }
        await act(async () => save.resolve());
        const at = `seed ${seed}: ${story.join(", ")}, saved`;
        expect(value(), at).toBe(final);
        expect(shown(), at).toBe(final);
        expect(pending(), at).toBe(false);
        document.body.replaceChildren();
      }
    });
  }
});
