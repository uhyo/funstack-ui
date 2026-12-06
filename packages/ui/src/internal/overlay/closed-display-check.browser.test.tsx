// Conventions 9.5, #284, with the engines' own UA styles: a closed popover or `<dialog>` an
// author `display` shows logs one `console.error`; an open-state rule does not, nor does an exit
// transition that keeps the element displayed until it ends (`transition-behavior:
// allow-discrete`), nor a close inside a view transition. The jsdom rows
// (closed-display-check.test.tsx) cover every Popup and the message.
import { render, screen } from "@testing-library/react";
import type { CSSProperties } from "react";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import {
  addStyle,
  animationsFinished,
  flushFor,
  outsideAct,
  settle,
} from "../../__tests__/browser-helpers.js";
import { browserName } from "../../__tests__/engine.js";
import { silenceErrors } from "../../__tests__/helpers.js";
import { Dialog } from "../../dialog/index.js";
import { Popover } from "../../popover/index.js";
import { Tooltip } from "../../tooltip/index.js";

const MESSAGE = "the element is closed but still displayed";

const popup = () => screen.getByTestId("popup");

function displayErrors(error: ReturnType<typeof silenceErrors>): string[] {
  return error.mock.calls
    .map(([message]) => String(message))
    .filter((message) => message.includes(MESSAGE));
}

function Filters({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <Popover.Root defaultOpen={false}>
      <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
      <Popover.Popup data-testid="popup" aria-label="Filters" className={className} style={style}>
        <Popover.Close data-testid="close">Done</Popover.Close>
      </Popover.Popup>
    </Popover.Root>
  );
}

describe("a closed Popup shown by an author display (#284)", () => {
  it("a Popover with an inline display warns at mount, and the popup is visible", () => {
    const error = silenceErrors();
    render(<Filters style={{ display: "grid" }} />);
    // The engine shows the closed popover: what the warning is about.
    expect(popup().matches(":popover-open")).toBe(false);
    expect(getComputedStyle(popup()).display).toBe("grid");
    expect(displayErrors(error)).toEqual([
      expect.stringContaining("Popover.Popup: the element is closed but still displayed"),
    ]);
  });

  it("a class on the closed state warns; an open-state rule does not", async () => {
    const error = silenceErrors();
    addStyle(".bad { display: flex; } .good:popover-open { display: flex; }");
    const { unmount } = render(<Filters className="good" />);
    await userEvent.click(screen.getByTestId("trigger"));
    await settle(() => expect(popup().matches(":popover-open")).toBe(true));
    expect(getComputedStyle(popup()).display).toBe("flex");
    await userEvent.click(screen.getByTestId("close"));
    await settle(() => expect(popup().matches(":popover-open")).toBe(false));
    await flushFor(50);
    expect(displayErrors(error)).toEqual([]);
    unmount();

    render(<Filters className="bad" />);
    expect(displayErrors(error)).toEqual([expect.stringContaining("a stylesheet rule")]);
  });

  it("an exit transition that keeps display until it ends does not warn", async () => {
    const error = silenceErrors();
    addStyle(`
      .fade { opacity: 0; transition: opacity 300ms, display 300ms allow-discrete,
        overlay 300ms allow-discrete; }
      .fade:popover-open { display: grid; opacity: 1; }
      @starting-style { .fade:popover-open { opacity: 0; } }
    `);
    render(<Filters className="fade" />);
    await userEvent.click(screen.getByTestId("trigger"));
    await settle(() => expect(popup().matches(":popover-open")).toBe(true));
    await animationsFinished(popup());
    // What the check sees when the close's `toggle` arrives.
    let displayAtToggle = "";
    popup().addEventListener("toggle", () => {
      displayAtToggle = getComputedStyle(popup()).display;
    });
    await userEvent.click(screen.getByTestId("close"));
    await settle(() => expect(displayAtToggle).not.toBe(""));
    // Engines that animate the exit keep `grid` through it (Chromium; Firefox drops it at once):
    // the check waits for the element's own animations before it reads `display`.
    if (browserName === "chromium") expect(displayAtToggle).toBe("grid");
    else expect(["grid", "none"]).toContain(displayAtToggle);
    await animationsFinished(popup());
    await flushFor(50);
    expect(getComputedStyle(popup()).display).toBe("none");
    expect(displayErrors(error)).toEqual([]);
  });

  it("a library close in a view transition does not warn", async () => {
    const error = silenceErrors();
    function Faded() {
      return (
        <Popover.Root defaultOpen>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters" transition="auto">
            <Popover.Close data-testid="close">Done</Popover.Close>
          </Popover.Popup>
        </Popover.Root>
      );
    }
    render(<Faded />);
    await settle(() => expect(popup().matches(":popover-open")).toBe(true));
    await outsideAct(async () => {
      await userEvent.click(screen.getByTestId("close"));
    });
    await settle(() => expect(popup().matches(":popover-open")).toBe(false));
    await flushFor(50);
    expect(displayErrors(error)).toEqual([]);
  });

  it("a Dialog: an inline display warns, an [open] rule does not", async () => {
    const error = silenceErrors();
    addStyle(".sheet[open] { display: flex; }");
    const { unmount } = render(
      <Dialog.Root>
        <Dialog.Trigger data-testid="trigger">Edit</Dialog.Trigger>
        <Dialog.Popup data-testid="popup" aria-label="Edit" className="sheet">
          <Dialog.Close data-testid="close">Done</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await userEvent.click(screen.getByTestId("trigger"));
    await settle(() => expect((popup() as HTMLDialogElement).open).toBe(true));
    await userEvent.click(screen.getByTestId("close"));
    await settle(() => expect((popup() as HTMLDialogElement).open).toBe(false));
    await flushFor(50);
    expect(displayErrors(error)).toEqual([]);
    unmount();

    render(
      <Dialog.Root>
        <Dialog.Trigger>Edit</Dialog.Trigger>
        <Dialog.Popup data-testid="popup" aria-label="Edit" style={{ display: "flex" }}>
          Content
        </Dialog.Popup>
      </Dialog.Root>,
    );
    expect(getComputedStyle(popup()).display).toBe("flex");
    expect(displayErrors(error)).toEqual([
      expect.stringContaining("Dialog.Popup: the element is closed but still displayed"),
    ]);
    expect(displayErrors(error)[0]).toContain("for a closed <dialog>");
  });

  // #298 (review of #284): a paused finite animation is no exit; the check reads at once.
  it("a paused finite animation does not hold the check", async () => {
    const error = silenceErrors();
    addStyle(`@keyframes fsui-probe { to { opacity: 0.5; } }
      .paused { display: grid; animation: fsui-probe 1s paused; }`);
    render(<Filters className="paused" />);
    expect(popup().getAnimations()[0]?.playState).toBe("paused");
    await flushFor();
    expect(displayErrors(error)).toEqual([expect.stringContaining("a stylesheet rule")]);
  });

  it("a Tooltip with an inline display warns", () => {
    const error = silenceErrors();
    render(
      <Tooltip.Root>
        <Tooltip.Trigger>Save</Tooltip.Trigger>
        <Tooltip.Popup data-testid="popup" style={{ display: "flex" }}>
          Save the file
        </Tooltip.Popup>
      </Tooltip.Root>,
    );
    expect(displayErrors(error)).toEqual([
      expect.stringContaining("Tooltip.Popup: the element is closed but still displayed"),
    ]);
  });
});
