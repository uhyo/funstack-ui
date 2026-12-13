import { describe, expect, it } from "vitest";
import { PAGE_SIZE, listMoveOf, navigateList } from "./list-navigation.js";

describe("navigateList (collection.md 17.3 rule 5, 17.7)", () => {
  it("an empty list has no target", () => {
    expect(navigateList(0, -1, "next", false)).toBe(-1);
    expect(navigateList(0, -1, "first", true)).toBe(-1);
  });

  it("from no current item, next goes to the first and prev to the last", () => {
    expect(navigateList(5, -1, "next", false)).toBe(0);
    expect(navigateList(5, -1, "prev", false)).toBe(4);
  });

  it("arrows stop at the ends without loop and wrap with it", () => {
    expect(navigateList(5, 4, "next", false)).toBe(4);
    expect(navigateList(5, 0, "prev", false)).toBe(0);
    expect(navigateList(5, 4, "next", true)).toBe(0);
    expect(navigateList(5, 0, "prev", true)).toBe(4);
    expect(navigateList(5, 2, "next", false)).toBe(3);
  });

  it("first / last", () => {
    expect(navigateList(5, 2, "first", false)).toBe(0);
    expect(navigateList(5, 2, "last", false)).toBe(4);
  });

  it("a page moves PAGE_SIZE items, clamped, never wrapping", () => {
    expect(PAGE_SIZE).toBe(10);
    expect(navigateList(30, 3, "page-next", true)).toBe(13);
    expect(navigateList(30, 25, "page-next", true)).toBe(29);
    expect(navigateList(30, 13, "page-prev", true)).toBe(3);
    expect(navigateList(30, 4, "page-prev", true)).toBe(0);
  });

  it("from no current item, a page starts before the first item or after the last", () => {
    expect(navigateList(30, -1, "page-next", false)).toBe(9);
    expect(navigateList(30, -1, "page-prev", false)).toBe(20);
    expect(navigateList(5, -1, "page-next", false)).toBe(4);
    expect(navigateList(5, -1, "page-prev", false)).toBe(0);
  });
});

describe("listMoveOf", () => {
  it("passes an arrow move through and maps PageDown / PageUp", () => {
    expect(listMoveOf("ArrowDown", "next")).toBe("next");
    expect(listMoveOf("PageDown", null)).toBe("page-next");
    expect(listMoveOf("PageUp", null)).toBe("page-prev");
    expect(listMoveOf("a", null)).toBeNull();
  });
});
