// No directive: a DOM helper with no React (conventions 7.1).

/** One press on a document (design/components/field-form.md 2.4.1). */
export interface Press {
  /**
   * Called once at its end. `late`: in a task of its own, one task after the release; otherwise
   * inside the event (or the commit) that ended it.
   */
  readonly ends: Set<(late: boolean) => void>;
  /** The pointer that is down; `null` after its release, and for a `mousedown` without one. */
  pointer: number | null;
  /** The end, one task after the release. */
  timer: ReturnType<typeof setTimeout> | undefined;
}

interface Watch {
  count: number;
  press: Press | null;
  readonly stop: () => void;
}
const watches = new WeakMap<Document, Watch>();

/** The press that is on in `doc`, if any part watches it. */
export function currentPress(doc: Document): Press | null {
  return watches.get(doc)?.press ?? null;
}

/**
 * Ends the press now. `released`: only one whose pointer is up already, so its `click` has found its
 * target.
 */
export function endPress(doc: Document, released = false): void {
  const press = currentPress(doc);
  if (press !== null && (!released || press.timer !== undefined)) end(doc, false);
}

function end(doc: Document, late: boolean): void {
  const watch = watches.get(doc);
  const press = watch?.press;
  if (watch === undefined || press == null) return;
  clearTimeout(press.timer);
  watch.press = null;
  for (const callback of press.ends) callback(late);
}

/**
 * Keeps track of the presses on `doc`, from a `pointerdown` or `mousedown` until one task after the
 * release. Both pairs: on a touch tap the focus moves in the `mousedown`, after the `pointerup`.
 */
export function watchPresses(doc: Document): () => void {
  const known = watches.get(doc);
  if (known !== undefined) {
    known.count++;
    return known.stop;
  }
  const watch: Watch = {
    count: 1,
    press: null,
    stop: () => {
      if (--watch.count > 0) return;
      for (const [type, listener] of listeners) doc.removeEventListener(type, listener, true);
      win?.removeEventListener("blur", now);
      end(doc, false);
      watches.delete(doc);
    },
  };
  watches.set(doc, watch);

  const down = (event: MouseEvent): void => {
    watch.press ??= { ends: new Set(), pointer: null, timer: undefined };
    clearTimeout(watch.press.timer);
    watch.press.timer = undefined;
    if (event.type === "pointerdown") watch.press.pointer = (event as PointerEvent).pointerId;
  };
  const up = (): void => {
    if (watch.press === null) return;
    watch.press.pointer = null;
    clearTimeout(watch.press.timer);
    // The `click` follows the release in the same task.
    watch.press.timer = setTimeout(() => end(doc, true), 0);
  };
  const now = (): void => end(doc, false);
  // A release that never reached the page.
  const move = (event: PointerEvent): void => {
    const press = watch.press;
    if (press === null || press.timer !== undefined || event.buttons !== 0) return;
    if (press.pointer === null || press.pointer === event.pointerId) now();
  };
  const win = doc.defaultView;
  const listeners = [
    ["pointerdown", down],
    ["mousedown", down],
    ["pointerup", up],
    ["mouseup", up],
    ["pointercancel", up],
    ["pointermove", move],
    ["keydown", now],
    ["visibilitychange", now],
  ] as [string, (event: Event) => void][];
  for (const [type, listener] of listeners) doc.addEventListener(type, listener, true);
  win?.addEventListener("blur", now);
  return watch.stop;
}
