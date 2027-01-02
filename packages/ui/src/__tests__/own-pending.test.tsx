// Conventions 2.3 item 5: `pending` is about the control's own work. It ends when its action has settled
// and its value is there, not when another pending action ends, and no render shows an old value
// without it.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, Suspense, use, useActionState, useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Accordion } from "../accordion/index.js";
import { ActionErrorProvider } from "../action-error/index.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { FileUpload } from "../file-upload/index.js";
import { Form } from "../form/index.js";
import { NumberField } from "../number-field/index.js";
import { TagGroup } from "../tag-group/index.js";
import { Slider } from "../slider/index.js";
import { Tabs } from "../tabs/index.js";
import { Toggle } from "../toggle/index.js";
import { onCleanup } from "./cleanups.js";
import { Parts, press, thumbInput } from "./drivers/slider.js";
import { pick, textFile } from "./file-upload-helpers.js";
import { deferred, flushTasks } from "./helpers.js";
import type { Deferred } from "./helpers.js";

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
});

type Action = (next: unknown) => Promise<void>;

/** Renders `App` next to a Button whose save is pending. */
async function setup(App: (props: { readonly action: Action }) => ReactNode) {
  const save = deferred();
  const calls: { readonly next: unknown; readonly answer: Deferred<void> }[] = [];
  const action: Action = (next) => {
    const answer = deferred();
    calls.push({ next, answer });
    return answer.promise;
  };
  render(
    <ActionErrorProvider onError={() => {}}>
      <Button action={() => save.promise}>Save</Button>
      <App action={action} />
    </ActionErrorProvider>,
  );
  const settle = async (run: () => void) => {
    await act(async () => run());
    await flushTasks(2);
  };
  const click = (name: string) => settle(() => void fireEvent.click(screen.getByText(name)));
  await click("Save");
  return {
    calls,
    settle,
    click,
    answer: (at: number, error?: Error) =>
      settle(() =>
        error === undefined ? calls[at]!.answer.resolve() : calls[at]!.answer.reject(error),
      ),
    end: () => settle(() => save.resolve()),
    saving: () => screen.getByText("Save").hasAttribute("data-pending"),
  };
}

const PARENTS = ["uncontrolled", "plain", "transition", "refuses"] as const;
type Parent = (typeof PARENTS)[number];

/** Tabs that record each render of the Root: the selected tab, the panel, pending. */
function tabs(parent: Parent, panel: (value: string) => ReactNode = (value) => value) {
  const seen: string[] = [];
  function App({ action }: { readonly action: Action }) {
    const [value, setValue] = useState<string | null>("a");
    const change = async (next: string | null) => {
      await action(next);
      if (parent === "plain") setValue(next);
      if (parent === "transition") startTransition(() => setValue(next));
    };
    return (
      <Suspense fallback={<i data-testid="fallback" />}>
        <Tabs.Root
          data-testid="root"
          {...(parent === "uncontrolled" ? { defaultValue: "a" } : { value })}
          valueChangeAction={change}
        >
          <Tabs.List aria-label="T">
            {["a", "b", "c"].map((v) => (
              <Tabs.Tab key={v} value={v}>{`Tab ${v}`}</Tabs.Tab>
            ))}
          </Tabs.List>
          {["a", "b", "c"].map((v) => (
            <Tabs.Panel key={v} value={v} data-testid={`panel-${v}`}>
              {panel(v)}
            </Tabs.Panel>
          ))}
        </Tabs.Root>
      </Suspense>
    );
  }
  const look = () => {
    const selected = document.querySelector("[role=tab][aria-selected=true]")!.textContent!.at(-1);
    const shown = ["a", "b", "c"].find((v) => {
      const element = screen.queryByTestId(`panel-${v}`);
      // A panel that was shown before stays mounted with `display: none` (tabs.md 5.1).
      return element !== null && getComputedStyle(element).display !== "none";
    });
    const pending = screen.getByTestId("root").hasAttribute("data-pending");
    return `${selected}${shown}${pending ? " pending" : ""}`;
  };
  /** Every state the DOM goes through from now on. */
  const watch = () => {
    seen.length = 0;
    const observer = new MutationObserver(() => {
      const now = look();
      if (seen.at(-1) !== now) seen.push(now);
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true });
    onCleanup(() => observer.disconnect());
  };
  return { App, look, watch, seen };
}

describe("a value, while a Button saves", () => {
  it.each(["uncontrolled", "plain"] as const)(
    "%s: pending until the value is there",
    async (parent) => {
      const { App, look, watch, seen } = tabs(parent);
      const app = await setup(App);
      watch();
      await app.click("Tab b");
      expect(look()).toBe("ba pending");
      await app.answer(0);
      expect(app.saving()).toBe(true);
      expect(look()).toBe("bb");
      await app.end();
      expect(look()).toBe("bb");
      // `act` can render the parent's update before the action's promise has settled.
      expect(seen.filter((state) => state !== "bb pending")).toEqual(["ba pending", "bb"]);
    },
  );

  it.each(["transition", "refuses"] as const)(
    "a parent that %s: pending as long as its answer is not there",
    async (parent) => {
      const { App, look, watch, seen } = tabs(parent);
      const app = await setup(App);
      watch();
      await app.click("Tab b");
      await app.answer(0);
      // The library cannot tell a refusal from an update that React holds.
      expect(look()).toBe("ba pending");
      await app.end();
      const last = parent === "transition" ? "bb" : "aa";
      expect(look()).toBe(last);
      expect(seen).toEqual(["ba pending", last]);
    },
  );

  it.each(["uncontrolled", "plain", "transition"] as const)(
    "%s: no gap between two turns",
    async (parent) => {
      const { App, look, watch, seen } = tabs(parent);
      const app = await setup(App);
      await app.click("Tab b");
      watch();
      await app.click("Tab c");
      await app.answer(0);
      await app.answer(1);
      expect(look()).toBe(parent === "transition" ? "ca pending" : "cc");
      await app.end();
      expect(look()).toBe("cc");
      expect(seen.slice(0, -1).every((state) => state.endsWith("pending"))).toBe(true);
    },
  );

  it.each(["uncontrolled", "plain"] as const)(
    "%s: pending while the new content loads",
    async (parent) => {
      const page = deferred<string>();
      const Page = () => use(page.promise);
      const { App, look, watch, seen } = tabs(parent, (v) => (v === "b" ? <Page /> : v));
      const app = await setup(App);
      watch();
      await app.click("Tab b");
      await app.answer(0);
      expect(look()).toBe("ba pending");
      await app.settle(() => page.resolve("loaded"));
      expect(app.saving()).toBe(true);
      expect(look()).toBe("bb");
      expect(seen).toEqual(["ba pending", "bb"]);
      await app.end();
    },
  );

  it.each(["uncontrolled", "plain"] as const)(
    "%s: new content with a fallback of its own is there when the fallback is",
    async (parent) => {
      const page = deferred<string>();
      const Page = () => use(page.promise);
      const { App, look } = tabs(parent, (v) =>
        v === "b" ? (
          <Suspense fallback={<i data-testid="own-fallback" />}>
            <Page />
          </Suspense>
        ) : (
          v
        ),
      );
      const app = await setup(App);
      await app.click("Tab b");
      await app.answer(0);
      expect(app.saving()).toBe(true);
      expect(screen.getByTestId("own-fallback")).toBeInTheDocument();
      expect(look()).toBe("bb");
      await app.settle(() => page.resolve("loaded"));
      expect(look()).toBe("bb");
      await app.end();
    },
  );

  it.each(PARENTS)("%s: a failure ends it, with the undo", async (parent) => {
    const { App, look, watch, seen } = tabs(parent);
    const app = await setup(App);
    watch();
    await app.click("Tab b");
    await app.answer(0, new Error("offline"));
    expect(app.saving()).toBe(true);
    expect(look()).toBe("aa");
    await app.end();
    expect(seen).toEqual(["ba pending", "aa"]);
  });

  it("the parent changes the value after the answer: that value shows", async () => {
    let change!: (value: string) => void;
    function App({ action }: { readonly action: Action }) {
      const [value, setValue] = useState<string | null>("a");
      change = setValue;
      return (
        <Tabs.Root
          value={value}
          valueChangeAction={async (next) => {
            await action(next);
            setValue(next);
          }}
        >
          <Tabs.List aria-label="T">
            <Tabs.Tab value="a">Tab a</Tabs.Tab>
            <Tabs.Tab value="b">Tab b</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>
      );
    }
    const app = await setup(App);
    await app.click("Tab b");
    await app.answer(0);
    await app.settle(() => change("a"));
    expect(app.saving()).toBe(true);
    expect(screen.getByText("Tab a")).toHaveAttribute("aria-selected", "true");
    await app.end();
  });
});

it("a Button: until its own action has settled", async () => {
  const app = await setup(({ action }) => <Button action={() => action(null)}>Own</Button>);
  const own = () => screen.getByText("Own").hasAttribute("data-pending");
  await app.click("Own");
  expect(own()).toBe(true);
  await app.answer(0);
  expect(app.saving()).toBe(true);
  expect(own()).toBe(false);
  await app.end();
  expect(own()).toBe(false);
});

it("a Close with an action: until the dialog has closed, without a gap", async () => {
  const app = await setup(({ action }) => (
    <Dialog.Root defaultOpen openChangeAction={() => action("close")}>
      <Dialog.Popup data-testid="popup">
        <Dialog.Title>Title</Dialog.Title>
        <Dialog.Close action={() => action("own")}>Done</Dialog.Close>
      </Dialog.Popup>
    </Dialog.Root>
  ));
  const popup = () => screen.getByTestId("popup") as HTMLDialogElement;
  await app.click("Done");
  const gaps: boolean[] = [];
  const observer = new MutationObserver(() =>
    gaps.push(popup().open && !screen.getByText("Done").hasAttribute("data-pending")),
  );
  observer.observe(popup(), { subtree: true, attributes: true });
  await app.answer(0);
  expect(app.calls.map(({ next }) => next)).toEqual(["own", "close"]);
  expect(screen.getByText("Done")).toHaveAttribute("data-pending");
  await app.answer(1);
  observer.disconnect();
  expect(app.saving()).toBe(true);
  expect(popup().open).toBe(false);
  expect(gaps).not.toContain(true);
  await app.end();
});

it("a NumberField whose commit failed keeps the number as its draft, and is not pending", async () => {
  const app = await setup(({ action }) => (
    <NumberField.Root data-testid="root" defaultValue={5} valueCommitAction={action}>
      <NumberField.Input aria-label="N" />
      <NumberField.Increment>+</NumberField.Increment>
    </NumberField.Root>
  ));
  const input = screen.getByLabelText<HTMLInputElement>("N");
  await app.settle(() => void fireEvent.keyDown(input, { key: "ArrowUp" }));
  expect(screen.getByTestId("root")).toHaveAttribute("data-pending");
  await app.answer(0, new Error("offline"));
  expect(app.saving()).toBe(true);
  expect(input.value).toBe("6");
  expect(screen.getByTestId("root")).not.toHaveAttribute("data-pending");
  await app.end();
  expect(input.value).toBe("6");
});

it.each(["removed", "failed"] as const)("a TagGroup: a tag that is %s", async (how) => {
  function App({ action }: { readonly action: Action }) {
    const [tags, setTags] = useState(["x", "y"]);
    return (
      <TagGroup.Root
        removeAction={async (value) => {
          await action(value);
          setTags((prev) => prev.filter((tag) => tag !== value));
        }}
      >
        <TagGroup.List aria-label="T" data-testid="list">
          {tags.map((tag) => (
            <TagGroup.Tag key={tag} value={tag}>
              {tag}
              <TagGroup.Remove>{`Remove ${tag}`}</TagGroup.Remove>
            </TagGroup.Tag>
          ))}
        </TagGroup.List>
      </TagGroup.Root>
    );
  }
  const app = await setup(App);
  await app.click("Remove x");
  expect(screen.queryByText("Remove x")).toBeNull();
  expect(screen.getByTestId("list")).toHaveAttribute("data-pending");
  await app.answer(0, how === "failed" ? new Error("offline") : undefined);
  expect(app.saving()).toBe(true);
  expect(screen.queryByText("Remove x") !== null).toBe(how === "failed");
  expect(screen.getByTestId("list")).not.toHaveAttribute("data-pending");
  await app.end();
  expect(screen.queryByText("Remove x") !== null).toBe(how === "failed");
});

it.each(["removed", "failed"] as const)("a FileUpload: a file that is %s", async (how) => {
  const app = await setup(({ action }) => (
    <FileUpload.Root multiple uploadAction={() => "id"} removeAction={action}>
      <FileUpload.Trigger>Choose</FileUpload.Trigger>
      <FileUpload.List data-testid="list">
        {({ items }) =>
          items.map((item) => (
            <FileUpload.Item key={item.id} item={item}>
              <FileUpload.Remove>{`Remove ${item.file.name}`}</FileUpload.Remove>
            </FileUpload.Item>
          ))
        }
      </FileUpload.List>
    </FileUpload.Root>
  ));
  await pick([textFile("x"), textFile("y")]);
  await app.click("Remove x");
  expect(screen.queryByText("Remove x")).toBeNull();
  expect(screen.getByTestId("list")).toHaveAttribute("data-pending");
  await app.answer(0, how === "failed" ? new Error("offline") : undefined);
  expect(app.saving()).toBe(true);
  expect(screen.queryByText("Remove x") !== null).toBe(how === "failed");
  expect(screen.getByTestId("list")).not.toHaveAttribute("data-pending");
  await app.end();
  expect(screen.queryByText("Remove x") !== null).toBe(how === "failed");
});

it("a tag whose removal failed is removed again, still during the save", async () => {
  const app = await setup(({ action }) => (
    <TagGroup.Root removeAction={action}>
      <TagGroup.List aria-label="T">
        <TagGroup.Tag value="x">
          x<TagGroup.Remove>Remove x</TagGroup.Remove>
        </TagGroup.Tag>
      </TagGroup.List>
    </TagGroup.Root>
  ));
  await app.click("Remove x");
  await app.answer(0, new Error("offline"));
  await app.click("Remove x");
  expect(app.calls).toHaveLength(2);
  expect(screen.queryByText("Remove x")).toBeNull();
  await app.answer(1, new Error("offline"));
  expect(screen.getByText("Remove x")).toBeInTheDocument();
  await app.end();
});

it("an Accordion item is pending with its Root while the content of its panel loads", async () => {
  const page = deferred<string>();
  const Page = () => use(page.promise);
  const app = await setup(({ action }) => (
    <Suspense fallback={<i data-testid="fallback" />}>
      <Accordion.Root data-testid="root" defaultValue={[]} valueChangeAction={action}>
        <Accordion.Item value="x" data-testid="item">
          <Accordion.Trigger>Section</Accordion.Trigger>
          <Accordion.Panel>{({ open }) => open && <Page />}</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>
    </Suspense>
  ));
  const pending = () =>
    ["root", "item"].map((id) => screen.getByTestId(id).hasAttribute("data-pending"));
  await app.click("Section");
  expect(pending()).toEqual([true, true]);
  await app.answer(0);
  expect(screen.queryByTestId("fallback")).toBeNull();
  expect(screen.getByTestId("item")).not.toHaveAttribute("open");
  expect(pending()).toEqual([true, true]);
  await app.settle(() => page.resolve("loaded"));
  expect(app.saving()).toBe(true);
  expect(screen.getByTestId("item")).toHaveAttribute("open");
  expect(pending()).toEqual([false, false]);
  await app.end();
});

it("two changes that cancel out, both held by the parent: their commit shows no pending", async () => {
  let updates = 0;
  function App() {
    const [state, setState] = useState({ on: false, updates: 0 });
    updates = state.updates;
    return (
      <Toggle
        pressed={state.on}
        pressedChangeAction={(on) => {
          startTransition(() => setState((prev) => ({ on, updates: prev.updates + 1 })));
        }}
      >
        Bold
      </Toggle>
    );
  }
  const app = await setup(App);
  const toggle = screen.getByText("Bold");
  await app.click("Bold");
  expect(toggle).toHaveAttribute("data-pending");
  await app.click("Bold");
  expect(toggle).not.toHaveAttribute("data-pending");
  expect(updates).toBe(0);
  const changed: (string | null)[] = [];
  const observer = new MutationObserver((records) =>
    changed.push(...records.map((record) => record.attributeName)),
  );
  observer.observe(toggle, { attributes: true });
  onCleanup(() => observer.disconnect());
  await app.end();
  expect(updates).toBe(2);
  expect(changed).toEqual([]);
  expect(toggle).toHaveAttribute("aria-pressed", "false");
});

// The exception (2.3 item 5): the form's status is React's, which holds it until the save ends.
it.each(["useActionState", "useState"] as const)(
  "a Form with its errors in %s, while a Button saves",
  async (kind) => {
    type Errors = Record<string, string>;
    function App({ action }: { readonly action: Action }) {
      const [state, setState] = useState<Errors>({});
      const [result, dispatch] = useActionState(async (): Promise<Errors> => {
        await action(null);
        return { name: "Taken" };
      }, {});
      return (
        <Form.Root
          data-testid="form"
          errors={kind === "useState" ? state : result}
          action={
            kind === "useState"
              ? async () => {
                  await action(null);
                  setState({ name: "Taken" });
                }
              : dispatch
          }
        >
          <Field.Root name="name">
            <Field.Label>Name</Field.Label>
            <Field.Control />
            <Field.Error />
          </Field.Root>
          <Form.Submit>Send</Form.Submit>
        </Form.Root>
      );
    }
    const app = await setup(App);
    await app.click("Send");
    await app.answer(0);
    expect(app.saving()).toBe(true);
    // An ordinary update shows the message now; the result of `useActionState` is held.
    expect(screen.queryByText("Taken") !== null).toBe(kind === "useState");
    expect(screen.getByTestId("form")).toHaveAttribute("data-pending");
    expect(screen.getByLabelText("Name")).not.toHaveFocus();
    await app.end();
    expect(screen.getByText("Taken")).toBeInTheDocument();
    expect(screen.getByTestId("form")).not.toHaveAttribute("data-pending");
    expect(screen.getByLabelText("Name")).toHaveFocus();
  },
);

describe.each(["Slider", "NumberField"] as const)(
  "a controlled %s that takes only the steps",
  (kind) => {
    const start = async (parent: "plain" | "transition" | "refuses") => {
      const app = await setup(({ action }) => {
        const [value, setValue] = useState(5);
        const step = async (next: number | null) => {
          await action(next);
          if (parent === "plain") setValue(next!);
          if (parent === "transition") startTransition(() => setValue(next!));
        };
        return kind === "Slider" ? (
          <Slider.Root data-testid="root" value={value} valueChangeAction={step}>
            <Parts count={1} />
          </Slider.Root>
        ) : (
          <NumberField.Root data-testid="root" value={value} valueChangeAction={step}>
            <NumberField.Input aria-label="N" />
          </NumberField.Root>
        );
      });
      const input = () =>
        kind === "Slider" ? thumbInput() : screen.getByLabelText<HTMLInputElement>("N");
      const look = () =>
        `${input().value}${screen.getByTestId("root").hasAttribute("data-pending") ? " pending" : ""}`;
      const change = () =>
        app.settle(() => {
          if (kind === "Slider") press(input(), 6);
          else fireEvent.keyDown(input(), { key: "ArrowUp" });
        });
      return { ...app, look, change };
    };

    it("is pending until the parent has the value, not until the save ends", async () => {
      const app = await start("plain");
      await app.change();
      expect(app.look()).toBe("6 pending");
      await app.answer(0);
      expect(app.saving()).toBe(true);
      expect(app.look()).toBe("6");
      await app.end();
      expect(app.look()).toBe("6");
    });

    it("waits for a parent that sets it in a transition", async () => {
      const app = await start("transition");
      await app.change();
      await app.answer(0);
      expect(app.saving()).toBe(true);
      expect(app.look()).toBe("6 pending");
      await app.end();
      expect(app.look()).toBe("6");
    });

    it("is pending during its own step, whichever ends first, and shows a refusal", async () => {
      const app = await start("refuses");
      await app.end();
      await app.change();
      expect(app.look()).toBe("6 pending");
      await app.answer(0);
      expect(app.look()).toBe("5");
    });

    it("with nothing else pending: its own step does not end it early", async () => {
      const app = await start("plain");
      await app.end();
      await app.change();
      expect(app.look()).toBe("6 pending");
      await app.answer(0);
      expect(app.look()).toBe("6");
    });

    it("the save ends during the step: pending until the step is done", async () => {
      const app = await start("plain");
      await app.change();
      await app.end();
      expect(app.look()).toBe("6 pending");
      await app.answer(0);
      expect(app.look()).toBe("6");
    });
  },
);

describe("a TagGroup whose app puts a removed tag back during the save", () => {
  function start(parent: "plain" | "transition" | "before") {
    return setup(({ action }) => {
      const [tags, setTags] = useState(["x", "y"]);
      const without = () => setTags((prev) => prev.filter((tag) => tag !== "x"));
      return (
        <>
          <TagGroup.Root
            removeAction={async (value) => {
              if (parent === "before") without();
              await action(value);
              if (parent === "plain") without();
              if (parent === "transition") startTransition(without);
            }}
          >
            <TagGroup.List aria-label="T">
              {tags.map((tag) => (
                <TagGroup.Tag key={tag} value={tag}>
                  {tag}
                  <TagGroup.Remove>{`Remove ${tag}`}</TagGroup.Remove>
                </TagGroup.Tag>
              ))}
            </TagGroup.List>
          </TagGroup.Root>
          <button onClick={() => setTags(["x", "y"])}>Undo</button>
        </>
      );
    });
  }

  it("it shows at once, and can be removed again", async () => {
    const app = await start("plain");
    await app.click("Remove x");
    await app.answer(0);
    expect(screen.queryByText("Remove x")).toBeNull();
    await app.click("Undo");
    expect(app.saving()).toBe(true);
    expect(screen.getByText("Remove x")).toBeInTheDocument();
    await app.click("Remove x");
    expect(app.calls).toHaveLength(2);
    expect(screen.queryByText("Remove x")).toBeNull();
    await app.answer(1);
    await app.end();
    expect(screen.queryByText("Remove x")).toBeNull();
  });

  it("put back while its own action runs: it shows when that has settled", async () => {
    const app = await start("before");
    await app.click("Remove x");
    await app.click("Undo");
    expect(screen.queryByText("Remove x")).toBeNull();
    await app.answer(0);
    expect(app.saving()).toBe(true);
    expect(screen.getByText("Remove x")).toBeInTheDocument();
    await app.end();
    expect(screen.getByText("Remove x")).toBeInTheDocument();
  });

  it("a tag that the app removes in a transition does not flash", async () => {
    const app = await start("transition");
    await app.click("Remove x");
    const seen: boolean[] = [];
    const observer = new MutationObserver(() => seen.push(screen.queryByText("Remove x") !== null));
    observer.observe(document.body, { subtree: true, childList: true, attributes: true });
    onCleanup(() => observer.disconnect());
    await app.answer(0);
    expect(app.saving()).toBe(true);
    await app.end();
    observer.disconnect();
    expect(seen).not.toContain(true);
    expect(screen.queryByText("Remove x")).toBeNull();
  });
});
