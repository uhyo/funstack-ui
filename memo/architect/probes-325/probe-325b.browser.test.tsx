// PROBE 2 for #325 (memo/architect/325-notes.md): the cases the first probe left out. A script's
// open while a library open or close is pending, inside a layer that is not shown, and an invoker
// in a shadow tree. Nothing is asserted: the last test throws the rows.
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, it } from "vitest";
import { Dialog } from "../dialog/index.js";
import { Popover } from "../popover/index.js";
import { sleep } from "./browser-helpers.js";
import { browserName } from "./engine.js";

const lines: string[] = [];
const flush = (ms = 60): Promise<void> =>
  act(async () => {
    await sleep(ms);
  });
const tag = (value: unknown): string =>
  value === null || value === undefined
    ? String(value)
    : value instanceof Element
      ? (value.getAttribute("data-testid") ?? (value.id || value.tagName.toLowerCase()))
      : String(value);
interface Details {
  readonly reason: string;
  readonly event: Event | undefined;
}
const describeCall = (channel: string, next: boolean, d: Details): string => {
  const e = d.event;
  const source = e !== undefined && "source" in e ? tag((e as ToggleEvent).source) : "n/a";
  return `${channel}(${next},${d.reason},${e === undefined ? "no event" : `${e.type} source=${source}`})`;
};
const el = (id: string): HTMLElement => screen.getByTestId(id);
const attempt = async (body: () => unknown): Promise<string> => {
  try {
    await act(async () => {
      await body();
    });
    return "";
  } catch (error) {
    return ` THROWN ${(error as Error).name}`;
  }
};

type Kind = "popover" | "dialog";
const shown = (kind: Kind, element: HTMLElement): boolean =>
  kind === "popover" ? element.matches(":popover-open") : (element as HTMLDialogElement).open;
const scriptShow = (kind: Kind, element: HTMLElement): void => {
  if (kind === "popover") element.showPopover();
  else (element as HTMLDialogElement).showModal();
};

function One({
  kind,
  calls,
  action,
  keepMounted,
  id = "",
  children,
}: {
  kind: Kind;
  calls: string[];
  action?: (next: boolean) => unknown;
  keepMounted?: boolean;
  id?: string;
  children?: ReactNode;
}): ReactNode {
  const props = {
    defaultOpen: false,
    openChangeAction: (next: boolean, d: Details) => {
      calls.push(describeCall(`${id}action`, next, d));
      return action?.(next);
    },
    onOpenChange: (next: boolean, d: Details) => {
      calls.push(describeCall(`${id}handler`, next, d));
    },
  };
  return kind === "popover" ? (
    <Popover.Root {...props}>
      <Popover.Trigger data-testid={`${id}trigger`}>t</Popover.Trigger>
      <Popover.Popup data-testid={`${id}popup`} keepMounted={keepMounted}>
        <Popover.Close data-testid={`${id}close`}>x</Popover.Close>
        {children}
      </Popover.Popup>
    </Popover.Root>
  ) : (
    <Dialog.Root {...props}>
      <Dialog.Trigger data-testid={`${id}trigger`}>t</Dialog.Trigger>
      <Dialog.Popup data-testid={`${id}popup`} keepMounted={keepMounted}>
        <Dialog.Title>d</Dialog.Title>
        <Dialog.Close data-testid={`${id}close`}>x</Dialog.Close>
        {children}
      </Dialog.Popup>
    </Dialog.Root>
  );
}

describe("pending", () => {
  for (const kind of ["popover", "dialog"] as const) {
    it(`${kind}: a script's show while a library open is pending`, async () => {
      const calls: string[] = [];
      let resolve!: () => void;
      const gate = new Promise<void>((r) => (resolve = r));
      const view = render(<One kind={kind} calls={calls} action={(next) => (next ? gate : undefined)} />);
      await act(async () => el("trigger").click());
      await flush();
      const thrown = await attempt(() => scriptShow(kind, el("popup")));
      await flush();
      const during = `shown=${shown(kind, el("popup"))}`;
      await act(async () => resolve());
      await flush();
      lines.push(
        `P325b|${kind}|script show during a pending open|${calls.join(" ; ")}${thrown}|during: ${during}, after: shown=${shown(kind, el("popup"))}`,
      );
      if (kind === "dialog") (el("popup") as HTMLDialogElement).close();
      view.unmount();
    });
    it(`${kind}: a script's show while a part's close is pending`, async () => {
      const calls: string[] = [];
      let resolve!: () => void;
      const gate = new Promise<void>((r) => (resolve = r));
      const view = render(<One kind={kind} calls={calls} action={(next) => (next ? undefined : gate)} />);
      await act(async () => el("trigger").click());
      await flush();
      await act(async () => el("close").click());
      await flush();
      calls.length = 0;
      const thrown = await attempt(() => scriptShow(kind, el("popup")));
      const thrown2 =
        kind === "dialog"
          ? await attempt(() => (el("popup") as HTMLDialogElement).show())
          : await attempt(() => el("popup").togglePopover(true));
      await flush();
      const during = `shown=${shown(kind, el("popup"))}`;
      await act(async () => resolve());
      await flush();
      lines.push(
        `P325b|${kind}|script show during a pending close|${calls.join(" ; ") || "(no call)"}${thrown} / second call (show() or togglePopover(true))${thrown2 || " ok"}|during: ${during}, after: shown=${shown(kind, el("popup"))}`,
      );
      view.unmount();
    });
    it(`${kind}: a script's show right after a dismissal (its hide not over)`, async () => {
      const calls: string[] = [];
      const view = render(<One kind={kind} calls={calls} />);
      await act(async () => el("trigger").click());
      await flush();
      calls.length = 0;
      const thrown = await attempt(() => {
        if (kind === "popover") el("popup").hidePopover();
        else (el("popup") as HTMLDialogElement).close();
        scriptShow(kind, el("popup"));
      });
      await flush();
      lines.push(
        `P325b|${kind}|script hide then show in one task|${calls.join(" ; ") || "(no call)"}${thrown}|after: shown=${shown(kind, el("popup"))}`,
      );
      if (kind === "dialog" && shown(kind, el("popup"))) (el("popup") as HTMLDialogElement).close();
      view.unmount();
    });
  }
});

describe("layer", () => {
  for (const outer of ["popover", "dialog"] as const)
    for (const inner of ["popover", "dialog"] as const)
      for (const keepMounted of [true, false]) {
        it(`${inner} inside a closed ${outer}${keepMounted ? " keepMounted" : ""}`, async () => {
          const calls: string[] = [];
          const view = render(
            <One kind={outer} calls={calls} keepMounted={keepMounted} id="outer-">
              <One kind={inner} calls={calls} id="inner-" />
            </One>,
          );
          await flush();
          const popup = screen.queryByTestId("inner-popup");
          if (popup === null) {
            lines.push(`P325b|${inner} in closed ${outer} keepMounted=${keepMounted}|inner Popup not in the DOM`);
            view.unmount();
            return;
          }
          const thrown = await attempt(() => scriptShow(inner, popup));
          await flush();
          const first = `${calls.join(" ; ") || "(no call)"}${thrown} => inner shown=${shown(inner, popup)} modal=${popup.matches(":modal")} rendered=${popup.getClientRects().length > 0}`;
          calls.length = 0;
          await act(async () => el("outer-trigger").click());
          await flush(120);
          const second = `${calls.join(" ; ") || "(no call)"} => outer shown=${shown(outer, el("outer-popup"))} inner shown=${shown(inner, el("inner-popup"))} rendered=${el("inner-popup").getClientRects().length > 0}`;
          lines.push(
            `P325b|${inner} in closed ${outer} keepMounted=${keepMounted}|script show: ${first}|then the outer Trigger: ${second}`,
          );
          for (const id of ["inner-popup", "outer-popup"]) {
            const d = screen.queryByTestId(id);
            if (d instanceof HTMLDialogElement && d.open) d.close();
          }
          view.unmount();
        });
      }
});

describe("shadow", () => {
  for (const kind of ["popover", "dialog"] as const)
    for (const how of ["popoverTargetElement", "commandForElement"] as const) {
      if (kind === "dialog" && how === "popoverTargetElement") continue;
      it(`${kind}: an invoker inside a shadow tree, ${how}`, async () => {
        const calls: string[] = [];
        const view = render(
          <>
            <One kind={kind} calls={calls} />
            <div data-testid="host" />
          </>,
        );
        await flush();
        const host = el("host");
        const root = host.attachShadow({ mode: "open" });
        const button = document.createElement("button");
        button.textContent = "inner";
        root.append(button);
        const popup = el("popup");
        const seen: string[] = [];
        for (const type of ["command", "beforetoggle"])
          popup.addEventListener(type, (event) => {
            seen.push(`${type}:source=${tag((event as ToggleEvent).source)}`);
          });
        if (how === "popoverTargetElement") button.popoverTargetElement = popup;
        else {
          (button as unknown as { commandForElement: Element }).commandForElement = popup;
          button.setAttribute("command", kind === "popover" ? "show-popover" : "show-modal");
        }
        const reflects = `button.${how} reads ${tag((button as unknown as Record<string, unknown>)[how])}`;
        await act(async () => button.click());
        await flush();
        const open = `${calls.join(" ; ") || "(no call)"} [${seen.join(" ")}] shown=${shown(kind, popup)}`;
        calls.length = 0;
        seen.length = 0;
        if (kind === "popover") {
          if (how === "commandForElement") button.setAttribute("command", "hide-popover");
          await act(async () => button.click());
          await flush();
        }
        lines.push(
          `P325b|${kind} shadow invoker ${how}|${reflects}|open: ${open}|close: ${calls.join(" ; ") || "(no call)"} [${seen.join(" ")}]`,
        );
        if (kind === "dialog" && (popup as HTMLDialogElement).open) (popup as HTMLDialogElement).close();
        view.unmount();
      });
    }
});

describe("zz dump", () => {
  it("prints", () => {
    throw new Error(`\nP325b-BEGIN ${browserName}\n${lines.join("\n")}\nP325b-END\n`);
  });
});
