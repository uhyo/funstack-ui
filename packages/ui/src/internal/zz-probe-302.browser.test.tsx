// Temporary probe (#302, round 2): the element after the pressed text. To be removed.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { user } from "../__tests__/browser-user.js";
import { browserName } from "../__tests__/engine.js";
import { MultiSelect } from "../multi-select/index.js";

const results: string[] = [];
const id = () => {
  const a = document.activeElement as HTMLElement | null;
  return a?.id || a?.getAttribute("data-testid") || a?.tagName || "null";
};

const CASES: Record<string, string> = {
  "span+after": `<button id="b0">before</button><button id="t" style="padding:12px"><span id="c">probe</span></button><button id="b2">after</button>`,
  "span+none": `<button id="b0">before</button><button id="t" style="padding:12px"><span id="c">probe</span></button>`,
  "span+div": `<button id="b0">before</button><button id="t" style="padding:12px"><span id="c">probe</span></button><div>x</div>`,
  "sentinel+after": `<button id="b0">before</button><button id="t" style="padding:12px"><span id="c">probe</span><span hidden></span></button><button id="b2">after</button>`,
  "text-then-span+after": `<button id="b0">before</button><button id="t" style="padding:12px"><span id="c">probe</span><span>!</span></button><button id="b2">after</button>`,
};

describe("probe 302 round 2", () => {
  for (const [name, html] of Object.entries(CASES)) {
    it(name, async () => {
      const host = document.createElement("div");
      host.innerHTML = html;
      document.body.append(host);
      await user.click(host.querySelector("#c")!);
      const before = id();
      await user.tab({ shift: true });
      await new Promise((r) => setTimeout(r, 50));
      results.push(`${name}: ${before} -> ${id()}`);
      host.remove();
    });
  }

  for (const sentinel of [false, true]) {
    it(`MultiSelect sentinel=${sentinel}`, async () => {
      const { unmount } = render(
        <div>
          <button id="b0" type="button">
            before
          </button>
          <MultiSelect.Root>
            <MultiSelect.Label>People</MultiSelect.Label>
            <MultiSelect.Trigger data-testid="surface">
              <MultiSelect.Value placeholder="Choose" data-testid="value" />
              {sentinel && <span hidden />}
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
      await user.click(screen.getByTestId("value"));
      await new Promise((r) => setTimeout(r, 50));
      const open = screen.getByTestId("popup").matches(":popover-open");
      const before = id();
      await user.tab({ shift: true });
      await new Promise((r) => setTimeout(r, 50));
      results.push(
        `ms sentinel=${sentinel}: open=${open} ${before} -> ${id()} openAfter=${screen.getByTestId("popup").matches(":popover-open")}`,
      );
      unmount();
    });
  }

  it("report", () => {
    if (browserName === "webkit") expect(results).toEqual([browserName]);
    else console.log(results.join("\n"));
  });
});
