import { afterEach, describe, expect, it } from "vitest";
import { isInPopup, popupSource, textOutsidePopups } from "./popup-boundary.js";

afterEach(() => {
  document.body.replaceChildren();
});

function html(markup: string): (id: string) => HTMLElement {
  document.body.innerHTML = markup;
  return (id) => document.getElementById(id)!;
}

/** What `popupSource` says at the window for an event dispatched at `target`. */
function sourceOf(owner: Element, target: Element, before?: () => void) {
  let source: ReturnType<typeof popupSource> | undefined;
  if (before !== undefined) target.addEventListener("click", before, { once: true });
  window.addEventListener("click", (event) => void (source = popupSource(owner, event)), {
    once: true,
  });
  target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  return source;
}

describe("popupSource (collection.md 17.12)", () => {
  it("is null for the owner itself and its plain content", () => {
    const at = html(`<div id="owner"><b id="b"></b></div>`);
    expect(sourceOf(at("owner"), at("owner"))).toBeNull();
    expect(sourceOf(at("owner"), at("b"))).toBeNull();
  });

  it.each([
    ["popover", `<div id="popup" popover="auto">`, "</div>"],
    ["manual popover", `<div id="popup" popover="manual">`, "</div>"],
    ["dialog", `<dialog id="popup">`, "</dialog>"],
  ])("is inside for a %s inside the owner, and its content", (_name, open, close) => {
    const at = html(`<div id="owner"><p>${open}<b id="b"></b>${close}</p></div>`);
    expect(sourceOf(at("owner"), at("popup"))).toBe("inside");
    expect(sourceOf(at("owner"), at("b"))).toBe("inside");
    expect(isInPopup(at("owner"), at("b"))).toBe(true);
  });

  it("is null when the popup is around the owner, or is the owner", () => {
    const at = html(
      `<dialog><div id="popup" popover><i id="owner"><b id="b"></b></i></div></dialog>`,
    );
    expect(sourceOf(at("owner"), at("b"))).toBeNull();
    expect(sourceOf(at("popup"), at("b"))).toBeNull();
    expect(isInPopup(at("owner"), at("b"))).toBe(false);
    expect(isInPopup(at("popup"), at("b"))).toBe(false);
  });

  it("is portalled for an event that did not pass the owner", () => {
    const at = html(`<div id="owner"></div><b id="b"></b>`);
    expect(sourceOf(at("owner"), at("b"))).toBe("portalled");
  });

  it("goes by the path of the dispatch when a handler removed the target", () => {
    const at = html(`<div id="owner"><b id="b"></b><p popover><b id="c"></b></p></div>`);
    const [owner, b, c] = [at("owner"), at("b"), at("c")];
    expect(sourceOf(owner, b, () => b.remove())).toBeNull();
    expect(sourceOf(owner, c, () => c.remove())).toBe("inside");
  });
});

it("textOutsidePopups leaves out the popups inside, not the element itself", () => {
  const at = html(`<div id="a" popover>a <i>b<dialog>no</dialog></i><s popover>no</s> c</div>`);
  expect(textOutsidePopups(at("a"))).toBe("a b c");
});
