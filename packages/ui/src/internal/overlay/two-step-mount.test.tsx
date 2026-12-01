// Conventions 5.1 "A closed Popup mounts in two steps" (#257): a library-mode Popup with
// `transition` that is closed in its first render on the client renders nothing in its mount
// commit and its element (inside its boundary) in the sync commit its mount layout effect
// schedules. The view transitions this saves are counted in two-step-mount.browser.test.tsx;
// these rows pin the commits, the refs, the one-step cases and the Root's step-one count.
import { act, render, screen } from "@testing-library/react";
import {
  Activity,
  createRef,
  startTransition,
  StrictMode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode, RefObject } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { onCleanup } from "../../__tests__/cleanups.js";
import { hydrateFromServer, silenceErrors } from "../../__tests__/helpers.js";
import { TWO_STEP_POPUPS } from "../../__tests__/two-step-popups.js";
import type { TwoStepPopupProps } from "../../__tests__/two-step-popups.js";
import { Dialog } from "../../dialog/index.js";
import { Menu } from "../../menu/index.js";
import { Popover } from "../../popover/index.js";

const popup = () => document.querySelector<HTMLElement>('[data-testid="popup"]');

/**
 * Renders `ui` into a fresh `createRoot` root inside a transition (act-wrapped), as a page
 * mount or a navigation does. Unmounted after the test.
 */
async function mountInTransition(ui: ReactNode): Promise<void> {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  onCleanup(() => {
    act(() => root.unmount());
    container.remove();
  });
  await act(async () => {
    startTransition(() => root.render(ui));
  });
}

/**
 * The Popup's object ref, read in the mount layout effect and mount effect of the component that
 * renders it (and whether the popup element is in the document there).
 */
function RefProbe({
  part,
  props,
  log,
  popupRef,
}: {
  part: (props: TwoStepPopupProps) => ReactNode;
  props: TwoStepPopupProps;
  log: string[];
  popupRef: RefObject<HTMLElement | null>;
}) {
  useLayoutEffect(() => {
    log.push(`layout:${popupRef.current === null ? "null" : "el"}:${popup() === null ? 0 : 1}`);
  }, [log, popupRef]);
  useEffect(() => {
    log.push(`effect:${popupRef.current === null ? "null" : "el"}`);
  }, [log, popupRef]);
  return part({ ...props, popupRef });
}

describe.each(TWO_STEP_POPUPS.map((entry) => [entry.name, entry.render] as const))(
  "%s.Popup",
  (_name, part) => {
    it.each([["fade"], ["none"], [{ default: "fade" }]] as const)(
      "closed, transition=%j: nothing in the mount commit; the element in the next, before the test sees the DOM",
      async (transition) => {
        const log: string[] = [];
        const popupRef = createRef<HTMLElement>();
        await mountInTransition(
          <RefProbe part={part} props={{ transition }} log={log} popupRef={popupRef} />,
        );
        expect(log).toEqual(["layout:null:0", "effect:null"]);
        expect(popupRef.current).not.toBeNull();
        expect(popupRef.current).toBe(popup());
      },
    );

    it("closed with transition: a callback ref is called once, with the element", async () => {
      const calls: (HTMLElement | null)[] = [];
      await mountInTransition(
        part({
          transition: "fade",
          popupRef: (element: HTMLElement | null) => {
            calls.push(element);
          },
        }),
      );
      expect(calls).toEqual([popup()]);
      expect(popup()).not.toBeNull();
    });

    it("closed with transition and keepMounted: two steps as well", async () => {
      const log: string[] = [];
      const popupRef = createRef<HTMLElement>();
      await mountInTransition(
        <RefProbe
          part={part}
          props={{ transition: "fade", keepMounted: true }}
          log={log}
          popupRef={popupRef}
        />,
      );
      expect(log).toEqual(["layout:null:0", "effect:null"]);
      expect(popupRef.current).toBe(popup());
    });

    it.each<[string, TwoStepPopupProps]>([
      ["without transition", {}],
      ["open at mount (defaultOpen)", { transition: "fade", defaultOpen: true }],
      ["open at mount (controlled)", { transition: "fade", open: true }],
    ])("%s: one step, the element in the mount commit", async (_label, props) => {
      const log: string[] = [];
      const popupRef = createRef<HTMLElement>();
      await mountInTransition(<RefProbe part={part} props={props} log={log} popupRef={popupRef} />);
      expect(log).toEqual(["layout:el:1", "effect:el"]);
    });

    it("hydration: one step, the server's element, the ref set in the mount effect", async () => {
      const log: string[] = [];
      const popupRef = createRef<HTMLElement>();
      const ui = (
        <RefProbe part={part} props={{ transition: "fade" }} log={log} popupRef={popupRef} />
      );
      expect(renderToString(ui)).toContain('data-testid="popup"');
      let server: HTMLElement | null = null;
      await hydrateFromServer(ui, {
        mutate: (container) => {
          server = container.querySelector('[data-testid="popup"]');
        },
      });
      expect(server).not.toBeNull();
      expect(popup()).toBe(server);
      expect(log).toEqual(["layout:el:1", "effect:el"]);
    });

    it("under a hidden <Activity>: no element while hidden, the element after the reveal", async () => {
      let reveal: () => void = () => {};
      function Host() {
        const [mode, setMode] = useState<"hidden" | "visible">("hidden");
        reveal = () => setMode("visible");
        return <Activity mode={mode}>{part({ transition: "fade" })}</Activity>;
      }
      await mountInTransition(<Host />);
      expect(screen.getByTestId("trigger")).toBeInTheDocument();
      expect(popup()).toBeNull();
      await act(async () => reveal());
      expect(popup()).not.toBeNull();
    });

    it("an open asked for in step one ends it in render (a controlled open under a hidden <Activity>)", async () => {
      let openIt: () => void = () => {};
      function Host() {
        const [open, setOpen] = useState(false);
        openIt = () => setOpen(true);
        return <Activity mode="hidden">{part({ transition: "fade", open })}</Activity>;
      }
      await mountInTransition(<Host />);
      expect(popup()).toBeNull();
      // Layout effects do not run while hidden, so only the render can end step one.
      await act(async () => openIt());
      expect(popup()).not.toBeNull();
    });

    it("an open asked for in the mount commit (the parent's layout effect) is shown", async () => {
      function Host() {
        const [open, setOpen] = useState(false);
        // oxlint-disable-next-line react/set-state-in-effect -- the open this row asks for in the mount commit
        useLayoutEffect(() => setOpen(true), []);
        return part({ transition: "fade", open });
      }
      await mountInTransition(<Host />);
      expect(screen.getByTestId("content")).toBeInTheDocument();
      const element = popup()!;
      expect(
        element.hasAttribute("popover")
          ? element.matches(":popover-open")
          : (element as HTMLDialogElement).open,
      ).toBe(true);
    });

    it("StrictMode: one element, the ref holds it", async () => {
      const elements = new Set<HTMLElement>();
      let last: HTMLElement | null | undefined;
      await mountInTransition(
        <StrictMode>
          {part({
            transition: "fade",
            popupRef: (element: HTMLElement | null) => {
              last = element;
              if (element !== null) elements.add(element);
            },
          })}
        </StrictMode>,
      );
      expect(document.querySelectorAll('[data-testid="popup"]')).toHaveLength(1);
      expect(elements.size).toBe(1);
      expect(last).toBe(popup());
    });
  },
);

describe("JS-free mode: one step", () => {
  it.each([
    [
      "Dialog",
      (popupRef: RefObject<HTMLElement | null>) => (
        <Dialog.Root>
          <Dialog.Trigger>Edit</Dialog.Trigger>
          <Dialog.Popup
            data-testid="popup"
            aria-label="Edit"
            transition="fade"
            ref={popupRef as RefObject<HTMLDialogElement | null>}
          >
            content
          </Dialog.Popup>
        </Dialog.Root>
      ),
    ],
    [
      "Popover",
      (popupRef: RefObject<HTMLElement | null>) => (
        <Popover.Root>
          <Popover.Trigger>Edit</Popover.Trigger>
          <Popover.Popup
            data-testid="popup"
            aria-label="Edit"
            transition="fade"
            ref={popupRef as RefObject<HTMLDialogElement | null>}
          >
            content
          </Popover.Popup>
        </Popover.Root>
      ),
    ],
  ])("%s.Popup", async (_name, ui) => {
    // `transition` is ignored in JS-free mode, with a development warning.
    silenceErrors();
    const log: string[] = [];
    function Probe() {
      const popupRef = useRef<HTMLElement | null>(null);
      useLayoutEffect(() => {
        log.push(`layout:${popupRef.current === null ? "null" : "el"}`);
      }, []);
      return ui(popupRef);
    }
    await mountInTransition(<Probe />);
    expect(log).toEqual(["layout:el"]);
  });
});

describe("the parts that look for the Popup at mount count one in step one", () => {
  it.each(["Dialog", "AlertDialog", "Drawer"])(
    "%s.Trigger: no “no Popup is rendered” warning for a Popup in step one",
    async (name) => {
      const errors = vi.spyOn(console, "error");
      const part = TWO_STEP_POPUPS.find((entry) => entry.name === name)!.render;
      await mountInTransition(part({ transition: "fade" }));
      expect(popup()).not.toBeNull();
      expect(errors).not.toHaveBeenCalled();
    },
  );

  it("Dialog.Trigger: a Trigger mounted while the Popup stays in step one under a hidden <Activity>", async () => {
    const errors = vi.spyOn(console, "error");
    let showTrigger: () => void = () => {};
    function Host() {
      const [trigger, setTrigger] = useState(false);
      showTrigger = () => setTrigger(true);
      return (
        <Dialog.Root defaultOpen={false}>
          {trigger && <Dialog.Trigger>Edit</Dialog.Trigger>}
          <Activity mode="hidden">
            <Dialog.Popup data-testid="popup" aria-label="Edit" transition="fade">
              content
            </Dialog.Popup>
          </Activity>
        </Dialog.Root>
      );
    }
    await mountInTransition(<Host />);
    await act(async () => showTrigger());
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(popup()).toBeNull();
    expect(errors).not.toHaveBeenCalled();
  });

  it("Dialog.Trigger: still warns without a Popup", () => {
    const errors = silenceErrors();
    render(
      <Dialog.Root defaultOpen={false}>
        <Dialog.Trigger>Edit</Dialog.Trigger>
      </Dialog.Root>,
    );
    expect(errors).toHaveBeenCalledWith(
      expect.stringContaining("no Dialog.Popup is rendered for this Dialog.Root"),
    );
  });

  it("Menu.ContextTrigger: no “no mounted Menu.Popup” warning for a Popup in step one", async () => {
    const errors = vi.spyOn(console, "error");
    render(
      <Menu.Root>
        <Menu.ContextTrigger data-testid="region">region</Menu.ContextTrigger>
        <Activity mode="hidden">
          <Menu.Popup data-testid="popup" transition="fade">
            <Menu.Item>Copy</Menu.Item>
          </Menu.Popup>
        </Activity>
      </Menu.Root>,
    );
    expect(popup()).toBeNull();
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    act(() => {
      screen.getByTestId("region").dispatchEvent(event);
    });
    // Nothing to open on yet: the browser's menu shows.
    expect(event.defaultPrevented).toBe(false);
    expect(errors).not.toHaveBeenCalled();
  });
});
