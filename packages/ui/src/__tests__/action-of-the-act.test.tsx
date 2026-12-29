// A call that waited is the call that the user asked for (conventions 2.5 rules 4 and 6): the action,
// and the value it is given, are those of the act. Here a component stays mounted while the app shows
// another record in it, and `save(record.id, next)` must not write to that one. When the user acts
// there as well, a `key` per record is needed (the last describe).
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../button/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { isActionPending } from "../internal/action/pending-actions.js";
import { MultiSelect } from "../multi-select/index.js";
import { Switch } from "../switch/index.js";
import { TagGroup } from "../tag-group/index.js";
import { TextField } from "../text-field/index.js";
import { deferred, flushTasks } from "./helpers.js";

type Save = (id: string, ...what: unknown[]) => Promise<void>;
type Id = "A" | "B";

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
});

const click = (element: Element) => act(async () => void fireEvent.click(element));
const press = (name: string) => click(screen.getByRole("button", { name }));

/** One value per record, and `set(id, value)`. */
function useRecords<T>(a: T, b: T) {
  const [records, setRecords] = useState<Record<Id, T>>({ A: a, B: b });
  return [
    records,
    (id: Id, to: (old: T) => T) => setRecords((all) => ({ ...all, [id]: to(all[id]) })),
  ] as const;
}

interface Case {
  readonly name: string;
  readonly App: (props: { id: Id; save: Save }) => ReactNode;
  /** Two acts of the user: the first is called, the second waits. */
  readonly acts: () => Promise<void>;
  readonly calls: readonly (readonly unknown[])[];
}

const cases: readonly Case[] = [
  {
    name: "Switch",
    App: function App({ id, save }) {
      const [on, set] = useRecords(false, true);
      return (
        <Switch
          aria-label="On"
          checked={on[id]}
          checkedChangeAction={async (next) => {
            await save(id, next);
            set(id, () => next);
          }}
        />
      );
    },
    acts: async () => {
      for (let i = 0; i < 2; i++) await click(screen.getByRole("switch"));
    },
    calls: [
      ["A", true],
      ["A", false],
    ],
  },
  {
    name: "TextField, valueCommitAction",
    App: function App({ id, save }) {
      const [text, set] = useRecords("a", "b");
      return (
        <TextField
          aria-label="Name"
          value={text[id]}
          valueCommitAction={async (next) => {
            await save(id, next);
            set(id, () => next);
          }}
        />
      );
    },
    acts: async () => {
      for (const value of ["one", "two"]) {
        const input = screen.getByRole("textbox");
        await act(async () => {
          fireEvent.input(input, { target: { value } });
          fireEvent.keyDown(input, { key: "Enter" });
        });
      }
    },
    calls: [
      ["A", "one"],
      ["A", "two"],
    ],
  },
  {
    name: "TagGroup",
    App: function App({ id, save }) {
      const [tags, set] = useRecords(["x", "y"], ["x", "z"]);
      return (
        <TagGroup.Root
          removeAction={async (tag) => {
            await save(id, tag);
            set(id, (tags) => tags.filter((other) => other !== tag));
          }}
        >
          <TagGroup.List aria-label="Tags">
            {tags[id].map((tag) => (
              <TagGroup.Tag key={tag} value={tag}>
                {tag}
                <TagGroup.Remove aria-label={`Remove ${tag}`} />
              </TagGroup.Tag>
            ))}
          </TagGroup.List>
        </TagGroup.Root>
      );
    },
    acts: async () => {
      await press("Remove y");
      await press("Remove x");
    },
    calls: [
      ["A", "y"],
      ["A", "x"],
    ],
  },
  {
    name: "Dialog, openChangeAction",
    App: function App({ id, save }) {
      const [open, set] = useRecords(true, false);
      return (
        <Dialog.Root
          open={open[id]}
          openChangeAction={async (next) => {
            await save(id, next);
            set(id, () => next);
          }}
        >
          <Dialog.Trigger>Open</Dialog.Trigger>
          <Dialog.Popup aria-label="Edit">
            <Dialog.Close>Close</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      );
    },
    acts: async () => {
      await press("Close");
      await flushTasks(2);
      await click(screen.getByText("Open"));
      await flushTasks(2);
    },
    calls: [
      ["A", false],
      ["A", true],
    ],
  },
  {
    name: "Form, save.bind(null, id)",
    App: ({ id, save }) => (
      <Form.Root
        action={(async (id: string, data: FormData) => save(id, data.get("title"))).bind(null, id)}
      >
        <input aria-label="Title" name="title" />
        <button>Save</button>
      </Form.Root>
    ),
    acts: async () => {
      for (const value of ["one", "two"]) {
        fireEvent.input(screen.getByLabelText("Title"), { target: { value } });
        await press("Save");
      }
    },
    calls: [
      ["A", "one"],
      ["A", "two"],
    ],
  },
];

describe("another record is shown while an act waits", () => {
  for (const later of ["another record", "the component gone"])
    it.each(cases)(`$name: ${later}`, async ({ App, acts, calls }) => {
      const runs = [deferred(), deferred()];
      let called = 0;
      const save = vi.fn<Save>(() => runs[called++]!.promise);
      const { rerender } = render(<App id="A" save={save} />);
      await flushTasks(2);
      await acts();
      expect(save.mock.calls).toEqual([calls[0]]);
      rerender(later === "another record" ? <App id="B" save={save} /> : <i />);
      for (const run of runs) await act(async () => run.resolve());
      expect(save.mock.calls).toEqual(calls);
      expect(isActionPending()).toBe(false);
    });
});

const VALUES = ["x", "a", "b", "p"];

/** `most`: how many the record may have; the Field's `validate` closes over it. */
const sets: readonly [
  string,
  (props: {
    value: string[];
    most: number;
    change: (next: string[], details: { readonly valid: boolean }) => unknown;
  }) => ReactNode,
][] = [
  [
    "CheckboxGroup",
    ({ value, most, change }) => (
      <Field.Root
        name="tags"
        validate={(_, data) => (data.getAll("tags").length > most ? "!" : null)}
      >
        <CheckboxGroup.Root aria-label="Tags" value={value} valueChangeAction={change}>
          {VALUES.map((v) => (
            <CheckboxGroup.Item key={v} value={v} aria-label={v} data-testid={v} />
          ))}
        </CheckboxGroup.Root>
      </Field.Root>
    ),
  ],
  [
    "MultiSelect",
    ({ value, most, change }) => (
      <Field.Root
        name="tags"
        validate={(_, data) => (data.getAll("tags").length > most ? "!" : null)}
      >
        <MultiSelect.Root defaultOpen value={value} valueChangeAction={change}>
          <MultiSelect.Trigger aria-label="Tags" />
          <MultiSelect.Popup>
            <MultiSelect.List aria-label="Tags">
              {VALUES.map((v) => (
                <MultiSelect.Option key={v} value={v} data-testid={v}>
                  {v}
                </MultiSelect.Option>
              ))}
            </MultiSelect.List>
          </MultiSelect.Popup>
        </MultiSelect.Root>
      </Field.Root>
    ),
  ],
];

describe.each(sets)("%s: the `next` of a change that waited", (_name, Tags) => {
  /** Presses `a` (called) and `b` (waits) on a set that holds `x`. */
  async function start() {
    vi.stubGlobal("reportError", vi.fn());
    const runs = [deferred(), deferred()];
    const seen: unknown[] = [];
    const ui = (id: Id, value: string[], most: number) => (
      <form>
        <Tags
          value={value}
          most={most}
          change={(next, { valid }) => {
            seen.push([id, [...next].sort().join(""), valid]);
            return runs[seen.length - 1]!.promise;
          }}
        />
      </form>
    );
    const { rerender } = render(ui("A", ["x"], 2));
    await flushTasks(2);
    await click(screen.getByTestId("a"));
    await click(screen.getByTestId("b"));
    expect(seen).toEqual([["A", "ax", true]]);
    return {
      runs,
      seen,
      show: (...args: Parameters<typeof ui>) => rerender(ui(...args)),
      leave: () => rerender(<i />),
    };
  }

  it("another record is shown: its value is not in it, and `valid` is of the act", async () => {
    const { runs, seen, show } = await start();
    show("B", ["p"], 9);
    await act(async () => runs[0]!.resolve());
    expect(seen[1]).toEqual(["A", "abx", false]);
    await act(async () => runs[1]!.resolve());
  });

  it.each(["another record", "nothing"])(
    "the first one failed, and %s is shown: rebuilt without it, checked with the `validate` of the act",
    async (later) => {
      const { runs, seen, show, leave } = await start();
      if (later === "nothing") leave();
      else show("B", ["p"], 0);
      await act(async () => runs[0]!.reject(new Error("no")));
      expect(seen[1]).toEqual(["A", "bx", true]);
      await act(async () => runs[1]!.resolve());
    },
  );

  // It cannot be told from another record: what the user saw when they made the change is saved.
  it("the parent clears the set meanwhile: `next` is still that of the act", async () => {
    const { runs, seen, show } = await start();
    show("A", [], 9);
    await act(async () => runs[0]!.resolve());
    expect(seen[1]).toEqual(["A", "abx", false]);
    await act(async () => runs[1]!.resolve());
  });
});

it("a change that the parent took, and has removed since, is not in the `next` of one that waits", async () => {
  const saving = deferred();
  const runs = [deferred(), deferred()];
  const seen: string[] = [];
  function App() {
    const [value, setValue] = useState<readonly string[]>([]);
    return (
      <>
        <Button action={() => saving.promise}>Save</Button>
        <button onClick={() => setValue([])}>Clear</button>
        <CheckboxGroup.Root
          aria-label="Tags"
          value={value}
          valueChangeAction={(next) => {
            if (next.includes("x") && next.length === 1) return setValue(next);
            seen.push([...next].join(""));
            return runs[seen.length - 1]!.promise;
          }}
        >
          {["x", "a", "b"].map((v) => (
            <CheckboxGroup.Item key={v} value={v} aria-label={v} data-testid={v} />
          ))}
        </CheckboxGroup.Root>
      </>
    );
  }
  render(<App />);
  await press("Save"); // React holds every patch until it is done
  await click(screen.getByTestId("x"));
  await press("Clear");
  await click(screen.getByTestId("a"));
  await click(screen.getByTestId("b"));
  for (const run of [...runs, saving]) await act(async () => run.resolve());
  expect(seen).toEqual(["a", "ab"]);
});

// Another record cannot be told from a render of the same one: without `key={id}` the change made on B
// is one more change of the same control (conventions 2.5 rule 4).
describe.each([true, false])("the user acts on both records; a `key` per record: %s", (keyed) => {
  /** Calls the action in order; `finish` lets every call succeed. */
  function start(App: (props: { id: Id; save: Save }) => ReactNode) {
    const calls: string[] = [];
    const runs: (() => void)[] = [];
    const save: Save = (id, what) => {
      calls.push(`${id} ${String(what)}`);
      return new Promise((resolve) => runs.push(resolve));
    };
    const ui = (id: Id) => <App id={id} save={save} />;
    const { rerender } = render(ui("A"));
    return {
      calls,
      show: async (id: Id) => {
        rerender(ui(id));
        await flushTasks(2);
      },
      finish: async () => {
        for (let run = runs.shift(); run !== undefined; run = runs.shift()) {
          await act(async () => run!());
          await flushTasks(2);
        }
        expect(isActionPending()).toBe(false);
      },
    };
  }

  it("a value: without it, the change of A that waits is replaced", async () => {
    const { calls, show, finish } = start(function App({ id, save }) {
      const [on, set] = useRecords(false, false);
      return (
        <Switch
          key={keyed ? id : undefined}
          aria-label="On"
          checked={on[id]}
          checkedChangeAction={async (next) => {
            await save(id, next);
            set(id, () => next);
          }}
        />
      );
    });
    for (let i = 0; i < 2; i++) await click(screen.getByRole("switch"));
    await show("B");
    await click(screen.getByRole("switch"));
    await finish();
    expect([...calls].sort()).toEqual(
      keyed ? ["A false", "A true", "B true"] : ["A true", "B true"],
    );
  });

  it("a set: without it, B is saved with the item of A", async () => {
    const { calls, show, finish } = start(function App({ id, save }) {
      const [items, set] = useRecords<readonly string[]>([], ["p"]);
      return (
        <CheckboxGroup.Root
          key={keyed ? id : undefined}
          aria-label="Items"
          value={items[id]}
          valueChangeAction={async (next) => {
            await save(id, next.join(""));
            set(id, () => next);
          }}
        >
          {["a", "p", "q"].map((v) => (
            <CheckboxGroup.Item key={v} value={v} aria-label={v} data-testid={v} />
          ))}
        </CheckboxGroup.Root>
      );
    });
    await click(screen.getByTestId("a"));
    await show("B");
    await click(screen.getByTestId("q"));
    await finish();
    expect(calls).toEqual(["A a", keyed ? "B pq" : "B apq"]);
  });

  it("an overlay: without it, the close of B counts as the one of A and is not told", async () => {
    const { calls, show, finish } = start(function App({ id, save }) {
      const [open, set] = useRecords(true, true);
      return (
        <Dialog.Root
          key={keyed ? id : undefined}
          open={open[id]}
          openChangeAction={async (next) => {
            await save(id, next);
            set(id, () => next);
          }}
        >
          <Dialog.Trigger>Open</Dialog.Trigger>
          <Dialog.Popup aria-label="Edit">
            <Dialog.Close>Close</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      );
    });
    await flushTasks(2);
    await press("Close");
    await show("B");
    if (!keyed) await click(screen.getByText("Open")); // B is hidden by the close of A
    await flushTasks(2);
    await press("Close");
    await finish();
    expect(calls).toEqual(keyed ? ["A false", "B false"] : ["A false"]);
  });

  it("a form: without it, the same data for B is a repeat", async () => {
    const { calls, show, finish } = start(({ id, save }) => (
      <Form.Root key={keyed ? id : undefined} action={() => save(id, "approved")}>
        <button>Approve</button>
      </Form.Root>
    ));
    await press("Approve");
    await show("B");
    await press("Approve");
    await finish();
    expect(calls).toEqual(keyed ? ["A approved", "B approved"] : ["A approved"]);
  });
});
