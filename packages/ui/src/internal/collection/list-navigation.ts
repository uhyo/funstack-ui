// The list shape's navigation function (design/collection.md 17.3 rule 5, 17.7): a pure function
// of the sequence's length, the current position and the move. It takes a sequence, not the
// registry, so that a later data-backed sequence can replace the DOM one (17.8). No directive:
// pure functions (conventions 7.1).
import type { ArrowMove } from "../arrow-keys.js";

/** How many items PageDown / PageUp move (17.7). */
export const PAGE_SIZE = 10;

/** A move along a list: the arrow moves of conventions 3.10 plus a page either way. */
export type ListMove = ArrowMove | "page-next" | "page-prev";

/** The move a key makes in a list, from `resolveArrowKey`'s answer and PageUp / PageDown. */
export function listMoveOf(key: string, arrow: ArrowMove | null): ListMove | null {
  if (arrow !== null) return arrow;
  if (key === "PageDown") return "page-next";
  if (key === "PageUp") return "page-prev";
  return null;
}

/**
 * The index `move` reaches in a list of `length` items from `current` (`-1`: no current item,
 * then "next" goes to the first and "prev" to the last). An arrow stays at an end unless `loop`;
 * a page move is clamped and never wraps. `-1` for an empty list. Every item is in the sequence,
 * disabled ones included (conventions 3.10 rule 3).
 */
export function navigateList(
  length: number,
  current: number,
  move: ListMove,
  loop: boolean,
): number {
  if (length === 0) return -1;
  const last = length - 1;
  switch (move) {
    case "first":
      return 0;
    case "last":
      return last;
    case "next":
      if (current < 0) return 0;
      if (current >= last) return loop ? 0 : last;
      return current + 1;
    case "prev":
      if (current < 0) return last;
      if (current <= 0) return loop ? last : 0;
      return current - 1;
    case "page-next":
      return current < 0 ? Math.min(PAGE_SIZE - 1, last) : Math.min(current + PAGE_SIZE, last);
    case "page-prev":
      return current < 0 ? 0 : Math.max(current - PAGE_SIZE, 0);
  }
}
