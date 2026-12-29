// proto/329b item 6: a Button that disables itself while focused.
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Button } from "./button/index.js";

it("329b item 6: focus stays on a Button that disables itself, and it is disabled natively after focus left", async () => {
  let release!: () => void;
  function App() {
    const [saving, setSaving] = useState(false);
    return (
      <>
        <Button
          disabled={saving}
          action={async () => {
            // Outside the action's transition: an ordinary update (item 2).
            setTimeout(() => setSaving(true), 0);
            await new Promise<void>((r) => (release = r));
            setSaving(false);
          }}
        >
          Save
        </Button>
        <button>other</button>
      </>
    );
  }
  render(<App />);
  const save = screen.getByRole("button", { name: "Save" });
  await userEvent.click(save);
  await expect.poll(() => save.hasAttribute("data-disabled")).toBe(true);
  await new Promise((r) => setTimeout(r, 100));
  const during = {
    active: document.activeElement === save,
    native: (save as HTMLButtonElement).disabled,
    aria: save.getAttribute("aria-disabled"),
  };
  await userEvent.tab();
  await new Promise((r) => setTimeout(r, 50));
  const after = { native: (save as HTMLButtonElement).disabled, active: document.activeElement?.textContent };
  release();
  expect({ during, after }).toEqual({
    during: { active: true, native: false, aria: "true" },
    after: { native: true, active: "other" },
  });
});
