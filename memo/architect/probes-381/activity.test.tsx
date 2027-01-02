// #381 probe: can a Root tell "hidden by <Activity>" from "unmounted" in an effect cleanup?
// Copy to packages/ui/src/probe381/ and run: pnpm --filter @funstack/ui exec vitest run --project jsdom src/probe381
import { Activity, StrictMode, Suspense, useEffect, useLayoutEffect, useRef, useState, use } from "react";
import { act, render } from "@testing-library/react";
import { expect, test } from "vitest";

const log: string[] = [];

function Owner({ label }: { label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [count, setCount] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    return () => log.push(`${label} layout cleanup connected=${element?.isConnected}`);
  }, [label]);
  useEffect(() => {
    const element = ref.current;
    log.push(`${label} effect`);
    const timer = setTimeout(() => setCount((c) => c + 1), 10);
    return () => {
      clearTimeout(timer);
      log.push(`${label} passive cleanup connected=${element?.isConnected}`);
      queueMicrotask(() => log.push(`${label} microtask after cleanup connected=${element?.isConnected}`));
    };
  }, [label]);
  return <input ref={ref} data-count={count} />;
}

let resolveGate: () => void = () => {};
let gate: Promise<void> | null = null;
function Suspender({ on }: { on: boolean }) {
  if (on && gate) use(gate);
  return null;
}

function App({ mode, show, suspend }: { mode: "visible" | "hidden"; show: boolean; suspend: boolean }) {
  return (
    <>
      <Activity mode={mode}>
        <Owner label="activity" />
      </Activity>
      {show && <Owner label="plain" />}
      <Suspense fallback="loading">
        <Owner label="suspense" />
        <Suspender on={suspend} />
      </Suspense>
    </>
  );
}

test("effect cleanup: hidden keeps the node connected, unmount does not", async () => {
  const view = render(<App mode="visible" show suspend={false} />);
  log.length = 0;
  await act(async () => view.rerender(<App mode="hidden" show suspend={false} />));
  await act(async () => {});
  const hidden = log.splice(0);
  await act(async () => view.rerender(<App mode="hidden" show={false} suspend={false} />));
  await act(async () => {});
  const unmounted = log.splice(0);
  gate = new Promise<void>((resolve) => (resolveGate = resolve));
  await act(async () => view.rerender(<App mode="hidden" show={false} suspend />));
  await act(async () => {});
  const suspended = log.splice(0);
  resolveGate();
  await act(async () => view.rerender(<App mode="visible" show={false} suspend={false} />));
  const shown = log.splice(0);
  view.unmount();
  const all = log.splice(0);
  console.log(JSON.stringify({ hidden, unmounted, suspended, shown, all }, null, 1));
  expect(hidden.some((line) => line.includes("activity passive cleanup connected=true"))).toBe(true);
  expect(unmounted.some((line) => line.includes("plain passive cleanup connected=false"))).toBe(true);
});

test("StrictMode double effect: the first cleanup sees a connected node", async () => {
  log.length = 0;
  const view = render(
    <StrictMode>
      <Owner label="strict" />
    </StrictMode>,
  );
  await act(async () => {});
  console.log(JSON.stringify(log.splice(0)));
  view.unmount();
});
