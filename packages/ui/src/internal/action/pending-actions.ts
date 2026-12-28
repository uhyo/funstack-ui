// The count of the actions the library awaits (conventions 2.3.1): "would a transition started now
// be held?". React holds every transition while an async action is pending anywhere, and has no way
// to ask. Directive-free, and read and written in events and promise reactions only.

/**
 * Where the count is kept: one number per page, whatever the number of copies of the library
 * (a development server that loads the package twice, a module replaced by hot reloading). The
 * shape never changes: copies of different versions read and write the same object.
 */
const KEY = Symbol.for("@funstack/ui/pending-actions");

type Page = typeof globalThis & { [KEY]?: { count: number } };

/** Counts one pending action until the returned function is called (once; again is a no-op). */
export function countPending(): () => void {
  const page = ((globalThis as Page)[KEY] ??= { count: 0 });
  page.count += 1;
  let counted = true;
  return () => {
    if (!counted) return;
    counted = false;
    page.count -= 1;
  };
}

/** Whether an action the library awaits is pending on this page. */
export function isActionPending(): boolean {
  return ((globalThis as Page)[KEY]?.count ?? 0) > 0;
}

/**
 * Tests only: a fresh count, so that an action a test left pending does not put the next test's
 * dispatches on the event path. Its release then changes the old object.
 */
export function resetPendingActions(): void {
  delete (globalThis as Page)[KEY];
}
