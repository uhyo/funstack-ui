// Temporary probe (#296): WebKit Shift+Tab from a popover invoker with its popover open.
import { describe, expect, it } from "vitest";
import { user } from "../__tests__/browser-user.js";

const results: string[] = [];

describe("probe", () => {
  for (const popupTabIndex of [null, "-1"]) {
    for (const listTabIndex of [null, "-1"]) {
      for (const scroll of [false, true]) {
        it(`popup tabindex=${popupTabIndex} list tabindex=${listTabIndex} scroll=${scroll}`, async () => {
          const host = document.createElement("div");
          host.innerHTML = `<button id="b1">before</button><button id="inv" popovertarget="pp">inv</button><div id="pp" popover="auto" style="margin:0;inset:auto"><div id="ll" role="listbox" style="${scroll ? "max-height:50px;overflow:auto" : ""}">${Array.from({ length: 20 }, (_, i) => `<div role="option">o${i}</div>`).join("")}</div></div><button id="b2">after</button>`;
          document.body.append(host);
          const pp = host.querySelector<HTMLElement>("#pp")!;
          if (popupTabIndex !== null) pp.setAttribute("tabindex", popupTabIndex);
          if (listTabIndex !== null) host.querySelector("#ll")!.setAttribute("tabindex", listTabIndex);
          pp.showPopover({ source: host.querySelector("#inv")! } as ShowPopoverOptions);
          host.querySelector<HTMLElement>("#inv")!.focus();
          await user.tab({ shift: true });
          const back = document.activeElement?.id;
          host.querySelector<HTMLElement>("#inv")!.focus();
          await user.tab();
          const fwd = document.activeElement?.id;
          results.push(`p=${popupTabIndex} l=${listTabIndex} scroll=${scroll}: shift-tab->${back} tab->${fwd}`);
          host.remove();
        });
      }
    }
  }
  it("zz", () => expect(results).toEqual([]));
});
