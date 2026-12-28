import { afterEach, describe, expect, it } from "vitest";
import { isFromPopup } from "./popup-boundary.js";

afterEach(() => {
  document.body.replaceChildren();
});

function html(markup: string): (id: string) => HTMLElement {
  document.body.innerHTML = markup;
  return (id) => document.getElementById(id)!;
}

describe("isFromPopup (collection.md 17.12)", () => {
  it("is false for the owner itself, its plain content and no target", () => {
    const at = html(`<div id="owner"><b id="b"></b></div>`);
    expect(isFromPopup(at("owner"), at("owner"))).toBe(false);
    expect(isFromPopup(at("owner"), at("b"))).toBe(false);
    expect(isFromPopup(at("owner"), null)).toBe(false);
    expect(isFromPopup(at("owner"), document)).toBe(false);
  });

  it.each([
    ["popover", `<div id="popup" popover="auto">`, "</div>"],
    ["manual popover", `<div id="popup" popover="manual">`, "</div>"],
    ["dialog", `<dialog id="popup">`, "</dialog>"],
  ])("is true for a %s inside the owner, and its content", (_name, open, close) => {
    const at = html(`<div id="owner"><p>${open}<b id="b"></b>${close}</p></div>`);
    expect(isFromPopup(at("owner"), at("popup"))).toBe(true);
    expect(isFromPopup(at("owner"), at("b"))).toBe(true);
  });

  it("is false when the popup is around the owner, or is the owner", () => {
    const at = html(
      `<dialog><div id="popup" popover><i id="owner"><b id="b"></b></i></div></dialog>`,
    );
    expect(isFromPopup(at("owner"), at("b"))).toBe(false);
    expect(isFromPopup(at("popup"), at("b"))).toBe(false);
  });

  it("is true for a target outside the owner (a portal)", () => {
    const at = html(`<div id="owner"></div><b id="b"></b>`);
    expect(isFromPopup(at("owner"), at("b"))).toBe(true);
  });
});
