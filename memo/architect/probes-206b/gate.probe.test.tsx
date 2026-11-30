// Not part of the test suite. Apply hooks-prototype.diff (run7 only), copy into
// packages/ui/src/probe206b/ and run `pnpm --filter @funstack/ui exec vitest run --project jsdom
// src/probe206b/` (the browser file: `FUNSTACK_BROWSERS=chromium,firefox ... --project browser`).
// Results: memo/architect/pending-entanglement-206.md, part 2.
// Probe for #206b (architect). Raw React 19.3.1: two ways to run an action without opening
// React's async action scope. G = "gate": a synchronous transition whose render suspends on the
// action's promise. O = "own state": the action is called outside any transition and pending /
// optimistic are plain state.
import { act, render, screen, fireEvent } from "@testing-library/react";
import { Component, Suspense, startTransition, use, useLayoutEffect, useOptimistic, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { expect, it } from "vitest";
import { appendFileSync } from "node:fs";
const log = (...a: unknown[]) => appendFileSync(process.env.PROBE_LOG ?? "probe-206b.log", a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ") + "\n");

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((r, j) => { resolve = r; reject = j; });
  return { promise, resolve, reject };
}
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const HANDLED = Symbol("handled");
const reported: unknown[] = [];

type Action = (next: string) => void | Promise<void>;
interface Gate { p: Promise<boolean>; status: "pending" | "ok" | "rejected" | "error"; reason?: unknown }
interface Internal { value: string; gate: Gate | null; prev: Internal | null }
function resolveInternal(s: Internal): string {
  if (s.gate === null) return s.value;
  if (s.gate.status === "error") throw s.gate.reason;
  const ok = s.gate.status === "pending" ? use(s.gate.p) : s.gate.status === "ok";
  return ok ? s.value : resolveInternal(s.prev!);
}

interface Owner { committed: string; optimistic: string; pending: boolean; dispatch: (next: string) => void }

/** G: synchronous transition; its render suspends on the action's promise. */
function useGateOwner(controlled: string | undefined, action: Action | undefined): Owner {
  const [internal, setInternal] = useState<Internal>({ value: "a", gate: null, prev: null });
  const [gate, setGate] = useState<Gate | null>(null);
  if (gate !== null && gate.status === "error") throw gate.reason;
  if (gate !== null && gate.status === "pending") use(gate.p); // controlled owners wait here
  const committed = controlled ?? resolveInternal(internal);
  const [optimistic, setOptimistic] = useOptimistic(committed, (_: string, n: string) => n);
  const [pending, start] = useTransition();
  const dispatch = (next: string) => {
    start(() => {
      setOptimistic(next);
      const result = action?.(next);
      if (result === undefined) { setInternal({ value: next, gate: null, prev: null }); return; }
      const g: Gate = { status: "pending", p: null as never };
      g.p = result.then(
        () => { g.status = "ok"; return true; },
        (e) => { if (e === HANDLED) { g.status = "rejected"; return false; } g.status = "error"; g.reason = e; return false; },
      );
      setGate(g);
      if (controlled === undefined) setInternal((s) => ({ value: next, gate: g, prev: s }));
    });
  };
  return { committed, optimistic, pending, dispatch };
}

/** O: the action is called outside React; pending and optimistic are plain state. */
function useOwnStateOwner(controlled: string | undefined, action: Action | undefined): Owner {
  const [internal, setInternal] = useState("a");
  const [local, setLocal] = useState<{ value: string; id: number } | null>(null);
  const committed = controlled ?? internal;
  const [seq] = useState({ n: 0 });
  const dispatch = (next: string) => {
    const id = ++seq.n;
    setLocal({ value: next, id });
    const result = action?.(next);
    Promise.resolve(result).then(
      () => { if (id !== seq.n) return; if (controlled === undefined) setInternal(next); setLocal(null); },
      (e) => { if (id === seq.n) setLocal(null); if (e !== HANDLED) reported.push(e); },
    );
  };
  return { committed, optimistic: local?.value ?? committed, pending: local !== null, dispatch };
}

class Boundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) { return { error }; }
  render() { return this.state.error ? <span data-testid="boundary">{String(this.state.error)}</span> : this.props.children; }
}

interface Cfg {
  variant: "G" | "O";
  controlled?: boolean;
  /** what the action does */
  action: (next: string, setParent: (v: string) => void, bump: () => void) => void | Promise<void>;
  data?: (version: number) => Promise<string>;
}
const history: string[] = [];

function Data({ p }: { p: Promise<string> }) { return <span data-testid="data">{use(p)}</span>; }

function OwnerView({ cfg, parent, setParent, bump }: { cfg: Cfg; parent: string; setParent: (v: string) => void; bump: () => void }) {
  const hook = cfg.variant === "G" ? useGateOwner : useOwnStateOwner;
  const o = hook(cfg.controlled ? parent : undefined, (next) => cfg.action(next, setParent, bump));
  useLayoutEffect(() => { history.push(`${o.optimistic}/${o.committed}${o.pending ? "*" : ""}`); });
  return (
    <div data-testid="o" data-committed={o.committed} data-optimistic={o.optimistic} data-pending={String(o.pending)}>
      <button data-testid="b" onClick={() => o.dispatch("b")} />
      <button data-testid="c" onClick={() => o.dispatch("c")} />
    </div>
  );
}

function App({ cfg }: { cfg: Cfg }) {
  const [parent, setParent] = useState("a");
  const [version, setVersion] = useState(0);
  const [victim, setVictim] = useState(false);
  const [victim2, setVictim2] = useState(false);
  const [v2pending, startV2] = useTransition();
  return (
    <Boundary>
      <div data-testid="v" data-victim={String(victim)} data-victim2={String(victim2)} data-v2pending={String(v2pending)} data-version={version} />
      <button data-testid="open" onClick={() => startTransition(() => setVictim(true))} />
      <button data-testid="open2" onClick={() => startV2(async () => { await undefined; startTransition(() => setVictim2(true)); })} />
      <OwnerView cfg={cfg} parent={parent} setParent={setParent} bump={() => setVersion((v) => v + 1)} />
      <Suspense fallback={<span data-testid="fallback">fallback</span>}>
        {cfg.data ? <Data p={cfg.data(version)} /> : null}
      </Suspense>
    </Boundary>
  );
}
const o = () => ({ ...screen.getByTestId("o").dataset });
const v = () => ({ ...screen.getByTestId("v").dataset });
const click = (id: string) => act(async () => { fireEvent.click(screen.getByTestId(id)); });

for (const variant of ["G", "O"] as const) {
  it(`${variant}1 uncontrolled: save pending, unrelated transitions commit, pending and optimistic held`, async () => {
    history.length = 0;
    const save = deferred();
    render(<App cfg={{ variant, action: () => save.promise }} />);
    await click("b");
    await click("open");
    await click("open2");
    await flush();
    log(`${variant}1 while pending`, o(), v());
    await act(async () => { save.resolve(); });
    await flush();
    log(`${variant}1 settled`, o(), v(), "history", history.join(" > "));
    expect(true).toBe(true);
  });

  it(`${variant}2 handled rejection rolls back; unhandled reaches the boundary`, async () => {
    history.length = 0;
    const save = deferred();
    const view = render(<App cfg={{ variant, action: () => save.promise }} />);
    await click("b");
    await flush();
    await act(async () => { save.reject(HANDLED); });
    await flush();
    log(`${variant}2 handled`, o(), "history", history.join(" > "));
    view.unmount();
    history.length = 0;
    const save2 = deferred();
    const errors: unknown[] = [];
    const onError = (e: ErrorEvent) => { errors.push(e.error); e.preventDefault(); };
    window.addEventListener("error", onError);
    const spy = console.error; console.error = () => {};
    render(<App cfg={{ variant, action: () => save2.promise }} />);
    await click("b");
    await flush();
    await act(async () => { save2.reject(new Error("boom")); });
    await flush();
    console.error = spy;
    window.removeEventListener("error", onError);
    log(`${variant}2 unhandled: boundary`, screen.queryByTestId("boundary")?.textContent ?? null, "reportError", [...errors, ...reported].map(String), screen.queryByTestId("o") ? o() : null);
    expect(true).toBe(true);
  });

  it(`${variant}3 overlap: latest intent wins, either completion order`, async () => {
    for (const order of ["old-first", "new-first"]) {
      history.length = 0;
      const saves: Record<string, ReturnType<typeof deferred>> = { b: deferred(), c: deferred() };
      const view = render(<App cfg={{ variant, action: (next) => saves[next]!.promise }} />);
      await click("b");
      await click("c");
      await flush();
      const mid0 = o();
      await act(async () => { saves[order === "old-first" ? "b" : "c"]!.resolve(); });
      await flush();
      const mid = o();
      await act(async () => { saves[order === "old-first" ? "c" : "b"]!.resolve(); });
      await flush();
      log(`${variant}3 ${order}`, "both pending", mid0, "one settled", mid, "end", o(), "history", history.join(" > "));
      view.unmount();
    }
    expect(true).toBe(true);
  });

  it(`${variant}4 controlled, update on success: is the old value committed in between?`, async () => {
    for (const refresh of [false, true]) {
      history.length = 0;
      const save = deferred();
      const cache = new Map<number, ReturnType<typeof deferred<string>>>();
      const data = (n: number) => { let d = cache.get(n); if (!d) cache.set(n, (d = deferred<string>())); return d.promise; };
      const view = render(
        <App cfg={{ variant, controlled: true, data,
          action: async (next, setParent, bump) => {
            await save.promise;
            // the parent adopts the value; with refresh the same transition also refetches
            startTransition(() => { setParent(next); if (refresh) bump(); });
          } }} />,
      );
      await act(async () => { cache.get(0)!.resolve("v0"); });
      await flush();
      await click("b");
      await flush();
      await act(async () => { save.resolve(); });
      await flush();
      const afterSave = o();
      if (refresh) { await act(async () => { cache.get(1)!.resolve("v1"); }); await flush(); }
      log(`${variant}4 refresh=${refresh}`, "after save", afterSave, "end", o(), "history", history.join(" > "));
      view.unmount();
    }
    expect(true).toBe(true);
  });

  it(`${variant}5 a setState in the action's sync prefix`, async () => {
    history.length = 0;
    const save = deferred();
    render(<App cfg={{ variant, controlled: true, action: (next, setParent) => { setParent(next); return save.promise; } }} />);
    await click("b");
    await flush();
    const mid = o();
    await act(async () => { save.resolve(); });
    await flush();
    log(`${variant}5`, "while pending", mid, "end", o(), "history", history.join(" > "));
    expect(true).toBe(true);
  });
}
