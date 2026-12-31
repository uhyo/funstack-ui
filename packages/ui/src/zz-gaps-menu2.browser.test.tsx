import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Menu } from "./menu/index.js";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log: string[] = [];
function Probe() {
  const [id] = useState(() => Math.random().toString(36).slice(2, 6));
  useEffect(() => {
    log.push(`on ${id}`);
    return () => void log.push(`off ${id}`);
  }, [id]);
  return null;
}
it("gap 2: content kept mounted, the item is still pending and ignores a press when the menu is opened again", async () => {
  (globalThis as { GAPS_MENU?: boolean }).GAPS_MENU = true;
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const calls: string[] = [];
  root.render(
    <Menu.Root>
      <Menu.Trigger data-testid="trigger">Row</Menu.Trigger>
      <Menu.Popup aria-label="row" keepMounted>
        <Menu.Item
          data-testid="move"
          action={async () => {
            calls.push("move");
            await sleep(1000);
          }}
        >
          Move
          <Probe />
        </Menu.Item>
      </Menu.Popup>
    </Menu.Root>,
  );
  await sleep(100);
  const q = (s: string) => host.querySelector(s) as HTMLElement;
  await userEvent.click(q("[data-testid=trigger]"));
  await sleep(100);
  await userEvent.click(q("[data-testid=move]"));
  await sleep(300);
  await userEvent.click(q("[data-testid=trigger]"));
  await sleep(150);
  const item = q("[data-testid=move]");
  const seen = {
    pending: item.hasAttribute("data-pending"),
    aria: item.getAttribute("aria-disabled"),
  };
  item.click();
  await sleep(50);
  const afterClick = calls.length;
  await sleep(1200);
  root.unmount();
  host.remove();
  expect({ seen, afterClick }).toEqual({ seen: { pending: true, aria: "true" }, afterClick: 1 });
});
