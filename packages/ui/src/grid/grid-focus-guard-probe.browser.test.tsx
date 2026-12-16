// TEMPORARY probe (#319, grid.md 13): the focus guard of grid.md 6 in plain DOM, all engines.
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

const html = `<button id=before>before</button>
<div id=root><table id=t role=grid tabindex=0>
<thead><tr><th tabindex=-1 id=h0><button id=sort>Name</button></th><th tabindex=-1 id=h1>Role</th></tr></thead>
<tbody>
<tr><td tabindex=-1 id=c00><a href="#a" id=l0>Ann</a></td><td tabindex=-1 id=c01><button id=b0>edit</button></td></tr>
<tr><td tabindex=-1 id=c10><a href="#b" id=l1>Bob</a></td><td tabindex=-1 id=c11><button id=b1>edit</button></td></tr>
</tbody></table><span id=guard tabindex=0></span></div>
<button id=after>after</button>`;

function setup() {
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.append(host);
  const t = document.getElementById("t")!;
  const guard = document.getElementById("guard")!;
  let last = document.getElementById("c00")!;
  const inside = (n: EventTarget | null) => n instanceof Node && (t.contains(n) || n === guard);
  t.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || !(e.target as Element).matches("td,th")) return;
    if (e.shiftKey) {
      t.tabIndex = -1;
      t.focus({ preventScroll: true });
    } else guard.focus({ preventScroll: true });
  });
  t.addEventListener("focusin", (e) => {
    guard.tabIndex = -1;
    if (e.target === t && t.tabIndex === 0) last.focus({ preventScroll: true });
    else if ((e.target as Element).matches("td,th")) last = e.target as HTMLElement;
  });
  guard.addEventListener("focus", (e) => {
    if (!inside(e.relatedTarget)) last.focus({ preventScroll: true });
  });
  const out = (e: FocusEvent) => {
    if (!inside(e.relatedTarget)) {
      guard.tabIndex = 0;
      t.tabIndex = 0;
    }
  };
  t.addEventListener("focusout", out);
  guard.addEventListener("focusout", out);
  return () => host.remove();
}

let cleanup: (() => void) | undefined;
afterEach(() => cleanup?.());

const id = () => document.activeElement?.id;

describe("focus guard probe (#319)", () => {
  it("Tab from a cell leaves the grid", async () => {
    cleanup = setup();
    document.getElementById("c00")!.focus();
    await userEvent.keyboard("{Tab}");
    expect(id()).toBe("after");
  });
  it("Shift+Tab from a cell leaves the grid", async () => {
    cleanup = setup();
    document.getElementById("c10")!.focus();
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(id()).toBe("before");
  });
  it("Tab into the grid lands on the entry cell", async () => {
    cleanup = setup();
    document.getElementById("before")!.focus();
    await userEvent.keyboard("{Tab}");
    expect(id()).toBe("c00");
  });
  it("Shift+Tab into the grid through the guard lands on the entry cell", async () => {
    cleanup = setup();
    document.getElementById("c11")!.focus();
    document.getElementById("after")!.focus();
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(id()).toBe("c11");
  });
  it("Shift+Tab into the grid after a click on the after button", async () => {
    cleanup = setup();
    document.getElementById("c01")!.focus();
    await userEvent.click(document.getElementById("after")!);
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(id()).toBe("c01");
  });
  it("round trip: Tab out, Shift+Tab back, Shift+Tab out, Tab back", async () => {
    cleanup = setup();
    document.getElementById("c10")!.focus();
    await userEvent.keyboard("{Tab}");
    expect(id()).toBe("after");
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(id()).toBe("c10");
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(id()).toBe("before");
    await userEvent.keyboard("{Tab}");
    expect(id()).toBe("c10");
  });
});
