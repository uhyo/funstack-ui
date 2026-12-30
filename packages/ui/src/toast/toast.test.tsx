// Toast tests (jsdom), mapped to design/components/toast.md section 16.1. jsdom has no Popover
// API (`src/__tests__/popover-shim.ts`), no `<dialog>` modality (`dialog-shim.ts`), no
// `ariaNotify` (stubbed on `document` per test) and no `getAnimations` (exit drops at once).
//
// N/A rows (conventions 10.1), with the reason:
// - Controlled / uncontrolled parity and the post-await rule: no controlled state; the queue is
//   not an `x` / `defaultX` triple, its input is the imperative `toast()`.
// - Optimistic + rollback: nothing in Toast is optimistic (design 3.6).
// - Platform path: no residual browser path (the region is driven by the library both ways).
// - Urgent handler: the queue is urgent but has no `UrgentChangeHandler` prop; the urgency is
//   tested under "Lanes".
//
// In `toast.browser.test.tsx`: top layer and re-raise, the move into a real modal dialog, enter /
// exit animations, `ariaNotify` existence, no view transition, real focus.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { StrictMode, Suspense, startTransition, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  createSuspender,
  deferred,
  ErrorCatcher,
  errorProbe,
  ErrorWatch,
  expectReported,
  expectNotPending,
  expectPending,
  setupUser,
  flushMicrotasks,
  flushTasks,
  PlainButton,
  silenceErrors,
  silenceWarnings,
} from "../__tests__/helpers.js";
import type { ErrorProbe } from "../__tests__/helpers.js";
import { Dialog } from "../dialog/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { isPopoverOpen } from "../internal/overlay/popover-open.js";
import { Tooltip } from "../tooltip/index.js";
import { createToastManager, Toast, toast } from "./index.js";
import type {
  ToastActionDetails,
  ToastActionOptions,
  ToastActionProps,
  ToastCloseDetails,
  ToastCloseProps,
  ToastItem,
  ToastDescriptionState,
  ToastManager,
  ToastRootState,
  ToastTitleState,
  ToastViewportProps,
  ToastViewportState,
} from "./index.js";
import { resetToastServerWarning } from "./toast.js";
import type { Rejectable } from "../internal/types.js";

// --- Harness -----------------------------------------------------------------------------------

function renderToast(t: ToastItem, extra?: ReactNode) {
  return (
    <Toast.Root key={t.id} toast={t} data-testid={`toast-${t.id}`}>
      <Toast.Title data-testid={`title-${t.id}`} />
      <Toast.Description data-testid={`description-${t.id}`} />
      {extra}
      <Toast.Action data-testid={`action-${t.id}`} />
      <Toast.Close data-testid={`close-${t.id}`} aria-label="Close">
        ×
      </Toast.Close>
    </Toast.Root>
  );
}

interface HarnessProps extends Partial<Omit<ToastViewportProps, "children">> {
  /** The Viewport's children; default: `renderToast` for every toast. */
  list?: ToastViewportProps["children"];
  /** Wrap the Viewport's list in an `ErrorWatch`. */
  errors?: ErrorProbe;
  before?: ReactNode;
}

function Harness({ errors, before, list, ...viewport }: HarnessProps) {
  return (
    <>
      <button type="button" data-testid="outside">
        Outside
      </button>
      {before}
      <Toast.Viewport data-testid="viewport" {...viewport}>
        {list ??
          (({ toasts }: ToastViewportState) => {
            const items = toasts.map((t) => renderToast(t));
            return errors ? <ErrorWatch probe={errors}>{items}</ErrorWatch> : items;
          })}
      </Toast.Viewport>
    </>
  );
}

const region = () => screen.getByTestId("viewport");
const root = (id: string) => screen.getByTestId(`toast-${id}`);
const queryRoot = (id: string) => screen.queryByTestId(`toast-${id}`);
const roots = () => [...region().querySelectorAll('[role="dialog"], [role="alertdialog"]')];

/** Calls into the manager and lets the microtask dispatch commit. */
async function call<T>(fn: () => T): Promise<T> {
  let result!: T;
  await act(async () => {
    result = fn();
    await Promise.resolve();
  });
  return result;
}

/** Runs the shim's queued `toggle` tasks. */
const tasks = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

let ariaNotify: ReturnType<typeof vi.fn>;
let manager: ToastManager;

beforeEach(() => {
  ariaNotify = vi.fn();
  (document as unknown as { ariaNotify: unknown }).ariaNotify = ariaNotify;
  manager = createToastManager();
});

afterEach(() => {
  vi.useRealTimers();
  delete (document as unknown as { ariaNotify?: unknown }).ariaNotify;
});

// --- Tests ---------------------------------------------------------------------------------------

describe("Toast", () => {
  describe("roles and ARIA", () => {
    it("renders the region: a named section with popover=manual, hidden while empty", () => {
      render(<Harness manager={manager} />);
      const r = region();
      expect(r.tagName).toBe("SECTION");
      expect(r).toHaveAttribute("popover", "manual");
      expect(r).toHaveAttribute("aria-label", "Notifications (F8)");
      expect(r).toHaveAttribute("data-empty", "");
      expect(r).not.toHaveAttribute("data-paused");
      expect(r).not.toHaveAttribute("tabindex");
      expect(r.matches(":popover-open")).toBe(false);
      expect(screen.getByRole("region", { hidden: true })).toBe(r);
    });

    it("lets aria-label override the name verbatim and follows a custom or disabled hotkey", () => {
      const { unmount } = render(
        <Harness manager={manager} aria-label="Benachrichtigungen (F8)" />,
      );
      expect(region()).toHaveAttribute("aria-label", "Benachrichtigungen (F8)");
      unmount();
      const { unmount: u2 } = render(<Harness manager={manager} hotkey={["altKey", "KeyT"]} />);
      expect(region()).toHaveAttribute("aria-label", "Notifications (Alt+T)");
      u2();
      render(<Harness manager={manager} hotkey={null} />);
      expect(region()).toHaveAttribute("aria-label", "Notifications");
    });

    it("renders a Root as a focusable dialog named by its Title and described by its Description", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() =>
        manager({ title: "Saved", description: "All changes stored", type: "success" }),
      );
      const r = root(id);
      expect(r.tagName).toBe("DIV");
      expect(r).toHaveAttribute("role", "dialog");
      expect(r).toHaveAttribute("tabindex", "0");
      expect(r).toHaveAttribute("data-type", "success");
      expect(r).toHaveAttribute("data-priority", "normal");
      expect(r).not.toHaveAttribute("data-pending");
      expect(r).not.toHaveAttribute("data-ending");
      const title = screen.getByTestId(`title-${id}`);
      const description = screen.getByTestId(`description-${id}`);
      expect(title.tagName).toBe("DIV");
      expect(description.tagName).toBe("P");
      expect(r.getAttribute("aria-labelledby")).toBe(title.id);
      expect(r.getAttribute("aria-describedby")).toBe(description.id);
      expect(screen.getByRole("dialog", { name: "Saved" })).toBe(r);
      expect(r).toHaveAccessibleDescription("All changes stored");
      // Not a heading: transient notifications stay out of heading navigation.
      expect(screen.queryByRole("heading")).toBeNull();
      expect(region()).not.toHaveAttribute("data-empty");
    });

    it("renders priority high as an alertdialog", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "Failed", priority: "high" }));
      expect(root(id)).toHaveAttribute("role", "alertdialog");
      expect(root(id)).toHaveAttribute("data-priority", "high");
      expect(screen.getByRole("alertdialog", { name: "Failed" })).toBe(root(id));
    });

    // Conventions 4.1 rule 1 and 9.4 (#201): every attribute has a same-named state field, every
    // part a state type.
    it("state.empty mirrors data-empty; Title and Description get the Root's state under their own names", async () => {
      const seen: {
        empty: boolean;
        priority?: string;
        title?: ToastTitleState;
        desc?: ToastDescriptionState;
      }[] = [];
      render(
        <Toast.Viewport manager={manager} data-testid="viewport">
          {(state) => {
            seen.push({ empty: state.empty });
            return state.toasts.map((t) => (
              <Toast.Root key={t.id} toast={t}>
                <Toast.Title
                  className={(s) => {
                    expectTypeOf(s).toEqualTypeOf<ToastRootState>();
                    seen.push({ empty: state.empty, priority: s.priority, title: s });
                    return undefined;
                  }}
                />
                <Toast.Description
                  className={(s: ToastDescriptionState) => {
                    seen.push({ empty: state.empty, desc: s });
                    return undefined;
                  }}
                >
                  text
                </Toast.Description>
              </Toast.Root>
            ));
          }}
        </Toast.Viewport>,
      );
      expect(seen.at(-1)?.empty).toBe(true);
      expect(region()).toHaveAttribute("data-empty", "");
      await call(() => manager({ title: "Hi", priority: "high" }));
      expect(region()).not.toHaveAttribute("data-empty");
      expect(seen.at(-1)?.empty).toBe(false);
      expect(seen.some((e) => e.title?.priority === "high")).toBe(true);
      expect(seen.some((e) => e.desc?.priority === "high")).toBe(true);
    });

    it("omits the Description and the Action when the toast has neither", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "Hello" }));
      expect(screen.queryByTestId(`description-${id}`)).toBeNull();
      expect(screen.queryByTestId(`action-${id}`)).toBeNull();
      // Only the Title is referenced: no Description is rendered (#218).
      expect(root(id)).not.toHaveAttribute("aria-describedby");
      expect(root(id)).toHaveAttribute("aria-labelledby", screen.getByTestId(`title-${id}`).id);
    });
  });

  describe("queue", () => {
    it("toast() returns an id and renders a Root; the region shows", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "Link copied" }));
      expect(id).toMatch(/^fsui-toast-\d+$/);
      expect(root(id)).toHaveTextContent("Link copied");
      expect(region().matches(":popover-open")).toBe(true);
    });

    it("updates in place: same element, same position; an explicit existing id updates", async () => {
      render(<Harness manager={manager} />);
      const a = await call(() => manager({ title: "A" }));
      const b = await call(() => manager({ title: "B" }));
      const element = root(a);
      await call(() => manager.update(a, { title: "A2", description: "more" }));
      expect(root(a)).toBe(element);
      expect(root(a)).toHaveTextContent("A2");
      expect(screen.getByTestId(`description-${a}`)).toHaveTextContent("more");
      await call(() => manager({ id: b, title: "B2" }));
      expect(roots().map((r) => r.textContent)).toEqual([
        expect.stringContaining("A2"),
        expect.stringContaining("B2"),
      ]);
      expect(roots()).toHaveLength(2);
    });

    it("toast.update can remove a field with undefined", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() =>
        manager({ title: "A", action: { label: "Undo", action: () => {} } }),
      );
      expect(screen.getByTestId(`action-${id}`)).toHaveTextContent("Undo");
      await call(() => manager.update(id, { action: undefined }));
      expect(screen.queryByTestId(`action-${id}`)).toBeNull();
    });

    it("dismiss(id) closes one toast, dismiss() closes all; the region hides when empty", async () => {
      render(<Harness manager={manager} />);
      const a = await call(() => manager({ title: "A" }));
      const b = await call(() => manager({ title: "B" }));
      const c = await call(() => manager({ title: "C" }));
      await call(() => manager.dismiss(b));
      expect(queryRoot(b)).toBeNull();
      expect(roots()).toHaveLength(2);
      const hide = vi.spyOn(HTMLElement.prototype, "hidePopover");
      await call(() => manager.dismiss());
      expect(queryRoot(a)).toBeNull();
      expect(queryRoot(c)).toBeNull();
      expect(hide).toHaveBeenCalled();
      expect(region().matches(":popover-open")).toBe(false);
      expect(region()).toHaveAttribute("data-empty", "");
    });

    // #63 L5
    it("a dismissed toast that never rendered leaves at once, never as an ending Root", async () => {
      const seen = new Set<string>();
      const onClose = vi.fn();
      render(
        <Harness
          manager={manager}
          limit={1}
          list={({ toasts }) =>
            toasts.map((t) => {
              seen.add(t.id);
              return renderToast(t);
            })
          }
        />,
      );
      const a = await call(() => manager({ title: "A", duration: null }));
      const b = await call(() => manager({ title: "B", duration: null, onClose }));
      await call(() => manager({ title: "C", duration: null }));
      expect([...seen]).toEqual([a]);
      // Queued beyond `limit`: dismissed without rendering, `onClose` still runs.
      await call(() => manager.dismiss(b));
      await flushMicrotasks(2);
      expect([...seen]).toEqual([a]);
      expect(onClose).toHaveBeenCalledWith(expect.objectContaining({ id: b, reason: "dismiss" }));
      // dismiss(): the visible one exits, the queued one (C) is never rendered.
      await call(() => manager.dismiss());
      expect([...seen]).toEqual([a]);
      expect(roots()).toHaveLength(0);
      // Added and dismissed in one tick: never rendered either.
      await call(() => manager.dismiss(manager({ title: "D" })));
      expect([...seen]).toEqual([a]);
      expect(region()).toHaveAttribute("data-empty", "");
    });

    it("dismiss() then toast() in one tick shows the new toast (dismissals apply in order)", async () => {
      const first = vi.fn();
      const second = vi.fn();
      render(<Harness manager={manager} />);
      const a = await call(() => manager({ title: "A", onClose: first }));
      const b = await call(() => {
        manager.dismiss();
        return manager({ title: "Saved", onClose: second });
      });
      await flushMicrotasks(2);
      expect(queryRoot(a)).toBeNull();
      expect(root(b)).toHaveTextContent("Saved");
      expect(root(b)).not.toHaveAttribute("data-ending");
      expect(first).toHaveBeenCalledTimes(1);
      expect(first.mock.calls[0]![0]).toMatchObject({ id: a, reason: "dismiss" });
      expect(second).not.toHaveBeenCalled();
    });

    it("dismiss(id) then toast({ id }) in one tick replaces the toast; the old one closes", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const first = vi.fn();
      const second = vi.fn();
      render(<Harness manager={manager} />);
      await call(() => manager({ id: "sync", title: "Syncing", onClose: first }));
      await act(async () => {
        vi.advanceTimersByTime(4000);
      });
      await call(() => {
        manager.dismiss("sync");
        manager({ id: "sync", title: "Synced", onClose: second });
      });
      await flushMicrotasks(2);
      expect(root("sync")).toHaveTextContent("Synced");
      expect(root("sync")).not.toHaveAttribute("data-ending");
      expect(first).toHaveBeenCalledTimes(1);
      expect(first.mock.calls[0]![0]).toMatchObject({ id: "sync", reason: "dismiss" });
      expect(second).not.toHaveBeenCalled();
      // A fresh timer: not what was left of the replaced toast's.
      await act(async () => {
        vi.advanceTimersByTime(4999);
      });
      expect(queryRoot("sync")).not.toBeNull();
      await act(async () => {
        vi.advanceTimersByTime(1);
      });
      await flushMicrotasks(2);
      expect(queryRoot("sync")).toBeNull();
      expect(second.mock.calls[0]![0]).toMatchObject({ reason: "timeout" });
    });

    it("toast() then dismiss() in one tick closes the new toast too", async () => {
      const onClose = vi.fn();
      render(<Harness manager={manager} />);
      const id = await call(() => {
        const added = manager({ title: "Gone", onClose });
        manager.dismiss();
        return added;
      });
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
      expect(onClose.mock.calls[0]![0]).toMatchObject({ id, reason: "dismiss" });
    });

    it("renders `limit` toasts in chronological order and queues the rest in order", async () => {
      let last: ToastViewportState | undefined;
      render(
        <Harness
          manager={manager}
          limit={2}
          list={(s) => {
            last = s;
            return s.toasts.map((t) => renderToast(t));
          }}
        />,
      );
      const ids = await call(() => [1, 2, 3, 4].map((n) => manager({ title: `T${n}` })));
      expect(roots().map((r) => r.textContent?.slice(0, 2))).toEqual(["T1", "T2"]);
      expect(last?.queued).toBe(2);
      await call(() => manager.dismiss(ids[0]));
      expect(roots().map((r) => r.textContent?.slice(0, 2))).toEqual(["T2", "T3"]);
      expect(last?.queued).toBe(1);
      expect(last?.toasts.map((t) => t.id)).toEqual([ids[1], ids[2]]);
    });

    describe("errors do not wait behind other toasts", () => {
      const shown = () => roots().map((r) => r.querySelector("div")?.textContent);
      let state: ToastViewportState;
      const list = (s: ToastViewportState) => {
        state = s;
        return s.toasts.map((t) => renderToast(t));
      };
      const undo = { label: "Undo", action: () => {} };
      const texts = () => ariaNotify.mock.calls.map(([text]) => text as string);

      it.each([{ type: "error" }, { priority: "high" }] as const)(
        "%o is shown over the limit, after the visible ones, and announced once",
        async (kind) => {
          render(<Harness manager={manager} limit={2} list={list} />);
          await call(() => ["A", "B", "C"].forEach((title) => manager({ title, action: undo })));
          await flushMicrotasks(2);
          const before = roots();
          const id = await call(() => manager({ title: "Failed", ...kind }));
          await flushMicrotasks(2);
          expect(shown()).toEqual(["A", "B", "Failed"]);
          expect(roots().slice(0, 2)).toEqual(before);
          expect(state.queued).toBe(1);
          expect(texts()).toEqual(["A B C", "Failed"]);

          // F8 goes to it; when it leaves, focus goes to its neighbour, and no place gets free.
          fireEvent.keyDown(document, { key: "F8", code: "F8" });
          expect(document.activeElement).toBe(root(id));
          fireEvent.keyDown(root(id), { key: "Escape" });
          await flushMicrotasks(2);
          expect(shown()).toEqual(["A", "B"]);
          expect(document.activeElement).toBe(before[1]);
          // C comes with a free place, and is not announced again.
          await call(() => manager.dismiss(state.toasts[0]!.id));
          await flushMicrotasks(2);
          expect(shown()).toEqual(["B", "C"]);
          expect(texts()).toEqual(["A B C", "Failed"]);
        },
      );

      it("a waiting toast that gets its place later is placed before a newer error", async () => {
        render(<Harness manager={manager} limit={1} list={list} />);
        const first = await call(() => manager({ title: "A" }));
        await call(() => {
          manager({ title: "B" });
          manager({ title: "Failed", type: "error" });
        });
        const error = roots()[1];
        await call(() => manager.dismiss(first));
        expect(shown()).toEqual(["B", "Failed"]);
        expect(roots()[1]).toBe(error);
      });

      it("many errors: `limit` of them show, the others wait in order", async () => {
        render(<Harness manager={manager} limit={2} list={list} />);
        await call(() => {
          manager({ title: "A" });
          for (const n of [1, 2, 3, 4]) manager({ title: `E${n}`, type: "error" });
        });
        await flushMicrotasks(2);
        expect(shown()).toEqual(["A", "E1", "E2"]);
        expect(state.queued).toBe(2);
        await call(() => manager.dismiss(state.toasts[1]!.id));
        await flushMicrotasks(2);
        expect(shown()).toEqual(["A", "E2", "E3"]);
        const spoken = texts().join(" ").split(" ");
        expect(spoken.toSorted()).toEqual(["A", "E1", "E2", "E3", "E4"]);
      });

      it("a waiting `toast.promise` that fails shows at once and is announced once", async () => {
        render(<Harness manager={manager} limit={1} list={list} />);
        const save = deferred();
        await call(() => {
          manager({ title: "A", action: undo });
          void manager.promise(save.promise, {
            pending: { title: "Saving" },
            error: { title: "Could not save", type: "error" },
          });
        });
        await flushMicrotasks(2);
        expect(shown()).toEqual(["A"]);
        await act(async () => save.reject(new Error("offline")));
        await flushMicrotasks(2);
        expect(shown()).toEqual(["A", "Could not save"]);
        expect(state.queued).toBe(0);
        expect(texts()).toEqual(["A Saving", "Could not save"]);
      });

      it("`toast.update` to an error shows a waiting toast; the same text is not repeated", async () => {
        render(<Harness manager={manager} limit={1} list={list} />);
        await call(() => manager({ title: "A" }));
        const id = await call(() => manager({ title: "Sync" }));
        await flushMicrotasks(2);
        await call(() => manager.update(id, { type: "error" }));
        await flushMicrotasks(2);
        expect(shown()).toEqual(["A", "Sync"]);
        expect(texts()).toEqual(["A", "Sync"]);
        // The other way: it stays, and so does everything else.
        await call(() => manager.update(id, { type: "success", title: "Synced" }));
        expect(shown()).toEqual(["A", "Synced"]);
      });

      it("its timer starts at once, that of a waiting toast with its place", async () => {
        vi.useFakeTimers();
        render(<Harness manager={manager} limit={1} duration={1000} list={list} />);
        await call(() => {
          manager({ title: "A", duration: 1500 });
          manager({ title: "B" });
          manager({ title: "Failed", type: "error" });
        });
        await act(async () => vi.advanceTimersByTime(1000));
        expect(shown()).toEqual(["A"]);
        await act(async () => vi.advanceTimersByTime(500));
        expect(shown()).toEqual(["B"]);
        await act(async () => vi.advanceTimersByTime(999));
        expect(shown()).toEqual(["B"]);
        await act(async () => vi.advanceTimersByTime(1));
        expect(shown()).toEqual([]);
      });

      it("a new Viewport shows the toasts that were visible", async () => {
        const ui = (key: string) => <Harness key={key} manager={manager} list={list} />;
        const { rerender } = render(ui("one"));
        const ids = await call(() =>
          ["A", "B", "C", "Waiting", "Failed"].map((title) =>
            manager({ title, type: title === "Failed" ? "error" : undefined }),
          ),
        );
        await call(() => manager.update(ids[4]!, { type: "success", title: "Synced" }));
        expect(shown()).toEqual(["A", "B", "C", "Synced"]);
        rerender(ui("two"));
        await flushMicrotasks(2);
        expect(shown()).toEqual(["A", "B", "C", "Synced"]);
        expect(state.queued).toBe(1);
      });

      it("a changed `limit` hides no toast; a larger one shows more", async () => {
        const { rerender } = render(<Harness manager={manager} limit={2} list={list} />);
        await call(() => ["A", "B", "C", "D"].forEach((title) => manager({ title })));
        rerender(<Harness manager={manager} limit={1} list={list} />);
        expect(shown()).toEqual(["A", "B"]);
        rerender(<Harness manager={manager} limit={3} list={list} />);
        expect(shown()).toEqual(["A", "B", "C"]);
        rerender(<Harness manager={manager} limit={1} list={list} />);
        expect(shown()).toEqual(["A", "B", "C"]);
      });
    });

    it("warns on an update of an unknown id and ignores it", async () => {
      const warn = silenceWarnings();
      render(<Harness manager={manager} />);
      await call(() => manager.update("nope", { title: "x" }));
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('no toast with id "nope"'));
      expect(roots()).toHaveLength(0);
    });
  });

  describe("lanes", () => {
    function Pending({ gate }: { gate: Promise<void> }) {
      const [pending, start] = useTransition();
      return (
        <button
          type="button"
          data-testid="slow"
          data-pending={pending ? "" : undefined}
          onClick={() =>
            start(async () => {
              manager({ title: "From the sync prefix" });
              startTransition(() => {
                manager({ title: "From a consumer startTransition" });
              });
              await gate;
            })
          }
        >
          Slow
        </button>
      );
    }

    it("toast() commits while an unrelated action is pending, in every scope, in order", async () => {
      const gate = deferred();
      render(<Harness manager={manager} before={<Pending gate={gate.promise} />} />);
      await act(async () => {
        fireEvent.click(screen.getByTestId("slow"));
        manager({ title: "Plain" });
        await Promise.resolve();
      });
      await flushMicrotasks(2);
      expectPending(screen.getByTestId("slow"));
      expect(roots().map((r) => r.querySelector("div")?.textContent)).toEqual([
        "From the sync prefix",
        "From a consumer startTransition",
        "Plain",
      ]);
      await act(async () => gate.resolve());
      expectNotPending(screen.getByTestId("slow"));
    });

    it("keeps the order of several calls in one tick", async () => {
      render(<Harness manager={manager} limit={10} />);
      await call(() => {
        const a = manager({ title: "1" });
        manager({ title: "2" });
        manager.update(a, { title: "1b" });
        manager({ title: "3" });
      });
      expect(roots().map((r) => r.querySelector("div")?.textContent)).toEqual(["1b", "2", "3"]);
    });
  });

  describe("promise", () => {
    it("shows pending at once, then success (object form); resolves with the value", async () => {
      render(<Harness manager={manager} />);
      const d = deferred<number>();
      let returned!: Promise<number | undefined>;
      await call(() => {
        returned = manager.promise(d.promise, {
          pending: { title: "Saving…" },
          success: { title: "Saved", type: "success" },
        });
      });
      const r = roots()[0]!;
      expect(r).toHaveTextContent("Saving…");
      expectPending(r);
      await act(async () => d.resolve(42));
      await expect(returned).resolves.toBe(42);
      expect(roots()[0]).toBe(r);
      expect(r).toHaveTextContent("Saved");
      expect(r).toHaveAttribute("data-type", "success");
      expectNotPending(r);
    });

    it("uses the function forms with the value and the reason", async () => {
      render(<Harness manager={manager} />);
      const ok = deferred<string>();
      const bad = deferred<string>();
      await call(() => {
        void manager.promise(ok.promise, {
          pending: { title: "1…" },
          success: (v) => ({ title: `ok ${v}` }),
        });
        void manager.promise(bad.promise, {
          pending: { title: "2…" },
          error: (e) => ({ title: `bad ${(e as Error).message}`, priority: "high" }),
        });
      });
      await act(async () => {
        ok.resolve("A");
        bad.reject(new Error("B"));
      });
      await flushMicrotasks(2);
      expect(roots().map((r) => r.querySelector("div")?.textContent)).toEqual(["ok A", "bad B"]);
      expect(roots()[1]).toHaveAttribute("role", "alertdialog");
    });

    it("resolves undefined on rejection when error is given", async () => {
      render(<Harness manager={manager} />);
      const d = deferred<number>();
      let returned!: Promise<number | undefined>;
      await call(() => {
        returned = manager.promise(d.promise, {
          pending: { title: "…" },
          error: { title: "Failed" },
        });
      });
      await act(async () => d.reject(new Error("x")));
      await expect(returned).resolves.toBeUndefined();
      expect(roots()[0]).toHaveTextContent("Failed");
    });

    it("dismisses and rethrows without error; dismisses on fulfilment without success", async () => {
      render(<Harness manager={manager} />);
      const bad = deferred<number>();
      const ok = deferred<number>();
      let r1!: Promise<number | undefined>;
      let r2!: Promise<number | undefined>;
      await call(() => {
        r1 = manager.promise(bad.promise, { pending: { title: "bad…" } });
        r2 = manager.promise(ok.promise, { pending: { title: "ok…" } });
      });
      expect(roots()).toHaveLength(2);
      const r1Settled = r1.then(
        () => "fulfilled",
        (e: unknown) => e,
      );
      const failure = new Error("nope");
      await act(async () => {
        bad.reject(failure);
        ok.resolve(1);
      });
      await expect(r1Settled).resolves.toBe(failure);
      await expect(r2).resolves.toBe(1);
      await flushMicrotasks(2);
      expect(roots()).toHaveLength(0);
    });

    it("a throwing success function dismisses the toast; the returned promise rejects", async () => {
      render(<Harness manager={manager} />);
      const bug = new TypeError("r is undefined");
      const d = deferred<undefined>();
      let result!: Promise<unknown>;
      await call(() => {
        result = manager.promise(d.promise, {
          id: "p",
          pending: { title: "Saving" },
          success: () => {
            throw bug;
          },
          error: { title: "Failed" },
        });
      });
      expectPending(root("p"));
      const settled = result.then(
        () => "resolved",
        (e: unknown) => e,
      );
      await act(async () => d.resolve(undefined));
      await flushMicrotasks(2);
      expect(await settled).toBe(bug);
      expect(queryRoot("p")).toBeNull();
    });

    it("a throwing error function dismisses the toast; the returned promise rejects", async () => {
      render(<Harness manager={manager} />);
      const bug = new TypeError("bad message");
      const d = deferred();
      let result!: Promise<unknown>;
      await call(() => {
        result = manager.promise(d.promise, {
          id: "p",
          pending: { title: "Saving" },
          error: () => {
            throw bug;
          },
        });
      });
      const settled = result.then(
        () => "resolved",
        (e: unknown) => e,
      );
      await act(async () => d.reject(new Error("network")));
      await flushMicrotasks(2);
      expect(await settled).toBe(bug);
      expect(queryRoot("p")).toBeNull();
    });

    it("announces on settle with the new text and priority", async () => {
      render(<Harness manager={manager} />);
      const d = deferred();
      await call(() => {
        void manager.promise(d.promise, {
          pending: { title: "Archiving…" },
          error: { title: "Could not archive", priority: "high" },
        });
      });
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenLastCalledWith("Archiving…", { priority: "normal" });
      await act(async () => d.reject(new Error("x")));
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenLastCalledWith("Could not archive", { priority: "high" });
      expect(ariaNotify).toHaveBeenCalledTimes(2);
    });
  });

  describe("sync action", () => {
    it("calls the toast's action with details.id and the native click; closes with activate", async () => {
      const user = setupUser();
      const action = vi.fn();
      const onClose = vi.fn();
      render(<Harness manager={manager} />);
      const id = await call(() =>
        manager({ title: "Archived", action: { label: "Undo", action }, onClose }),
      );
      await user.click(screen.getByTestId(`action-${id}`));
      await flushMicrotasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      const details = action.mock.calls[0]![0] as ToastActionDetails;
      expect(details.id).toBe(id);
      expect(details.event).toBeInstanceOf(MouseEvent);
      expect(details.event?.type).toBe("click");
      expect(Object.keys(details)).toEqual(["id"]);
      expect(queryRoot(id)).toBeNull();
      expect(onClose).toHaveBeenCalledTimes(1);
      const close = onClose.mock.calls[0]![0] as ToastCloseDetails;
      expect(close.id).toBe(id);
      expect(close.reason).toBe("activate");
      expect(close.event?.type).toBe("click");
    });

    it("the part's action prop overrides; Enter on the Action dispatches", async () => {
      const user = setupUser();
      const action = vi.fn();
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t}>
                <Toast.Title />
                <Toast.Action data-testid="act" action={action}>
                  Retry
                </Toast.Action>
              </Toast.Root>
            ))
          }
        />,
      );
      await call(() => manager({ title: "Offline" }));
      const button = screen.getByTestId("act");
      expect(button).toHaveTextContent("Retry");
      expect(button).toHaveAttribute("type", "button");
      button.focus();
      await user.keyboard("{Enter}");
      await flushMicrotasks(2);
      expect(action).toHaveBeenCalledTimes(1);
    });

    it("a disabled Action never dispatches", async () => {
      const user = setupUser();
      const action = vi.fn();
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t}>
                <Toast.Action data-testid="act" action={action} disabled>
                  Retry
                </Toast.Action>
              </Toast.Root>
            ))
          }
        />,
      );
      await call(() => manager({ title: "x" }));
      const button = screen.getByTestId("act");
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("data-disabled", "");
      expect(button).not.toHaveAttribute("aria-disabled");
      await user.click(button);
      expect(action).not.toHaveBeenCalled();
    });

    // #157: the library disabled rule (conventions 1.2), as on Popover.Close and Button.
    // A component is not certainly a host <button>: the part's handler acts, so it takes the
    // aria branch too (unlike Form.Submit, whose click is the browser's submission).
    it.each([
      ["Action", "link"],
      ["Close", "link"],
      ["Action", "component"],
      ["Close", "component"],
    ] as const)(
      "a disabled %s with a %s render: aria-disabled, data-disabled, state, cancelled click",
      async (part, kind) => {
        const action = vi.fn();
        const onClose = vi.fn();
        const states: boolean[] = [];
        const renderProp = kind === "link" ? <a href="#elsewhere" /> : <PlainButton />;
        const className = (s: { disabled: boolean }) => {
          states.push(s.disabled);
          return undefined;
        };
        render(
          <Harness
            manager={manager}
            list={({ toasts }) =>
              toasts.map((t) => (
                <Toast.Root key={t.id} toast={t}>
                  {part === "Action" ? (
                    <Toast.Action
                      data-testid="part"
                      action={action}
                      disabled
                      render={renderProp}
                      className={className}
                    >
                      Retry
                    </Toast.Action>
                  ) : (
                    <Toast.Close
                      data-testid="part"
                      disabled
                      render={renderProp}
                      className={className}
                    >
                      Close
                    </Toast.Close>
                  )}
                </Toast.Root>
              ))
            }
          />,
        );
        await call(() => manager({ title: "x", onClose }));
        const link = screen.getByTestId("part");
        expect(link).toHaveAttribute("aria-disabled", "true");
        expect(link).toHaveAttribute("data-disabled", "");
        expect(link).not.toHaveAttribute("disabled");
        expect(states.at(-1)).toBe(true);
        const event = new MouseEvent("click", { bubbles: true, cancelable: true });
        act(() => {
          link.dispatchEvent(event);
        });
        await flushMicrotasks(2);
        expect(event.defaultPrevented).toBe(true);
        expect(action).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByTestId("part")).toBeInTheDocument();
      },
    );

    it("a disabled Close on its button is natively disabled and never dismisses", async () => {
      const user = setupUser();
      const onClose = vi.fn();
      const states: boolean[] = [];
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t}>
                <Toast.Close
                  data-testid="part"
                  disabled
                  render={<button disabled={false} />}
                  className={(s) => {
                    states.push(s.disabled);
                    return undefined;
                  }}
                >
                  Close
                </Toast.Close>
              </Toast.Root>
            ))
          }
        />,
      );
      await call(() => manager({ title: "x", onClose }));
      const button = screen.getByTestId("part");
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("data-disabled", "");
      expect(button).not.toHaveAttribute("aria-disabled");
      expect(states.at(-1)).toBe(true);
      await user.click(button);
      await flushMicrotasks(2);
      expect(onClose).not.toHaveBeenCalled();
    });

    it("an enabled Action and Close report disabled: false and no data-disabled", async () => {
      const states: { part: string; disabled: boolean }[] = [];
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t}>
                <Toast.Action
                  data-testid="act"
                  action={vi.fn()}
                  className={(s) => {
                    states.push({ part: "action", disabled: s.disabled });
                    return undefined;
                  }}
                >
                  Retry
                </Toast.Action>
                <Toast.Close
                  data-testid="close"
                  className={(s) => {
                    states.push({ part: "close", disabled: s.disabled });
                    return undefined;
                  }}
                >
                  Close
                </Toast.Close>
              </Toast.Root>
            ))
          }
        />,
      );
      await call(() => manager({ title: "x" }));
      for (const id of ["act", "close"]) {
        expect(screen.getByTestId(id)).not.toHaveAttribute("data-disabled");
        expect(screen.getByTestId(id)).not.toBeDisabled();
      }
      for (const s of states) expect(s.disabled).toBe(false);
      expect(states.some((s) => s.part === "close")).toBe(true);
    });

    it("Close dispatches dismiss with the click", async () => {
      const user = setupUser();
      const onClose = vi.fn();
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "Hi", onClose }));
      const button = screen.getByTestId(`close-${id}`);
      expect(button).toHaveAttribute("type", "button");
      expect(button).not.toHaveAttribute("command");
      await user.click(button);
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onClose.mock.calls[0]![0]).toMatchObject({ id, reason: "dismiss" });
      expect((onClose.mock.calls[0]![0] as ToastCloseDetails).event?.type).toBe("click");
    });
  });

  describe("async action", () => {
    it("pending on Action and Root while the Undo runs; the timer does not elapse; closes after", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const d = deferred();
      const onClose = vi.fn();
      render(<Harness manager={manager} />);
      const id = await call(() =>
        manager({
          title: "Archived",
          duration: 1000,
          action: { label: "Undo", action: () => d.promise },
          onClose,
        }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${id}`));
      });
      expectPending(screen.getByTestId(`action-${id}`));
      expectPending(root(id));
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(queryRoot(id)).not.toBeNull();
      await act(async () => d.resolve());
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
      expect(onClose.mock.calls[0]![0]).toMatchObject({ reason: "activate" });
    });

    it("closeOnActivate={false} keeps the toast", async () => {
      const d = deferred();
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t} data-testid="root">
                <Toast.Action data-testid="act" closeOnActivate={false} />
              </Toast.Root>
            ))
          }
        />,
      );
      await call(() => manager({ title: "x", action: { label: "View", action: () => d.promise } }));
      await act(async () => {
        fireEvent.click(screen.getByTestId("act"));
      });
      expectPending(screen.getByTestId("root"));
      await act(async () => d.resolve());
      await flushMicrotasks(2);
      expect(screen.getByTestId("root")).toBeInTheDocument();
      expectNotPending(screen.getByTestId("root"));
    });
  });

  describe("rejection", () => {
    it("an Undo that rejects keeps the toast, is reported, and can be pressed again", async () => {
      const errors = errorProbe();
      const d = deferred();
      render(<Harness manager={manager} errors={errors} />);
      const id = await call(() =>
        manager({ title: "Archived", action: { label: "Undo", action: () => d.promise } }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${id}`));
      });
      const failure = new Error("undo failed");
      await act(async () => d.reject(failure));
      await flushMicrotasks(2);
      expectReported(errors, failure);
      expect(errors.reported.mock.calls[0]![1]).toEqual({ component: "Toast", scope: [] });
      expect(root(id)).toBeInTheDocument();
      expectNotPending(root(id));
      const action = screen.getByTestId(`action-${id}`);
      expect(action).not.toHaveAttribute("aria-disabled");
      await act(async () => {
        fireEvent.click(action);
      });
      expect(errors.reported).toHaveBeenCalledTimes(2);
      expect(root(id)).toBeInTheDocument();
    });

    it("the auto-dismiss timer resumes after a rejected Undo", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const errors = errorProbe();
      const d = deferred();
      const onClose = vi.fn();
      render(<Harness manager={manager} errors={errors} />);
      const id = await call(() =>
        manager({
          title: "A",
          duration: 1000,
          action: { label: "Undo", action: () => d.promise },
          onClose,
        }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${id}`));
      });
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      const failure = new Error("undo failed");
      await act(async () => d.reject(failure));
      await flushMicrotasks(2);
      expectReported(errors, failure);
      expect(queryRoot(id)).not.toBeNull();
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
      expect(onClose.mock.calls.map(([details]) => details.reason)).toEqual(["timeout"]);
    });

    it("the toast stays in the queue after a rejected Undo", async () => {
      const errors = errorProbe();
      const d = deferred();
      let last: ToastViewportState | undefined;
      render(
        <Harness
          manager={manager}
          list={(s) => {
            last = s;
            return <ErrorWatch probe={errors}>{s.toasts.map((t) => renderToast(t))}</ErrorWatch>;
          }}
        />,
      );
      const id = await call(() =>
        manager({ title: "A", action: { label: "Undo", action: () => d.promise } }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${id}`));
      });
      await act(async () => d.reject(new Error("x")));
      await flushMicrotasks(2);
      expect(last?.toasts.map((t) => [t.id, t.ending, t.pending])).toEqual([[id, false, false]]);
      expectReported(errors, expect.objectContaining({ message: "x" }));
    });

    // #207 (conventions 2.4.1, design 3.2): the recipe. The Undo shows its own message and
    // calls `details.reject()`: the toast stays, nothing is reported.
    it("details.reject(): the toast stays, the timer resumes, a second press runs; nothing reported", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const errors = errorProbe();
      const onClose = vi.fn();
      const d = deferred();
      let runs = 0;
      const undo = vi.fn(async (details: ToastActionDetails & Rejectable) => {
        if (runs++ > 0) return;
        await d.promise;
        details.reject();
      });
      render(<Harness manager={manager} errors={errors} />);
      const id = await call(() =>
        manager({
          title: "Archived",
          duration: 1000,
          action: { label: "Undo", action: undo },
          onClose,
        }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${id}`));
      });
      await act(async () => d.resolve());
      await flushMicrotasks(2);
      expect(queryRoot(id)).not.toBeNull();
      expectNotPending(screen.getByTestId(`action-${id}`));
      expectReported(errors);
      expect(reportError).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      // A second press runs the action again (the part is no longer pending) and closes.
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${id}`));
      });
      await flushMicrotasks(2);
      expect(undo).toHaveBeenCalledTimes(2);
      expect(queryRoot(id)).toBeNull();
      expect(onClose.mock.calls[0]![0]).toMatchObject({ reason: "activate" });
    });

    it("details.reject(): the auto-dismiss timer resumes after the settle", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const onClose = vi.fn();
      const d = deferred();
      render(<Harness manager={manager} />);
      const id = await call(() =>
        manager({
          title: "Archived",
          duration: 1000,
          action: {
            label: "Undo",
            action: async (details) => {
              await d.promise;
              details.reject();
            },
          },
          onClose,
        }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${id}`));
      });
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(queryRoot(id)).not.toBeNull();
      await act(async () => d.resolve());
      await flushMicrotasks(2);
      expect(queryRoot(id)).not.toBeNull();
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
      expect(onClose.mock.calls[0]![0]).toMatchObject({ reason: "timeout" });
    });

    // Conventions 2.4.3: an app that opts in to boundaries (its `onError` rethrows) decides where
    // they go. Around the Action only, the toast keeps its Title and Close; around one Root, the
    // other toasts stay.
    it("an Undo that rejects, rethrown by onError, with the boundary around the Action: the Title and Close stay", async () => {
      silenceErrors();
      const d = deferred();
      const rethrowing = errorProbe((error) => {
        throw error;
      });
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t} data-testid={`toast-${t.id}`}>
                <Toast.Title data-testid={`title-${t.id}`} />
                <ErrorWatch probe={rethrowing}>
                  <Toast.Action data-testid={`action-${t.id}`} />
                </ErrorWatch>
                <Toast.Close data-testid={`close-${t.id}`} aria-label="Close" />
              </Toast.Root>
            ))
          }
        />,
      );
      const id = await call(() =>
        manager({ title: "Archived", action: { label: "Undo", action: () => d.promise } }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${id}`));
      });
      await act(async () => d.reject(new Error("undo failed")));
      await flushMicrotasks(2);
      expect(screen.getByTestId("error-catcher")).toHaveTextContent("undo failed");
      expect(screen.getByTestId(`title-${id}`)).toHaveTextContent("Archived");
      expect(screen.getByTestId(`close-${id}`)).toBeInTheDocument();
    });

    it("an Undo that rejects, rethrown by onError, with the boundary around one Root: the other toasts stay", async () => {
      silenceErrors();
      const d = deferred();
      const rethrowing = errorProbe((error) => {
        throw error;
      });
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <ErrorWatch key={t.id} probe={rethrowing}>
                {renderToast(t)}
              </ErrorWatch>
            ))
          }
        />,
      );
      const a = await call(() =>
        manager({ title: "A", action: { label: "Undo", action: () => d.promise } }),
      );
      const b = await call(() => manager({ title: "B" }));
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${a}`));
      });
      await act(async () => d.reject(new Error("undo failed")));
      await flushMicrotasks(2);
      expect(screen.getByTestId("error-catcher")).toHaveTextContent("undo failed");
      expect(queryRoot(a)).toBeNull();
      expect(root(b)).toBeInTheDocument();
    });

    // #152, walkthrough 6: the Action left with its toast; its error is reported all the same.
    it("closed while Undo is pending: its rejection is reported", async () => {
      const consoleError = silenceErrors();
      const errors = errorProbe();
      const d = deferred();
      const onClose = vi.fn();
      render(<Harness manager={manager} errors={errors} />);
      const id = await call(() =>
        manager({
          title: "Archived",
          action: { label: "Undo", action: () => d.promise },
          onClose,
        }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${id}`));
      });
      await act(async () => {
        fireEvent.click(screen.getByTestId(`close-${id}`));
      });
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
      const failure = new Error("undo failed");
      await act(async () => d.reject(failure));
      await flushMicrotasks(2);
      expectReported(errors, failure);
      expect(onClose.mock.calls.map(([details]) => details.reason)).toEqual(["dismiss"]);
      expect(consoleError).not.toHaveBeenCalled();
    });

    it("caught inside: the action resolves and the toast closes (the documented trap)", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() =>
        manager({
          title: "A",
          action: {
            label: "Undo",
            action: async (details) => {
              try {
                await Promise.reject(new Error("x"));
              } catch {
                manager.update(details.id, { title: "Could not undo" });
              }
            },
          },
        }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${id}`));
      });
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
    });

    it("caught and rethrown: the toast stays with the failure visible, and the error is reported too", async () => {
      const errors = errorProbe();
      let last: ToastViewportState | undefined;
      render(
        <Harness
          manager={manager}
          list={(s) => {
            last = s;
            return <ErrorWatch probe={errors}>{s.toasts.map((t) => renderToast(t))}</ErrorWatch>;
          }}
        />,
      );
      const id = await call(() =>
        manager({
          title: "Archived",
          action: {
            label: "Undo",
            action: async ({ id: own }) => {
              try {
                await Promise.reject(new Error("offline"));
              } catch (e) {
                manager.update(own, { title: "Could not undo", action: undefined });
                throw e;
              }
            },
          },
        }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${id}`));
      });
      await flushMicrotasks(2);
      expectReported(errors, expect.objectContaining({ message: "offline" }));
      expect(last?.toasts.map((t) => t.title)).toEqual(["Could not undo"]);
    });
  });

  // Overlap and Superseded rejection are N/A for a `Toast.Action` whose `whilePending` is "ignore"
  // (the default with `closeOnActivate`): it never has two of its own runs in flight (#79, #81).
  // These rows pin it (design/components/button.md 16.4 T1, T2, T4); "whilePending (#146)" below
  // has the rows for "run" mode, where they are required.
  describe("re-entry", () => {
    // T1
    it("a second Undo click while pending is ignored and cancelled; one dispatch, one close", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const d = deferred();
      const undo = vi.fn(() => d.promise);
      const onClose = vi.fn();
      render(<Harness manager={manager} />);
      const id = await call(() =>
        manager({
          title: "A",
          duration: 1000,
          action: { label: "Undo", action: undo },
          onClose,
        }),
      );
      const action = screen.getByTestId(`action-${id}`);
      expect(action).not.toHaveAttribute("aria-disabled");
      let first = false;
      let second = true;
      await act(async () => {
        first = fireEvent.click(action);
      });
      await act(async () => {
        second = fireEvent.click(action);
      });
      expect(undo).toHaveBeenCalledTimes(1);
      expect(first).toBe(true); // not cancelled
      expect(second).toBe(false); // cancelled
      expect(action).toHaveAttribute("aria-disabled", "true");
      expectPending(action);
      expectPending(root(id));
      // The timer is paused while the Undo runs.
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(queryRoot(id)).not.toBeNull();
      await act(async () => d.resolve());
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onClose.mock.calls[0]![0]).toMatchObject({ reason: "activate" });
    });

    // T2
    it("two clicks in one task dispatch once; its rejection is reported, the toast stays", async () => {
      const errors = errorProbe();
      const d = deferred();
      const undo = vi.fn(() => d.promise);
      let last: ToastViewportState | undefined;
      render(
        <Harness
          manager={manager}
          list={(state) => {
            last = state;
            return (
              <ErrorWatch probe={errors}>{state.toasts.map((t) => renderToast(t))}</ErrorWatch>
            );
          }}
        />,
      );
      const id = await call(() => manager({ title: "A", action: { label: "Undo", action: undo } }));
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${id}`));
        fireEvent.click(screen.getByTestId(`action-${id}`));
      });
      expect(undo).toHaveBeenCalledTimes(1);
      const failure = new Error("undo failed");
      await act(async () => d.reject(failure));
      await flushMicrotasks(2);
      expectReported(errors, failure);
      expect(root(id)).toBeInTheDocument();
      expect(last?.toasts.map((t) => [t.id, t.ending])).toEqual([[id, false]]);
    });

    // T2
    it('closeOnActivate={false} whilePending="ignore", an ignored second click, then a rejection: one error', async () => {
      const errors = errorProbe();
      const d = deferred();
      const undo = vi.fn(() => d.promise);
      render(
        <Harness
          manager={manager}
          list={({ toasts }) => (
            <ErrorWatch probe={errors}>
              {toasts.map((t) => (
                <Toast.Root key={t.id} toast={t}>
                  <Toast.Action data-testid="act" closeOnActivate={false} whilePending="ignore" />
                </Toast.Root>
              ))}
            </ErrorWatch>
          )}
        />,
      );
      await call(() => manager({ title: "A", action: { label: "Undo", action: undo } }));
      await act(async () => {
        fireEvent.click(screen.getByTestId("act"));
      });
      await act(async () => {
        fireEvent.click(screen.getByTestId("act"));
      });
      expect(undo).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("act")).toHaveAttribute("aria-disabled", "true");
      const failure = new Error("older");
      await act(async () => d.reject(failure));
      await flushMicrotasks(2);
      expectReported(errors, failure);
    });

    // #158: native `disabled` wins over the pending `aria-disabled`.
    it("pending and then disabled: native disabled, no aria-disabled", async () => {
      const d = deferred();
      const undo = vi.fn(() => d.promise);
      const ui = (disabled: boolean) => (
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t}>
                <Toast.Action data-testid="act" disabled={disabled} />
              </Toast.Root>
            ))
          }
        />
      );
      const { rerender } = render(ui(false));
      await call(() => manager({ title: "A", action: { label: "Undo", action: undo } }));
      await act(async () => {
        fireEvent.click(screen.getByTestId("act"));
      });
      expect(screen.getByTestId("act")).toHaveAttribute("aria-disabled", "true");
      rerender(ui(true));
      expectPending(screen.getByTestId("act"));
      expect(screen.getByTestId("act")).toBeDisabled();
      expect(screen.getByTestId("act")).not.toHaveAttribute("aria-disabled");
      await act(async () => d.resolve());
      expect(undo).toHaveBeenCalledTimes(1);
    });

    // T4
    it("a render element's aria-disabled is removed while the Action is idle (owned)", async () => {
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t}>
                <Toast.Action data-testid="act" render={<button aria-disabled="true" />} />
              </Toast.Root>
            ))
          }
        />,
      );
      await call(() => manager({ title: "A", action: { label: "Undo", action: () => {} } }));
      expect(screen.getByTestId("act")).not.toHaveAttribute("aria-disabled");
    });
  });

  // #146, conventions 2.5.1: the default is "ignore" for every Action (#329); "run" mode overlaps runs.
  describe("whilePending (#146)", () => {
    function KeepOpen({ errors }: { errors: ErrorProbe }) {
      return (
        <Harness
          manager={manager}
          list={({ toasts }) => (
            <ErrorWatch probe={errors}>
              {toasts.map((t) => (
                <Toast.Root key={t.id} toast={t} data-testid={`toast-${t.id}`}>
                  <Toast.Action data-testid="act" closeOnActivate={false} whilePending="run" />
                </Toast.Root>
              ))}
            </ErrorWatch>
          )}
        />
      );
    }

    // W6 flips
    it('closeOnActivate={false} with whilePending="run" runs every click; timer paused and Root pending until both settle', async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const runs = [deferred(), deferred()];
      let call_ = 0;
      const retry = vi.fn(() => runs[call_++]!.promise);
      const errors = errorProbe();
      render(<KeepOpen errors={errors} />);
      const id = await call(() =>
        manager({ title: "A", duration: 1000, action: { label: "Retry", action: retry } }),
      );
      let second = false;
      await act(async () => {
        fireEvent.click(screen.getByTestId("act"));
      });
      await act(async () => {
        second = fireEvent.click(screen.getByTestId("act"));
      });
      expect(retry).toHaveBeenCalledTimes(2);
      expect(second).toBe(true); // not cancelled
      const action = screen.getByTestId("act");
      expect(action).not.toHaveAttribute("aria-disabled");
      expectPending(action);
      expectPending(root(id));
      await act(async () => runs[1]!.resolve());
      await flushMicrotasks(2);
      expectPending(action);
      expectPending(root(id));
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(queryRoot(id)).not.toBeNull();
      await act(async () => runs[0]!.resolve());
      await flushMicrotasks(2);
      expectNotPending(action);
      expectNotPending(root(id));
      expect(queryRoot(id)).not.toBeNull();
      expectReported(errors);
    });

    it.each([
      ["while the newer run is pending", false],
      ["after the newer run resolved", true],
    ] as const)('"run": an older run rejecting %s is reported', async (_l, newerFirst) => {
      const runs = [deferred(), deferred()];
      let call_ = 0;
      const errors = errorProbe();
      render(<KeepOpen errors={errors} />);
      await call(() =>
        manager({ title: "A", action: { label: "Retry", action: () => runs[call_++]!.promise } }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId("act"));
        fireEvent.click(screen.getByTestId("act"));
      });
      if (newerFirst) await act(async () => runs[1]!.resolve());
      const older = new Error("older");
      await act(async () => runs[0]!.reject(older));
      if (!newerFirst) await act(async () => runs[1]!.resolve());
      await flushMicrotasks(2);
      expectReported(errors, older);
    });

    it('"run": the latest run rejecting is reported', async () => {
      const runs = [deferred(), deferred()];
      let call_ = 0;
      const errors = errorProbe();
      render(<KeepOpen errors={errors} />);
      await call(() =>
        manager({ title: "A", action: { label: "Retry", action: () => runs[call_++]!.promise } }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId("act"));
        fireEvent.click(screen.getByTestId("act"));
      });
      const latest = new Error("latest");
      await act(async () => runs[1]!.reject(latest));
      await act(async () => runs[0]!.resolve());
      await flushMicrotasks(2);
      expectReported(errors, latest);
    });

    it('a closing Action with whilePending="run": two calls, the toast closes once', async () => {
      const runs = [deferred(), deferred()];
      let call_ = 0;
      const undo = vi.fn(() => runs[call_++]!.promise);
      const onClose = vi.fn();
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t} data-testid={`toast-${t.id}`}>
                <Toast.Action data-testid="act" whilePending="run" />
              </Toast.Root>
            ))
          }
        />,
      );
      const id = await call(() =>
        manager({ title: "A", action: { label: "Undo", action: undo }, onClose }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId("act"));
        fireEvent.click(screen.getByTestId("act"));
      });
      expect(undo).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("act")).not.toHaveAttribute("aria-disabled");
      await act(async () => runs[0]!.resolve());
      await flushMicrotasks(2);
      // Not at the first resolved run: the toast leaves when the last run settles.
      expect(queryRoot(id)).not.toBeNull();
      expectPending(root(id));
      await act(async () => runs[1]!.resolve());
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('"run" on a closing Action: the first run resolves, the latest rejects: reported, the toast stays', async () => {
      const runs = [deferred(), deferred()];
      let call_ = 0;
      const errors = errorProbe();
      let last: ToastViewportState | undefined;
      render(
        <Harness
          manager={manager}
          list={(state) => {
            last = state;
            return (
              <ErrorWatch probe={errors}>
                {state.toasts.map((t) => (
                  <Toast.Root key={t.id} toast={t} data-testid={`toast-${t.id}`}>
                    <Toast.Action data-testid="act" whilePending="run" />
                  </Toast.Root>
                ))}
              </ErrorWatch>
            );
          }}
        />,
      );
      const id = await call(() =>
        manager({ title: "A", action: { label: "Undo", action: () => runs[call_++]!.promise } }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId("act"));
        fireEvent.click(screen.getByTestId("act"));
      });
      await act(async () => runs[0]!.resolve());
      await flushMicrotasks(2);
      // The close waits for the last run in flight and needs the latest run to resolve (#146
      // review F1): the toast stays, pending.
      expect(queryRoot(id)).not.toBeNull();
      expectPending(root(id));
      const late = new Error("late");
      await act(async () => runs[1]!.reject(late));
      await flushMicrotasks(2);
      // The latest run rejected: the toast is not closed.
      expectReported(errors, late);
      expect(last?.toasts.map((t) => [t.id, t.ending])).toEqual([[id, false]]);
    });

    it("types: whilePending on Toast.Action; not on Toast.Close or the toast() action options", () => {
      expectTypeOf<NonNullable<ToastActionProps["whilePending"]>>().toEqualTypeOf<
        "run" | "ignore"
      >();
      expectTypeOf<ToastCloseProps>().not.toHaveProperty("whilePending");
      expectTypeOf<ToastActionOptions>().not.toHaveProperty("whilePending");
    });

    it("types: closeOnActivate is the close-after-action flag; closeOnSettle is not a prop (conventions 2.5.1, #201)", () => {
      expectTypeOf<NonNullable<ToastActionProps["closeOnActivate"]>>().toEqualTypeOf<boolean>();
      expectTypeOf<ToastActionProps>().not.toHaveProperty("closeOnSettle");
    });
  });

  describe("onClose", () => {
    it("is called once per close with each reason", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const reasons: string[] = [];
      const onClose = (d: ToastCloseDetails) => {
        reasons.push(`${d.id}:${d.reason}`);
      };
      render(<Harness manager={manager} limit={10} />);
      const a = await call(() => manager({ id: "a", title: "A", onClose }));
      const b = await call(() => manager({ id: "b", title: "B", onClose, duration: null }));
      const c = await call(() => manager({ id: "c", title: "C", onClose, duration: null }));
      const e = await call(() => manager({ id: "e", title: "E", onClose, duration: null }));
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      await flushMicrotasks(2);
      expect(reasons).toEqual(["a:timeout"]);
      expect(queryRoot(a)).toBeNull();
      await act(async () => {
        fireEvent.click(screen.getByTestId(`close-${b}`));
      });
      await flushMicrotasks(2);
      act(() => root(c).focus());
      await act(async () => {
        fireEvent.keyDown(root(c), { key: "Escape" });
      });
      await flushMicrotasks(2);
      await call(() => manager.dismiss(e));
      await flushMicrotasks(2);
      expect(reasons).toEqual(["a:timeout", "b:dismiss", "c:dismiss", "e:dismiss"]);
      // Idempotent: a second dismissal of a gone toast does nothing.
      await call(() => manager.dismiss(e));
      await flushMicrotasks(2);
      expect(reasons).toHaveLength(4);
    });

    // #148: a handler, not an action (conventions 2.1).
    it("is called synchronously inside the dismissal click", async () => {
      const onClose = vi.fn();
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "A", onClose }));
      let calledDuringClick = false;
      const button = screen.getByTestId(`close-${id}`);
      await act(async () => {
        fireEvent.click(button);
        calledDuringClick = onClose.mock.calls.length > 0;
        await Promise.resolve();
      });
      expect(calledDuringClick).toBe(true);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("is not awaited: an unrelated transition commits while a slow onClose is still pending", async () => {
      const slow = deferred();
      const onClose = vi.fn(() => slow.promise);
      let setLabel!: (label: string) => void;
      function Unrelated() {
        const [label, set] = useState("old");
        setLabel = set;
        return <output data-testid="unrelated">{label}</output>;
      }
      render(
        <>
          <Harness manager={manager} />
          <Unrelated />
        </>,
      );
      const id = await call(() => manager({ title: "A", onClose }));
      await act(async () => {
        fireEvent.click(screen.getByTestId(`close-${id}`));
      });
      await flushMicrotasks(2);
      expect(onClose).toHaveBeenCalledTimes(1);
      // Were onClose awaited inside a transition (the old `closeAction`), every transition in
      // the app would be entangled with it and this one would wait for `slow` (conventions 2.3
      // item 5).
      await act(async () => {
        startTransition(() => setLabel("new"));
      });
      await flushMicrotasks(2);
      expect(screen.getByTestId("unrelated")).toHaveTextContent("new");
      await act(async () => slow.resolve());
    });

    it("a rejection goes to reportError, not a boundary around the list", async () => {
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const errors = errorProbe();
      const failure = new Error("delete failed");
      render(
        <ErrorWatch probe={errors}>
          <Harness manager={manager} />
        </ErrorWatch>,
      );
      const id = await call(() =>
        manager({
          title: "A",
          onClose: async () => {
            await Promise.resolve();
            throw failure;
          },
        }),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId(`close-${id}`));
      });
      await flushMicrotasks(2);
      expectReported(errors);
      expect(reportError).toHaveBeenCalledExactlyOnceWith(failure);
      expect(screen.queryByTestId("error-catcher")).toBeNull();
    });

    it("a synchronous throw goes to reportError; the toast still closes and the others still hear theirs", async () => {
      silenceErrors();
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const failure = new Error("handler bug");
      const other = vi.fn();
      render(<Harness manager={manager} limit={10} />);
      await call(() =>
        manager({
          id: "a",
          title: "A",
          duration: null,
          onClose: () => {
            throw failure;
          },
        }),
      );
      await call(() => manager({ id: "b", title: "B", duration: null, onClose: other }));
      await call(() => manager.dismiss());
      await flushMicrotasks(2);
      expect(reportError).toHaveBeenCalledExactlyOnceWith(failure);
      expect(other).toHaveBeenCalledTimes(1);
      expect(queryRoot("a")).toBeNull();
    });

    it("is not called when the Viewport unmounts; the queue survives for the next Viewport", async () => {
      const onClose = vi.fn();
      const { unmount } = render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "Keep me", onClose }));
      unmount();
      await flushMicrotasks(2);
      expect(onClose).not.toHaveBeenCalled();
      render(<Harness manager={manager} />);
      await flushMicrotasks(2);
      expect(root(id)).toHaveTextContent("Keep me");
    });
  });

  describe("viewport remount", () => {
    it("does not announce a restored toast again", async () => {
      const { unmount } = render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "Archived", duration: null }));
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenCalledTimes(1);
      unmount();
      render(<Harness manager={manager} />);
      await flushMicrotasks(2);
      expect(root(id)).toHaveTextContent("Archived");
      expect(ariaNotify).toHaveBeenCalledTimes(1);
      // A changed text is still announced.
      await call(() => manager.update(id, { title: "Archived 2" }));
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenLastCalledWith("Archived 2", { priority: "normal" });
    });
  });

  describe("timers", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    });

    const advance = (ms: number) =>
      act(async () => {
        vi.advanceTimersByTime(ms);
      });

    it("defaults to 5000 ms", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "A" }));
      await advance(4999);
      expect(queryRoot(id)).not.toBeNull();
      await advance(1);
      expect(queryRoot(id)).toBeNull();
    });

    it("uses the Viewport duration, a per-toast duration, and null for persistent", async () => {
      render(<Harness manager={manager} duration={2000} limit={10} />);
      const a = await call(() => manager({ title: "A" }));
      const b = await call(() => manager({ title: "B", duration: 500 }));
      const c = await call(() => manager({ title: "C", duration: null }));
      await advance(500);
      expect(queryRoot(b)).toBeNull();
      expect(queryRoot(a)).not.toBeNull();
      await advance(1500);
      expect(queryRoot(a)).toBeNull();
      await advance(60_000);
      expect(queryRoot(c)).not.toBeNull();
    });

    it("an action toast is persistent unless it has a duration", async () => {
      render(<Harness manager={manager} limit={10} />);
      const a = await call(() => manager({ title: "A", action: { label: "Undo", action() {} } }));
      const b = await call(() =>
        manager({ title: "B", duration: 8000, action: { label: "Undo", action() {} } }),
      );
      await advance(8000);
      expect(queryRoot(b)).toBeNull();
      await advance(60_000);
      expect(queryRoot(a)).not.toBeNull();
    });

    it("starts only when visible: a queued toast's timer starts when it is shown", async () => {
      render(<Harness manager={manager} limit={1} />);
      const a = await call(() => manager({ title: "A", duration: 1000 }));
      const b = await call(() => manager({ title: "B", duration: 1000 }));
      await advance(1000);
      expect(queryRoot(a)).toBeNull();
      expect(queryRoot(b)).not.toBeNull();
      await advance(999);
      expect(queryRoot(b)).not.toBeNull();
      await advance(1);
      expect(queryRoot(b)).toBeNull();
    });

    it("an update with a new duration restarts the timer", async () => {
      render(<Harness manager={manager} />);
      const a = await call(() => manager({ title: "A", duration: 1000 }));
      await advance(800);
      await call(() => manager.update(a, { duration: 1000 }));
      await advance(300);
      expect(queryRoot(a)).toBeNull();
      const b = await call(() => manager({ title: "B", duration: 1000 }));
      await advance(800);
      await call(() => manager.update(b, { duration: 2000 }));
      await advance(1500);
      expect(queryRoot(b)).not.toBeNull();
      await advance(500);
      expect(queryRoot(b)).toBeNull();
    });

    it("a pending promise toast has no timer; it starts on settle", async () => {
      render(<Harness manager={manager} />);
      const d = deferred();
      await call(() => {
        void manager.promise(d.promise, {
          pending: { title: "…" },
          success: { title: "Done", duration: 1000 },
        });
      });
      await advance(10_000);
      expect(roots()).toHaveLength(1);
      await act(async () => d.resolve());
      await flushMicrotasks(2);
      await advance(1000);
      expect(roots()).toHaveLength(0);
    });
  });

  describe("pausing", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    });

    const advance = (ms: number) =>
      act(async () => {
        vi.advanceTimersByTime(ms);
      });

    it("pauses on pointer over the region and resumes with the remaining time", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "A", duration: 1000 }));
      await advance(600);
      act(() => {
        fireEvent.pointerEnter(region());
      });
      expect(region()).toHaveAttribute("data-paused", "");
      await advance(5000);
      expect(queryRoot(id)).not.toBeNull();
      act(() => {
        fireEvent.pointerLeave(region());
      });
      expect(region()).not.toHaveAttribute("data-paused");
      await advance(399);
      expect(queryRoot(id)).not.toBeNull();
      await advance(1);
      expect(queryRoot(id)).toBeNull();
    });

    it("pauses while focus is inside the region", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "A", duration: 1000 }));
      act(() => root(id).focus());
      expect(region()).toHaveAttribute("data-paused", "");
      await advance(5000);
      expect(queryRoot(id)).not.toBeNull();
      act(() => screen.getByTestId("outside").focus());
      expect(region()).not.toHaveAttribute("data-paused");
      await advance(1000);
      expect(queryRoot(id)).toBeNull();
    });

    it("pauses while the document is hidden", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "A", duration: 1000 }));
      const state = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(region()).toHaveAttribute("data-paused", "");
      await advance(5000);
      expect(queryRoot(id)).not.toBeNull();
      state.mockReturnValue("visible");
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await advance(1000);
      expect(queryRoot(id)).toBeNull();
    });

    // #160 M1: the mount reads the visibility; no `visibilitychange` fires for a hidden start.
    it("starts paused when mounted while the document is hidden", async () => {
      const state = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
      render(<Harness manager={manager} />);
      expect(region()).toHaveAttribute("data-paused", "");
      const id = await call(() => manager({ title: "A", duration: 1000 }));
      await advance(5000);
      expect(queryRoot(id)).not.toBeNull();
      state.mockReturnValue("visible");
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(region()).not.toHaveAttribute("data-paused");
      await advance(1000);
      expect(queryRoot(id)).toBeNull();
      state.mockRestore();
    });

    it("pauses while the window is blurred", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "A", duration: 1000 }));
      act(() => {
        window.dispatchEvent(new Event("blur"));
      });
      expect(region()).toHaveAttribute("data-paused", "");
      await advance(5000);
      expect(queryRoot(id)).not.toBeNull();
      act(() => {
        window.dispatchEvent(new Event("focus"));
      });
      await advance(1000);
      expect(queryRoot(id)).toBeNull();
    });

    // #63 L3
    it("a hover pause ends when the region empties under the pointer", async () => {
      render(<Harness manager={manager} />);
      const a = await call(() => manager({ title: "A", duration: 1000 }));
      act(() => {
        fireEvent.pointerEnter(region());
      });
      expect(region()).toHaveAttribute("data-paused", "");
      // The Close click is under the pointer; the hidden region gets no `pointerleave`.
      await act(async () => {
        fireEvent.click(screen.getByTestId(`close-${a}`));
      });
      expect(queryRoot(a)).toBeNull();
      expect(region()).not.toHaveAttribute("data-paused");
      const b = await call(() => manager({ title: "B", duration: 1000 }));
      expect(region()).not.toHaveAttribute("data-paused");
      await advance(1000);
      expect(queryRoot(b)).toBeNull();
    });

    it("pauses only the pending toast's timer while its siblings run", async () => {
      const d = deferred();
      render(<Harness manager={manager} />);
      const a = await call(() =>
        manager({ title: "A", duration: 1000, action: { label: "Undo", action: () => d.promise } }),
      );
      const b = await call(() => manager({ title: "B", duration: 1000 }));
      await act(async () => {
        fireEvent.click(screen.getByTestId(`action-${a}`));
      });
      expect(region()).not.toHaveAttribute("data-paused");
      await advance(1000);
      expect(queryRoot(b)).toBeNull();
      expect(queryRoot(a)).not.toBeNull();
      await act(async () => d.resolve());
    });
  });

  describe("keyboard and focus", () => {
    it("F8 focuses the newest toast and prevents the default", async () => {
      const user = setupUser();
      render(<Harness manager={manager} />);
      await call(() => manager({ title: "A", duration: null }));
      const b = await call(() => manager({ title: "B", duration: null }));
      act(() => screen.getByTestId("outside").focus());
      const event = new KeyboardEvent("keydown", {
        key: "F8",
        code: "F8",
        cancelable: true,
        bubbles: true,
      });
      act(() => {
        document.activeElement!.dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(true);
      expect(root(b)).toHaveFocus();
      // Escape returns focus to where it was before F8.
      await user.keyboard("{ArrowUp}");
      await user.keyboard("{Escape}");
      await flushMicrotasks(2);
      expect(root(b)).toHaveFocus();
      await user.keyboard("{Escape}");
      await flushMicrotasks(2);
      expect(screen.getByTestId("outside")).toHaveFocus();
    });

    it("F8 does nothing without toasts; hotkey={null} installs no listener", async () => {
      const { unmount } = render(<Harness manager={manager} />);
      const event = new KeyboardEvent("keydown", {
        key: "F8",
        code: "F8",
        cancelable: true,
        bubbles: true,
      });
      document.body.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      unmount();
      const add = vi.spyOn(document, "addEventListener");
      render(<Harness manager={manager} hotkey={null} />);
      expect(add.mock.calls.filter(([type]) => type === "keydown")).toHaveLength(0);
    });

    it("supports a modifier hotkey", async () => {
      render(<Harness manager={manager} hotkey={["altKey", "KeyT"]} />);
      const id = await call(() => manager({ title: "A", duration: null }));
      act(() => {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { key: "t", code: "KeyT", bubbles: true }),
        );
      });
      expect(root(id)).not.toHaveFocus();
      act(() => {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { key: "†", code: "KeyT", altKey: true, bubbles: true }),
        );
      });
      expect(root(id)).toHaveFocus();
    });

    it("ignores the hotkey with an unlisted modifier held (Ctrl+F8 is not F8)", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "A", duration: null }));
      for (const modifier of ["ctrlKey", "altKey", "shiftKey", "metaKey"]) {
        const event = new KeyboardEvent("keydown", {
          key: "F8",
          code: "F8",
          [modifier]: true,
          cancelable: true,
          bubbles: true,
        });
        act(() => {
          document.body.dispatchEvent(event);
        });
        expect(event.defaultPrevented).toBe(false);
        expect(root(id)).not.toHaveFocus();
      }
      act(() => {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { key: "F8", code: "F8", bubbles: true }),
        );
      });
      expect(root(id)).toHaveFocus();
    });

    it("ArrowDown / ArrowUp move between toasts without wrapping", async () => {
      const user = setupUser();
      render(<Harness manager={manager} />);
      const ids = await call(() =>
        ["A", "B", "C"].map((t) => manager({ title: t, duration: null })),
      );
      act(() => root(ids[0]!).focus());
      await user.keyboard("{ArrowUp}");
      expect(root(ids[0]!)).toHaveFocus();
      await user.keyboard("{ArrowDown}");
      expect(root(ids[1]!)).toHaveFocus();
      await user.keyboard("{ArrowDown}");
      expect(root(ids[2]!)).toHaveFocus();
      await user.keyboard("{ArrowDown}");
      expect(root(ids[2]!)).toHaveFocus();
      // From a button inside a toast too.
      act(() => screen.getByTestId(`close-${ids[1]!}`).focus());
      await user.keyboard("{ArrowUp}");
      expect(root(ids[0]!)).toHaveFocus();
    });

    // #113 A3
    it("leaves ArrowDown / ArrowUp to an element inside a toast that uses them itself", async () => {
      const user = setupUser();
      const list = ({ toasts }: ToastViewportState) =>
        toasts.map((t) =>
          renderToast(
            t,
            <>
              <input data-testid={`input-${t.id}`} aria-label="Reply" />
              <textarea data-testid={`textarea-${t.id}`} aria-label="Note" />
              <select data-testid={`select-${t.id}`} aria-label="Pick">
                <option>a</option>
                <option>b</option>
              </select>
              <div data-testid={`editable-${t.id}`} contentEditable tabIndex={0} />
              <input type="radio" data-testid={`radio-${t.id}`} aria-label="Option" />
              <input type="range" data-testid={`range-${t.id}`} aria-label="Level" />
              <div
                data-testid={`slider-${t.id}`}
                role="slider"
                aria-label="Volume"
                aria-valuenow={0}
                tabIndex={0}
              />
              <input type="checkbox" data-testid={`checkbox-${t.id}`} aria-label="Check" />
            </>,
          ),
        );
      render(<Harness manager={manager} list={list} />);
      const ids = await call(() => ["A", "B"].map((t) => manager({ title: t, duration: null })));
      for (const part of ["input", "textarea", "select", "editable", "radio", "range", "slider"]) {
        const field = screen.getByTestId(`${part}-${ids[1]!}`);
        act(() => field.focus());
        const event = new KeyboardEvent("keydown", {
          key: "ArrowUp",
          bubbles: true,
          cancelable: true,
        });
        act(() => {
          field.dispatchEvent(event);
        });
        expect(event.defaultPrevented, part).toBe(false);
        expect(field, part).toHaveFocus();
      }
      // A checkbox does not use the arrows: they still move between toasts.
      act(() => screen.getByTestId(`checkbox-${ids[1]!}`).focus());
      await user.keyboard("{ArrowUp}");
      expect(root(ids[0]!)).toHaveFocus();
    });

    it("Escape dismisses the toast containing focus and moves focus to the next, else the previous", async () => {
      const user = setupUser();
      render(<Harness manager={manager} />);
      const ids = await call(() =>
        ["A", "B", "C"].map((t) => manager({ title: t, duration: null })),
      );
      act(() => screen.getByTestId(`close-${ids[1]!}`).focus());
      await user.keyboard("{Escape}");
      await flushMicrotasks(2);
      expect(queryRoot(ids[1]!)).toBeNull();
      expect(root(ids[2]!)).toHaveFocus();
      await user.keyboard("{Escape}");
      await flushMicrotasks(2);
      expect(root(ids[0]!)).toHaveFocus();
    });

    // Conventions 15 (#191): Escape during an IME composition cancels the composition only.
    it("an Escape of an IME composition in a field inside the toast does not dismiss it", async () => {
      const list = ({ toasts }: ToastViewportState) =>
        toasts.map((t) =>
          renderToast(t, <input data-testid={`input-${t.id}`} aria-label="Reply" />),
        );
      render(<Harness manager={manager} list={list} />);
      const id = await call(() => manager({ title: "A", duration: null }));
      const field = screen.getByTestId(`input-${id}`);
      act(() => field.focus());
      for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
        expect(fireEvent.keyDown(field, { key: "Escape", ...init })).toBe(true);
        await flushMicrotasks(2);
        expect(queryRoot(id)).not.toBeNull();
      }
      expect(fireEvent.keyDown(field, { key: "Escape" })).toBe(false);
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
    });

    // Conventions 15, innermost first: a Tooltip or HoverCard shown inside the toast is a global
    // layer, decided before the toast (rule 4), and the toast stands down while one is shown.
    it("a Tooltip shown inside the toast hides on the first Escape; the next dismisses the toast", async () => {
      const list = ({ toasts }: ToastViewportState) =>
        toasts.map((t) =>
          renderToast(
            t,
            <Tooltip.Root delay={0}>
              <Tooltip.Trigger data-testid={`tip-trigger-${t.id}`}>Info</Tooltip.Trigger>
              <Tooltip.Popup data-testid={`tip-${t.id}`}>More</Tooltip.Popup>
            </Tooltip.Root>,
          ),
        );
      render(<Harness manager={manager} list={list} />);
      const id = await call(() => manager({ title: "A", duration: null }));
      const trigger = screen.getByTestId(`tip-trigger-${id}`);
      const tip = screen.getByTestId(`tip-${id}`);
      act(() => {
        trigger.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
      });
      await flushTasks(2);
      expect(isPopoverOpen(tip)).toBe(true);
      act(() => trigger.focus());
      expect(fireEvent.keyDown(trigger, { key: "Escape" })).toBe(false);
      expect(isPopoverOpen(tip)).toBe(false);
      await flushTasks(2);
      expect(queryRoot(id)).not.toBeNull();
      expect(fireEvent.keyDown(trigger, { key: "Escape" })).toBe(false);
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
    });

    it("a HoverCard shown inside the toast closes on the first Escape; the next dismisses the toast", async () => {
      const list = ({ toasts }: ToastViewportState) =>
        toasts.map((t) =>
          renderToast(
            t,
            <HoverCard.Root defaultOpen>
              <HoverCard.Trigger href="/u/ada" data-testid={`card-trigger-${t.id}`}>
                @ada
              </HoverCard.Trigger>
              <HoverCard.Popup data-testid={`card-${t.id}`}>Ada</HoverCard.Popup>
            </HoverCard.Root>,
          ),
        );
      render(<Harness manager={manager} list={list} />);
      const id = await call(() => manager({ title: "A", duration: null }));
      await flushTasks(2);
      const card = screen.getByTestId(`card-${id}`);
      const trigger = screen.getByTestId(`card-trigger-${id}`);
      expect(isPopoverOpen(card)).toBe(true);
      act(() => trigger.focus());
      expect(fireEvent.keyDown(trigger, { key: "Escape" })).toBe(false);
      expect(isPopoverOpen(card)).toBe(false);
      await flushTasks(2);
      expect(queryRoot(id)).not.toBeNull();
      expect(fireEvent.keyDown(trigger, { key: "Escape" })).toBe(false);
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
    });

    // Conventions 15 rule 4 (#194): the toast records its Escape on the Root in capture and
    // decides last, after the global layers (Tooltip, HoverCard).
    describe("Escape decided last (#194)", () => {
      const withField = ({ toasts }: ToastViewportState) =>
        toasts.map((t) =>
          renderToast(t, <input data-testid={`input-${t.id}`} aria-label="Reply" />),
        );

      it("a stopPropagation() in a field inside the toast: dismissed, after the dispatch", async () => {
        render(<Harness manager={manager} list={withField} />);
        const id = await call(() => manager({ title: "A", duration: null }));
        const field = screen.getByTestId(`input-${id}`);
        act(() => field.focus());
        field.addEventListener("keydown", (event) => event.stopPropagation());
        fireEvent.keyDown(field, { key: "Escape" });
        expect(queryRoot(id)).not.toBeNull();
        await flushMicrotasks(2);
        expect(queryRoot(id)).toBeNull();
      });

      it("a preventDefault() in a field inside the toast: kept", async () => {
        render(<Harness manager={manager} list={withField} />);
        const id = await call(() => manager({ title: "A", duration: null }));
        const field = screen.getByTestId(`input-${id}`);
        act(() => field.focus());
        field.addEventListener("keydown", (event) => {
          event.stopPropagation();
          event.preventDefault();
        });
        fireEvent.keyDown(field, { key: "Escape" });
        await flushTasks(2);
        expect(queryRoot(id)).not.toBeNull();
      });

      it("a Tooltip shown elsewhere hides on the first Escape; the next dismisses the toast", async () => {
        const before = (
          <Tooltip.Root delay={0}>
            <Tooltip.Trigger data-testid="tip-trigger">Info</Tooltip.Trigger>
            <Tooltip.Popup data-testid="tip">More</Tooltip.Popup>
          </Tooltip.Root>
        );
        render(<Harness manager={manager} list={withField} before={before} />);
        const id = await call(() => manager({ title: "A", duration: null }));
        const tip = screen.getByTestId("tip");
        act(() => {
          screen
            .getByTestId("tip-trigger")
            .dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
        });
        await flushTasks(2);
        expect(isPopoverOpen(tip)).toBe(true);
        const field = screen.getByTestId(`input-${id}`);
        act(() => field.focus());
        expect(fireEvent.keyDown(field, { key: "Escape" })).toBe(false);
        expect(isPopoverOpen(tip)).toBe(false);
        await flushTasks(2);
        expect(queryRoot(id)).not.toBeNull();
        expect(fireEvent.keyDown(field, { key: "Escape" })).toBe(false);
        await flushMicrotasks(2);
        expect(queryRoot(id)).toBeNull();
      });

      it("a Menu open inside the toast: the toast stands down (its snapshot)", async () => {
        const list = ({ toasts }: ToastViewportState) =>
          toasts.map((t) =>
            renderToast(
              t,
              <Menu.Root defaultOpen>
                <Menu.Trigger data-testid={`menu-trigger-${t.id}`}>Actions</Menu.Trigger>
                <Menu.Popup data-testid={`menu-${t.id}`}>
                  <Menu.Item>Rename</Menu.Item>
                </Menu.Popup>
              </Menu.Root>,
            ),
          );
        render(<Harness manager={manager} list={list} />);
        const id = await call(() => manager({ title: "A", duration: null }));
        await flushTasks(2);
        const menu = screen.getByTestId(`menu-${id}`);
        expect(isPopoverOpen(menu)).toBe(true);
        const trigger = screen.getByTestId(`menu-trigger-${id}`);
        // Propagation stopped as well: the snapshot was taken at the record.
        trigger.addEventListener("keydown", (event) => event.stopPropagation());
        fireEvent.keyDown(trigger, { key: "Escape" });
        await flushTasks(2);
        expect(queryRoot(id)).not.toBeNull();
      });

      it("an auto popover inside the toast whose watcher closes it first: the toast stays (snapshot at the record)", async () => {
        const list = ({ toasts }: ToastViewportState) =>
          toasts.map((t) =>
            renderToast(
              t,
              <div popover="auto" data-testid={`pop-${t.id}`}>
                <button type="button" data-testid={`in-pop-${t.id}`}>
                  In popover
                </button>
              </div>,
            ),
          );
        render(<Harness manager={manager} list={list} />);
        const id = await call(() => manager({ title: "A", duration: null }));
        const pop = screen.getByTestId(`pop-${id}`);
        act(() => pop.showPopover());
        const button = screen.getByTestId(`in-pop-${id}`);
        // Stands in for the popover's close watcher, which closes it after the dispatch and
        // before the toast decides on the late path: the decision must not find it closed.
        button.addEventListener("keydown", (event) => {
          event.stopPropagation();
          pop.hidePopover();
        });
        fireEvent.keyDown(button, { key: "Escape" });
        await flushTasks(2);
        expect(isPopoverOpen(pop)).toBe(false);
        expect(queryRoot(id)).not.toBeNull();
      });

      it("a toast whose Viewport is inside a non-modal Dialog: the toast, then the dialog", async () => {
        render(
          <Dialog.Root defaultOpen modal={false}>
            <Dialog.Popup data-testid="dialog" aria-label="Panel">
              <button type="button" data-testid="in-dialog">
                Inside
              </button>
              <Harness manager={manager} list={withField} />
            </Dialog.Popup>
          </Dialog.Root>,
        );
        await flushTasks(2);
        const dialog = screen.getByTestId("dialog") as HTMLDialogElement;
        expect(dialog.open).toBe(true);
        const id = await call(() => manager({ title: "A", duration: null }));
        const field = screen.getByTestId(`input-${id}`);
        act(() => field.focus());
        expect(fireEvent.keyDown(field, { key: "Escape" })).toBe(false);
        await flushTasks(2);
        expect(queryRoot(id)).toBeNull();
        expect(dialog.open).toBe(true);
        expect(fireEvent.keyDown(screen.getByTestId("in-dialog"), { key: "Escape" })).toBe(false);
        await flushTasks(2);
        expect(dialog.open).toBe(false);
      });
    });

    it("returns focus to the element focused before a Tab into the region, else the body", async () => {
      const user = setupUser();
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "A", duration: null }));
      const outside = screen.getByTestId("outside");
      act(() => outside.focus());
      await user.tab();
      expect(root(id)).toHaveFocus();
      await user.click(screen.getByTestId(`close-${id}`));
      await flushMicrotasks(2);
      expect(outside).toHaveFocus();

      const other = await call(() => manager({ title: "B", duration: null }));
      act(() => (document.activeElement as HTMLElement).blur());
      act(() => root(other).focus()); // relatedTarget is null: nothing to return to
      await call(() => manager.dismiss(other));
      expect(document.activeElement).toBe(document.body);
    });
  });

  describe("suspending content", () => {
    it("guards a suspending toast: empty Root, nothing announced, no timer; then reveals", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const { Suspender, resolve } = createSuspender();
      render(
        <Suspense fallback={<div data-testid="app-fallback" />}>
          <Harness manager={manager} limit={10} />
        </Suspense>,
      );
      const plain = await call(() => manager({ title: "Plain", duration: null }));
      const slow = await call(() =>
        manager({ title: <Suspender value="avatar" />, duration: 1000 }),
      );
      expect(screen.queryByTestId("app-fallback")).toBeNull();
      expect(root(plain)).toBeVisible();
      const r = root(slow);
      expectNotPending(r);
      expect(r).not.toHaveTextContent("avatar");
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenCalledTimes(1);
      expect(ariaNotify).toHaveBeenLastCalledWith("Plain", { priority: "normal" });
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(queryRoot(slow)).not.toBeNull();
      await act(async () => {
        resolve("avatar", "Ada");
        await vi.advanceTimersByTimeAsync(400);
      });
      await flushMicrotasks(2);
      expect(root(slow)).toHaveTextContent("Ada");
      expect(ariaNotify).toHaveBeenLastCalledWith("Ada", { priority: "normal" });
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(queryRoot(slow)).toBeNull();
    });

    it("a consumer Suspense inside the Root shows its own fallback", async () => {
      const { Suspender } = createSuspender();
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t} data-testid="root">
                <Suspense fallback={<span>Loading…</span>}>
                  <Toast.Title />
                </Suspense>
              </Toast.Root>
            ))
          }
        />,
      );
      await call(() => manager({ title: <Suspender value="x" /> }));
      expect(screen.getByTestId("root")).toHaveTextContent("Loading…");
    });
  });

  describe("fallback on Toast.Root", () => {
    function fallbackList(fallback: ReactNode): ToastViewportProps["children"] {
      return ({ toasts }) =>
        toasts.map((t) => (
          <Toast.Root key={t.id} toast={t} data-testid={`toast-${t.id}`} fallback={fallback}>
            <Toast.Title />
            <Toast.Description />
          </Toast.Root>
        ));
    }

    it("renders the fallback while the content suspends: not pending, silent, no timer; then reveals", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const { Suspender, resolve } = createSuspender();
      render(
        <Suspense fallback={<div data-testid="app-fallback" />}>
          <Harness
            manager={manager}
            list={fallbackList(<span data-testid="skeleton">Skeleton</span>)}
          />
        </Suspense>,
      );
      const id = await call(() =>
        manager({ title: <Suspender value="avatar" />, description: "joined", duration: 1000 }),
      );
      await flushMicrotasks(2);
      expect(screen.queryByTestId("app-fallback")).toBeNull();
      const r = root(id);
      // In the same commit as the add: the boundary is new, so its fallback shows at once.
      expect(r).toContainElement(screen.getByTestId("skeleton"));
      expectNotPending(r);
      expect(r).not.toHaveAttribute("data-pending");
      expect(ariaNotify).not.toHaveBeenCalled();
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(queryRoot(id)).not.toBeNull();
      await act(async () => {
        resolve("avatar", "Ada");
        await vi.advanceTimersByTimeAsync(400);
      });
      await flushMicrotasks(2);
      expect(screen.queryByTestId("skeleton")).toBeNull();
      expect(root(id)).toHaveTextContent("Adajoined");
      expect(ariaNotify).toHaveBeenCalledTimes(1);
      expect(ariaNotify).toHaveBeenCalledWith("Ada joined", { priority: "normal" });
      // The timer started at the reveal, not at the mount.
      await act(async () => {
        vi.advanceTimersByTime(900);
      });
      expect(queryRoot(id)).not.toBeNull();
      await act(async () => {
        vi.advanceTimersByTime(100);
      });
      expect(queryRoot(id)).toBeNull();
    });

    it("an update whose content suspends shows the fallback again and pauses the timer", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const { Suspender, resolve } = createSuspender();
      render(
        <Harness
          manager={manager}
          list={fallbackList(
            <>
              <span data-testid="skeleton">Skeleton</span>
              {/* Committed after the first announcement: still announces nothing. */}
              <Toast.Title>Loading…</Toast.Title>
            </>,
          )}
        />,
      );
      const id = await call(() => manager({ title: "Uploading", duration: 1000 }));
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenLastCalledWith("Uploading", { priority: "normal" });
      expect(screen.queryByTestId("skeleton")).toBeNull();
      await act(async () => {
        vi.advanceTimersByTime(500);
      });
      await call(() => manager.update(id, { title: <Suspender value="done" /> }));
      await flushMicrotasks(2);
      expect(root(id)).toContainElement(screen.getByTestId("skeleton"));
      expectNotPending(root(id));
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(queryRoot(id)).not.toBeNull();
      expect(ariaNotify).toHaveBeenCalledTimes(1);
      // The hidden committed Title keeps the shared id first in tree order, so the name stays
      // "Uploading" here (not "Loading…"): the fallback Title names the toast on mount only.
      expect(root(id)).toHaveAccessibleName("Uploading");
      await act(async () => {
        resolve("done", "Uploaded");
        await vi.advanceTimersByTimeAsync(400);
      });
      await flushMicrotasks(2);
      expect(screen.queryByTestId("skeleton")).toBeNull();
      expect(root(id)).toHaveTextContent("Uploaded");
      expect(ariaNotify).toHaveBeenCalledTimes(2);
      expect(ariaNotify).toHaveBeenLastCalledWith("Uploaded", { priority: "normal" });
      // Running again after the reveal; it closes within a full duration.
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(queryRoot(id)).toBeNull();
    });

    it("a Title inside the fallback names the toast but gates nothing", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const { Suspender, resolve } = createSuspender();
      render(
        <Harness manager={manager} list={fallbackList(<Toast.Title>Loading…</Toast.Title>)} />,
      );
      const id = await call(() => manager({ title: <Suspender value="avatar" />, duration: 1000 }));
      await flushMicrotasks(2);
      const r = root(id);
      expect(r).toHaveAccessibleName("Loading…");
      expect(ariaNotify).not.toHaveBeenCalled();
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(queryRoot(id)).not.toBeNull();
      expect(ariaNotify).not.toHaveBeenCalled();
      await act(async () => {
        resolve("avatar", "Ada");
        await vi.advanceTimersByTimeAsync(400);
      });
      await flushMicrotasks(2);
      expect(root(id)).toHaveAccessibleName("Ada");
      expect(ariaNotify).toHaveBeenCalledTimes(1);
      expect(ariaNotify).toHaveBeenCalledWith("Ada", { priority: "normal" });
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(queryRoot(id)).toBeNull();
    });
  });

  describe("suspending content inside a consumer boundary", () => {
    it("announces once the consumer's Suspense reveals the Title", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const { Suspender, resolve } = createSuspender();
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t} data-testid="root">
                <Suspense fallback={<span>Loading…</span>}>
                  <Toast.Title />
                  <Toast.Description />
                </Suspense>
              </Toast.Root>
            ))
          }
        />,
      );
      await call(() =>
        manager({ title: <Suspender value="x" />, description: "joined", duration: null }),
      );
      await flushMicrotasks(2);
      expect(screen.getByTestId("root")).toHaveTextContent("Loading…");
      expect(ariaNotify).not.toHaveBeenCalled();
      await act(async () => {
        resolve("x", "Ada");
        await vi.advanceTimersByTimeAsync(400);
      });
      await flushMicrotasks(2);
      expect(screen.getByTestId("root")).toHaveTextContent("Ada");
      // One announcement for the Title and Description revealed together.
      expect(ariaNotify).toHaveBeenCalledTimes(1);
      expect(ariaNotify).toHaveBeenCalledWith("Ada joined", { priority: "normal" });
    });
  });

  describe("announcements", () => {
    it("announces after the add commit, not synchronously, with Title and Description text", async () => {
      render(<Harness manager={manager} />);
      act(() => {
        manager({ title: "Saved", description: "All good" });
      });
      expect(ariaNotify).not.toHaveBeenCalled();
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenCalledTimes(1);
      expect(ariaNotify).toHaveBeenCalledWith("Saved All good", { priority: "normal" });
    });

    it("the toast's announce option, then the Viewport's prop, override; null silences", async () => {
      render(
        <Harness manager={manager} limit={10} announce={(t) => `Viewport: ${String(t.title)}`} />,
      );
      await call(() => manager({ title: "A" }));
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenLastCalledWith("Viewport: A", { priority: "normal" });
      await call(() => manager({ title: "B", announce: (t) => `Own: ${String(t.title)}` }));
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenLastCalledWith("Own: B", { priority: "normal" });
      await call(() => manager({ title: "C", announce: () => null }));
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenCalledTimes(2);
    });

    it("coalesces several adds in one tick into one call with the higher priority", async () => {
      render(<Harness manager={manager} />);
      await call(() => {
        manager({ title: "One" });
        manager({ title: "Two", priority: "high" });
      });
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenCalledTimes(1);
      expect(ariaNotify).toHaveBeenCalledWith("One Two", { priority: "high" });
    });

    it("does not announce an update with unchanged text, nor a dismissal", async () => {
      render(<Harness manager={manager} />);
      const id = await call(() => manager({ title: "A" }));
      await flushMicrotasks(2);
      await call(() => manager.update(id, { type: "info" }));
      await flushMicrotasks(2);
      await call(() => manager.dismiss(id));
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenCalledTimes(1);
    });

    it("announces a queued toast on add", async () => {
      render(<Harness manager={manager} limit={1} />);
      await call(() => {
        manager({ title: "Shown" });
        manager({ title: "Waiting", description: "in line" });
      });
      await flushMicrotasks(2);
      expect(ariaNotify).toHaveBeenCalledWith("Shown Waiting in line", { priority: "normal" });
    });

    // #160 M4: a queued toast has no DOM, so its text comes from `announceQueued`.
    it("applies the Viewport's announce to a toast queued beyond limit", async () => {
      render(
        <Harness manager={manager} limit={1} announce={(t) => `Viewport: ${String(t.title)}`} />,
      );
      await call(() => {
        manager({ title: "Shown" });
        manager({ title: "Waiting", description: "in line" });
      });
      await flushMicrotasks(2);
      // Only "Shown" is mounted: "Waiting" is queued.
      expect(roots()).toHaveLength(1);
      expect(ariaNotify).toHaveBeenCalledTimes(1);
      expect(ariaNotify).toHaveBeenCalledWith("Viewport: Shown Viewport: Waiting", {
        priority: "normal",
      });
    });

    it("does not throw without ariaNotify", async () => {
      delete (document as unknown as { ariaNotify?: unknown }).ariaNotify;
      render(<Harness manager={manager} />);
      await call(() => manager({ title: "A" }));
      await flushMicrotasks(2);
      expect(roots()).toHaveLength(1);
    });
  });

  describe("exit", () => {
    it("keeps the closing Root with data-ending and inert until dropped (same effect in jsdom)", async () => {
      const seen: [boolean, boolean][] = [];
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root
                key={t.id}
                toast={t}
                ref={(el) => {
                  if (el && t.ending) {
                    seen.push([el.hasAttribute("data-ending"), el.hasAttribute("inert")]);
                  }
                }}
              >
                <Toast.Title />
              </Toast.Root>
            ))
          }
        />,
      );
      const id = await call(() => manager({ title: "A" }));
      await call(() => manager.dismiss(id));
      expect(seen).toEqual([[true, true]]);
      expect(roots()).toHaveLength(0);
      expect(region().matches(":popover-open")).toBe(false);
    });

    it("drops an ending toast the consumer did not render a Root for", async () => {
      render(
        <Harness
          manager={manager}
          list={({ toasts }) => toasts.map((t) => <p key={t.id}>{String(t.title)}</p>)}
        />,
      );
      const id = await call(() => manager({ title: "A" }));
      await call(() => manager.dismiss(id));
      expect(region().matches(":popover-open")).toBe(false);
    });

    it("waits only for animations the ending state started, not a running progress bar", async () => {
      const timing = { getComputedTiming: () => ({ endTime: 5000 }) };
      // A progress bar that never finishes while the test runs (paused under data-paused).
      const progress = { finished: new Promise<void>(() => {}), effect: timing };
      let finishExit!: () => void;
      const exit = {
        finished: new Promise<void>((resolve) => {
          finishExit = resolve;
        }),
        effect: { getComputedTiming: () => ({ endTime: 200 }) },
      };
      let withExit = true;
      vi.spyOn(Element.prototype, "getAnimations").mockImplementation(function (this: Element) {
        if (!this.hasAttribute("role")) return [];
        const list: unknown[] = [progress];
        if (withExit && this.hasAttribute("data-ending")) list.push(exit);
        return list as Animation[];
      });
      render(<Harness manager={manager} />);
      const a = await call(() => manager({ title: "A", duration: null }));
      await call(() => manager.dismiss(a));
      expect(root(a)).toHaveAttribute("data-ending", "");
      await act(async () => finishExit());
      await flushMicrotasks(2);
      expect(queryRoot(a)).toBeNull();

      // No exit animation of its own: dropped at once, the progress bar notwithstanding.
      withExit = false;
      const b = await call(() => manager({ title: "B", duration: null }));
      await act(async () => {
        fireEvent.click(screen.getByTestId(`close-${b}`));
      });
      expect(queryRoot(b)).toBeNull();
    });

    it("keeps ending toasts in position (exiting toasts stay in state.toasts)", async () => {
      let last: ToastViewportState | undefined;
      const animations = new Map<string, () => void>();
      vi.spyOn(Element.prototype, "getAnimations").mockImplementation(function (this: Element) {
        const id = this.getAttribute("data-testid")?.replace("toast-", "");
        if (id === undefined || !this.hasAttribute("data-ending")) return [];
        let finish!: () => void;
        const finished = new Promise<void>((resolve) => {
          finish = resolve;
        });
        animations.set(id, finish);
        return [
          { finished, effect: { getComputedTiming: () => ({ endTime: 200 }) } },
        ] as unknown as Animation[];
      });
      render(
        <Harness
          manager={manager}
          list={(s) => {
            last = s;
            return s.toasts.map((t) => renderToast(t));
          }}
        />,
      );
      const ids = await call(() => ["A", "B", "C"].map((t) => manager({ title: t })));
      await call(() => manager.dismiss(ids[1]));
      expect(last?.toasts.map((t) => [t.id, t.ending])).toEqual([
        [ids[0], false],
        [ids[1], true],
        [ids[2], false],
      ]);
      expect(root(ids[1]!)).toHaveAttribute("data-ending", "");
      await act(async () => animations.get(ids[1]!)!());
      await flushMicrotasks(2);
      expect(last?.toasts.map((t) => t.id)).toEqual([ids[0], ids[2]]);
    });
  });

  describe("function props and render", () => {
    it("passes the documented state to Viewport, Root, Action and Close", async () => {
      const d = deferred();
      render(
        <Toast.Viewport
          manager={manager}
          data-testid="viewport"
          className={(s) => `viewport q${s.queued} n${s.toasts.length}`}
          style={(s) => ({ opacity: s.paused ? 0.5 : 1 })}
          limit={1}
        >
          {({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root
                key={t.id}
                toast={t}
                data-testid="root"
                className={(s) =>
                  `root ${s.type ?? "none"} ${s.priority} ${s.pending ? "busy" : "idle"}`
                }
                style={(s) => ({ zIndex: s.ending ? 0 : 1 })}
              >
                {(s) => (
                  <>
                    <Toast.Title className={(rs) => `title-${rs.priority}`} />
                    <span data-testid="root-child">{s.toast.id === t.id ? "same" : "other"}</span>
                    <Toast.Action
                      data-testid="act"
                      className={(as) => (as.pending ? "act busy" : "act idle")}
                    >
                      {(as) => `Undo ${as.toast.id === t.id}`}
                    </Toast.Action>
                    <Toast.Close data-testid="x" className={(cs) => `x-${cs.toast.type}`}>
                      Close
                    </Toast.Close>
                  </>
                )}
              </Toast.Root>
            ))
          }
        </Toast.Viewport>,
      );
      await call(() => {
        manager({
          title: "A",
          type: "warn",
          priority: "high",
          action: { label: "Undo", action: () => d.promise },
        });
        manager({ title: "B", priority: "high" });
      });
      expect(region()).toHaveClass("viewport", "q1", "n1");
      expect(region().style.opacity).toBe("1");
      expect(screen.getByTestId("root")).toHaveClass("root", "warn", "high", "idle");
      expect(screen.getByTestId("root").style.zIndex).toBe("1");
      expect(screen.getByTestId("root-child")).toHaveTextContent("same");
      expect(screen.getByTestId("act")).toHaveTextContent("Undo true");
      expect(screen.getByTestId("x")).toHaveClass("x-warn");
      expect(screen.getByText("A")).toHaveClass("title-high");
      await act(async () => {
        fireEvent.click(screen.getByTestId("act"));
      });
      expect(screen.getByTestId("act")).toHaveClass("act", "busy");
      expect(screen.getByTestId("root")).toHaveClass("busy");
      await act(async () => {
        fireEvent.pointerEnter(region());
      });
      expect(region().style.opacity).toBe("0.5");
      await act(async () => d.resolve());
    });

    it("render={<article />} keeps the handlers and forwards ref", async () => {
      const user = setupUser();
      let element: HTMLElement | null = null;
      render(
        <Harness
          manager={manager}
          list={({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root
                key={t.id}
                toast={t}
                data-testid="root"
                render={<article className="extra" />}
                ref={(el) => {
                  element = el;
                }}
              >
                <Toast.Title />
                <Toast.Close render={<button className="close" />}>Close</Toast.Close>
              </Toast.Root>
            ))
          }
        />,
      );
      const id = await call(() => manager({ title: "A", duration: null }));
      const r = screen.getByTestId("root");
      expect(r.tagName).toBe("ARTICLE");
      expect(r).toHaveClass("extra");
      expect(r).toHaveAttribute("role", "dialog");
      expect(element).toBe(r);
      act(() => r.focus());
      await user.keyboard("{Escape}");
      await flushMicrotasks(2);
      expect(screen.queryByTestId("root")).toBeNull();
      void id;
    });

    it("accepts a node as the Viewport's children", async () => {
      render(
        <Toast.Viewport manager={manager} data-testid="viewport">
          <p>Fixed</p>
        </Toast.Viewport>,
      );
      expect(region()).toHaveTextContent("Fixed");
    });
  });

  describe("manager", () => {
    it("isolates managers: two Viewports, two managers, no cross-talk", async () => {
      const other = createToastManager();
      render(
        <>
          <Toast.Viewport manager={manager} data-testid="one">
            {({ toasts }) => toasts.map((t) => <p key={t.id}>{String(t.title)}</p>)}
          </Toast.Viewport>
          <Toast.Viewport manager={other} data-testid="two">
            {({ toasts }) => toasts.map((t) => <p key={t.id}>{String(t.title)}</p>)}
          </Toast.Viewport>
        </>,
      );
      await call(() => {
        manager({ title: "first" });
        other({ title: "second" });
      });
      expect(screen.getByTestId("one").textContent).toBe("first");
      expect(screen.getByTestId("two").textContent).toBe("second");
    });

    it("a second Viewport on the same manager warns and renders nothing", async () => {
      const warn = silenceWarnings();
      render(
        <>
          <Toast.Viewport manager={manager} data-testid="one" />
          <Toast.Viewport manager={manager} data-testid="two" />
        </>,
      );
      await flushMicrotasks(2);
      expect(screen.getByTestId("one")).toBeInTheDocument();
      expect(screen.queryByTestId("two")).toBeNull();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("another Toast.Viewport"));
    });

    it("the second-Viewport warning fires once per instance under StrictMode", async () => {
      const warn = silenceWarnings();
      render(
        <StrictMode>
          <Toast.Viewport manager={manager} data-testid="one" />
          <Toast.Viewport manager={manager} data-testid="two" />
        </StrictMode>,
      );
      await flushMicrotasks(2);
      expect(screen.getByTestId("one")).toBeInTheDocument();
      expect(screen.queryByTestId("two")).toBeNull();
      const warnings = warn.mock.calls.filter((args) =>
        String(args[0]).includes("another Toast.Viewport"),
      );
      expect(warnings).toHaveLength(1);
    });

    // Review of refactor/157-helpers-followup, major 1: a replacement in one commit renders the
    // new instance while the old one is still subscribed; only a refused subscription warns.
    const titles = ({ toasts }: { toasts: readonly { id: string; title?: unknown }[] }) =>
      toasts.map((t) => <p key={t.id}>{String(t.title)}</p>);
    const viewportWarnings = (warn: ReturnType<typeof silenceWarnings>) =>
      warn.mock.calls.filter((args) => String(args[0]).includes("another Toast.Viewport"));

    it("a Viewport remounted with a new key does not warn", async () => {
      const warn = silenceWarnings();
      const { rerender } = render(
        <Toast.Viewport key="a" manager={manager} data-testid="one">
          {titles}
        </Toast.Viewport>,
      );
      await flushMicrotasks(2);
      rerender(
        <Toast.Viewport key="b" manager={manager} data-testid="one">
          {titles}
        </Toast.Viewport>,
      );
      await flushMicrotasks(2);
      await call(() => manager({ title: "After" }));
      expect(screen.getByTestId("one").textContent).toBe("After");
      expect(viewportWarnings(warn)).toEqual([]);
    });

    it("a Viewport moved to another parent does not warn", async () => {
      const warn = silenceWarnings();
      function Layout({ left }: { left: boolean }) {
        const viewport = (
          <Toast.Viewport manager={manager} data-testid="one">
            {titles}
          </Toast.Viewport>
        );
        return (
          <>
            <div>{left ? viewport : null}</div>
            <section>{left ? null : viewport}</section>
          </>
        );
      }
      const { rerender } = render(<Layout left />);
      await flushMicrotasks(2);
      rerender(<Layout left={false} />);
      await flushMicrotasks(2);
      await call(() => manager({ title: "Moved" }));
      expect(screen.getByTestId("one").closest("section")).not.toBeNull();
      expect(screen.getByTestId("one").textContent).toBe("Moved");
      expect(viewportWarnings(warn)).toEqual([]);
    });

    // #63 L8
    it("two Viewports mounted in one commit: the second region is never shown", async () => {
      silenceWarnings();
      await call(() => manager({ title: "Early", duration: null }));
      const show = vi.spyOn(HTMLElement.prototype, "showPopover");
      render(
        <>
          <Toast.Viewport manager={manager} data-testid="one">
            {({ toasts }) => toasts.map((t) => <p key={t.id}>{String(t.title)}</p>)}
          </Toast.Viewport>
          <Toast.Viewport manager={manager} data-testid="two">
            {({ toasts }) => toasts.map((t) => <p key={t.id}>{String(t.title)}</p>)}
          </Toast.Viewport>
        </>,
      );
      await flushMicrotasks(2);
      expect(screen.getByTestId("one").textContent).toBe("Early");
      expect(screen.queryByTestId("two")).toBeNull();
      expect(show.mock.contexts).toEqual([screen.getByTestId("one")]);
    });

    // #63 L2
    it("a manager prop change swaps the queues without mixing them", async () => {
      const other = createToastManager();
      // `other` holds a toast retained from an earlier Viewport.
      const earlier = render(<Harness manager={other} />);
      const b = await call(() => other({ title: "B", duration: null }));
      earlier.unmount();
      const { rerender } = render(<Harness manager={manager} />);
      const a = await call(() => manager({ title: "A", duration: null }));
      rerender(<Harness manager={other} />);
      await flushMicrotasks(2);
      expect(queryRoot(a)).toBeNull();
      expect(root(b)).toHaveTextContent("B");
      // The old manager's commands no longer reach this Viewport, and the new one's do not
      // touch the old queue.
      await call(() => manager({ title: "A2", duration: null }));
      expect(roots()).toHaveLength(1);
      await call(() => other.dismiss());
      expect(roots()).toHaveLength(0);
      rerender(<Harness manager={manager} />);
      await flushMicrotasks(2);
      expect(roots().map((r) => r.querySelector("div")?.textContent)).toEqual(["A", "A2"]);
    });

    it("a second Viewport added later never renders its region", async () => {
      const warn = silenceWarnings();
      const seen: HTMLElement[] = [];
      const { rerender } = render(<Toast.Viewport manager={manager} data-testid="one" />);
      await flushMicrotasks(2);
      rerender(
        <>
          <Toast.Viewport manager={manager} data-testid="one" />
          <Toast.Viewport
            manager={manager}
            data-testid="two"
            ref={(el) => {
              if (el) seen.push(el);
            }}
          />
        </>,
      );
      await flushMicrotasks(2);
      expect(seen).toHaveLength(0);
      expect(screen.queryByTestId("two")).toBeNull();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("another Toast.Viewport"));
    });

    it("buffers calls made before the Viewport mounts, rendered once under StrictMode", async () => {
      await act(async () => {
        manager({ title: "Early 1" });
        manager({ title: "Early 2" });
        await Promise.resolve();
      });
      render(
        <StrictMode>
          <Harness manager={manager} />
        </StrictMode>,
      );
      await flushMicrotasks(2);
      expect(roots().map((r) => r.querySelector("div")?.textContent)).toEqual([
        "Early 1",
        "Early 2",
      ]);
    });

    it("the default manager `toast` works with a Viewport that has no manager prop", async () => {
      render(<Harness />);
      const id = await call(() => toast({ title: "Default" }));
      expect(root(id)).toHaveTextContent("Default");
      await call(() => toast.dismiss());
    });

    it("toast.promise without a Viewport still mirrors the input", async () => {
      await expect(manager.promise(Promise.resolve(3), { pending: { title: "…" } })).resolves.toBe(
        3,
      );
    });
  });

  describe("server", () => {
    it("every method is a no-op with one warning, and nothing is buffered", async () => {
      const error = silenceErrors();
      resetToastServerWarning();
      const original = globalThis.document;
      const server = createToastManager();
      // @ts-expect-error -- simulate a server environment
      delete globalThis.document;
      let id: string;
      let mirrored: Promise<number | undefined>;
      try {
        expect(typeof document).toBe("undefined");
        id = server({ title: "From the server" });
        server.update(id, { title: "x" });
        server.dismiss(id);
        mirrored = server.promise(Promise.reject(new Error("e")), {
          pending: { title: "…" },
          error: { title: "x" },
        });
        await Promise.resolve();
        await Promise.resolve();
      } finally {
        globalThis.document = original;
      }
      expect(typeof id).toBe("string");
      await expect(mirrored).resolves.toBeUndefined();
      expect(error).toHaveBeenCalledTimes(1);
      expect(error).toHaveBeenCalledWith(expect.stringContaining("called on the server"));
      render(<Harness manager={server} />);
      await flushMicrotasks(2);
      expect(roots()).toHaveLength(0);
    });

    it("server-renders the empty region", () => {
      const html = renderToString(
        <Toast.Viewport manager={manager} className="toasts">
          {({ toasts }) => toasts.map((t) => renderToast(t))}
        </Toast.Viewport>,
      );
      expect(html).toBe(
        '<section class="toasts" popover="manual" aria-label="Notifications (F8)" data-empty=""></section>',
      );
    });
    it("hydrates the server's inline region, then portals it and renders toasts", async () => {
      const app = (
        <div data-testid="app">
          <Toast.Viewport manager={manager} data-testid="viewport">
            {({ toasts }) => toasts.map((t) => renderToast(t))}
          </Toast.Viewport>
        </div>
      );
      const container = document.createElement("div");
      container.innerHTML = renderToString(app);
      document.body.append(container);
      const recoverable: unknown[] = [];
      const error = vi.spyOn(console, "error");
      let hydrated!: ReturnType<typeof hydrateRoot>;
      await act(async () => {
        hydrated = hydrateRoot(container, app, {
          onRecoverableError: (e) => recoverable.push(e),
        });
      });
      try {
        const id = await call(() => manager({ title: "Hydrated", duration: null }));
        expect(recoverable).toEqual([]);
        expect(error).not.toHaveBeenCalled();
        expect(root(id)).toHaveTextContent("Hydrated");
        expect(screen.getByTestId("app").contains(region())).toBe(true);
        expect(region().matches(":popover-open")).toBe(true);
      } finally {
        act(() => hydrated.unmount());
      }
    });
  });

  describe("modal registry", () => {
    function WithDialog({ children }: { children?: ReactNode }) {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Dialog.Root open={open} openChangeAction={setOpen}>
            <Dialog.Trigger data-testid="open-dialog">Open</Dialog.Trigger>
            <Dialog.Popup data-testid="dialog">
              <Dialog.Title>Edit</Dialog.Title>
              <Dialog.Close data-testid="close-dialog">Done</Dialog.Close>
              {children}
            </Dialog.Popup>
          </Dialog.Root>
        </>
      );
    }

    it("moves the region into an open modal Dialog and back when it closes", async () => {
      const user = setupUser();
      render(<Harness manager={manager} before={<WithDialog />} />);
      const id = await call(() => manager({ title: "A", duration: null }));
      expect(region().closest("dialog")).toBeNull();
      await user.click(screen.getByTestId("open-dialog"));
      await tasks();
      await flushMicrotasks(2);
      const dialog = screen.getByTestId("dialog");
      expect(dialog.matches(":modal")).toBe(true);
      expect(dialog.contains(region())).toBe(true);
      expect(region().matches(":popover-open")).toBe(true);
      expect(root(id)).toHaveTextContent("A");
      await user.click(screen.getByTestId("close-dialog"));
      await tasks();
      await flushMicrotasks(2);
      expect(region().closest("dialog")).toBeNull();
      expect(region().matches(":popover-open")).toBe(true);
    });

    // #63 L3
    it("a move into a modal Dialog ends the hover pause", async () => {
      const user = setupUser();
      render(<Harness manager={manager} before={<WithDialog />} />);
      await call(() => manager({ title: "A", duration: null }));
      act(() => {
        fireEvent.pointerEnter(region());
      });
      expect(region()).toHaveAttribute("data-paused", "");
      await user.click(screen.getByTestId("open-dialog"));
      await tasks();
      await flushMicrotasks(2);
      expect(screen.getByTestId("dialog").contains(region())).toBe(true);
      expect(region()).not.toHaveAttribute("data-paused");
    });

    it("shows the region again after a move hid it (a removal hides a popover)", async () => {
      const user = setupUser();
      render(<Harness manager={manager} before={<WithDialog />} />);
      await call(() => manager({ title: "A", duration: null }));
      // The shim keeps a popover open across a synchronous move; a browser hides it.
      const append = Element.prototype.append;
      vi.spyOn(Element.prototype, "append").mockImplementation(function (
        this: Element,
        ...nodes: (Node | string)[]
      ) {
        for (const node of nodes) {
          if (node instanceof HTMLElement) {
            for (const popover of node.querySelectorAll<HTMLElement>("[popover]")) {
              if (popover.matches(":popover-open")) popover.hidePopover();
            }
          }
        }
        append.apply(this, nodes);
      });
      const show = vi.spyOn(HTMLElement.prototype, "showPopover");
      await user.click(screen.getByTestId("open-dialog"));
      await tasks();
      await flushMicrotasks(2);
      expect(screen.getByTestId("dialog").contains(region())).toBe(true);
      expect(show).toHaveBeenCalled();
      expect(region().matches(":popover-open")).toBe(true);
    });

    it("keeps the toasts' state across the move: an Undo in flight stays pending", async () => {
      // The Undo opens a confirmation dialog with an urgent update while it is still pending (a
      // transition update would wait for the Undo itself).
      const d = deferred();
      const onClose = vi.fn();
      function UrgentDialog() {
        const [open, setOpen] = useState(false);
        return (
          <>
            <button type="button" data-testid="urgent-open" onClick={() => setOpen(true)}>
              Confirm
            </button>
            <Dialog.Root open={open} openChangeAction={setOpen}>
              <Dialog.Popup data-testid="dialog">
                <Dialog.Title>Confirm undo?</Dialog.Title>
              </Dialog.Popup>
            </Dialog.Root>
          </>
        );
      }
      // Fake timers from the start, so the 30 ms timer would fire in the wait below unless it is
      // paused (#101: was an 80 ms real wait).
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
      const elapse = (ms: number) =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(ms);
        });
      render(<Harness manager={manager} before={<UrgentDialog />} />);
      const id = await call(() =>
        manager({
          title: "Archived",
          duration: 30,
          action: { label: "Undo", action: () => d.promise },
          onClose,
        }),
      );
      const element = root(id);
      const action = screen.getByTestId(`action-${id}`);
      await act(async () => {
        fireEvent.click(action);
      });
      expectPending(action);
      act(() => {
        fireEvent.click(screen.getByTestId("urgent-open"));
      });
      await elapse(0);
      await flushMicrotasks(2);
      expect(screen.getByTestId("dialog").contains(region())).toBe(true);
      // The same elements, still pending, so the timer stays paused.
      expect(root(id)).toBe(element);
      expect(screen.getByTestId(`action-${id}`)).toBe(action);
      expectPending(action);
      expectPending(element);
      await elapse(80);
      expect(queryRoot(id)).not.toBeNull();
      expect(onClose).not.toHaveBeenCalled();
      await act(async () => d.resolve());
      await flushMicrotasks(2);
      expect(queryRoot(id)).toBeNull();
      expect(onClose.mock.calls[0]![0]).toMatchObject({ reason: "activate" });
    });

    it("warns when the Viewport is rendered inside a Dialog", async () => {
      const error = silenceErrors();
      const user = setupUser();
      render(
        <WithDialog>
          <Toast.Viewport manager={manager} />
        </WithDialog>,
      );
      await user.click(screen.getByTestId("open-dialog"));
      await tasks();
      await flushMicrotasks(2);
      expect(error).toHaveBeenCalledWith(expect.stringContaining("rendered inside a Dialog"));
    });
  });

  // Conventions 3.9.2.3 (#307): a region show HTML blocks (a popover's show or hide is running;
  // stood in for by a `showPopover` that throws `InvalidStateError` for the region) is made by a
  // commit of the Viewport a timer task later; blocked in every task, the third blocked retry is
  // thrown past the Viewport's own `catch`, to an error boundary. The real sequence is in
  // toast.browser.test.tsx.
  describe("a region show the platform blocks (#307)", () => {
    function blockRegion(times: number) {
      const original = HTMLElement.prototype.showPopover;
      const counts = { blocked: 0, shown: 0 };
      vi.spyOn(HTMLElement.prototype, "showPopover").mockImplementation(function (
        this: HTMLElement,
        options?: Parameters<HTMLElement["showPopover"]>[0],
      ) {
        if (this.dataset.testid === "viewport" && counts.blocked < times) {
          counts.blocked++;
          throw new DOMException("A popover is being shown or hidden.", "InvalidStateError");
        }
        original.call(this, options);
        if (this.dataset.testid === "viewport") counts.shown++;
      });
      return counts;
    }

    async function flushUntil(done: () => boolean, rounds = 100): Promise<void> {
      for (let i = 0; i < rounds && !done(); i++) await flushTasks(1);
    }

    it("blocked once: the region is shown a task later", async () => {
      render(<Harness manager={manager} />);
      const counts = blockRegion(1);
      await call(() => manager({ title: "Saved", duration: null }));
      await flushUntil(() => isPopoverOpen(region()));
      expect(counts.blocked).toBe(1);
      expect(counts.shown).toBe(1);
      expect(isPopoverOpen(region())).toBe(true);
    });

    it("blocked in every task: the third blocked retry reaches an error boundary (no loop)", async () => {
      silenceErrors();
      const caught = vi.fn<(error: unknown) => void>();
      render(
        <ErrorCatcher onError={caught}>
          <Harness manager={manager} />
        </ErrorCatcher>,
      );
      const counts = blockRegion(Infinity);
      await call(() => manager({ title: "Saved", duration: null }));
      await flushUntil(() => caught.mock.calls.length > 0);
      expect(caught).toHaveBeenCalledTimes(1);
      expect((caught.mock.calls[0]![0] as DOMException).name).toBe("InvalidStateError");
      const blocked = counts.blocked;
      expect(blocked).toBeGreaterThanOrEqual(3);
      await flushTasks(5);
      expect(counts.blocked).toBe(blocked);
      expect(counts.shown).toBe(0);
    });
  });
});
