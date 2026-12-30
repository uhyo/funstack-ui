// Removals take turns (conventions 2.5, tag-group.md 3): one call at a time, in the user's order,
// none dropped, each by the action of its press. First the cases a person would name,
// then random sequences against a model.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity, StrictMode, startTransition, useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActionErrorProvider } from "../action-error/index.js";
import { Button } from "../button/index.js";
import { isActionPending } from "../internal/action/pending-actions.js";
import { deferred, errorProbe, ErrorWatch, silenceErrors } from "../__tests__/helpers.js";
import type { Deferred } from "../__tests__/helpers.js";
import { TagGroup } from "./index.js";

type Remove = (value: string) => unknown;

function Tags({ tags, remove }: { tags: readonly string[]; remove: Remove | undefined }) {
  return (
    <TagGroup.Root removeAction={remove}>
      <TagGroup.List aria-label="Labels" data-testid="list">
        {tags.map((value) => (
          <TagGroup.Tag key={value} value={value}>
            {value}
            <TagGroup.Remove aria-label={value} />
          </TagGroup.Tag>
        ))}
      </TagGroup.List>
    </TagGroup.Root>
  );
}

const remove = (value: string) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name: value })));
const shown = () =>
  [...screen.getByTestId("list").querySelectorAll("li")].map((li) => li.textContent).join("");

beforeEach(() => {
  vi.stubGlobal("reportError", vi.fn());
  vi.spyOn(console, "info").mockImplementation(() => {});
});

/** Runs that settle when the test says, and what was called, with the `tags` its closure had. */
function server(count = 3) {
  const runs = Array.from({ length: count }, () => deferred());
  const calls: string[] = [];
  return { runs, calls, begin: (call: string) => runs[calls.push(call) - 1]!.promise };
}

describe("TagGroup: removals take turns", () => {
  it("the updater form is right for quick removals; the action called is the one of the press", async () => {
    const { runs, calls, begin } = server();
    function App() {
      const [tags, setTags] = useState(["a", "b", "c", "d"]);
      return (
        <Tags
          tags={tags}
          remove={async (value) => {
            await begin(`${value} of ${tags.join("")}`);
            setTags((tags) => tags.filter((tag) => tag !== value));
          }}
        />
      );
    }
    render(<App />);
    for (const value of ["a", "c", "b"]) await remove(value);
    expect(shown()).toBe("d");
    for (const run of runs) await act(async () => run.resolve());
    expect(calls).toEqual(["a of abcd", "c of abcd", "b of abcd"]);
    expect(shown()).toBe("d");
    expect(screen.getByTestId("list")).not.toHaveAttribute("data-pending");
  });

  it("`removeAction` gone at the turn: the one of the press is called", async () => {
    const { runs, calls, begin } = server();
    const { rerender } = render(<Tags tags={["a", "b"]} remove={begin} />);
    for (const value of ["a", "b"]) await remove(value);
    rerender(<Tags tags={["a", "b"]} remove={undefined} />);
    await act(async () => runs[0]!.resolve());
    expect(calls).toEqual(["a", "b"]);
    await act(async () => runs[1]!.resolve());
  });

  it.each(["unmounted", "hidden"])("%s with two waiting: both are sent, in order", async (how) => {
    const { runs, calls, begin } = server();
    const ui = (gone: boolean) => (
      <Activity mode={gone && how === "hidden" ? "hidden" : "visible"}>
        {!(gone && how === "unmounted") && <Tags tags={["a", "b", "c"]} remove={begin} />}
      </Activity>
    );
    const { rerender } = render(ui(false));
    for (const value of ["a", "b", "c"]) await remove(value);
    rerender(ui(true));
    await act(async () => runs[0]!.reject(new Error("no")));
    expect(calls).toEqual(["a", "b"]);
    await act(async () => runs[1]!.resolve());
    expect(calls).toEqual(["a", "b", "c"]);
    await act(async () => runs[2]!.resolve());
    expect(isActionPending()).toBe(false);
  });

  it("an `onError` that throws: the boundary does not wait for the removals that wait, which are sent", async () => {
    silenceErrors();
    const { runs, calls, begin } = server();
    const probe = errorProbe();
    render(
      <ErrorWatch probe={probe}>
        <ActionErrorProvider
          onError={(error) => {
            throw error;
          }}
        >
          <Tags tags={["a", "b", "c"]} remove={begin} />
        </ActionErrorProvider>
      </ErrorWatch>,
    );
    for (const value of ["a", "b", "c"]) await remove(value);
    await act(async () => runs[0]!.reject(new Error("no")));
    expect(probe.caught).toHaveBeenCalledOnce();
    expect(calls).toEqual(["a", "b"]);
    await act(async () => runs[1]!.resolve());
    expect(calls).toEqual(["a", "b", "c"]);
    await act(async () => runs[2]!.resolve());
    expect(isActionPending()).toBe(false);
  });
});

/** mulberry32: the same sequence on every run. */
function randomOf(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * How the app takes the answer. `records`: the group stays mounted while another record's tags are
 * shown, and the action removes from the record of its render.
 */
const APPS = ["updater", "transition", "records"] as const;
const ALL = [..."abcdefgh"];
const OTHER = [..."stuvwxyz"];

async function run(app: (typeof APPS)[number], seed: number): Promise<void> {
  const random = randomOf(seed);
  const pressed: string[] = [];
  const called: string[] = [];
  const failed = new Set<string>();
  let running: { value: string; work: Deferred<void> } | null = null;
  const save = deferred();
  let show!: (item: number) => void;
  let item = 0;
  function App(): ReactNode {
    const [records, setRecords] = useState<readonly (readonly string[])[]>([ALL, OTHER]);
    const [item, setItem] = useState(0);
    show = setItem;
    const tags = records[item]!;
    const setTags = (to: (tags: readonly string[]) => readonly string[]) =>
      setRecords((now) => now.map((tags, i) => (i === item ? to(tags) : tags)));
    return (
      <>
        <Button action={() => save.promise}>Save</Button>
        <Tags
          tags={tags}
          remove={(value) => {
            expect(running, "one call at a time").toBeNull();
            called.push(value);
            expect(tags, "the record of the press").toContain(value);
            const adopt = () => setTags((now) => now.filter((tag) => tag !== value));
            if (random() < 0.2) {
              if (random() < 0.3) {
                failed.add(value);
                throw new Error(value);
              }
              adopt();
              return undefined;
            }
            const work = deferred();
            running = { value, work };
            return work.promise.then(
              () => {
                running = null;
                if (app === "transition") startTransition(adopt);
                else adopt();
              },
              (error: unknown) => {
                running = null;
                failed.add(value);
                throw error;
              },
            );
          }}
        />
      </>
    );
  }
  const strict = random() < 0.3;
  const view = render(strict ? <StrictMode children={<App />} /> : <App />);
  if (random() < 0.4) await act(async () => screen.getByText("Save").click());
  let gone = false;
  for (let i = 0; i < 12; i++) {
    if (app === "records" && !gone && random() < 0.3) {
      item = 1 - item;
      act(() => show(item));
    }
    const left = gone ? [] : [...shown()].filter((value) => !pressed.includes(value));
    if (left.length > 0 && random() < 0.6) {
      const value = left[Math.floor(random() * left.length)]!;
      pressed.push(value);
      await remove(value);
      if (!failed.has(value)) expect(shown()).not.toContain(value);
    } else if (running !== null) {
      const { work } = running as { work: Deferred<void> };
      await act(async () => (random() < 0.3 ? work.reject(new Error("no")) : work.resolve()));
    } else if (random() < 0.05 && !gone) {
      gone = true;
      view.unmount();
    }
    expect(called, `step ${i}`).toEqual(pressed.slice(0, called.length));
  }
  for (let n = 0; running !== null && n < 20; n++) {
    await act(async () => (running as unknown as { work: Deferred<void> }).work.resolve());
  }
  await act(async () => save.resolve());
  expect(called).toEqual(pressed);
  expect(isActionPending()).toBe(false);
  if (gone) return;
  for (const [at, all] of [ALL, OTHER].entries()) {
    if (at === 1 && app !== "records") continue;
    act(() => show(at));
    expect(shown()).toBe(all.filter((v) => !pressed.includes(v) || failed.has(v)).join(""));
  }
  expect(screen.getByTestId("list")).not.toHaveAttribute("data-pending");
  view.unmount();
}

describe("TagGroup: random removals against a model", () => {
  it.each(APPS)(
    "%s",
    async (app) => {
      for (let seed = 0; seed < 150; seed++) {
        try {
          await run(app, seed);
        } catch (error) {
          throw new Error(`seed ${seed}: ${(error as Error).message}`, { cause: error });
        }
      }
      // 150 runs: about 9 s alone, over a minute on a busy machine.
    },
    240_000,
  );
});
