// Probe for #242 (architect): which phase of React's view transition loses a typed character.
import { render, screen } from "@testing-library/react";
import { startTransition, useState, ViewTransition } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { server, userEvent } from "vitest/browser";
import { leaveActEnvironment, sleep, viewTransitionFinished } from "../__tests__/browser-helpers.js";

const lines: string[] = [];
let phase = "idle";
let log: string[] = [];
let original: typeof document.startViewTransition;
beforeEach(() => {
  leaveActEnvironment();
  original = document.startViewTransition;
  document.startViewTransition = function (this: Document, arg: any) {
    phase = "preparing"; log.push("VT-start");
    const update = arg.update;
    const t = original.call(this, { ...arg, update: () => { log.push("VT-update-cb"); phase = "updating"; const r = update(); phase = "animating"; return r; } });
    t.finished.then(() => { phase = "idle"; log.push("VT-finished"); });
    return t;
  } as typeof document.startViewTransition;
});
afterEach(async () => { await viewTransitionFinished(); document.startViewTransition = original; });

function Controlled() {
  const [v, setV] = useState("");
  const [q, setQ] = useState("");
  log.push(`render v=${v} q=${q}`);
  return (
    <div>
      <input data-testid="in" value={v} onChange={(e) => {
        const t = e.target.value;
        log.push(`change "${t}" phase=${phase}`);
        setV(t);
        startTransition(() => setQ(t));
        queueMicrotask(() => log.push(`dom-after-microtask "${(e.target as HTMLInputElement).value}"`));
      }} />
      <p>{q}</p>
    </div>
  );
}
it("trace", async () => {
  render(<><Controlled /><ViewTransition default="fade"><div style={{ height: 40 }}>box</div></ViewTransition></>);
  await sleep(100);
  const input = screen.getByTestId("in") as HTMLInputElement;
  for (const type of ["keydown", "beforeinput", "input"]) window.addEventListener(type, (e) => log.push(`native ${type} ${(e as KeyboardEvent).key ?? (e as InputEvent).data} dom="${input.value}" phase=${phase}`), true);
  for (let k = 0; k < 12; k++) {
    log = [];
    input.focus();
    await userEvent.clear(input);
    await sleep(350);
    log.push('--typing--');
    for (const ch of "settings") await userEvent.keyboard(ch);
    await sleep(400);
    await userEvent.keyboard("{Escape}");
    if (input.value !== "settings") { lines.push(`${server.browser} got "${input.value}":\n  ` + log.join("\n  ")); break; }
  }
  expect.fail("\n" + lines.join("\n"));
});
