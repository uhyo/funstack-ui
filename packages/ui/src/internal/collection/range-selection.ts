// The range gestures of a multiple selection (design/collection.md 17.6 rules 5 and 6): the
// anchor, the base, and the patch a range or select-all dispatches. The selection itself is
// `action/use-multiple-selection.ts`, unchanged. No directive: pure functions over plain data
// (conventions 7.1); the Root keeps the anchor in a ref.
import type { SetPatch, ValueSet } from "../value-set.js";

/** An item of the sequence as the range gestures see it. */
export interface RangeItem {
  readonly value: string;
  readonly disabled: boolean;
}

/**
 * The range anchor (17.6 rule 5): the item of the last plain toggle, the selection right after
 * it (`base`), and the values the last range gesture from this anchor covered (`range`), so that
 * moving back towards the anchor removes what left the range.
 */
export interface RangeAnchor {
  readonly value: string;
  readonly base: ValueSet;
  readonly range: ReadonlySet<string>;
}

/** The anchor a plain toggle of `value` leaves, with `selection` the selection after it. */
export function anchorAt(value: string, selection: ValueSet): RangeAnchor {
  return { value, base: selection, range: new Set() };
}

/**
 * A range gesture from the anchor to `target` (Shift+arrow, Shift+click, Shift+Space). With no
 * anchor, or one whose item is not in the sequence any more, the anchor is `focused` (the item
 * that has focus when the gesture starts) and the base is `current`. Returns the patch to
 * dispatch (empty sides when nothing changes) and the anchor to keep: same item, same base, the
 * new range.
 *
 * The range is the **enabled** items from the anchor to the target, inclusive, in sequence order
 * (rule 6). `added`: the range's items not in `current`, in sequence order. `removed`: the items
 * of the previous range that left it, are not in the base, and are in `current`.
 */
export function rangeGesture(
  sequence: readonly RangeItem[],
  anchor: RangeAnchor | null,
  focused: string | null,
  target: string,
  current: ValueSet,
): { readonly patch: SetPatch; readonly anchor: RangeAnchor } | null {
  const indexOf = (value: string | null) =>
    value === null ? -1 : sequence.findIndex((item) => item.value === value);
  let from = anchor === null ? -1 : indexOf(anchor.value);
  let resolved = anchor;
  if (from < 0) {
    from = indexOf(focused);
    if (from < 0) from = indexOf(target);
    if (from < 0) return null;
    resolved = anchorAt(sequence[from]!.value, current);
  }
  const to = indexOf(target);
  if (to < 0 || resolved === null) return null;
  const [lo, hi] = from <= to ? [from, to] : [to, from];
  const range = new Set<string>();
  for (let i = lo; i <= hi; i++) {
    const item = sequence[i]!;
    if (!item.disabled) range.add(item.value);
  }
  const added = [...range].filter((v) => !current.has(v));
  const removed = [...resolved.range].filter(
    (v) => !range.has(v) && !resolved.base.has(v) && current.has(v),
  );
  return {
    patch: { added, removed },
    anchor: { value: resolved.value, base: resolved.base, range },
  };
}

/**
 * Ctrl+A / Meta+A (17.6 rule 5): every enabled item of the sequence is selected, in sequence
 * order; when all of them already are, all of them are deselected. A selected disabled item
 * stays (rule 6).
 */
export function selectAllPatch(sequence: readonly RangeItem[], current: ValueSet): SetPatch {
  const enabled = sequence.filter((item) => !item.disabled).map((item) => item.value);
  const missing = enabled.filter((v) => !current.has(v));
  return missing.length > 0 ? { added: missing, removed: [] } : { added: [], removed: enabled };
}
