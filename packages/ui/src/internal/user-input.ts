// No directive: a DOM helper with no React (conventions 7.1).

/** What the user did last in the running task, and how often they have edited; see {@link watchUserInput}. */
export interface UserInput {
  /**
   * `"press"`: a click, or a key that has edited nothing. `"edit"`: an `input` or `change`.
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
      const target = event.composedPath()[0];
      enter = (event as KeyboardEvent).key === "Enter" && target instanceof HTMLInputElement;
    }
    if (type === "input" || (type === "change" && !enter)) last = "edit";
    else if (type !== "change") last = "press";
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
