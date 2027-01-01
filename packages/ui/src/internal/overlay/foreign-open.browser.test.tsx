// An open the library did not start (#325, conventions 3.9.18) with the real `<dialog>` and
// Popover API: the engine honours the cancelled opening `beforetoggle` of `showModal()` and
// `show()`, the Root decides how the dialog opens, focus returns to where the script left it, and
// the cases that depend on the engine's own order of events: something pending, an invoker in a
// shadow tree, a popup inside a layer that is not shown, a script inside the library's own show.
// The jsdom rows are in src/__tests__/overlay-foreign-open-suite.tsx (every overlay) and
// dialog-script-open.test.tsx (the `open` attribute). No engine branch except `interestfor`.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { addStyle, onCleanup, quietPeriod, settle } from "../../__tests__/browser-helpers.js";
import { user } from "../../__tests__/browser-user.js";
import { supportsInterestFor } from "../../__tests__/engine.js";
import { deferred, silenceErrors } from "../../__tests__/helpers.js";
import { AlertDialog } from "../../alert-dialog/index.js";
import { Dialog } from "../../dialog/index.js";
import { Drawer } from "../../drawer/index.js";
import { EventLogProvider } from "../../event-log/index.js";
import { Popover } from "../../popover/index.js";
import { byKind } from "../../__tests__/by-kind.js";

type Kind = "Popover" | "Dialog" | "AlertDialog" | "Drawer";
const dialogs = ["Dialog", "AlertDialog", "Drawer"] as const;

const byId = (id: string) => screen.getByTestId(id);
const popupOf = (id = "") => byId(`${id}popup`);
const dialogOf = (id = "") => popupOf(id) as HTMLDialogElement;
const isShown = (id = "") =>
  popupOf(id).matches(popupOf(id).hasAttribute("popover") ? ":popover-open" : "[open]");

/** What the Root was told: channel, value, reason, and the event's type and `source`. */
type Call = readonly [string, boolean, string, string | undefined];

interface Details {
  readonly reason: string;
  readonly event: Event | undefined;
}

interface OverlayProps {
  readonly kind: Kind;
  readonly calls?: Call[];
  readonly action?: (next: boolean) => void | Promise<void>;
  /** Prefixes the test ids. */
  readonly id?: string;
  readonly keepMounted?: boolean;
  readonly modal?: boolean;
  readonly jsFree?: boolean;
  readonly children?: ReactNode;
}

function Overlay({
  kind,
  calls = [],
  action,
  id = "",
  keepMounted,
  modal,
  jsFree,
  children,
}: OverlayProps) {
  const tell =
    (channel: string) =>
    (next: boolean, { reason, event }: Details) => {
      calls.push([`${id}${channel}`, next, reason, event?.type]);
      if (channel === "action") return action?.(next);
    };
  const root = jsFree
    ? {}
    : {
        defaultOpen: false,

        openChangeAction: byKind(
          tell("action"),
          tell("fact") as (next: boolean, details: Details) => void,
        ),
      };
  const popup = { "data-testid": `${id}popup`, "aria-label": `${id}popup`, keepMounted };
  const body = (
    <>
      <input data-testid={`${id}field`} />
      {children}
    </>
  );
  switch (kind) {
    case "Popover":
      return (
        <Popover.Root {...root}>
          <Popover.Trigger data-testid={`${id}trigger`}>Trigger</Popover.Trigger>
          <Popover.Popup {...popup}>
            {body}
            <Popover.Close data-testid={`${id}close`}>Close</Popover.Close>
          </Popover.Popup>
        </Popover.Root>
      );
    case "AlertDialog":
      return (
        <AlertDialog.Root {...root}>
          <AlertDialog.Trigger data-testid={`${id}trigger`}>Trigger</AlertDialog.Trigger>
          <AlertDialog.Popup {...popup} aria-describedby="x">
            {body}
            <AlertDialog.Cancel data-testid={`${id}close`}>Cancel</AlertDialog.Cancel>
          </AlertDialog.Popup>
        </AlertDialog.Root>
      );
    default: {
      const Part = kind === "Drawer" ? Drawer : Dialog;
      return (
        <Part.Root {...root} modal={modal}>
          <Part.Trigger data-testid={`${id}trigger`}>Trigger</Part.Trigger>
          <Part.Popup {...popup}>
            {body}
            <Part.Close data-testid={`${id}close`}>Close</Part.Close>
          </Part.Popup>
        </Part.Root>
      );
    }
  }
}

/** A script's show, from outside any gesture; the popup must still be closed when it returns. */
async function scriptOpen(open: () => void, id = ""): Promise<void> {
  await act(async () => {
    open();
    expect(isShown(id)).toBe(false);
  });
}
const show = (id = "") => {
  const popup = popupOf(id);
  if (popup.hasAttribute("popover")) popup.showPopover();
  else (popup as HTMLDialogElement).showModal();
};
const shown = (id = "") => settle(() => expect(isShown(id)).toBe(true));
const hidden = (id = "") => settle(() => expect(isShown(id)).toBe(false));

for (const kind of dialogs)
  for (const method of ["showModal", "show"] as const)
    it(`${kind}: a script's ${method}() is cancelled, then opens modal with focus inside; Escape is one fact`, async () => {
      const calls: Call[] = [];
      render(<Overlay kind={kind} calls={calls} />);
      await scriptOpen(() => dialogOf()[method]());
      await shown();
      expect(dialogOf().matches(":modal")).toBe(true);
      expect(byId("field")).toBeInTheDocument();
      expect(popupOf().contains(document.activeElement)).toBe(true);
      expect(calls).toEqual([["action", true, "platform", "beforetoggle"]]);
      await user.keyboard("{Escape}");
      await hidden();
      await settle(() => expect(calls).toHaveLength(2));
      expect(calls[1]).toEqual(["fact", false, "dismiss", "close"]);
    });

it("a script's show() on an AlertDialog, then a Trigger click: modal, and Escape closes it", async () => {
  const calls: Call[] = [];
  const d = deferred();
  render(
    <Overlay kind="AlertDialog" calls={calls} action={(next) => (next ? d.promise : undefined)} />,
  );
  await scriptOpen(() => dialogOf().show());
  // The routed open is pending: the page is not covered, and the click asks for nothing new.
  await user.click(byId("trigger"));
  await act(async () => d.resolve());
  await shown();
  expect(dialogOf().matches(":modal")).toBe(true);
  expect(calls).toHaveLength(1);
  await user.keyboard("{Escape}");
  await hidden();
});

it("showModal() on a modal={false} Dialog opens it non-modal", async () => {
  render(<Overlay kind="Dialog" modal={false} />);
  await scriptOpen(() => dialogOf().showModal());
  await shown();
  expect(dialogOf().matches(":modal")).toBe(false);
});

describe("focus returns to where the script left it (3.9.18 item 10)", () => {
  for (const kind of ["Popover", "Dialog"] as const)
    it(`${kind}: a button that runs the script, not the Trigger`, async () => {
      render(
        <>
          <button type="button" data-testid="script" onClick={() => show()}>
            Script
          </button>
          <Overlay kind={kind} />
        </>,
      );
      byId("script").focus();
      await user.keyboard("{Enter}");
      await shown();
      await settle(() => expect(popupOf().contains(document.activeElement)).toBe(true));
      await user.keyboard("{Escape}");
      await hidden();
      await settle(() => expect(byId("script")).toHaveFocus());
    });
});

describe("while something is pending (3.9.18 item 5)", () => {
  for (const kind of ["Popover", "Dialog", "AlertDialog", "Drawer"] as const) {
    it(`${kind}: an open is pending: dropped, the pending open is the open`, async () => {
      const calls: Call[] = [];
      const d = deferred();
      render(
        <Overlay kind={kind} calls={calls} action={(next) => (next ? d.promise : undefined)} />,
      );
      await user.click(byId("trigger"));
      await scriptOpen(() => show());
      await quietPeriod(30, "the popup is shown while its open is pending");
      expect(isShown()).toBe(false);
      await act(async () => d.resolve());
      await shown();
      expect(calls).toEqual([["action", true, "activate", "click"]]);
      if (kind !== "Popover") expect(dialogOf().matches(":modal")).toBe(true);
    });

    it(`${kind}: a part's close is pending: nothing reaches the Root, the close goes on`, async () => {
      const calls: Call[] = [];
      const d = deferred();
      render(
        <Overlay kind={kind} calls={calls} action={(next) => (next ? undefined : d.promise)} />,
      );
      await user.click(byId("trigger"));
      await shown();
      await user.click(byId("close"));
      await act(async () => {
        show();
        if (kind !== "Popover") {
          expect(() => dialogOf().show()).toThrow(
            expect.objectContaining({ name: "InvalidStateError" }),
          );
        }
      });
      expect(isShown()).toBe(true);
      await act(async () => d.resolve());
      await hidden();
      expect(calls.map(([channel, next]) => [channel, next])).toEqual([
        ["action", true],
        ["action", false],
      ]);
    });

    it(`${kind}: in the same task as a script's hide: dropped, the fact ends it closed`, async () => {
      const calls: Call[] = [];
      render(<Overlay kind={kind} calls={calls} />);
      await user.click(byId("trigger"));
      await shown();
      calls.length = 0;
      await act(async () => {
        if (kind === "Popover") popupOf().hidePopover();
        else dialogOf().close();
        show();
        expect(isShown()).toBe(false);
      });
      await settle(() => expect(calls).toHaveLength(1));
      await quietPeriod(50, "the dropped open is shown");
      expect(calls).toEqual([
        ["fact", false, "dismiss", kind === "Popover" ? "beforetoggle" : "close"],
      ]);
      expect(isShown()).toBe(false);
      // A later task asks again.
      await scriptOpen(() => show());
      await shown();
    });
  }
});

describe("an invoker in a shadow tree (3.9.18 item 9)", () => {
  /** A button in a shadow root next to the overlay, wired by `wire`. */
  function shadowButton(wire: (button: HTMLButtonElement) => void): HTMLButtonElement {
    const host = document.createElement("div");
    document.body.append(host);
    onCleanup(() => host.remove());
    const button = document.createElement("button");
    button.textContent = "shadow";
    host.attachShadow({ mode: "open" }).append(button);
    wire(button);
    return button;
  }
  const command = (name: string) => (button: HTMLButtonElement) => {
    button.commandForElement = popupOf();
    button.setAttribute("command", name);
  };
  const rows: readonly [Kind, string, (button: HTMLButtonElement) => void, string][] = [
    ["Popover", "commandfor show-popover", command("show-popover"), "activate"],
    ["Popover", "commandfor toggle-popover", command("toggle-popover"), "activate"],
    ["Popover", "popovertarget", (b) => (b.popoverTargetElement = popupOf()), "platform"],
    ["Dialog", "commandfor show-modal", command("show-modal"), "activate"],
  ];
  for (const [kind, name, wire, reason] of rows) {
    it(`${kind}: ${name} opens it as '${reason}'`, async () => {
      const calls: Call[] = [];
      render(<Overlay kind={kind} calls={calls} />);
      const button = shadowButton(wire);
      await act(async () => button.click());
      await shown();
      expect(calls.map(([channel, next, why]) => [channel, next, why])).toEqual([
        ["action", true, reason],
      ]);
    });

    it(`${kind}, JS-free: ${name} is logged as '${reason}'`, async () => {
      const log = vi.fn();
      render(
        <EventLogProvider onEvent={log}>
          <Overlay kind={kind} jsFree />
        </EventLogProvider>,
      );
      const button = shadowButton(wire);
      await act(async () => button.click());
      expect(isShown()).toBe(true);
      await settle(() => expect(log).toHaveBeenCalledTimes(1));
      expect(log).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "fact", value: true, reason }),
      );
    });
  }
});

it("JS-free: the non-modal Dialog Trigger is logged as 'activate', a script's show() as 'platform'", async () => {
  const log = vi.fn();
  render(
    <EventLogProvider onEvent={log}>
      <Overlay kind="Dialog" modal={false} jsFree />
    </EventLogProvider>,
  );
  await user.click(byId("trigger"));
  await settle(() => expect(log).toHaveBeenCalledTimes(1));
  await act(async () => dialogOf().close());
  await settle(() => expect(log).toHaveBeenCalledTimes(2));
  await act(async () => {
    dialogOf().show();
    // Unchanged: the browser opens it at once.
    expect(isShown()).toBe(true);
  });
  await settle(() => expect(log).toHaveBeenCalledTimes(3));
  expect(log.mock.calls.map(([e]) => [e.value, e.reason])).toEqual([
    [true, "activate"],
    [false, "dismiss"],
    [true, "platform"],
  ]);
});

describe("inside a closed keepMounted layer (3.9.18 item 8)", () => {
  for (const outer of ["Popover", "Dialog"] as const)
    for (const inner of ["Popover", "Dialog"] as const)
      it(`${inner} in a closed ${outer}: not heard, then adopted when the layer opens`, async () => {
        const error = silenceErrors();
        const calls: Call[] = [];
        render(
          <Overlay kind={outer} id="outer-" keepMounted calls={calls}>
            <Overlay kind={inner} id="inner-" calls={calls} />
          </Overlay>,
        );
        await settle(() => expect(screen.queryByTestId("inner-popup")).not.toBeNull());
        await act(async () => {
          show("inner-");
          // The browser performs it: the Popup's ref is detached.
          expect(isShown("inner-")).toBe(true);
        });
        expect(calls).toEqual([]);
        // By script: a modal inner dialog makes the page inert.
        await act(async () => byId("outer-trigger").click());
        await shown("outer-");
        await settle(() => expect(screen.queryByTestId("inner-field")).not.toBeNull());
        await shown("inner-");
        await quietPeriod(50, "the inner popup is hidden again");
        expect(isShown("outer-")).toBe(true);
        expect(isShown("inner-")).toBe(true);
        expect(calls).toEqual([
          ["outer-action", true, "activate", "click"],
          ["inner-action", true, "platform", undefined],
        ]);
        // On top of its container, but for a dialog in a dialog: it was in the top layer first and
        // is not shown again, so the container covers it (3.9.18 item 8: not supported).
        const field = byId("inner-field");
        const { left, top, width, height } = field.getBoundingClientRect();
        if (!(outer === "Dialog" && inner === "Dialog")) {
          expect(document.elementFromPoint(left + width / 2, top + height / 2)).toBe(field);
        }
        expect(
          error.mock.calls.filter(([m]) => String(m).includes("`open` attribute")),
        ).toHaveLength(0);
      });
});

describe("the open attribute", () => {
  it("written, then a Trigger click: shown again as a modal dialog, Escape works", async () => {
    const error = silenceErrors();
    const calls: Call[] = [];
    render(<Overlay kind="AlertDialog" calls={calls} />);
    dialogOf().setAttribute("open", "");
    await act(async () => byId("trigger").click());
    await settle(() => expect(dialogOf().matches(":modal")).toBe(true));
    expect(dialogOf().open).toBe(true);
    await settle(() => expect(popupOf().contains(document.activeElement)).toBe(true));
    expect(error).toHaveBeenCalledWith(expect.stringContaining("by writing its `open` attribute"));
    await user.keyboard("{Escape}");
    await hidden();
    await settle(() => expect(calls).toHaveLength(2));
    expect(calls.map(([channel, next]) => [channel, next])).toEqual([
      ["action", true],
      ["fact", false],
    ]);
  });

  it("removed from a modal dialog: the Popup's next commit shows it again, the page usable after a close", async () => {
    const error = silenceErrors();
    const calls: Call[] = [];
    const ui = (children?: ReactNode) => (
      <Overlay kind="Dialog" calls={calls}>
        {children}
      </Overlay>
    );
    const { rerender } = render(ui());
    await user.click(byId("trigger"));
    await shown();
    dialogOf().removeAttribute("open");
    rerender(ui("changed"));
    await shown();
    expect(dialogOf().matches(":modal")).toBe(true);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("`open` attribute was removed"));
    await user.click(byId("close"));
    await hidden();
    expect(dialogOf().matches(":modal")).toBe(false);
    await user.click(byId("trigger"));
    await shown();
    expect(calls.map(([channel, next]) => [channel, next])).toEqual([
      ["action", true],
      ["action", false],
      ["action", true],
    ]);
  });
});

for (const kind of dialogs)
  it(`${kind}: the open attribute removed, then closed through state: the page is not inert, one report`, async () => {
    silenceErrors();
    const calls: Call[] = [];
    render(
      <>
        <button type="button" data-testid="outside">
          Outside
        </button>
        <Overlay kind={kind} calls={calls} />
      </>,
    );
    await user.click(byId("trigger"));
    await shown();
    dialogOf().removeAttribute("open");
    // The Close part is not rendered visibly any more: by script.
    await act(async () => byId("close").click());
    await settle(() => expect(dialogOf().matches(":modal")).toBe(false));
    expect(dialogOf().open).toBe(false);
    byId("outside").focus();
    expect(byId("outside")).toHaveFocus();
    await quietPeriod(50, "the close is reported again");
    expect(calls.map(([channel, next]) => [channel, next])).toEqual([
      ["action", true],
      ["action", false],
    ]);
    await user.click(byId("trigger"));
    await shown();
    expect(dialogOf().matches(":modal")).toBe(true);
  });

it("a focus handler inside the library's show closes and shows the dialog: the close keeps its value", async () => {
  const fact = vi.fn<(open: boolean, details: { returnValue?: string | undefined }) => void>();
  let calls = 0;
  const onFocus = () => {
    if (calls++ > 0) return;
    dialogOf().close("v");
    dialogOf().showModal();
  };
  render(
    <Dialog.Root defaultOpen={false} openChangeAction={byKind(undefined, fact)}>
      <Dialog.Trigger data-testid="trigger">Trigger</Dialog.Trigger>
      <Dialog.Popup data-testid="popup" aria-label="popup" onFocus={onFocus}>
        <input />
      </Dialog.Popup>
    </Dialog.Root>,
  );
  await user.click(byId("trigger"));
  await settle(() => expect(fact).toHaveBeenCalled());
  await quietPeriod(50, "a second report");
  expect(calls).toBeGreaterThan(0);
  expect(fact.mock.calls.map(([open, { returnValue }]) => [open, returnValue])).toEqual([
    [false, "v"],
  ]);
  expect(dialogOf().open).toBe(false);
});

describe("a script inside the library's own show", () => {
  let openDialog: () => void;
  /** A Popover (around nothing) that the Dialog's show hides first, and whose handler runs `onHide`. */
  function App({ onHide }: { onHide: () => void }) {
    const [open, setOpen] = useState(false);
    openDialog = () => setOpen(true);
    return (
      <>
        <Popover.Root defaultOpen openChangeAction={byKind(undefined, onHide)}>
          <Popover.Popup data-testid="other" aria-label="other">
            other
          </Popover.Popup>
        </Popover.Root>
        <Dialog.Root open={open} openChangeAction={setOpen}>
          <Dialog.Popup data-testid="popup" aria-label="popup">
            <input data-testid="field" />
          </Dialog.Popup>
        </Dialog.Root>
      </>
    );
  }
  for (const [how, run, errors] of [
    ["showModal()", () => dialogOf().showModal(), 0],
    ["the open attribute", () => dialogOf().setAttribute("open", ""), 1],
  ] as const)
    it(`${how} from the handler of a popover it hides: the library's show, modal`, async () => {
      const error = silenceErrors();
      const onHide = vi.fn(run);
      render(<App onHide={onHide} />);
      await settle(() => expect(byId("other").matches(":popover-open")).toBe(true));
      await act(async () => openDialog());
      await settle(() => expect(dialogOf().matches(":modal")).toBe(true));
      expect(dialogOf().open).toBe(true);
      expect(onHide).toHaveBeenCalledTimes(1);
      expect(byId("field")).toHaveFocus();
      expect(error.mock.calls.filter(([m]) => String(m).includes("`open` attribute"))).toHaveLength(
        errors,
      );
    });
});

it.runIf(supportsInterestFor)("an interestfor button opens a Popover as 'activate'", async () => {
  addStyle("button { interest-delay: 0s; }");
  const calls: Call[] = [];
  render(
    <>
      <button type="button" data-testid="interest">
        Interest
      </button>
      <Overlay kind="Popover" calls={calls} />
    </>,
  );
  byId("interest").setAttribute("interestfor", popupOf().id);
  await user.hover(byId("interest"));
  await shown();
  expect(calls).toEqual([["action", true, "activate", "beforetoggle"]]);
});
