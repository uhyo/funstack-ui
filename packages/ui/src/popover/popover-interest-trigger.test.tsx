// Popover.experimental_InterestTrigger (jsdom; design/components/popover.md 2.9, #283): the
// attribute's lifecycle (#274's rules, shared with HoverCard.Trigger), the interest open and lost
// interest through the part (Chromium's events emulated by `__tests__/interest-shim.ts`), the
// pending and rejected open, the anchor, and the click that does nothing. The real platform
// behaviour (Chromium) and the inert fallback (Firefox, WebKit) are in popover.browser.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { dispatchLoseInterest, gainInterest } from "../__tests__/interest-shim.js";
import { popoverSource } from "../__tests__/popover-shim.js";
import {
  deferred,
  expectNotPending,
  expectPending,
  flushTasks,
  setupUser,
  silenceErrors,
  errorProbe,
  ErrorWatch,
  expectReported,
} from "../__tests__/helpers.js";
import { Popover } from "./index.js";
import type { PopoverInterestTriggerProps, PopoverOpenChangeDetails } from "./index.js";
import { byKind } from "../__tests__/by-kind.js";

type Action = (next: boolean, details: PopoverOpenChangeDetails) => unknown;

const interestTrigger = () => screen.getByTestId("interest");
const popup = () => screen.getByTestId("popup");
const isOpen = () => popup().matches(":popover-open");

function Ui({
  action,
  fact,
  library = true,
  withTrigger = false,
  part,
  children,
}: {
  action?: Action;
  fact?: Action;
  library?: boolean;
  withTrigger?: boolean;
  part?: Partial<PopoverInterestTriggerProps>;
  children?: ReactNode;
}) {
  const rootProps = library ? { openChangeAction: byKind(action ?? (() => {}), fact) } : {};
  return (
    <Popover.Root {...rootProps}>
      {withTrigger && <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>}
      <Popover.experimental_InterestTrigger data-testid="interest" {...part}>
        @ada
      </Popover.experimental_InterestTrigger>
      <Popover.Popup data-testid="popup" aria-label="Ada">
        {children ?? <span>Ada Lovelace</span>}
      </Popover.Popup>
    </Popover.Root>
  );
}

describe("Popover.experimental_InterestTrigger", () => {
  describe("markup", () => {
    it.each([true, false])(
      "server HTML has no interestfor; the client writes it (library mode %s)",
      (library) => {
        const html = renderToString(<Ui library={library} />);
        expect(html).not.toContain("interestfor");
        expect(html).not.toMatch(/popovertarget/i);
        expect(html).toContain('type="button"');
        render(<Ui library={library} />);
        expect(interestTrigger()).toHaveAttribute("interestfor", popup().id);
        expect(interestTrigger()).not.toHaveAttribute("popovertarget");
        expect(interestTrigger()).not.toHaveAttribute("commandfor");
        expect(interestTrigger()).not.toHaveAttribute("aria-expanded");
      },
    );

    it("a render element's own interestfor, popoverTarget and command are not rendered", () => {
      render(
        <Ui
          part={{
            render: (
              <button
                interestfor="elsewhere"
                popoverTarget="elsewhere"
                commandfor="elsewhere"
                command="show-popover"
              />
            ),
          }}
        />,
      );
      expect(interestTrigger()).toHaveAttribute("interestfor", popup().id);
      expect(interestTrigger()).not.toHaveAttribute("popovertarget");
      expect(interestTrigger()).not.toHaveAttribute("commandfor");
      expect(interestTrigger()).not.toHaveAttribute("command");
    });

    it("renders a link with render={<a href />}, with no type", () => {
      render(<Ui part={{ render: <a href="#ada" /> }} />);
      expect(interestTrigger().localName).toBe("a");
      expect(interestTrigger()).not.toHaveAttribute("type");
      expect(interestTrigger()).toHaveAttribute("interestfor", popup().id);
    });

    it("warns in development for an element interestfor does not apply to", () => {
      const error = silenceErrors();
      render(<Ui part={{ render: <span tabIndex={0} /> }} />);
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining("Popover.experimental_InterestTrigger: rendered a <span>"),
      );
      error.mockClear();
      render(<Ui part={{ render: <a /> }} />);
      expect(error).toHaveBeenCalledWith(expect.stringContaining("rendered a <a> without href"));
    });

    it("throws outside a Popover.Root", () => {
      silenceErrors();
      expect(() =>
        render(<Popover.experimental_InterestTrigger>x</Popover.experimental_InterestTrigger>),
      ).toThrow("Popover.experimental_InterestTrigger must be rendered inside a Popover.Root.");
    });
  });

  // #274: the attribute is written only when its value differs, kept through a detach of the
  // same element, and removed only from an element the library wrote it on.
  describe("attribute lifecycle (#274)", () => {
    it("an inline ref re-attaching the element at every render never re-writes the attribute", () => {
      const writes: string[] = [];
      function Rerendering() {
        const [count, setCount] = useState(0);
        return (
          <>
            <button data-testid="bump" onClick={() => setCount((c) => c + 1)}>
              {count}
            </button>
            <Ui
              part={{
                ref: (element: HTMLButtonElement | null) => {
                  if (element === null || writes.includes("spy")) return;
                  writes.push("spy");
                  const set = element.setAttribute.bind(element);
                  element.setAttribute = (name: string, value: string) => {
                    writes.push(name);
                    set(name, value);
                  };
                },
              }}
            />
          </>
        );
      }
      render(<Rerendering />);
      expect(interestTrigger()).toHaveAttribute("interestfor", popup().id);
      writes.length = 0;
      for (let i = 0; i < 3; i++) act(() => screen.getByTestId("bump").click());
      expect(writes).not.toContain("interestfor");
      expect(interestTrigger()).toHaveAttribute("interestfor", popup().id);
    });

    it("a different element takes the attribute; the old one loses only the library's", () => {
      const { rerender } = render(<Ui part={{ render: <button data-kind="a" /> }} />);
      const first = interestTrigger();
      expect(first).toHaveAttribute("interestfor", popup().id);
      rerender(<Ui part={{ render: <a href="#ada" data-kind="b" /> }} />);
      const second = interestTrigger();
      expect(second).not.toBe(first);
      expect(second).toHaveAttribute("interestfor", popup().id);
      expect(first).not.toHaveAttribute("interestfor");
    });

    it("several InterestTriggers may name one Popup", () => {
      render(
        <Popover.Root openChangeAction={() => {}}>
          <Popover.experimental_InterestTrigger data-testid="one">
            a
          </Popover.experimental_InterestTrigger>
          <Popover.experimental_InterestTrigger data-testid="two">
            b
          </Popover.experimental_InterestTrigger>
          <Popover.Popup data-testid="popup" aria-label="p" />
        </Popover.Root>,
      );
      expect(screen.getByTestId("one")).toHaveAttribute("interestfor", popup().id);
      expect(screen.getByTestId("two")).toHaveAttribute("interestfor", popup().id);
    });
  });

  describe("interest (library mode)", () => {
    it("interest opens through openChangeAction, anchored to the part; lost interest is a dismiss fact", async () => {
      const action = vi.fn<Action>();
      const fact = vi.fn<Action>();
      render(<Ui action={action} fact={fact} withTrigger />);
      await act(async () => gainInterest(popup(), interestTrigger()));
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toBe(true);
      expect(action.mock.calls[0]![1].reason).toBe("activate");
      expect(action.mock.calls[0]![1].event!.type).toBe("beforetoggle");
      // Anchored to the element with interest, not to the Trigger (2.9).
      expect(popoverSource(popup())).toBe(interestTrigger());
      expect(interestTrigger()).toHaveAttribute("data-open", "");

      act(() => {
        dispatchLoseInterest(popup(), interestTrigger());
      });
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![0]).toBe(false);
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
      expect(fact.mock.calls[0]![1].event!.type).toBe("loseinterest");
      expect(interestTrigger()).not.toHaveAttribute("data-open");
    });

    it("a later Trigger open is anchored to the Trigger again", async () => {
      const user = setupUser();
      render(<Ui withTrigger />);
      await act(async () => gainInterest(popup(), interestTrigger()));
      await flushTasks(2);
      act(() => {
        dispatchLoseInterest(popup(), interestTrigger());
      });
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      await user.click(screen.getByTestId("trigger"));
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(popoverSource(popup())).toBe(screen.getByTestId("trigger"));
    });

    it("a click does nothing to the popup", async () => {
      const user = setupUser();
      const action = vi.fn<Action>();
      const onClick = vi.fn();
      render(<Ui action={action} part={{ onClick }} />);
      await user.click(interestTrigger());
      await flushTasks(2);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(action).not.toHaveBeenCalled();
      expect(isOpen()).toBe(false);
    });

    it("a pending open: data-pending and optimistic data-open; lost interest cancels it", async () => {
      const opening = deferred();
      const action = vi.fn<Action>((next) => (next ? opening.promise : undefined));
      render(<Ui action={action} />);
      await act(async () => gainInterest(popup(), interestTrigger()));
      expect(isOpen()).toBe(false);
      expectPending(interestTrigger());
      expect(interestTrigger()).toHaveAttribute("data-open", "");
      await act(async () => {
        dispatchLoseInterest(popup(), interestTrigger());
      });
      expect(interestTrigger()).not.toHaveAttribute("data-open");
      await act(async () => opening.resolve());
      await flushTasks(3);
      expect(action).toHaveBeenCalledTimes(2);
      expect(action.mock.calls[1]![0]).toBe(false);
      expect(action.mock.calls[1]![1].reason).toBe("dismiss");
      expect(isOpen()).toBe(false);
      expectNotPending(interestTrigger());
      expect(interestTrigger()).not.toHaveAttribute("data-open");
    });

    it("content that suspends holds the open until it resolves", async () => {
      let resolve!: () => void;
      const promise = new Promise<void>((r) => (resolve = r));
      let done = false;
      void promise.then(() => (done = true));
      function Slow() {
        if (!done) throw promise;
        return <span data-testid="loaded">loaded</span>;
      }
      render(
        <Ui>
          <Slow />
        </Ui>,
      );
      await act(async () => gainInterest(popup(), interestTrigger()));
      expect(isOpen()).toBe(false);
      expectPending(interestTrigger());
      await act(async () => resolve());
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      expect(screen.getByTestId("loaded")).toBeInTheDocument();
      expectNotPending(interestTrigger());
    });

    it("a rejected open is reported and the popup never shows", async () => {
      const opening = deferred();
      const errors = errorProbe();
      render(
        <ErrorWatch probe={errors}>
          <Ui action={() => opening.promise} />
        </ErrorWatch>,
      );
      await act(async () => gainInterest(popup(), interestTrigger()));
      expect(interestTrigger()).toHaveAttribute("data-open", "");
      await act(async () => opening.reject(new Error("nope")));
      expectReported(errors, expect.objectContaining({ message: "nope" }));
      expect(interestTrigger()).not.toHaveAttribute("data-open");
      expectNotPending(interestTrigger());
      expect(isOpen()).toBe(false);
    });
  });
});
