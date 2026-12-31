// Conventions 2.5, "One action at a time", against a model: random sequences of acts on one owner,
// with a server that applies a request when it answers. Whatever the order and the outcome of the
// answers: one call at a time, in the user's order, the screen right after every step, and at the
// end the server, the value and the screen are the same.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deferred, silenceErrors } from "../../__tests__/helpers.js";
import type { Deferred } from "../../__tests__/helpers.js";
import { Button } from "../../button/index.js";
import type { ActionDetails, Rejectable } from "../types.js";
import { isActionPending } from "./pending-actions.js";
import { useControllableAction } from "./use-controllable-action.js";
import type { ControllableAction } from "./use-controllable-action.js";

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.stubGlobal("reportError", () => {});
});

type Kind = "set" | "single";
/**
 * How a controlled parent takes the answer. `next`: whole, as it was passed. `records`: the owner
 * stays mounted while the parent shows another record, and the action saves to the record of its
 * render (`save(item.id, next)`).
 */
const PARENTS = ["uncontrolled", "plain", "next", "transition", "records"] as const;
type Parent = (typeof PARENTS)[number];

interface Step extends ActionDetails {
  /** `+x` / `-x` (set) or the new value (single). */
  readonly change: string;
  readonly id: number;
}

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

/** The set as sorted letters. */
function applyTo(kind: Kind, value: string, change: string): string {
  if (kind === "single") return change;
  const rest = [...value].filter((item) => item !== change[1]);
  return (change[0] === "+" ? [...rest, change[1]!] : rest).sort().join("");
}

interface Act {
  readonly id: number;
  readonly change: string;
  readonly record: number;
  /** `null`: the action returns no promise for it. */
  readonly work: Deferred<void> | null;
  readonly outcome: "ok" | "throws" | "reject()";
}

async function run(kind: Kind, parent: Parent, seed: number): Promise<void> {
  const random = randomOf(seed);
  const acts: Act[] = [];
  const calls: { readonly id: number; readonly next: string }[] = [];
  let running: Act | null = null;
  /** Two servers: one applies the change, the other keeps what it was sent. */
  const server = ["", ""];
  const whole = ["", ""];
  /** What a right screen shows: the acts that did not fail, in the user's order. */
  const failed = new Set<number>();
  const kept = () => acts.filter((act) => !failed.has(act.id) && act.record === record);
  /**
   * The record on screen, and whether changes of the other one still show on it: React keeps an
   * optimistic value until nothing is pending. The user does nothing then: an owner that shows
   * another record should have a `key`.
   */
  let record = 0;
  let mixed = false;
  let show!: (record: number) => void;

  const owner: { current: ControllableAction<string, Step> | null } = { current: null };
  function Owner() {
    const [values, setValues] = useState(["", ""]);
    const [item, setItem] = useState(0);
    show = setItem;
    const value = values[item]!;
    const setValue = (to: (prev: string) => string) =>
      setValues((prev) => prev.map((old, i) => (i === item ? to(old) : old)));
    const hook = useControllableAction<string, Step>({
      controlled: parent === "uncontrolled" ? undefined : value,
      defaultValue: undefined,
      initialValue: "",
      action: (next, { id, change, reject }: Step & Rejectable) => {
        expect(running, "one call at a time").toBeNull();
        const act = acts[id]!;
        calls.push({ id, next });
        expect(item, "the record of the act").toBe(act.record);
        const answer = () => {
          if (act.outcome === "throws") throw new Error(change);
          if (act.outcome === "reject()") {
            reject();
            return;
          }
          server[item] = applyTo(kind, server[item]!, change);
          whole[item] = next;
          if (parent === "plain") setValue((prev) => applyTo(kind, prev, change));
          if (parent === "next" || parent === "records") setValue(() => next);
          if (parent === "transition") {
            startTransition(() => setValue((prev) => applyTo(kind, prev, change)));
          }
        };
        if (act.work === null) {
          if (act.outcome !== "ok") failed.add(id);
          answer();
          return undefined;
        }
        running = act;
        return act.work.promise.then(() => {
          running = null;
          if (act.outcome !== "ok") failed.add(id);
          answer();
        });
      },
      ...(kind === "set" && {
        reducer: (prev: string, _next: string, { change }: Step) => applyTo(kind, prev, change),
      }),
      warn: { component: "Owner", prop: "value" },
      log: undefined,
    });
    owner.current = hook;
    return (
      <output data-testid="owner">{`${hook.committed}|${hook.optimistic}|${hook.pending}`}</output>
    );
  }
  const save = deferred();
  render(
    <>
      <Button data-testid="save" action={() => save.promise}>
        Save
      </Button>
      <Owner />
    </>,
  );
  const text = () => screen.getByTestId("owner").textContent!.split("|");
  const dispatch = (change: string, work: Deferred<void> | null, outcome: Act["outcome"]) => {
    const id = acts.length;
    acts.push({ id, change, record, work, outcome });
    const { optimistic, dispatch, latestInFlight } = owner.current!;
    const from = latestInFlight()?.next ?? optimistic;
    dispatch(applyTo(kind, from, change), {
      reason: "activate",
      event: undefined,
      change,
      id,
    } as Step);
  };
  const saving = random() < 0.5;
  const check = (at: string) => {
    if (running === null && !saving) mixed = false;
    const [committed, optimistic, pending] = text();
    if (running !== null) expect(pending, at).toBe("true");
    // A failure undoes its own act at once, also while the Button is saving. A single value then
    // shows the last one that was called and did not fail: a replaced act never happened.
    const called = new Set(calls.map((call) => call.id));
    const expected =
      kind === "single"
        ? (kept()
            .filter(({ id }) => called.has(id) || id === acts.length - 1)
            .at(-1)?.change ?? "")
        : kept().reduce((value, { change }) => applyTo(kind, value, change), "");
    if (!mixed) expect(optimistic, at).toBe(expected);
    // Pending is about the owner's own work (2.3 item 5): while the value is not there, and no longer.
    if (!mixed && committed !== optimistic) expect(pending, at).toBe("true");
    if (!mixed && saving && running === null) {
      expect(pending, at).toBe(String(committed !== expected));
    }
    // What the library writes itself does not wait for the Button (2.3).
    if (parent === "uncontrolled" && saving && running === null) {
      expect(committed, at).toBe(expected);
    }
  };

  if (saving) act(() => void fireEvent.click(screen.getByTestId("save")));
  for (let i = 0; i < (parent === "records" ? 14 : 9); i++) {
    if (parent === "records" && random() < 0.25) {
      record = 1 - record;
      mixed ||= running !== null || (saving && acts.length > 0);
      await act(async () => show(record));
    } else if (!mixed && (running === null || random() < 0.6)) {
      // Sometimes two in one task, before React renders, and sometimes the next step comes before a
      // synchronous action's transition has committed.
      const user = () => {
        for (let n = random() < 0.25 ? 2 : 1; n > 0; n--) {
          const letter = "abcd"[Math.floor(random() * 4)]!;
          const change =
            kind === "set" ? (random() < 0.6 ? "+" : "-") + letter : `${letter}${acts.length}`;
          const draw = random();
          dispatch(
            change,
            random() < 0.7 ? deferred() : null,
            draw < 0.75 ? "ok" : draw < 0.88 ? "throws" : "reject()",
          );
        }
      };
      if (random() < 0.7) await act(async () => user());
      else act(user);
    } else if (running !== null) {
      await act(async () => (running as Act).work!.resolve());
    }
    check(`step ${i}`);
  }
  for (let n = 0; running !== null; n++) {
    await act(async () => (running as Act).work!.resolve());
    check(`end ${n}`);
  }
  await act(async () => save.resolve());

  // In order, and each at most once; a set loses none, a single value never loses the last.
  const ids = calls.map((call) => call.id);
  expect(ids).toEqual([...new Set(ids)].sort((a, b) => a - b));
  if (kind === "set") expect(ids).toEqual(acts.map((act) => act.id));
  else expect(ids.at(-1)).toBe(acts.length - 1);
  // `next` is the value the acts before it left, without a failed one, and its own change.
  const value = ["", ""];
  for (const { id, next } of calls) {
    const { change, outcome, record } = acts[id]!;
    expect(next, `call of ${change}`).toBe(applyTo(kind, value[record]!, change));
    if (outcome === "ok") value[record] = next;
  }
  for (const at of parent === "records" ? [record, 1 - record] : [0]) {
    await act(async () => show(at));
    const [committed, optimistic, pending] = text();
    expect({ committed, optimistic, pending, whole: whole[at] }).toEqual({
      committed: server[at],
      optimistic: server[at],
      pending: "false",
      whole: server[at],
    });
  }
  expect(isActionPending()).toBe(false);
}

describe("random acts and answers agree with the model", () => {
  for (const kind of ["set", "single"] as const) {
    for (const parent of PARENTS) {
      it(`${kind}-valued, ${parent}: 150 sequences`, async () => {
        silenceErrors();
        for (let seed = 1; seed <= 150; seed++) {
          try {
            await run(kind, parent, seed);
          } catch (error) {
            throw new Error(`seed ${seed}: ${(error as Error).message}`, { cause: error });
          }
          document.body.replaceChildren();
        }
      });
    }
  }
});
