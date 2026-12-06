// Temporary probe (#296): WebKit Shift+Tab from the MultiSelect Trigger.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { user } from "../__tests__/browser-user.js";
import { settle } from "../__tests__/browser-helpers.js";
import { MultiSelect } from "../multi-select/index.js";

const results: string[] = [];

function Tree({ label }: { label: boolean }) {
  return (
    <div>
      <button type="button" id="before">
        Before
      </button>
      {label ? null : null}
      <MultiSelect.Root>
        {label && <MultiSelect.Label>People</MultiSelect.Label>}
        <MultiSelect.Trigger data-testid="surface" aria-label={label ? undefined : "People"}>
          <MultiSelect.Value placeholder="Choose" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="popup" style={{ margin: 0, inset: "auto" }}>
          <MultiSelect.List aria-label="People">
            <MultiSelect.Option value="a">A</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
      <button type="button" id="after">
        After
      </button>
    </div>
  );
}

describe("probe", () => {
  for (const label of [true, false]) {
    for (const strip of [false, true]) {
      for (const opened of [true, false]) {
        it(`label=${label} strip=${strip} opened=${opened}`, async () => {
          render(<Tree label={label} />);
          if (opened) {
            await user.click(screen.getByTestId("surface"));
            await settle(() => expect(screen.getByTestId("popup").matches(":popover-open")).toBe(true));
          } else {
            screen.getByTestId("surface").focus();
          }
          if (strip) {
            for (const el of screen.getByTestId("popup").querySelectorAll("[tabindex]")) el.removeAttribute("tabindex");
            screen.getByTestId("popup").removeAttribute("tabindex");
          }
          const before = document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.id;
          await user.tab({ shift: true });
          const a = document.activeElement;
          results.push(`label=${label} strip=${strip} opened=${opened}: from ${before} -> ${a?.id || a?.getAttribute("data-testid") || a?.tagName}`);
        });
      }
    }
  }
  it("zz", () => expect(results).toEqual([]));
});
