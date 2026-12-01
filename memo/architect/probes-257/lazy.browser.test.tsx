// TEMPORARY probe (#257: lazy <ViewTransition> boundary on never-opened Popups).
import { render, screen } from "@testing-library/react";
import {
  addTransitionType,
  startTransition,
  Suspense,
  use,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode, ViewTransitionClass } from "react";
import { describe, it } from "vitest";
import { Dialog } from "../dialog/index.js";
import { Popover } from "../popover/index.js";
import { Menu } from "../menu/index.js";
import {
  addStyle,
  leaveActEnvironment,
  sleep,
  spyViewTransitions,
} from "../__tests__/browser-helpers.js";

const $ = (id: string) => screen.queryByTestId(id);
const report: string[] = [];
const G = globalThis as { __lazy?: string };
function typesOf(arg: unknown): string {
  if (typeof arg !== "object" || arg === null || !("types" in arg)) return "<none>";
  const types = (arg as { types?: Iterable<string> }).types;
  return types
    ? [...types].map((t) => (t.startsWith("fsui-i-") ? "INST" : t.replace("fsui-", ""))).join(",")
    : "<none>";
}
/** Spy that also records, at `ready`, which view-transition pseudo-elements run the probe keyframes. */
function spy() {
  const calls: string[] = [];
  const s = spyViewTransitions((arg) => calls.push(`[${typesOf(arg)}]`));
  const anims = async () => {
    const out: string[] = [];
    for (const [i, t] of s.transitions.entries()) {
      await t.ready.catch(() => {});
      const names = document
        .getAnimations()
        .map((a) => {
          const e = a.effect as KeyframeEffect;
          const n = (a as CSSAnimation).animationName ?? "";
          return e.pseudoElement && n.startsWith("probe")
            ? `${e.pseudoElement.replace(/\(.*\)/, "")}:${n}`
            : null;
        })
        .filter(Boolean);
      out.push(`#${i} ${names.join("+") || "no-class-anim"}`);
    }
    return out.join(" ");
  };
  return { calls, s, anims };
}
const CSS = `
@keyframes probe-in { from { opacity: 0 } }
@keyframes probe-out { to { opacity: 0 } }
::view-transition-new(.fade) { animation: 200ms probe-in both; }
::view-transition-old(.fade) { animation: 200ms probe-out both; }
`;
const MAP = { "fsui-dialog-open": "fade", "fsui-dialog-close": "fade", default: "none" } as const;

type Kind = "dialog" | "popover" | "menu";
function Part({
  kind,
  transition,
  keep,
  children,
}: {
  kind: Kind;
  transition: ViewTransitionClass;
  keep?: boolean;
  children?: ReactNode;
}) {
  if (kind === "popover")
    return (
      <Popover.Root defaultOpen={false}>
        <Popover.Trigger data-testid="trigger">open</Popover.Trigger>
        <Popover.Popup data-testid="popup" transition={transition} keepMounted={keep ?? false}>
          {children ?? "content"}
        </Popover.Popup>
      </Popover.Root>
    );
  if (kind === "menu")
    return (
      <Menu.Root>
        <Menu.Trigger data-testid="trigger">open</Menu.Trigger>
        <Menu.Popup data-testid="popup" transition={transition} keepMounted={keep ?? false}>
          <Menu.Item>one</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    );
  return (
    <Dialog.Root defaultOpen={false}>
      <Dialog.Trigger data-testid="trigger">open</Dialog.Trigger>
      <Dialog.Popup
        data-testid="popup"
        transition={transition}
        keepMounted={keep ?? false}
        aria-label="d"
      >
        {children ?? "content"}
        <Dialog.Close data-testid="close">close</Dialog.Close>
      </Dialog.Popup>
    </Dialog.Root>
  );
}
const isOpen = (kind: Kind) => {
  const el = $("popup");
  if (!el) return false;
  return kind === "dialog" ? (el as HTMLDialogElement).open : el.matches(":popover-open");
};
async function until(check: () => boolean, timeout = 2000) {
  const start = performance.now();
  while (performance.now() - start < timeout) {
    if (check()) return true;
    await new Promise((r) => requestAnimationFrame(r));
  }
  return false;
}

describe("probe 257", () => {
  for (const mode of ["off", "on", "enter", "two"]) {
    // (a) mounting a closed part in a transition / Suspense reveal
    for (const kind of ["dialog", "popover", "menu"] as Kind[])
      for (const keep of [false, true])
        for (const how of ["transition", "suspense"]) {
          it(`${mode} mount ${kind} keep=${keep} ${how}`, async () => {
            leaveActEnvironment();
            G.__lazy = mode;
            const { calls, s } = spy();
            let resolve!: () => void;
            const promise = new Promise<void>((r) => (resolve = r));
            function Late() {
              use(promise);
              return (
                <>
                  <p>table</p>
                  <Part kind={kind} transition="fade" keep={keep} />
                </>
              );
            }
            function Scene() {
              const [shown, setShown] = useState(false);
              return (
                <>
                  <button data-testid="show" onClick={() => startTransition(() => setShown(true))}>
                    show
                  </button>
                  {how === "transition" ? (
                    shown && <Part kind={kind} transition="fade" keep={keep} />
                  ) : (
                    <Suspense fallback={<i>loading</i>}>
                      <Late />
                    </Suspense>
                  )}
                </>
              );
            }
            const view = render(<Scene />);
            await sleep(50);
            if (how === "transition") $("show")!.click();
            else resolve();
            await until(() => $("popup") !== null);
            await sleep(400);
            s.restore();
            report.push(
              `MOUNT ${mode} | ${kind} keep=${keep} ${how} | VT calls: ${calls.length} ${calls.join(" ")}`,
            );
            view.unmount();
            await sleep(50);
          });
        }
    // (b) + (c) first and second open through the Trigger; identity, focus
    for (const kind of ["dialog", "popover", "menu"] as Kind[])
      for (const tr of ["string", "map"]) {
        if (tr === "map" && kind !== "dialog") continue;
        it(`${mode} open ${kind} ${tr}`, async () => {
          leaveActEnvironment();
          G.__lazy = mode;
          const undo = addStyle(CSS);
          const view = render(
            <>
              <p>beside</p>
              <Part kind={kind} transition={tr === "string" ? "fade" : MAP} />
            </>,
          );
          await sleep(50);
          const el0 = $("popup");
          const trig0 = $("trigger");
          const line: string[] = [];
          for (const round of [1, 2]) {
            const sp = spy();
            $("trigger")!.focus();
            $("trigger")!.click();
            const opened = await until(() => isOpen(kind));
            const a = await sp.anims();
            await sleep(450);
            line.push(`open${round}: opened=${opened} VT ${sp.calls.join(" ") || "none"} ${a}`);
            sp.s.restore();
            const sp2 = spy();
            if (kind === "dialog") $("close")!.click();
            else $("trigger")!.click();
            await until(() => !isOpen(kind));
            const b = await sp2.anims();
            await sleep(450);
            line.push(
              `close${round}: VT ${sp2.calls.join(" ") || "none"} ${b} focusOnTrigger=${document.activeElement === $("trigger")}`,
            );
            sp2.s.restore();
          }
          report.push(
            `OPEN ${mode} | ${kind} ${tr} | sameElement=${el0 === $("popup")} sameTrigger=${trig0 === $("trigger")} | ${line.join(" | ")}`,
          );
          undo();
          view.unmount();
          await sleep(50);
        });
      }
    // controlled opens
    for (const how of ["urgent", "parentTransition+type", "parentTransition", "openChangeAction"])
      for (const tr of ["string", "map"]) {
        it(`${mode} controlled ${how} ${tr}`, async () => {
          leaveActEnvironment();
          G.__lazy = mode;
          const undo = addStyle(CSS);
          function Scene() {
            const [open, setOpen] = useState(false);
            const set = (next: boolean) => {
              if (how === "urgent") setOpen(next);
              else
                startTransition(() => {
                  if (how === "parentTransition+type")
                    addTransitionType(next ? "fsui-dialog-open" : "fsui-dialog-close");
                  setOpen(next);
                });
            };
            return (
              <>
                <button data-testid="ext-open" onClick={() => set(true)}>
                  o
                </button>
                <Dialog.Root
                  open={open}
                  onOpenChange={setOpen}
                  {...(how === "openChangeAction" ? { openChangeAction: setOpen } : {})}
                >
                  <Dialog.Trigger data-testid="trigger">open</Dialog.Trigger>
                  <Dialog.Popup
                    data-testid="popup"
                    transition={tr === "string" ? "fade" : MAP}
                    aria-label="d"
                  >
                    content
                    <button data-testid="ext-close" onClick={() => set(false)}>
                      c
                    </button>
                    <Dialog.Close data-testid="close">close</Dialog.Close>
                  </Dialog.Popup>
                </Dialog.Root>
              </>
            );
          }
          const view = render(<Scene />);
          await sleep(50);
          const el0 = $("popup");
          const line: string[] = [];
          for (const round of [1, 2]) {
            const sp = spy();
            $(how === "openChangeAction" ? "trigger" : "ext-open")!.click();
            const opened = await until(() => isOpen("dialog"));
            const a = await sp.anims();
            await sleep(450);
            line.push(`open${round}: opened=${opened} VT ${sp.calls.join(" ") || "none"} ${a}`);
            sp.s.restore();
            $(how === "openChangeAction" ? "close" : "ext-close")!.click();
            await until(() => !isOpen("dialog"));
            await sleep(450);
          }
          report.push(
            `CTRL ${mode} | ${how} ${tr} | sameElement=${el0 === $("popup")} | ${line.join(" | ")}`,
          );
          undo();
          view.unmount();
          await sleep(50);
        });
      }
    // (c) refs and effects on the Popup element
    it(`${mode} identity`, async () => {
      leaveActEnvironment();
      G.__lazy = mode;
      const log: string[] = [];
      function Scene() {
        const ref = useRef<HTMLDialogElement | null>(null);
        useEffect(() => {
          const el = ref.current;
          log.push(`effect:ref=${el ? "el" : "null"}`);
          const on = () => log.push("toggle-heard");
          el?.addEventListener("toggle", on);
          return () => el?.removeEventListener("toggle", on);
        }, []);
        return (
          <Dialog.Root defaultOpen={false}>
            <Dialog.Trigger data-testid="trigger">open</Dialog.Trigger>
            <Dialog.Popup
              data-testid="popup"
              transition="fade"
              aria-label="d"
              ref={(el) => {
                ref.current = el;
                log.push("ref-attach");
                return () => log.push("ref-detach");
              }}
            >
              <input data-testid="field" />
              <Dialog.Close data-testid="close">close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Root>
        );
      }
      const view = render(<Scene />);
      await sleep(50);
      $("trigger")!.focus();
      $("trigger")!.click();
      await until(() => isOpen("dialog"));
      await sleep(400);
      const focusInside = $("popup")!.contains(document.activeElement);
      report.push(`IDENT ${mode} | ${log.join(",")} | focusInsideAfterOpen=${focusInside}`);
      view.unmount();
      await sleep(50);
    });
  }
  it("report", () => {
    G.__lazy = undefined;
    throw new Error("\n" + report.join("\n"));
  });
});
