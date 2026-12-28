// The event path of `useControllableAction` (conventions 2.3, 3.3; internal-hooks.md 3.4): the
// order of changes that are written at once and changes whose action is awaited, and actions that
// call other actions.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, startTransition, useOptimistic, useState } from "react";

import { flushSync } from "react-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectReported,
  flushTasks,
  silenceErrors,
} from "../../__tests__/helpers.js";
import type { Deferred } from "../../__tests__/helpers.js";
import { Button } from "../../button/index.js";
import { CheckboxGroup } from "../../checkbox-group/index.js";
import { Dialog } from "../../dialog/index.js";
import { Menu } from "../../menu/index.js";
import { RadioGroup } from "../../radio-group/index.js";
import { TextField } from "../../text-field/index.js";
import { Toggle } from "../../toggle/index.js";
import type { ActionDetails } from "../types.js";
import { countPending, isActionPending } from "./pending-actions.js";
import { useControllableAction } from "./use-controllable-action.js";
import type { ControllableAction } from "./use-controllable-action.js";

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
});

interface Step extends ActionDetails {
  readonly item: string;
  /** What the action returns. */
  readonly result: Promise<void> | undefined;
}
type Log = readonly string[];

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

/**
 * An uncontrolled owner whose value is the list of its changes. `set`: the reducer appends, so a
 * change that is lost, doubled or out of order shows. Otherwise the value is replaced.
 */
function setup(kind: "set" | "single") {
  const owner: { current: ControllableAction<Log, Step> | null } = { current: null };
  const save = deferred();
  function Owner() {
    const hook = useControllableAction<Log, Step>({
      controlled: undefined,
      defaultValue: undefined,
      initialValue: [],
      action: (_next, { result }) => result,
      ...(kind === "set" && {
        reducer: (prev: Log, _next: Log, { item }: Step) => [...prev, item],
      }),
      warn: { component: "Owner", prop: "value" },
      log: undefined,
    });
    owner.current = hook;
    return (
      <output data-testid="owner">{`${hook.committed.join("")}|${hook.optimistic.join("")}`}</output>
    );
  }
  render(
    <>
      <Button data-testid="save" action={() => save.promise}>
        Save
      </Button>
      <Owner />
    </>,
  );
  return {
    save,
    committed: () => screen.getByTestId("owner").textContent!.split("|")[0],
    optimistic: () => screen.getByTestId("owner").textContent!.split("|")[1],
    dispatch: (item: string, result: Promise<void> | undefined) => {
      const { optimistic, dispatch } = owner.current!;
      const next = kind === "set" ? [...optimistic, item] : [item];
      dispatch(next, { reason: "activate", event: undefined, item, result } as Step);
    },
  };
}

describe("changes written at once and awaited changes of one owner end in dispatch order", () => {
  interface Change {
    readonly item: string;
    readonly work: Deferred<void> | null;
    state: "pending" | "done" | "failed";
  }

  async function run(kind: "set" | "single", seed: number): Promise<void> {
    const random = randomOf(seed);
    const { save, committed, optimistic, dispatch } = setup(kind);
    const changes: Change[] = [];
    let failures = 0;
    if (random() < 0.7) act(() => void fireEvent.click(screen.getByTestId("save")));
    for (let i = 0; i < 9; i++) {
      const open = changes.filter((change) => change.state === "pending");
      if (random() < 0.6 || open.length === 0) {
        // Sometimes two in one task, before React renders.
        act(() => {
          for (let n = random() < 0.25 ? 2 : 1; n > 0; n--) {
            const work = random() < 0.5 ? deferred() : null;
            const item = String.fromCharCode(97 + changes.length);
            changes.push({ item, work, state: work === null ? "done" : "pending" });
            dispatch(item, work?.promise);
          }
        });
      } else {
        const change = open[Math.floor(random() * open.length)]!;
        change.state = random() < 0.25 ? "failed" : "done";
        if (change.state === "failed") failures += 1;
        await act(async () => {
          if (change.state === "failed") change.work!.reject(new Error(change.item));
          else change.work!.resolve();
        });
      }
      // What the user did last is what shows, whatever is still pending. After a failure, what is
      // still pending decides when its optimistic value goes.
      if (failures === 0 && kind === "set") {
        expect(optimistic(), `step ${i}`).toBe(changes.map((change) => change.item).join(""));
      }
      if (failures === 0 && kind === "single") {
        expect(optimistic(), `step ${i}`).toBe(changes.at(-1)!.item);
      }
    }
    await act(async () => {
      for (const change of changes) {
        if (change.state !== "pending") continue;
        change.state = "done";
        change.work!.resolve();
      }
    });
    await act(async () => save.resolve());
    const kept = changes.filter((change) => change.state === "done");
    if (kind === "set") {
      expect(committed()).toBe(kept.map((change) => change.item).join(""));
    } else {
      // The latest dispatch decides; one that failed leaves what was written before it.
      const last = changes.at(-1)!;
      const written = kept.filter((change) => change.work === null).at(-1)?.item ?? "";
      if (last.state === "done") expect(committed()).toBe(last.item);
      else expect(committed() === written || kept.some((c) => c.item === committed())).toBe(true);
    }
    expect(optimistic()).toBe(committed());
    expect(isActionPending()).toBe(false);
  }

  for (const kind of ["set", "single"] as const) {
    it(`${kind}-valued: 150 random sequences agree with the model`, async () => {
      silenceErrors();
      vi.stubGlobal("reportError", () => {});
      for (let seed = 1; seed <= 150; seed++) {
        try {
          await run(kind, seed);
        } catch (error) {
          throw new Error(`seed ${seed}: ${(error as Error).message}`, { cause: error });
        }
        document.body.replaceChildren();
      }
    });
  }
});

describe("CheckboxGroup: the same item twice, the first change awaited, the second not", () => {
  const box = () => screen.getByRole("checkbox", { name: "A" });

  for (const mode of ["uncontrolled", "controlled"] as const) {
    it(`${mode}: the later change shows at once and stays`, async () => {
      const work = deferred();
      function Group() {
        const [value, setValue] = useState<string[]>([]);
        let calls = 0;
        const action = (
          _next: string[],
          d: { added: readonly string[]; removed: readonly string[] },
        ) => {
          const adopt = () =>
            setValue((prev) => [...prev.filter((v) => !d.removed.includes(v)), ...d.added]);
          if (calls++ === 0 && d.added.length > 0) {
            return work.promise.then(() => startTransition(adopt));
          }
          adopt();
        };
        return (
          <CheckboxGroup.Root
            aria-label="G"
            valueChangeAction={action}
            {...(mode === "controlled" && { value })}
          >
            <CheckboxGroup.Item value="a" aria-label="A" />
          </CheckboxGroup.Root>
        );
      }
      render(<Group />);
      act(() => box().click());
      expect(box()).toBeChecked();
      act(() => box().click());
      expect(box()).not.toBeChecked();
      await act(async () => work.resolve());
      // Controlled, the parent decides: this one adopts the first change when it arrives.
      if (mode === "controlled") expect(box()).toBeChecked();
      else expect(box()).not.toBeChecked();
    });
  }
});

describe("an action that dispatches on its own owner: the inner dispatch is the newer one", () => {
  // The action of "b" makes the change "c" on the same owner before it returns.
  function setupNested(kind: "set" | "single", whole: boolean) {
    const owner: { current: ControllableAction<Log, Step> | null } = { current: null };
    const dispatch = (item: string) => {
      const { optimistic, dispatch } = owner.current!;
      const details = { reason: "activate", event: undefined, item, result: undefined } as Step;
      dispatch(kind === "set" && !whole ? [...optimistic, item] : [item], details, {
        whole: whole && item === "b",
      });
    };
    function Owner() {
      const hook = useControllableAction<Log, Step>({
        controlled: undefined,
        defaultValue: ["a"],
        initialValue: [],
        action: (_next, { item }) => {
          if (item === "b") dispatch("c");
        },
        ...(kind === "set" && {
          reducer: (prev: Log, _next: Log, { item }: Step) => [...prev, item],
        }),
        warn: { component: "Owner", prop: "value" },
        log: undefined,
      });
      owner.current = hook;
      return (
        <output data-testid="owner">{`${hook.committed.join("")}|${hook.optimistic.join("")}`}</output>
      );
    }
    const save = deferred();
    render(
      <>
        <Button data-testid="save" action={() => save.promise}>
          Save
        </Button>
        <Owner />
      </>,
    );
    act(() => void fireEvent.click(screen.getByTestId("save")));
    act(() => dispatch("b"));
    return save;
  }

  it.each([
    ["set", false, "abc"],
    ["set", true, "bc"],
    ["single", false, "c"],
  ] as const)("%s-valued, whole: %s", async (kind, whole, expected) => {
    const save = setupNested(kind, whole);
    expect(screen.getByTestId("owner")).toHaveTextContent(`${expected}|${expected}`);
    await act(async () => save.resolve());
    expect(screen.getByTestId("owner")).toHaveTextContent(`${expected}|${expected}`);
  });
});

describe("a form reset while a save is pending", () => {
  const reset = async () => {
    act(() => (document.querySelector("form") as HTMLFormElement).reset());
    await flushTasks(1);
  };

  it("uncontrolled CheckboxGroup: the reset replaces an awaited change that resolves later", async () => {
    const work = deferred();
    render(
      <form>
        <CheckboxGroup.Root
          aria-label="G"
          defaultValue={["b"]}
          valueChangeAction={(_next, { reason }) =>
            reason === "activate" ? work.promise : undefined
          }
        >
          <CheckboxGroup.Item value="a" aria-label="A" />
          <CheckboxGroup.Item value="b" aria-label="B" />
        </CheckboxGroup.Root>
      </form>,
    );
    const checked = () =>
      screen.getAllByRole<HTMLInputElement>("checkbox").map((input) => input.checked);
    act(() => screen.getByRole("checkbox", { name: "A" }).click());
    expect(checked()).toEqual([true, true]);
    await reset();
    expect(checked()).toEqual([false, true]);
    await act(async () => work.resolve());
    expect(checked()).toEqual([false, true]);
  });

  // The library cannot tell a refusal from an update that React holds, so the request shows until
  // the save ends (conventions 2.3). Then the group puts its value back into the inputs.
  it("a controlled group whose parent refuses the reset shows its value again when the save ends", async () => {
    const save = deferred();
    render(
      <>
        <Button action={() => save.promise}>Save</Button>
        <form>
          <CheckboxGroup.Root aria-label="G" value={["a"]} valueChangeAction={() => {}}>
            <CheckboxGroup.Item value="a" aria-label="A" />
          </CheckboxGroup.Root>
          <RadioGroup.Root aria-label="R" value="m" valueChangeAction={() => {}}>
            <RadioGroup.Item value="s" aria-label="S" />
            <RadioGroup.Item value="m" aria-label="M" />
          </RadioGroup.Root>
        </form>
      </>,
    );
    const box = screen.getByRole<HTMLInputElement>("checkbox");
    const radio = screen.getByRole<HTMLInputElement>("radio", { name: "M" });
    // What the server HTML of an earlier page state would have: other defaults than the value.
    box.defaultChecked = false;
    radio.defaultChecked = false;
    screen.getByRole<HTMLInputElement>("radio", { name: "S" }).defaultChecked = true;
    act(() => screen.getByRole("button", { name: "Save" }).click());
    await reset();
    expect(box.checked).toBe(false);
    expect(radio.checked).toBe(false);
    await act(async () => save.resolve());
    expect(box.checked).toBe(true);
    expect(radio.checked).toBe(true);
  });
});

describe("an earlier update still in a transition, a later one written at once", () => {
  // The first press runs in a transition that something the library cannot see then holds; the
  // second press comes while a library save is pending.
  function Scene({
    mode,
    foreign,
    save,
  }: {
    mode: string;
    foreign: Promise<void>;
    save: Promise<void>;
  }) {
    const [pressed, setPressed] = useState(false);
    const [seen] = useState<string[]>(() => []);
    const text = String(pressed);
    if (seen.at(-1) !== text) seen.push(text);
    return (
      <>
        <button type="button" onClick={() => startTransition(() => foreign)}>
          Foreign
        </button>
        <Button action={() => save}>Save</Button>
        <Toggle
          {...(mode === "controlled" && { pressed })}
          pressedChangeAction={(next) => setPressed(next)}
        >
          Bold
        </Toggle>
        <output data-testid="app">{text}</output>
        <output data-testid="app-copy">{text}</output>
      </>
    );
  }
  const press = (name: string) => act(() => screen.getByRole("button", { name }).click());

  for (const mode of ["uncontrolled", "controlled"]) {
    it(`${mode}: the later value wins at once and after everything settled`, async () => {
      const foreign = deferred();
      const save = deferred();
      render(
        <StrictMode>
          <Scene mode={mode} foreign={foreign.promise} save={save.promise} />
        </StrictMode>,
      );
      press("Foreign");
      press("Bold");
      expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByTestId("app")).toHaveTextContent("false");
      press("Save");
      press("Bold");
      expect(screen.getByTestId("app")).toHaveTextContent("false");
      press("Bold");
      expect(screen.getByTestId("app")).toHaveTextContent("true");
      expect(screen.getByTestId("app-copy")).toHaveTextContent("true");
      press("Bold");
      for (const work of [foreign, save]) {
        expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute(
          "aria-pressed",
          "false",
        );
        expect(screen.getByTestId("app")).toHaveTextContent("false");
        await act(async () => work.resolve());
      }
      expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByTestId("app")).toHaveTextContent("false");
      expect(screen.getByRole("button", { name: "Bold" })).not.toHaveAttribute("data-pending");
    });
  }
});

describe("actions that call other actions, under a pending save", () => {
  const button = (name: string) => screen.getByRole("button", { name, hidden: true });
  const press = (name: string) => act(() => button(name).click());

  function Save({ work }: { work: Deferred<void> }) {
    return <Button action={() => work.promise}>Save</Button>;
  }

  it("a synchronous action that clicks another component: both apply at once, in StrictMode too", async () => {
    const save = deferred();
    render(
      <StrictMode>
        <Save work={save} />
        <Toggle pressedChangeAction={() => {}}>Bold</Toggle>
        <Button action={() => button("Bold").click()}>Outer</Button>
      </StrictMode>,
    );
    press("Save");
    press("Outer");
    expect(button("Bold")).toHaveAttribute("aria-pressed", "true");
    expect(button("Bold")).not.toHaveAttribute("data-pending");
    await act(async () => save.resolve());
    expect(button("Bold")).toHaveAttribute("aria-pressed", "true");
  });

  it("nothing pending: the inner dispatch stays in the outer transition, and both commit", async () => {
    const errors = silenceErrors();
    render(
      <>
        <Toggle pressedChangeAction={() => {}}>Bold</Toggle>
        <Button action={() => button("Bold").click()}>Outer</Button>
      </>,
    );
    press("Outer");
    await flushTasks(1);
    expect(button("Bold")).toHaveAttribute("aria-pressed", "true");
    expect(button("Bold")).not.toHaveAttribute("data-pending");
    expect(errors).not.toHaveBeenCalled();
  });

  it("an async action that clicks another component before and after its await", async () => {
    const work = deferred();
    render(
      <>
        <Toggle pressedChangeAction={() => {}}>Bold</Toggle>
        <Toggle pressedChangeAction={() => {}}>Italic</Toggle>
        <Button
          action={async () => {
            button("Bold").click();
            await work.promise;
            button("Italic").click();
          }}
        >
          Outer
        </Button>
      </>,
    );
    press("Outer");
    expect(button("Bold")).toHaveAttribute("aria-pressed", "true");
    await act(async () => work.resolve());
    await flushTasks(1);
    for (const name of ["Bold", "Italic"]) {
      expect(button(name)).toHaveAttribute("aria-pressed", "true");
      expect(button(name)).not.toHaveAttribute("data-pending");
    }
    expect(isActionPending()).toBe(false);
  });

  it("the app's optimistic list in an awaited action shows at once and is replaced by the result", async () => {
    const errors = silenceErrors();
    const save = deferred();
    const add = deferred();
    function List() {
      const [items, setItems] = useState(["a"]);
      const [shown, addShown] = useOptimistic(items, (list: string[], item: string) => [
        ...list,
        item,
      ]);
      return (
        <>
          <output data-testid="list">{shown.join(",")}</output>
          <Button
            action={async () => {
              addShown("(b)");
              await add.promise;
              startTransition(() => setItems((list) => [...list, "b"]));
            }}
          >
            Add
          </Button>
        </>
      );
    }
    render(
      <>
        <Save work={save} />
        <List />
      </>,
    );
    press("Save");
    press("Add");
    expect(screen.getByTestId("list")).toHaveTextContent("a,(b)");
    await act(async () => add.resolve());
    await act(async () => save.resolve());
    expect(screen.getByTestId("list")).toHaveTextContent("a,b");
    expect(errors).not.toHaveBeenCalled();
  });

  it("flushSync in the action: works on the event path, before it returns", async () => {
    const errors = silenceErrors();
    const save = deferred();
    const read: string[] = [];
    function Counter() {
      const [count, setCount] = useState(0);
      return (
        <>
          <output data-testid="count">{count}</output>
          <Button
            action={() => {
              flushSync(() => setCount((n) => n + 1));
              read.push(screen.getByTestId("count").textContent!);
            }}
          >
            Add
          </Button>
        </>
      );
    }
    render(
      <>
        <Save work={save} />
        <Counter />
      </>,
    );
    press("Save");
    press("Add");
    press("Add");
    expect(read).toEqual(["1", "2"]);
    await act(async () => save.resolve());
    expect(screen.getByTestId("count")).toHaveTextContent("2");
    expect(errors).not.toHaveBeenCalled();
  });

  it("an action that throws in the event is reported once, and rolls back", async () => {
    const errors = errorProbe();
    const save = deferred();
    const error = new Error("no");
    render(
      <ErrorWatch probe={errors}>
        <Save work={save} />
        <Toggle
          pressedChangeAction={() => {
            throw error;
          }}
        >
          Bold
        </Toggle>
      </ErrorWatch>,
    );
    press("Save");
    press("Bold");
    expect(button("Bold")).toHaveAttribute("aria-pressed", "false");
    expect(button("Bold")).not.toHaveAttribute("data-pending");
    expectReported(errors, error);
    await act(async () => save.resolve());
    expect(button("Bold")).toHaveAttribute("aria-pressed", "false");
  });

  // Conventions 2.3.1 rule 3: the close is asked for when the action's own promise has left the
  // count, so nothing is pending and it is an ordinary request on the transition path.
  it("a Close part's action, then its close: no event-path note, and the dialog closes", async () => {
    const work = deferred();
    function Controlled() {
      const [open, setOpen] = useState(true);
      return (
        <Dialog.Root open={open} openChangeAction={setOpen} onOpenChange={setOpen}>
          <Dialog.Popup aria-label="Edit" data-testid="popup">
            <Dialog.Close action={() => work.promise}>Save</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      );
    }
    render(<Controlled />);
    await flushTasks(2);
    press("Save");
    await flushTasks(1);
    expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(true);
    await act(async () => work.resolve());
    expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(false);
    expect(console.info).not.toHaveBeenCalled();
  });

  it("nothing pending: an action that starts an async one, then clicks another component", async () => {
    // The inner toggle is dispatched inside the outer transition, where nothing can be called in
    // the event: it keeps the transition path, and its optimistic value shows at once.
    const work = deferred();
    render(
      <>
        <Button action={() => work.promise}>Inner save</Button>
        <Toggle pressedChangeAction={() => {}}>Bold</Toggle>
        <Button
          action={() => {
            button("Inner save").click();
            button("Bold").click();
          }}
        >
          Outer
        </Button>
      </>,
    );
    press("Outer");
    expect(button("Bold")).toHaveAttribute("aria-pressed", "true");
    expect(console.info).not.toHaveBeenCalled();
    await act(async () => work.resolve());
    await flushTasks(1);
    expect(button("Bold")).toHaveAttribute("aria-pressed", "true");
    expect(button("Bold")).not.toHaveAttribute("data-pending");
  });

  // The count can be up with nothing held by this copy of React (two copies of react-dom): the
  // library opens the scope itself, and does not rely on the pending action's (`openActionScope`).
  it("the app's useOptimistic in an action called in the event needs no scope of another action", () => {
    const errors = silenceErrors();
    countPending();
    function Counter() {
      const [count, setCount] = useState(0);
      const [shown, setShown] = useOptimistic(count);
      return (
        <Button
          action={() => {
            setShown(1);
            setCount(1);
          }}
        >
          {`Count ${shown}`}
        </Button>
      );
    }
    render(<Counter />);
    press("Count 0");
    expect(button("Count 1")).toBeInTheDocument();
    expect(errors).not.toHaveBeenCalled();
  });

  // The table of conventions 2.3: there is nothing to call, and the value is the parent's.
  it("a controlled owner with no action stays on the transition path and shows its request", async () => {
    const save = deferred();
    render(
      <>
        <Save work={save} />
        <Toggle pressed={false}>Bold</Toggle>
      </>,
    );
    press("Save");
    press("Bold");
    expect(button("Bold")).toHaveAttribute("aria-pressed", "true");
    expect(button("Bold")).toHaveAttribute("data-pending");
    expect(console.info).not.toHaveBeenCalled();
    await act(async () => save.resolve());
    expect(button("Bold")).toHaveAttribute("aria-pressed", "false");
  });

  it("a text whose synchronous commit fails is kept and marked unsaved at once", async () => {
    const errors = errorProbe();
    const error = new Error("no");
    const save = deferred();
    render(
      <ErrorWatch probe={errors}>
        <Save work={save} />
        <TextField
          aria-label="Name"
          defaultValue=""
          valueCommitAction={() => {
            throw error;
          }}
        />
      </ErrorWatch>,
    );
    press("Save");
    const input = screen.getByRole<HTMLInputElement>("textbox");
    fireEvent.change(input, { target: { value: "Ada" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input.value).toBe("Ada");
    expect(input).toHaveAttribute("data-unsaved");
    expect(input).not.toHaveAttribute("data-pending");
    expectReported(errors, error);
    await act(async () => save.resolve());
    expect(input.value).toBe("Ada");
    expect(input).toHaveAttribute("data-unsaved");
  });

  // The library wraps the item's action to close the menu after it. The wrapper's promise is not
  // counted a second time, or the close would see its own item as pending.
  it("a checkable Menu item's save, then the menu's close: the close runs in a transition", async () => {
    const work = deferred();
    const closing: boolean[] = [];
    render(
      <Menu.Root
        defaultOpen
        openChangeAction={() => {
          closing.push(isActionPending());
        }}
      >
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Popup data-testid="menu">
          <Menu.CheckboxItem closeOnActivate checkedChangeAction={() => work.promise}>
            Wrap
          </Menu.CheckboxItem>
        </Menu.Popup>
      </Menu.Root>,
    );
    await flushTasks(2);
    act(() => screen.getByRole("menuitemcheckbox", { hidden: true }).click());
    expect(closing).toEqual([]);
    await act(async () => work.resolve());
    await flushTasks(2);
    expect(closing).toEqual([false]);
    expect(screen.getByTestId("menu").matches(":popover-open")).toBe(false);
  });
});
