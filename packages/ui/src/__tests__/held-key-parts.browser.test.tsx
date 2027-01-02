// A held Enter or Space in the parts that are on or off, pick, or move the focus without a popup
// (conventions 3.9.20, collection.md 17.6 rule 4): one press, one change, as a native checkbox. Real
// key repeats. The popups' rows are in internal/overlay/held-key.browser.test.tsx.
import { useState } from "react";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Accordion } from "../accordion/index.js";
import { Button } from "../button/index.js";
import { Checkbox } from "../checkbox/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Grid } from "../grid/index.js";
import { FileUpload } from "../file-upload/index.js";
import { Listbox } from "../listbox/index.js";
import { Menu } from "../menu/index.js";
import { Switch } from "../switch/index.js";
import { TagGroup } from "../tag-group/index.js";
import { Toast, createToastManager } from "../toast/index.js";
import { Toggle } from "../toggle/index.js";
import { ToggleGroup } from "../toggle-group/index.js";
import { Tree } from "../tree/index.js";
import { holdKey, releaseKey } from "./browser-commands.js";
import { pick, textFile } from "./file-upload-helpers.js";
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
    [
      "a Grid's SortTrigger",
      "target",
      both,
      (act) => (
        <Grid.Root sortChangeAction={act}>
          <Grid.Table aria-label="Members">
            <Grid.Head>
              <Grid.Row>
                <Grid.ColumnHeader column="name">
                  <Grid.SortTrigger data-testid="target">Name</Grid.SortTrigger>
                </Grid.ColumnHeader>
              </Grid.Row>
            </Grid.Head>
          </Grid.Table>
        </Grid.Root>
      ),
    ],
    [
      "a Toggle",
      "target",
      both,
      (act) => (
        <Toggle data-testid="target" pressedChangeAction={act}>
          Bold
        </Toggle>
      ),
    ],
    [
      "a Toggle rendered as a link",
      "target",
      ["Enter"],
      (act) => (
        <Toggle data-testid="target" render={<a href="#bold" />} pressedChangeAction={act}>
          Bold
        </Toggle>
      ),
    ],
    [
      "an item of a multiple ToggleGroup",
      "target",
      both,
      (act) => (
        <ToggleGroup.Root aria-label="Style" valueChangeAction={act}>
          <ToggleGroup.Item value="bold" data-testid="target">
            Bold
          </ToggleGroup.Item>
        </ToggleGroup.Root>
      ),
    ],
    [
      "an item of an exclusive ToggleGroup",
      "target",
      both,
      (act) => (
        <ToggleGroup.Root exclusive aria-label="Align" valueChangeAction={act}>
          <ToggleGroup.Item value="left" data-testid="target">
            Left
          </ToggleGroup.Item>
        </ToggleGroup.Root>
      ),
    ],
    [
      "an Accordion Trigger",
      "target",
      both,
      (act) => (
        <Accordion.Root defaultValue={[]} valueChangeAction={act}>
          <Accordion.Item value="a">
            <Accordion.Trigger data-testid="target">A</Accordion.Trigger>
            <Accordion.Panel>Text</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>
      ),
    ],
    [
      "a Collapsible Trigger",
      "target",
      both,
      (act) => (
        <Collapsible.Root defaultOpen={false} openChangeAction={act}>
          <Collapsible.Trigger data-testid="target">More</Collapsible.Trigger>
          <Collapsible.Panel>Text</Collapsible.Panel>
        </Collapsible.Root>
      ),
    ],
    [
      "a Switch",
      "target",
      ["Space"],
      (act) => <Switch data-testid="target" aria-label="Wi-Fi" checkedChangeAction={act} />,
    ],
    [
      "a Checkbox",
      "target",
      ["Space"],
      (act) => <Checkbox data-testid="target" aria-label="Agree" checkedChangeAction={act} />,
    ],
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

it("FileUpload.Remove: a held Enter removes one file", async () => {
  render(
    <FileUpload.Root multiple>
      <FileUpload.Trigger>Choose</FileUpload.Trigger>
      <FileUpload.List>
        {({ items }) =>
          items.map((item) => (
            <FileUpload.Item key={item.id} item={item}>
              <FileUpload.Remove data-testid={`remove-${item.file.name}`}>x</FileUpload.Remove>
            </FileUpload.Item>
          ))
        }
      </FileUpload.List>
    </FileUpload.Root>,
  );
  await pick(["a", "b", "c"].map((name) => textFile(name)));
  el("remove-a").focus();
  await hold("Enter");
  expect(el("remove-b")).toHaveFocus();
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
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

it("a Button goes on repeating, also one inside an Accordion Trigger", async () => {
  const act = vi.fn();
  render(
    <>
      <Button data-testid="more" action={() => act("more")}>
        +
      </Button>
      <Accordion.Root defaultValue={[]} valueChangeAction={() => act("toggle")}>
        <Accordion.Item value="a">
          <Accordion.Trigger>
            A <Button data-testid="nested" action={() => act("nested")} />
          </Accordion.Trigger>
          <Accordion.Panel>Text</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>
    </>,
  );
  for (const id of ["more", "nested"]) {
    act.mockClear();
    el(id).focus();
    await hold("Enter");
    expect(act.mock.calls).toEqual(Array.from({ length: 6 }, () => [id]));
  }
});

describe("typeahead: a held Space is one character, and picks nothing", () => {
  const act = vi.fn();
  beforeEach(() => {
    act.mockClear();
  });

  async function search(): Promise<void> {
    await holdKey("n");
    await releaseKey();
    for (let i = 0; i < 4; i++) await holdKey("Space");
    await releaseKey();
    await holdKey("y");
    await releaseKey();
    await vi.waitFor(() => expect(el("york")).toHaveFocus());
    expect(act).not.toHaveBeenCalled();
  }

  it("Listbox", async () => {
    render(
      <Listbox.Root multiple valueChangeAction={act}>
        <Listbox.List aria-label="City">
          <Listbox.Option value="nice" data-testid="first">
            N ice
          </Listbox.Option>
          <Listbox.Option value="new">N ew</Listbox.Option>
          <Listbox.Option value="york" data-testid="york">
            N york
          </Listbox.Option>
        </Listbox.List>
      </Listbox.Root>,
    );
    el("first").focus();
    await search();
  });

  it("Tree", async () => {
    render(
      <Tree.Root selectionMode="multiple" valueChangeAction={act}>
        <Tree.List aria-label="City">
          <Tree.Item value="nice">
            <Tree.Row data-testid="first">N ice</Tree.Row>
          </Tree.Item>
          <Tree.Item value="new">
            <Tree.Row>N ew</Tree.Row>
          </Tree.Item>
          <Tree.Item value="york">
            <Tree.Row data-testid="york">N york</Tree.Row>
          </Tree.Item>
        </Tree.List>
      </Tree.Root>,
    );
    el("first").focus();
    await search();
  });

  it("Menu", async () => {
    render(
      <Menu.Root>
        <Menu.Trigger data-testid="trigger">City</Menu.Trigger>
        <Menu.Popup>
          <Menu.Item data-testid="first" action={act}>
            N ice
          </Menu.Item>
          <Menu.Item action={act}>N ew</Menu.Item>
          <Menu.Item data-testid="york" action={act}>
            N york
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );
    el("trigger").click();
    await vi.waitFor(() => expect(el("first")).toBeVisible());
    el("first").focus();
    await search();
  });
});
