// Guard rows for issue #237: axe after a Playwright accessible-name lookup, with popups open.
//
// Firefox (Playwright's builds 1555 and 1572 included) crashes the content process when an ARIA
// element reflection property (`ariaLabelledByElements` and the other `*Elements` arrays) of one
// element is read from two JS worlds: the page and an Xray sandbox (Playwright's utility world, a
// WebExtension content script). Mozilla bug 2090055, fixed for Firefox 163; Playwright's Firefox
// builds from 1584 on (Playwright 1.66: Firefox 162.0, build 1586) no longer crash. Playwright 1.65
// and later read `ariaLabelledByElements` in the utility world whenever they compute an accessible
// name (`getByRole` with a name, `toHaveAccessibleName`, aria snapshots); axe-core then reads it in
// the page (`button-name` and the other name rules). Playwright 1.64 did not read it; on 1.65.1
// with Firefox these rows crashed the tester (memo/developer/firefox-axe-crash-237.md). They stay
// as guards: they fail if a Playwright bump brings back a Firefox build with the bug. The library
// only renders `aria-labelledby`; it never touches the reflection properties.
//
// The lookups below go through `page.getByRole(..., { name })` from `vitest/browser` on purpose:
// the provider resolves them with Playwright's `internal:role` selector in the utility world.
import { render } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Combobox } from "../combobox/index.js";
import { Tooltip } from "../tooltip/index.js";
import { flushFor } from "./browser-helpers.js";

async function axeViolations(): Promise<string[]> {
  // `region` (best practice: page content inside landmarks) is about the test page.
  const result = await axe.run(document.body, {
    resultTypes: ["violations"],
    rules: { region: { enabled: false } },
  });
  return result.violations.map((v) => v.id);
}

describe("axe after a Playwright accessible-name lookup (#237)", () => {
  it("Tooltip provides='name' open: the Trigger found by its name, then axe", async () => {
    render(
      <div style={{ padding: 80 }}>
        <Tooltip.Root delay={0} provides="name">
          <Tooltip.Trigger data-testid="trigger">?</Tooltip.Trigger>
          <Tooltip.Popup data-testid="popup">Help</Tooltip.Popup>
        </Tooltip.Root>
      </div>,
    );
    await userEvent.hover(page.getByTestId("trigger"));
    await expect
      .poll(() => page.getByTestId("popup").element().matches(":popover-open"))
      .toBe(true);
    // Playwright computes the Trigger's name in its utility world (it reads
    // `ariaLabelledByElements` there).
    await userEvent.hover(page.getByRole("button", { name: "Help" }));
    const trigger = page.getByTestId("trigger").element();
    // The page-world read axe makes (`getIdrefsValue`), on the element Playwright just named.
    expect(trigger.ariaLabelledByElements?.map((el) => el.textContent)).toEqual(["Help"]);
    expect(await axeViolations()).toEqual([]);
  });

  it("Combobox listbox open: the listbox found by its name, then axe", async () => {
    render(
      <Combobox.Root>
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Input />
        <Combobox.Popup data-testid="popup">
          <Combobox.List>
            <Combobox.Option value="jp">Japan</Combobox.Option>
            <Combobox.Option value="jm">Jamaica</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>,
    );
    await userEvent.fill(page.getByRole("combobox", { name: "Country" }), "ja");
    await expect
      .poll(() => page.getByTestId("popup").element().matches(":popover-open"))
      .toBe(true);
    await flushFor();
    // The listbox is named by the Label through `aria-labelledby`; Playwright computes that name
    // in its utility world.
    await userEvent.hover(page.getByRole("listbox", { name: "Country" }));
    const listbox = page.getByRole("listbox").element();
    expect(listbox.ariaLabelledByElements?.map((el) => el.textContent)).toEqual(["Country"]);
    expect(await axeViolations()).toEqual([]);
  });
});
