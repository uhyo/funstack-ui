"use client";
import { startTransition, use, useLayoutEffect, useOptimistic, useState, useTransition } from "react";

type Save = (key: string, next: boolean) => Promise<void>;
interface Gate { p: Promise<void>; status: "pending" | "done" }
const w = () => window as unknown as { __h: Record<string, string[]>; __t: Record<string, number> };

function Toggle({ id, value, save, mode }: { id: string; value: boolean; save: Save; mode: "await" | "gate" }) {
  const [gate, setGate] = useState<Gate | null>(null);
  if (gate !== null && gate.status === "pending") use(gate.p);
  const [optimistic, setOptimistic] = useOptimistic(value);
  const [pending, start] = useTransition();
  useLayoutEffect(() => {
    ((w().__h ??= {})[id] ??= []).push(`${optimistic ? "on" : "off"}/${value ? "on" : "off"}${pending ? "*" : ""}`);
  });
  return (
    <button
      id={id}
      data-pending={pending || undefined}
      aria-pressed={optimistic}
      onClick={() => {
        const next = !optimistic;
        if (mode === "await") {
          start(async () => {
            setOptimistic(next);
            await save(id, next);
          });
        } else {
          start(() => {
            setOptimistic(next);
            const g: Gate = { status: "pending", p: null as never };
            g.p = save(id, next).then(() => { g.status = "done"; });
            setGate(g);
          });
        }
      }}
    >
      {id}: {String(optimistic)}
    </button>
  );
}

export function Probe(props: { await: boolean; gate: boolean; save: Save }) {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (open) (w().__t ??= {}).shown = performance.now();
  }, [open]);
  return (
    <div>
      <Toggle id="await" value={props.await} save={props.save} mode="await" />
      <Toggle id="gate" value={props.gate} save={props.save} mode="gate" />
      <button id="victim" onClick={() => { (w().__t ??= {}).clicked = performance.now(); startTransition(() => setOpen((o) => !o)); }}>victim</button>
      <button id="reset" onClick={() => { setOpen(false); w().__t = {}; }}>reset</button>
      {open ? <p id="popup">open</p> : null}
    </div>
  );
}
