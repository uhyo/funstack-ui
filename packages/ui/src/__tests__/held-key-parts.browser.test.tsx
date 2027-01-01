// A held Enter or Space in the parts that pick or move the focus without a popup (collection.md
// 17.6 rule 4, conventions 3.9.20 item 6): one press, one activation, as a native checkbox. Real
// key repeats. The popups' rows are in internal/overlay/held-key.browser.test.tsx.
import { useState } from "react";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Grid } from "../grid/index.js";
import { Listbox } from "../listbox/index.js";
import { TagGroup } from "../tag-group/index.js";
import { Toast, createToastManager } from "../toast/index.js";
import { Tree } from "../tree/index.js";
import { holdKey, releaseKey } from "./browser-commands.js";
import { leaveActEnvironment, quietPeriod } from "./browser-helpers.js";

type Act = (value: unknown) => void;

const el = (id: string): HTMLElement => screen.getByTestId(id);

/** One press of `key` on the focused element with five repeats, each after the work of the last. */
async function hold(key: "Enter" | "Space"): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await holdKey(key);
    await quietPeriod(30, "the key acts");
  }
  await releaseKey();
  await quietPeriod(50, "the release acts");
}

beforeEach(() => {
  leaveActEnvironment();
});

function Members({ act }: { act: Act }) {
  return (
    <Grid.Root selectionMode="multiple" valueChangeAction={act}>
      <Grid.Table aria-label="Members">
        <Grid.Body>
          <Grid.Row value="ann">
            <Grid.Cell data-testid="one">
              <button onClick={() => act("edit")}>Edit</button>
            </Grid.Cell>
            <Grid.Cell data-testid="two">
              <button data-testid="first" onClick={() => act("up")}>
                Up
              </button>
              <button onClick={() => act("down")}>Down</button>
            </Grid.Cell>
          </Grid.Row>
        </Grid.Body>
      </Grid.Table>
    </Grid.Root>
  );
}

const both = ["Enter", "Space"] as const;
const parts: readonly [string, string, readonly ("Enter" | "Space")[], (act: Act) => ReactNode][] =
  [
    [
      "a multiple Listbox option",
      "target",
      both,
      (act) => (
        <Listbox.Root multiple valueChangeAction={act}>
          <Listbox.List aria-label="Fruit">
            <Listbox.Option value="apple" data-testid="target">
              Apple
            </Listbox.Option>
          </Listbox.List>
        </Listbox.Root>
      ),
    ],
    [
      "a multiple Tree row",
      "target",
      both,
      (act) => (
        <Tree.Root selectionMode="multiple" valueChangeAction={act}>
          <Tree.List aria-label="Files">
            <Tree.Item value="a">
              <Tree.Row data-testid="target">a</Tree.Row>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>
      ),
    ],
    [
      "a Tree branch",
      "target",
      both,
      (act) => (
        <Tree.Root defaultOpen={[]} openChangeAction={act}>
          <Tree.List aria-label="Files">
            <Tree.Item value="src" branch>
              <Tree.Row data-testid="target">src</Tree.Row>
              <Tree.Group>
                <Tree.Item value="src/a">
                  <Tree.Row>a</Tree.Row>
                </Tree.Item>
              </Tree.Group>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>
      ),
    ],
    [
      "a Tree row that is a link",
      "target",
      ["Space"],
      (act) => (
        <Tree.Root>
          <Tree.List aria-label="Pages">
            <Tree.Item value="a">
              <Tree.Row
                data-testid="target"
                render={
                  <a
                    href="#a"
                    onClick={(event) => {
                      event.preventDefault();
                      act("follow");
                    }}
                  />
                }
              >
                a
              </Tree.Row>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>
      ),
    ],
    ["a Grid cell with one button", "one", both, (act) => <Members act={act} />],
  ];

describe.each(parts)("%s", (_name, id, keys, ui) => {
  it.each(keys)("a held %s acts once, a second press again", async (key) => {
    const act = vi.fn();
    render(ui(act));
    el(id).focus();
    await hold(key);
    expect(act).toHaveBeenCalledTimes(1);
    await hold(key);
    expect(act).toHaveBeenCalledTimes(2);
  });
});

it("Grid: an Enter that moves the focus into a cell does not press what is there", async () => {
  const act = vi.fn();
  render(<Members act={act} />);
  el("two").focus();
  await hold("Enter");
  expect(el("first")).toHaveFocus();
  expect(act).not.toHaveBeenCalled();
  await holdKey("Enter");
  expect(act).toHaveBeenCalledExactlyOnceWith("up");
});

it("TagGroup.Remove: a held Enter removes one tag", async () => {
  const act = vi.fn();
  function App() {
    const [tags, setTags] = useState(["a", "b", "c"]);
    return (
      <TagGroup.Root
        removeAction={(tag: string) => {
          act(tag);
          setTags((now) => now.filter((other) => other !== tag));
        }}
      >
        <TagGroup.List aria-label="Labels">
          {tags.map((tag) => (
            <TagGroup.Tag key={tag} value={tag}>
              {tag}
              <TagGroup.Remove data-testid={`remove-${tag}`} aria-label={`Remove ${tag}`} />
            </TagGroup.Tag>
          ))}
        </TagGroup.List>
      </TagGroup.Root>
    );
  }
  render(<App />);
  el("remove-a").focus();
  await hold("Enter");
  expect(el("remove-b")).toHaveFocus();
  expect(act.mock.calls).toEqual([["a"]]);
  await hold("Enter");
  expect(act.mock.calls).toEqual([["a"], ["b"]]);
  // Space on a button acts at its release.
  await hold("Space");
  expect(act.mock.calls).toEqual([["a"], ["b"], ["c"]]);
});

it("Toast.Close: a held Enter does not press the button that gets the focus back", async () => {
  const act = vi.fn();
  const manager = createToastManager();
  render(
    <>
      <button data-testid="page" onClick={act}>
        Save
      </button>
      <Toast.Viewport manager={manager}>
        {({ toasts }) =>
          toasts.map((toast) => (
            <Toast.Root key={toast.id} toast={toast}>
              <Toast.Title />
              <Toast.Close data-testid="close">Close</Toast.Close>
            </Toast.Root>
          ))
        }
      </Toast.Viewport>
    </>,
  );
  manager.add({ title: "Saved" });
  await vi.waitFor(() => expect(el("close")).toBeVisible());
  el("page").focus();
  el("close").focus();
  await hold("Enter");
  expect(el("page")).toHaveFocus();
  expect(act).not.toHaveBeenCalled();
  await holdKey("Enter");
  expect(act).toHaveBeenCalledTimes(1);
});
