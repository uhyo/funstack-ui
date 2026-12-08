// Popover tests (jsdom), mapped to design/components/popover.md section 13.2: focus, and a
// remount during a hide.
// Split by topic from popover.test.tsx, whose header lists what only the browser tests cover and
// the N/A rows; the harness is src/__tests__/popover-harness.tsx.
import { act, render, screen } from "@testing-library/react";
import { use, useRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { onCleanup } from "../__tests__/cleanups.js";
import { hasLentTabIndex } from "../__tests__/popover-shim.js";
import { renderBoth, setupUser, flushTasks, silenceErrors } from "../__tests__/helpers.js";
import { Popover } from "./index.js";
import {
  Harness,
  trigger,
  popup,
  content,
  committedText,
  isOpen,
  openThroughTrigger,
} from "../__tests__/popover-harness.js";
import type { ActionFn } from "../__tests__/popover-harness.js";

describe("Popover", () => {
  describe("focus", () => {
    // #156: a refused re-open is shown `inert`, so the popover focusing steps focus nothing (the
    // dialog focusing steps of the default <dialog>, a consumer's `autofocus` in a <div>); a
    // consumer's own `inert` is not touched.
    function Refusing({ inert, div }: { inert?: boolean; div?: boolean }) {
      return (
        <>
          <Popover.Root open openChangeAction={() => {}} onOpenChange={() => {}}>
            <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
            <Popover.Popup
              data-testid="popup"
              aria-label="Filters"
              inert={inert}
              render={div ? <div /> : undefined}
            >
              {/* The consumer's `autofocus` (React drops `autoFocus` on client renders). */}
              <input
                data-testid="inner"
                ref={div ? (el) => el?.setAttribute("autofocus", "") : undefined}
              />
            </Popover.Popup>
          </Popover.Root>
          <input data-testid="outside" />
        </>
      );
    }

    it("a <div> popup with a consumer's autofocus child: the open focuses it (shim check)", async () => {
      render(<Refusing div />);
      await flushTasks(2);
      expect(screen.getByTestId("popup").tagName).toBe("DIV");
      expect(screen.getByTestId("inner")).toHaveFocus();
    });

    it.each([
      ["the default <dialog>", undefined, false],
      ["the default <dialog> with the consumer's inert", true, false],
      ["a <div> with a consumer's autofocus child", undefined, true],
    ] as const)(
      "a refused dismissal re-shows %s without moving focus (#156)",
      async (_, inert, div) => {
        render(<Refusing inert={inert} div={div} />);
        await flushTasks(2);
        const popupEl = screen.getByTestId("popup");
        expect(popupEl.matches(":popover-open")).toBe(true);
        const outside = screen.getByTestId("outside");
        outside.focus();
        const blur = vi.fn();
        outside.addEventListener("blur", blur);
        const inertDuringShow: boolean[] = [];
        const show = HTMLElement.prototype.showPopover;
        vi.spyOn(HTMLElement.prototype, "showPopover").mockImplementation(function (
          this: HTMLElement,
          options,
        ) {
          inertDuringShow.push(this.hasAttribute("inert"));
          show.call(this, options);
        });
        await act(async () => popupEl.hidePopover());
        await flushTasks(2);
        expect(popupEl.matches(":popover-open")).toBe(true);
        expect(inertDuringShow).toEqual([true]);
        expect(outside).toHaveFocus();
        expect(blur).not.toHaveBeenCalled();
        if (inert === true) {
          expect(popupEl).toHaveAttribute("inert");
        } else {
          // The library removed its `inert` after the call (the assertion above), so the content
          // is focusable again. jsdom ignores `inert` for focus: the browser row checks that.
          expect(popupEl).not.toHaveAttribute("inert");
          screen.getByTestId("inner").focus();
          expect(screen.getByTestId("inner")).toHaveFocus();
        }
      },
    );

    it("initialFocus (ref): autofocus is on the target while showPopover runs, removed after", async () => {
      const user = setupUser();
      let autofocusDuringShow: boolean | undefined;
      const show = HTMLElement.prototype.showPopover;
      vi.spyOn(HTMLElement.prototype, "showPopover").mockImplementation(function (
        this: HTMLElement,
        options,
      ) {
        autofocusDuringShow = screen.getByTestId("target").hasAttribute("autofocus");
        show.call(this, options);
      });
      function App() {
        const ref = useRef<HTMLInputElement>(null);
        return (
          <Harness
            mode="uncontrolled"
            popup={{ initialFocus: ref }}
            content={
              <>
                <button type="button">First</button>
                <input ref={ref} data-testid="target" />
              </>
            }
          />
        );
      }
      render(<App />);
      await openThroughTrigger(user);
      expect(autofocusDuringShow).toBe(true);
      expect(screen.getByTestId("target")).not.toHaveAttribute("autofocus");
    });

    it("initialFocus (selector) resolves inside the popup", async () => {
      const user = setupUser();
      let target: Element | null = null;
      const show = HTMLElement.prototype.showPopover;
      vi.spyOn(HTMLElement.prototype, "showPopover").mockImplementation(function (
        this: HTMLElement,
        options,
      ) {
        target = this.querySelector("[autofocus]");
        show.call(this, options);
      });
      render(
        <Harness
          mode="uncontrolled"
          popup={{ initialFocus: "[name=query]" }}
          content={
            <>
              <button type="button">First</button>
              <input name="query" />
            </>
          }
        />,
      );
      await openThroughTrigger(user);
      expect(target).toHaveAttribute("name", "query");
    });

    it("initialFocus in JS-free mode: autofocus is written after mount for the native open", async () => {
      render(
        <Harness
          mode="static"
          popup={{ initialFocus: "[name=query]" }}
          content={<input name="query" />}
        />,
      );
      await flushTasks(2);
      expect(screen.getByRole("textbox", { hidden: true })).toHaveAttribute("autofocus");
    });

    describe("focus on open (the platform's focusing steps, emulated by the shim)", () => {
      it("a <dialog> popup: the first sequentially focusable descendant", async () => {
        const user = setupUser();
        render(
          <Harness
            mode="uncontrolled"
            content={
              <>
                <h3 tabIndex={-1}>Heading</h3>
                <button type="button" disabled>
                  Disabled
                </button>
                <input data-testid="first" />
              </>
            }
          />,
        );
        await openThroughTrigger(user);
        expect(screen.getByTestId("first")).toHaveFocus();
      });

      it("the initialFocus target", async () => {
        const user = setupUser();
        render(
          <Harness
            mode="uncontrolled"
            popup={{ initialFocus: "[data-initial]" }}
            content={
              <>
                <button type="button">First</button>
                <h3 tabIndex={-1} data-initial="">
                  Heading
                </h3>
              </>
            }
          />,
        );
        await openThroughTrigger(user);
        expect(screen.getByRole("heading", { level: 3 })).toHaveFocus();
      });

      it("the popup itself when nothing inside is focusable", async () => {
        const user = setupUser();
        render(<Harness mode="uncontrolled" content={<p>Read only</p>} />);
        await openThroughTrigger(user);
        expect(popup()).toHaveFocus();
        // Nothing written by the library (the old 6.1 fallback left `tabindex="-1"` behind): the
        // only one is the shim's, lent for the focus (popover-shim.ts) and returned on hide.
        expect(hasLentTabIndex(popup())).toBe(true);
        await act(async () => popup().hidePopover());
        expect(popup()).not.toHaveAttribute("tabindex");
      });

      it("a <div> popup leaves focus on the Trigger", async () => {
        const user = setupUser();
        render(<Harness mode="uncontrolled" popup={{ render: <div /> }} />);
        await openThroughTrigger(user);
        expect(trigger()).toHaveFocus();
      });
    });

    it("initialFocus that resolves to nothing warns", async () => {
      const user = setupUser();
      const error = silenceErrors();
      render(<Harness mode="uncontrolled" popup={{ initialFocus: "[name=missing]" }} />);
      await openThroughTrigger(user);
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining("Popover.Popup: `initialFocus` resolved to no element"),
      );
    });

    it("initialFocus outside the popup warns once and is not autofocused", async () => {
      const user = setupUser();
      const error = silenceErrors();
      let autofocused = false;
      const show = HTMLElement.prototype.showPopover;
      vi.spyOn(HTMLElement.prototype, "showPopover").mockImplementation(function (
        this: HTMLElement,
        options,
      ) {
        autofocused = screen.getByTestId("outside").hasAttribute("autofocus");
        show.call(this, options);
      });
      function App() {
        const ref = useRef<HTMLInputElement>(null);
        return (
          <>
            <input ref={ref} data-testid="outside" />
            <Harness mode="uncontrolled" popup={{ initialFocus: ref }} />
          </>
        );
      }
      render(<App />);
      await openThroughTrigger(user);
      expect(autofocused).toBe(false);
      await user.click(trigger());
      await flushTasks(2);
      await openThroughTrigger(user);
      const outside = error.mock.calls.filter(([message]) =>
        String(message).includes("Popover.Popup: `initialFocus` is outside the popup"),
      );
      expect(outside).toHaveLength(1);
    });

    renderBoth("focus return (design 6.2)", (mode) => {
      it("focus inside the hidden popup goes back to the Trigger (nested: the platform does not)", async () => {
        const user = setupUser();
        render(<Harness mode={mode} />);
        await openThroughTrigger(user);
        screen.getByTestId("close").focus();
        // The shim leaves focus where it is, like the platform for a nested popover.
        await act(async () => popup().hidePopover());
        await flushTasks(2);
        expect(trigger()).toHaveFocus();
      });

      it("focus outside the popup before the hide is left alone", async () => {
        const user = setupUser();
        render(<Harness mode={mode} />);
        await openThroughTrigger(user);
        screen.getByTestId("elsewhere").focus();
        await act(async () => popup().hidePopover());
        await flushTasks(2);
        expect(screen.getByTestId("elsewhere")).toHaveFocus();
      });
    });

    describe("a library-driven close from inside the popup with transition", () => {
      // With `transition` the close commit unmounts the content (no hold), which drops focus on
      // <body> before `hidePopover()` runs; the platform then restores nothing.
      renderBoth("Close part", (mode) => {
        it.each([["pop"], ["none"]] as const)(
          'transition="%s": focus returns to the Trigger',
          async (transition) => {
            const user = setupUser();
            render(<Harness mode={mode} popup={{ transition }} />);
            await openThroughTrigger(user);
            screen.getByTestId("close").focus();
            await user.keyboard("{Enter}");
            await flushTasks(2);
            expect(isOpen()).toBe(false);
            expect(content()).toBeNull();
            expect(trigger()).toHaveFocus();
          },
        );
      });

      it("a controlled open={false} from a submit inside the popup", async () => {
        const user = setupUser();
        let setOpen!: (open: boolean) => void;
        render(
          <Harness
            mode="controlled"
            popup={{ transition: "pop" }}
            content={<input data-testid="field" />}
            outside={(set) => {
              setOpen = set;
              return null;
            }}
          />,
        );
        await openThroughTrigger(user);
        screen.getByTestId("field").focus();
        await act(async () => setOpen(false));
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(trigger()).toHaveFocus();
      });

      it("focus outside the popup at close time is left alone", async () => {
        const user = setupUser();
        let setOpen!: (open: boolean) => void;
        render(
          <Harness
            mode="controlled"
            popup={{ transition: "pop" }}
            outside={(set) => {
              setOpen = set;
              return null;
            }}
          />,
        );
        await openThroughTrigger(user);
        screen.getByTestId("elsewhere").focus();
        await act(async () => setOpen(false));
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(screen.getByTestId("elsewhere")).toHaveFocus();
      });

      it("keepMounted: focus returns to the Trigger as well", async () => {
        const user = setupUser();
        render(<Harness mode="uncontrolled" popup={{ transition: "pop", keepMounted: true }} />);
        await openThroughTrigger(user);
        screen.getByTestId("close").focus();
        await user.keyboard("{Enter}");
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(trigger()).toHaveFocus();
      });
    });

    it("JS-free mode: the same fallback applies", async () => {
      const user = setupUser();
      render(<Harness mode="static" />);
      await user.click(trigger());
      screen.getByTestId("close").focus();
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(trigger()).toHaveFocus();
    });

    it("without a Trigger the focused element inside is blurred", async () => {
      let setOpen!: (open: boolean) => void;
      render(
        <Harness
          mode="controlled"
          trigger={false}
          outside={(set) => {
            setOpen = set;
            return null;
          }}
        />,
      );
      await act(async () => setOpen(true));
      screen.getByTestId("close").focus();
      expect(screen.getByTestId("close")).toHaveFocus();
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(document.activeElement).toBe(document.body);
    });

    // The Popup inside a shown manual popover, opened by its Trigger, with focus on its Close.
    // Both popovers stay rendered once hidden (#272): otherwise jsdom 31's focus fixup, which runs
    // on its own 16 ms rendering timer, may move focus off the hidden Close before the `toggle`
    // task, and a row would depend on which timer comes first. Rendered, the Trigger stays
    // focusable, so a wrong `focus()` would show. A row that wants the fixup first runs it itself
    // (a `blur()` inside the `act` of the hides).
    async function openInsideOuterStack() {
      const user = setupUser();
      render(
        <div popover="manual" data-testid="outer">
          <Harness mode="static" />
        </div>,
      );
      // The closed popup stays displayed on purpose: its dev error (#284) is expected.
      silenceErrors();
      const style = document.createElement("style");
      style.textContent =
        '[data-testid="outer"], [data-testid="popup"] { display: block !important; }';
      document.head.append(style);
      onCleanup(() => style.remove());
      const outer = screen.getByTestId("outer");
      act(() => outer.showPopover());
      await user.click(trigger());
      const close = screen.getByTestId("close");
      close.focus();
      expect(close).toHaveFocus();
      return { outer, close };
    }

    it("a Trigger inside a hidden popover is not focused (the outer stack closed)", async () => {
      const { outer, close } = await openInsideOuterStack();
      const blur = vi.spyOn(HTMLElement.prototype, "blur");
      await act(async () => {
        outer.hidePopover();
        popup().hidePopover();
      });
      await flushTasks(2);
      expect(trigger()).not.toHaveFocus();
      // The library blurs the focused element instead.
      expect(blur.mock.contexts).toContain(close);
      expect(document.body).toHaveFocus();
    });

    it("a Trigger inside a hidden popover is not focused when focus fixup ran before the toggle (#272)", async () => {
      const { outer, close } = await openInsideOuterStack();
      await act(async () => {
        outer.hidePopover();
        popup().hidePopover();
        // The fixup's move, before the queued `toggle`.
        close.blur();
        expect(document.body).toHaveFocus();
      });
      const focus = vi.spyOn(HTMLElement.prototype, "focus");
      await flushTasks(2);
      // Focus was inside when the close began, but the Trigger is no target for the rule.
      expect(focus.mock.contexts).not.toContain(trigger());
      expect(trigger()).not.toHaveFocus();
      expect(document.body).toHaveFocus();
    });
  });
});

// #159: the popover element remounts between a hide's `beforetoggle` and its queued `toggle`
// (setting `transition` does, through the ViewTransition wrapper). The old element's `toggle`
// reaches no listener. A library hide (the echo) has nothing to report: the wait and the echo end
// with the old element. A fact was told at its `beforetoggle` (conventions 3.9.2.1, #295); the
// end of its hide is replayed a task later, where its `toggle` would have run, and the wait ends
// then.
describe("Popover: a remount during a hide (#159)", () => {
  const withTransition = { transition: { default: "none" } } as const;

  it("a dismissal: told at its beforetoggle, the hide ends a task later; the uncontrolled popup stays closed and opens again", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    const { rerender } = render(<Harness mode="uncontrolled" fact={fact} />);
    await openThroughTrigger(user);
    const first = popup();
    const show = vi.spyOn(HTMLElement.prototype, "showPopover");
    // One task: a script hide (`beforetoggle` now, `toggle` queued) and a render that remounts
    // the element before the `toggle` runs.
    first.hidePopover();
    rerender(<Harness mode="uncontrolled" fact={fact} popup={withTransition} />);
    expect(popup()).not.toBe(first);
    // Told at the `beforetoggle`; still waiting for the lost event: the new element is not shown.
    expect(isOpen()).toBe(false);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
    expect(fact.mock.calls[0]![1].event!.type).toBe("beforetoggle");
    await flushTasks(2);
    // The replay ends the hide and tells nothing again.
    expect(fact).toHaveBeenCalledTimes(1);
    expect(committedText()).toBe("false");
    expect(isOpen()).toBe(false);
    expect(content()).toBeNull();
    expect(show).not.toHaveBeenCalled();
    show.mockRestore();
    // A dismissal of the new element is reported once more (no echo left over).
    await openThroughTrigger(user);
    act(() => popup().hidePopover());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expect(committedText()).toBe("false");
    expect(fact).toHaveBeenCalledTimes(2);
  });

  it("a dismissal a controlled parent refuses: reported, then the new element re-opens", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    const { rerender } = render(<Harness mode="controlled" refuseClose fact={fact} />);
    await openThroughTrigger(user);
    const first = popup();
    first.hidePopover();
    rerender(<Harness mode="controlled" refuseClose fact={fact} popup={withTransition} />);
    expect(isOpen()).toBe(false);
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
    // The parent kept `open={true}`: the refused fact's re-open (conventions 3.9.4).
    expect(committedText()).toBe("true");
    expect(popup()).not.toBe(first);
    expect(isOpen()).toBe(true);
    expect(content()).not.toBeNull();
  });

  it("a dismissal, then the Popup unmounts before the replay: told once, at the beforetoggle", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    const { rerender } = render(<Harness mode="uncontrolled" fact={fact} />);
    await openThroughTrigger(user);
    popup().hidePopover();
    rerender(<Harness mode="uncontrolled" fact={fact} popup={withTransition} />);
    rerender(<></>);
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
  });

  it("a dismissal, then a Suspense hide before the replay: still reported, not stuck after the reveal", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    let resolve!: () => void;
    const pending = new Promise<void>((r) => {
      resolve = r;
    });
    function Suspend(): null {
      use(pending);
      return null;
    }
    const ui = (props: { popup?: typeof withTransition; suspend?: boolean }) => (
      <Harness
        mode="uncontrolled"
        suspense
        fact={fact}
        popup={props.popup}
        outside={props.suspend ? () => <Suspend /> : undefined}
      />
    );
    const { rerender } = render(ui({}));
    await openThroughTrigger(user);
    const first = popup();
    // One task: a script hide, a remount, then a sync update that suspends the boundary above the
    // Root (the Popup stays mounted, its element's ref detaches).
    first.hidePopover();
    rerender(ui({ popup: withTransition }));
    rerender(ui({ popup: withTransition, suspend: true }));
    expect(screen.getByTestId("fallback")).toBeInTheDocument();
    await flushTasks(2);
    // The replay ran while hidden: the fact is reported.
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
    await act(async () => resolve());
    await flushTasks(2);
    expect(screen.queryByTestId("fallback")).toBeNull();
    expect(popup()).not.toBe(first);
    expect(committedText()).toBe("false");
    expect(isOpen()).toBe(false);
    // Not stuck: the Trigger opens it.
    await openThroughTrigger(user);
    expect(content()).not.toBeNull();
  });

  it("a controlled close: the hold is released, and the popup re-opens and reports a dismissal", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    let setOpen!: (open: boolean) => void;
    const outside = (set: (open: boolean) => void) => {
      setOpen = set;
      return null;
    };
    const { rerender } = render(<Harness mode="controlled" outside={outside} fact={fact} />);
    await openThroughTrigger(user);
    const first = popup();
    // A controlled close: the close commit holds the content (no `transition`, design 4.4) and
    // its apply effect calls `hidePopover()` (the library echo).
    act(() => setOpen(false));
    expect(isOpen(first)).toBe(false);
    expect(content()).not.toBeNull();
    // Still the same task: the remount drops the old element (and its queued `toggle`).
    rerender(<Harness mode="controlled" outside={outside} fact={fact} popup={withTransition} />);
    await flushTasks(2);
    expect(popup()).not.toBe(first);
    expect(isOpen()).toBe(false);
    expect(committedText()).toBe("false");
    expect(content()).toBeNull();
    // A controlled open shows the new element.
    act(() => setOpen(true));
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    expect(content()).not.toBeNull();
    // Its dismissal is a fact, not the lost hide's echo.
    act(() => popup().hidePopover());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expect(committedText()).toBe("false");
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
  });

  it("the same element re-attached (an inline ref) keeps the wait: no re-show before the toggle", async () => {
    const user = setupUser();
    const fact = vi.fn<ActionFn>();
    const { rerender } = render(
      <Harness mode="uncontrolled" fact={fact} popup={{ ref: () => {} }} />,
    );
    await openThroughTrigger(user);
    const first = popup();
    const show = vi.spyOn(first, "showPopover");
    // One task: a script hide, then a render whose new inline ref detaches and re-attaches the
    // same element; that commit's apply sees committed `true` and a hidden popup.
    first.hidePopover();
    rerender(<Harness mode="uncontrolled" fact={fact} popup={{ ref: () => {} }} />);
    expect(popup()).toBe(first);
    expect(isOpen(first)).toBe(false);
    expect(show).not.toHaveBeenCalled();
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(committedText()).toBe("false");
    expect(isOpen(first)).toBe(false);
    expect(show).not.toHaveBeenCalled();
  });
});
