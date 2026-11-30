// Probe for #242 (architect): the "own change" gate. enter/exit carry the class, update carries it
// only in the render where the part's own state changed; a layout effect resets it (sync lane).
import { render, screen } from "@testing-library/react";
import { startTransition, useEffect, useLayoutEffect, useRef, useState, ViewTransition } from "react";
import type { ReactNode, ViewTransitionClass } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { server } from "vitest/browser";
import { leaveActEnvironment, sleep, viewTransitionFinished } from "../__tests__/browser-helpers.js";

const lines: string[] = [];
let recs: { anims?: string[]; dur?: number }[] = [];
let original: typeof document.startViewTransition;
let errors: string[] = [];
beforeEach(() => {
  leaveActEnvironment();
  recs = []; errors = [];
  vi.spyOn(console, "error").mockImplementation((...a) => { errors.push(String(a[0]).slice(0, 120)); });
  vi.spyOn(console, "warn").mockImplementation((...a) => { errors.push(String(a[0]).slice(0, 120)); });
  original = document.startViewTransition;
  document.startViewTransition = function (this: Document, arg: any) {
    const rec: (typeof recs)[number] = {}; recs.push(rec);
    const t0 = performance.now();
    const t = original.call(this, arg);
    t.ready.then(() => {
      rec.anims = document.documentElement.getAnimations({ subtree: true })
        .map((a) => { const e = a.effect as KeyframeEffect; return `${e.pseudoElement?.replace("::view-transition-", "")}:${(a as CSSAnimation).animationName ?? "script"}`; })
        .filter((s) => !s.includes("root") && !s.startsWith("::view-transition:"));
    }, () => {});
    t.finished.then(() => { rec.dur = Math.round(performance.now() - t0); });
    return t;
  } as typeof document.startViewTransition;
});
afterEach(async () => { await viewTransitionFinished(); document.startViewTransition = original; vi.restoreAllMocks(); });

function useOwnChange<T>(value: T, effect: "layout" | "passive"): boolean {
  const [settled, setSettled] = useState(value);
  const changed = !Object.is(settled, value);
  const use = effect === "layout" ? useLayoutEffect : useEffect;
  use(() => { if (changed) setSettled(value); });
  return changed;
}
const map = (t: ViewTransitionClass, changed: boolean): ViewTransitionClass =>
  changed ? t : typeof t === "string" ? "none" : { ...t, default: "none" };

function Part({ open, t, effect, kind, children }: { open: boolean; t: ViewTransitionClass; effect: "layout" | "passive"; kind: "div" | "dialog"; children?: ReactNode }) {
  const changed = useOwnChange(open, effect);
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal(); else if (!open && d.open) d.close();
  }, [open]);
  return (
    <ViewTransition enter={t} exit={t} update={map(t, changed)}>
      {kind === "dialog"
        ? <dialog ref={ref} data-testid="part">{open ? <p>content {children}</p> : null}</dialog>
        : <div data-testid="part" style={{ height: 40 }} hidden={!open}>content {children}</div>}
    </ViewTransition>
  );
}

function App({ effect, kind, t = "fade" }: { effect: "layout" | "passive"; kind: "div" | "dialog"; t?: ViewTransitionClass }) {
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(0);
  const [inner, setInner] = useState(0);
  const [mounted, setMounted] = useState(true);
  return (
    <div>
      <button data-testid="unrelated" onClick={() => startTransition(() => setN((x) => x + 1))} />
      <button data-testid="toggle" onClick={() => startTransition(() => setOpen((o) => !o))} />
      <button data-testid="inner" onClick={() => startTransition(() => setInner((x) => x + 1))} />
      <button data-testid="unmount" onClick={() => startTransition(() => setMounted(false))} />
      <p data-testid="n">{n}</p>
      {mounted ? <Part open={open} t={t} effect={effect} kind={kind}>{inner}</Part> : null}
    </div>
  );
}
const click = (id: string) => screen.getByTestId(id).click();
const count = () => recs.length;

for (const effect of ["layout", "passive"] as const) for (const kind of ["div", "dialog"] as const) {
  it(`gate ${effect} ${kind}`, async () => {
    const style = document.createElement("style");
    style.textContent = "::view-transition-old(.fade),::view-transition-new(.fade){animation-duration:200ms}";
    document.head.append(style);
    render(<App effect={effect} kind={kind} />);
    await sleep(50);
    const out: string[] = [];
    click("unrelated"); await sleep(400); out.push(`closed+unrelated=${count()}`);
    let c = count();
    click("toggle"); await sleep(30); click("unrelated"); await sleep(600);
    out.push(`open(+unrelated during)=${count() - c} anims=[${recs[c]?.anims}] dur=${recs[c]?.dur} n=${screen.getByTestId("n").textContent}`);
    c = count();
    click("unrelated"); await sleep(400); out.push(`open+unrelated=${count() - c}`);
    c = count();
    click("inner"); await sleep(400); out.push(`open+innerContent=${count() - c}`);
    c = count();
    click("toggle"); await sleep(600); out.push(`close=${count() - c} anims=[${recs[c]?.anims}]`);
    c = count();
    click("toggle"); await sleep(600);
    c = count();
    click("unmount"); await sleep(600); out.push(`unmountWhileOpen=${count() - c} anims=[${recs[c]?.anims}]`);
    lines.push(`[242g] ${server.browser} ${effect} ${kind}: ${out.join(" | ")} errors=${JSON.stringify(errors)}`);
    style.remove();
  });
}
it("report", () => { expect.fail("\n" + lines.join("\n\n")); });
