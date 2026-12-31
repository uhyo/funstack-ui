// proto dev/gaps: React alone. Is a hidden Activity revealed while a transition inside it is pending?
import { Activity, memo, startTransition, useDeferredValue, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

function Child({ render }: { render: string }) {
  const [pending, start] = useTransition();
  return (
    <button data-testid="go" onClick={() => start(async () => sleep(1200))}>
      {pending ? "saving" : "save"}
    </button>
  );
}
let set: (v: boolean) => void = () => {};
function App({ render }: { render: string }) {
  const [visible, setVisible] = useState(true);
  set = setVisible;
  const mode = (globalThis as { DEFER?: string }).DEFER;
  void useDeferredValue;
  const inner = (
    <>
      <span data-testid="in">x</span>
      <Child render={render} />
    </>
  );
  return (
    <>
      <Sibling />
      <Activity mode={visible ? "visible" : "hidden"}>
        {mode === "div" ? (
          <div>{inner}</div>
        ) : mode === "comp" ? (
          <Wrap>{inner}</Wrap>
        ) : mode === "memo" ? (
          <Memo />
        ) : (
          inner
        )}
      </Activity>
    </>
  );
}
let bump: () => void = () => {};
function Sibling() {
  const [n, setN] = useState(0);
  bump = () => startTransition(() => setN((x) => x + 1));
  return <i>{n}</i>;
}
function Wrap({ children }: { children: React.ReactNode }) {
  return <section>{children}</section>;
}
const Memo = memo(function Memo() {
  return (
    <div>
      <span data-testid="in">x</span>
      <Child render="memo" />
    </div>
  );
});
const rows: string[] = [];
for (const render of ["none", "sib-before-hide", "sib-after-hide"]) {
  for (const hide of ["sync"]) {
    for (const show of ["sync"]) {
      for (const order of ["hide-then-act", "act-then-hide"]) {
        it(`${render} ${hide} ${show} ${order}`, async () => {
          (globalThis as { DEFER?: string }).DEFER = render;
          const host = document.createElement("div");
          document.body.append(host);
          const root = createRoot(host);
          root.render(<App render={render} />);
          await sleep(100);
          const go = host.querySelector("[data-testid=go]") as HTMLElement;
          const shown = () =>
            (host.querySelector("[data-testid=in]") as HTMLElement).checkVisibility();
          const apply = (how: string, v: boolean) =>
            how === "urgent"
              ? set(v)
              : how === "sync"
                ? flushSync(() => set(v))
                : startTransition(() => set(v));
          const t0 = performance.now();
          if (order === "act-then-hide") go.click();
          await sleep(50);
          if (render === "sib-before-hide") bump();
          apply(hide, false);
          if (render === "sib-after-hide") bump();
          if (order === "hide-then-act") go.click();
          let hiddenAt = -1;
          while (performance.now() - t0 < 2000 && hiddenAt < 0) {
            if (!shown()) hiddenAt = Math.round(performance.now() - t0);
            else await frame();
          }
          await sleep(Math.max(0, 300 - (performance.now() - t0)));
          const t1 = performance.now();
          apply(show, true);
          let shownAt = -1;
          while (performance.now() - t1 < 2000 && shownAt < 0) {
            if (shown()) shownAt = Math.round(performance.now() - t1);
            else await frame();
          }
          rows.push(
            `isPending deferred ${String(render).padEnd(5)} hide ${hide.padEnd(10)} show ${show.padEnd(10)} ${order.padEnd(13)} hidden at ${hiddenAt}ms, shown after ${shownAt}ms`,
          );
          root.unmount();
          host.remove();
          await sleep(Math.max(0, 1500 - (performance.now() - t0)));
        });
      }
    }
  }
}
it("table", () => {
  expect(rows.join("\n")).toEqual("see");
});
