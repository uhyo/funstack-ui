// Conventions 3.3, "keeps its place in dispatch order": an awaited change and one written at once,
// on one owner. Every commit is asserted, not only the end: `shown` is the optimistic value (the
// triggers), `value` the committed one (the content). `event-path-order.test.tsx` has the random
// sequences; these are the ones a person would name.
import { act, render } from "@testing-library/react";
import { startTransition, useLayoutEffect, useRef, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deferred } from "../../__tests__/helpers.js";
import type { Deferred } from "../../__tests__/helpers.js";
import type { ActionDetails } from "../types.js";
import { useControllableAction } from "./use-controllable-action.js";
import type { ControllableAction } from "./use-controllable-action.js";

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.stubGlobal("reportError", () => {});
});

type Kind = "set" | "single";
/**
 * - event: uncontrolled, every change has the action; the ones not awaited take the event path.
 * - urgent: uncontrolled, the action prop is absent for the changes that are not awaited.
 * - adopts: controlled, the parent sets what it is asked for, an awaited change after its `await`.
 * - guarded: as adopts, and the parent skips an awaited change that is not its latest.
 */
type Owner = "event" | "urgent" | "adopts" | "guarded";

interface Step extends ActionDetails {
  /** `+x` / `-x` (set) or the new value (single). */
  readonly change: string;
  readonly work: Promise<void> | undefined;
}

/** The set as sorted letters; `+x` and `-x` are idempotent, as the components' patches are. */
function applyTo(kind: Kind, value: string, change: string): string {
  if (kind === "single") return change;
  const rest = [...value].filter((item) => item !== change[1]);
  return (change[0] === "+" ? [...rest, change[1]!] : rest).sort().join("");
}

/**
 * Plays `steps`: `x?1` makes an awaited change with the promise 1, `x` one that is not awaited;
 * `1 ok`, `1 throws` and `1 reject()` settle a promise. Returns the distinct commits in order.
 */
async function play(kind: Kind, owner: Owner, initial: string, steps: readonly string[]) {
  const controlled = owner === "adopts" || owner === "guarded";
  const shown: string[] = [];
  const value: string[] = [];
  const hook: { current: ControllableAction<string, Step> | null } = { current: null };
  let setHasAction!: (has: boolean) => void;
  const refusals = new Set<Promise<void>>();

  function Component() {
    const [state, setState] = useState(initial);
    const [hasAction, set] = useState(true);
    setHasAction = set;
    const latest = useRef(0);
    const action = (_next: string, { change, work, reject }: Step & { reject?: () => void }) => {
      const id = ++latest.current;
      const adopt = () => setState((prev) => applyTo(kind, prev, change));
      if (work === undefined) {
        if (controlled) adopt();
        return undefined;
      }
      return work.then(() => {
        if (refusals.has(work)) reject!();
        else if (controlled && (owner === "adopts" || id === latest.current)) {
          startTransition(adopt);
        }
      });
    };
    const own = useControllableAction<string, Step>({
      controlled: controlled ? state : undefined,
      defaultValue: controlled ? undefined : initial,
      initialValue: "",
      action: hasAction ? action : undefined,
      ...(kind === "set" && {
        reducer: (prev: string, _next: string, { change }: Step) => applyTo(kind, prev, change),
      }),
      warn: { component: "Owner", prop: "value" },
      log: undefined,
    });
    hook.current = own;
    useLayoutEffect(() => {
      if (shown.at(-1) !== own.optimistic) shown.push(own.optimistic);
      if (value.at(-1) !== own.committed) value.push(own.committed);
    });
    return null;
  }
  render(<Component />);

  const works = new Map<string, Deferred<void>>();
  for (const step of steps) {
    const settle = /^(\d) (ok|throws|reject\(\))$/.exec(step);
    if (settle !== null) {
      const work = works.get(settle[1]!)!;
      if (settle[2] === "reject()") refusals.add(work.promise);
      await act(async () => {
        if (settle[2] === "throws") work.reject(new Error(step));
        else work.resolve();
      });
      continue;
    }
    const [change, id] = step.split("?") as [string, string | undefined];
    const work = id === undefined ? undefined : deferred();
    if (id !== undefined) works.set(id, work!);
    const urgent = owner === "urgent" && work === undefined;
    if (urgent) act(() => setHasAction(false));
    act(() => {
      const { optimistic, dispatch } = hook.current!;
      dispatch(applyTo(kind, optimistic, change), {
        reason: "activate",
        event: undefined,
        change,
        work: work?.promise,
      } as Step);
    });
    if (urgent) act(() => setHasAction(true));
  }
  return { shown: shown.join(" > "), value: value.join(" > ") };
}

type Row = readonly [initial: string, steps: string, shown: string, value: string];

function rows(kind: Kind, owners: readonly Owner[], table: readonly Row[]): void {
  for (const owner of owners) {
    describe(`${kind}-valued, ${owner}`, () => {
      it.each(table)("from %s: %s", async (initial, steps, shown, value) => {
        const result = await play(kind, owner, initial === "-" ? "" : initial, steps.split(", "));
        const plain = (text: string) => text.replaceAll("-", "");
        expect(result).toEqual({ shown: plain(shown), value: plain(value) });
      });
    });
  }
}

// "-" is the empty set.
rows(
  "set",
  ["event", "urgent"],
  [
    ["-", "+x?1, -x, 1 ok", "- > x > -", "-"],
    ["-", "+x?1, -x, 1 throws", "- > x > -", "-"],
    ["-", "+x?1, -x, 1 reject()", "- > x > -", "-"],
    ["y", "-y?1, +y, 1 ok", "y > - > y", "y"],
    ["y", "-y?1, +y, 1 throws", "y > - > y", "y"],
    ["-", "+x?1, +y, 1 ok", "- > x > xy", "- > y > xy"],
    ["-", "+x?1, +y, 1 throws", "- > x > xy > y", "- > y"],
    // The first settles after a third change.
    ["-", "+x?1, -x, +y, 1 ok", "- > x > - > y", "- > y"],
    ["-", "+x?1, -x, +y, 1 throws", "- > x > - > y", "- > y"],
    ["-", "+x?1, -x, +x, 1 ok", "- > x > - > x", "- > x"],
    ["-", "+x?1, -x, +x, 1 reject()", "- > x > - > x", "- > x"],
    // Two pending, the one written at once in between.
    ["-", "+x?1, -x, +x?2, 1 ok, 2 ok", "- > x > - > x", "- > x"],
    ["-", "+x?1, -x, +x?2, 2 ok, 1 ok", "- > x > - > x", "- > x"],
    ["-", "+x?1, -x, +x?2, 1 ok, 2 throws", "- > x > - > x > -", "-"],
    ["-", "+x?1, -x, +x?2, 1 throws, 2 ok", "- > x > - > x", "- > x"],
    ["-", "+x?1, -x, +x?2, 1 reject(), 2 throws", "- > x > - > x > -", "-"],
  ],
);

rows(
  "single",
  ["event", "urgent", "guarded"],
  [
    ["o", "a?1, b, 1 ok", "o > a > b", "o > b"],
    ["o", "a?1, b, 1 throws", "o > a > b", "o > b"],
    ["o", "a?1, b, 1 reject()", "o > a > b", "o > b"],
    ["o", "a?1, b, c, 1 ok", "o > a > b > c", "o > b > c"],
    ["o", "a?1, b, c, 1 throws", "o > a > b > c", "o > b > c"],
    ["o", "a?1, b, c?2, 1 ok, 2 ok", "o > a > b > c", "o > b > c"],
    ["o", "a?1, b, c?2, 2 ok, 1 ok", "o > a > b > c", "o > b > c"],
    ["o", "a?1, b, c?2, 1 throws, 2 ok", "o > a > b > c", "o > b > c"],
    ["o", "a?1, b, c?2, 1 ok, 2 throws", "o > a > b > c > b", "o > b"],
    ["o", "a?1, b, c?2, 1 reject(), 2 reject()", "o > a > b > c > b", "o > b"],
  ],
);

// Controlled, the value is the parent's: one that adopts every answer when it arrives gets them in
// the order of arrival, so the awaited change comes last (Action props page, "Overlapping
// actions"). Until it arrives the triggers show the later change.
rows(
  "set",
  ["adopts"],
  [
    ["-", "+x?1, -x, 1 ok", "- > x > - > x", "- > x"],
    ["-", "+x?1, -x, 1 throws", "- > x > -", "-"],
    ["-", "+x?1, +y, 1 ok", "- > x > xy", "- > y > xy"],
    ["-", "+x?1, +y, 1 reject()", "- > x > xy > y", "- > y"],
    ["-", "+x?1, -x, +y, 1 throws", "- > x > - > y", "- > y"],
    ["-", "+x?1, -x, +x?2, 1 ok, 2 ok", "- > x > - > x", "- > x"],
    ["-", "+x?1, -x, +x?2, 1 throws, 2 throws", "- > x > - > x > -", "-"],
  ],
);
rows(
  "single",
  ["adopts"],
  [
    ["o", "a?1, b, 1 ok", "o > a > b > a", "o > b > a"],
    ["o", "a?1, b, 1 throws", "o > a > b", "o > b"],
    ["o", "a?1, b, c?2, 1 ok, 2 ok", "o > a > b > c", "o > b > c"],
  ],
);
