// Temporary probe for #242 (not committed): does a submenu's open (fsui-menu-open) cross-fade
// the parent Popup that has a string `transition`?
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { server } from "vitest/browser";
import { Menu } from "../menu/index.js";
import {
  addStyle,
  leaveActEnvironment,
  spyViewTransitions,
  viewTransitionFinished,
} from "../__tests__/browser-helpers.js";

const lines: string[] = [];

function pseudo(): string[] {
  return [
    ...new Set(
      document
        .getAnimations()
        .map((a) => (a.effect as KeyframeEffect | null)?.pseudoElement ?? "")
        .filter((n) => n.startsWith("::view-transition-")),
    ),
  ].sort();
}

const popupStyle = { margin: 0, inset: "auto", padding: 4, border: "1px solid", width: 160 };

function Tree({ sub }: { sub: "none" | "fade" | undefined }) {
  return (
    <div style={{ padding: 40 }}>
      <Menu.Root>
        <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
        <Menu.Popup data-testid="popup" style={popupStyle} transition="fade">
          <Menu.Item data-testid="rename">Rename</Menu.Item>
          <Menu.Root>
            <Menu.SubmenuTrigger data-testid="move">Move to</Menu.SubmenuTrigger>
            <Menu.Popup data-testid="subpopup" style={popupStyle} transition={sub}>
              <Menu.Item data-testid="inbox">Inbox</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menu.Popup>
      </Menu.Root>
    </div>
  );
}

for (const sub of [undefined, "none", "fade"] as const) {
  for (const how of ["click", "keyboard"] as const) {
    it(`sub=${sub} ${how}`, async () => {
      leaveActEnvironment();
      addStyle(`
        ::view-transition-old(.fade) { animation: 120ms both vt-out; }
        ::view-transition-new(.fade) { animation: 120ms both vt-in; }
        @keyframes vt-out { to { opacity: 0; } }
        @keyframes vt-in { from { opacity: 0; } }
      `);
      const vt = spyViewTransitions();
      try {
        render(<Tree sub={sub} />);
        screen.getByTestId("trigger").click();
        await expect.poll(() => screen.getByTestId("popup").matches(":popover-open")).toBe(true);
        await viewTransitionFinished();
        const before = vt.calls();
        const anims: string[][] = [];
        if (how === "click") {
          screen.getByTestId("move").click();
        } else {
          screen.getByTestId("move").focus();
          screen
            .getByTestId("move")
            .dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
        }
        await expect
          .poll(() => screen.queryByTestId("subpopup")?.matches(":popover-open") ?? false)
          .toBe(true);
        for (const t of vt.transitions.slice(before)) {
          await t.ready.catch(() => {});
          anims.push(pseudo());
          await t.finished.catch(() => {});
        }
        lines.push(
          `[${server.browser}] sub=${sub} ${how}: open calls=${before} submenu calls=${vt.calls() - before} anims=${JSON.stringify(anims)}`,
        );
      } finally {
        vt.restore();
      }
    });
  }
}

it("report", () => {
  expect(lines).toEqual([]);
});
