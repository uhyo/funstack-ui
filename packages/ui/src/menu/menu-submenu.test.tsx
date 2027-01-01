// Menu tests (jsdom), mapped to design/components/menu.md section 13.1: submenus.
// Split by topic from menu.test.tsx, whose header lists what only the browser tests cover;
// the harness is src/__tests__/menu-harness.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stubComputedPlacement } from "../__tests__/placement-stub.js";
import { popoverSource } from "../__tests__/popover-shim.js";
import {
  createSuspender,
  expectNotPending,
  expectPending,
  setupUser,
  flushTasks,
  serializedStyle,
} from "../__tests__/helpers.js";
import { Menu } from "./index.js";
import type { MenuPopupState, MenuRootProps, MenuRootState } from "./index.js";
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

describe("submenus", () => {
  async function openSub(user: ReturnType<typeof setupUser>) {
    await openMenu(user);
    item("move").focus();
    await user.keyboard("{ArrowRight}");
    await flushTasks(2);
    expect(isOpen(screen.getByTestId("subpopup"))).toBe(true);
  }
  const sub = () => screen.getByTestId("subpopup");

  // wave 11
  describe("resolved placement", () => {
    // Conventions 13.2: `getComputedStyle` stubbed for one popup (jsdom has no layout); the
    // shim's `toggle` drives the hook.
    it("the top-level popup: requested while closed, the stubbed pair while shown, requested after", async () => {
      const user = setupUser();
      stubComputedPlacement(() => screen.queryByTestId("popup"), {
        positionArea: "span-self-x-end top",
        direction: "ltr",
      });
      const states: MenuPopupState[] = [];
      render(
        <Harness
          popup={{
            className: (s) => {
              states.push(s);
              return undefined;
            },
          }}
        />,
      );
      expect(popup().style.getPropertyValue("position-area")).toBe(
        serializedStyle("position-area", "bottom span-self-x-end"),
      );
      expect(popup()).toHaveAttribute("data-side", "bottom");
      await openMenu(user);
      expect(popup()).toHaveAttribute("data-side", "top");
      expect(popup()).toHaveAttribute("data-align", "start");
      expect(states.at(-1)).toMatchObject({ side: "top", align: "start" });
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(popup()).toHaveAttribute("data-side", "bottom");
      expect(states.at(-1)).toMatchObject({ side: "bottom", align: "start" });
    });

    it("a submenu in RTL: self-x-end span-bottom reads as left / start, inline-end once closed", async () => {
      const user = setupUser();
      stubComputedPlacement(() => screen.queryByTestId("subpopup"), {
        positionArea: "self-x-end span-bottom",
        direction: "rtl",
      });
      render(<Harness content={<SubmenuContent />} />);
      await openSub(user);
      expect(sub()).toHaveAttribute("data-side", "left");
      expect(sub()).toHaveAttribute("data-align", "start");
      expect(sub().style.getPropertyValue("position-area")).toBe(
        serializedStyle("position-area", "self-x-end span-bottom"),
      );
      await act(async () => sub().hidePopover());
      await flushTasks(2);
      expect(sub()).toHaveAttribute("data-side", "inline-end");
    });
  });

  it("a nested Root is a submenu; ArrowRight opens it beside its trigger, first item focused", async () => {
    const user = setupUser();
    const states: MenuRootState[] = [];
    const { calls } = watchShow();
    render(
      <Harness
        content={
          <Menu.Root>
            {(s: MenuRootState) => {
              states.push(s);
              return (
                <>
                  <Menu.SubmenuTrigger data-testid="move">Move to</Menu.SubmenuTrigger>
                  <Menu.Popup data-testid="subpopup">
                    <Menu.Item data-testid="inbox">Inbox</Menu.Item>
                  </Menu.Popup>
                </>
              );
            }}
          </Menu.Root>
        }
      />,
    );
    await openSub(user);
    expect(states.at(-1)!.submenu).toBe(true);
    // Conventions 4.1 rule 2 (#201): the state field has its attribute.
    expect(sub()).toHaveAttribute("data-submenu", "");
    expect(popup()).not.toHaveAttribute("data-submenu");
    const last = calls.at(-1)!;
    expect(last.popup).toBe(sub());
    expect(last.source).toBe(item("move"));
    expect(popoverSource(sub())).toBe(item("move"));
    expect(last.autofocus).toBe(item("inbox"));
    expect(item("move")).toHaveAttribute("popovertarget", sub().id);
    expect(item("move")).not.toHaveAttribute("aria-expanded");
    expect(item("move")).toHaveAttribute("data-open", "");
  });

  it.each(["{Enter}", " "])("%s on the SubmenuTrigger opens with the first item", async (key) => {
    const user = setupUser();
    const { calls } = watchShow();
    render(<Harness content={<SubmenuContent />} />);
    await openMenu(user);
    item("move").focus();
    await user.keyboard(key);
    await flushTasks(2);
    expect(isOpen(sub())).toBe(true);
    expect(calls.at(-1)!.autofocus).toBe(item("inbox"));
  });

  it("a click opens it; a second click keeps it open and focuses its first item", async () => {
    const user = setupUser();
    const subAction = vi.fn<OpenAction>();
    render(<Harness content={<SubmenuContent sub={{ openChangeAction: subAction }} />} />);
    await openMenu(user);
    await user.click(item("move"));
    await flushTasks(2);
    expect(isOpen(sub())).toBe(true);
    item("move").focus();
    await user.click(item("move"));
    await flushTasks(2);
    expect(isOpen(sub())).toBe(true);
    expect(item("inbox")).toHaveFocus();
    expect(subAction).toHaveBeenCalledTimes(1);
  });

  it("ArrowRight on an open submenu's trigger focuses its first item without a dispatch", async () => {
    const user = setupUser();
    const subAction = vi.fn<OpenAction>();
    render(<Harness content={<SubmenuContent sub={{ openChangeAction: subAction }} />} />);
    await openSub(user);
    item("move").focus();
    await user.keyboard("{ArrowRight}");
    expect(item("inbox")).toHaveFocus();
    expect(subAction).toHaveBeenCalledTimes(1);
  });

  it("ArrowLeft closes the submenu ('activate') and focus returns to its trigger", async () => {
    const user = setupUser();
    const subAction = vi.fn<OpenAction>();
    const rootAction = vi.fn<OpenAction>();
    render(
      <Harness
        root={{ openChangeAction: rootAction }}
        content={<SubmenuContent sub={{ openChangeAction: subAction }} />}
      />,
    );
    await openSub(user);
    item("inbox").focus();
    await user.keyboard("{ArrowLeft}");
    await flushTasks(2);
    expect(isOpen(sub())).toBe(false);
    expect(isOpen()).toBe(true);
    expect(subAction.mock.calls.at(-1)![0]).toBe(false);
    expect(subAction.mock.calls.at(-1)![1].reason).toBe("activate");
    expect(item("move")).toHaveFocus();
    expect(rootAction).toHaveBeenCalledTimes(1);
  });

  it("RTL: ArrowLeft opens and ArrowRight closes", async () => {
    const user = setupUser();
    const real = window.getComputedStyle;
    vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
      const style = real.call(window, element, pseudo);
      return new Proxy(style, {
        get: (target, key) => (key === "direction" ? "rtl" : Reflect.get(target, key)),
      });
    });
    render(<Harness content={<SubmenuContent />} />);
    await openMenu(user);
    item("move").focus();
    await user.keyboard("{ArrowRight}");
    await flushTasks(2);
    expect(isOpen(sub())).toBe(false);
    await user.keyboard("{ArrowLeft}");
    await flushTasks(2);
    expect(isOpen(sub())).toBe(true);
    item("inbox").focus();
    await user.keyboard("{ArrowLeft}");
    await flushTasks(2);
    expect(isOpen(sub())).toBe(true);
    await user.keyboard("{ArrowRight}");
    await flushTasks(2);
    expect(isOpen(sub())).toBe(false);
  });

  it("submenu items are navigated on their own; the parent's arrow keys ignore them", async () => {
    const user = setupUser();
    render(<Harness content={<SubmenuContent />} />);
    await openSub(user);
    item("inbox").focus();
    await user.keyboard("{ArrowDown}");
    expect(item("later")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(item("inbox")).toHaveFocus();
    await user.keyboard("{End}");
    expect(item("later")).toHaveFocus();
  });

  it("items that suspend in a submenu hold its open with data-pending on the SubmenuTrigger", async () => {
    const user = setupUser();
    const { Suspender, resolve } = createSuspender();
    render(
      <Harness
        content={
          <Menu.Root>
            <Menu.SubmenuTrigger data-testid="move">Open recent</Menu.SubmenuTrigger>
            <Menu.Popup data-testid="subpopup">
              <Suspender value="files" />
              <Menu.Item data-testid="file">File</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        }
      />,
    );
    await openMenu(user);
    await user.click(item("move"));
    await flushTasks(2);
    expectPending(item("move"));
    expect(isOpen(sub())).toBe(false);
    await act(async () => resolve("files"));
    await flushTasks(2);
    expect(isOpen(sub())).toBe(true);
    expectNotPending(item("move"));
  });

  describe("hover intent", () => {
    async function setup(props?: Partial<MenuRootProps>) {
      const user = setupUser();
      const subAction = vi.fn<OpenAction>();
      const { calls } = watchShow();
      render(
        <Harness content={<SubmenuContent sub={{ openChangeAction: subAction, ...props }} />} />,
      );
      await openMenu(user);
      vi.useFakeTimers();
      return { subAction, calls };
    }
    const advance = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });

    it("opens after `delay` (100 ms) with no focus move", async () => {
      const { subAction, calls } = await setup();
      item("move").focus();
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(99);
      expect(subAction).not.toHaveBeenCalled();
      await advance(1);
      await advance(10);
      expect(subAction).toHaveBeenCalledTimes(1);
      expect(isOpen(sub())).toBe(true);
      expect(calls.at(-1)!.autofocus).toBeNull();
      expect(item("move")).toHaveFocus();
      // The native `pointerenter` (#286), not the `pointerover` React builds its enter from.
      const { reason, event } = subAction.mock.calls[0]![1];
      expect(reason).toBe("activate");
      expect(event?.type).toBe("pointerenter");
      expect(event?.target).toBe(item("move"));
    });

    it("leaving before the delay cancels; touch never opens; a custom delay applies", async () => {
      const { subAction } = await setup({ delay: 300 });
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(200);
      fireEvent.pointerLeave(item("move"), { pointerType: "mouse" });
      await advance(500);
      fireEvent.pointerEnter(item("move"), { pointerType: "touch" });
      await advance(500);
      expect(subAction).not.toHaveBeenCalled();
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(310);
      expect(subAction).toHaveBeenCalledTimes(1);
    });

    it("leaving closes after `closeDelay` (150 ms) with 'dismiss'; entering the submenu cancels", async () => {
      const { subAction } = await setup();
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(110);
      expect(isOpen(sub())).toBe(true);
      fireEvent.pointerLeave(item("move"), { pointerType: "mouse" });
      await advance(100);
      fireEvent.pointerEnter(sub(), { pointerType: "mouse" });
      await advance(500);
      expect(isOpen(sub())).toBe(true);
      fireEvent.pointerLeave(sub(), { pointerType: "mouse" });
      await advance(149);
      expect(isOpen(sub())).toBe(true);
      await advance(1);
      await advance(10);
      expect(isOpen(sub())).toBe(false);
      expect(subAction.mock.calls.at(-1)![0]).toBe(false);
      expect(subAction.mock.calls.at(-1)![1].reason).toBe("dismiss");
      // The Popup's native `pointerleave` (#286), not React's `pointerout`.
      expect(subAction.mock.calls.at(-1)![1].event?.type).toBe("pointerleave");
      expect(subAction.mock.calls.at(-1)![1].event?.target).toBe(sub());
    });

    // A tap is followed by a touch `pointerleave` after its `pointerup` (#291): it must not start
    // the close timer of a submenu the tap opened.
    it("a touch `pointerleave` from the SubmenuTrigger or the submenu does not close it", async () => {
      const { subAction } = await setup();
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(110);
      expect(isOpen(sub())).toBe(true);
      expect(subAction).toHaveBeenCalledTimes(1);
      fireEvent.pointerLeave(item("move"), { pointerType: "touch" });
      await advance(500);
      fireEvent.pointerLeave(sub(), { pointerType: "touch" });
      await advance(500);
      expect(isOpen(sub())).toBe(true);
      expect(subAction).toHaveBeenCalledTimes(1);
    });

    // Hover intent is a submenu's only (design/components/menu.md 7): the pointer leaving a
    // top-level Popup closes nothing (#291).
    it("leaving the top-level Popup closes nothing", async () => {
      const user = setupUser();
      const action = vi.fn<OpenAction>();
      render(<Harness root={{ openChangeAction: action }} />);
      await openMenu(user);
      // Focus out of the popup without closing it (`blur()` moves it to <body>): the submenu's
      // close timer spares a menu holding focus, so with focus inside the row would pass anyway.
      act(() => (document.activeElement as HTMLElement).blur());
      expect(isOpen(popup())).toBe(true);
      const calls = action.mock.calls.length;
      vi.useFakeTimers();
      fireEvent.pointerEnter(popup(), { pointerType: "mouse" });
      fireEvent.pointerLeave(popup(), { pointerType: "mouse" });
      fireEvent.pointerLeave(trigger(), { pointerType: "mouse" });
      await advance(500);
      expect(isOpen(popup())).toBe(true);
      expect(action).toHaveBeenCalledTimes(calls);
    });

    it("leaving the SubmenuTrigger reports its native `pointerleave` (#286)", async () => {
      const { subAction } = await setup();
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(110);
      expect(isOpen(sub())).toBe(true);
      fireEvent.pointerLeave(item("move"), { pointerType: "mouse" });
      await advance(160);
      expect(isOpen(sub())).toBe(false);
      const [open, { kind, reason, event }] = subAction.mock.calls.at(-1)!;
      expect(open).toBe(false);
      // The library holds it: a request although no part was pressed (conventions 3.9.2).
      expect(kind).toBe("request");
      expect(reason).toBe("dismiss");
      expect(event?.type).toBe("pointerleave");
      expect(event?.target).toBe(item("move"));
    });

    // Not owned (conventions 7.4): the hover intent listens natively, so the consumer's handlers
    // run beside it (#286).
    it("a consumer's `onPointerEnter` / `onPointerLeave` run, and hover intent still works", async () => {
      const user = setupUser();
      const subAction = vi.fn<OpenAction>();
      const triggerEnter = vi.fn();
      const triggerLeave = vi.fn();
      const popupEnter = vi.fn();
      const popupLeave = vi.fn();
      render(
        <Harness
          content={
            <SubmenuContent
              sub={{ openChangeAction: subAction }}
              subTrigger={{ onPointerEnter: triggerEnter, onPointerLeave: triggerLeave }}
              subPopup={{ onPointerEnter: popupEnter, onPointerLeave: popupLeave }}
            />
          }
        />,
      );
      await openMenu(user);
      vi.useFakeTimers();
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      expect(triggerEnter).toHaveBeenCalledTimes(1);
      await advance(110);
      expect(isOpen(sub())).toBe(true);
      expect(subAction.mock.calls[0]![1].event?.type).toBe("pointerenter");
      fireEvent.pointerLeave(item("move"), { pointerType: "mouse" });
      expect(triggerLeave).toHaveBeenCalledTimes(1);
      await advance(100);
      fireEvent.pointerEnter(sub(), { pointerType: "mouse" });
      expect(popupEnter).toHaveBeenCalledTimes(1);
      await advance(500);
      expect(isOpen(sub())).toBe(true);
      fireEvent.pointerLeave(sub(), { pointerType: "mouse" });
      expect(popupLeave).toHaveBeenCalledTimes(1);
      await advance(160);
      expect(isOpen(sub())).toBe(false);
      expect(subAction.mock.calls.at(-1)![1].event?.type).toBe("pointerleave");
    });

    // React builds `onPointerEnter` / `onPointerLeave` from `pointerover` / `pointerout`; the
    // hover intent listens to the native boundary events only (#286).
    it("`pointerover` / `pointerout` alone start no hover intent", async () => {
      const { subAction } = await setup();
      fireEvent.pointerOver(item("move"), { pointerType: "mouse" });
      await advance(500);
      expect(subAction).not.toHaveBeenCalled();
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(110);
      expect(isOpen(sub())).toBe(true);
      fireEvent.pointerOut(item("move"), { pointerType: "mouse" });
      await advance(500);
      expect(isOpen(sub())).toBe(true);
    });

    it("keyboard focus inside the submenu blocks the hover close", async () => {
      await setup();
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(110);
      item("inbox").focus();
      fireEvent.pointerLeave(item("move"), { pointerType: "mouse" });
      await advance(500);
      expect(isOpen(sub())).toBe(true);
    });

    // #157 safety net (memo/reviewer/refactor-test-safety.md UOR8): a fact goes through the
    // Root's `onDispatch` too, which cancels the hover timers and forgets a recorded open cause.
    it("a dismissal of the submenu cancels a pending hover open", async () => {
      const { subAction } = await setup();
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(110);
      expect(isOpen(sub())).toBe(true);
      // Out and back in: the hover open timer runs again while the submenu is shown.
      fireEvent.pointerLeave(item("move"), { pointerType: "mouse" });
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(10);
      // Escape or a light dismiss of the submenu: a fact.
      act(() => sub().hidePopover());
      await advance(1);
      expect(isOpen(sub())).toBe(false);
      await advance(500);
      expect(isOpen(sub())).toBe(false);
      // The hover open, then the dismissal, told to the only callback (conventions 3.9.1).
      expect(subAction.mock.calls.map(([next]) => next)).toEqual([true, false]);
      expect(isOpen()).toBe(true);
    });

    it("a dismissal forgets an open cause recorded while the submenu was shown", async () => {
      const { calls } = await setup();
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(110);
      expect(isOpen(sub())).toBe(true);
      // The hover timer fires again while the submenu is shown: it records "no focus" and its
      // open request is a no-op, so the cause is left over.
      fireEvent.pointerLeave(item("move"), { pointerType: "mouse" });
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(110);
      act(() => sub().hidePopover());
      await advance(1);
      expect(isOpen(sub())).toBe(false);
      // A foreign open (a script's showPopover()) records no cause: the default, first item.
      act(() => sub().showPopover());
      await advance(1);
      await advance(1);
      expect(isOpen(sub())).toBe(true);
      expect(calls.at(-1)!.popup).toBe(sub());
      expect(calls.at(-1)!.autofocus).toBe(item("inbox"));
    });

    it("a keyboard open cancels a pending hover open (one dispatch)", async () => {
      const { subAction } = await setup();
      fireEvent.pointerEnter(item("move"), { pointerType: "mouse" });
      await advance(50);
      item("move").focus();
      await act(async () => {
        fireEvent.keyDown(item("move"), { key: "ArrowRight" });
      });
      await advance(500);
      expect(subAction).toHaveBeenCalledTimes(1);
      expect(isOpen(sub())).toBe(true);
    });
  });

  it("item activation in a submenu closes the stack: a root request ('activate'), a submenu fact ('dismiss')", async () => {
    const user = setupUser();
    const rootAction = vi.fn<OpenAction>();
    const rootFact = vi.fn<OpenAction>();
    const subAction = vi.fn<OpenAction>();
    const subFact = vi.fn<OpenAction>();
    const onItem = vi.fn();
    render(
      <Harness
        root={{ openChangeAction: byKind(rootAction, rootFact) }}
        content={
          <SubmenuContent sub={{ openChangeAction: byKind(subAction, subFact) }} onItem={onItem} />
        }
      />,
    );
    await openSub(user);
    item("inbox").focus();
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(onItem).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
    expect(rootAction.mock.calls.at(-1)![0]).toBe(false);
    expect(rootAction.mock.calls.at(-1)![1].reason).toBe("activate");
    // The root's own hide is the library's (a request): no fact for the root.
    expect(rootFact).not.toHaveBeenCalled();
    // The submenu was hidden because its parent closed: a fact for its Root.
    expect(subAction.mock.calls.map(([next]) => next)).toEqual([true]);
    expect(subFact).toHaveBeenCalledTimes(1);
    expect(subFact.mock.calls[0]![0]).toBe(false);
    expect(subFact.mock.calls[0]![1].reason).toBe("dismiss");
  });

  it("focus leaving the tree hides the root popup at once; every Root gets a 'dismiss' fact", async () => {
    const user = setupUser();
    const rootAction = vi.fn<OpenAction>();
    const rootFact = vi.fn<OpenAction>();
    const subFact = vi.fn<OpenAction>();
    render(
      <Harness
        root={{ openChangeAction: byKind(rootAction, rootFact) }}
        content={<SubmenuContent sub={{ openChangeAction: byKind(undefined, subFact) }} />}
      />,
    );
    await openSub(user);
    item("inbox").focus();
    const hide = spyHide();
    act(() => {
      fireEvent.blur(item("inbox"), { relatedTarget: screen.getByTestId("elsewhere") });
    });
    // Immediate, not awaited: the root popup is hidden by the library, which cannot hold it.
    expect(hide).toHaveBeenCalled();
    expect(isOpen()).toBe(false);
    await flushTasks(2);
    expect(rootAction.mock.calls.map(([next]) => next)).toEqual([true]);
    expect(rootFact.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([[false, "dismiss"]]);
    expect(subFact.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([[false, "dismiss"]]);
  });

  it("focusout with no relatedTarget or into a submenu closes nothing", async () => {
    const user = setupUser();
    render(<Harness content={<SubmenuContent />} />);
    await openSub(user);
    act(() => {
      fireEvent.blur(item("move"), { relatedTarget: null });
      fireEvent.blur(item("move"), { relatedTarget: item("inbox") });
      fireEvent.blur(item("inbox"), { relatedTarget: item("rename") });
    });
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    expect(isOpen(sub())).toBe(true);
  });

  it("a primary press on the Trigger is prevented only while open: focus stays on the item", async () => {
    const user = setupUser();
    render(<Harness />);
    // Closed: the press focuses the Trigger as usual (the element the popover returns focus to).
    expect(fireEvent.mouseDown(trigger(), { button: 0 })).toBe(true);
    await openMenu(user);
    expect(item("rename")).toHaveFocus();
    // Secondary buttons are not the Trigger's.
    expect(fireEvent.mouseDown(trigger(), { button: 2 })).toBe(true);
    expect(fireEvent.mouseDown(trigger(), { button: 0 })).toBe(false);
    expect(item("rename")).toHaveFocus();
    expect(isOpen()).toBe(true);
  });

  // #126
  describe("a press on a foreign invoker of the open menu", () => {
    // The root Popup's document capture `mousedown` guard: the press moves no focus, so the
    // focusout never pre-empts the click's own toggle (design 2.2, conventions 3.5). Which buttons
    // are invokers is internal/overlay/invokers.test.ts; the real press is the browser suite.
    function foreignInvoker(attributes: Record<string, string>) {
      const foreign = screen.getByTestId("elsewhere");
      for (const [name, value] of Object.entries(attributes)) foreign.setAttribute(name, value);
      return foreign;
    }

    it("a popovertarget button: prevented while the menu is shown, focus stays on the item", async () => {
      const user = setupUser();
      render(<Harness />);
      const foreign = foreignInvoker({ popovertarget: popup().id });
      // Closed: an ordinary press.
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(true);
      await openMenu(user);
      expect(item("rename")).toHaveFocus();
      expect(fireEvent.mouseDown(foreign, { button: 2 })).toBe(true);
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(false);
      expect(item("rename")).toHaveFocus();
      expect(isOpen()).toBe(true);
      // Closed again (a dismissal: `hidePopover()` in jsdom): the guard is gone.
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(true);
    });
  });

  it("focusout to the Trigger (Shift+Tab) closes the menu; the fact names the focusout (B1, #270)", async () => {
    const user = setupUser();
    const onFact = vi.fn<OpenAction>();
    render(<Harness root={{ openChangeAction: byKind(undefined, onFact) }} />);
    await openMenu(user);
    act(() => {
      fireEvent.blur(item("rename"), { relatedTarget: trigger() });
    });
    expect(isOpen()).toBe(false);
    await flushTasks(2);
    expect(onFact).toHaveBeenCalledTimes(1);
    const [next, details] = onFact.mock.calls[0]!;
    expect(next).toBe(false);
    expect(details.reason).toBe("dismiss");
    expect(details.event?.type).toBe("focusout");
    expect((details.event as FocusEvent).relatedTarget).toBe(trigger());
  });
});
