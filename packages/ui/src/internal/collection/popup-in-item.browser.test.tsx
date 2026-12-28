// A popup rendered inside an item of a collection keeps its own keys, Escapes and presses (#328,
// design/collection.md 17.12), in the three engines: every popup of the library in a cell of an
// interactive Grid, and a popup (in place, and portalled: React events still bubble to the item)
// in a Tree Row, a Tree Item, a Listbox Option and a TagGroup Tag. The Escape rows need real close
// watchers, which jsdom does not have.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { centre, mouse } from "../../__tests__/browser-commands.js";
import { addStyle, flushFor, onCleanup, settle } from "../../__tests__/browser-helpers.js";
import { user } from "../../__tests__/browser-user.js";
import { browserName, supportsAriaNotify, supportsBaseSelect } from "../../__tests__/engine.js";
import { Combobox } from "../../combobox/index.js";
import { Dialog } from "../../dialog/index.js";
import { Grid } from "../../grid/index.js";
import { HoverCard } from "../../hover-card/index.js";
import { Listbox } from "../../listbox/index.js";
import { Menu } from "../../menu/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { Popover } from "../../popover/index.js";
import { Select } from "../../select/index.js";
import { TagGroup } from "../../tag-group/index.js";
import { Tooltip } from "../../tooltip/index.js";
import { Tree } from "../../tree/index.js";

const byId = (id: string) => screen.getByTestId(id);
const active = () => document.activeElement;
const shown = (id: string) => {
  const element = screen.queryByTestId(id);
  if (element === null) return false;
  // `Popover.Popup` is a `<dialog popover>`: shown as a popover, never `open`.
  return element.matches(":popover-open") || (element as HTMLDialogElement).open === true;
};
const focus = (id: string) => byId(id).focus();

/** A press at the element: Playwright's own click waits, as `aria-disabled` is inherited. */
const press = async (id: string) => {
  const { x, y } = centre(byId(id));
  await mouse.click(x, y);
  await flushFor();
};

beforeEach(() => {
  // The pointer over a Trigger would open the hover popups of the next row.
  return mouse.move(1, 1);
});
afterEach(async () => {
  await mouse.releaseHeld();
});

/** In place, or in `<body>` through a portal, where the DOM no longer says whose popup it is. */
function Place({ portal, children }: { portal: boolean; children: ReactNode }): ReactNode {
  return portal ? createPortal(children, document.body) : children;
}

interface PopupProps {
  readonly portal?: boolean;
}

function MenuBox({ portal = false }: PopupProps) {
  return (
    <Menu.Root>
      <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
      <Place portal={portal}>
        <Menu.Popup data-testid="popup">
          <Menu.Item data-testid="one">One</Menu.Item>
          <Menu.Root>
            <Menu.SubmenuTrigger data-testid="more">More</Menu.SubmenuTrigger>
            <Menu.Popup data-testid="submenu">
              <Menu.Item data-testid="sub">Sub one</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menu.Popup>
      </Place>
    </Menu.Root>
  );
}

function PopoverBox({ portal = false }: PopupProps) {
  return (
    <Popover.Root>
      <Popover.Trigger data-testid="trigger">Details</Popover.Trigger>
      <Place portal={portal}>
        <Popover.Popup data-testid="popup" aria-label="Details" style={{ padding: 20 }}>
          <p data-testid="text">Some text</p>
          <button type="button" data-testid="inside">
            Inside
          </button>
          <input aria-label="Note" data-testid="input" />
        </Popover.Popup>
      </Place>
    </Popover.Root>
  );
}

function DialogBox({ portal = false, modal = true }: PopupProps & { modal?: boolean }) {
  return (
    <Dialog.Root modal={modal}>
      <Dialog.Trigger data-testid="trigger">Edit</Dialog.Trigger>
      <Place portal={portal}>
        <Dialog.Popup data-testid="popup" aria-label="Edit">
          <p data-testid="text">Some text</p>
          <button type="button" data-testid="inside">
            Inside
          </button>
        </Dialog.Popup>
      </Place>
    </Dialog.Root>
  );
}

function ComboboxBox({ portal = false }: PopupProps) {
  return (
    <Combobox.Root>
      <Combobox.Input aria-label="Fruit" data-testid="trigger" />
      <Place portal={portal}>
        <Combobox.Popup data-testid="popup">
          <Combobox.List aria-label="Fruits">
            <Combobox.Option value="apple" data-testid="option">
              Apple
            </Combobox.Option>
            <Combobox.Option value="fig">Fig</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Place>
    </Combobox.Root>
  );
}

function MultiSelectBox({ portal = false }: PopupProps) {
  return (
    <MultiSelect.Root>
      <MultiSelect.Trigger aria-label="Toppings" data-testid="trigger">
        <MultiSelect.Value placeholder="Choose" />
      </MultiSelect.Trigger>
      <Place portal={portal}>
        <MultiSelect.Popup data-testid="popup">
          <MultiSelect.List aria-label="Toppings">
            <MultiSelect.Option value="ham" data-testid="option">
              Ham
            </MultiSelect.Option>
            <MultiSelect.Option value="corn">Corn</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </Place>
    </MultiSelect.Root>
  );
}

function HoverCardBox({ portal = false }: PopupProps) {
  return (
    <HoverCard.Root delay={0}>
      <HoverCard.Trigger href="#user" data-testid="trigger">
        User
      </HoverCard.Trigger>
      <Place portal={portal}>
        <HoverCard.Popup data-testid="popup">
          <p data-testid="text">About the user</p>
        </HoverCard.Popup>
      </Place>
    </HoverCard.Root>
  );
}

function TooltipBox({ portal = false }: PopupProps) {
  return (
    <Tooltip.Root delay={0}>
      <Tooltip.Trigger data-testid="trigger">Save</Tooltip.Trigger>
      <Place portal={portal}>
        <Tooltip.Popup data-testid="popup">Save the row</Tooltip.Popup>
      </Place>
    </Tooltip.Root>
  );
}

const ROWS = ["a", "b", "c"] as const;

/** A Grid whose middle row holds `children` in its second cell. */
function GridBox({
  picked,
  children,
}: {
  picked?: (next: readonly string[]) => void;
  children: ReactNode;
}) {
  return (
    <Grid.Root selectionMode="multiple" valueChangeAction={(next) => picked?.(next)}>
      <Grid.Table aria-label="Rows" data-testid="table">
        <Grid.Body>
          {ROWS.map((id) => (
            <Grid.Row key={id} value={id} data-testid={`row-${id}`}>
              <Grid.RowHeader data-testid={`header-${id}`}>{id}</Grid.RowHeader>
              <Grid.Cell data-testid={`cell-${id}`} style={{ width: 200, height: 40 }}>
                {id === "b" ? children : null}
              </Grid.Cell>
            </Grid.Row>
          ))}
        </Grid.Body>
      </Grid.Table>
    </Grid.Root>
  );
}

/** The keys a collection listens to, as `userEvent.keyboard` writes them. */
const KEYS = [
  "{ArrowDown}",
  "{ArrowUp}",
  "{ArrowLeft}",
  "{ArrowRight}",
  "{Home}",
  "{End}",
  "{Control>}{Home}{/Control}",
  "{Control>}{End}{/Control}",
  "{PageDown}",
  "{PageUp}",
  "{Shift>}{ArrowDown}{/Shift}",
  "{Shift>} {/Shift}",
  "{Control>}a{/Control}",
  "{F2}",
  "{Enter}",
  " ",
  "*",
  "b",
] as const;

/** The `keydown`s that reached the window prevented: the popup's plain content prevents none. */
function watchPrevented(): string[] {
  const prevented: string[] = [];
  const listener = (event: KeyboardEvent) => {
    if (event.defaultPrevented) prevented.push(event.key);
  };
  window.addEventListener("keydown", listener);
  onCleanup(() => window.removeEventListener("keydown", listener));
  return prevented;
}

const PLACES = [
  ["in place", false],
  ["portalled", true],
] as const;

describe("a popup in a cell of an interactive Grid", () => {
  const POPUPS: readonly (readonly [
    name: string,
    Popup: (props: PopupProps) => ReactNode,
    /** Opens it from the focused Trigger; `null`: focus on the Trigger opens it. */
    open: string | null,
  ])[] = [
    ["Popover", PopoverBox, "{Enter}"],
    ["Dialog", DialogBox, "{Enter}"],
    ["non-modal Dialog", (props) => <DialogBox {...props} modal={false} />, "{Enter}"],
    ["Combobox", ComboboxBox, "{ArrowDown}"],
    ["MultiSelect", MultiSelectBox, "{ArrowDown}"],
    ["HoverCard", HoverCardBox, null],
    ["Tooltip", TooltipBox, null],
  ];

  describe.each(PLACES)("%s", (_place, portal) => {
    it("Menu: each Escape closes one level, then leaves the cell's content", async () => {
      render(
        <GridBox>
          <MenuBox portal={portal} />
        </GridBox>,
      );
      focus("trigger");
      await user.keyboard("{Enter}");
      await settle(() => expect(active()).toBe(byId("one")));
      await user.keyboard("{ArrowDown}{ArrowRight}");
      await settle(() => expect(active()).toBe(byId("sub")));

      await user.keyboard("{Escape}");
      await settle(() => expect(shown("submenu")).toBe(false));
      await flushFor();
      expect(shown("popup")).toBe(true);
      expect(active()).toBe(byId("more"));

      await user.keyboard("{Escape}");
      await settle(() => expect(shown("popup")).toBe(false));
      await flushFor();
      expect(active()).toBe(byId("trigger"));

      await user.keyboard("{Escape}");
      expect(active()).toBe(byId("cell-b"));
    });

    it.each(POPUPS)(
      "%s: Escape closes it with focus on the Trigger; the next one leaves the cell's content",
      async (_name, Popup, open) => {
        render(
          <GridBox>
            <Popup portal={portal} />
          </GridBox>,
        );
        // A keyboard step first, so the Trigger's focus is a visible one (Tooltip, HoverCard).
        focus("cell-b");
        await user.keyboard("{F2}");
        expect(active()).toBe(byId("trigger"));
        if (open !== null) await user.keyboard(open);
        await settle(() => expect(shown("popup")).toBe(true));

        await user.keyboard("{Escape}");
        await settle(() => expect(shown("popup")).toBe(false));
        await flushFor();
        expect(active()).toBe(byId("trigger"));

        await user.keyboard("{Escape}");
        expect(active()).toBe(byId("cell-b"));
      },
    );

    it("a Menu's own keys work and the Grid takes none of them", async () => {
      const picked = vi.fn();
      const ran = vi.fn();
      render(
        <GridBox picked={picked}>
          <Menu.Root>
            <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
            <Place portal={portal}>
              <Menu.Popup data-testid="popup">
                <Menu.Item data-testid="one">One</Menu.Item>
                <Menu.Item data-testid="two" action={ran}>
                  Two
                </Menu.Item>
              </Menu.Popup>
            </Place>
          </Menu.Root>
        </GridBox>,
      );
      focus("trigger");
      await user.keyboard("{Enter}");
      await settle(() => expect(active()).toBe(byId("one")));
      await user.keyboard("{End}");
      expect(active()).toBe(byId("two"));
      await user.keyboard("{F2}{Control>}a{/Control}");
      expect(active()).toBe(byId("two"));
      expect(shown("popup")).toBe(true);
      await user.keyboard("{Enter}");
      await settle(() => expect(shown("popup")).toBe(false));
      expect(ran).toHaveBeenCalledTimes(1);
      expect(active()).toBe(byId("trigger"));
      expect(picked).not.toHaveBeenCalled();
    });

    it("takes no key from a Popover's content", async () => {
      const picked = vi.fn();
      render(
        <GridBox picked={picked}>
          <PopoverBox portal={portal} />
        </GridBox>,
      );
      const prevented = watchPrevented();
      await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      focus("inside");
      for (const key of KEYS) {
        await user.keyboard(key);
        expect(active(), key).toBe(byId("inside"));
      }
      expect(prevented).toEqual([]);
      expect(shown("popup")).toBe(true);
      expect(picked).not.toHaveBeenCalled();
    });

    it("a press inside a popup does not pick the row", async () => {
      const picked = vi.fn();
      render(
        <GridBox picked={picked}>
          <PopoverBox portal={portal} />
        </GridBox>,
      );
      await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      const text = centre(byId("text"));
      await mouse.click(text.x, text.y);
      await user.click(byId("inside"));
      // With Shift, a press on the row would move focus to the cell and extend the selection.
      await user.keyboard("{Shift>}");
      await mouse.click(text.x, text.y);
      await user.keyboard("{/Shift}");
      await flushFor();
      expect(picked).not.toHaveBeenCalled();
      expect(shown("popup")).toBe(true);
      expect(active()).not.toBe(byId("cell-b"));
    });

    it.each([
      ["Menu", MenuBox, "one"],
      ["Combobox", ComboboxBox, "option"],
      ["MultiSelect", MultiSelectBox, "option"],
      ["Dialog", DialogBox, "text"],
      ["HoverCard", HoverCardBox, "text"],
    ] as const)("a click on a %s's content does not pick the row", async (_name, Popup, id) => {
      const picked = vi.fn();
      render(
        <GridBox picked={picked}>
          <Popup portal={portal} />
        </GridBox>,
      );
      if (_name === "HoverCard") await user.hover(byId("trigger"));
      else if (_name === "Combobox") {
        focus("trigger");
        await user.keyboard("{ArrowDown}");
      } else await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      await user.click(byId(id));
      await flushFor();
      expect(picked).not.toHaveBeenCalled();
    });
  });

  // Only Chromium draws a native select's list where a headless run can open it; the engines
  // with a customizable select open that one by a press.
  it
    .runIf(supportsBaseSelect)
    .each([
      ...(browserName === "chromium" ? [["native", "auto"]] : []),
      ["base-select", "base-select"],
    ])(
    "Select (%s): Escape closes the picker, the next one leaves the content",
    async (_n, look) => {
      render(
        <GridBox>
          <Select.Root
            aria-label="Fruit"
            data-testid="trigger"
            style={{ appearance: look as "auto" }}
          >
            <Select.Option value="a">Apple</Select.Option>
            <Select.Option value="b">Fig</Select.Option>
          </Select.Root>
        </GridBox>,
      );
      const select = byId("trigger");
      // The picker of a base select needs both rules.
      addStyle(`select::picker(select) { appearance: ${look}; }`);
      await user.click(select);
      await settle(() => expect(select.matches(":open")).toBe(true));
      await user.keyboard("{Escape}");
      await settle(() => expect(select.matches(":open")).toBe(false));
      await flushFor();
      expect(active()).toBe(select);
      await user.keyboard("{Escape}");
      expect(active()).toBe(byId("cell-b"));
    },
  );

  it("closes an enclosing Dialog last: popup, then the cell, then the Dialog", async () => {
    render(
      <Dialog.Root defaultOpen modal={false}>
        <Dialog.Popup data-testid="outer" aria-label="Outer">
          <GridBox>
            <PopoverBox />
          </GridBox>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    focus("trigger");
    await user.keyboard("{Enter}");
    await settle(() => expect(shown("popup")).toBe(true));
    await user.keyboard("{Escape}");
    await settle(() => expect(shown("popup")).toBe(false));
    expect(active()).toBe(byId("trigger"));
    await user.keyboard("{Escape}");
    expect(active()).toBe(byId("cell-b"));
    expect(shown("outer")).toBe(true);
    await user.keyboard("{Escape}");
    await settle(() => expect(shown("outer")).toBe(false));
  });

  it("a Grid in a Popover: a button in a cell that names the Popover does not hold its Escape", async () => {
    render(
      <Popover.Root defaultOpen>
        <Popover.Popup data-testid="popup" aria-label="Rows">
          <GridBox>
            <button type="button" data-testid="closes">
              Close
            </button>
          </GridBox>
        </Popover.Popup>
      </Popover.Root>,
    );
    await settle(() => expect(shown("popup")).toBe(true));
    byId("closes").setAttribute("popovertarget", byId("popup").id);
    focus("closes");
    await user.keyboard("{Escape}");
    expect(active()).toBe(byId("cell-b"));
    expect(shown("popup")).toBe(true);
    await user.keyboard("{Escape}");
    await settle(() => expect(shown("popup")).toBe(false));
  });

  it("a Grid in a popup in a cell: the inner Grid's keys are its own", async () => {
    const picked = vi.fn();
    render(
      <GridBox picked={picked}>
        <Popover.Root>
          <Popover.Trigger data-testid="trigger">Rows</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Rows">
            <Grid.Root cellNavigation>
              <Grid.Table aria-label="Inner">
                <Grid.Body>
                  <Grid.Row value="x">
                    <Grid.Cell data-testid="x1">
                      <button type="button" data-testid="x-button">
                        X
                      </button>
                    </Grid.Cell>
                    <Grid.Cell data-testid="x2">x2</Grid.Cell>
                  </Grid.Row>
                </Grid.Body>
              </Grid.Table>
            </Grid.Root>
          </Popover.Popup>
        </Popover.Root>
      </GridBox>,
    );
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    focus("x-button");
    await user.keyboard("{Escape}");
    expect(active()).toBe(byId("x1"));
    expect(shown("popup")).toBe(true);
    await user.keyboard("{ArrowRight} ");
    expect(active()).toBe(byId("x2"));
    expect(picked).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    await settle(() => expect(shown("popup")).toBe(false));
    expect(active()).toBe(byId("trigger"));
  });

  it("an editor that unmounts on Escape hands focus to its cell", async () => {
    function Editor() {
      const [editing, setEditing] = useState(true);
      if (!editing) return <span data-testid="read">text</span>;
      return (
        <input
          aria-label="Edit"
          data-testid="editor"
          onKeyDown={(event) => {
            if (event.key === "Escape") setEditing(false);
          }}
        />
      );
    }
    render(
      <GridBox>
        <Editor />
      </GridBox>,
    );
    focus("editor");
    await user.keyboard("{Escape}");
    await settle(() => expect(screen.queryByTestId("read")).not.toBeNull());
    expect(active()).toBe(byId("cell-b"));
  });
});

// The collections whose items are one Tab stop with keys of their own, and a popup in an item.
type ItemBox = (props: {
  readonly picked: (next: unknown) => void;
  readonly children: ReactNode;
}) => ReactNode;

const ListboxBox: ItemBox = ({ picked, children }) => (
  <Listbox.Root selectionMode="multiple" valueChangeAction={picked}>
    <Listbox.List aria-label="Rows">
      {ROWS.map((id) => (
        <Listbox.Option key={id} value={id} data-testid={`item-${id}`}>
          {id}
          {id === "b" && children}
        </Listbox.Option>
      ))}
    </Listbox.List>
  </Listbox.Root>
);

const treeBox =
  (inRow: boolean): ItemBox =>
  ({ picked, children }) => (
    <Tree.Root selectionMode="multiple" valueChangeAction={picked} openChangeAction={picked}>
      <Tree.List aria-label="Rows">
        {ROWS.map((id) => (
          <Tree.Item key={id} value={id} branch>
            <Tree.Row data-testid={`item-${id}`}>
              {id}
              {id === "b" && inRow && children}
            </Tree.Row>
            {id === "b" && !inRow && children}
            <Tree.Group>
              <Tree.Item value={`${id}1`}>
                <Tree.Row>{id}1</Tree.Row>
              </Tree.Item>
            </Tree.Group>
          </Tree.Item>
        ))}
      </Tree.List>
    </Tree.Root>
  );

const TagGroupBox: ItemBox = ({ picked, children }) => (
  <TagGroup.Root removeAction={picked}>
    <TagGroup.List aria-label="Rows">
      {ROWS.map((id) => (
        <TagGroup.Tag key={id} value={id} data-testid={`item-${id}`}>
          {id}
          {id === "b" && children}
          <TagGroup.Remove aria-label={`Remove ${id}`}>x</TagGroup.Remove>
        </TagGroup.Tag>
      ))}
    </TagGroup.List>
  </TagGroup.Root>
);

describe.each([
  ["Listbox Option", ListboxBox],
  ["Tree Row", treeBox(true)],
  ["Tree Item, next to its Row", treeBox(false)],
  ["TagGroup Tag", TagGroupBox],
] as const)("a popup in a %s", (_name, Box) => {
  describe.each(PLACES)("%s", (_place, portal) => {
    it("takes no key from a Popover's content, and typing works", async () => {
      const picked = vi.fn();
      render(
        <Box picked={picked}>
          <PopoverBox portal={portal} />
        </Box>,
      );
      await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      picked.mockClear();
      const prevented = watchPrevented();
      focus("inside");
      for (const key of KEYS) {
        await user.keyboard(key);
        expect(active(), key).toBe(byId("inside"));
      }
      focus("input");
      await user.keyboard("a b*");
      expect(byId("input")).toHaveValue("a b*");
      expect(prevented).toEqual([]);
      expect(picked).not.toHaveBeenCalled();
    });

    it("a press inside a popup does not pick the item", async () => {
      const picked = vi.fn();
      render(
        <Box picked={picked}>
          <PopoverBox portal={portal} />
        </Box>,
      );
      await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      picked.mockClear();
      const text = centre(byId("text"));
      await mouse.click(text.x, text.y);
      await user.keyboard("{Shift>}");
      await mouse.click(text.x, text.y);
      await user.keyboard("{/Shift}");
      await flushFor();
      expect(picked).not.toHaveBeenCalled();
      expect(shown("popup")).toBe(true);
      expect(active()).not.toBe(byId("item-b"));
    });

    it("Menu: Enter runs the item's action, Escape closes one level", async () => {
      const picked = vi.fn();
      const ran = vi.fn();
      render(
        <Box picked={picked}>
          <Menu.Root>
            <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
            <Place portal={portal}>
              <Menu.Popup data-testid="popup">
                <Menu.Item data-testid="one" action={ran}>
                  One
                </Menu.Item>
                <Menu.Root>
                  <Menu.SubmenuTrigger data-testid="more">More</Menu.SubmenuTrigger>
                  <Menu.Popup data-testid="submenu">
                    <Menu.Item data-testid="sub">Sub one</Menu.Item>
                  </Menu.Popup>
                </Menu.Root>
              </Menu.Popup>
            </Place>
          </Menu.Root>
        </Box>,
      );
      await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      picked.mockClear();
      focus("more");
      await user.keyboard("{ArrowRight}");
      await settle(() => expect(active()).toBe(byId("sub")));
      await user.keyboard("{Escape}");
      await settle(() => expect(shown("submenu")).toBe(false));
      await flushFor();
      expect(shown("popup")).toBe(true);
      expect(active()).toBe(byId("more"));
      focus("one");
      await user.keyboard("{Enter}");
      await settle(() => expect(shown("popup")).toBe(false));
      expect(ran).toHaveBeenCalledTimes(1);
      expect(picked).not.toHaveBeenCalled();
    });
  });
});

describe("a click whose handler replaces its target", () => {
  /** A native handler that swaps the icon before React hears the click. */
  const swap = (element: HTMLElement | null) => {
    element?.addEventListener("click", () => element.replaceChildren(document.createElement("i")));
  };
  const icon = (id: string) => (
    <span ref={swap}>
      <b data-testid={id} style={{ display: "inline-block", width: 20, height: 20 }} />
    </span>
  );

  it.each([
    ["Listbox Option", ListboxBox],
    ["Tree Row", treeBox(true)],
    ["Grid Row", GridBox as ItemBox],
  ] as const)("picks the %s", async (_name, Box) => {
    const picked = vi.fn();
    render(<Box picked={picked}>{icon("icon")}</Box>);
    await user.click(byId("icon"));
    expect(screen.queryByTestId("icon")).toBeNull();
    expect(picked).toHaveBeenCalled();
    expect(picked.mock.calls[0]![0]).toEqual(["b"]);
  });

  it("in a button does not pick the row", async () => {
    const picked = vi.fn();
    render(
      <GridBox picked={picked}>
        <button type="button">{icon("icon")}</button>
      </GridBox>,
    );
    await user.click(byId("icon"));
    expect(screen.queryByTestId("icon")).toBeNull();
    expect(picked).not.toHaveBeenCalled();
  });
});

describe("a popup in a disabled item", () => {
  const Content = ({ portal }: { portal: boolean }) => (
    <Place portal={portal}>
      {/* The consumer's own popover, opened by something outside the item. */}
      <div popover="manual" data-testid="popup" ref={(element) => element?.showPopover()}>
        <input type="checkbox" aria-label="Check" data-testid="check" />
      </div>
    </Place>
  );
  const BOXES: readonly (readonly [string, (portal: boolean) => ReactNode])[] = [
    [
      "Grid Row",
      (portal) => (
        <Grid.Root selectionMode="multiple">
          <Grid.Table aria-label="Rows">
            <Grid.Body>
              <Grid.Row value="a" disabled>
                <Grid.Cell>
                  <input type="checkbox" aria-label="Own" data-testid="own" />
                  <Content portal={portal} />
                </Grid.Cell>
              </Grid.Row>
            </Grid.Body>
          </Grid.Table>
        </Grid.Root>
      ),
    ],
    [
      "Listbox Option",
      (portal) => (
        <Listbox.Root>
          <Listbox.List aria-label="Rows">
            <Listbox.Option value="a" disabled>
              <input type="checkbox" aria-label="Own" data-testid="own" />
              <Content portal={portal} />
            </Listbox.Option>
          </Listbox.List>
        </Listbox.Root>
      ),
    ],
    [
      "Tree Row",
      (portal) => (
        <Tree.Root>
          <Tree.List aria-label="Rows">
            <Tree.Item value="a" disabled>
              <Tree.Row>
                <input type="checkbox" aria-label="Own" data-testid="own" />
                <Content portal={portal} />
              </Tree.Row>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>
      ),
    ],
  ];
  describe.each(PLACES)("%s", (_place, portal) => {
    it.each(BOXES)(
      "%s: a checkbox in the popup works, one in the item does not",
      async (_n, box) => {
        render(box(portal));
        act(() => byId("own").click());
        expect(byId("own")).not.toBeChecked();
        await press("check");
        expect(byId("check")).toBeChecked();
      },
    );
  });
});

describe("a popup in an option of a popup's list", () => {
  /** A card with a field in it, in the first option. */
  const Card = ({ portal }: { portal: boolean }) => (
    <HoverCard.Root delay={0}>
      <HoverCard.Trigger href="#user" data-testid="trigger">
        About
      </HoverCard.Trigger>
      <Place portal={portal}>
        <HoverCard.Popup data-testid="popup">
          <p data-testid="text">About it</p>
          <input aria-label="Note" data-testid="note" />
          <input type="checkbox" aria-label="Check" data-testid="check" />
        </HoverCard.Popup>
      </Place>
    </HoverCard.Root>
  );
  interface ListProps {
    readonly portal: boolean;
    readonly picked?: () => void;
    readonly disabled?: boolean;
  }
  const InCombobox = ({ portal, picked, disabled }: ListProps) => (
    <Combobox.Root valueChangeAction={picked}>
      <Combobox.Input aria-label="Fruit" data-testid="surface" />
      <Combobox.Popup data-testid="list">
        <Combobox.List aria-label="Fruits">
          <Combobox.Option value="fig">Fig</Combobox.Option>
          <Combobox.Option value="apple" disabled={disabled}>
            Apple
            <Card portal={portal} />
          </Combobox.Option>
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  );
  const InMultiSelect = ({ portal, picked, disabled }: ListProps) => (
    <MultiSelect.Root valueChangeAction={picked}>
      <MultiSelect.Trigger aria-label="Fruit" data-testid="surface">
        <MultiSelect.Value placeholder="Choose" />
      </MultiSelect.Trigger>
      <MultiSelect.Popup data-testid="list">
        <MultiSelect.List aria-label="Fruits">
          <MultiSelect.Option value="fig">Fig</MultiSelect.Option>
          <MultiSelect.Option value="apple" disabled={disabled}>
            Apple
            <Card portal={portal} />
          </MultiSelect.Option>
        </MultiSelect.List>
      </MultiSelect.Popup>
    </MultiSelect.Root>
  );
  const open = async () => {
    focus("surface");
    await user.keyboard("{ArrowDown}");
    await settle(() => expect(shown("list")).toBe(true));
    await user.hover(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
  };

  describe.each([
    ["Combobox", InCombobox],
    ["MultiSelect", InMultiSelect],
  ] as const)("%s", (_name, List) => {
    it.each(PLACES)("a press inside it does not pick (%s)", async (_place, portal) => {
      const picked = vi.fn();
      render(<List portal={portal} picked={picked} />);
      await open();
      await user.click(byId("text"));
      await flushFor();
      expect(picked).not.toHaveBeenCalled();
    });

    it("a field in it takes focus and text, and the list stays open", async () => {
      render(<List portal={false} />);
      await open();
      await user.click(byId("note"));
      await flushFor();
      expect(active()).toBe(byId("note"));
      await user.keyboard("a b");
      expect(byId("note")).toHaveValue("a b");
      expect(shown("list")).toBe(true);
      expect(shown("popup")).toBe(true);
    });

    it("a checkbox in it works when the option is disabled", async () => {
      render(<List portal={false} disabled />);
      await open();
      await press("check");
      expect(byId("check")).toBeChecked();
    });
  });

  it("Combobox.Chips: a press in a popup in a chip is the popup's", async () => {
    render(
      <Combobox.Root selectionMode="multiple" defaultValue={["apple"]}>
        <Combobox.Chips aria-label="Chosen">
          <Combobox.Chip value="apple" data-testid="chip">
            Apple
            <Card portal={false} />
          </Combobox.Chip>
        </Combobox.Chips>
        <Combobox.Input aria-label="Fruit" data-testid="surface" />
        <Combobox.Popup>
          <Combobox.List aria-label="Fruits">
            <Combobox.Option value="apple">Apple</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>,
    );
    await user.hover(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    await user.click(byId("text"));
    expect(active()).not.toBe(byId("surface"));
    await user.click(byId("note"));
    expect(active()).toBe(byId("note"));
  });
});

describe("the text of an item leaves out the popups in it (collection.md 17.2 rule 4)", () => {
  // A closed Tooltip keeps its text in the DOM, here before the item's own.
  const tip = (
    <Tooltip.Root>
      <Tooltip.Popup>Zebra tip</Tooltip.Popup>
      <Tooltip.Trigger render={<span />} data-testid="tip" />
    </Tooltip.Root>
  );

  it("TagGroup: the removal announcement", async () => {
    const announced = vi.fn((): null => null);
    render(
      <TagGroup.Root removeAction={() => {}} announceRemoved={announced}>
        <TagGroup.List aria-label="Tags">
          <TagGroup.Tag value="bug">
            {tip}bug
            <TagGroup.Remove aria-label="Remove bug">x</TagGroup.Remove>
          </TagGroup.Tag>
        </TagGroup.List>
      </TagGroup.Root>,
    );
    expect(screen.getByRole("listitem")).toHaveTextContent("Zebra tip");
    await user.click(screen.getByRole("button", { name: "Remove bug" }));
    // Without `ariaNotify` (Playwright's WebKit) no announcement is composed.
    expect(announced.mock.calls).toEqual(supportsAriaNotify ? [[["bug"], expect.anything()]] : []);
  });

  it("Listbox and Tree: typeahead", async () => {
    render(
      <>
        <Listbox.Root>
          <Listbox.List aria-label="L">
            <Listbox.Option value="1" data-testid="l1">
              One
            </Listbox.Option>
            <Listbox.Option value="2" data-testid="l2">
              {tip}Two
            </Listbox.Option>
          </Listbox.List>
        </Listbox.Root>
        <Tree.Root>
          <Tree.List aria-label="T">
            <Tree.Item value="1">
              <Tree.Row data-testid="t1">One</Tree.Row>
            </Tree.Item>
            <Tree.Item value="2">
              <Tree.Row data-testid="t2">{tip}Two</Tree.Row>
            </Tree.Item>
          </Tree.List>
        </Tree.Root>
      </>,
    );
    for (const [first, second] of [
      ["l1", "l2"],
      ["t1", "t2"],
    ] as const) {
      focus(first);
      await user.keyboard("t");
      expect(active()).toBe(byId(second));
    }
  });

  it("Grid: the column label of announceSort", async () => {
    const announced = vi.fn((): null => null);
    render(
      <Grid.Root sortChangeAction={() => {}} announceSort={announced}>
        <Grid.Table aria-label="T">
          <Grid.Head>
            <Grid.Row>
              <Grid.ColumnHeader column="name">
                {tip}
                <Grid.SortTrigger data-testid="sort">Name</Grid.SortTrigger>
              </Grid.ColumnHeader>
            </Grid.Row>
          </Grid.Head>
        </Grid.Table>
      </Grid.Root>,
    );
    await user.click(byId("sort"));
    await settle(() => expect(announced).toHaveBeenCalled());
    expect(announced).toHaveBeenCalledWith(expect.anything(), "Name", expect.anything());
  });
});
