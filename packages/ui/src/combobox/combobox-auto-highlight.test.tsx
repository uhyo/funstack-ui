// `autoHighlight`, on by default (design/components/combobox.md 6.5): what is active, and so what
// Enter picks, after an open, an edit and a pick. Enter before the results are there is in
// combobox-held-enter.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  COUNTRIES,
  ControlledText,
  Harness,
  Options,
  createSearch,
  input,
  isOpen,
  option,
  optionTexts,
  trigger,
} from "../__tests__/combobox-harness.js";
import type { ValueAction } from "../__tests__/combobox-harness.js";
import { flushTasks, setupUser } from "../__tests__/helpers.js";
import { Combobox } from "./index.js";
import type { ComboboxRootSingleProps } from "./index.js";

const active = () => {
  const id = input().getAttribute("aria-activedescendant");
  return id === null ? null : document.getElementById(id)!.textContent;
};

function setup(props: Parameters<typeof Harness>[0] = {}) {
  const action = vi.fn<ValueAction>();
  const user = setupUser();
  render(<Harness {...props} root={{ valueChangeAction: action, ...props.root }} />);
  const keys = async (text: string) => {
    act(() => input().focus());
    await user.keyboard(text);
    await flushTasks(2);
  };
  const click = async (element: Element) => {
    await user.click(element);
    await flushTasks(2);
  };
  return { action, keys, click };
}

const openings = {
  "a click in the field": async (s: ReturnType<typeof setup>) => s.click(input()),
  "the Trigger": async (s: ReturnType<typeof setup>) => s.click(trigger()),
  "Alt+ArrowDown": async (s: ReturnType<typeof setup>) => s.keys("{Alt>}{ArrowDown}{/Alt}"),
};

describe("the default", () => {
  type Props = Pick<Partial<ComboboxRootSingleProps>, "allowCustomValue" | "autoHighlight">;
  const box = (mode: string, props: Props, onPick: (next: unknown) => void) => {
    const parts = (
      <>
        <Combobox.Input data-testid="input" aria-label="Country" />
        <Combobox.Popup data-testid="popup">
          <Combobox.List>{({ query }) => <Options query={query} />}</Combobox.List>
        </Combobox.Popup>
      </>
    );
    return mode === "multiple" ? (
      <Combobox.Root selectionMode="multiple" valueChangeAction={onPick} {...props}>
        {parts}
      </Combobox.Root>
    ) : (
      <Combobox.Root valueChangeAction={onPick} {...props}>
        {parts}
      </Combobox.Root>
    );
  };

  it.each<[string, Props, string | null, unknown]>([
    ["single", {}, "Japan", "jp"],
    ["single", { allowCustomValue: true }, null, "ja"],
    ["multiple", {}, "Japan", ["jp"]],
    ["multiple", { allowCustomValue: true }, "Japan", ["jp"]],
    ["single", { allowCustomValue: true, autoHighlight: undefined }, null, "ja"],
    ["single", { allowCustomValue: true, autoHighlight: true }, "Japan", "jp"],
    ["single", { allowCustomValue: true, autoHighlight: false }, null, "ja"],
  ])(
    "%s, %o: after typing, %s is active, and Enter gives %o",
    async (mode, props, first, value) => {
      const pick = vi.fn();
      const user = setupUser();
      render(box(mode, props, pick));
      await user.type(input(), "ja");
      await flushTasks(2);
      expect(active()).toBe(first);
      await user.keyboard("{Enter}");
      expect(pick.mock.calls.map(([next]) => next)).toEqual([value]);
    },
  );

  it("follows allowCustomValue when it changes, also for a text already typed", async () => {
    const pick = vi.fn();
    const user = setupUser();
    const { rerender } = render(box("single", {}, pick));
    await user.type(input(), "ja");
    await flushTasks(2);
    expect(active()).toBe("Japan");
    rerender(box("single", { allowCustomValue: true }, pick));
    expect(active()).toBeNull();
    rerender(box("single", {}, pick));
    expect(active()).toBe("Japan");
    // An option that the user went to stays active.
    await user.keyboard("{ArrowDown}");
    rerender(box("single", { allowCustomValue: true }, pick));
    expect(active()).toBe("Jamaica");
    await user.keyboard("{ArrowUp}{End}{Enter}");
    expect(pick.mock.calls.map(([next]) => next)).toEqual(["ja"]);
  });
});

describe("typing", () => {
  it("makes the first match active, and Enter picks it", async () => {
    const { action, keys } = setup();
    await keys("ja");
    expect(active()).toBe("Japan");
    await keys("{Enter}");
    expect(action.mock.calls.map(([next]) => next)).toEqual(["jp"]);
    expect(isOpen()).toBe(false);
  });

  it("ArrowDown after typing goes to the second match", async () => {
    const { action, keys } = setup();
    await keys("ja");
    await keys("{ArrowDown}");
    expect(active()).toBe("Jamaica");
    await keys("{Enter}");
    expect(action.mock.calls.map(([next]) => next)).toEqual(["jm"]);
  });

  it.each([
    [false, "Japan", "Jamaica"],
    [true, "Jamaica", "Japan"],
  ])("the arrow keys at the ends of the matches, loop=%s", async (loop, up, down) => {
    const { keys } = setup({ root: { loop } });
    await keys("ja");
    await keys("{ArrowUp}");
    expect(active()).toBe(up);
    await keys("m{Backspace}");
    expect(active()).toBe("Japan");
    await keys("{ArrowDown}{ArrowDown}");
    expect(active()).toBe(down);
  });

  it("autoHighlight={false}: nothing is active, Enter picks nothing", async () => {
    const { action, keys } = setup({ root: { autoHighlight: false } });
    await keys("ja{Enter}");
    expect(active()).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });

  it("a text deleted again makes nothing active", async () => {
    const { action, keys } = setup();
    await keys("j{Backspace}");
    expect(isOpen()).toBe(true);
    expect(optionTexts().length).toBe(COUNTRIES.length);
    expect(active()).toBeNull();
    await keys("{Enter}");
    expect(action).not.toHaveBeenCalled();
  });

  it("no match: nothing is active, Enter picks nothing", async () => {
    const { action, keys } = setup();
    await keys("xyz{Enter}");
    expect(active()).toBeNull();
    expect(action).not.toHaveBeenCalled();
    expect(input().value).toBe("xyz");
  });

  it("a disabled first match is skipped", async () => {
    const { keys } = setup({
      results: () => (
        <>
          <Combobox.Option value="a" disabled>
            A
          </Combobox.Option>
          <Combobox.Option value="b">B</Combobox.Option>
        </>
      ),
    });
    await keys("x");
    expect(active()).toBe("B");
  });

  it.each([
    ["last", "Japan"],
    ["first", 'Create "ja"'],
  ])("a create option rendered %s", async (place, expected) => {
    const create = (query: string) => (
      <Combobox.Option key="create" value={`create:${query}`} label={query}>
        {`Create "${query}"`}
      </Combobox.Option>
    );
    const { keys } = setup({
      results: (query) => {
        const matches = COUNTRIES.filter((c) => c.name.toLowerCase().includes(query)).map((c) => (
          <Combobox.Option key={c.code} value={c.code}>
            {c.name}
          </Combobox.Option>
        ));
        return place === "first" ? [create(query), ...matches] : [...matches, create(query)];
      },
    });
    await keys("ja");
    expect(active()).toBe(expected);
    // With no match it is the only option, so Enter creates.
    await keys("x");
    expect(active()).toBe('Create "jax"');
  });

  it("the caret keys return to the text, and a new edit highlights again", async () => {
    const { keys } = setup();
    await keys("ja{End}");
    expect(active()).toBeNull();
    await keys("m");
    expect(active()).toBe("Jamaica");
  });

  it("an Enter that ends an IME composition picks nothing", async () => {
    const { action, keys } = setup();
    await keys("ja");
    fireEvent.keyDown(input(), { key: "Enter", isComposing: true });
    fireEvent.keyDown(input(), { key: "Enter", keyCode: 229 });
    await flushTasks(2);
    expect(action).not.toHaveBeenCalled();
  });

  it("Tab does not pick the active option: the text reverts, or is committed", async () => {
    for (const allowCustomValue of [false, true]) {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      const { unmount } = render(
        <Harness root={{ allowCustomValue, autoHighlight: true, valueChangeAction: action }} />,
      );
      act(() => input().focus());
      await user.keyboard("ja");
      await flushTasks(2);
      expect(active()).toBe("Japan");
      await user.tab();
      await flushTasks(2);
      expect(action.mock.calls.map(([next]) => next)).toEqual(allowCustomValue ? ["ja"] : []);
      expect(input().value).toBe(allowCustomValue ? "ja" : "");
      unmount();
    }
  });

  it("allowCustomValue with autoHighlight: Enter picks the match; End, or no match, commits the text", async () => {
    const { action, keys } = setup({ root: { allowCustomValue: true, autoHighlight: true } });
    await keys("ja{Enter}");
    expect(action.mock.lastCall![0]).toBe("jp");
    expect(action.mock.lastCall![1].custom).toBe(false);
    await keys("{Backspace}{End}{Enter}");
    expect(action.mock.lastCall![0]).toBe("Japa");
    expect(action.mock.lastCall![1].custom).toBe(true);
    await keys("x{Enter}");
    expect(action.mock.lastCall![0]).toBe("Japax");
  });
});

describe("opening without typing", () => {
  it.each(Object.entries(openings))("%s, no value: Enter picks nothing", async (_, open) => {
    const s = setup({ root: { openOnClick: true } });
    await open(s);
    expect(isOpen()).toBe(true);
    expect(active()).toBeNull();
    await s.keys("{Enter}");
    expect(s.action).not.toHaveBeenCalled();
  });

  it.each(Object.entries(openings))("%s, a value: it is active", async (_, open) => {
    const s = setup({
      root: { openOnClick: true, defaultValue: "fr", defaultInputValue: "France" },
    });
    await open(s);
    expect(active()).toBe("France");
    await s.keys("{Enter}");
    expect(s.action).not.toHaveBeenCalled();
    expect(input().value).toBe("France");
    expect(isOpen()).toBe(false);
  });

  it.each(["ArrowDown", "ArrowUp"])("%s goes to the selected option", async (key) => {
    const s = setup({ root: { defaultValue: "fr", defaultInputValue: "France" } });
    await s.keys(`{${key}}`);
    expect(active()).toBe("France");
  });

  it("ArrowDown and ArrowUp with no value: the first and the last option", async () => {
    const s = setup();
    await s.keys("{ArrowDown}");
    expect(active()).toBe(COUNTRIES[0]!.name);
    act(() => screen.getByTestId("popup").hidePopover());
    await flushTasks(2);
    await s.keys("{ArrowUp}");
    expect(active()).toBe(COUNTRIES.at(-1)!.name);
  });

  it("a selected value whose option is not in the list: nothing is active", async () => {
    const s = setup({
      root: { allowCustomValue: true, defaultValue: "Mars", defaultInputValue: "Mars" },
    });
    await s.click(trigger());
    expect(active()).toBeNull();
    await s.keys("{Enter}");
    expect(s.action).not.toHaveBeenCalled();
    expect(isOpen()).toBe(false);
  });

  it("the same for a custom value typed and committed just before", async () => {
    const s = setup({ root: { allowCustomValue: true } });
    await s.keys("Mars");
    await s.keys("{Enter}");
    expect(s.action.mock.calls.map(([next]) => next)).toEqual(["Mars"]);
    await s.click(trigger());
    expect(optionTexts().length).toBe(COUNTRIES.length);
    expect(active()).toBeNull();
  });

  it("a caret key before the open does not count", async () => {
    const s = setup({ root: { defaultValue: "fr", defaultInputValue: "France" } });
    await s.keys("{ArrowLeft}");
    await s.click(trigger());
    expect(active()).toBe("France");
  });

  it("the text of a value deleted: Enter does not pick, and clears with allowCustomValue", async () => {
    const s = setup({
      root: { allowCustomValue: true, defaultValue: "fr", defaultInputValue: "France" },
    });
    await s.keys("{Backspace>6/}");
    expect(active()).toBeNull();
    await s.keys("{Enter}");
    expect(s.action.mock.calls.map(([next]) => next)).toEqual([null]);
  });

  it("a text the app put there is not typed: Enter does not pick a match of it", async () => {
    const s = setup({ root: { openOnClick: true, defaultInputValue: "ja" } });
    await s.click(input());
    expect(optionTexts()).toEqual(["Japan", "Jamaica"]);
    expect(active()).toBeNull();
    await s.keys("m");
    expect(active()).toBe("Jamaica");
  });

  it("a text typed before is still a search when the listbox opens again", async () => {
    const s = setup({ root: { openOnClick: true } });
    await s.keys("ja");
    act(() => screen.getByTestId("popup").hidePopover());
    await flushTasks(2);
    await s.click(input());
    expect(active()).toBe("Japan");
  });

  it("autoHighlight={false}: the selected option is not active, ArrowDown goes to the first", async () => {
    const s = setup({
      root: {
        autoHighlight: false,
        openOnClick: true,
        defaultValue: "fr",
        defaultInputValue: "France",
      },
    });
    await s.click(input());
    expect(active()).toBeNull();
    act(() => screen.getByTestId("popup").hidePopover());
    await flushTasks(2);
    await s.keys("{ArrowDown}");
    expect(active()).toBe(COUNTRIES[0]!.name);
  });
});

describe("results", () => {
  it("the selected option becomes active when the results for the open arrive", async () => {
    const search = createSearch();
    const s = setup({
      root: { defaultValue: "fr", defaultInputValue: "France" },
      results: (query) => <search.Results query={query} />,
    });
    await s.click(trigger());
    expect(active()).toBeNull();
    await act(async () => search.resolve(""));
    await flushTasks(2);
    expect(active()).toBe("France");
  });

  it("a controlled text that the parent changes on the way is still typed", async () => {
    const user = setupUser();
    render(<ControlledText />);
    await user.type(input(), "ja");
    await flushTasks(2);
    expect(active()).toBe("Japan");
  });
});

describe("multiple", () => {
  function Tags({ onPick }: { onPick: (next: string[]) => void }) {
    return (
      <Combobox.Root
        selectionMode="multiple"
        openOnClick
        defaultValue={["fr"]}
        valueChangeAction={onPick}
      >
        <Combobox.Input data-testid="input" aria-label="Countries" />
        <Combobox.Popup data-testid="popup">
          <Combobox.List>
            {({ query }) =>
              COUNTRIES.filter((c) => c.name.toLowerCase().includes(query)).map((c) => (
                <Combobox.Option key={c.code} value={c.code} data-testid={`opt-${c.code}`}>
                  {c.name}
                </Combobox.Option>
              ))
            }
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    );
  }

  it("opening makes nothing active: Enter would remove a value", async () => {
    const pick = vi.fn();
    const user = setupUser();
    render(<Tags onPick={pick} />);
    await user.click(input());
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    expect(active()).toBeNull();
    await user.keyboard("{Enter}");
    expect(pick).not.toHaveBeenCalled();
  });

  async function tags(text: string) {
    const pick = vi.fn<(next: string[]) => void>();
    const user = setupUser();
    render(<Tags onPick={pick} />);
    await user.type(input(), text);
    await flushTasks(2);
    const press = async (keys: string) => {
      await user.keyboard(keys);
      await flushTasks(2);
    };
    return { press, user, picks: () => pick.mock.calls.map(([next]) => next) };
  }

  it("Enter picks the first match once, also when the key repeats; then nothing is active", async () => {
    const { press, picks } = await tags("ja");
    await press("{Enter}");
    for (let i = 0; i < 3; i++) fireEvent.keyDown(input(), { key: "Enter", repeat: true });
    await flushTasks(2);
    expect(picks()).toEqual([["fr", "jp"]]);
    expect(active()).toBeNull();
    expect(option("jp")).toHaveAttribute("aria-selected", "true");
    // The next pick starts at the top.
    await press("{ArrowDown}");
    expect(active()).toBe("Japan");
  });

  it("a pick of an option reached with the arrow keys leaves it active, and Enter toggles it", async () => {
    const { press, picks } = await tags("ja");
    await press("{ArrowDown}{Enter}");
    expect(active()).toBe("Jamaica");
    await press("{Enter}");
    expect(picks()).toEqual([["fr", "jm"], ["fr"]]);
    expect(active()).toBe("Jamaica");
  });

  it("a selected match: Enter keeps it and clears the text, an arrow key first or a click removes it", async () => {
    const { press, user, picks } = await tags("fr");
    expect(active()).toBe("France");
    await press("{Enter}");
    expect(picks()).toEqual([]);
    expect(input().value).toBe("");
    expect(active()).toBeNull();
    // The only match: the arrow key stays on it, and the user has now chosen it.
    await press("fr");
    await press("{ArrowDown}{Enter}");
    expect(picks()).toEqual([[]]);
    // Clicks toggle, also on the option that typing made active.
    await press("fr");
    await user.click(option("fr"));
    await flushTasks(2);
    await press("fr");
    await user.click(option("fr"));
    await flushTasks(2);
    expect(picks()).toEqual([[], ["fr"], []]);
    // The user has now chosen it: Enter toggles too.
    expect(active()).toBe("France");
    await press("{Enter}");
    expect(picks().at(-1)).toEqual(["fr"]);
    await press("{Enter}");
    expect(picks().at(-1)).toEqual([]);
  });
});
