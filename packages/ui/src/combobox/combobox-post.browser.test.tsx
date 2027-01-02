// What a form posts while the user types in a Combobox (design/components/combobox.md 11.1.1), with
// real input: the constraint validation, the browser's message and implicit submission are native.
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment } from "../__tests__/browser-helpers.js";
import { deferred } from "../__tests__/helpers.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { Combobox } from "./index.js";
import type { ComboboxRootMultipleProps, ComboboxRootSingleProps } from "./index.js";

const FRUIT = [
  { id: "a", name: "Apple" },
  { id: "b", name: "Banana" },
];
const el = (id: string) => screen.getByTestId(id);
const input = () => el("input") as HTMLInputElement;
const isOpen = () => el("popup").matches(":popover-open");

const nativeMessage = (): string => {
  const select = document.createElement("select");
  select.required = true;
  return select.validationMessage;
};

beforeEach(() => {
  leaveActEnvironment();
});

// Firefox's validation bubble outlives the test's DOM and swallows the next test's first click: a
// blur closes it.
afterEach(() => {
  (document.activeElement as HTMLElement | null)?.blur();
});

interface BoxProps {
  root?: Partial<ComboboxRootSingleProps> | Partial<ComboboxRootMultipleProps>;
  required?: boolean;
}
function Box({ root, required }: BoxProps) {
  return (
    <Combobox.Root {...(root as ComboboxRootSingleProps)}>
      <Combobox.Input data-testid="input" aria-label="Fruit" required={required} />
      <Combobox.Popup data-testid="popup">
        <Combobox.List aria-label="Fruit">
          {({ query }: { query: string }) =>
            FRUIT.filter((f) => f.name.toLowerCase().includes(query.toLowerCase())).map((f) => (
              <Combobox.Option key={f.id} value={f.id} data-testid={f.id}>
                {f.name}
              </Combobox.Option>
            ))
          }
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

type Wrapper = "plain" | "field";
/** `posts`: the entries of each submission that was not refused. */
function setup(wrapper: Wrapper, box: BoxProps, extra?: ReactNode) {
  const posts: unknown[] = [];
  const read = (data: FormData) => void posts.push(data.getAll("fruit"));
  // A success ends with the test: React resets the form then, and the text with it.
  const ending = deferred();
  onTestFinished(() => ending.resolve());
  render(
    wrapper === "plain" ? (
      <form
        data-testid="form"
        onSubmit={(event) => {
          event.preventDefault();
          read(new FormData(event.currentTarget));
        }}
      >
        <Box {...box} root={{ name: "fruit", ...box.root }} />
        <button data-testid="save">Save</button>
        {extra}
      </form>
    ) : (
      <Form.Root
        data-testid="form"
        action={async (data) => {
          read(data);
          await ending.promise;
        }}
      >
        <Field.Root name="fruit" required={box.required}>
          <Box root={box.root} />
          <Field.Error data-testid="error" />
        </Field.Root>
        <Form.Submit data-testid="save">Save</Form.Submit>
        {extra}
      </Form.Root>
    ),
  );
  const form = el("form") as HTMLFormElement;
  return { posts, form };
}
const APPLE = { defaultValue: "a", defaultInputValue: "Apple" } as const;
const error = () => screen.queryByTestId("error")?.textContent ?? "";

type Row = readonly [
  text: string,
  box: BoxProps,
  /** `null`: refused. */
  posted: readonly string[] | null,
];
const multiple = { selectionMode: "multiple" } as const;
const rows: readonly Row[] = [
  ["Apple", { root: APPLE }, ["a"]],
  ["", { root: APPLE }, [""]],
  ["zz", { root: APPLE }, null],
  ["Banana", { root: APPLE }, null],
  ["zz", { root: {} }, null],
  ["zz", { root: {}, required: true }, null],
  ["", { root: APPLE, required: true }, null],
  ["Apple", { root: { ...APPLE, allowCustomValue: true } }, ["a"]],
  ["zz", { root: { ...APPLE, allowCustomValue: true } }, ["zz"]],
  ["Banana", { root: { ...APPLE, allowCustomValue: true } }, ["Banana"]],
  ["", { root: { ...APPLE, allowCustomValue: true } }, [""]],
  ["zz", { root: { allowCustomValue: true }, required: true }, ["zz"]],
  ["", { root: { ...APPLE, allowCustomValue: true }, required: true }, null],
  ["zz", { root: multiple }, []],
  ["zz", { root: { ...multiple, defaultValue: ["a"] } }, ["a"]],
  ["zz", { root: multiple, required: true }, null],
  ["zz", { root: { ...multiple, defaultValue: ["a"] }, required: true }, ["a"]],
  ["zz", { root: { ...multiple, allowCustomValue: true } }, ["zz"]],
  ["zz", { root: { ...multiple, allowCustomValue: true, defaultValue: ["a"] } }, ["a", "zz"]],
  ["a", { root: { ...multiple, allowCustomValue: true, defaultValue: ["a"] } }, ["a"]],
  ["zz", { root: { ...multiple, allowCustomValue: true }, required: true }, ["zz"]],
];
const describeBox = ({ root, required }: BoxProps) =>
  JSON.stringify({ ...root, ...(required && { required }) });

describe.each<Wrapper>(["plain", "field"])("in a %s form", (wrapper) => {
  describe.each(["a task", "the input event", "Ctrl+S after a pause"])(
    "requestSubmit() in %s",
    (when) => {
      it.each(rows.map((row) => [row[0], describeBox(row[1]), row[2], row[1]] as const))(
        '"%s" in %s posts %j',
        async (text, _, posted, box) => {
          const { posts, form } = setup(wrapper, box);
          const field = input();
          await userEvent.click(field);
          if (when === "the input event") {
            // Only the last edit submits: `fill` writes the text in one.
            form.addEventListener("input", () => form.requestSubmit(), { once: true });
            await userEvent.fill(field, text);
          } else {
            await userEvent.fill(field, text);
            if (when !== "a task") await new Promise((resolve) => setTimeout(resolve, 100));
            form.requestSubmit();
          }
          if (posted !== null) {
            await vi.waitFor(() => expect(posts).toEqual([posted]));
            expect(field.validationMessage).toBe("");
          } else {
            await new Promise((resolve) => setTimeout(resolve, 60));
            expect(posts).toEqual([]);
            expect(field.validationMessage).not.toBe("");
            if (text !== "") expect(field.validationMessage).toBe(nativeMessage());
          }
          // The text is as typed in every case.
          expect(field.value).toBe(text);
          expect(field).toHaveFocus();
        },
      );
    },
  );
});

it("the browser has a message for an unselected option", () => {
  expect(nativeMessage()).not.toBe("");
});

describe("the error of a search in a Field", () => {
  const refusedSearch = async (root: BoxProps["root"] = APPLE) => {
    const all = setup("field", { root });
    await userEvent.click(input());
    await userEvent.fill(input(), "zz");
    expect(error()).toBe("");
    all.form.requestSubmit();
    await vi.waitFor(() => expect(error()).toBe(nativeMessage()));
    expect(input()).toHaveAttribute("aria-invalid", "true");
    return all;
  };

  it("none while typing; after a refusal until the next edit, which hides it until the next one", async () => {
    const { form, posts } = await refusedSearch();
    await userEvent.keyboard("y");
    await vi.waitFor(() => expect(error()).toBe(""));
    expect(input().validationMessage).toBe(nativeMessage());
    form.requestSubmit();
    await vi.waitFor(() => expect(error()).toBe(nativeMessage()));
    expect(posts).toEqual([]);
  });

  it("goes with a pick of the option that was selected, and the form goes out", async () => {
    const { form, posts } = await refusedSearch();
    await userEvent.fill(input(), "App");
    form.requestSubmit();
    await vi.waitFor(() => expect(error()).toBe(nativeMessage()));
    await vi.waitFor(() => expect(el("a")).toBeVisible());
    await userEvent.click(el("a"));
    await vi.waitFor(() => expect(error()).toBe(""));
    expect(input().validationMessage).toBe("");
    form.requestSubmit();
    await vi.waitFor(() => expect(posts).toEqual([["a"]]));
  });

  it("goes with Escape in the closed listbox", async () => {
    await refusedSearch();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(isOpen()).toBe(false));
    if (input().value !== "Apple") await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(input().value).toBe("Apple"));
    await vi.waitFor(() => expect(error()).toBe(""));
  });

  it("goes with the blur", async () => {
    await refusedSearch();
    await userEvent.tab();
    await vi.waitFor(() => expect(input().value).toBe("Apple"));
    await vi.waitFor(() => expect(error()).toBe(""));
  });

  it("a press on a submit button that stays in place posts the selection", async () => {
    const { posts } = await refusedSearch();
    el("save").style.cssText = "position: fixed; inset: auto auto 0 0";
    await userEvent.click(el("save"));
    await vi.waitFor(() => expect(posts).toEqual([["a"]]));
  });

  it("a press on a submit button under the error posts the selection", async () => {
    const { posts } = await refusedSearch();
    await userEvent.click(el("save"));
    await vi.waitFor(() => expect(posts).toEqual([["a"]]));
  });
});

describe("Enter in a closed listbox", () => {
  const close = async () => {
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(isOpen()).toBe(false));
  };
  it.each<Wrapper>(["plain", "field"])("refuses a search (%s)", async (wrapper) => {
    const { posts } = setup(wrapper, { root: APPLE });
    await userEvent.fill(input(), "Ban");
    await close();
    await userEvent.keyboard("{Enter}");
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(posts).toEqual([]);
    expect(input().value).toBe("Ban");
  });

  it.each([false, true])(
    "an emptied input is posted and clears (allowCustomValue %s)",
    async (custom) => {
      const action = vi.fn();
      const { posts } = setup("plain", {
        root: {
          ...APPLE,
          allowCustomValue: custom,
          valueChangeAction: (next: unknown) => action(next),
        } as never,
      });
      await userEvent.fill(input(), "");
      await close();
      await userEvent.keyboard("{Enter}");
      await vi.waitFor(() => expect(posts).toEqual([[""]]));
      expect(action.mock.calls).toEqual([[null]]);
    },
  );

  it("free text is posted and committed once", async () => {
    const action = vi.fn();
    const { posts } = setup("plain", {
      root: {
        ...APPLE,
        allowCustomValue: true,
        valueChangeAction: (next: unknown) => action(next),
      } as never,
    });
    await userEvent.fill(input(), "zz");
    await close();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(posts).toEqual([["zz"]]));
    await userEvent.tab();
    expect(action.mock.calls).toEqual([["zz"]]);
  });
});

it("Escape in the closed listbox restores an emptied text, and nothing is dispatched", async () => {
  const action = vi.fn();
  const { form, posts } = setup("plain", {
    root: { ...APPLE, valueChangeAction: (next: string | null) => action(next) },
  });
  await userEvent.fill(input(), "");
  await vi.waitFor(() => expect(isOpen()).toBe(true));
  await userEvent.keyboard("{Escape}");
  await vi.waitFor(() => expect(isOpen()).toBe(false));
  expect(input().value).toBe("");
  await userEvent.keyboard("{Escape}");
  await vi.waitFor(() => expect(input().value).toBe("Apple"));
  form.requestSubmit();
  expect(posts).toEqual([["a"]]);
  expect(action).not.toHaveBeenCalled();
});

it("a submission under an open listbox leaves its options filtered", async () => {
  const { form, posts } = setup("plain", { root: { ...APPLE, allowCustomValue: true } });
  await userEvent.fill(input(), "Ban");
  await vi.waitFor(() => expect(screen.queryByTestId("a")).toBeNull());
  await vi.waitFor(() => expect(isOpen()).toBe(true));
  form.requestSubmit();
  await vi.waitFor(() => expect(posts).toEqual([["Ban"]]));
  await new Promise((resolve) => setTimeout(resolve, 60));
  expect(isOpen()).toBe(true);
  expect(screen.queryByTestId("a")).toBeNull();
  expect(el("b")).toBeVisible();
});

it("a controlled text that the parent does not adopt: the form follows what is on screen", async () => {
  function App() {
    const [value, setValue] = useState<string | null>("a");
    return (
      <Box
        root={{
          value,
          valueChangeAction: setValue,
          inputValue: "Apple",
          autoHighlight: false,
          name: "fruit",
        }}
      />
    );
  }
  const posts: unknown[] = [];
  render(
    <form
      data-testid="form"
      onSubmit={(event) => {
        event.preventDefault();
        posts.push(new FormData(event.currentTarget).getAll("fruit"));
      }}
    >
      <App />
    </form>,
  );
  await userEvent.click(input());
  await userEvent.keyboard("z");
  await vi.waitFor(() => expect(input().value).toBe("Apple"));
  await vi.waitFor(() => expect(input().validationMessage).toBe(""));
  // Again with the listbox open and no option active: these edits change no state, so nothing
  // commits.
  await vi.waitFor(() => expect(isOpen()).toBe(true));
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve, 60));
    await userEvent.keyboard("z");
  }
  await vi.waitFor(() => expect(input().value).toBe("Apple"));
  await vi.waitFor(() => expect(input().validationMessage).toBe(""));
  (el("form") as HTMLFormElement).requestSubmit();
  expect(posts).toEqual([["a"]]);
});

describe("a Combobox in a form, Ctrl+S during its search", () => {
  const press = async (box: ReactNode) => {
    const posts = vi.fn();
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          posts([...new FormData(event.currentTarget).keys()]);
        }}
        onKeyDown={(event) => {
          if (event.key !== "s" || !event.ctrlKey) return;
          event.preventDefault();
          event.currentTarget.requestSubmit();
        }}
      >
        <input name="title" aria-label="Title" />
        {box}
      </form>,
    );
    await userEvent.click(input());
    await userEvent.fill(input(), "zz");
    await userEvent.keyboard("{Control>}s{/Control}");
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(input().value).toBe("zz");
    return posts.mock.calls;
  };

  it("a filter without a name does not refuse the form", async () => {
    expect(await press(<Box root={APPLE} />)).toEqual([[["title"]]]);
  });
  it.each<[string, ReactNode]>([
    ["with a name", <Box key="n" root={{ ...APPLE, name: "fruit" }} />],
    ["required", <Box key="r" root={APPLE} required />],
    [
      "in a Field",
      <Field.Root key="f">
        <Box root={APPLE} />
      </Field.Root>,
    ],
  ])("one %s does", async (_, box) => {
    expect(await press(box)).toEqual([]);
  });
});
