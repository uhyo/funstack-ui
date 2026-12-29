// proto/329b item 4: an async onOpenChange and Escape.
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Popover } from "./popover/index.js";

it("329b item 4: the popup does not come back while an async onOpenChange answers", async () => {
  function App() {
    const [open, setOpen] = useState(true);
    return (
      <Popover.Root
        open={open}
        onOpenChange={async (next) => {
          await new Promise((r) => setTimeout(r, 300));
          setOpen(next);
        }}
      >
        <Popover.Trigger>t</Popover.Trigger>
        <Popover.Popup data-testid="p" aria-label="p">
          content
        </Popover.Popup>
      </Popover.Root>
    );
  }
  render(<App />);
  const popup = screen.getByTestId("p");
  await expect.poll(() => popup.matches(":popover-open")).toBe(true);
  await userEvent.keyboard("{Escape}");
  const seen: boolean[] = [];
  const end = performance.now() + 500;
  while (performance.now() < end) {
    seen.push(document.querySelector("[data-testid=p]")?.matches(":popover-open") ?? false);
    await new Promise((r) => requestAnimationFrame(r));
  }
  expect(seen.filter(Boolean).length).toBe(0);
});
