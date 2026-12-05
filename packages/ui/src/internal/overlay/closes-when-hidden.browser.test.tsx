// #263 (conventions 3.9.16, "Which popups come back"): a popup that focus or interest holds open
// closes, as a fact, when what is around it hides; one that stays open until it is dismissed
// steps out and comes back. The rows here are the interest cases the container and boundary
// matrices cannot drive with `defaultOpen`: a Popover whose current open is an interest open
// (the flag is read when the step out is asked, not at render; a refused close keeps it, #269),
// a HoverCard hidden while its close delay runs (one report), and a Tooltip inside a container
// the library hides by state while the pointer rests on its Trigger (hidden by its own rules;
// the library adds nothing).
import { act, render, screen } from "@testing-library/react";
import { Activity, useState } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { centre, mouse } from "../../__tests__/browser-commands.js";
import { flushFor, settle } from "../../__tests__/browser-helpers.js";
import { supportsInterestFor } from "../../__tests__/engine.js";
import { Collapsible } from "../../collapsible/index.js";
import { HoverCard } from "../../hover-card/index.js";
import { Popover } from "../../popover/index.js";
import { Tooltip } from "../../tooltip/index.js";

type OnOpenChange = (open: boolean, details: { reason: string; event?: Event }) => void;

const byId = (id: string) => screen.getByTestId(id);
const shown = (id: string) => screen.queryByTestId(id)?.matches(":popover-open") ?? false;

const control = { setMode: (_mode: "visible" | "hidden") => {} };

/** `children` inside a consumer `<Activity>` switched through `control.setMode`. */
function Hider({ before, children }: { before?: ReactNode; children: ReactNode }) {
  const [mode, setMode] = useState<"visible" | "hidden">("visible");
  control.setMode = setMode;
  return (
    <div style={{ padding: 60 }}>
      {before}
      <button type="button" data-testid="outside" style={{ margin: 160 }}>
        Outside
      </button>
      <Activity mode={mode}>
        <div>{children}</div>
      </Activity>
    </div>
  );
}

afterEach(async () => {
  await userEvent.unhover(document.body);
});

describe("a Popover: the kind of its current open decides (#263)", () => {
  function setUp(onOpenChange: OnOpenChange) {
    render(
      <Hider
        before={
          <button type="button" data-testid="interest" style={{ display: "block" }}>
            Preview
          </button>
        }
      >
        <Popover.Root onOpenChange={onOpenChange}>
          <Popover.Trigger data-testid="trigger">Dates</Popover.Trigger>
          <Popover.Popup data-testid="popup">
            <Popover.Title>Dates</Popover.Title>
          </Popover.Popup>
        </Popover.Root>
      </Hider>,
    );
    const button = byId("interest");
    button.setAttribute("interestfor", byId("popup").id);
    button.style.setProperty("interest-delay", "0s");
  }

  it.runIf(supportsInterestFor)(
    "opened by interest: closes when its boundary hides, one dismissal, closed at the reveal",
    async () => {
      const onOpenChange = vi.fn<OnOpenChange>();
      setUp(onOpenChange);
      await userEvent.hover(byId("interest"));
      await settle(() => expect(shown("popup")).toBe(true));
      // The pointer stays on the interest button (outside the boundary) through the hide.
      await act(async () => control.setMode("hidden"));
      await settle(() => expect(onOpenChange).toHaveBeenCalledTimes(1));
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "dismiss" }),
      );
      expect(shown("popup")).toBe(false);
      await act(async () => control.setMode("visible"));
      await flushFor(100);
      expect(shown("popup")).toBe(false);
      expect(byId("trigger")).not.toHaveAttribute("data-open");
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    },
  );

  it("opened by its Trigger after an interest open closed with a boundary: steps out and comes back", async () => {
    // The flag belongs to the open, not to the Popover: a later click open is not an interest
    // open, whatever ended the last one. (Without Interest Invokers only the click part runs.)
    const onOpenChange = vi.fn<OnOpenChange>();
    setUp(onOpenChange);
    if (supportsInterestFor) {
      await userEvent.hover(byId("interest"));
      await settle(() => expect(shown("popup")).toBe(true));
      await act(async () => control.setMode("hidden"));
      await settle(() => expect(onOpenChange).toHaveBeenCalledTimes(1));
      await act(async () => control.setMode("visible"));
      await flushFor(50);
      await userEvent.unhover(byId("interest"));
    }
    const calls = onOpenChange.mock.calls.length;
    await act(async () => byId("trigger").click());
    await settle(() => expect(shown("popup")).toBe(true));
    byId("outside").focus();
    await act(async () => control.setMode("hidden"));
    await flushFor(50);
    expect(shown("popup")).toBe(false);
    expect(byId("trigger")).toHaveAttribute("data-open");
    await act(async () => control.setMode("visible"));
    await settle(() => expect(shown("popup")).toBe(true));
    await flushFor(50);
    expect(onOpenChange).toHaveBeenCalledTimes(calls);
  });
});

/** `children` inside a controlled `Collapsible.Panel` switched through `control.setMode`. */
function PanelHider({ before, children }: { before?: ReactNode; children: ReactNode }) {
  const [mode, setMode] = useState<"visible" | "hidden">("visible");
  control.setMode = setMode;
  return (
    <div style={{ padding: 60 }}>
      {before}
      <button type="button" data-testid="outside" style={{ margin: 160 }}>
        Outside
      </button>
      <Collapsible.Root
        open={mode === "visible"}
        openChangeAction={(open) => setMode(open ? "visible" : "hidden")}
      >
        <Collapsible.Panel>{children}</Collapsible.Panel>
      </Collapsible.Root>
    </div>
  );
}

// The refused close leaves the interest open as it was: shown again with its surroundings, it is
// still an interest open (popover.md 2.5 "Closes when hidden"). A boundary hides the popup with
// its listeners detached (the hide's `toggle` unheard); a panel with them attached (heard as the
// library's echo).
describe.each([
  { where: "a boundary", Around: Hider },
  { where: "a panel", Around: PanelHider },
])(
  "a controlled Popover opened by interest in $where, whose parent refuses the close (#269)",
  ({ Around }) => {
    function setUp(onOpenChange: OnOpenChange, refuse: () => boolean) {
      function Controlled() {
        const [open, setOpen] = useState(false);
        return (
          <Popover.Root
            open={open}
            openChangeAction={(next) => setOpen(next)}
            onOpenChange={(next, details) => {
              onOpenChange(next, details);
              if (!refuse()) setOpen(next);
            }}
          >
            <Popover.Trigger data-testid="trigger">Dates</Popover.Trigger>
            <Popover.Popup data-testid="popup">
              <Popover.Title>Dates</Popover.Title>
            </Popover.Popup>
          </Popover.Root>
        );
      }
      render(
        <Around
          before={
            <button type="button" data-testid="interest" style={{ display: "block" }}>
              Preview
            </button>
          }
        >
          <Controlled />
        </Around>,
      );
      const button = byId("interest");
      button.setAttribute("interestfor", byId("popup").id);
      button.style.setProperty("interest-delay", "0s");
    }

    /** Opens by interest, hides the surroundings (refused), shows them: the popup is back. */
    async function refusedRoundTrip(onOpenChange: ReturnType<typeof vi.fn<OnOpenChange>>) {
      await userEvent.hover(byId("interest"));
      await settle(() => expect(shown("popup")).toBe(true));
      // The pointer stays on the interest button (outside the surroundings) through the hide.
      await act(async () => control.setMode("hidden"));
      await settle(() => expect(onOpenChange).toHaveBeenCalledTimes(1));
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "dismiss" }),
      );
      expect(shown("popup")).toBe(false);
      await act(async () => control.setMode("visible"));
      await settle(() => expect(shown("popup")).toBe(true));
      expect(byId("trigger")).toHaveAttribute("data-open");
      onOpenChange.mockClear();
    }

    it.runIf(supportsInterestFor)(
      "shown again: losing interest hides it, one dismissal",
      async () => {
        const onOpenChange = vi.fn<OnOpenChange>();
        let refusals = 1;
        setUp(onOpenChange, () => refusals-- > 0);
        await refusedRoundTrip(onOpenChange);
        // Chromium ends the button's interest inside the hide (its `loseinterest` fires there),
        // so the pointer resting on it holds no interest now: it gains interest again by coming
        // back, and losing that hides the popup.
        await userEvent.hover(byId("outside"));
        await userEvent.hover(byId("interest"));
        await flushFor(50);
        expect(shown("popup")).toBe(true);
        await userEvent.hover(byId("outside"));
        await settle(() => expect(shown("popup")).toBe(false));
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "dismiss" }),
        );
        expect(onOpenChange.mock.calls[0]![1].event?.type).toBe("loseinterest");
        expect(byId("trigger")).not.toHaveAttribute("data-open");
      },
    );

    it.runIf(supportsInterestFor)(
      "shown again: the next hide of its surroundings closes it, still closed when they come back",
      async () => {
        const onOpenChange = vi.fn<OnOpenChange>();
        let refusals = 1;
        setUp(onOpenChange, () => refusals-- > 0);
        await refusedRoundTrip(onOpenChange);
        await act(async () => control.setMode("hidden"));
        await settle(() => expect(onOpenChange).toHaveBeenCalledTimes(1));
        expect(onOpenChange).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "dismiss" }),
        );
        expect(shown("popup")).toBe(false);
        await act(async () => control.setMode("visible"));
        await flushFor(100);
        expect(shown("popup")).toBe(false);
        expect(byId("trigger")).not.toHaveAttribute("data-open");
        expect(onOpenChange).toHaveBeenCalledTimes(1);
      },
    );

    // Without Interest Invokers only the Trigger half runs: a Trigger open steps out and comes back.
    it("an accepted close ends the interest open (Chromium); a Trigger open after it steps out and comes back", async () => {
      const onOpenChange = vi.fn<OnOpenChange>();
      let refusals = 1;
      setUp(onOpenChange, () => refusals-- > 0);
      if (supportsInterestFor) {
        await refusedRoundTrip(onOpenChange);
        // Accepted this time.
        await act(async () => control.setMode("hidden"));
        await settle(() => expect(onOpenChange).toHaveBeenCalledTimes(1));
        await act(async () => control.setMode("visible"));
        await flushFor(50);
        await userEvent.unhover(byId("interest"));
        await flushFor(50);
        expect(shown("popup")).toBe(false);
      }
      const calls = onOpenChange.mock.calls.length;
      await act(async () => byId("trigger").click());
      await settle(() => expect(shown("popup")).toBe(true));
      byId("outside").focus();
      await act(async () => control.setMode("hidden"));
      await flushFor(50);
      expect(shown("popup")).toBe(false);
      expect(byId("trigger")).toHaveAttribute("data-open");
      await act(async () => control.setMode("visible"));
      await settle(() => expect(shown("popup")).toBe(true));
      await flushFor(50);
      expect(onOpenChange).toHaveBeenCalledTimes(calls);
    });
  },
);

describe("a HoverCard hidden while its close delay runs (#263)", () => {
  it("one dismissal, none when the delay ends; closed at the reveal", async () => {
    const onOpenChange = vi.fn<OnOpenChange>();
    render(
      <Hider>
        <HoverCard.Root delay={20} closeDelay={300} onOpenChange={onOpenChange}>
          <HoverCard.Trigger
            href="#ada"
            data-testid="trigger"
            onClick={(event) => event.preventDefault()}
            style={{ display: "inline-block", width: 100, height: 24 }}
          >
            @ada
          </HoverCard.Trigger>
          <HoverCard.Popup data-testid="popup" style={{ margin: 0, padding: 8, width: 200 }}>
            Ada Lovelace
          </HoverCard.Popup>
        </HoverCard.Root>
      </Hider>,
    );
    const at = centre(byId("trigger"));
    await act(async () => mouse.move(at.x, at.y));
    await settle(() => expect(shown("popup")).toBe(true));
    // Leave: the close delay starts; hide the boundary before it ends.
    const away = centre(byId("outside"));
    await act(async () => mouse.move(away.x, away.y));
    await flushFor(30);
    expect(shown("popup")).toBe(true);
    await act(async () => control.setMode("hidden"));
    await settle(() => expect(onOpenChange).toHaveBeenCalledTimes(1));
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "dismiss" }),
    );
    expect(shown("popup")).toBe(false);
    // Past the close delay: nothing more.
    await flushFor(400);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    await act(async () => control.setMode("visible"));
    await flushFor(100);
    expect(shown("popup")).toBe(false);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });
});

describe("a Tooltip in a container the library hides by state (#263, Not covered)", () => {
  it("the pointer resting on its Trigger: hidden with the container by its own rules", async () => {
    const container = { setOpen: (_open: boolean) => {} };
    function Harness() {
      const [open, setOpen] = useState(true);
      container.setOpen = setOpen;
      return (
        <div style={{ padding: 60 }}>
          <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger>Settings</Popover.Trigger>
            <Popover.Popup data-testid="outer" keepMounted style={{ margin: 0, inset: "auto" }}>
              <Popover.Title>Settings</Popover.Title>
              <Tooltip.Root delay={0} closeDelay={0}>
                <Tooltip.Trigger data-testid="tip-trigger" style={{ width: 100, height: 30 }}>
                  Save
                </Tooltip.Trigger>
                <Tooltip.Popup data-testid="tip" style={{ margin: 0, width: 60, height: 20 }}>
                  Tip
                </Tooltip.Popup>
              </Tooltip.Root>
            </Popover.Popup>
          </Popover.Root>
        </div>
      );
    }
    render(<Harness />);
    await settle(() => expect(shown("outer")).toBe(true));
    const at = centre(byId("tip-trigger"));
    await act(async () => mouse.move(at.x, at.y));
    await settle(() => expect(shown("tip")).toBe(true));
    await act(async () => container.setOpen(false));
    await settle(() => expect(shown("outer")).toBe(false));
    // The pointer did not move: the Tooltip's own leave rules hide it once nothing is rendered
    // under the pointer.
    await settle(() => expect(shown("tip")).toBe(false), 1000);
  });
});
