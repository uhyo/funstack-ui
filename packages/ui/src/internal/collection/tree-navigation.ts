// The tree shape's navigation functions (design/collection.md 17.3 rule 5, 17.5 rule 4): pure
// functions of a sequence whose entries name their parent. They take a sequence, not the
// registry, as the list function does (17.8). No directive: pure functions (conventions 7.1).
import { navigateList } from "./list-navigation.js";
import type { ListMove } from "./list-navigation.js";

/** An entry of a tree's sequence: its value and the value of its parent item (`null`: top level). */
export interface TreeEntry {
  readonly value: string;
  readonly parent: string | null;
}

/** A move in a tree: a list move, or one of the two hierarchy moves. */
export type TreeMove = ListMove | "parent" | "first-child";

/**
 * The index `move` reaches in `sequence` from `current` (`-1`: no current item), `-1` for none.
 * The list moves are `navigateList` over the same sequence. `"parent"` is the entry whose value
 * is the current entry's `parent` (none at the top level); `"first-child"` is the first entry
 * after the current one whose `parent` is the current entry (none when no child is in the
 * sequence). Neither opens nor closes anything: the caller decided from its own open state that
 * the key is a move (design/components/tree.md 5).
 */
export function navigateTree(
  sequence: readonly TreeEntry[],
  current: number,
  move: TreeMove,
  loop: boolean,
): number {
  if (move !== "parent" && move !== "first-child") {
    return navigateList(sequence.length, current, move, loop);
  }
  const entry = current < 0 ? undefined : sequence[current];
  if (entry === undefined) return -1;
  if (move === "parent") {
    if (entry.parent === null) return -1;
    return sequence.findIndex((other) => other.value === entry.parent);
  }
  for (let i = current + 1; i < sequence.length; i++) {
    if (sequence[i]!.parent === entry.value) return i;
  }
  return -1;
}

/**
 * Where focus goes when the entry at `index` of `sequence` leaves while it holds focus (17.5 rule
 * 4), in order of preference: its next siblings (the later entries with the same `parent`), then
 * its previous siblings nearest first, then its parent; then the same from the parent upward (the
 * parent's next siblings, its previous ones, the grandparent, ...). The caller takes the first
 * candidate that survived the commit, else its fallback (the container).
 *
 * A generator, so the caller's first survivor ends the walk: one pass over the sequence per level
 * it climbs, and nothing more once a sibling survived.
 */
export function* treeRemovalCandidates<T extends TreeEntry>(
  sequence: readonly T[],
  index: number,
): Generator<T, void, undefined> {
  let at = index;
  // A guard against a cycle in `parent` (a value registered under its own descendant).
  for (let depth = 0; at >= 0 && depth <= sequence.length; depth++) {
    const entry = sequence[at];
    if (entry === undefined) return;
    const { parent } = entry;
    for (let i = at + 1; i < sequence.length; i++) {
      if (sequence[i]!.parent === parent) yield sequence[i]!;
    }
    for (let i = at - 1; i >= 0; i--) {
      if (sequence[i]!.parent === parent) yield sequence[i]!;
    }
    if (parent === null) return;
    // The parent comes before its children in document order.
    let parentAt = -1;
    for (let i = at - 1; i >= 0; i--) {
      if (sequence[i]!.value === parent) {
        parentAt = i;
        break;
      }
    }
    if (parentAt < 0) return;
    yield sequence[parentAt]!;
    at = parentAt;
  }
}

/**
 * The siblings of the entry at `index`, itself included, in sequence order: the entries with the
 * same `parent` (the `*` key, design/components/tree.md 5).
 */
export function treeSiblings<T extends TreeEntry>(sequence: readonly T[], index: number): T[] {
  const entry = sequence[index];
  if (entry === undefined) return [];
  return sequence.filter((other) => other.parent === entry.parent);
}
