// TEMPORARY probe (#251 follow-up: two view transitions per pick). Not committed.
import { render, screen } from "@testing-library/react";
import { userEvent } from "vitest/browser";
import { describe, it } from "vitest";
import { Button } from "../../../packages/ui/src/button/index.js";
import { Combobox } from "../../../packages/ui/src/combobox/index.js";
import { leaveActEnvironment, sleep, spyViewTransitions } from "../../../packages/ui/src/__tests__/browser-helpers.js";

const SAVE_MS = 1500;
const $ = (id: string) => screen.queryByTestId(id);
const g = globalThis as { __companion?: string; __closeFirst?: boolean };
const report: string[] = [];
const popoverOpen = (id: string) => $(id)?.matches(":popover-open") ?? false;
async function within(check: () => boolean, timeout: number): Promise<number | null> {
  const start = performance.now();
  while (performance.now() - start < timeout) {
    if (check()) return performance.now() - start;
    await new Promise((r) => requestAnimationFrame(r));
  }
  return null;
}
function typesOf(arg: unknown): string[] {
  if (typeof arg !== "object" || arg === null || !("types" in arg)) return ["<none>"];
  const types = (arg as { types?: Iterable<string> }).types;
  return types ? [...types].map((t) => (t.startsWith("fsui-i-") ? "INST" : t.replace("fsui-combobox", "cb"))) : ["<none>"];
}
const NAMES = ["Ada Lovelace", "Grace Hopper", "Alan Turing"];
function Picker({ action, keep }: { action?: (next: string | null) => unknown; keep: boolean }) {
  return (
    <Combobox.Root {...(action === undefined ? {} : { valueChangeAction: action })}>
      <Combobox.Input data-testid="input" aria-label="Author" />
      <Combobox.Popup data-testid="popup" transition="fade" keepMounted={keep}>
        <Combobox.List>
          {({ query }) =>
            NAMES.filter((n) => n.toLowerCase().includes(query.toLowerCase())).map((n) => (
              <Combobox.Option key={n} value={n} data-testid={`opt-${n.split(" ")[0]}`}>
                {n}
              </Combobox.Option>
            ))
          }
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  );
}
type Scenario = "action1500+retype" | "action1500" | "syncAction" | "noAction+save" | "noAction idle";
describe("probe vt", () => {
  for (const mode of ["off", "passive", "layout"])
    for (const closeFirst of [false])
      for (const keep of [false, true])
        for (const scenario of ["action1500", "action1500+retype", "syncAction", "noAction+save", "noAction idle"] as Scenario[]) {
          if (closeFirst && !scenario.includes("ction1500") && scenario !== "syncAction") continue;
          it(`${mode} closeFirst=${closeFirst} keep=${keep} ${scenario}`, async () => {
            leaveActEnvironment();
            (globalThis as { __gate?: string }).__gate = mode;
            g.__closeFirst = closeFirst;
            const action =
              scenario.startsWith("action1500") ? () => sleep(SAVE_MS) : scenario === "syncAction" ? () => {} : undefined;
            const view = render(
              <>
                <Button data-testid="save" action={() => sleep(SAVE_MS)}>Save</Button>
                <Picker action={action} keep={keep} />
              </>,
            );
            await sleep(50);
            await userEvent.click($("input")!);
            await userEvent.keyboard("gr");
            await within(() => popoverOpen("popup"), 1000);
            await sleep(400);
            if (scenario === "noAction+save") {
              $("save")!.click();
              await sleep(60);
            }
            const calls: string[] = [];
            const muts: string[] = [];
            const start = performance.now();
            const obs = new MutationObserver((records) => {
              for (const r of records)
                muts.push(`${(performance.now() - start).toFixed(0)}:${r.type}:${(r.target as Element).nodeName}${r.attributeName ? "@" + r.attributeName : ""}`);
            });
            obs.observe($("popup")!, { attributes: true, childList: true, subtree: true });
            const spy = spyViewTransitions((arg) =>
              calls.push(`${(performance.now() - start).toFixed(0)}ms[${typesOf(arg).join(",")}]`),
            );
            $("opt-Grace")!.click();
            const closed = await within(() => !popoverOpen("popup"), 3000);
            if (scenario === "action1500+retype") { await sleep(400); await userEvent.keyboard("{Backspace}"); await within(() => popoverOpen("popup"), 1000); }
            await sleep(SAVE_MS + 600);
            obs.disconnect();
            spy.restore();
            report.push(
              `PROBE ${mode} | closeFirst=${closeFirst} | keepMounted=${keep} | ${scenario} | closed ${closed?.toFixed(0) ?? "NEVER"} | VT: ${calls.join("  ") || "none"} | late mutations in popup: ${muts.filter((m) => Number(m.split(":")[0]) > 800).join(" ") || "none"}`,
            );
            (globalThis as { __gate?: string }).__gate = undefined;
            g.__closeFirst = undefined;
            view.unmount();
            await sleep(100);
          });
        }
  it("report", () => {
    throw new Error("\n" + report.join("\n"));
  });
});
