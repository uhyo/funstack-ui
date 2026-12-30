// What the event log withholds (#293, conventions 16.7, testing.md 10.1 "Event log"), jsdom. A
// typed state (TextField, NumberField, every value of a Combobox with `allowCustomValue`) logs its
// commit without the text; `typedValues` on a provider around it turns the text on; a password,
// one-time-code or card field never carries it. Withheld means an absent key, and nothing else in
// the entry leads to the text.
import { act, render, screen } from "@testing-library/react";
import type { ReactNode, Ref } from "react";
import { describe, expect, it } from "vitest";
import { combobox } from "../__tests__/event-log-rows.js";
import { flushTasks, hydrateFromServer, setupUser, silenceErrors } from "../__tests__/helpers.js";
import { Checkbox } from "../checkbox/index.js";
import { Combobox } from "../combobox/index.js";
import { NumberField } from "../number-field/index.js";
import { TextField } from "../text-field/index.js";
import { EventLogProvider } from "./index.js";
import type { EventLogEntry, EventLogProviderProps } from "./index.js";

type User = ReturnType<typeof setupUser>;

/** The keys every request entry has; a withheld entry has these and no other. */
const BASE_KEYS = ["component", "kind", "reason", "scope", "state"];

/** Every primitive reachable from `value` through any own key, enumerable or not. */
function leaves(value: unknown, seen = new Set<unknown>()): unknown[] {
  if (typeof value === "function") throw new Error("a function in an entry");
  if (typeof value !== "object" || value === null) return [value];
  if (seen.has(value)) return [];
  seen.add(value);
  // Plain data only: no Proxy-backed `details`, no element, no event, no class instance.
  expect([Object.prototype, Array.prototype]).toContain(Object.getPrototypeOf(value));
  // The virtual members of a `details` object (conventions 2.2) are not own keys.
  for (const key of ["event", "reject", "keepDraft", "valid", "custom", "source"]) {
    expect(key in value).toBe(false);
  }
  return Reflect.ownKeys(value).flatMap((key) => [
    String(key),
    ...leaves((value as Record<PropertyKey, unknown>)[key], seen),
  ]);
}

function expectWithheld(entry: EventLogEntry, ...texts: readonly string[]): void {
  expect(Reflect.ownKeys(entry).sort()).toEqual(BASE_KEYS);
  const all = leaves(entry).map(String);
  for (const text of texts) expect(all.filter((leaf) => leaf.includes(text))).toEqual([]);
}

/** Renders `ui` under a root listener and an inner provider with `inner`'s props. */
function wrap(entries: EventLogEntry[], ui: ReactNode, inner: EventLogProviderProps = {}) {
  return (
    <EventLogProvider onEvent={(entry) => entries.push(entry)}>
      <EventLogProvider {...inner}>
        <form data-testid="form">{ui}</form>
      </EventLogProvider>
      <button type="button">Elsewhere</button>
    </EventLogProvider>
  );
}

const values = (entries: readonly EventLogEntry[]) => entries.filter((e) => e.state === "value");
const input = () => screen.getByTestId<HTMLInputElement>("input");
const leave = (user: User) => user.click(screen.getByRole("button", { name: "Elsewhere" }));
const reset = async () => {
  await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
  await flushTasks(2);
};

const FIELDS = [
  {
    name: "TextField",
    render: (props: object = {}) => (
      <TextField aria-label="F" data-testid="input" defaultValue="7000" {...props} />
    ),
    /** What the entries carry when the text is asked for. */
    initial: "7000",
    typed: "4111",
  },
  {
    name: "NumberField",
    render: (props: object = {}) => (
      <NumberField.Root defaultValue={7000} format={{ useGrouping: false }}>
        <NumberField.Input aria-label="F" data-testid="input" {...props} />
      </NumberField.Root>
    ),
    initial: 7000,
    typed: 4111,
  },
] as const;

async function typeInto(user: User, text = "4111") {
  await user.clear(input());
  await user.type(input(), text);
}

describe.each(FIELDS)("$name", (field) => {
  it("withholds by default: a blur, the commit key and a form reset", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    render(wrap(entries, field.render()));
    await typeInto(user);
    await leave(user);
    await typeInto(user, "4222");
    await user.keyboard("{Enter}");
    await flushTasks(2);
    await reset();
    expect(entries.map((e) => e.reason)).toEqual(["activate", "activate", "platform"]);
    for (const entry of entries) expectWithheld(entry, "4111", "4222", "7000");
  });

  it("carries the text of the same three under typedValues", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    render(wrap(entries, field.render(), { typedValues: true, id: "search" }));
    await typeInto(user);
    await leave(user);
    await reset();
    expect(entries.map((e) => [e.value, e.reason, e.scope])).toEqual([
      [field.typed, "activate", ["search"]],
      [field.initial, "platform", ["search"]],
    ]);
    for (const entry of entries) expect(entry).not.toHaveProperty("added");
  });

  it.each([
    ["withheld", undefined, {}],
    ["carried under typedValues", true, {}],
    ["withheld under typedValues with a card token", true, { autoComplete: "cc-number" }],
  ])("a value found at mount is %s", async (_, typedValues, props) => {
    const entries: EventLogEntry[] = [];
    await hydrateFromServer(wrap(entries, field.render(props), { typedValues }), {
      mutate: (container) => {
        container.querySelector<HTMLInputElement>('[data-testid="input"]')!.value = "4111";
      },
      flush: () => flushTasks(2),
    });
    expect(entries.map((e) => e.reason)).toEqual(["platform"]);
    if (typedValues && !("autoComplete" in props)) expect(entries[0]!.value).toBe(field.typed);
    else expectWithheld(entries[0]!, "4111");
  });

  describe("a secret field withholds under typedValues, with and without an action", () => {
    it.each([
      "current-password",
      "new-password",
      "one-time-code",
      "cc-number",
      "cc-csc",
      "cc-exp",
      "cc-exp-month",
      "cc-name",
      "cc-type",
      "section-pay billing cc-number",
      "username webauthn CURRENT-PASSWORD",
      "  new-password\n",
    ])("autocomplete=%j", async (autoComplete) => {
      const user = setupUser();
      const entries: EventLogEntry[] = [];
      render(wrap(entries, field.render({ autoComplete }), { typedValues: true }));
      await typeInto(user);
      await leave(user);
      await reset();
      expect(entries).toHaveLength(2);
      for (const entry of entries) expectWithheld(entry, "4111", "7000");
    });

    it("a token that is not on the list carries", async () => {
      const user = setupUser();
      const entries: EventLogEntry[] = [];
      render(
        wrap(entries, field.render({ autoComplete: "section-cc-x name" }), { typedValues: true }),
      );
      await typeInto(user);
      await leave(user);
      expect(entries[0]!.value).toBe(field.typed);
    });
  });
});

describe("TextField secrets", () => {
  function PasswordField({ type, token }: { type: "password" | "text"; token?: string }) {
    return <TextField aria-label="P" data-testid="input" type={type} autoComplete={token} />;
  }

  it('type="password" withholds under typedValues; the type is read at the commit', async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    const ui = (type: "password" | "text", token?: string) =>
      wrap(entries, <PasswordField type={type} token={token} />, { typedValues: true });
    const { rerender } = render(ui("password"));
    await user.type(input(), "hunter2");
    await leave(user);
    // Typed while shown, committed while hidden.
    rerender(ui("text"));
    await user.type(input(), "A");
    rerender(ui("password"));
    await leave(user);
    // Shown as text with its token, as the docs ask for.
    rerender(ui("text", "current-password"));
    await user.type(input(), "B");
    await leave(user);
    expect(entries).toHaveLength(3);
    for (const entry of entries) expectWithheld(entry, "hunter2");
    // Without a token nothing says it is a password (16.7 item 4, the documented limit).
    rerender(ui("text"));
    await user.type(input(), "C");
    await leave(user);
    expect(entries[3]!.value).toBe("hunter2ABC");
  });

  it("a <textarea> with a token withholds; an uppercase type counts", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    const { unmount } = render(
      wrap(
        entries,
        <TextField
          aria-label="P"
          data-testid="input"
          render={<textarea autoComplete="cc-csc" />}
        />,
        { typedValues: true },
      ),
    );
    await user.type(input(), "4111");
    await leave(user);
    unmount();
    render(
      wrap(entries, <TextField aria-label="P" data-testid="input" type="PASSWORD" />, {
        typedValues: true,
      }),
    );
    await user.type(input(), "4111");
    await leave(user);
    expect(entries).toHaveLength(2);
    for (const entry of entries) expectWithheld(entry, "4111");
  });

  it("a <textarea> without a token carries its text under typedValues", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    const area = <TextField aria-label="P" data-testid="input" render={<textarea />} />;
    render(wrap(entries, area, { typedValues: true }));
    await user.type(input(), "note");
    await leave(user);
    expect(entries.map((e) => e.value)).toEqual(["note"]);
  });

  it("an invalid draft logs nothing", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    render(wrap(entries, <TextField aria-label="P" data-testid="input" pattern="[0-9]+" />));
    await user.type(input(), "hunter2");
    await leave(user);
    expect(entries).toEqual([]);
  });
});

describe("typedValues on nested providers", () => {
  const text = <TextField aria-label="F" data-testid="input" />;
  const nest = (list: readonly EventLogProviderProps[], ui: ReactNode) =>
    list.reduceRight((inner, props) => <EventLogProvider {...props}>{inner}</EventLogProvider>, ui);

  it.each<[string, readonly EventLogProviderProps[], boolean]>([
    ["inherited through an id-only provider", [{ typedValues: true }, { id: "x" }], true],
    ["off again under false", [{ typedValues: true }, { typedValues: false }], false],
    [
      "off through an id-only provider under false",
      [{ typedValues: true }, { typedValues: false }, { id: "x" }],
      false,
    ],
    ["on again under true", [{ typedValues: false }, { typedValues: true }], true],
    ["undefined inherits", [{ typedValues: true }, { typedValues: undefined, id: "x" }], true],
    ["false alone", [{ typedValues: false }], false],
  ])("%s", async (_, providers, carried) => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    render(wrap(entries, nest(providers, text)));
    await user.type(input(), "hunter2");
    await leave(user);
    expect(entries).toHaveLength(1);
    if (carried) expect(entries[0]!.value).toBe("hunter2");
    else expectWithheld(entries[0]!, "hunter2");
  });

  it("belongs to the place: a listener's own provider with typedValues={false} below it", async () => {
    // The listener that has `typedValues` gets no text from a subtree that turned it off, and
    // every listener gets the same object.
    const user = setupUser();
    const outer: EventLogEntry[] = [];
    const inner: EventLogEntry[] = [];
    render(
      <EventLogProvider typedValues onEvent={(e) => outer.push(e)}>
        <EventLogProvider typedValues={false} onEvent={(e) => inner.push(e)}>
          {text}
        </EventLogProvider>
        <button type="button">Elsewhere</button>
      </EventLogProvider>,
    );
    await user.type(input(), "hunter2");
    await leave(user);
    expect(outer).toHaveLength(1);
    expect(outer[0]).toBe(inner[0]);
    expectWithheld(outer[0]!, "hunter2");
  });

  it("a changed typedValues applies from the next commit", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    const { rerender } = render(wrap(entries, text, { typedValues: true }));
    await user.type(input(), "a");
    await leave(user);
    rerender(wrap(entries, text, { typedValues: false }));
    await user.type(input(), "b");
    await leave(user);
    expect(entries[0]!.value).toBe("a");
    expectWithheld(entries[1]!, "ab");
  });

  it("chosen values do not depend on it", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    render(wrap(entries, <Checkbox aria-label="News" />, { typedValues: false }));
    await user.click(screen.getByRole("checkbox"));
    expect(entries[0]!.value).toBe(true);
  });
});

describe("Combobox with allowCustomValue", () => {
  // The list is not filtered: Enter would pick its first option.
  const single = (props: object = {}) =>
    combobox({
      allowCustomValue: true,
      autoHighlight: false,
      defaultValue: "a",
      defaultInputValue: "A",
      ...props,
    });
  const chips = (
    <Combobox.Chips>
      {({ value }) =>
        value.map((v) => (
          <Combobox.Chip key={v} value={v}>
            {v}
            <Combobox.ChipRemove aria-label={`Remove ${v}`} />
          </Combobox.Chip>
        ))
      }
    </Combobox.Chips>
  );
  const multiple = (props: object = {}, inputProps: object = {}) => (
    <Combobox.Root
      selectionMode="multiple"
      allowCustomValue
      autoHighlight={false}
      defaultValue={["seed"]}
      name="tags"
      {...props}
    >
      {chips}
      <Combobox.Input aria-label="Drink" data-testid="input" {...inputProps} />
      <Combobox.Popup>
        <Combobox.List>
          <Combobox.Option value="b" data-testid="b">
            B
          </Combobox.Option>
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  );

  /** Custom text by Enter, custom text by leaving, a picked option, a reset. */
  async function singleGestures(user: User) {
    await user.clear(input());
    await user.type(input(), "hunter2");
    await user.keyboard("{Enter}");
    await flushTasks(2);
    await user.clear(input());
    await user.type(input(), "swordfish");
    await leave(user);
    await flushTasks(2);
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    await flushTasks(2);
    await user.click(screen.getByTestId("b"));
    await flushTasks(2);
    await reset();
  }
  /** The same in multiple mode, with a removed custom chip before the reset. */
  async function multipleGestures(user: User) {
    await user.type(input(), "hunter2");
    await user.keyboard("{Enter}");
    await flushTasks(2);
    await user.type(input(), "swordfish");
    await leave(user);
    await flushTasks(2);
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    await flushTasks(2);
    await user.click(screen.getByTestId("b"));
    await flushTasks(2);
    await user.click(screen.getByRole("button", { name: "Remove hunter2" }));
    await flushTasks(2);
    await reset();
  }
  const TEXTS = ["hunter2", "swordfish", "seed"];

  it("single: every value entry is withheld, a picked option and a reset included", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    render(wrap(entries, single()));
    await singleGestures(user);
    expect(values(entries).map((e) => e.reason)).toEqual([
      "activate",
      expect.any(String),
      "activate",
      "platform",
    ]);
    for (const entry of values(entries)) expectWithheld(entry, ...TEXTS);
    // The popup's own entries are unchanged, and tell nothing either.
    const open = entries.filter((e) => e.state === "open");
    expect(open.length).toBeGreaterThan(0);
    for (const entry of open) {
      expect(typeof entry.value).toBe("boolean");
      expect(leaves(entry).map(String).join("|")).not.toMatch(/hunter2|swordfish/);
    }
  });

  it("single: typedValues carries them", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    render(wrap(entries, single(), { typedValues: true }));
    await singleGestures(user);
    expect(values(entries).map((e) => e.value)).toEqual(["hunter2", "swordfish", "b", "a"]);
  });

  it("multiple: value, added and removed are withheld for every change", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    render(wrap(entries, multiple()));
    await multipleGestures(user);
    expect(values(entries)).toHaveLength(5);
    for (const entry of values(entries)) expectWithheld(entry, ...TEXTS);
  });

  it("multiple: typedValues carries all three", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    render(wrap(entries, multiple(), { typedValues: true }));
    await multipleGestures(user);
    expect(values(entries).map(({ value, added, removed }) => [value, added, removed])).toEqual([
      [["seed", "hunter2"], ["hunter2"], []],
      [["seed", "hunter2", "swordfish"], ["swordfish"], []],
      [["seed", "hunter2", "swordfish", "b"], ["b"], []],
      [["seed", "swordfish", "b"], [], ["hunter2"]],
      [["seed"], [], ["swordfish", "b"]],
    ]);
  });

  // `Combobox.Input` owns `type` and `autoComplete` ("off"), so only a `render` function can put
  // these on the element.
  it.each([{ type: "password" }, { autoComplete: "one-time-code" }])(
    "an input rendered with %j withholds under typedValues",
    async (secret) => {
      const user = setupUser();
      const entries: EventLogEntry[] = [];
      // The element check warns about the type.
      silenceErrors();
      render(
        wrap(
          entries,
          multiple({}, { render: (props: object) => <input {...props} {...secret} /> }),
          { typedValues: true },
        ),
      );
      await multipleGestures(user);
      expect(values(entries)).toHaveLength(5);
      for (const entry of values(entries)) expectWithheld(entry, ...TEXTS);
    },
  );

  it("an input the Root cannot check counts as secret: a render that wraps it", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    // The element check warns about the wrapper.
    silenceErrors();
    type WrapProps = { ref?: Ref<HTMLElement> };
    const wrapped = ({ ref, ...props }: WrapProps) => (
      <div ref={ref as Ref<HTMLDivElement>}>
        <input {...props} type="password" autoComplete="current-password" />
      </div>
    );
    render(wrap(entries, multiple({}, { render: wrapped }), { typedValues: true }));
    await user.type(input(), "hunter2");
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(values(entries)).toHaveLength(1);
    expectWithheld(values(entries)[0]!, "hunter2", "seed");
  });

  it("multiple: a custom value still selected after the prop is turned off stays withheld", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    const { rerender } = render(wrap(entries, multiple()));
    await user.type(input(), "hunter2");
    await user.keyboard("{Enter}");
    await flushTasks(2);
    rerender(wrap(entries, multiple({ allowCustomValue: false })));
    await user.click(screen.getByRole("button", { name: "Remove hunter2" }));
    await flushTasks(2);
    await user.click(screen.getByRole("button", { name: "Remove seed" }));
    await flushTasks(2);
    await reset();
    expect(values(entries)).toHaveLength(4);
    for (const entry of values(entries)) expectWithheld(entry, ...TEXTS);
  });

  it("single: a reset to a custom value after the prop is turned off stays withheld", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    const custom = { defaultValue: "hunter2", defaultInputValue: "hunter2" };
    const { rerender } = render(wrap(entries, single(custom)));
    rerender(wrap(entries, single({ ...custom, allowCustomValue: false })));
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    await flushTasks(2);
    await user.click(screen.getByTestId("b"));
    await flushTasks(2);
    await reset();
    expect(values(entries)).toHaveLength(2);
    for (const entry of values(entries)) expectWithheld(entry, "hunter2");
  });

  it("a Root is typed from the moment it gets the prop; before that its values are carried", async () => {
    const user = setupUser();
    const entries: EventLogEntry[] = [];
    const { rerender } = render(wrap(entries, multiple({ allowCustomValue: false })));
    await user.click(screen.getByRole("button", { name: "Remove seed" }));
    await flushTasks(2);
    expect(values(entries)[0]).toMatchObject({ value: [], added: [], removed: ["seed"] });
    rerender(wrap(entries, multiple()));
    await user.type(input(), "hunter2");
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(values(entries)).toHaveLength(2);
    expectWithheld(values(entries)[1]!, "hunter2");
    // Turned on after mount, it latches as well.
    rerender(wrap(entries, multiple({ allowCustomValue: false })));
    await user.click(screen.getByRole("button", { name: "Remove hunter2" }));
    await flushTasks(2);
    expect(values(entries)).toHaveLength(3);
    expectWithheld(values(entries)[2]!, "hunter2");
  });
});
