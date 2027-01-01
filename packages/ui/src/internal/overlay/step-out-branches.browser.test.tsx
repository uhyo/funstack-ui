// Behaviour rows for branches of the step-out logic (layer-gate.ts, use-apply-open-state.ts;
// nested-popups.md, conventions 3.9.16) that only the gate's unit rows held, or nothing did, before
// the #270 refactors (memo/reviewer/refactor-audit-2.md 1.2; memo/developer/refactor-270-tests.md
// names the mutation each row catches).
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { addStyle, flushFor, settle } from "../../__tests__/browser-helpers.js";
import { browserName, supportsInterestFor } from "../../__tests__/engine.js";
import { Collapsible } from "../../collapsible/index.js";
import { Dialog } from "../../dialog/index.js";
import { HoverCard } from "../../hover-card/index.js";
import { Popover } from "../../popover/index.js";
import { byKind } from "../../__tests__/by-kind.js";

type OpenChange = (open: boolean, details: { reason: string; event?: Event }) => void;

const byId = (id: string) => screen.getByTestId(id);
const query = (id: string) => screen.queryByTestId(id);

/** In the top layer: a dialog's `open`, a popover's `:popover-open`. */
function isShown(element: HTMLElement | null): boolean {
  if (element === null) return false;
  if (element instanceof HTMLDialogElement && !element.hasAttribute("popover")) return element.open;
  return element.matches(":popover-open");
}

/** The point at the centre of `element` hits it: nothing shown later covers it. */
function onTop(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  if (rect.width === 0) return false;
  const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  return element.contains(hit);
}

/** Counts the `close` events of a `<dialog>` (a step out closes it; a pass-through does not). */
function countCloses(dialog: HTMLElement): { readonly count: () => number } {
  let count = 0;
  dialog.addEventListener("close", () => {
    count += 1;
  });
  return { count: () => count };
}

/** A 300 ms CSS exit on the element with `data-testid="outer"`. */
const EXIT_CSS = `
[data-testid="outer"] {
  opacity: 0;
  transition: opacity 300ms, display 300ms allow-discrete, overlay 300ms allow-discrete;
}
[data-testid="outer"]:popover-open { opacity: 1; }
@starting-style { [data-testid="outer"]:popover-open { opacity: 0; } }
`;

describe("three levels inside a container the library closes through its state (LG1)", () => {
  // The container's walk steps the middle Popover out, and the middle's step out steps the inner
  // one out first: the middle's own `hidePopover()` would otherwise hide the inner as a fact
  // ("hide all popovers until") while its listeners still hear it.
  for (const keepMounted of [false, true]) {
    for (const exit of ["none", "css"] as const) {
      it(`Popover > Popover > Popover (${keepMounted ? "keepMounted" : "unmounting"}, ${exit === "css" ? "CSS exit" : "no exit"}): no dismissal for either level, both back on top at the reopen`, async () => {
        if (exit === "css") addStyle(EXIT_CSS);
        const onMiddle = vi.fn<OpenChange>();
        const onInner = vi.fn<OpenChange>();
        const control = { setOpen: (_: boolean) => {} };
        function Harness() {
          const [open, setOpen] = useState(true);
          control.setOpen = setOpen;
          return (
            <Popover.Root open={open} openChangeAction={setOpen}>
              <Popover.Trigger data-testid="outer-trigger">Filters</Popover.Trigger>
              <Popover.Popup data-testid="outer" keepMounted={keepMounted}>
                <Popover.Title>Filters</Popover.Title>
                <Popover.Root defaultOpen openChangeAction={byKind(undefined, onMiddle)}>
                  <Popover.Trigger data-testid="middle-trigger">Dates</Popover.Trigger>
                  <Popover.Popup data-testid="middle" keepMounted={keepMounted}>
                    <Popover.Title>Dates</Popover.Title>
                    <Popover.Root defaultOpen openChangeAction={byKind(undefined, onInner)}>
                      <Popover.Trigger data-testid="inner-trigger">Time</Popover.Trigger>
                      <Popover.Popup data-testid="inner">
                        <Popover.Title>Time</Popover.Title>
                      </Popover.Popup>
                    </Popover.Root>
                  </Popover.Popup>
                </Popover.Root>
              </Popover.Popup>
            </Popover.Root>
          );
        }
        render(<Harness />);
        await settle(() => {
          expect(isShown(query("middle"))).toBe(true);
          expect(isShown(query("inner"))).toBe(true);
        });
        await act(async () => control.setOpen(false));
        await settle(() => expect(isShown(byId("outer"))).toBe(false));
        await flushFor(exit === "css" ? 450 : 50);
        expect(isShown(query("middle"))).toBe(false);
        expect(isShown(query("inner"))).toBe(false);
        expect(onMiddle).not.toHaveBeenCalled();
        expect(onInner).not.toHaveBeenCalled();
        await act(async () => control.setOpen(true));
        await settle(() => {
          expect(isShown(byId("outer"))).toBe(true);
          expect(isShown(query("middle"))).toBe(true);
          expect(isShown(query("inner"))).toBe(true);
        });
        await flushFor(exit === "css" ? 400 : 0);
        expect(onMiddle).not.toHaveBeenCalled();
        expect(onInner).not.toHaveBeenCalled();
        expect(onTop(byId("inner"))).toBe(true);
      });
    }
  }
});

describe("the closing walk passes through a layer that does not close with it (LG13)", () => {
  // `closeNested` asks `layerCloses` of each popup registered inside; a nested layer without
  // one (a panel's gate, a JS-free Popup's registration) is stepped out instead, which for a
  // panel steps out the popups inside it. Without that, the Popover in the panel stays shown
  // and the container's own `hidePopover()` hides it as a dismissal its listeners hear.
  for (const keepMounted of [false, true]) {
    for (const exit of ["none", "css"] as const) {
      it(`Popover > open Collapsible.Panel > Popover (${keepMounted ? "keepMounted" : "unmounting"}, ${exit === "css" ? "CSS exit" : "no exit"}): no dismissal, back on top at the reopen`, async () => {
        if (exit === "css") addStyle(EXIT_CSS);
        const onInner = vi.fn<OpenChange>();
        const control = { setOpen: (_: boolean) => {} };
        function Harness() {
          const [open, setOpen] = useState(true);
          control.setOpen = setOpen;
          return (
            <Popover.Root open={open} openChangeAction={setOpen}>
              <Popover.Trigger data-testid="outer-trigger">Filters</Popover.Trigger>
              <Popover.Popup data-testid="outer" keepMounted={keepMounted}>
                <Popover.Title>Filters</Popover.Title>
                <Collapsible.Root defaultOpen>
                  <Collapsible.Trigger>More</Collapsible.Trigger>
                  <Collapsible.Panel>
                    <Popover.Root defaultOpen openChangeAction={byKind(undefined, onInner)}>
                      <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
                      <Popover.Popup data-testid="inner">
                        <Popover.Title>Dates</Popover.Title>
                      </Popover.Popup>
                    </Popover.Root>
                  </Collapsible.Panel>
                </Collapsible.Root>
              </Popover.Popup>
            </Popover.Root>
          );
        }
        render(<Harness />);
        await settle(() => expect(isShown(query("inner"))).toBe(true));
        await act(async () => control.setOpen(false));
        await settle(() => expect(isShown(byId("outer"))).toBe(false));
        await flushFor(exit === "css" ? 450 : 50);
        expect(isShown(query("inner"))).toBe(false);
        expect(onInner).not.toHaveBeenCalled();
        await act(async () => control.setOpen(true));
        await settle(() => {
          expect(isShown(byId("outer"))).toBe(true);
          expect(isShown(query("inner"))).toBe(true);
        });
        await flushFor(exit === "css" ? 400 : 0);
        expect(onInner).not.toHaveBeenCalled();
        expect(onTop(byId("inner"))).toBe(true);
      });
    }
  }
});

type Refusal = (open: boolean, details: { reject: () => void }) => void;

describe("a dialog inside a layer that is shown again is passed through, not stepped out (LG2, AO9)", () => {
  // `details.reject()`: shown again in the fact's own commit. A parent that only keeps `open` gets the
  // layer back some commits later (conventions 3.9.4); the layer is hidden meanwhile, so what is
  // inside steps out and comes back. Nobody is told either way.
  for (const how of ["reject()", "keeps `open`"] as const) {
    const refusal = () =>
      vi.fn<Refusal>((_open, details) => {
        if (how === "reject()") details.reject();
      });
    it(`a non-modal Dialog in a Popover whose dismissal the parent refused (${how}): still open, no call`, async () => {
      // The press outside hides the Popover (a fact), and the parent refuses. The step out before that show is for the
      // popovers inside (the show would hide them); the dialog, which no show hides, stays open.
      const onOuter = refusal();
      const onDialog = vi.fn<OpenChange>();
      render(
        <>
          <button type="button" data-testid="outside" style={{ margin: 200 }}>
            Outside
          </button>
          <Popover.Root open openChangeAction={onOuter}>
            <Popover.Trigger data-testid="outer-trigger">Filters</Popover.Trigger>
            <Popover.Popup data-testid="outer">
              <Popover.Title>Filters</Popover.Title>
              <Dialog.Root defaultOpen modal={false} openChangeAction={byKind(undefined, onDialog)}>
                <Dialog.Trigger data-testid="dialog-trigger">Details</Dialog.Trigger>
                <Dialog.Popup data-testid="dialog">
                  <Dialog.Title>Details</Dialog.Title>
                </Dialog.Popup>
              </Dialog.Root>
            </Popover.Popup>
          </Popover.Root>
        </>,
      );
      await settle(() => expect(isShown(query("dialog"))).toBe(true));
      const closes = countCloses(byId("dialog"));
      await userEvent.click(byId("outside"));
      await settle(() => expect(onOuter).toHaveBeenCalledTimes(1));
      await settle(() => {
        expect(isShown(byId("outer"))).toBe(true);
        expect(isShown(byId("dialog"))).toBe(true);
      });
      await flushFor(50);
      expect(isShown(byId("dialog"))).toBe(true);
      if (how === "reject()") expect(closes.count()).toBe(0);
      expect(onDialog).not.toHaveBeenCalled();
    });

    it(`a Popover in a non-modal Dialog in a modal Dialog, its close refused (${how}): both still open, no call`, async () => {
      // A script closes the outer dialog (a fact; `close()` closes neither the dialog nor the
      // popover inside). The parent keeps it open: its show steps the popover out (through the
      // middle dialog, which is passed through), then re-joins what is inside, through the middle
      // dialog that is still shown, so the popover is shown again.
      const onOuter = refusal();
      const onMiddle = vi.fn<OpenChange>();
      const onInner = vi.fn<OpenChange>();
      render(
        <Dialog.Root open openChangeAction={onOuter}>
          <Dialog.Trigger data-testid="outer-trigger">Palette</Dialog.Trigger>
          <Dialog.Popup data-testid="outer">
            <Dialog.Title>Palette</Dialog.Title>
            <Dialog.Root defaultOpen modal={false} openChangeAction={byKind(undefined, onMiddle)}>
              <Dialog.Trigger data-testid="middle-trigger">Details</Dialog.Trigger>
              <Dialog.Popup data-testid="middle">
                <Dialog.Title>Details</Dialog.Title>
                <Popover.Root defaultOpen openChangeAction={byKind(undefined, onInner)}>
                  <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
                  <Popover.Popup data-testid="inner">
                    <Popover.Title>Dates</Popover.Title>
                  </Popover.Popup>
                </Popover.Root>
              </Dialog.Popup>
            </Dialog.Root>
          </Dialog.Popup>
        </Dialog.Root>,
      );
      await settle(() => {
        expect(isShown(query("middle"))).toBe(true);
        expect(isShown(query("inner"))).toBe(true);
      });
      const middleCloses = countCloses(byId("middle"));
      // The popover's step out and its return run in one task, so its `toggle` events coalesce
      // into one that finds it open. Shown again only by its own run (after a `toggle` to closed
      // re-rendered it), it would be hidden for a task.
      const innerStates: string[] = [];
      byId("inner").addEventListener("toggle", (event) => {
        innerStates.push((event as ToggleEvent).newState);
      });
      await act(async () => (byId("outer") as HTMLDialogElement).close());
      await settle(() => expect(onOuter).toHaveBeenCalledTimes(1));
      await settle(() => {
        expect(isShown(byId("outer"))).toBe(true);
        expect(isShown(byId("inner"))).toBe(true);
      });
      await flushFor(50);
      expect(isShown(byId("middle"))).toBe(true);
      expect(isShown(byId("inner"))).toBe(true);
      if (how === "reject()") {
        expect(middleCloses.count()).toBe(0);
        expect(innerStates).not.toContain("closed");
      }
      expect(onMiddle).not.toHaveBeenCalled();
      expect(onInner).not.toHaveBeenCalled();
    });
  }
});

describe("a popup still shown inside a layer that a script hid steps out at its own next run (AO2)", () => {
  it("a Popover in a Dialog whose element a script closes while the Popover re-renders: out of the top layer in that commit, back at the reopen, no call", async () => {
    // `close()` hides no popover: until the `close` event's commit walks the dialog's content,
    // the Popover's own run (it re-renders in the script's task) is what takes it out.
    const onInner = vi.fn<OpenChange>();
    const control = { setOpen: (_: boolean) => {}, bump: () => {} };
    function Inner() {
      const [count, setCount] = useState(0);
      control.bump = () => setCount((n) => n + 1);
      return (
        <Popover.Root defaultOpen openChangeAction={byKind(undefined, onInner)}>
          <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
          <Popover.Popup data-testid="inner" data-count={count}>
            <Popover.Title>Dates</Popover.Title>
          </Popover.Popup>
        </Popover.Root>
      );
    }
    function Harness() {
      const [open, setOpen] = useState(true);
      control.setOpen = setOpen;
      return (
        <Dialog.Root open={open} openChangeAction={setOpen}>
          <Dialog.Trigger data-testid="outer-trigger">Palette</Dialog.Trigger>
          <Dialog.Popup data-testid="outer" keepMounted>
            <Dialog.Title>Palette</Dialog.Title>
            <Inner />
          </Dialog.Popup>
        </Dialog.Root>
      );
    }
    render(<Harness />);
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    act(() => {
      (byId("outer") as HTMLDialogElement).close();
      control.bump();
    });
    // Before the `close` event's task: the Popover's own run took it out.
    expect(byId("outer")).not.toHaveAttribute("open");
    expect(isShown(byId("inner"))).toBe(false);
    await settle(() => expect(byId("outer-trigger")).not.toHaveAttribute("data-open"));
    await flushFor(50);
    expect(isShown(byId("inner"))).toBe(false);
    expect(onInner).not.toHaveBeenCalled();
    await act(async () => control.setOpen(true));
    await settle(() => {
      expect(isShown(byId("outer"))).toBe(true);
      expect(isShown(byId("inner"))).toBe(true);
    });
    await flushFor(0);
    expect(onInner).not.toHaveBeenCalled();
  });
});

describe("a popup that closes when hidden, closed by its container's show, is not shown back before its close commits (AO3)", () => {
  // #277: a script hides the Popover (a fact), the parent refuses, and the re-open's step out
  // closes the manual HoverCard inside (reported once). The same show then re-joins the popups
  // inside; the HoverCard's `rejoin` was left by a run that saw it committed open, and before
  // #277 it showed the card again until its close committed (`beforetoggle`: closed, open,
  // closed). A popup whose close was reported is shown neither by the queue (`closedByStepOut`)
  // nor by a `rejoin` until that report's commit decides.
  it("a manual HoverCard in a Popover a script hides, refused by the parent: one dismissal, never shown again", async () => {
    const onInner = vi.fn<OpenChange>();
    render(
      <Popover.Root open openChangeAction={() => {}}>
        <Popover.Trigger data-testid="outer-trigger">Filters</Popover.Trigger>
        <Popover.Popup data-testid="outer">
          <Popover.Title>Filters</Popover.Title>
          <HoverCard.Root defaultOpen openChangeAction={byKind(undefined, onInner)}>
            <HoverCard.Trigger
              href="#ada"
              data-testid="inner-trigger"
              onClick={(event) => event.preventDefault()}
            >
              @ada
            </HoverCard.Trigger>
            <HoverCard.Popup data-testid="inner">Ada Lovelace</HoverCard.Popup>
          </HoverCard.Root>
        </Popover.Popup>
      </Popover.Root>,
    );
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    const states: string[] = [];
    byId("inner").addEventListener("beforetoggle", (event) => {
      states.push((event as ToggleEvent).newState);
    });
    await act(async () => byId("outer").hidePopover());
    await flushFor(100);
    expect(isShown(byId("outer"))).toBe(true);
    expect(isShown(byId("inner"))).toBe(false);
    expect(onInner).toHaveBeenCalledTimes(1);
    expect(states).toEqual(["closed"]);
  });
});

describe("a layer hidden by a fact walks what is still shown inside it (AO10)", () => {
  it("a non-modal Dialog in a Popover dismissed by a press outside, during the Popover's CSS exit: closed with the fact's commit, back at the reopen", async () => {
    // The platform's light dismiss hides the Popover, not the dialog inside. The fact's commit
    // runs the Popover's apply effect with nothing to show or hide: its trailing walk is what
    // steps the dialog out, while the CSS exit keeps the content mounted (no boundary hides it
    // yet). The exit lasts 60 s (ended by hand below), so the check cannot fall outside it on a
    // slow runner; where the engine runs no exit (Firefox) the content goes at once and the row
    // holds trivially, so Chromium must find the exit running.
    addStyle(`
      [data-testid="outer"] {
        opacity: 0;
        transition: opacity 60s, display 60s allow-discrete, overlay 60s allow-discrete;
      }
      [data-testid="outer"]:popover-open { opacity: 1; transition-duration: 0s; }
    `);
    const onDialog = vi.fn<OpenChange>();
    const control = { setOpen: (_: boolean) => {} };
    function Harness() {
      const [open, setOpen] = useState(true);
      control.setOpen = setOpen;
      return (
        <>
          <button type="button" data-testid="outside" style={{ margin: 200 }}>
            Outside
          </button>
          <Popover.Root open={open} openChangeAction={setOpen}>
            <Popover.Trigger data-testid="outer-trigger">Filters</Popover.Trigger>
            <Popover.Popup data-testid="outer" keepMounted>
              <Popover.Title>Filters</Popover.Title>
              <Dialog.Root defaultOpen modal={false} openChangeAction={byKind(undefined, onDialog)}>
                <Dialog.Trigger data-testid="dialog-trigger">Details</Dialog.Trigger>
                <Dialog.Popup data-testid="dialog">
                  <Dialog.Title>Details</Dialog.Title>
                </Dialog.Popup>
              </Dialog.Root>
            </Popover.Popup>
          </Popover.Root>
        </>
      );
    }
    render(<Harness />);
    await settle(() => expect(isShown(query("dialog"))).toBe(true));
    await userEvent.click(byId("outside"));
    await settle(() => expect(byId("outer-trigger")).not.toHaveAttribute("data-open"));
    const exit = byId("outer").getAnimations({ subtree: true });
    if (browserName === "chromium") expect(exit.length).toBeGreaterThan(0);
    if (exit.length > 0) {
      // Inside the exit: the content (and the dialog element) is still mounted.
      expect(screen.queryByTestId("dialog")).not.toBeNull();
    }
    expect(isShown(screen.queryByTestId("dialog"))).toBe(false);
    await act(async () => {
      for (const animation of exit) animation.finish();
      await Promise.allSettled(exit.map((animation) => animation.finished));
    });
    await flushFor(50);
    expect(isShown(byId("dialog"))).toBe(false);
    expect(onDialog).not.toHaveBeenCalled();
    await act(async () => control.setOpen(true));
    await settle(() => expect(isShown(byId("dialog"))).toBe(true));
    expect(onDialog).not.toHaveBeenCalled();
  });
});

describe("a Popover that stepped out is not an open still pending (LG3)", () => {
  afterEach(async () => {
    await userEvent.unhover(document.body);
  });

  it.runIf(supportsInterestFor)(
    "opened by its Trigger, stepped out with a panel that closed: interest gained and lost at a foreign interest button asks for no close; back at the reopen",
    async () => {
      // The interest show of a hidden popup is routed to the Root (an open already intended),
      // and its lost interest ends that pending interest open with a close request, unless the
      // popup is out because what is around it hid.
      const onFact = vi.fn<OpenChange>();
      const action = vi.fn<OpenChange>();
      const control = { setPanel: (_: boolean) => {} };
      function Harness() {
        const [panel, setPanel] = useState(true);
        const [open, setOpen] = useState(false);
        control.setPanel = setPanel;
        return (
          <div style={{ padding: 60 }}>
            <button type="button" data-testid="interest" style={{ display: "block" }}>
              Preview
            </button>
            <button type="button" data-testid="outside" style={{ margin: 160 }}>
              Outside
            </button>
            <Collapsible.Root open={panel} openChangeAction={setPanel}>
              <Collapsible.Panel>
                <Popover.Root
                  open={open}
                  openChangeAction={byKind(
                    (next, details) => {
                      action(next, details);
                      setOpen(next);
                    },
                    (next, details) => {
                      onFact(next, details);
                      setOpen(next);
                    },
                  )}
                >
                  <Popover.Trigger data-testid="trigger">Dates</Popover.Trigger>
                  <Popover.Popup data-testid="popup">
                    <Popover.Title>Dates</Popover.Title>
                  </Popover.Popup>
                </Popover.Root>
              </Collapsible.Panel>
            </Collapsible.Root>
          </div>
        );
      }
      render(<Harness />);
      const button = byId("interest");
      button.setAttribute("interestfor", byId("popup").id);
      button.style.setProperty("interest-delay", "0s");
      await act(async () => byId("trigger").click());
      await settle(() => expect(isShown(byId("popup"))).toBe(true));
      byId("outside").focus();
      await act(async () => control.setPanel(false));
      await settle(() => expect(isShown(byId("popup"))).toBe(false));
      await flushFor(50);
      action.mockClear();
      // Positive anchors: the branch under test runs only once both events reached the popup.
      const heard: string[] = [];
      for (const type of ["interest", "loseinterest"]) {
        byId("popup").addEventListener(type, () => heard.push(type));
      }
      await userEvent.hover(byId("interest"));
      await settle(() => expect(heard).toContain("interest"));
      await userEvent.hover(byId("outside"));
      await settle(() => expect(heard).toContain("loseinterest"));
      await flushFor(50);
      expect(action).not.toHaveBeenCalledWith(false, expect.anything());
      expect(onFact).not.toHaveBeenCalled();
      expect(byId("trigger")).toHaveAttribute("data-open");
      await act(async () => control.setPanel(true));
      await settle(() => expect(isShown(byId("popup"))).toBe(true));
      await flushFor(50);
      expect(action).not.toHaveBeenCalledWith(false, expect.anything());
      expect(onFact).not.toHaveBeenCalled();
    },
  );
});
