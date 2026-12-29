// No directive: a DOM helper with no React (conventions 7.1).
import { afterDispatch } from "./after-dispatch.js";

/** What the user is in the middle of, in one document; see {@link watchUserActivity}. */
export interface UserActivity {
  /**
   * The user is typing in a field that got an `input` and neither a `change` nor a blur since, holds
   * the primary button or a finger down, or holds a key. `owns`: typing and keys in these elements
   * do not count.
   */
  readonly isBusy: (owns: (node: Element) => boolean) => boolean;
  readonly release: () => void;
}

interface Tracker {
  readonly watchers: Set<() => void>;
  readonly isBusy: UserActivity["isBusy"];
  readonly stop: () => void;
}

/**
 * The keys that move the focus between the items of one control (a radio group, a listbox): the user
 * still holds them when the item they were pressed on loses focus.
 */
const MOVE_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);

const trackers = new WeakMap<Document, Tracker>();

/** Keys that are held with another one, or whose `keyup` does not follow the release. */
const MODIFIERS = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock", "Fn"]);

/**
 * Watches what the user does in `doc` until `release()`; `onSettled` is called whenever something
 * they were doing may have ended (conventions 3.3.1 rule 6). The watchers of a document share its
 * listeners, which exist only while there is one. What began before the first watcher is not known.
 *
 * Nothing waits for an event that may never come: a press also ends with `pointercancel` or a move
 * with no button, a held key with a press or when its target loses focus, everything when the window
 * loses focus, and typing ends when the field is not
 * the focused element any more, removed from the document included.
 */
export function watchUserActivity(doc: Document, onSettled: () => void): UserActivity {
  const tracker = trackers.get(doc) ?? createTracker(doc);
  trackers.set(doc, tracker);
  // A function of its own, so that a callback passed twice is two watchers.
  const watcher = (): void => onSettled();
  tracker.watchers.add(watcher);
  return {
    isBusy: tracker.isBusy,
    release: () => {
      tracker.watchers.delete(watcher);
      if (tracker.watchers.size > 0 || trackers.get(doc) !== tracker) return;
      trackers.delete(doc);
      tracker.stop();
    },
  };
}

function createTracker(doc: Document): Tracker {
  const watchers = new Set<() => void>();
  const view = doc.defaultView;
  let typing: Element | null = null;
  /**
   * The key held last. Its `keyup` may be lost, or have another `code` (an IME): it also ends with
   * the next key, the next press and when its target loses focus.
   */
  let key: {
    readonly code: string;
    readonly target: Element | null;
    readonly moves: boolean;
  } | null = null;
  const pointers = new Set<number>();
  let removal: MutationObserver | null = null;

  const notify = (): void => {
    for (const watcher of [...watchers]) watcher();
  };
  const endTyping = (): void => {
    typing = null;
    removal?.disconnect();
    removal = null;
  };
  /** While somebody waits for the typing to end: removing a focused field may fire no event. */
  const watchRemoval = (): void => {
    if (removal !== null || typing === null) return;
    removal = new MutationObserver(() => {
      if (typing !== null && hasFocus(typing)) return;
      endTyping();
      notify();
    });
    removal.observe(doc, { childList: true, subtree: true });
    const root = typing.getRootNode();
    if (root !== doc) removal.observe(root, { childList: true, subtree: true });
  };
  const releasePointer = (event: PointerEvent): void => {
    if (pointers.delete(event.pointerId)) afterDispatch(event, notify);
  };
  /** A pointer whose release was not delivered (after a native drag, a context menu). */
  const releaseIfUp = (event: PointerEvent): void => {
    if (event.buttons === 0) releasePointer(event);
  };

  // Capture on the window, before any handler can stop the event.
  const captured: { readonly [K in keyof WindowEventMap]?: (event: WindowEventMap[K]) => void } = {
    input: (event) => {
      const target = targetOf(event);
      if (target === typing) return;
      endTyping();
      typing = target;
    },
    change: (event) => {
      if (targetOf(event) === typing) endTyping();
      afterDispatch(event, notify);
    },
    focusout: (event) => {
      const from = targetOf(event);
      if (from === typing) endTyping();
      if (key !== null && from === key.target) {
        const to = event.relatedTarget;
        key = key.moves && to instanceof Element ? { ...key, target: to } : null;
      }
      afterDispatch(event, notify);
    },
    pointerdown: (event) => {
      key = null;
      if (event.button === 0) pointers.add(event.pointerId);
    },
    pointermove: releaseIfUp,
    lostpointercapture: releaseIfUp,
    pointerup: releasePointer,
    pointercancel: releasePointer,
    keydown: (event) => {
      if (MODIFIERS.has(event.key)) return;
      key = { code: event.code, target: targetOf(event), moves: MOVE_KEYS.has(event.key) };
    },
    keyup: (event) => {
      // macOS sends no `keyup` for a key released while Cmd is down.
      if (key === null || (event.code !== key.code && event.key !== "Meta")) return;
      key = null;
      afterDispatch(event, notify);
    },
    blur: (event) => {
      // Not an element's own blur, which the capture phase shows too.
      if (targetOf(event) !== null) return;
      endTyping();
      key = null;
      pointers.clear();
      afterDispatch(event, notify);
    },
  };
  // After every handler of the release, but before the `click` that follows it in the same task and
  // that may unmount the watcher.
  const beforeClick = (): void => queueMicrotask(notify);

  const listeners = Object.entries(captured) as [string, EventListener][];
  for (const [type, listener] of listeners) view?.addEventListener(type, listener, true);
  view?.addEventListener("pointerup", beforeClick);
  return {
    watchers,
    isBusy: (owns) => {
      if (pointers.size > 0) return true;
      if (key !== null && !(key.target !== null && owns(key.target))) return true;
      if (typing === null || !hasFocus(typing) || owns(typing)) return false;
      watchRemoval();
      return true;
    },
    stop: () => {
      endTyping();
      for (const [type, listener] of listeners) view?.removeEventListener(type, listener, true);
      view?.removeEventListener("pointerup", beforeClick);
    },
  };
}

/** The element the event came from, in a shadow tree too. */
function targetOf(event: Event): Element | null {
  const target = event.composedPath()[0] ?? event.target;
  return target instanceof Element ? target : null;
}

function hasFocus(element: Element): boolean {
  return (
    element.isConnected &&
    (element.getRootNode() as Document | ShadowRoot).activeElement === element
  );
}
