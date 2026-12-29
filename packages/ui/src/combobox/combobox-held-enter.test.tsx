// Enter before the results for the text are there (design/components/combobox.md 15.9): a tag
// picker (`multiple`, `allowCustomValue`, `autoHighlight`) decides between the first match and the
// typed text by the options for that text, not by which was faster. The real keyboard with a
// list that is slow to render is in combobox-multiple.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createSearch, input, isOpen, list, option, popup } from "../__tests__/combobox-harness.js";
import { flushTasks, setupUser } from "../__tests__/helpers.js";
import { Combobox } from "./index.js";
import type { ComboboxMultipleValueChangeDetails, ComboboxRootMultipleProps } from "./index.js";

type Search = ReturnType<typeof createSearch>;
type Action = (next: string[], details: ComboboxMultipleValueChangeDetails) => unknown;

function Tags({ search, ...root }: { search: Search } & Partial<ComboboxRootMultipleProps>) {
  return (
    <>
      <Combobox.Root selectionMode="multiple" allowCustomValue autoHighlight {...root}>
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

  it.each([
    ["a second Enter", "{Enter}", ""],
    ["the next word", "f", "f"],
  ])("%s ends the wait: the text is added at once", async (_, keys, text) => {
    const { search, action, user } = await setup();
    await user.keyboard("{Enter}");
    await user.keyboard(keys);
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.lastCall![0]).toEqual(["jam"]);
    expect(input().value).toBe(text);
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
