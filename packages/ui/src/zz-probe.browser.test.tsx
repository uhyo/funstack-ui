// #329 probe of React 19.3 behaviour (memo/architect/329-notes.md). Not a library test.
import { render, screen, cleanup } from "@testing-library/react";
import {
  addTransitionType,
  startTransition,
  useActionState,
  useDeferredValue,
  useOptimistic,
  useState,
  useTransition,
} from "react";
import { beforeEach, expect, it, describe, vi } from "vitest";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const lines: string[] = [];
const out = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
const btn = (n: string | RegExp) => screen.getByRole("button", { name: n, hidden: true });
const click = (e: Element) => (e as HTMLElement).click();

/** Opens React's async action scope, calls `fn` outside any transition, closes the scope when its result settles. */
function scopeFirst(fn: () => unknown): void {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  startTransition(async () => {
    await gate;
  });
  let result: unknown;
  try {
    result = fn();
  } catch (e) {
    release();
    throw e;
  }
  if (result !== null && typeof result === "object" && typeof (result as any).then === "function") {
    (result as Promise<unknown>).then(release, release);
  } else release();
}

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = false;
});

describe("react", () => {
  for (const other of [false, true]) {
    it(`scope-first, other save pending: ${other}`, { timeout: 20000 }, async () => {
      const errors: string[] = [];
      const spy = vi
        .spyOn(console, "error")
        .mockImplementation((...a) => void errors.push(String(a[0]).slice(0, 90)));
      const seen: string[] = [];
      let t0 = 0;
      const push = (s: string) => {
        const e = `${Math.round(performance.now() - t0)}:${s}`;
        if (seen.at(-1)?.split(":")[1] !== s) seen.push(e);
      };
      function Other() {
        const [p, st] = useTransition();
        return (
          <button
            onClick={() =>
              st(async () => {
                await sleep(1200);
              })
            }
          >
            other{p ? "…" : ""}
          </button>
        );
      }
      function T() {
        const [v, setV] = useState("a");
        const [s, setS] = useState(0);
        const [ov, setOv] = useOptimistic(v);
        const d = useDeferredValue(s);
        push(`opt=${ov} v=${v} s=${s} d=${d}`);
        return (
          <button
            onClick={() =>
              scopeFirst(async () => {
                addTransitionType("probe");
                setOv("b");
                setS((x) => x + 1);
                await sleep(400);
                setV("b");
              })
            }
          >
            go
          </button>
        );
      }
      render(
        <>
          <Other />
          <T />
        </>,
      );
      await sleep(50);
      if (other) click(btn(/other/));
      await sleep(50);
      t0 = performance.now();
      click(btn("go"));
      await sleep(1600);
      out(`P1 other=${other}:`, seen.join(" | "), "errors:", JSON.stringify(errors));
      spy.mockRestore();
      cleanup();
    });
  }

  it(
    "plain call outside a transition (no scope): the app's useOptimistic",
    { timeout: 20000 },
    async () => {
      const errors: string[] = [];
      const spy = vi
        .spyOn(console, "error")
        .mockImplementation((...a) => void errors.push(String(a[0]).slice(0, 90)));
      const seen: string[] = [];
      function T() {
        const [v, setV] = useState("a");
        const [ov, setOv] = useOptimistic(v);
        const [p, st] = useTransition();
        if (seen.at(-1) !== `opt=${ov} v=${v} p=${p}`) seen.push(`opt=${ov} v=${v} p=${p}`);
        return (
          <button
            onClick={() => {
              const run = async () => {
                setOv("b");
                await sleep(400);
                setV("b");
              };
              const r = run();
              st(async () => {
                await r;
              });
            }}
          >
            go
          </button>
        );
      }
      render(<T />);
      click(btn("go"));
      await sleep(700);
      out("P2 call-then-scope:", seen.join(" | "), "errors:", JSON.stringify(errors));
      spy.mockRestore();
      cleanup();
    },
  );

  it("sync action through scope-first: renders", { timeout: 20000 }, async () => {
    const errors: string[] = [];
    const spy = vi
      .spyOn(console, "error")
      .mockImplementation((...a) => void errors.push(String(a[0]).slice(0, 90)));
    const seen: string[] = [];
    let t0 = 0;
    function T() {
      const [v, setV] = useState("a");
      const [ov, setOv] = useOptimistic(v);
      seen.push(`${Math.round(performance.now() - t0)}:opt=${ov} v=${v}`);
      return (
        <button
          onClick={() =>
            scopeFirst(() => {
              setOv("b");
              setV("b");
            })
          }
        >
          go
        </button>
      );
    }
    render(<T />);
    await sleep(30);
    t0 = performance.now();
    click(btn("go"));
    await sleep(300);
    out("P3 sync scope-first:", seen.join(" | "), "errors:", JSON.stringify(errors));
    spy.mockRestore();
    cleanup();
  });

  it(
    "useActionState dispatch called outside a transition, with and without a scope",
    { timeout: 20000 },
    async () => {
      for (const scoped of [false, true]) {
        const errors: string[] = [];
        const spy = vi
          .spyOn(console, "error")
          .mockImplementation((...a) => void errors.push(String(a[0]).slice(0, 110)));
        const seen: string[] = [];
        function T() {
          const [n, dispatch, pending] = useActionState(async (p: number) => {
            await sleep(300);
            return p + 1;
          }, 0);
          if (seen.at(-1) !== `n=${n} pending=${pending}`) seen.push(`n=${n} pending=${pending}`);
          return (
            <button onClick={() => (scoped ? scopeFirst(() => dispatch()) : dispatch())}>go</button>
          );
        }
        render(<T />);
        click(btn("go"));
        await sleep(600);
        out(
          `P4 useActionState scoped=${scoped}:`,
          seen.join(" | "),
          "errors:",
          JSON.stringify(errors),
        );
        spy.mockRestore();
        cleanup();
      }
    },
  );

  it("scope-first: optimistic only, then the action fails", { timeout: 20000 }, async () => {
    const seen: string[] = [];
    let t0 = 0;
    function T() {
      const [ov, setOv] = useOptimistic("a");
      seen.push(`${Math.round(performance.now() - t0)}:opt=${ov}`);
      return (
        <button
          onClick={() =>
            scopeFirst(async () => {
              setOv("b");
              await sleep(400);
              throw new Error("x");
            })
          }
        >
          go
        </button>
      );
    }
    render(<T />);
    await sleep(30);
    t0 = performance.now();
    click(btn("go"));
    await sleep(800);
    out("P5 optimistic only, rejects:", seen.join(" | "));
    cleanup();
  });

  it("dump", () => {
    console.log("\n" + lines.join("\n"));
    expect(lines.length).toBeGreaterThan(0);
  });
});
