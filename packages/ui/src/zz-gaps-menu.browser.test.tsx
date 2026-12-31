// proto dev/gaps, gap 2: a Menu item with a slow action.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { ActionErrorProvider } from "./action-error/index.js";
import { Menu } from "./menu/index.js";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function App({ calls, errors, fail }: { calls: string[]; errors: string[]; fail: boolean }) {
  const [clicks, setClicks] = useState(0);
  return (
    <ActionErrorProvider onError={(e) => void errors.push(String((e as Error).message))}>
      <button data-testid="behind" onClick={() => setClicks(clicks + 1)}>
        behind {clicks}
      </button>
      <Menu.Root>
        <Menu.Trigger data-testid="trigger">Row</Menu.Trigger>
        <Menu.Popup data-testid="popup" aria-label="row">
          <Menu.Item
            data-testid="move"
            action={async () => {
              calls.push("move");
              await sleep(1000);
              if (fail) throw new Error("no");
            }}
          >
            Move
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    </ActionErrorProvider>
  );
}

for (const mode of ["close at once", "today"] as const) {
  for (const fail of [false, true]) {
    it(`gap 2: ${mode}, the save ${fail ? "fails" : "works"}`, async () => {
      (globalThis as { GAPS_MENU?: boolean }).GAPS_MENU = mode === "close at once";
      const host = document.createElement("div");
      document.body.append(host);
      const root = createRoot(host);
      const calls: string[] = [];
      const errors: string[] = [];
      root.render(<App calls={calls} errors={errors} fail={fail} />);
      await sleep(100);
      const q = (s: string) => host.querySelector(s) as HTMLElement | null;
      const open = () => q("[data-testid=popup]")?.matches(":popover-open") ?? false;
      await userEvent.click(q("[data-testid=trigger]")!);
      await sleep(100);
      const t0 = performance.now();
      await userEvent.click(q("[data-testid=move]")!);
      let closedAt: number | null = null;
      while (performance.now() - t0 < 600) {
        if (!open()) {
          closedAt = Math.round(performance.now() - t0);
          break;
        }
        await new Promise((r) => requestAnimationFrame(r));
      }
      const at300 = {
        open: open(),
        focusOnTrigger: document.activeElement === q("[data-testid=trigger]"),
        triggerPending: q("[data-testid=trigger]")!.hasAttribute("data-pending"),
      };
      // The page behind, and the menu again, while the save runs.
      await userEvent.click(q("[data-testid=behind]")!, { force: true }).catch(() => {});
      await sleep(50);
      const behind = q("[data-testid=behind]")!.textContent;
      let reopened: { pending: boolean } | null = null;
      if (!open()) {
        await userEvent.click(q("[data-testid=trigger]")!);
        await sleep(100);
        const item = q("[data-testid=move]");
        if (open() && item !== null) {
          reopened = { pending: item.hasAttribute("data-pending") };
          await userEvent.click(item);
          await sleep(50);
        }
      }
      await sleep(1300);
      const end = { open: open(), calls: calls.length, errors: errors.length };
      root.unmount();
      host.remove();
      (globalThis as { GAPS_MENU?: boolean }).GAPS_MENU = undefined;
      expect({ closedEarly: closedAt !== null, at300, behind, reopened, end }).toEqual("see");
    });
  }
}
