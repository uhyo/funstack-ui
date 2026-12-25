// PROBE for #325, kept for the record (memo/architect/325-notes.md). To run it: copy to
// packages/ui/src/__tests__/probe-325.browser.test.tsx. In CI the third run skipped the platform
// and popover-family blocks (describe.skip) to stay inside the job's 10 minutes.
// TEMPORARY PROBE for #325 (not for master): what happens when a script, rather than the user,
// opens or closes an overlay. Nothing is asserted: every row prints one `P325|` line.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, it } from "vitest";
import { mouse } from "./browser-commands.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { Popover } from "../popover/index.js";
import { sleep } from "./browser-helpers.js";
import { user } from "./browser-user.js";
import { browserName, supportsInterestFor } from "./engine.js";

// Park the pointer: a HoverCard Trigger rendered under it would open by itself.
beforeEach(async () => {
  await mouse.move(600, 500);
});

const lines: string[] = [];
const out = (line: string): void => {
  lines.push(line);
};

const flush = (ms = 40): Promise<void> =>
  act(async () => {
    await sleep(ms);
  });

const tag = (value: unknown): string => {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (value instanceof Element) {
    return value.getAttribute("data-testid") ?? value.id ?? value.tagName.toLowerCase();
  }
  return String(value);
};

const describeEvent = (event: Event | undefined): string => {
  if (event === undefined) return "event=undefined";
  const source = "source" in event ? tag((event as ToggleEvent).source) : "n/a";
  return `event=${event.type}(source=${source},trusted=${event.isTrusted},prevented=${event.defaultPrevented})`;
};

type Mode = "jsfree" | "uncontrolled" | "controlled";
const modes: readonly Mode[] = ["jsfree", "uncontrolled", "controlled"];

interface Details {
  readonly reason: string;
  readonly event: Event | undefined;
  readonly returnValue?: string | undefined;
}
interface RootProps {
  open?: boolean;
  defaultOpen?: boolean;
  openChangeAction?: (next: boolean, details: Details) => void;
  onOpenChange?: (next: boolean, details: Details) => void;
}

let bump: () => void = () => {};

function Wrap({
  mode,
  calls,
  children,
}: {
  mode: Mode;
  calls: string[];
  children: (rootProps: RootProps, tick: number) => ReactNode;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);
  bump = () => setTick((t) => t + 1);
  const record =
    (channel: string) =>
    (next: boolean, details: Details): void => {
      const rv =
        "returnValue" in details ? `,returnValue=${JSON.stringify(details.returnValue)}` : "";
      calls.push(
        `${channel}(${next},reason=${details.reason},${describeEvent(details.event)}${rv})`,
      );
      if (mode === "controlled") setOpen(next);
    };
  const rootProps: RootProps =
    mode === "jsfree"
      ? {}
      : mode === "uncontrolled"
        ? {
            defaultOpen: false,
            openChangeAction: record("action"),
            onOpenChange: record("handler"),
          }
        : { open, openChangeAction: record("action"), onOpenChange: record("handler") };
  return (
    <div style={{ padding: 40 }}>
      {children(rootProps, tick)}
      <output data-testid="committed">{mode === "controlled" ? String(open) : "-"}</output>
      <button type="button" data-testid="plain">
        plain
      </button>
      <button type="button" data-testid="foreign">
        foreign
      </button>
    </div>
  );
}

const popup = (): HTMLElement => screen.getByTestId("popup");
const el = (id: string): HTMLElement => screen.getByTestId(id);

// --------------------------------------------------------------------------------------------
// 1. The platform alone
// --------------------------------------------------------------------------------------------

describe("platform", () => {
  it("ToggleEvent.source and cancelability", async () => {
    const host = document.createElement("div");
    host.innerHTML = `<div id="rp" popover>p<button id="rin">in</button></div>
      <button id="rplain">plain</button>
      <button id="rpt" popovertarget="rp">pt</button>
      <button id="rcf" commandfor="rp" command="toggle-popover">cf</button>
      <dialog id="rd"><button id="rdin">in</button></dialog>
      <button id="rdcf" commandfor="rd" command="show-modal">dcf</button>
      <button id="rdclose" commandfor="rd" command="close">dclose</button>`;
    document.body.append(host);
    const $ = (id: string): HTMLElement => document.getElementById(id)!;
    const p = $("rp");
    const d = $("rd") as HTMLDialogElement;
    let log: string[] = [];
    const listen = (target: HTMLElement, name: string): void => {
      for (const type of ["beforetoggle", "toggle", "command", "cancel", "close"]) {
        target.addEventListener(type, (event) => {
          if (event.target !== target) return;
          const toggle = event as ToggleEvent;
          const state = "newState" in event ? `:${toggle.newState}` : "";
          const source = "source" in event ? tag(toggle.source) : "n/a";
          log.push(
            `${name}.${type}${state}[cancelable=${event.cancelable},source=${source},trusted=${event.isTrusted}]`,
          );
        });
      }
    };
    listen(p, "p");
    listen(d, "d");
    const row = async (name: string, op: () => unknown): Promise<void> => {
      log = [];
      let thrown = "";
      try {
        await op();
      } catch (error) {
        thrown = ` THROWN ${(error as Error).name}: ${(error as Error).message}`;
      }
      await sleep(40);
      out(
        `P325|platform|${name}|${log.join(" ")}${thrown}|p=${p.matches(":popover-open")} d.open=${d.open} d:modal=${d.matches(":modal")}`,
      );
    };
    out(
      `P325|platform|support|"source" in ToggleEvent.prototype=${"source" in ToggleEvent.prototype} showPopover.length=${HTMLElement.prototype.showPopover.length} showModal.length=${HTMLDialogElement.prototype.showModal.length} CommandEvent=${"CommandEvent" in globalThis} interestfor=${supportsInterestFor} closedBy=${"closedBy" in HTMLDialogElement.prototype} requestClose=${"requestClose" in HTMLDialogElement.prototype} UA=${navigator.userAgent}`,
    );
    await row("showPopover()", () => p.showPopover());
    await row("hidePopover()", () => p.hidePopover());
    await row("showPopover({source:plain})", () => p.showPopover({ source: $("rplain") }));
    await row("togglePopover({source:plain}) [close]", () =>
      p.togglePopover({ source: $("rplain") }),
    );
    await row("togglePopover({source:pt}) [open, script names the invoker]", () =>
      p.togglePopover({ source: $("rpt") }),
    );
    await row("togglePopover() [close]", () => p.togglePopover());
    await row("pt.click() script [open]", () => $("rpt").click());
    await row("pt.click() script [close]", () => $("rpt").click());
    await row("pt real click [open]", () => user.click($("rpt")));
    await row("pt real click [close]", () => user.click($("rpt")));
    await row("cf real click [open]", () => user.click($("rcf")));
    await row("cf real click [close]", () => user.click($("rcf")));
    await row("cf.click() script [open]", () => $("rcf").click());
    await row("Escape [close]", () => user.keyboard("{Escape}"));

    await row("dialog.showModal()", () => d.showModal());
    await row("dialog.close('v')", () => d.close("v"));
    await row("dialog.show()", () => d.show());
    await row("dialog.requestClose('r')", () => d.requestClose("r"));
    await row("dialog.setAttribute('open')", () => d.setAttribute("open", ""));
    await row("dialog.removeAttribute('open')", () => d.removeAttribute("open"));
    await row("dialog show-modal command, real click", () => user.click($("rdcf")));
    await row("dialog close command, script click", () => $("rdclose").click());
    await row("dialog.showModal() then removeAttribute('open')", () => {
      d.showModal();
      d.removeAttribute("open");
    });
    await row("dialog.showModal() again after the attribute removal", () => d.showModal());
    await row("dialog.close()", () => d.close());

    // Is the opening beforetoggle of a dialog honoured when cancelled?
    const prevent = (event: Event): void => {
      if ((event as ToggleEvent).newState === "open") event.preventDefault();
    };
    d.addEventListener("beforetoggle", prevent);
    await row("dialog.showModal() with beforetoggle.preventDefault()", () => d.showModal());
    if (d.open) d.close();
    await row("dialog.show() with beforetoggle.preventDefault()", () => d.show());
    if (d.open) d.close();
    await row("dialog show-modal command with beforetoggle.preventDefault()", () =>
      user.click($("rdcf")),
    );
    if (d.open) d.close();
    await row("dialog.setAttribute('open') with beforetoggle.preventDefault()", () =>
      d.setAttribute("open", ""),
    );
    d.removeAttribute("open");
    d.removeEventListener("beforetoggle", prevent);
    // And of a popover (the documented one).
    p.addEventListener("beforetoggle", prevent);
    await row("showPopover() with beforetoggle.preventDefault()", () => p.showPopover());
    p.removeEventListener("beforetoggle", prevent);
    await sleep(40);
    host.remove();
  });
});

// --------------------------------------------------------------------------------------------
// 2. The popover family
// --------------------------------------------------------------------------------------------

interface Kind {
  readonly name: string;
  readonly render: (rootProps: RootProps, tick: number) => ReactNode;
  /** Opens the popup the way a user does. */
  readonly open: () => Promise<void>;
}

const clickTrigger = (): Promise<void> => user.click(el("trigger"));

const popoverKinds: readonly Kind[] = [
  {
    name: "Popover",
    render: (rootProps, tick) => (
      <Popover.Root {...rootProps}>
        <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
        <Popover.Popup data-testid="popup" data-tick={tick}>
          <span data-testid="content">content</span>
          <Popover.Close data-testid="close">Done</Popover.Close>
        </Popover.Popup>
      </Popover.Root>
    ),
    open: clickTrigger,
  },
  {
    name: "Menu",
    render: (rootProps, tick) => (
      <Menu.Root {...rootProps}>
        <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
        <Menu.Popup data-testid="popup" data-tick={tick}>
          <Menu.Item data-testid="content">Rename</Menu.Item>
          <Menu.Item>Delete</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
    open: clickTrigger,
  },
  {
    name: "HoverCard",
    render: (rootProps, tick) => (
      <HoverCard.Root {...rootProps} delay={0} closeDelay={2000}>
        <HoverCard.Trigger
          data-testid="trigger"
          href="#ada"
          onClick={(event) => event.preventDefault()}
        >
          @ada
        </HoverCard.Trigger>
        <HoverCard.Popup data-testid="popup" data-tick={tick}>
          <span data-testid="content">content</span>
        </HoverCard.Popup>
      </HoverCard.Root>
    ),
    open: () => user.hover(el("trigger")),
  },
  {
    name: "Combobox",
    render: (rootProps, tick) => (
      <Combobox.Root {...rootProps}>
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Input data-testid="input" />
        <Combobox.Trigger data-testid="trigger" aria-label="Show all" />
        <Combobox.Popup data-testid="popup" data-tick={tick}>
          <Combobox.List data-testid="content">
            <Combobox.Option value="jp">Japan</Combobox.Option>
            <Combobox.Option value="fr">France</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
    open: clickTrigger,
  },
  {
    name: "MultiSelect",
    render: (rootProps, tick) => (
      <MultiSelect.Root {...rootProps}>
        <MultiSelect.Label>Toppings</MultiSelect.Label>
        <MultiSelect.Trigger data-testid="trigger">
          <MultiSelect.Value placeholder="Choose" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="popup" data-tick={tick}>
          <MultiSelect.List data-testid="content">
            <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
            <MultiSelect.Option value="olive">Olive</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
    open: clickTrigger,
  },
  {
    name: "NavigationMenu",
    render: (rootProps, tick) => (
      <NavigationMenu.Root aria-label="Main">
        <NavigationMenu.List>
          <NavigationMenu.Item {...rootProps}>
            <NavigationMenu.Trigger data-testid="trigger">Products</NavigationMenu.Trigger>
            <NavigationMenu.Popup data-testid="popup" data-tick={tick}>
              <span data-testid="content">content</span>
              <NavigationMenu.Link href="#analytics">Analytics</NavigationMenu.Link>
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    ),
    open: clickTrigger,
  },
];

const isPopoverOpen = (): boolean => popup().matches(":popover-open");

async function waitFor(check: () => boolean, timeout = 1500): Promise<boolean> {
  const start = performance.now();
  while (!check()) {
    if (performance.now() - start > timeout) return false;
    await flush(30);
  }
  return true;
}

interface PopoverOp {
  readonly name: string;
  /** Open the popup first, as a user would. */
  readonly fromOpen: boolean;
  readonly chromiumOnly?: boolean;
  readonly run: () => unknown;
}

const invoker = (attributes: Record<string, string>): HTMLElement => {
  const button = el("foreign");
  for (const [name, value] of Object.entries(attributes)) button.setAttribute(name, value);
  return button;
};

const popoverOps: readonly PopoverOp[] = [
  { name: "script showPopover()", fromOpen: false, run: () => popup().showPopover() },
  {
    name: "script showPopover({source: a plain button})",
    fromOpen: false,
    run: () => popup().showPopover({ source: el("plain") }),
  },
  {
    name: "script showPopover({source: the Trigger})",
    fromOpen: false,
    run: () => popup().showPopover({ source: el("trigger") }),
  },
  { name: "script togglePopover()", fromOpen: false, run: () => popup().togglePopover() },
  {
    name: "script togglePopover({source: a plain button})",
    fromOpen: false,
    run: () => popup().togglePopover({ source: el("plain") }),
  },
  {
    name: "invoker popovertarget, real click",
    fromOpen: false,
    run: () => user.click(invoker({ popovertarget: popup().id })),
  },
  {
    name: "invoker popovertarget, script .click()",
    fromOpen: false,
    run: () => invoker({ popovertarget: popup().id }).click(),
  },
  {
    name: "invoker commandfor show-popover, real click",
    fromOpen: false,
    run: () => user.click(invoker({ commandfor: popup().id, command: "show-popover" })),
  },
  {
    name: "interest (interestfor button, real hover)",
    fromOpen: false,
    chromiumOnly: true,
    run: async () => {
      const button = invoker({ interestfor: popup().id });
      button.style.setProperty("interest-delay", "0s");
      await user.hover(button);
      await waitFor(isPopoverOpen, 1000);
    },
  },
  { name: "script hidePopover()", fromOpen: true, run: () => popup().hidePopover() },
  { name: "script togglePopover()", fromOpen: true, run: () => popup().togglePopover() },
  {
    name: "script togglePopover({source: a plain button})",
    fromOpen: true,
    run: () => popup().togglePopover({ source: el("plain") }),
  },
  {
    name: "invoker popovertarget, script .click()",
    fromOpen: true,
    run: () => invoker({ popovertarget: popup().id }).click(),
  },
  {
    name: "invoker commandfor hide-popover, script .click()",
    fromOpen: true,
    run: () => invoker({ commandfor: popup().id, command: "hide-popover" }).click(),
  },
  { name: "Escape (real key)", fromOpen: true, run: () => user.keyboard("{Escape}") },
];

describe("popover family", () => {
  for (const kind of popoverKinds)
    for (const mode of modes)
      for (const op of popoverOps) {
        if (op.chromiumOnly === true && !supportsInterestFor) continue;
        it(`${kind.name} ${mode} ${op.fromOpen ? "open" : "closed"}: ${op.name}`, async () => {
          const calls: string[] = [];
          const view = render(
            <Wrap mode={mode} calls={calls}>
              {kind.render}
            </Wrap>,
          );
          await flush();
          let note = "";
          if (op.fromOpen) {
            await kind.open();
            if (!(await waitFor(isPopoverOpen))) note = " (COULD NOT OPEN FIRST)";
            await flush();
            calls.length = 0;
          }
          let thrown = "";
          try {
            await act(async () => {
              await op.run();
            });
          } catch (error) {
            thrown = ` THROWN ${(error as Error).name}: ${(error as Error).message}`;
          }
          await flush(80);
          out(
            `P325|${kind.name}|${mode}|${op.fromOpen ? "open" : "closed"}|${op.name}${note}|${calls.join(" ; ") || "(no call)"}${thrown}|shown=${isPopoverOpen()} committed=${el("committed").textContent} content=${screen.queryByTestId("content") !== null}`,
          );
          view.unmount();
        });
      }
});

// --------------------------------------------------------------------------------------------
// 3. Dialog, AlertDialog, Drawer
// --------------------------------------------------------------------------------------------

interface DialogKind {
  readonly name: string;
  readonly render: (rootProps: RootProps, tick: number) => ReactNode;
}

const dialogKinds: readonly DialogKind[] = [
  {
    name: "Dialog",
    render: (rootProps, tick) => (
      <Dialog.Root {...rootProps}>
        <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
        <Dialog.Popup data-testid="popup" data-tick={tick}>
          <Dialog.Title>Edit</Dialog.Title>
          <span data-testid="content">content</span>
          <Dialog.Close data-testid="close" value="x">
            Cancel
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    name: "Dialog modal={false}",
    render: (rootProps, tick) => (
      <Dialog.Root {...rootProps} modal={false}>
        <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
        <Dialog.Popup data-testid="popup" data-tick={tick}>
          <Dialog.Title>Edit</Dialog.Title>
          <span data-testid="content">content</span>
          <Dialog.Close data-testid="close" value="x">
            Cancel
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    name: "Dialog keepMounted",
    render: (rootProps, tick) => (
      <Dialog.Root {...rootProps}>
        <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
        <Dialog.Popup data-testid="popup" data-tick={tick} keepMounted>
          <Dialog.Title>Edit</Dialog.Title>
          <span data-testid="content">content</span>
          <Dialog.Close data-testid="close" value="x">
            Cancel
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    name: "AlertDialog",
    render: (rootProps, tick) => (
      <AlertDialog.Root {...rootProps}>
        <AlertDialog.Trigger data-testid="trigger">Delete</AlertDialog.Trigger>
        <AlertDialog.Popup data-testid="popup" data-tick={tick}>
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <AlertDialog.Description>It cannot be undone.</AlertDialog.Description>
          <span data-testid="content">content</span>
          <AlertDialog.Cancel data-testid="close" value="x">
            Cancel
          </AlertDialog.Cancel>
          <AlertDialog.Action value="ok">Delete</AlertDialog.Action>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  },
  {
    name: "Drawer",
    render: (rootProps, tick) => (
      <Drawer.Root {...rootProps}>
        <Drawer.Trigger data-testid="trigger">Filters</Drawer.Trigger>
        <Drawer.Popup data-testid="popup" data-tick={tick}>
          <Drawer.Title>Filters</Drawer.Title>
          <span data-testid="content">content</span>
          <Drawer.Close data-testid="close" value="x">
            Done
          </Drawer.Close>
        </Drawer.Popup>
      </Drawer.Root>
    ),
  },
];

const dialog = (): HTMLDialogElement => popup() as HTMLDialogElement;

const focusWhere = (): string => {
  const active = document.activeElement;
  if (active === null || active === document.body) return "body";
  if (active === dialog()) return "dialog";
  if (dialog().contains(active)) return `in-dialog(${tag(active)})`;
  return tag(active);
};

const snapshot = (): string => {
  const d = dialog();
  const content = screen.queryByTestId("content");
  const visible = content !== null && content.getClientRects().length > 0;
  return `open=${d.open} :modal=${d.matches(":modal")} committed=${el("committed").textContent} trigger[data-open]=${el("trigger").hasAttribute("data-open")} content=${content === null ? "absent" : visible ? "visible" : "hidden"} focus=${focusWhere()} returnValue=${JSON.stringify(d.returnValue)}`;
};

interface DialogOp {
  readonly name: string;
  readonly fromOpen: boolean;
  readonly run: () => unknown;
}

const dialogOps: readonly DialogOp[] = [
  { name: "script showModal()", fromOpen: false, run: () => dialog().showModal() },
  { name: "script show()", fromOpen: false, run: () => dialog().show() },
  {
    name: "script setAttribute('open')",
    fromOpen: false,
    run: () => dialog().setAttribute("open", ""),
  },
  {
    name: "invoker commandfor show-modal, real click",
    fromOpen: false,
    run: () => user.click(invoker({ commandfor: dialog().id, command: "show-modal" })),
  },
  { name: "script close('v')", fromOpen: true, run: () => dialog().close("v") },
  { name: "script requestClose('r')", fromOpen: true, run: () => dialog().requestClose("r") },
  {
    name: "script removeAttribute('open')",
    fromOpen: true,
    run: () => dialog().removeAttribute("open"),
  },
  {
    name: "invoker commandfor close, script .click() from inside",
    fromOpen: true,
    run: () => {
      // Inside the dialog: a modal dialog makes the rest of the page inert.
      const button = document.createElement("button");
      button.setAttribute("commandfor", dialog().id);
      button.setAttribute("command", "close");
      button.value = "c";
      dialog().append(button);
      button.click();
      button.remove();
    },
  },
];

type After = "rerender" | "escape" | "trigger";
const afters: readonly After[] = ["rerender", "escape", "trigger"];

describe("dialog family", () => {
  for (const kind of dialogKinds)
    for (const mode of modes)
      for (const op of dialogOps)
        for (const after of afters) {
          if (after !== "rerender" && op.name.startsWith("invoker")) continue;
          it(`${kind.name} ${mode} ${op.fromOpen ? "open" : "closed"}: ${op.name}, then ${after}`, async () => {
            const calls: string[] = [];
            const warnings: string[] = [];
            const original = { error: console.error, warn: console.warn };
            console.error = (...args: unknown[]) => warnings.push(`error: ${String(args[0])}`);
            console.warn = (...args: unknown[]) => warnings.push(`warn: ${String(args[0])}`);
            const view = render(
              <Wrap mode={mode} calls={calls}>
                {kind.render}
              </Wrap>,
            );
            const steps: string[] = [];
            const step = async (name: string, body: () => unknown): Promise<void> => {
              calls.length = 0;
              let thrown = "";
              try {
                await act(async () => {
                  await body();
                });
              } catch (error) {
                thrown = ` THROWN ${(error as Error).name}: ${(error as Error).message}`;
              }
              await flush(80);
              steps.push(
                `\n    ${name}: ${calls.join(" ; ") || "(no call)"}${thrown} => ${snapshot()}`,
              );
            };
            const rerender = (): Promise<void> =>
              step("an unrelated re-render of the Popup", () => bump());
            const escape = (): Promise<void> =>
              step("Escape (real key)", () => user.keyboard("{Escape}"));
            const trigger = (): Promise<void> =>
              step("Trigger, script click", () => el("trigger").click());
            try {
              await flush();
              el("trigger").focus();
              if (op.fromOpen) await step("Trigger click (real)", clickTrigger);
              await step(op.name, op.run);
              if (after === "rerender") {
                await rerender();
                if (dialog().open || dialog().matches(":modal")) await escape();
              } else if (after === "escape") {
                await escape();
                await rerender();
              } else {
                await trigger();
                await escape();
                await rerender();
              }
              if (dialog().open) await step("Close part, script click", () => el("close").click());
              await trigger();
              await step("Close part, script click", () => screen.queryByTestId("close")?.click());
              out(
                `P325|${kind.name}|${mode}|${op.fromOpen ? "open" : "closed"}|${op.name}, then ${after}|${steps.join("")}${warnings.length > 0 ? `\n    console: ${warnings.join(" // ").slice(0, 600)}` : ""}`,
              );
            } finally {
              console.error = original.error;
              console.warn = original.warn;
              if (dialog().open) dialog().close();
              view.unmount();
            }
          });
        }
});

describe("zz dump", () => {
  // The runner truncates a long error message: one row per failure.
  const chunks = 300;
  for (let index = 0; index < chunks; index++)
    it(`prints ${index}`, () => {
      const size = 1;
      const part = lines.slice(index * size, (index + 1) * size);
      if (part.length === 0) return;
      throw new Error(
        `\nP325-BEGIN ${browserName} ${index}\n${part.join("\n")}\nP325-END ${browserName} ${index}\n`,
      );
    });
});
