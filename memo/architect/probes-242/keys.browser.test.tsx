// Probe for #242 (architect): keystrokes typed while React's view transition is preparing.
import { render, screen } from "@testing-library/react";
import { startTransition, useDeferredValue, useState, ViewTransition } from "react";
import type { ReactNode, ViewTransitionClass } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { server, userEvent } from "vitest/browser";
import { Combobox } from "../combobox/index.js";
import { leaveActEnvironment, sleep, viewTransitionFinished } from "../__tests__/browser-helpers.js";

const lines: string[] = [];
let vts = 0;
let original: typeof document.startViewTransition;
beforeEach(() => {
  leaveActEnvironment();
  vts = 0;
  original = document.startViewTransition;
  document.startViewTransition = function (this: Document, arg: any) { vts++; return original.call(this, arg); } as typeof document.startViewTransition;
});
afterEach(async () => { await viewTransitionFinished(); document.startViewTransition = original; });

function Controlled({ mode }: { mode: "transition" | "deferred" | "urgent-only" }) {
  const [v, setV] = useState("");
  const [q, setQ] = useState("");
  const d = useDeferredValue(v);
  return (
    <div>
      <input data-testid="in" value={v} onChange={(e) => {
        const t = e.target.value;
        setV(t);
        if (mode === "transition") startTransition(() => setQ(t));
      }} />
      <p>{mode === "deferred" ? d : q}</p>
    </div>
  );
}
const items = ["Go to Users", "Go to Settings", "Go to Security settings", "Developer: fail"];
function Box() {
  return (
    <Combobox.Root>
      <Combobox.Label>box</Combobox.Label>
      <Combobox.Input data-testid="in" />
      <Combobox.Popup>
        <Combobox.List>
          {({ query }) => items.filter((i) => i.toLowerCase().includes(query.toLowerCase())).map((i) => (
            <Combobox.Option key={i} value={i}>{i}</Combobox.Option>
          ))}
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

async function run(label: string, ui: ReactNode, delay: number) {
  render(ui);
  await sleep(100);
  const input = screen.getByTestId("in") as HTMLInputElement;
  const res: string[] = [];
  for (let k = 0; k < 6; k++) {
    input.focus();
    await userEvent.clear(input);
    await sleep(350);
    for (const ch of "settings") { await userEvent.keyboard(ch); if (delay) await sleep(delay); }
    await sleep(400);
    res.push(input.value === "settings" ? "ok" : input.value);
    await userEvent.keyboard("{Escape}");
  }
  lines.push(`[242k] ${server.browser} ${label} delay=${delay}: vts=${vts} ${res.join(" ")}`);
}
const fade = <ViewTransition default="fade"><div style={{ height: 40 }}>box</div></ViewTransition>;
const mapped = <ViewTransition default={{ x: "fade", default: "none" } as ViewTransitionClass}><div style={{ height: 40 }}>box</div></ViewTransition>;
for (const delay of [0, 40]) {
  it(`react transition fade ${delay}`, () => run("react controlled+transition, fade boundary", <><Controlled mode="transition" />{fade}</>, delay));
  it(`react transition none ${delay}`, () => run("react controlled+transition, map-none boundary", <><Controlled mode="transition" />{mapped}</>, delay));
  it(`react deferred fade ${delay}`, () => run("react controlled+deferred, fade boundary", <><Controlled mode="deferred" />{fade}</>, delay));
  it(`react urgent fade ${delay}`, () => run("react controlled urgent only, fade boundary", <><Controlled mode="urgent-only" />{fade}</>, delay));
  it(`combobox fade ${delay}`, () => run("Combobox, fade boundary", <><Box />{fade}</>, delay));
  it(`combobox none ${delay}`, () => run("Combobox, map-none boundary", <><Box />{mapped}</>, delay));
}
it("report", () => { expect.fail("\n" + lines.join("\n")); });
