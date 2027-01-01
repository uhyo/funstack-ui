// HoverCard rows jsdom cannot observe (design/components/hover-card.md, "Checks for the
// implementation" in its CHANGELOG entry): the real Popover API and top layer, the implicit anchor,
// real hover with the delays, `:focus-visible` from real keys, Tab into the card through the real
// focus order, Escape against an enclosing modal `<dialog>` and a popover open inside the card,
// where a press leaves focus, and the `interestfor` flag in Chromium (elsewhere the JS path runs
// under it). Real input comes from Playwright (`userEvent` from `vitest/browser`, `mouse`). The
// card's updates land in timers outside any `act` scope, so the rows leave the act environment.
import { act, render, screen } from "@testing-library/react";
import { Activity, useState } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { mouse } from "../__tests__/browser-commands.js";
import {
  leaveActEnvironment,
  quietPeriod,
  unrelatedUpdateRows,
} from "../__tests__/browser-helpers.js";
import type { UnrelatedUpdateHarnessProps } from "../__tests__/browser-helpers.js";
import {
  pressFocusesButtons,
  supportsInterestFor,
  supportsPopoverHint,
} from "../__tests__/engine.js";
import { HoverCard } from "./index.js";
import type { HoverCardPopupProps, HoverCardRootProps, HoverCardTriggerProps } from "./index.js";
import { byKind } from "../__tests__/by-kind.js";

interface HarnessProps {
  root?: Omit<HoverCardRootProps, "children">;
  trigger?: Partial<HoverCardTriggerProps>;
  popup?: Partial<HoverCardPopupProps>;
  content?: ReactNode;
}

function Harness({ root, trigger, popup, content }: HarnessProps) {
  return (
    <div style={{ padding: 80, display: "flex", gap: 40, alignItems: "flex-start" }}>
      <button type="button">Before</button>
      <span>
        <HoverCard.Root {...root}>
          <HoverCard.Trigger
            href="#ada"
            onClick={(event) => event.preventDefault()}
            style={{ display: "inline-block", width: 100, height: 24 }}
            {...trigger}
          >
            @ada
          </HoverCard.Trigger>
          <HoverCard.Popup
            data-testid="popup"
            {...popup}
            style={{ margin: 0, padding: 8, border: 0, width: 160, ...popup?.style }}
          >
            {content ?? (
              <>
                <span>Ada Lovelace</span> <button type="button">Follow</button>
              </>
            )}
          </HoverCard.Popup>
        </HoverCard.Root>
      </span>
      <button type="button">After</button>
    </div>
  );
}

const trigger = () => screen.getByRole("link", { name: "@ada" });
const popup = () => screen.getByTestId("popup");
const isOpen = () => popup().matches(":popover-open");
const follow = () => screen.getByRole("button", { name: "Follow" });
const after = () => screen.getByRole("button", { name: "After" });
const before = () => screen.getByRole("button", { name: "Before" });

beforeEach(() => {
  leaveActEnvironment();
});

afterEach(async () => {
  // Park the real mouse away from any trigger so the next row starts un-hovered.
  await userEvent.unhover(document.body);
});

describe("HoverCard (browser)", () => {
  describe("JS path", () => {
    it("opens on hover after the default 600 ms, below the link in the top layer, focus untouched", async () => {
      render(<Harness />);
      before().focus();
      let enteredAt = Number.NaN;
      let openedAt = Number.NaN;
      trigger().addEventListener("pointerenter", () => (enteredAt = performance.now()));
      popup().addEventListener("beforetoggle", (event) => {
        if ((event as ToggleEvent).newState === "open") openedAt = performance.now();
      });
      await userEvent.hover(trigger());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      expect(openedAt - enteredAt).toBeGreaterThanOrEqual(590);
      expect(popup()).toBeVisible();
      expect(screen.getByText("Ada Lovelace")).toBeVisible();
      expect(before()).toHaveFocus();
      // side="bottom", align="center" against the implicit anchor (`showPopover({ source })`).
      const t = trigger().getBoundingClientRect();
      const p = popup().getBoundingClientRect();
      expect(Math.round(p.top)).toBe(Math.round(t.bottom));
      expect(Math.round(p.left + p.width / 2)).toBe(Math.round(t.left + t.width / 2));
      expect(popup()).toHaveAttribute("data-side", "bottom");
    });

    it("the pointer crosses into the card and it stays; leaving both closes it after closeDelay", async () => {
      render(<Harness root={{ delay: 50, closeDelay: 150 }} />);
      await userEvent.hover(trigger());
      await expect.poll(isOpen).toBe(true);
      await userEvent.hover(follow());
      await quietPeriod(300, "the card must stay while the pointer is on it");
      expect(isOpen()).toBe(true);
      await userEvent.hover(after());
      await expect.poll(isOpen).toBe(false);
      // `hidePopover()` clears `:popover-open` at once; the children unmount only after the
      // `toggle` task commits `false` and React renders, so a poll can land in between (#179).
      await expect.poll(() => screen.queryByText("Ada Lovelace")).toBeNull();
    });

    it("a hover shorter than the delay opens nothing", async () => {
      render(<Harness root={{ delay: 400 }} />);
      await userEvent.hover(trigger());
      await userEvent.hover(after());
      await quietPeriod(600, "a short hover must not open the card");
      expect(isOpen()).toBe(false);
    });

    it("keyboard focus opens it; Tab goes into the card, Tab out closes it", async () => {
      render(<Harness root={{ delay: 50, closeDelay: 100 }} />);
      before().focus();
      await userEvent.tab();
      expect(trigger()).toHaveFocus();
      expect(trigger().matches(":focus-visible")).toBe(true);
      await expect.poll(isOpen).toBe(true);
      expect(trigger()).toHaveFocus();
      await userEvent.tab();
      expect(follow()).toHaveFocus();
      await quietPeriod(250, "focus inside keeps the card open");
      expect(isOpen()).toBe(true);
      await userEvent.tab({ shift: true });
      expect(trigger()).toHaveFocus();
      await quietPeriod(250, "Shift+Tab back to the link keeps the card open");
      expect(isOpen()).toBe(true);
      await userEvent.tab();
      await userEvent.tab();
      expect(after()).toHaveFocus();
      await expect.poll(isOpen).toBe(false);
    });

    it("a press on the link cancels the open its hover started; the click's focus opens nothing", async () => {
      render(<Harness root={{ delay: 150 }} />);
      // The press moves the pointer onto the link (pointerenter starts the open timer) and
      // presses 20 ms later, before the delay.
      await mouse.pressOn(trigger());
      await quietPeriod(400, "a pressed link must not open the card");
      expect(isOpen()).toBe(false);
    });

    it("Escape with focus inside closes it, returns focus to the link and does not re-open", async () => {
      render(<Harness root={{ delay: 50, closeDelay: 100 }} />);
      before().focus();
      await userEvent.tab();
      await expect.poll(isOpen).toBe(true);
      await userEvent.tab();
      expect(follow()).toHaveFocus();
      await userEvent.keyboard("{Escape}");
      await expect.poll(isOpen).toBe(false);
      expect(trigger()).toHaveFocus();
      await quietPeriod(300, "the focus return is not interest");
      expect(isOpen()).toBe(false);
    });

    it("in a modal dialog, the first Escape closes only the card; the second the dialog", async () => {
      render(
        <dialog data-testid="dialog" ref={(el) => el?.showModal()}>
          <Harness root={{ delay: 50 }} />
        </dialog>,
      );
      const dialog = screen.getByTestId("dialog") as HTMLDialogElement;
      await userEvent.hover(trigger());
      await expect.poll(isOpen).toBe(true);
      trigger().focus();
      await userEvent.keyboard("{Escape}");
      await expect.poll(isOpen).toBe(false);
      expect(dialog.open).toBe(true);
      await userEvent.keyboard("{Escape}");
      await expect.poll(() => dialog.open).toBe(false);
    });

    it("Escape with a popover open inside the card closes that popover first", async () => {
      render(
        <Harness
          root={{ delay: 50, closeDelay: 10_000 }}
          content={
            <>
              <button type="button" popoverTarget="inner-menu">
                More
              </button>
              <div id="inner-menu" popover="auto" data-testid="inner">
                <button type="button">Mute</button>
              </div>
            </>
          }
        />,
      );
      await userEvent.hover(trigger());
      await expect.poll(isOpen).toBe(true);
      await userEvent.click(screen.getByRole("button", { name: "More" }));
      const inner = screen.getByTestId("inner");
      await expect.poll(() => inner.matches(":popover-open")).toBe(true);
      // A press inside the card (the button) did not close it.
      expect(isOpen()).toBe(true);
      await userEvent.keyboard("{Escape}");
      await expect.poll(() => inner.matches(":popover-open")).toBe(false);
      expect(isOpen()).toBe(true);
      await userEvent.keyboard("{Escape}");
      await expect.poll(isOpen).toBe(false);
    });

    it("a press outside closes it, and focus goes where the press landed", async () => {
      const focusesOnPress = await pressFocusesButtons();
      render(<Harness root={{ delay: 50, closeDelay: 10_000 }} />);
      await userEvent.hover(trigger());
      await expect.poll(isOpen).toBe(true);
      follow().focus();
      await mouse.pressOn(after(), {
        moveFirst: true,
        atPress: () => expect(isOpen()).toBe(false),
      });
      expect(isOpen()).toBe(false);
      expect(trigger()).not.toHaveFocus();
      if (focusesOnPress) expect(after()).toHaveFocus();
    });

    it("the pointer leaving a card that holds focus closes it; focus does not go to the link", async () => {
      render(<Harness root={{ delay: 50, closeDelay: 100 }} />);
      await userEvent.hover(trigger());
      await expect.poll(isOpen).toBe(true);
      await userEvent.click(follow());
      expect(isOpen()).toBe(true);
      await userEvent.hover(after());
      await expect.poll(isOpen).toBe(false);
      expect(trigger()).not.toHaveFocus();
      expect(popup().contains(document.activeElement)).toBe(false);
    });

    it("a press on the link closes it and nothing re-opens while the pointer stays", async () => {
      render(<Harness root={{ delay: 50, closeDelay: 10_000 }} />);
      await userEvent.hover(trigger());
      await expect.poll(isOpen).toBe(true);
      await mouse.pressOn(trigger(), {
        moveFirst: true,
        atPress: () => expect(isOpen()).toBe(false),
      });
      await quietPeriod(300, "no open until fresh interest");
      expect(isOpen()).toBe(false);
      await userEvent.hover(after());
      await userEvent.hover(trigger());
      await expect.poll(isOpen).toBe(true);
    });

    it("an autofocus descendant does not take focus on hover (the show is inert)", async () => {
      render(<Harness root={{ delay: 50 }} popup={{ keepMounted: true }} />);
      popup().querySelector("button")?.setAttribute("autofocus", "");
      before().focus();
      await userEvent.hover(trigger());
      await expect.poll(isOpen).toBe(true);
      expect(before()).toHaveFocus();
      expect(popup()).not.toHaveAttribute("inert");
    });

    it("a nested card: moving into the inner card keeps the outer one open", async () => {
      render(
        <Harness
          root={{ delay: 50, closeDelay: 150 }}
          content={
            <HoverCard.Root delay={50} closeDelay={150}>
              <HoverCard.Trigger href="#babbage" onClick={(event) => event.preventDefault()}>
                @babbage
              </HoverCard.Trigger>
              <HoverCard.Popup data-testid="inner" style={{ margin: 0, padding: 8, width: 120 }}>
                Charles Babbage
              </HoverCard.Popup>
            </HoverCard.Root>
          }
        />,
      );
      await userEvent.hover(trigger());
      await expect.poll(isOpen).toBe(true);
      await userEvent.hover(screen.getByRole("link", { name: "@babbage" }));
      const inner = screen.getByTestId("inner");
      await expect.poll(() => inner.matches(":popover-open")).toBe(true);
      await userEvent.hover(screen.getByText("Charles Babbage"));
      await quietPeriod(300, "the outer card must stay while the pointer is in the inner one");
      expect(isOpen()).toBe(true);
      expect(inner.matches(":popover-open")).toBe(true);
      await userEvent.hover(after());
      await expect.poll(isOpen).toBe(false);
    });

    it("experimental_hint renders a hint popover where the engine knows it, manual otherwise", async () => {
      render(<Harness root={{ delay: 50, closeDelay: 100 }} popup={{ experimental_hint: true }} />);
      expect((popup() as HTMLElement & { popover: string | null }).popover).toBe(
        supportsPopoverHint ? "hint" : "manual",
      );
      await userEvent.hover(trigger());
      await expect.poll(isOpen).toBe(true);
      await userEvent.hover(after());
      await expect.poll(isOpen).toBe(false);
    });
  });

  describe.runIf(!supportsInterestFor)(
    "experimental_interestFor without Interest Invokers (Firefox, WebKit)",
    () => {
      it("the attribute is written and ignored; the JS path opens and closes the card", async () => {
        render(
          <Harness
            root={{ delay: 50, closeDelay: 100 }}
            trigger={{ experimental_interestFor: true }}
          />,
        );
        expect(trigger()).toHaveAttribute("interestfor", popup().id);
        expect("interestForElement" in trigger()).toBe(false);
        await userEvent.hover(trigger());
        await expect.poll(isOpen).toBe(true);
        await userEvent.hover(after());
        await expect.poll(isOpen).toBe(false);
      });
    },
  );

  describe.runIf(supportsInterestFor)("experimental_interestFor (Chromium)", () => {
    it("the platform's interest opens the card through the library and lost interest closes it", async () => {
      const onFact = vi.fn();
      const openChangeAction = vi.fn();
      render(
        <Harness
          root={{
            delay: 100,
            closeDelay: 100,
            openChangeAction: byKind(openChangeAction, onFact),
          }}
          trigger={{ experimental_interestFor: true }}
        />,
      );
      const link = trigger() as HTMLAnchorElement & { interestForElement: Element | null };
      expect(link.interestForElement).toBe(popup());
      await userEvent.hover(link);
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      expect(openChangeAction).toHaveBeenCalledTimes(1);
      expect(openChangeAction.mock.calls[0]?.[1].event.type).toBe("beforetoggle");
      await userEvent.hover(after());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(false);
      await expect.poll(() => onFact.mock.calls.length).toBe(1);
      expect(onFact.mock.calls[0]?.[1].event.type).toBe("loseinterest");
      expect(onFact.mock.calls[0]?.[1].reason).toBe("dismiss");
    });

    it("a press on the link closes the card and the platform's renewed interest opens nothing", async () => {
      const openChangeAction = vi.fn();
      render(
        <Harness
          root={{ delay: 100, closeDelay: 100, openChangeAction }}
          trigger={{ experimental_interestFor: true }}
        />,
      );
      await userEvent.hover(trigger());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      await mouse.pressOn(trigger(), {
        moveFirst: true,
        atPress: () => expect(isOpen()).toBe(false),
      });
      await quietPeriod(400, "no open until fresh interest");
      expect(isOpen()).toBe(false);
      // The open, then the press's dismissal, told to the only callback.
      expect(openChangeAction.mock.calls.map(([next]) => next)).toEqual([true, false]);
    });

    it("Escape with focus inside returns focus to the link; its interest does not re-open the card", async () => {
      const openChangeAction = vi.fn();
      render(
        <Harness
          root={{ delay: 100, closeDelay: 100, openChangeAction }}
          trigger={{ experimental_interestFor: true }}
        />,
      );
      before().focus();
      await userEvent.tab();
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      await userEvent.tab();
      expect(follow()).toHaveFocus();
      await userEvent.keyboard("{Escape}");
      await expect.poll(isOpen).toBe(false);
      expect(trigger()).toHaveFocus();
      await quietPeriod(400, "the focus return's interest must not re-open the card");
      expect(isOpen()).toBe(false);
      // The Escape is told once (conventions 3.9.1): neither the focus return nor a `loseinterest`
      // before the toggle adds a call.
      expect(openChangeAction.mock.calls.map(([next]) => next)).toEqual([true, false]);
    });

    it("both flags: Tab in, the pointer crosses the card and leaves; focus is not returned to the link and the card stays closed", async () => {
      render(
        <Harness
          root={{ delay: 100, closeDelay: 100 }}
          trigger={{ experimental_interestFor: true }}
          popup={{ experimental_hint: true }}
        />,
      );
      before().focus();
      await userEvent.tab();
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      await userEvent.tab();
      expect(follow()).toHaveFocus();
      await userEvent.hover(follow());
      await userEvent.hover(after());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(false);
      expect(trigger()).not.toHaveFocus();
      expect(popup().contains(document.activeElement)).toBe(false);
      await quietPeriod(600, "a focus restore to the link would grant interest and re-open it");
      expect(isOpen()).toBe(false);
      expect(trigger()).not.toHaveFocus();
    });

    // #271: an inline callback ref detaches and re-attaches the Popup's element at every render;
    // the interest invoker must survive that.
    it("an inline ref on the Popup and a re-render while shown: lost interest still closes it", async () => {
      const onFact = vi.fn();
      const props = (label: string) => ({
        root: { delay: 100, closeDelay: 100, openChangeAction: byKind(undefined, onFact) },
        trigger: { experimental_interestFor: true },
        popup: { ref: (_element: HTMLElement | null) => {} },
        content: <span>{label}</span>,
      });
      const { rerender } = render(<Harness {...props("first")} />);
      await userEvent.hover(trigger());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      rerender(<Harness {...props("second")} />);
      expect(isOpen()).toBe(true);
      await userEvent.hover(after());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(false);
      await expect.poll(() => onFact.mock.calls.length).toBe(1);
      expect(onFact.mock.calls[0]?.[1].event.type).toBe("loseinterest");
    });

    // #274: the Trigger keeps `interestfor` through a detach of the same element. Removing it
    // while the link has interest leaves the link unable to gain interest again in Chromium
    // (#273), so a re-attach that removed and re-wrote it left the card open after the pointer
    // left, and the link dead.
    it("an inline ref on the Trigger and a re-render while shown: lost interest closes it, and interest opens it again", async () => {
      const onFact = vi.fn();
      const props = (label: string) => ({
        root: { delay: 100, closeDelay: 100, openChangeAction: byKind(undefined, onFact) },
        trigger: {
          experimental_interestFor: true,
          ref: (_element: HTMLElement | null) => {},
        },
        content: <span>{label}</span>,
      });
      const { rerender } = render(<Harness {...props("first")} />);
      await userEvent.hover(trigger());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      const attribute = trigger().getAttribute("interestfor");
      const attributeWrites: string[] = [];
      const observer = new MutationObserver((records) => {
        for (const record of records) attributeWrites.push(String(record.oldValue));
      });
      observer.observe(trigger(), { attributeFilter: ["interestfor"], attributeOldValue: true });
      rerender(<Harness {...props("second")} />);
      for (const record of observer.takeRecords()) attributeWrites.push(String(record.oldValue));
      observer.disconnect();
      // Not even re-set to the same value: any write ends the link's interest in Chromium (#273).
      expect(attributeWrites).toEqual([]);
      expect(trigger()).toHaveAttribute("interestfor", attribute!);
      expect(isOpen()).toBe(true);
      await userEvent.hover(after());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(false);
      await expect.poll(() => onFact.mock.calls.length).toBe(1);
      expect(onFact.mock.calls[0]?.[1].event.type).toBe("loseinterest");
      await userEvent.hover(trigger());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
    });

    /** `children` inside an `<Activity>` switched through the returned `setMode`. */
    function boundary() {
      const control = { setMode: (_mode: "visible" | "hidden") => {} };
      function Boundary({ children }: { children: ReactNode }) {
        const [mode, setMode] = useState<"visible" | "hidden">("visible");
        control.setMode = setMode;
        // Somewhere for the pointer to rest outside the boundary (above it, so it does not move
        // into the link's place while the boundary is hidden).
        return (
          <>
            <button type="button" data-testid="away">
              Away
            </button>
            <Activity mode={mode}>{children}</Activity>
          </>
        );
      }
      return { Boundary, setMode: (mode: "visible" | "hidden") => control.setMode(mode) };
    }

    // #274: an `<Activity>` that hides the Trigger while the link has interest leaves its
    // `interestfor` alone; the card closes with the boundary (#263) and the link works after the
    // reveal.
    it("an <Activity> hides the Trigger while the link has interest: after the reveal, interest opens the card again", async () => {
      const onFact = vi.fn();
      const { Boundary, setMode } = boundary();
      render(
        <Boundary>
          <Harness
            root={{
              delay: 100,
              closeDelay: 100,
              openChangeAction: byKind(undefined, onFact),
            }}
            trigger={{ experimental_interestFor: true }}
          />
        </Boundary>,
      );
      await userEvent.hover(trigger());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      // Held: hidden, the link is out of the accessibility tree.
      const link = trigger();
      const observer = new MutationObserver(() => {});
      observer.observe(link, { attributeFilter: ["interestfor"] });
      await act(async () => setMode("hidden"));
      expect(link).toHaveAttribute("interestfor", popup().id);
      await expect.poll(() => onFact.mock.calls.length).toBe(1);
      expect(isOpen()).toBe(false);
      // The pointer leaves first: a link revealed under the pointer may gain interest at once.
      await userEvent.hover(screen.getByTestId("away"));
      await act(async () => setMode("visible"));
      expect(observer.takeRecords()).toEqual([]);
      observer.disconnect();
      await quietPeriod(200, "closed when its surroundings come back");
      expect(isOpen()).toBe(false);
      await userEvent.hover(trigger());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      await userEvent.hover(after());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(false);
    });

    // #269 (L2 of its review): a controlled card whose parent refuses the close when what is
    // around it hides comes back still an interest open, so lost interest closes it. The link is
    // inside the boundary too: its `interestfor` stays through the hide (#274).
    it("refused close when its boundary hides: shown again, lost interest closes it", async () => {
      const onFact = vi.fn();
      const { Boundary, setMode } = boundary();
      let refusals = 1;
      function Controlled() {
        const [open, setOpen] = useState(false);
        return (
          <Harness
            root={{
              delay: 100,
              closeDelay: 100,
              open,

              openChangeAction: byKind(
                (next: boolean) => setOpen(next),
                (next: boolean, details: unknown) => {
                  onFact(next, details);
                  if (refusals-- <= 0) setOpen(next);
                },
              ),
            }}
            trigger={{ experimental_interestFor: true }}
          />
        );
      }
      render(
        <Boundary>
          <Controlled />
        </Boundary>,
      );
      await userEvent.hover(trigger());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      await act(async () => setMode("hidden"));
      await expect.poll(() => onFact.mock.calls.length).toBe(1);
      expect(onFact.mock.calls[0]?.[1]).toMatchObject({ reason: "dismiss" });
      // The pointer leaves first: a link revealed under the pointer may gain interest at once.
      await userEvent.hover(screen.getByTestId("away"));
      await act(async () => setMode("visible"));
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      onFact.mockClear();
      // Chromium ended the link's interest inside the hide: interest again, then lose it.
      await userEvent.hover(trigger());
      await quietPeriod(300, "interest regained; the card stays");
      expect(isOpen()).toBe(true);
      await userEvent.hover(after());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(false);
      await expect.poll(() => onFact.mock.calls.length).toBe(1);
      expect(onFact.mock.calls[0]?.[1].event.type).toBe("loseinterest");
    });

    it("disabled removes interestfor and closes a shown card", async () => {
      const flags = { trigger: { experimental_interestFor: true } };
      const { rerender } = render(<Harness root={{ delay: 50, closeDelay: 10_000 }} {...flags} />);
      await userEvent.hover(trigger());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      rerender(<Harness root={{ delay: 50, closeDelay: 10_000, disabled: true }} {...flags} />);
      expect(trigger()).not.toHaveAttribute("interestfor");
      await expect.poll(isOpen).toBe(false);
    });

    // Degraded, by a Chromium bug (#273): `disabled` removes `interestfor` (design 2.3), and
    // removing it while the link has interest leaves the link unable to gain interest again. So
    // after `disabled` goes back to false the attribute is back but the pointer (the only input
    // driven here) opens nothing. When this row fails, Chromium fixed it: drop the row and #273's note.
    it("disabled true then false while the link has interest: the link gains no interest again (Chromium bug #273)", async () => {
      const onFact = vi.fn();
      const openChangeAction = vi.fn();
      const root = {
        delay: 50,
        closeDelay: 50,
        openChangeAction: byKind(openChangeAction, onFact),
      };
      const flags = { trigger: { experimental_interestFor: true } };
      const { rerender } = render(<Harness root={root} {...flags} />);
      await userEvent.hover(trigger());
      await expect.poll(isOpen, { timeout: 3000 }).toBe(true);
      rerender(<Harness root={{ ...root, disabled: true }} {...flags} />);
      await expect.poll(isOpen).toBe(false);
      rerender(<Harness root={root} {...flags} />);
      // The browser project runs outside the act environment: the end of the hide (its `toggle`)
      // schedules a render that this rerender joins, so its commit can land a task later (#295).
      await expect.poll(() => trigger().getAttribute("interestfor")).toBe(popup().id);
      await userEvent.hover(after());
      await userEvent.hover(trigger());
      await quietPeriod(600, "a working link would open the card");
      expect(isOpen()).toBe(false);
      expect(openChangeAction).toHaveBeenCalledTimes(1);
    });
  });
});

/** The unrelated-update rows' harness (testing.md 10.1, #242). */
function UnrelatedHarness({ transition, inside, shown }: UnrelatedUpdateHarnessProps) {
  const root =
    shown === undefined
      ? { defaultOpen: false, delay: 20, closeDelay: 10_000 }
      : {
          open: shown,
          openChangeAction: () => {},
        };
  return <Harness root={root} popup={{ transition }} content={inside} />;
}

/** Opens by hovering the Trigger (the library's open after `delay`). */
async function openVtCard(): Promise<void> {
  await userEvent.hover(trigger());
  await expect.poll(isOpen).toBe(true);
}

describe("HoverCard unrelated updates", () => {
  afterEach(async () => {
    // Park the pointer away from the card so the next row starts from rest.
    await mouse.move(0, 0);
  });

  unrelatedUpdateRows("HoverCard.Popup", {
    Harness: UnrelatedHarness,
    rests: [{ name: "closed and mounted" }, { name: "open", reach: openVtCard }],
    show: openVtCard,
    dispatch: { name: "the hover open", run: openVtCard },
    isShown: isOpen,
    kind: "fsui-hover-card-open",
    contrast: "inside",
  });
});
