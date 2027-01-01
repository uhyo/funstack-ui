// Menu tests (jsdom), mapped to design/components/menu.md section 13.1. jsdom has no Popover API
// and no Invoker Commands; `src/__tests__/popover-shim.ts` and `invoker-shim.ts` provide them,
// including the hide of nested `auto` popovers when an ancestor hides (design 14).
//
// Not testable here, covered by `menu.browser.test.tsx`: Escape and light dismiss (driven with
// `hidePopover()` here), the platform's focusing steps (the `autofocus` write is asserted at the
// `showPopover()` call instead), anchoring, native `focusgroup`, exit animations and
// ViewTransition (smoke only).
//
// `Menu.Item` and the Overlap / Superseded rejection rows (#146, conventions 2.5.1): an Item whose
// `whilePending` is "ignore" (the default with `closeOnActivate`) never has two of its own runs in
// flight, so the rows are N/A there and the re-entry rows M1-M4 (design/components/button.md 16.4)
// pin it; in "run" mode (the default with `closeOnActivate={false}`, or the prop) the rows are
// required and live in "whilePending (#146)". `CheckboxItem` / `RadioItem` are state owners and
// keep both rows.
//
// The other rows are split by topic, so the files run in parallel: menu-open-state (the
// shared overlay suites), menu-items, menu-checkable and menu-submenu .test.tsx. The harness
// is src/__tests__/menu-harness.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { StrictMode, Suspense, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dispatchCommand } from "../__tests__/invoker-shim.js";
import {
  createSuspender,
  deferred,
  expectNotPending,
  expectPending,
  setupUser,
  PlainButton,
  flushTasks,
  hydrateFromServer,
  silenceErrors,
  silenceWarnings,
  serializedStyle,
} from "../__tests__/helpers.js";
import { Menu } from "./index.js";
import { describeStrictStyle } from "../__tests__/strict-style-suite.js";
import type { MenuPopupProps, MenuPopupState, MenuRootState, MenuTriggerState } from "./index.js";
import { spyHide, watchShow } from "../__tests__/overlay-helpers.js";
import {
  Harness,
  SubmenuContent,
  trigger,
  popup,
  item,
  isOpen,
  openMenu,
} from "../__tests__/menu-harness.js";
import type { OpenAction } from "../__tests__/menu-harness.js";
import { byKind } from "../__tests__/by-kind.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("Menu", () => {
  describe("roles and ARIA", () => {
    it("renders the documented closed markup", () => {
      render(<Harness />);
      const t = trigger();
      const p = popup();
      expect(t.tagName).toBe("BUTTON");
      expect(t).toHaveAttribute("type", "button");
      expect(t).toHaveAttribute("aria-haspopup", "menu");
      // A `popovertarget` invoker: the browser exposes the menu's state (#121).
      expect(t).not.toHaveAttribute("aria-expanded");
      expect(t).toHaveAttribute("popovertarget", p.id);
      expect(t).not.toHaveAttribute("commandfor");
      expect(t).not.toHaveAttribute("command");
      expect(t.id).toBe(`${p.id}-trigger`);
      expect(p.tagName).toBe("DIV");
      expect(p).toHaveAttribute("popover", "auto");
      expect(p).toHaveAttribute("role", "menu");
      expect(p).toHaveAttribute("aria-labelledby", t.id);
      expect(p).toHaveAttribute("tabindex", "-1");
      expect(p).toHaveAttribute("data-side", "bottom");
      expect(p).toHaveAttribute("data-align", "start");
      expect(p.style.getPropertyValue("position-area")).toBe(
        serializedStyle("position-area", "bottom span-self-x-end"),
      );
      expect(p.style.getPropertyValue("position-try-fallbacks")).toBe(
        "flip-block, flip-inline, flip-block flip-inline",
      );
      expect(p).not.toHaveAttribute("focusgroup");
      // Items render on open (conventions 3.7).
      expect(p.children).toHaveLength(0);
    });

    it("renders items, checkable items, groups and separators with their roles", async () => {
      const user = setupUser();
      render(
        <Harness
          content={
            <>
              <Menu.Item data-testid="rename">Rename</Menu.Item>
              <Menu.Item data-testid="archive" disabled>
                Archive
              </Menu.Item>
              <Menu.Separator data-testid="sep" />
              <Menu.Group data-testid="group">
                <Menu.GroupLabel data-testid="label">View</Menu.GroupLabel>
                <Menu.CheckboxItem data-testid="done" defaultChecked>
                  Show completed
                </Menu.CheckboxItem>
                <Menu.RadioGroup data-testid="radios" defaultValue="name">
                  <Menu.GroupLabel data-testid="radio-label">Sort</Menu.GroupLabel>
                  <Menu.RadioItem data-testid="by-name" value="name">
                    By name
                  </Menu.RadioItem>
                  <Menu.RadioItem data-testid="by-date" value="date">
                    By date
                  </Menu.RadioItem>
                </Menu.RadioGroup>
              </Menu.Group>
            </>
          }
        />,
      );
      await openMenu(user);
      const rename = item("rename");
      expect(rename).toHaveAttribute("role", "menuitem");
      expect(rename).toHaveAttribute("type", "button");
      expect(rename).toHaveAttribute("tabindex", "-1");
      expect(rename).not.toHaveAttribute("aria-disabled");
      const archive = item("archive");
      expect(archive).toHaveAttribute("aria-disabled", "true");
      expect(archive).toHaveAttribute("data-disabled", "");
      expect(archive).not.toHaveAttribute("disabled");
      expect(item("sep").tagName).toBe("HR");
      // Rendered, not left to the `<hr>` (design/components/separator.md 3).
      expect(item("sep")).toHaveAttribute("role", "separator");
      expect(item("group")).toHaveAttribute("role", "group");
      expect(item("group")).toHaveAttribute("aria-labelledby", item("label").id);
      expect(item("label").id).not.toBe("");
      expect(item("done")).toHaveAttribute("role", "menuitemcheckbox");
      expect(item("done")).toHaveAttribute("aria-checked", "true");
      expect(item("done")).toHaveAttribute("data-checked", "");
      expect(item("radios")).toHaveAttribute("role", "group");
      expect(item("radios")).toHaveAttribute("aria-labelledby", item("radio-label").id);
      expect(item("by-name")).toHaveAttribute("role", "menuitemradio");
      expect(item("by-name")).toHaveAttribute("aria-checked", "true");
      expect(item("by-date")).toHaveAttribute("aria-checked", "false");
      expect(item("by-date")).not.toHaveAttribute("data-checked");
      expect(item("by-date")).not.toHaveAttribute("value");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).toHaveAttribute("data-open", "");
    });

    it("experimental_focusGroup renders focusgroup; items keep tabindex=-1 without focusGroup", async () => {
      const user = setupUser();
      const { unmount } = render(<Harness popup={{ experimental_focusGroup: true }} />);
      await openMenu(user);
      expect(popup()).toHaveAttribute("focusgroup", "menu wrap");
      expect(item("rename")).toHaveAttribute("tabindex", "-1");
      unmount();
      render(<Harness root={{ loop: false }} popup={{ experimental_focusGroup: true }} />);
      expect(popup()).toHaveAttribute("focusgroup", "menu nowrap");
    });

    it("focusgroup is owned in both modes: removed from a render element without the flag", async () => {
      const user = setupUser();
      const { unmount } = render(<Harness popup={{ render: <div focusgroup="menu" /> }} />);
      await openMenu(user);
      expect(popup()).not.toHaveAttribute("focusgroup");
      unmount();
      render(
        <Harness
          popup={{ experimental_focusGroup: true, render: <div focusgroup="menu nowrap" /> }}
        />,
      );
      expect(popup()).toHaveAttribute("focusgroup", "menu wrap");
    });

    it("Menu.Separator owns role: a render element of another tag is a separator, its own role loses", async () => {
      const user = setupUser();
      render(
        <Harness
          content={
            <>
              <Menu.Item data-testid="rename">Rename</Menu.Item>
              <Menu.Separator data-testid="div-sep" render={<div />} />
              <Menu.Separator data-testid="none-sep" render={<hr role="none" />} />
              <Menu.Item data-testid="delete">Delete</Menu.Item>
            </>
          }
        />,
      );
      await openMenu(user);
      expect(item("div-sep").tagName).toBe("DIV");
      expect(item("div-sep")).toHaveAttribute("role", "separator");
      expect(item("none-sep")).toHaveAttribute("role", "separator");
    });

    it("owned keys are type errors (conventions 1.5)", () => {
      const types = () => (
        <Menu.Root>
          {/* @ts-expect-error `onPointerMove` is the Trigger's (the Menubar hover switch). */}
          <Menu.Trigger onPointerMove={() => {}}>Actions</Menu.Trigger>
          {/* @ts-expect-error `focusgroup` is the Popup's: use `experimental_focusGroup`. */}
          <Menu.Popup focusgroup="menu">
            {/* @ts-expect-error `role` is the Separator's. */}
            <Menu.Separator role="none" />
          </Menu.Popup>
        </Menu.Root>
      );
      expect(types).toBeTypeOf("function");
    });

    it("SubmenuTrigger is an item and a trigger", async () => {
      const user = setupUser();
      render(<Harness content={<SubmenuContent />} />);
      await openMenu(user);
      const move = item("move");
      const sub = screen.getByTestId("subpopup");
      expect(move).toHaveAttribute("role", "menuitem");
      expect(move).toHaveAttribute("tabindex", "-1");
      expect(move).toHaveAttribute("aria-haspopup", "menu");
      // A `popovertarget` invoker, `menuitem` included: no `aria-expanded` (#121).
      expect(move).not.toHaveAttribute("aria-expanded");
      expect(move).toHaveAttribute("popovertarget", sub.id);
      expect(move).not.toHaveAttribute("commandfor");
      expect(move).not.toHaveAttribute("command");
      expect(move.id).toBe(`${sub.id}-trigger`);
      expect(sub).toHaveAttribute("aria-labelledby", move.id);
      // Wave 11 (#53): the inline-end side, the right in LTR and the left in RTL.
      expect(sub).toHaveAttribute("data-side", "inline-end");
      expect(sub).toHaveAttribute("data-align", "start");
      expect(sub.style.getPropertyValue("position-area")).toBe(
        serializedStyle("position-area", "self-x-end span-bottom"),
      );
      expect(sub.style.getPropertyValue("position-try-fallbacks")).toBe("flip-inline");
    });

    it("a disabled SubmenuTrigger is aria-disabled, never natively disabled, and does not open", async () => {
      const user = setupUser();
      render(
        <Harness
          content={
            <Menu.Root>
              <Menu.SubmenuTrigger data-testid="move" disabled>
                Move to
              </Menu.SubmenuTrigger>
              <Menu.Popup data-testid="subpopup">
                <Menu.Item>Inbox</Menu.Item>
              </Menu.Popup>
            </Menu.Root>
          }
        />,
      );
      await openMenu(user);
      expect(item("move")).toHaveAttribute("aria-disabled", "true");
      expect(item("move")).toHaveAttribute("data-disabled", "");
      expect(item("move")).not.toHaveAttribute("disabled");
      await user.click(item("move"));
      await flushTasks(2);
      expect(isOpen(screen.getByTestId("subpopup"))).toBe(false);
    });
  });

  describe("keyboard: opening", () => {
    it("ArrowDown on the Trigger opens with the first enabled item autofocused at showPopover", async () => {
      const user = setupUser();
      const { calls } = watchShow();
      render(
        <Harness
          content={
            <>
              <Menu.Item data-testid="a" disabled>
                A
              </Menu.Item>
              <Menu.Item data-testid="b">B</Menu.Item>
              <Menu.Item data-testid="c">C</Menu.Item>
            </>
          }
        />,
      );
      trigger().focus();
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(calls).toHaveLength(1);
      expect(calls[0]!.autofocus).toBe(item("b"));
      expect(calls[0]!.source).toBe(trigger());
      // The attribute is removed again right after the call.
      expect(item("b")).not.toHaveAttribute("autofocus");
    });

    it("ArrowUp opens with the last enabled item", async () => {
      const user = setupUser();
      const { calls } = watchShow();
      render(<Harness />);
      trigger().focus();
      await user.keyboard("{ArrowUp}");
      await flushTasks(2);
      expect(calls[0]!.autofocus).toBe(item("delete"));
    });

    it.each(["{Enter}", " "])("%s on the Trigger opens with the first item", async (key) => {
      const user = setupUser();
      const { calls } = watchShow();
      render(<Harness />);
      trigger().focus();
      await user.keyboard(key);
      await flushTasks(2);
      expect(calls[0]!.autofocus).toBe(item("rename"));
    });

    it("a click opens with the first item; a second click closes ('activate')", async () => {
      const user = setupUser();
      const action = vi.fn<OpenAction>();
      const { calls } = watchShow();
      render(<Harness root={{ openChangeAction: action }} />);
      await openMenu(user);
      expect(calls[0]!.autofocus).toBe(item("rename"));
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(action.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([
        [true, "activate"],
        [false, "activate"],
      ]);
    });

    // The Trigger records a pointer click as the open cause before it requests the open
    // (`usePopoverTrigger`'s `beforeOpen`, design 6.1). jsdom's `focus()` ignores `focusVisible`,
    // so the spy reads the option: the library then takes the quiet-focus path a pointer open
    // takes in an engine (the detection is forgotten after each test).
    function watchQuietFocus() {
      const quiet: Element[] = [];
      const original = HTMLElement.prototype.focus;
      vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (
        this: HTMLElement,
        options?: FocusOptions,
      ) {
        const visible = (options as { focusVisible?: boolean } | undefined)?.focusVisible;
        if (this.isConnected && visible === false) quiet.push(this);
        original.call(this, options);
      });
      return quiet;
    }

    it("a pointer click opens quietly: focus({ focusVisible: false }) on the first item", async () => {
      const user = setupUser();
      const quiet = watchQuietFocus();
      const { calls } = watchShow();
      render(<Harness />);
      await openMenu(user);
      // No `autofocus` write (that path shows a focus ring), one quiet focus after the show.
      expect(calls[0]!.autofocus).toBeNull();
      expect(quiet).toEqual([item("rename")]);
      expect(item("rename")).toHaveFocus();
    });

    it("a keyboard activation of the Trigger opens with the autofocus write, not quietly", async () => {
      const user = setupUser();
      const quiet = watchQuietFocus();
      const { calls } = watchShow();
      render(<Harness />);
      trigger().focus();
      await user.keyboard("{Enter}");
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(calls[0]!.autofocus).toBe(item("rename"));
      expect(quiet).toEqual([]);
    });

    it("a menu with no items autofocuses the popup itself", async () => {
      const user = setupUser();
      const { calls } = watchShow();
      render(<Harness content={<span>Nothing here</span>} />);
      await openMenu(user);
      expect(calls[0]!.autofocus).toBe(popup());
    });

    it("server HTML: a disabled Trigger with a component render is an enabled button with no popovertarget", () => {
      const container = document.createElement("div");
      container.innerHTML = renderToString(
        <Menu.Root>
          <Menu.Trigger disabled render={<PlainButton />}>
            Actions
          </Menu.Trigger>
          <Menu.Popup>
            <Menu.Item>A</Menu.Item>
          </Menu.Popup>
        </Menu.Root>,
      );
      const button = container.querySelector("button")!;
      expect(button).toHaveAttribute("aria-disabled", "true");
      expect(button).not.toHaveAttribute("popovertarget");
      expect(button).not.toHaveAttribute("commandfor");
      expect(button).not.toHaveAttribute("command");
      // No invoker: the Trigger exposes the (closed) state itself (#121).
      expect(button).toHaveAttribute("aria-expanded", "false");
      // Enabled again: the invoker attribute is back.
      container.innerHTML = renderToString(
        <Menu.Root>
          <Menu.Trigger render={<PlainButton />}>Actions</Menu.Trigger>
          <Menu.Popup>
            <Menu.Item>A</Menu.Item>
          </Menu.Popup>
        </Menu.Root>,
      );
      const enabled = container.querySelector("button")!;
      expect(enabled).toHaveAttribute("popovertarget", container.querySelector("[popover]")!.id);
      expect(enabled).not.toHaveAttribute("aria-expanded");
    });

    it("a disabled Trigger with a host <button> render stays natively disabled", () => {
      render(
        <Menu.Root>
          <Menu.Trigger data-testid="trigger" disabled render={<button type="button" />}>
            Actions
          </Menu.Trigger>
          <Menu.Popup data-testid="popup">
            <Menu.Item>A</Menu.Item>
          </Menu.Popup>
        </Menu.Root>,
      );
      expect(trigger()).toBeDisabled();
      expect(trigger()).not.toHaveAttribute("aria-disabled");
    });
  });

  describe("keyboard: in the menu", () => {
    async function openAndFocus(user: ReturnType<typeof setupUser>, id = "rename") {
      await openMenu(user);
      item(id).focus();
    }

    it("ArrowDown / ArrowUp move focus, disabled items included, and wrap", async () => {
      const user = setupUser();
      render(<Harness />);
      await openAndFocus(user);
      await user.keyboard("{ArrowDown}");
      expect(item("archive")).toHaveFocus();
      await user.keyboard("{ArrowDown}{ArrowDown}");
      expect(item("delete")).toHaveFocus();
      await user.keyboard("{ArrowDown}");
      expect(item("rename")).toHaveFocus();
      await user.keyboard("{ArrowUp}");
      expect(item("delete")).toHaveFocus();
    });

    it("Home / End go to the first / last item", async () => {
      const user = setupUser();
      render(<Harness />);
      await openAndFocus(user, "duplicate");
      await user.keyboard("{Home}");
      expect(item("rename")).toHaveFocus();
      await user.keyboard("{End}");
      expect(item("delete")).toHaveFocus();
    });

    it("loop={false} stops at the ends", async () => {
      const user = setupUser();
      render(<Harness root={{ loop: false }} />);
      await openAndFocus(user, "delete");
      await user.keyboard("{ArrowDown}");
      expect(item("delete")).toHaveFocus();
      await user.keyboard("{Home}{ArrowUp}");
      expect(item("rename")).toHaveFocus();
    });

    it("handled keys are prevented; modified keys are ignored", async () => {
      const user = setupUser();
      render(<Harness />);
      await openAndFocus(user);
      expect(fireEvent.keyDown(item("rename"), { key: "ArrowDown" })).toBe(false);
      expect(item("archive")).toHaveFocus();
      expect(fireEvent.keyDown(item("archive"), { key: "ArrowDown", ctrlKey: true })).toBe(true);
      expect(fireEvent.keyDown(item("archive"), { key: "ArrowDown", altKey: true })).toBe(true);
      expect(fireEvent.keyDown(item("archive"), { key: "ArrowDown", metaKey: true })).toBe(true);
      expect(item("archive")).toHaveFocus();
    });

    it("a press on non-item space keeps focus on the current item", async () => {
      const user = setupUser();
      render(
        <Harness
          content={
            <>
              <Menu.Group data-testid="group">
                <Menu.GroupLabel data-testid="label">File</Menu.GroupLabel>
                <Menu.Item data-testid="rename">Rename</Menu.Item>
              </Menu.Group>
              <Menu.Separator data-testid="sep" />
              <Menu.Item data-testid="delete">Delete</Menu.Item>
            </>
          }
        />,
      );
      await openMenu(user);
      expect(item("rename")).toHaveFocus();
      for (const id of ["sep", "label", "popup"]) {
        expect(fireEvent.mouseDown(item(id))).toBe(false);
      }
      await user.click(item("sep"));
      await user.click(item("label"));
      await user.pointer({ keys: "[MouseLeft]", target: popup() });
      expect(item("rename")).toHaveFocus();
      await user.keyboard("{ArrowDown}");
      expect(item("delete")).toHaveFocus();
      // A press on an item is not prevented (the item takes focus as usual).
      expect(fireEvent.mouseDown(item("rename"))).toBe(true);
    });

    it("a consumer's control in the popup still takes focus", async () => {
      const user = setupUser();
      render(
        <Harness
          content={
            <>
              <input data-testid="field" aria-label="Filter" />
              <Menu.Item data-testid="rename">Rename</Menu.Item>
            </>
          }
        />,
      );
      await openMenu(user);
      expect(fireEvent.mouseDown(item("field"))).toBe(true);
      await user.click(item("field"));
      expect(item("field")).toHaveFocus();
    });

    it("with focus on the popup itself, ArrowDown / Home go to the first item, ArrowUp / End to the last", async () => {
      const user = setupUser();
      render(<Harness root={{ loop: false }} />);
      await openMenu(user);
      for (const [key, id] of [
        ["{ArrowDown}", "rename"],
        ["{Home}", "rename"],
        ["{ArrowUp}", "delete"],
        ["{End}", "delete"],
      ] as const) {
        popup().focus();
        expect(popup()).toHaveFocus();
        await user.keyboard(key);
        expect(item(id)).toHaveFocus();
      }
      popup().focus();
      expect(fireEvent.keyDown(popup(), { key: "ArrowDown" })).toBe(false);
    });

    it("ArrowRight / ArrowLeft on plain items of the top-level menu do nothing", async () => {
      const user = setupUser();
      render(<Harness />);
      await openAndFocus(user);
      expect(fireEvent.keyDown(item("rename"), { key: "ArrowRight" })).toBe(true);
      expect(fireEvent.keyDown(item("rename"), { key: "ArrowLeft" })).toBe(true);
      expect(isOpen()).toBe(true);
      expect(item("rename")).toHaveFocus();
    });
  });

  describe("typeahead", () => {
    let now = 1_000_000;
    beforeEach(() => {
      now = 1_000_000;
      vi.spyOn(Date, "now").mockImplementation(() => now);
    });
    const type = (key: string) => {
      fireEvent.keyDown(document.activeElement!, { key });
    };

    function Fruits() {
      return (
        <>
          <Menu.Item data-testid="apple">Apple</Menu.Item>
          <Menu.Item data-testid="banana">Banana</Menu.Item>
          <Menu.Item data-testid="apricot">Apricot</Menu.Item>
          <Menu.Item data-testid="avocado" disabled>
            Avocado
          </Menu.Item>
          <Menu.Item data-testid="icon" label="Cherry">
            🍒
          </Menu.Item>
          <Menu.Root>
            <Menu.SubmenuTrigger data-testid="more">More</Menu.SubmenuTrigger>
            <Menu.Popup>
              <Menu.Item data-testid="zucchini">Zucchini</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </>
      );
    }

    it("a character moves to the next item starting with it, from the focused one, wrapping", async () => {
      const user = setupUser();
      render(<Harness content={<Fruits />} />);
      await openMenu(user);
      item("banana").focus();
      type("a");
      expect(item("apricot")).toHaveFocus();
      now += 600;
      type("a");
      // Disabled items are focusable and searched.
      expect(item("avocado")).toHaveFocus();
      now += 600;
      type("A");
      expect(item("apple")).toHaveFocus();
    });

    it("repeating the same character cycles; a longer buffer matches a prefix", async () => {
      const user = setupUser();
      render(<Harness content={<Fruits />} />);
      await openMenu(user);
      item("banana").focus();
      type("a");
      now += 100;
      type("a");
      expect(item("avocado")).toHaveFocus();
      now += 600;
      item("banana").focus();
      type("a");
      now += 100;
      type("p");
      now += 100;
      type("r");
      expect(item("apricot")).toHaveFocus();
      now += 100;
      type("x");
      // No match: focus stays.
      expect(item("apricot")).toHaveFocus();
    });

    it("the buffer resets 500 ms after the last keystroke", async () => {
      const user = setupUser();
      render(<Harness content={<Fruits />} />);
      await openMenu(user);
      item("apple").focus();
      type("b");
      expect(item("banana")).toHaveFocus();
      now += 501;
      type("a");
      expect(item("apricot")).toHaveFocus();
    });

    it("label overrides the text; submenu items are not matched from the parent", async () => {
      const user = setupUser();
      render(<Harness content={<Fruits />} />);
      await openMenu(user);
      item("apple").focus();
      type("c");
      expect(item("icon")).toHaveFocus();
      expect(item("icon")).toHaveAttribute("data-fsui-typeahead", "Cherry");
      now += 600;
      type("z");
      expect(item("icon")).toHaveFocus();
      now += 600;
      type("m");
      expect(item("more")).toHaveFocus();
    });

    it("Space activates normally but is a character while a buffer is active", async () => {
      const action = vi.fn();
      const user = setupUser();
      render(
        <Harness
          content={
            <>
              <Menu.Item data-testid="new-tab" action={action} closeOnActivate={false}>
                New tab
              </Menu.Item>
              <Menu.Item data-testid="new-window">New window</Menu.Item>
            </>
          }
        />,
      );
      await openMenu(user);
      item("new-tab").focus();
      type("n");
      now += 50;
      type("e");
      now += 50;
      type("w");
      now += 50;
      type(" ");
      now += 50;
      type("w");
      expect(item("new-window")).toHaveFocus();
      expect(action).not.toHaveBeenCalled();
      now += 600;
      item("new-tab").focus();
      await act(async () => {
        fireEvent.keyDown(item("new-tab"), { key: " " });
      });
      expect(action).toHaveBeenCalledTimes(1);
    });
  });
});

describe("Menu.Root", () => {
  it("children(state) and Trigger / Popup state", async () => {
    const user = setupUser();
    const work = deferred();
    const seen: { root?: MenuRootState; trigger?: MenuTriggerState; popup?: MenuPopupState } = {};
    render(
      <Menu.Root openChangeAction={() => work.promise}>
        {(root: MenuRootState) => {
          seen.root = root;
          return (
            <>
              <Menu.Trigger
                data-testid="trigger"
                className={(s: MenuTriggerState) => {
                  seen.trigger = s;
                  return s.open ? "open" : "closed";
                }}
              >
                Actions
              </Menu.Trigger>
              <Menu.Popup
                data-testid="popup"
                className={(s: MenuPopupState) => {
                  seen.popup = s;
                  return "menu";
                }}
              >
                <Menu.Item>A</Menu.Item>
              </Menu.Popup>
            </>
          );
        }}
      </Menu.Root>,
    );
    expect(seen.root).toEqual({ open: false, pending: false, submenu: false, context: false });
    expect(seen.popup).toEqual({
      open: false,
      side: "bottom",
      align: "start",
      submenu: false,
      context: false,
    });
    await user.click(trigger());
    expect(seen.root).toEqual({ open: true, pending: true, submenu: false, context: false });
    expect(seen.trigger).toEqual({ open: true, pending: true, disabled: false });
    expectPending(trigger());
    expect(trigger()).toHaveClass("open");
    expect(isOpen()).toBe(false);
    await act(async () => work.resolve());
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    expect(seen.popup!.open).toBe(true);
    expectNotPending(trigger());
  });

  it("items that suspend hold the open: Trigger pending, no showPopover; then first item", async () => {
    const user = setupUser();
    const { Suspender, resolve } = createSuspender();
    const { calls } = watchShow();
    render(
      <Suspense fallback={<span data-testid="fallback" />}>
        <Harness
          content={
            <>
              <Suspender value="recent" />
              <Menu.Item data-testid="first">First</Menu.Item>
            </>
          }
        />
      </Suspense>,
    );
    await user.click(trigger());
    await flushTasks(2);
    expectPending(trigger());
    // Optimistically open, but nothing is shown yet: the browser exposes the shown state on the
    // invoker, so the Trigger renders no `aria-expanded` (#121; the link-render mirror's phases
    // are in the shared suite).
    expect(trigger()).toHaveAttribute("data-open", "");
    expect(trigger()).toHaveAttribute("popovertarget", popup().id);
    expect(trigger()).not.toHaveAttribute("aria-expanded");
    expect(calls).toHaveLength(0);
    expect(screen.queryByTestId("fallback")).toBeNull();
    await act(async () => resolve("recent"));
    await flushTasks(2);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.autofocus).toBe(item("first"));
    expect(trigger()).not.toHaveAttribute("aria-expanded");
    expectNotPending(trigger());
  });

  it("a controlled open flip shows and hides with no dispatch", async () => {
    const action = vi.fn<OpenAction>();
    function Outside() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" data-testid="flip" onClick={() => setOpen((o) => !o)} />
          <Harness root={{ open, openChangeAction: action }} />
        </>
      );
    }
    const { calls } = watchShow();
    render(<Outside />);
    fireEvent.click(screen.getByTestId("flip"));
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    expect(calls[0]!.autofocus).toBe(item("rename"));
    fireEvent.click(screen.getByTestId("flip"));
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expect(action).not.toHaveBeenCalled();
  });

  it("a foreign show-popover invoker is cancelled and routed through the Root", async () => {
    const action = vi.fn<OpenAction>();
    render(<Harness root={{ openChangeAction: action }} />);
    const event = dispatchCommand(popup(), "show-popover");
    expect(event.defaultPrevented).toBe(false);
    act(() => popup().showPopover());
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.calls[0]![1].reason).toBe("activate");
    expect(isOpen()).toBe(true);
  });

  // #125
  it("a foreign popovertarget invoker's close is a fact: 'activate' with the ToggleEvent", async () => {
    const action = vi.fn<OpenAction>();
    const fact = vi.fn<OpenAction>();
    render(<Harness root={{ openChangeAction: byKind(action, fact) }} />);
    fireEvent.click(trigger());
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    const foreign = screen.getByTestId("elsewhere");
    foreign.setAttribute("popovertarget", popup().id);
    // The click alone: the press moves no focus out of the menu (#126, the guard rows below).
    act(() => foreign.click());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expect(action).toHaveBeenCalledTimes(1);
    expect(fact).toHaveBeenCalledTimes(1);
    const [next, details] = fact.mock.calls[0]!;
    expect(next).toBe(false);
    expect(details.reason).toBe("activate");
    expect(details.event!.type).toBe("beforetoggle");
    expect((details.event as ToggleEvent & { source?: unknown }).source).toBe(foreign);
    // Escape and light dismiss in jsdom: `hidePopover()`, no source.
    fireEvent.click(trigger());
    await flushTasks(2);
    act(() => popup().hidePopover());
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(2);
    expect(fact).toHaveBeenCalledTimes(2);
    expect(fact.mock.calls[1]![1].reason).toBe("dismiss");
    expect(fact.mock.calls[1]![1].event!.type).toBe("beforetoggle");
  });

  it("mount with the popup already open (pre-hydration click): one 'platform' dispatch", async () => {
    const action = vi.fn<OpenAction>();
    const ui = (
      <StrictMode>
        <Harness root={{ openChangeAction: action }} />
      </StrictMode>
    );
    await hydrateFromServer(ui, {
      mutate: async (container) => {
        // A click before hydration ran the `popovertarget` toggle natively; its `toggle` task ran
        // too.
        container.querySelector<HTMLElement>("[popover]")!.showPopover();
        await new Promise((resolve) => setTimeout(resolve, 0));
      },
      inAct: true,
      flush: () => flushTasks(2),
    });
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.calls[0]![0]).toBe(true);
    expect(action.mock.calls[0]![1].reason).toBe("platform");
    expect(action.mock.calls[0]![1].event).toBeUndefined();
    expect(isOpen()).toBe(true);
    expect(item("rename")).toBeInTheDocument();
    // Walkthrough 10: focus is still on the Trigger; ArrowDown enters the open menu, no dispatch.
    trigger().focus();
    await act(async () => {
      fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    });
    expect(item("rename")).toHaveFocus();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("warns for delay / closeDelay on a top-level Root and a Trigger in a submenu", () => {
    const error = silenceErrors();
    const warn = silenceWarnings();
    render(
      <Menu.Root delay={50} defaultOpen>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Popup>
          <Menu.Root>
            <Menu.Trigger>Wrong</Menu.Trigger>
            <Menu.Popup>
              <Menu.Item>X</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menu.Popup>
      </Menu.Root>,
    );
    const messages = error.mock.calls.map((call) => String(call[0]));
    // Advice (conventions 9.5): the ignored delays are a warning, the misplaced Trigger an error.
    expect(
      warn.mock.calls.some((call) =>
        String(call[0]).includes("`delay` and `closeDelay` only apply"),
      ),
    ).toBe(true);
    expect(messages.some((m) => m.includes("Menu.Trigger: rendered in a submenu"))).toBe(true);
  });

  it("warns for a SubmenuTrigger in a top-level Root and an item outside a Popup", () => {
    const error = silenceErrors();
    render(
      <Menu.Root>
        <Menu.SubmenuTrigger>Wrong</Menu.SubmenuTrigger>
        <Menu.Item>Loose</Menu.Item>
      </Menu.Root>,
    );
    const messages = error.mock.calls.map((call) => String(call[0]));
    expect(messages.some((m) => m.includes("Menu.SubmenuTrigger: rendered in a top-level"))).toBe(
      true,
    );
    expect(messages.some((m) => m.includes("Menu.Item: rendered outside a Menu.Popup"))).toBe(true);
  });

  it("warns for a Popup rendered as a <dialog>", () => {
    const error = silenceErrors();
    render(
      <Menu.Root>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Popup render={<dialog />} />
      </Menu.Root>,
    );
    expect(error.mock.calls.some((call) => String(call[0]).includes("rendered a <dialog>"))).toBe(
      true,
    );
  });

  // #115
  it("warns for a non-button Trigger: its close while open is a light dismiss", () => {
    const error = silenceErrors();
    render(
      <Menu.Root>
        <Menu.Trigger render={<span tabIndex={0} />}>Actions</Menu.Trigger>
        <Menu.Popup>
          <Menu.Item>Edit</Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );
    const warning = error.mock.calls
      .map((call) => String(call[0]))
      .find((m) => m.includes("Menu.Trigger: rendered a <span>"));
    expect(warning).toContain("closes it through light dismiss before the click");
  });

  // #115
  it("warns for a non-button SubmenuTrigger: a press while open dismisses the submenu", async () => {
    const user = setupUser();
    const error = silenceErrors();
    render(
      <Menu.Root>
        <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
        <Menu.Popup>
          <Menu.Root>
            <Menu.SubmenuTrigger render={<div />}>Move to</Menu.SubmenuTrigger>
            <Menu.Popup aria-label="Folders">
              <Menu.Item>Inbox</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menu.Popup>
      </Menu.Root>,
    );
    // The popup's content mounts on the first open.
    await user.click(screen.getByTestId("trigger"));
    await flushTasks(2);
    const warning = error.mock.calls
      .map((call) => String(call[0]))
      .find((m) => m.includes("Menu.SubmenuTrigger: rendered a <div>"));
    expect(warning).toContain("dismisses the popup through light dismiss instead of moving focus");
    expect(warning).not.toContain("not awaited");
  });
});

describe("right- and middle-click (context-menu.md 5, every menu)", () => {
  const contextMenuEvent = () =>
    new PointerEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, buttons: 2 });

  it("onContextMenu is owned on the Popup: the library's preventDefault runs", async () => {
    const user = setupUser();
    const consumer = vi.fn();
    // @ts-expect-error -- owned key, omitted from MenuPopupProps
    const props: MenuPopupProps = { onContextMenu: consumer };
    render(<Harness popup={props} />);
    await openMenu(user);
    const event = contextMenuEvent();
    act(() => {
      item("rename").dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(isOpen()).toBe(true);
  });

  it("a Trigger-opened menu closes at once on a right-click outside ('dismiss' fact)", async () => {
    const user = setupUser();
    const action = vi.fn<OpenAction>();
    render(<Harness root={{ openChangeAction: byKind(undefined, action) }} />);
    await openMenu(user);
    const hide = spyHide();
    const event = contextMenuEvent();
    act(() => {
      screen.getByTestId("elsewhere").dispatchEvent(event);
    });
    expect(hide).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
    await flushTasks(2);
    expect(action.mock.calls.at(-1)).toEqual([
      false,
      expect.objectContaining({ reason: "dismiss" }),
    ]);
    // The `contextmenu` is the fact's cause (B1, #270), not the `toggle`.
    expect(action.mock.calls.at(-1)![1].event).toBe(event);
  });

  it("an inline Popup ref re-run by a re-render while open keeps the outside listeners and the invoker guard", async () => {
    const user = setupUser();
    // A fresh callback ref every render: React detaches and re-attaches the Popup's ref.
    const popupProps = (): MenuPopupProps => ({ ref: (element) => void element });
    const { rerender } = render(<Harness popup={popupProps()} />);
    await openMenu(user);
    rerender(<Harness popup={popupProps()} />);
    expect(isOpen()).toBe(true);
    const foreign = screen.getByTestId("elsewhere");
    foreign.setAttribute("popovertarget", popup().id);
    expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(false);
    act(() => {
      foreign.dispatchEvent(contextMenuEvent());
    });
    expect(isOpen()).toBe(false);
  });

  it("a Trigger-opened menu closes on a middle-button pointerdown outside; the fact names it (B1, #270)", async () => {
    const user = setupUser();
    const onFact = vi.fn<OpenAction>();
    render(<Harness root={{ openChangeAction: byKind(undefined, onFact) }} />);
    await openMenu(user);
    const event = new PointerEvent("pointerdown", { bubbles: true, button: 1, buttons: 4 });
    act(() => {
      screen.getByTestId("elsewhere").dispatchEvent(event);
    });
    expect(isOpen()).toBe(false);
    await flushTasks(2);
    expect(onFact.mock.calls).toEqual([[false, expect.objectContaining({ reason: "dismiss" })]]);
    expect(onFact.mock.calls[0]![1].event).toBe(event);
  });
});

// #159 (usePopoverPopup, as Popover's): a dismissal whose popup element remounts before its
// `toggle` (a change of `transition`) is replayed a task later and reported.
describe("Menu: a remount during a hide (#159)", () => {
  it("a dismissal is reported, and the menu stays closed", async () => {
    const user = setupUser();
    const onFact = vi.fn();
    const { rerender } = render(<Harness root={{ openChangeAction: byKind(undefined, onFact) }} />);
    await openMenu(user);
    const first = screen.getByTestId("popup");
    first.hidePopover();
    rerender(
      <Harness
        root={{ openChangeAction: byKind(undefined, onFact) }}
        popup={{ transition: { default: "none" } }}
      />,
    );
    await flushTasks(2);
    expect(screen.getByTestId("popup")).not.toBe(first);
    expect(onFact).toHaveBeenCalledTimes(1);
    expect(onFact).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
    expect(isOpen()).toBe(false);
  });
});

describeStrictStyle(
  (() => {
    const ui = (
      // Open, so that the submenu's Popup is in the server HTML.
      <Menu.Root defaultOpen>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Popup data-testid="popup" side="top" align="end" keepMounted aria-label="Actions">
          <Menu.Item>Open</Menu.Item>
          <Menu.Root>
            <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
            <Menu.Popup data-testid="submenu" keepMounted aria-label="More">
              <Menu.Item>Archive</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menu.Popup>
      </Menu.Root>
    );
    return [
      {
        name: "Menu.Popup",
        ui,
        select: (r: ParentNode) => r.querySelector("[data-testid=popup]"),
        tokens: "area-top-end flip",
      },
      {
        name: "Menu.Popup of a submenu",
        ui,
        select: (r: ParentNode) => r.querySelector("[data-testid=submenu]"),
        tokens: "area-inline-end-start flip-inline",
      },
    ];
  })(),
);
