// No directive: a DOM helper with no React (conventions 7.1).

/** What the user did last in the running task, and how often they have edited; see {@link watchUserInput}. */
export interface UserInput {
  /**
   * `"press"`: a click, Enter, or a shortcut with Ctrl or Cmd. `"edit"`: any other key, an
   * `input` or a `change`.
   * `null`: nothing in this task (a timer, a promise).
   */
  readonly last: () => "press" | "edit" | null;
  /** Counts the `input` events. */
  readonly edits: () => number;
  readonly release: () => void;
}

/** Watches the clicks, keys and edits in `view`, in the capture phase, until `release()`. */
export function watchUserInput(view: Window): UserInput {
  let last: "press" | "edit" | null = null;
  let edits = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Enter in an `<input>`: the `change` it fires comes before the submission it makes. */
  let enter = false;
  const onEvent = (event: Event): void => {
    const { type } = event;
    if (type === "input") edits++;
    if (type === "keydown" || type === "keypress") {
      const { key, ctrlKey, metaKey, altKey } = event as KeyboardEvent;
      enter = key === "Enter" && event.composedPath()[0] instanceof HTMLInputElement;
      // Ctrl with Alt is AltGr on Windows, which types.
      last = key === "Enter" || ((ctrlKey || metaKey) && !altKey) ? "press" : "edit";
    } else if (type === "click") last = "press";
    else if (type === "input" || !enter) last = "edit";
    clearTimeout(timer);
    // What the browser does after the event is in the same task.
    timer = setTimeout(() => {
      last = null;
      enter = false;
    }, 0);
  };
  const types = ["keydown", "keypress", "click", "input", "change"];
  for (const type of types) view.addEventListener(type, onEvent, true);
  return {
    last: () => last,
    edits: () => edits,
    release: () => {
      clearTimeout(timer);
      for (const type of types) view.removeEventListener(type, onEvent, true);
    },
  };
}
