// Enter before the results for the text are there (design/components/combobox.md 6.6): it is
// decided by the options for that text, not by which was faster. First a tag picker (`multiple`,
// `allowCustomValue`), then single mode, a slow open and failing results. The real keyboard with a
// list that is slow to render is in combobox-multiple.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { use } from "react";
import type { FormEvent } from "react";
import type { UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  Harness,
  createSearch,
  input,
  isOpen,
  list,
  option,
  popup,
} from "../__tests__/combobox-harness.js";
import type { ValueAction } from "../__tests__/combobox-harness.js";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  flushTasks,
  setupUser,
  silenceErrors,
} from "../__tests__/helpers.js";
import { Combobox } from "./index.js";
import type { ComboboxMultipleValueChangeDetails, ComboboxRootMultipleProps } from "./index.js";

type Search = ReturnType<typeof createSearch>;
type Action = (next: string[], details: ComboboxMultipleValueChangeDetails) => unknown;

function Tags({ search, ...root }: { search: Search } & Partial<ComboboxRootMultipleProps>) {
  return (
    <>
      <Combobox.Root selectionMode="multiple" allowCustomValue {...root}>
        <Combobox.Input data-testid="input" aria-label="Tags" />
        <Combobox.Popup data-testid="popup">
          <Combobox.List data-testid="list">
            {({ query }) => <search.Results query={query} />}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
      <button type="button">Elsewhere</button>
    </>
  );
}

async function settle(search: Search, query: string): Promise<void> {
  await act(async () => search.resolve(query));
  await flushTasks(2);
}

/** "ja" with its results shown, then "jam" whose results are still loading. */
async function setup(root: Partial<ComboboxRootMultipleProps> = {}) {
  const search = createSearch();
  for (const query of ["", "j", "ja"]) search.resolve(query);
  const action = vi.fn<Action>();
  const user = setupUser();
  render(<Tags search={search} valueChangeAction={action} {...root} />);
  await type(user, "ja");
  expect(input()).toHaveAttribute("aria-activedescendant", option("jp").id);
  await type(user, "m");
  expect(list()).toHaveAttribute("data-stale", "");
  return { search, action, user };
}

async function type(user: UserEvent, keys: string): Promise<void> {
  await user.type(input(), keys);
  await flushTasks(2);
}

describe("Enter while the results are loading", () => {
  it("waits, and picks the first match of the text", async () => {
    const { search, action, user } = await setup();
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(action).not.toHaveBeenCalled();
    expect(input().value).toBe("jam");

    await settle(search, "jam");
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.lastCall![0]).toEqual(["jm"]);
    const details = action.mock.lastCall![1];
    expect(details).toMatchObject({ reason: "activate", custom: false, added: ["jm"] });
    expect((details.event as KeyboardEvent).key).toBe("Enter");
    expect(input().value).toBe("");
    expect(isOpen()).toBe(true);
  });

  it("waits, and keeps a first match that is already selected", async () => {
    const { search, action, user } = await setup({ defaultValue: ["jm"] });
    await user.keyboard("{Enter}");
    await settle(search, "jam");
    expect(input().value).toBe("");
    expect(action).not.toHaveBeenCalled();
    expect(input()).not.toHaveAttribute("aria-activedescendant");
  });

  it("waits, and adds the text when nothing matches it", async () => {
    const { search, action, user } = await setup();
    await type(user, "x{Enter}");
    expect(action).not.toHaveBeenCalled();
    await settle(search, "jamx");
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.lastCall![0]).toEqual(["jamx"]);
    expect(action.mock.lastCall![1].custom).toBe(true);
    expect(input().value).toBe("");
  });

  it("a second Enter waits too, and is not a pick of its own", async () => {
    const { search, action, user } = await setup();
    await user.keyboard("{Enter}");
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(action).not.toHaveBeenCalled();
    expect(input().value).toBe("jam");
    await settle(search, "jam");
    expect(action.mock.calls.map(([next]) => next)).toEqual([["jm"]]);
  });

  it("the pointer over an older option does not change what the Enter picks; a click does", async () => {
    const { search, action, user } = await setup();
    await user.keyboard("{Enter}");
    await user.hover(option("jp"));
    expect(input()).not.toHaveAttribute("aria-activedescendant");
    await settle(search, "jam");
    expect(action.mock.calls.map(([next]) => next)).toEqual([["jm"]]);

    await type(user, "jamx{Enter}");
    await user.click(option("jm"));
    await settle(search, "jamx");
    expect(action.mock.calls.map(([next]) => next)).toEqual([["jm"], []]);
    // The wait is over: hover works again.
    await settle(search, "");
    await user.hover(option("jp"));
    expect(input()).toHaveAttribute("aria-activedescendant", option("jp").id);
  });

  it("the next word ends the wait: the text is added at once", async () => {
    const { search, action, user } = await setup();
    await user.keyboard("{Enter}");
    await user.keyboard("f");
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.lastCall![0]).toEqual(["jam"]);
    expect(input().value).toBe("f");
    // The late results decide nothing any more.
    await settle(search, "jam");
    await settle(search, "f");
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("the key's own repeat and a modifier do not end it", async () => {
    const { search, action, user } = await setup();
    await user.keyboard("{Enter}");
    fireEvent.keyDown(input(), { key: "Enter", repeat: true });
    fireEvent.keyDown(input(), { key: "Shift" });
    await flushTasks(2);
    expect(action).not.toHaveBeenCalled();
    await settle(search, "jam");
    expect(action.mock.calls.map(([next]) => next)).toEqual([["jm"]]);
  });

  it("Escape takes the Enter back", async () => {
    const { search, action, user } = await setup();
    await user.keyboard("{Enter}{Escape}");
    act(() => popup().hidePopover());
    await settle(search, "jam");
    expect(action).not.toHaveBeenCalled();
    expect(input().value).toBe("jam");
  });

  it("leaving the field adds the text, once", async () => {
    const { search, action, user } = await setup();
    await user.keyboard("{Enter}");
    act(() => screen.getByRole("button", { name: "Elsewhere" }).focus());
    await flushTasks(2);
    await settle(search, "jam");
    expect(action.mock.calls.map(([next]) => next)).toEqual([["jam"]]);
  });

  it("a listbox closed by something else adds the text", async () => {
    const { action, user } = await setup();
    await user.keyboard("{Enter}");
    act(() => popup().hidePopover());
    await flushTasks(2);
    expect(action.mock.calls.map(([next]) => next)).toEqual([["jam"]]);
  });

  it("a text changed by other means drops it", async () => {
    const { search, action, user } = await setup();
    await user.keyboard("{Enter}");
    fireEvent.change(input(), { target: { value: "" } });
    await flushTasks(2);
    await settle(search, "jam");
    expect(action).not.toHaveBeenCalled();
  });

  it("does not wait after End: the user chose the text", async () => {
    const { action, user } = await setup();
    await user.keyboard("{End}{Enter}");
    await flushTasks(2);
    // End clears the highlight for the results on their way too.
    expect(action.mock.calls.map(([next]) => next)).toEqual([["jam"]]);
  });

  it("does not wait when the results are there and nothing matches", async () => {
    const { search, action, user } = await setup();
    await type(user, "x");
    await settle(search, "jamx");
    await user.keyboard("{Enter}");
    expect(action.mock.calls.map(([next]) => next)).toEqual([["jamx"]]);
  });

  it("does not wait without autoHighlight", async () => {
    const search = createSearch();
    for (const query of ["", "j"]) search.resolve(query);
    const action = vi.fn<Action>();
    const user = setupUser();
    render(<Tags search={search} autoHighlight={false} valueChangeAction={action} />);
    await type(user, "j");
    await type(user, "am{Enter}");
    expect(action.mock.calls.map(([next]) => next)).toEqual([["jam"]]);
  });
});

describe("single mode", () => {
  async function single(allowCustomValue: boolean) {
    const search = createSearch();
    for (const query of ["", "j", "ja"]) search.resolve(query);
    const action = vi.fn<ValueAction>();
    const submit = vi.fn((event: FormEvent) => event.preventDefault());
    const user = setupUser();
    render(
      <form onSubmit={submit}>
        <Harness
          root={{ allowCustomValue, autoHighlight: true, valueChangeAction: action }}
          results={(query) => <search.Results query={query} />}
        />
        <button type="submit">Save</button>
      </form>,
    );
    await type(user, "ja");
    await type(user, "m");
    expect(list()).toHaveAttribute("data-stale", "");
    const picks = () => action.mock.calls.map(([next, { custom }]) => [next, custom]);
    return { search, user, picks, submit };
  }

  it.each([true, false])(
    "allowCustomValue=%s: waits, then picks the first match",
    async (custom) => {
      const { search, user, picks, submit } = await single(custom);
      await user.keyboard("{Enter}");
      await flushTasks(2);
      expect(picks()).toEqual([]);
      await settle(search, "jam");
      expect(picks()).toEqual([["jm", false]]);
      expect(input().value).toBe("Jamaica");
      expect(isOpen()).toBe(false);
      expect(submit).not.toHaveBeenCalled();
    },
  );

  it.each([true, false])("allowCustomValue=%s: nothing matches", async (custom) => {
    const { search, user, picks } = await single(custom);
    await type(user, "x{Enter}");
    await settle(search, "jamx");
    expect(picks()).toEqual(custom ? [["jamx", true]] : []);
    expect(input().value).toBe("jamx");
    expect(isOpen()).toBe(!custom);
  });

  it("a second Enter waits too and submits nothing", async () => {
    const { search, user, picks, submit } = await single(true);
    await user.keyboard("{Enter}{Enter}");
    await flushTasks(2);
    expect(picks()).toEqual([]);
    await settle(search, "jam");
    expect(picks()).toEqual([["jm", false]]);
    expect(submit).not.toHaveBeenCalled();
  });

  it("without allowCustomValue a second Enter waits too, and the next key drops the Enter", async () => {
    const { search, user, picks } = await single(false);
    await user.keyboard("{Enter}{Enter}");
    await settle(search, "jam");
    expect(picks()).toEqual([["jm", false]]);
    await type(user, "{Backspace}x{Enter}{Backspace}");
    await settle(search, "Jamaicx");
    await settle(search, "Jamaic");
    expect(picks()).toHaveLength(1);
    expect(input().value).toBe("Jamaic");
  });

  it("leaving commits the text once", async () => {
    const { search, user, picks } = await single(true);
    await user.keyboard("{Enter}");
    act(() => screen.getByTestId("next").focus());
    await flushTasks(2);
    await settle(search, "jam");
    expect(picks()).toEqual([["jam", true]]);
  });
});

describe("Enter while the open itself is on its way", () => {
  async function opening(root: object) {
    const open = deferred();
    const action = vi.fn();
    const submit = vi.fn((event: FormEvent) => event.preventDefault());
    const user = setupUser();
    render(
      <form onSubmit={submit}>
        <Harness
          root={{ openChangeAction: () => open.promise, valueChangeAction: action, ...root }}
        />
        <button type="submit">Save</button>
      </form>,
    );
    act(() => input().focus());
    return { open, action, submit, user };
  }

  it.each([{}, { allowCustomValue: true, autoHighlight: true }])(
    "%o: waits, submits nothing, picks",
    async (root) => {
      const { open, action, submit, user } = await opening(root);
      await user.keyboard("ja{Enter}");
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(submit).not.toHaveBeenCalled();
      expect(action).not.toHaveBeenCalled();
      await act(async () => open.resolve());
      await flushTasks(2);
      expect(action.mock.calls.map(([next]) => next)).toEqual(["jp"]);
    },
  );

  it("End before Enter: the text, at once", async () => {
    const { action, user } = await opening({ allowCustomValue: true });
    await user.keyboard("ja{End}");
    await flushTasks(2);
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(action.mock.calls.map(([next]) => next)).toEqual(["ja"]);
  });

  it.each<[object, string[]]>([
    [{ allowCustomValue: true }, ["ja"]],
    [{ autoHighlight: false }, []],
  ])("%o, not highlighting: does at once what it does in the open listbox", async (root, picks) => {
    const { open, action, submit, user } = await opening(root);
    await user.keyboard("ja{Enter}");
    await flushTasks(2);
    expect(action.mock.calls.map(([next]) => next)).toEqual(picks);
    expect(submit).not.toHaveBeenCalled();
    await act(async () => open.resolve());
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(picks.length);
    expect(isOpen()).toBe(picks.length === 0);
  });

  it.each<[object, string[][], string]>([
    [{ allowCustomValue: true, autoHighlight: false }, [["ja"]], ""],
    [{ autoHighlight: false }, [], "ja"],
  ])("tags, %o: adds the text at once, or keeps it", async (root, picks, text) => {
    const { open, action, submit, user } = await opening({ selectionMode: "multiple", ...root });
    await user.keyboard("ja{Enter}");
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expect(action.mock.calls.map(([next]) => next)).toEqual(picks);
    expect(input().value).toBe(text);
    expect(submit).not.toHaveBeenCalled();
    // The listbox still opens, for the next tag, as after an Enter in the shown listbox.
    await act(async () => open.resolve());
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    expect(action).toHaveBeenCalledTimes(picks.length);
  });

  // The value of each Enter, and how often the form is submitted.
  it.each<[object, unknown[], number]>([
    [{ selectionMode: "multiple", allowCustomValue: true, autoHighlight: false }, [["ja"]], 0],
    [{ selectionMode: "multiple", autoHighlight: false }, [], 0],
    [{ selectionMode: "multiple", allowCustomValue: true }, [["jp"]], 0],
    [{ selectionMode: "multiple" }, [["jp"]], 0],
    [{ autoHighlight: false }, [], 0],
    [{ allowCustomValue: true, autoHighlight: true }, ["jp"], 0],
    [{}, ["jp"], 0],
    // The first commits the text and closes; the second is an Enter in a closed combobox.
    [{ allowCustomValue: true }, ["ja"], 1],
  ])("%o: a second Enter", async (root, picks, submits) => {
    const { open, action, submit, user } = await opening(root);
    await user.keyboard("ja{Enter}");
    await flushTasks(2);
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(submit).toHaveBeenCalledTimes(submits);
    await act(async () => open.resolve());
    await flushTasks(2);
    expect(action.mock.calls.map(([next]) => next)).toEqual(picks);
    expect(submit).toHaveBeenCalledTimes(submits);
  });

  it("tags, an empty text: Enter submits nothing, as in the shown listbox; after Escape it submits", async () => {
    const { submit, user } = await opening({ selectionMode: "multiple" });
    await user.keyboard("{ArrowDown}{Enter}");
    expect(submit).not.toHaveBeenCalled();
    await user.keyboard("{Escape}{Enter}");
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("a text the app put there does not wait: the form submits", async () => {
    const { action, submit, user } = await opening({
      allowCustomValue: true,
      openOnClick: true,
      defaultInputValue: "ja",
    });
    await user.click(input());
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(action.mock.calls.map(([next]) => next)).toEqual(["ja"]);
  });

  it("a rejected open commits the text", async () => {
    const { open, action, user } = await opening({
      allowCustomValue: true,
      autoHighlight: true,
      openChangeAction: (_: boolean, details: { reject: () => void }) =>
        open.promise.then(() => details.reject()),
    });
    await user.keyboard("ja{Enter}");
    await flushTasks(2);
    expect(action).not.toHaveBeenCalled();
    await act(async () => open.resolve());
    await flushTasks(2);
    expect(action.mock.calls.map(([next]) => next)).toEqual(["ja"]);
  });
});

it("results that fail: Enter adds the text", async () => {
  silenceErrors();
  const errors = errorProbe();
  const fail = deferred();
  function Failing({ query }: { query: string }) {
    if (query === "jam") use(fail.promise);
    return <Combobox.Option value="jp">Japan</Combobox.Option>;
  }
  const action = vi.fn<Action>();
  const user = setupUser();
  render(
    <Combobox.Root selectionMode="multiple" allowCustomValue valueChangeAction={action}>
      <Combobox.Input data-testid="input" aria-label="Tags" />
      <Combobox.Popup data-testid="popup">
        <ErrorWatch probe={errors}>
          <Combobox.List data-testid="list">
            {({ query }) => <Failing query={query} />}
          </Combobox.List>
        </ErrorWatch>
      </Combobox.Popup>
    </Combobox.Root>,
  );
  await type(user, "ja");
  await type(user, "m{Enter}");
  expect(action).not.toHaveBeenCalled();
  await act(async () => fail.reject(new Error("offline")));
  await flushTasks(3);
  expect(action.mock.calls.map(([next]) => next)).toEqual([["jam"]]);
});
