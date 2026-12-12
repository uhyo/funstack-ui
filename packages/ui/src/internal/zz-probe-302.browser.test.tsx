// Temporary probe (#302): what keeps WebKit's Shift+Tab on a clicked button. To be removed.
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { user } from "../__tests__/browser-user.js";
import { browserName } from "../__tests__/engine.js";
import { MultiSelect } from "../multi-select/index.js";

const results: string[] = [];
const id = () => {
  const a = document.activeElement as HTMLElement | null;
  return a?.id || a?.getAttribute("data-testid") || a?.tagName || "null";
};
const PAD = { padding: 12 } as const;

function plain(html: string) {
  const host = document.createElement("div");
  host.innerHTML = `<button id="b0">before</button>${html}<button id="after">after</button>`;
  document.body.append(host);
  return host;
}

describe("probe 302", () => {
  it("plain: click on text, Shift+Tab", async () => {
    const host = plain(`<button id="t" style="padding:12px">Text label</button>`);
    await user.click(host.querySelector("#t")!);
    const before = id();
    await user.tab({ shift: true });
    results.push(`plain-text: ${before} -> ${id()}`);
    host.remove();
  });
  it("plain: click on span, Shift+Tab", async () => {
    const host = plain(`<button id="t" style="padding:12px"><span>Span label</span></button>`);
    await user.click(host.querySelector("span")!);
    const before = id();
    await user.tab({ shift: true });
    results.push(`plain-span: ${before} -> ${id()}`);
    host.remove();
  });
  it("plain: click on padding, Shift+Tab", async () => {
    const host = plain(`<button id="t" style="padding:12px"><span>Span label</span></button>`);
    await user.click(host.querySelector("#t")!, { position: { x: 3, y: 3 } });
    const before = id();
    await user.tab({ shift: true });
    results.push(`plain-padding: ${before} -> ${id()}`);
    host.remove();
  });
  it("plain: click on span, then blur+focus, Shift+Tab", async () => {
    const host = plain(`<button id="t" style="padding:12px"><span>Span label</span></button>`);
    await user.click(host.querySelector("span")!);
    const t = host.querySelector<HTMLElement>("#t")!;
    t.blur();
    t.focus();
    const before = id();
    await user.tab({ shift: true });
    results.push(`plain-refocus: ${before} -> ${id()}`);
    host.remove();
  });
  it("plain: mousedown prevented + focus(), click on span, Shift+Tab", async () => {
    const host = plain(`<button id="t" style="padding:12px"><span>Span label</span></button>`);
    const t = host.querySelector<HTMLElement>("#t")!;
    t.addEventListener("mousedown", (e) => {
      e.preventDefault();
      t.focus();
    });
    await user.click(host.querySelector("span")!);
    const before = id();
    await user.tab({ shift: true });
    results.push(`plain-mousedown-focus: ${before} -> ${id()}`);
    host.remove();
  });
  it("plain: click on span, getSelection().collapse(button), Shift+Tab", async () => {
    const host = plain(`<button id="t" style="padding:12px"><span>Span label</span></button>`);
    await user.click(host.querySelector("span")!);
    getSelection()?.collapse(host.querySelector("#t")!, 0);
    const before = id();
    await user.tab({ shift: true });
    results.push(`plain-selection: ${before} -> ${id()}`);
    host.remove();
  });
  it("plain popover invoker: click on text opens, Shift+Tab", async () => {
    const host = plain(
      `<button id="t" popovertarget="pp" style="padding:12px">Open</button><div id="pp" popover="auto" style="margin:0;inset:auto"><div role="listbox"><div role="option">o</div></div></div>`,
    );
    await user.click(host.querySelector("#t")!);
    const open = host.querySelector("#pp")!.matches(":popover-open");
    const before = id();
    await user.tab({ shift: true });
    results.push(`plain-popover: open=${open} ${before} -> ${id()}`);
    host.remove();
  });

  for (const mode of ["value", "padding", "escape", "focus"] as const) {
    it(`MultiSelect ${mode}`, async () => {
      const { unmount } = render(
        <div>
          <button id="b0" type="button">
            before
          </button>
          <MultiSelect.Root>
            <MultiSelect.Label>People</MultiSelect.Label>
            <MultiSelect.Trigger data-testid="surface" style={PAD}>
              <MultiSelect.Value placeholder="Choose" />
            </MultiSelect.Trigger>
            <MultiSelect.Popup data-testid="popup" style={{ margin: 0, inset: "auto" }}>
              <MultiSelect.List>
                <MultiSelect.Option value="a">A</MultiSelect.Option>
              </MultiSelect.List>
            </MultiSelect.Popup>
          </MultiSelect.Root>
          <button id="after" type="button">
            after
          </button>
        </div>,
      );
      const trigger = screen.getByTestId("surface");
      if (mode === "focus") {
        act(() => trigger.focus());
        await user.keyboard("{ArrowDown}");
      } else if (mode === "padding") {
        await user.click(trigger, { position: { x: 3, y: 3 } });
      } else {
        await user.click(trigger);
      }
      if (mode === "escape") await user.keyboard("{Escape}");
      await new Promise((r) => setTimeout(r, 50));
      const open = screen.getByTestId("popup").matches(":popover-open");
      const before = id();
      await user.tab({ shift: true });
      await new Promise((r) => setTimeout(r, 50));
      results.push(`ms-${mode}: open=${open} ${before} -> ${id()}`);
      unmount();
    });
  }

  it("report", () => {
    if (browserName === "webkit") expect(results).toEqual([browserName]);
    else console.log(results.join("\n"));
  });
});
