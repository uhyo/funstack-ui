// #329 design probes: `navigation.transition` and the name of a useActionState dispatch.
import { startTransition, useActionState, useState } from "react";
import { expect, test } from "vitest";
import { render } from "@testing-library/react";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("a plain intercepted navigation: navigation.transition is set, and React holds nothing", async () => {
  const nav = (globalThis as unknown as { navigation?: any }).navigation;
  const lines: string[] = [];
  if (nav === undefined) {
    return;
    return;
  }
  let set!: (n: number) => void;
  function App() {
    const [n, setN] = useState(0);
    set = setN;
    return <p data-testid="n">{n}</p>;
  }
  const view = render(<App />);
  const onNavigate = (event: any) => {
    if (!event.canIntercept) return;
    event.intercept({ handler: () => sleep(600) });
  };
  nav.addEventListener("navigate", onNavigate);
  const result = nav.navigate(location.href + "#", { history: "replace" });
  nav.removeEventListener("navigate", onNavigate);
  const url = new URL(location.href);
  url.searchParams.set("probe", "1");
  nav.addEventListener("navigate", onNavigate);
  const r2 = nav.navigate(url.href, { history: "replace" });
  await sleep(50);
  lines.push(`during: transition=${nav.transition != null}`);
  const t0 = performance.now();
  startTransition(() => set(1));
  for (let i = 0; i < 40 && view.getByTestId("n").textContent !== "1"; i++) await sleep(10);
  lines.push(
    `react transition committed after ${Math.round(performance.now() - t0)}ms, still navigating=${nav.transition != null}`,
  );
  await r2.finished.catch(() => {});
  await result.finished.catch(() => {});
  lines.push(`after: transition=${nav.transition != null}`);
  nav.removeEventListener("navigate", onNavigate);
  console.log("PROBE2 " + lines.join(" | "));
  console.log("PROBE2 " + lines.join(" / "));
  expect(lines.length).toBe(3);
});

test("the name of a useActionState dispatch", () => {
  let name = "";
  function App() {
    const [, dispatch] = useActionState(async (s: number) => s + 1, 0);
    name = (dispatch as { name: string }).name;
    return null;
  }
  render(<App />);
  console.log(`PROBE2 dispatch name=${JSON.stringify(name)}`);
  expect(name).toBe("bound dispatchActionState");
});
