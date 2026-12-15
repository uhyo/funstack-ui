// View Transition types of Listbox (conventions 5.3): fsui-listbox plus -select for every
// single-mode dispatch and, with `multiple`, -select when something is added and -deselect when
// something is removed. The pick rows come from the value-action suite (drivers
// __tests__/drivers/listbox.tsx); see __tests__/transition-type-spy.ts.
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { listboxMultipleDriver, listboxSingleDriver } from "../__tests__/drivers/listbox.js";
import { setupUser } from "../__tests__/helpers.js";
import { addTransitionTypeSpy, recordedTransitionTypes } from "../__tests__/transition-type-spy.js";
import { describeValueTransitionTypes } from "../__tests__/value-action-suite.js";
import { Listbox } from "./index.js";

vi.mock("react", async (importOriginal) => {
  const { withTransitionTypeSpy } = await import("../__tests__/transition-type-spy.js");
  return withTransitionTypeSpy(await importOriginal<typeof import("react")>());
});

describeValueTransitionTypes(listboxSingleDriver);
describeValueTransitionTypes(listboxMultipleDriver);

const FRUITS = ["apple", "banana", "cherry", "date"];

describe("Listbox transition types", () => {
  it("a range that adds and removes, and a form reset that does both, carry both kinds", async () => {
    render(
      <form data-testid="form">
        <Listbox.Root selectionMode="multiple" defaultValue={["date"]}>
          <Listbox.List aria-label="Fruits">
            {FRUITS.map((v) => (
              <Listbox.Option key={v} value={v} data-testid={v}>
                {v}
              </Listbox.Option>
            ))}
          </Listbox.List>
        </Listbox.Root>
      </form>,
    );
    const user = setupUser();
    await user.click(screen.getByTestId("banana"));
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    addTransitionTypeSpy.mockClear();
    // One gesture across the anchor: apple joins, cherry leaves.
    await user.keyboard("{Shift>}{Home}{/Shift}");
    expect(recordedTransitionTypes()).toEqual([
      "fsui-listbox",
      "fsui-listbox-select",
      "fsui-listbox-deselect",
    ]);
    // The reset target (date) is deselected: the reset adds it and removes the rest.
    await user.click(screen.getByTestId("date"));
    addTransitionTypeSpy.mockClear();
    await act(async () => {
      (screen.getByTestId("form") as HTMLFormElement).reset();
    });
    expect(recordedTransitionTypes()).toEqual([
      "fsui-listbox",
      "fsui-listbox-select",
      "fsui-listbox-deselect",
    ]);
  });

  it("single: a form reset carries -select", async () => {
    render(
      <form data-testid="form">
        <Listbox.Root defaultValue="apple">
          <Listbox.List aria-label="Fruits">
            {FRUITS.map((v) => (
              <Listbox.Option key={v} value={v} data-testid={v}>
                {v}
              </Listbox.Option>
            ))}
          </Listbox.List>
        </Listbox.Root>
      </form>,
    );
    const user = setupUser();
    await user.click(screen.getByTestId("cherry"));
    addTransitionTypeSpy.mockClear();
    await act(async () => {
      (screen.getByTestId("form") as HTMLFormElement).reset();
    });
    expect(recordedTransitionTypes()).toEqual(["fsui-listbox", "fsui-listbox-select"]);
  });
});
