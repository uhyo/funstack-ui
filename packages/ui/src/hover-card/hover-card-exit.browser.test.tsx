// HoverCard's exit-animation rows (the close hold, design/components/popover.md 4.4; the shared
// `describeExitRows` of overlay-browser-suite.tsx; #270). HoverCard does not run
// `describeOverlayInBrowser` (no part close, no Trigger click), but its Popup shares
// `usePopoverPopup` and the close hold with Popover and Combobox. Its own file: hover-card.browser.test.tsx leaves React's act environment
// for every row, and these rows drive the shared helpers inside `act`. The closes are the
// lost-hover close (the library's hide after the pointer left) and Escape with focus inside;
// both are facts the library performs.
import { act, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect } from "vitest";
import { userEvent } from "vitest/browser";
import { settle } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { describeExitRows } from "../__tests__/overlay-browser-suite.js";
import { HoverCard } from "./index.js";

function Harness({ className, inside }: { className?: string; inside?: ReactNode }) {
  return (
    <div style={{ padding: 80, display: "flex", gap: 40, alignItems: "flex-start" }}>
      <button type="button" data-testid="away">
        Away
      </button>
      <HoverCard.Root delay={0} closeDelay={0}>
        <HoverCard.Trigger
          href="#ada"
          data-testid="trigger"
          onClick={(event) => event.preventDefault()}
          style={{ display: "inline-block", width: 100, height: 24 }}
        >
          @ada
        </HoverCard.Trigger>
        <HoverCard.Popup
          data-testid="popup"
          className={className}
          style={{ margin: 0, padding: 8, border: 0, width: 160 }}
        >
          <div data-testid="content">
            Ada Lovelace <button type="button">Follow</button>
          </div>
          {inside}
        </HoverCard.Popup>
      </HoverCard.Root>
    </div>
  );
}

const popup = () => screen.getByTestId("popup");
const isOpen = (element: Element) => element.matches(":popover-open");

afterEach(async () => {
  await userEvent.unhover(document.body);
});

describe("HoverCard (browser, shared exit rows)", () => {
  describeExitRows({
    Harness,
    open: async () => {
      await user.hover(screen.getByTestId("trigger"));
      await settle(() => expect(isOpen(popup())).toBe(true));
    },
    openPseudo: ":popover-open",
    dismissEvent: "toggle",
    isOpen,
    closes: [
      [
        "the lost-hover close",
        () =>
          act(async () => {
            await userEvent.hover(screen.getByTestId("away"));
          }),
      ],
      [
        "Escape with focus inside",
        async () => {
          await act(async () => screen.getByRole("button", { name: "Follow" }).focus());
          await user.keyboard("{Escape}");
        },
      ],
    ],
  });
});
