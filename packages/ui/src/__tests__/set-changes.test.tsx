// The changes of a set made one after another, with one that fails (conventions 2.2, 2.5): what
// the screen and the next call are built on, and the `details.valid` of a call that waited.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useTransition } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Combobox } from "../combobox/index.js";
import { Field } from "../field/index.js";
import { Listbox } from "../listbox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { deferred } from "./helpers.js";

type Change = (next: string[], details: { readonly valid: boolean }) => Promise<void>;
interface RootProps {
  readonly defaultValue: string[];
  readonly valueChangeAction: Change;
}

const VALUES = ["a", "b", "c"];
const item = (name: string) => screen.getByTestId(name);
const press = (name: string) => act(async () => void fireEvent.click(item(name)));

const boxes = VALUES.map((value) => (
  <CheckboxGroup.Item key={value} value={value} aria-label={value} data-testid={value} />
));

interface Kind {
  readonly name: string;
  readonly ui: (props: RootProps, required: boolean) => ReactNode;
}

const kinds: readonly Kind[] = [
  {
    name: "CheckboxGroup",
    ui: (props, required) => (
      <CheckboxGroup.Root aria-label="Tags" required={required} {...props}>
        {boxes}
      </CheckboxGroup.Root>
    ),
  },
  {
    name: "Listbox",
    ui: (props, required) => (
      <Listbox.Root selectionMode="multiple" required={required} {...props}>
        <Listbox.List aria-label="Tags">
          {VALUES.map((value) => (
            <Listbox.Option key={value} value={value} data-testid={value}>
              {value}
            </Listbox.Option>
          ))}
        </Listbox.List>
      </Listbox.Root>
    ),
  },
  {
    name: "MultiSelect",
    ui: (props, required) => (
      <MultiSelect.Root defaultOpen required={required} {...props}>
        <MultiSelect.Trigger aria-label="Tags" />
        <MultiSelect.Popup>
          <MultiSelect.List aria-label="Tags">
            {VALUES.map((value) => (
              <MultiSelect.Option key={value} value={value} data-testid={value}>
                {value}
              </MultiSelect.Option>
            ))}
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
  {
    name: "Combobox",
    ui: (props, required) => (
      <Combobox.Root selectionMode="multiple" defaultOpen {...props}>
        <Combobox.Input aria-label="Tags" required={required} />
        <Combobox.Popup>
          <Combobox.List aria-label="Tags">
            {VALUES.map((value) => (
              <Combobox.Option key={value} value={value} data-testid={value}>
                {value}
              </Combobox.Option>
            ))}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
];

beforeEach(() => {
  vi.stubGlobal("reportError", vi.fn());
  vi.spyOn(console, "info").mockImplementation(() => {});
});

/** An action whose calls settle when the test says; `seen`: what each was called with. */
function recorder() {
  const runs = Array.from({ length: 3 }, () => deferred());
  const seen: { next: string[]; valid: boolean; json: string }[] = [];
  const valueChangeAction: Change = (next, details) => {
    const { valid } = details;
    seen.push({ next, valid, json: JSON.stringify(details) });
    return runs[seen.length - 1]!.promise;
  };
  return { runs, seen, valueChangeAction, calls: () => seen.map((s) => [s.next, s.valid]) };
}

describe("`details.valid` of a change that waited is about the `next` it is called with", () => {
  it.each(kinds)("$name: the change before it failed", async ({ ui }) => {
    const { runs, seen, valueChangeAction, calls } = recorder();
    render(ui({ defaultValue: ["a"], valueChangeAction }, true));
    await press("b");
    await press("a");
    await act(async () => runs[0]!.reject(new Error("no")));
    expect(calls()).toEqual([
      [["a", "b"], true],
      [[], false],
    ]);
    // Still an own field, for a Server Function; the rest is that of the act.
    expect(JSON.parse(seen[1]!.json)).toMatchObject({
      reason: "activate",
      added: [],
      removed: ["a"],
      valid: false,
    });
    await act(async () => runs[1]!.resolve());
  });

  it("an owner that left: its own constraints alone, there is no Field to ask", async () => {
    const { runs, valueChangeAction, calls } = recorder();
    const view = render(
      <CheckboxGroup.Root
        aria-label="Tags"
        required
        defaultValue={["a"]}
        valueChangeAction={valueChangeAction}
      >
        {boxes}
      </CheckboxGroup.Root>,
    );
    for (const name of ["b", "c", "a"]) await press(name);
    view.unmount();
    await act(async () => runs[0]!.reject(new Error("no")));
    await act(async () => runs[1]!.reject(new Error("no")));
    expect(calls()).toEqual([
      [["a", "b"], true],
      [["a", "c"], true],
      [[], false],
    ]);
    await act(async () => runs[2]!.resolve());
  });

  it("the other way round: invalid at the act, valid at the turn; with the Field's `validate`", async () => {
    const { runs, valueChangeAction, calls } = recorder();
    const validate = (_: unknown, data: FormData) =>
      data.getAll("tags").length > 2 ? "At most two." : null;
    render(
      <form>
        <Field.Root name="tags" validate={validate}>
          <CheckboxGroup.Root
            aria-label="Tags"
            defaultValue={[]}
            valueChangeAction={valueChangeAction}
          >
            {boxes}
          </CheckboxGroup.Root>
        </Field.Root>
      </form>,
    );
    for (const name of VALUES) await press(name);
    await act(async () => runs[0]!.reject(new Error("no")));
    await act(async () => runs[1]!.resolve());
    expect(calls()).toEqual([
      [["a"], true],
      [["b"], true],
      [["b", "c"], true],
    ]);
    await act(async () => runs[2]!.resolve());
  });
});

describe("a change that failed, while the app's own transition is pending", () => {
  // The library cannot see that transition, and React holds the end of every other one for it.
  it.each([
    ["rejects", async () => Promise.reject(new Error("no"))],
    [
      "throws",
      () => {
        throw new Error("no");
      },
    ],
  ] as const)("%s: it leaves the screen, and the next `next` is without it", async (_, fail) => {
    const other = deferred();
    const nexts: string[][] = [];
    function App() {
      const [, start] = useTransition();
      return (
        <>
          <button data-testid="go" onClick={() => start(() => other.promise)} />
          <CheckboxGroup.Root
            aria-label="Tags"
            valueChangeAction={(next) => {
              if (nexts.push(next) === 1) return fail();
            }}
          >
            {boxes}
          </CheckboxGroup.Root>
        </>
      );
    }
    render(<App />);
    await press("go");
    await press("a");
    expect(item("a")).not.toBeChecked();
    await press("b");
    expect(nexts).toEqual([["a"], ["b"]]);
    expect(item("b")).toBeChecked();
    await act(async () => other.resolve());
    expect(item("a")).not.toBeChecked();
    expect(item("b")).toBeChecked();
  });
});
