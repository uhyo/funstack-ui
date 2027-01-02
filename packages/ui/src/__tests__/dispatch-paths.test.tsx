// testing.md 10.1, "Paths" (conventions 2.3, 2.3.1), once per action prop of the library: with
// nothing pending a synchronous action runs in a transition; while a real save is pending
// elsewhere it is called in the event, its state applies at once and nothing of the part is
// pending. The async half of the contract is in the shared suites, which run on both paths
// (`dispatch-path.ts`); what React does is pinned by `react-event-path.browser.test.tsx`.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  Suspense,
  use,
  useActionState,
  useLayoutEffect,
  useOptimistic,
  useState,
  useTransition,
} from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "../button/index.js";
import { Form } from "../form/index.js";
import { isActionPending } from "../internal/action/pending-actions.js";
import { createToastManager } from "../toast/index.js";
import type { ToastManager } from "../toast/index.js";
import { activateRow, actionPropRows, runnableActionPropRows } from "./action-prop-rows.js";
import type { ActionPropRow, RowAction } from "./action-prop-rows.js";
import { onCleanup } from "./cleanups.js";
import { deferred, flushTasks, silenceErrors } from "./helpers.js";

const EVENT_NOTE = "while another action or form submission was pending";
const text = (testId: string) => screen.getByTestId(testId).textContent;

/** Renders with one toast in the queue, and lets overlays that are open at mount show. */
async function show(ui: (manager: ToastManager) => ReactNode): Promise<void> {
  const manager = createToastManager();
  render(ui(manager));
  await act(async () => void manager({ title: "Saved", duration: null }));
  await flushTasks(2);
}

/** The app around the part: a save, and the state (plain and optimistic) that the action sets. */
function App({
  row,
  manager,
  save,
  work,
  pages,
}: {
  row: ActionPropRow;
  manager: ToastManager;
  save: () => Promise<void>;
  work?: RowAction;
  pages?: readonly Promise<string>[];
}) {
  const [count, setCount] = useState(0);
  const [optimistic, setOptimistic] = useOptimistic(count);
  return (
    <>
      <Button data-testid="save" action={save}>
        Save
      </Button>
      <output data-testid="count">{`${count}|${optimistic}`}</output>
      {pages !== undefined && (
        <Suspense fallback={<i data-testid="fallback" />}>
          <Page page={pages[Math.min(count, 1)]!} />
        </Suspense>
      )}
      <div data-testid="owner">
        {row.ui(() => {
          setOptimistic(1);
          setCount(1);
          return work?.();
        }, manager)}
      </div>
    </>
  );
}

function Page({ page }: { page: Promise<string> }) {
  return <output data-testid="page">{use(page)}</output>;
}

/** Every element of the part that shows pending, in the top layer included. */
const pendingParts = () =>
  [...document.querySelectorAll("[data-pending]")].filter(
    (el) => el !== screen.queryByTestId("save"),
  );

const names = runnableActionPropRows.map((row) => [`${row.part} ${row.prop}`, row] as const);

describe.each(names)("%s", (_name, row) => {
  it("a save is pending elsewhere: a synchronous action applies at once, with nothing pending", async () => {
    const errors = vi.spyOn(console, "error");
    const note = vi.spyOn(console, "info").mockImplementation(() => {});
    const save = deferred();
    await show((manager) => <App row={row} manager={manager} save={() => save.promise} />);
    act(() => void fireEvent.click(screen.getByTestId("save")));
    expect(isActionPending()).toBe(true);
    activateRow(row);
    await flushTasks(2);
    expect(text("count")).toBe("1|1");
    expect(pendingParts()).toEqual([]);
    expect(screen.getByTestId("save")).toHaveAttribute("data-pending");
    expect(errors).not.toHaveBeenCalled();
    expect(note.mock.calls.flat().filter((m) => String(m).includes(EVENT_NOTE))).toHaveLength(1);
    expect(String(note.mock.calls[0]![0])).toContain(`${row.part} called ${row.prop} while`);
    await act(async () => save.resolve());
    await flushTasks(1);
    expect(text("count")).toBe("1|1");
    expect(isActionPending()).toBe(false);
    expect(pendingParts()).toEqual([]);
  });

  it("nothing is pending: the same action runs in a transition and keeps the old content", async () => {
    const note = vi.spyOn(console, "info").mockImplementation(() => {});
    const next = deferred<string>();
    const pages = [Promise.resolve("old"), next.promise];
    await act(async () =>
      show((manager) => <App row={row} manager={manager} save={async () => {}} pages={pages} />),
    );
    expect(text("page")).toBe("old");
    activateRow(row);
    await flushTasks(2);
    // The action ran: its optimistic value shows, its state waits for the content.
    expect(text("count")).toBe("0|1");
    expect(text("page")).toBe("old");
    expect(screen.queryByTestId("fallback")).toBeNull();
    expect(isActionPending()).toBe(false);
    await act(async () => next.resolve("new"));
    await flushTasks(1);
    expect(text("page")).toBe("new");
    expect(note).not.toHaveBeenCalled();
  });

  // Conventions 2.3.1 rule 3: whatever the part does after its action, a task that follows the
  // settle finds the count at zero and React's scope closed. React refuses an optimistic update
  // outside a scope with an error, which is how the row sees the scope.
  it.each(["on the transition path", "on the event path"] as const)(
    "%s: when the action settles, the next task finds nothing pending",
    async (path) => {
      const refused = silenceErrors();
      vi.spyOn(console, "info").mockImplementation(() => {});
      let setProbe!: (n: number) => void;
      function Probe() {
        const [, set] = useOptimistic(0);
        useLayoutEffect(() => {
          setProbe = set;
        });
        return null;
      }
      const save = deferred();
      const work = deferred();
      await show((manager) => (
        <>
          <Probe />
          <App row={row} manager={manager} save={() => save.promise} work={() => work.promise} />
        </>
      ));
      const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
      environment.IS_REACT_ACT_ENVIRONMENT = false;
      onCleanup(() => {
        environment.IS_REACT_ACT_ENVIRONMENT = true;
      });
      const scopeOpen = () => {
        refused.mockClear();
        setProbe(0);
        return refused.mock.calls.length === 0;
      };
      if (path === "on the event path") screen.getByTestId("save").click();
      activateRow(row);
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(isActionPending()).toBe(true);
      expect(scopeOpen()).toBe(true);
      if (path === "on the event path") {
        save.resolve();
        await nextTask();
        expect(isActionPending()).toBe(true);
        expect(scopeOpen()).toBe(true);
      }
      work.resolve();
      await nextTask();
      expect(isActionPending()).toBe(false);
      expect(scopeOpen()).toBe(false);
      await expect.poll(pendingParts).toEqual([]);
    },
  );

  // Conventions 2.3.1, "A `useActionState` dispatch passed directly".
  it("given the dispatch function of useActionState: one error that names the prop", async () => {
    const errors = silenceErrors();
    function Direct({ manager }: { manager: ToastManager }) {
      const [, dispatch] = useActionState(() => null, null);
      return row.ui(dispatch, manager);
    }
    await show((manager) => <Direct manager={manager} />);
    const messages = errors.mock.calls.map(([m]) => String(m));
    expect(messages.filter((m) => m.includes("dispatch function of `useActionState`"))).toEqual([
      expect.stringContaining(`${row.part}: \`${row.prop}\` was given`),
    ]);
  });
});

function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

describe("the rows", () => {
  it("have every action prop that a component declares", () => {
    const src = join(import.meta.dirname, "..");
    const declared = new Set<string>();
    for (const folder of readdirSync(src, { withFileTypes: true })) {
      if (!folder.isDirectory() || ["__tests__", "internal", "form"].includes(folder.name))
        continue;
      for (const file of readdirSync(join(src, folder.name))) {
        if (!file.endsWith(".tsx") || file.includes(".test.")) continue;
        const source = readFileSync(join(src, folder.name, file), "utf8");
        for (const [, prop] of source.matchAll(/^ {2}(\w*[aA]ction)\?:/gm)) {
          // A native form's own attribute, or a form of a dialog (React's channel).
          if (prop === "formAction" || file.endsWith("-form.tsx")) continue;
          // The one action that is never in a transition (file-upload.md 6 rule 2).
          if (prop === "uploadAction") continue;
          declared.add(`${folder.name} ${prop}`);
        }
      }
    }
    const kebab = (name: string) =>
      name
        .replace(/^OTP/, "Otp")
        .replace(/(?<!^)[A-Z]/g, (c) => `-${c}`)
        .toLowerCase();
    const rows = new Set(
      actionPropRows.map(({ part, prop }) => `${kebab(part.split(".")[0]!)} ${prop}`),
    );
    expect([...declared].filter((name) => !rows.has(name))).toEqual([]);
  });
});

describe("the check of a useActionState dispatch", () => {
  it("is not made for Form.Root, nor for a function around the dispatch", async () => {
    const errors = silenceErrors();
    function Good() {
      const [, dispatch] = useActionState(() => null, null);
      const [, start] = useTransition();
      return (
        <>
          <Form.Root action={dispatch} />
          <Button action={() => start(() => dispatch())}>Go</Button>
        </>
      );
    }
    render(<Good />);
    await flushTasks(1);
    expect(errors).not.toHaveBeenCalled();
  });
});
