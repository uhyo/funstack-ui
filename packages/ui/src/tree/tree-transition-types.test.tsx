// View Transition types of Tree (conventions 5.3): `fsui-tree` on every dispatch;
// `fsui-tree-open` / `-close` on an open dispatch by its diff, with the instance type of every
// branch it opens or closes (a Group's string `transition`, conventions 5.1); `fsui-tree-select` /
// `-deselect` on a value dispatch, as Listbox. The single-gesture rows come from the value-action
// suite (drivers __tests__/drivers/tree.tsx). Isolated: it mocks "react"
// (see __tests__/transition-type-spy.ts).
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { treeMultipleDriver, treeOpenDriver, treeSingleDriver } from "../__tests__/drivers/tree.js";
import { deferred, setupUser } from "../__tests__/helpers.js";
import {
  addTransitionTypeSpy,
  recordedInstanceTypes,
  recordedTransitionTypes,
} from "../__tests__/transition-type-spy.js";
import { describeValueTransitionTypes } from "../__tests__/value-action-suite.js";
import { Tree } from "./index.js";

vi.mock("react", async (importOriginal) => {
  const { withTransitionTypeSpy } = await import("../__tests__/transition-type-spy.js");
  return withTransitionTypeSpy(await importOriginal<typeof import("react")>());
});

describeValueTransitionTypes(treeOpenDriver);
describeValueTransitionTypes(treeSingleDriver);
describeValueTransitionTypes(treeMultipleDriver);

const BRANCHES = ["a", "b", "c"];

function Branches({ action, id }: { action?: () => unknown; id: string }) {
  return (
    <Tree.Root {...(action !== undefined && { openChangeAction: action })}>
      <Tree.List aria-label="Files" data-testid={`${id}-list`}>
        {BRANCHES.map((v) => (
          <Tree.Item key={v} value={v} branch>
            <Tree.Row data-testid={`${id}-${v}`}>{v}</Tree.Row>
            <Tree.Group>
              <Tree.Item value={`${v}/1`}>
                <Tree.Row>{`${v}1`}</Tree.Row>
              </Tree.Item>
            </Tree.Group>
          </Tree.Item>
        ))}
      </Tree.List>
    </Tree.Root>
  );
}

describe("Tree transition types", () => {
  it("`*` opens several branches: one dispatch, -open, one instance type per branch", async () => {
    const d = deferred();
    render(<Branches id="t" action={() => d.promise} />);
    act(() => screen.getByTestId("t-a").focus());
    addTransitionTypeSpy.mockClear();
    await setupUser().keyboard("*");
    expect(recordedTransitionTypes()).toEqual(["fsui-tree", "fsui-tree-open"]);
    const instances = recordedInstanceTypes();
    expect(instances).toHaveLength(3);
    expect(new Set(instances).size).toBe(3);
    await act(async () => d.resolve());
  });

  it("the instance types of two Trees differ for the same branch value", async () => {
    const d = deferred();
    render(
      <>
        <Branches id="x" action={() => d.promise} />
        <Branches id="y" action={() => d.promise} />
      </>,
    );
    const user = setupUser();
    act(() => screen.getByTestId("x-a").focus());
    addTransitionTypeSpy.mockClear();
    await user.keyboard("{ArrowRight}");
    const first = recordedInstanceTypes();
    act(() => screen.getByTestId("y-a").focus());
    addTransitionTypeSpy.mockClear();
    await user.keyboard("{ArrowRight}");
    const second = recordedInstanceTypes();
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(first[0]).not.toBe(second[0]);
    await act(async () => d.resolve());
  });

  it("a range that adds and removes carries both select kinds", async () => {
    render(
      <Tree.Root selectionMode="multiple" defaultOpen={["a"]}>
        <Tree.List aria-label="Files">
          {BRANCHES.map((v) => (
            <Tree.Item key={v} value={v} branch>
              <Tree.Row data-testid={v}>{v}</Tree.Row>
              <Tree.Group>
                <Tree.Item value={`${v}/1`}>
                  <Tree.Row data-testid={`${v}/1`}>{`${v}1`}</Tree.Row>
                </Tree.Item>
              </Tree.Group>
            </Tree.Item>
          ))}
        </Tree.List>
      </Tree.Root>,
    );
    const user = setupUser();
    await user.click(screen.getByTestId("a/1"));
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    addTransitionTypeSpy.mockClear();
    // Across the anchor: a joins, b leaves.
    await user.keyboard("{Shift>}{Home}{/Shift}");
    expect(recordedTransitionTypes()).toEqual([
      "fsui-tree",
      "fsui-tree-select",
      "fsui-tree-deselect",
    ]);
  });

  it("no action, uncontrolled: an open still carries its types (the urgent path's companion)", async () => {
    render(<Branches id="u" />);
    act(() => screen.getByTestId("u-b").focus());
    addTransitionTypeSpy.mockClear();
    await setupUser().keyboard("{ArrowRight}");
    expect(recordedTransitionTypes()).toEqual(["fsui-tree", "fsui-tree-open"]);
    expect(recordedInstanceTypes()).toHaveLength(1);
  });

  it("a disabled Root dispatches nothing: no types", async () => {
    render(
      <Tree.Root disabled>
        <Tree.List aria-label="Files">
          <Tree.Item value="a" branch>
            <Tree.Row data-testid="a">a</Tree.Row>
          </Tree.Item>
        </Tree.List>
      </Tree.Root>,
    );
    act(() => screen.getByTestId("a").focus());
    addTransitionTypeSpy.mockClear();
    await setupUser().keyboard("{ArrowRight}{Enter}*");
    expect(addTransitionTypeSpy).not.toHaveBeenCalled();
  });
});
