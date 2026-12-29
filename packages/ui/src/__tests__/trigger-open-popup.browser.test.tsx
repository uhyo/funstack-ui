// A Tooltip or HoverCard on the Trigger of another popup (trial 13, row 28): while that popup is
// open the hint does not open over it, so the next Escape is the popup's (tooltip.md 2.2,
// hover-card.md 2.2). Real pointer and keys.
import { act, render, screen } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Combobox } from "../combobox/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { Popover } from "../popover/index.js";
import { Select } from "../select/index.js";
import { Tooltip } from "../tooltip/index.js";
import { quietPeriod } from "./browser-helpers.js";
import { user } from "./browser-user.js";
import { supportsBaseSelect, supportsInterestFor } from "./engine.js";

const el = (id: string) => screen.getByTestId(id);
const isOpen = (id: string) => el(id).matches(":popover-open");
const becomes = (id: string, open: boolean) => vi.waitFor(() => expect(isOpen(id)).toBe(open));

type Hint = (trigger: ReactElement<object>) => ReactNode;

const popups: Record<string, (hint: Hint) => ReactNode> = {
  Menu: (hint) => (
    <Menu.Root>
      {hint(<Menu.Trigger data-testid="trigger">Row actions</Menu.Trigger>)}
      <Menu.Popup data-testid="popup">
        <Menu.Item>Rename</Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  ),
  "Menu, a link": (hint) => (
    <Menu.Root>
      {hint(<Menu.Trigger data-testid="trigger" render={<a href="#actions">Row actions</a>} />)}
      <Menu.Popup data-testid="popup">
        <Menu.Item>Rename</Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  ),
  Popover: (hint) => (
    <Popover.Root defaultOpen={false}>
      {hint(<Popover.Trigger data-testid="trigger">Filter</Popover.Trigger>)}
      <Popover.Popup data-testid="popup" aria-label="Filter">
        Text
      </Popover.Popup>
    </Popover.Root>
  ),
  "Popover, JS-free": (hint) => (
    <Popover.Root>
      {hint(<Popover.Trigger data-testid="trigger">Filter</Popover.Trigger>)}
      <Popover.Popup data-testid="popup" aria-label="Filter">
        Text
      </Popover.Popup>
    </Popover.Root>
  ),
  "a consumer's button[commandfor]": (hint) => (
    <>
      {hint(
        <button type="button" data-testid="trigger" commandfor="own" command="toggle-popover">
          Own
        </button>,
      )}
      <div id="own" popover="auto" data-testid="popup">
        Text
      </div>
    </>
  ),
  MultiSelect: (hint) => (
    <MultiSelect.Root>
      {hint(<MultiSelect.Trigger data-testid="trigger" aria-label="Tags" />)}
      <MultiSelect.Popup data-testid="popup">
        <MultiSelect.List>
          <MultiSelect.Option value="a">A</MultiSelect.Option>
        </MultiSelect.List>
      </MultiSelect.Popup>
    </MultiSelect.Root>
  ),
  "Combobox.Input": (hint) => (
    <Combobox.Root openOnClick>
      {hint(<Combobox.Input data-testid="trigger" aria-label="Tag" />)}
      <Combobox.Popup data-testid="popup">
        <Combobox.List>
          <Combobox.Option value="a">A</Combobox.Option>
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  ),
};

const hints: Record<string, Hint> = {
  Tooltip: (trigger) => (
    <Tooltip.Root delay={0} closeDelay={10}>
      <Tooltip.Trigger render={trigger} />
      <Tooltip.Popup data-testid="hint">Hint</Tooltip.Popup>
    </Tooltip.Root>
  ),
  HoverCard: (trigger) => (
    <HoverCard.Root delay={0} closeDelay={10}>
      <HoverCard.Trigger render={trigger} />
      <HoverCard.Popup data-testid="hint">Hint</HoverCard.Popup>
    </HoverCard.Root>
  ),
  ...(supportsInterestFor && {
    "Tooltip, interestfor": (trigger: ReactElement<object>) => (
      <Tooltip.Root delay={0} closeDelay={10}>
        <Tooltip.Trigger experimental_interestFor render={trigger} />
        <Tooltip.Popup data-testid="hint" experimental_hint>
          Hint
        </Tooltip.Popup>
      </Tooltip.Root>
    ),
    "HoverCard, interestfor": (trigger: ReactElement<object>) => (
      <HoverCard.Root delay={0} closeDelay={10}>
        <HoverCard.Trigger experimental_interestFor render={trigger} />
        <HoverCard.Popup data-testid="hint" experimental_hint>
          Hint
        </HoverCard.Popup>
      </HoverCard.Root>
    ),
  }),
};

const combinations = Object.entries(hints).flatMap(([hintName, hint]) =>
  Object.entries(popups).map(([popupName, popup]) => ({ hintName, popupName, hint, popup })),
);

function show(hint: Hint, popup: (hint: Hint) => ReactNode) {
  render(
    <div style={{ padding: "150px 200px" }}>
      <button type="button" data-testid="away" style={{ marginRight: 80 }}>
        Away
      </button>
      {popup(hint)}
    </div>,
  );
}

describe.each(combinations)("$hintName on the Trigger of $popupName", ({ hint, popup }) => {
  it("does not open while the popup is open; Escape closes the popup", async () => {
    show(hint, popup);
    await user.click(el("trigger"));
    await becomes("popup", true);
    await user.hover(el("away"));
    await act(() => quietPeriod(80, "the hint's close delay runs out"));
    expect(isOpen("popup")).toBe(true);

    await user.hover(el("trigger"));
    await act(() => quietPeriod(150, "the hint must not open over the popup"));
    expect(isOpen("hint")).toBe(false);
    await user.keyboard("{Escape}");
    await becomes("popup", false);

    // Fresh interest opens it again. The focus return was one (the tooltip is open then).
    await act(async () => el("away").focus());
    await user.hover(el("away"));
    await act(() => quietPeriod(80, "the hint of the focus return closes"));
    await user.hover(el("trigger"));
    await becomes("hint", true);
  });
});

describe.each(["Tooltip", "HoverCard"])("%s, open before the popup opens", (name) => {
  it("closes when the keyboard opens a popup that leaves the focus on the Trigger", async () => {
    show(hints[name]!, popups["Combobox.Input"]!);
    await act(async () => el("away").focus());
    await user.tab();
    await becomes("hint", true);
    await user.keyboard("a");
    await becomes("popup", true);
    await becomes("hint", false);
    await act(async () => userEvent.keyboard("{Escape}"));
    await becomes("popup", false);
  });
});

// The picker of a `<select>` is the browser's: `:open` is what there is to read. Rows with the
// styled picker only: a headless engine opens no native one (select.browser.test.tsx).
describe.runIf(supportsBaseSelect).each(["Tooltip", "HoverCard"])("%s on a Select", (name) => {
  it("does not open while the picker is open", async () => {
    render(<style>{`select, select::picker(select) { appearance: base-select; }`}</style>);
    show(hints[name]!, (on) =>
      on(
        <Select.Root data-testid="trigger" aria-label="Room">
          <Select.Option value="a">A</Select.Option>
        </Select.Root>,
      ),
    );
    await user.click(el("trigger"));
    await vi.waitFor(() => expect(el("trigger").matches(":open")).toBe(true));
    await act(async () => {
      el("trigger").dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
    });
    await act(() => quietPeriod(80, "the hint's close delay runs out"));
    await act(async () => {
      el("trigger").dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    });
    await act(() => quietPeriod(150, "the hint must not open over the picker"));
    expect(isOpen("hint")).toBe(false);
    await user.keyboard("{Escape}");
    await vi.waitFor(() => expect(el("trigger").matches(":open")).toBe(false));
  });
});
