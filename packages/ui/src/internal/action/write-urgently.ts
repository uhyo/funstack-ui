// No directive: a scheduling helper with no React (conventions 7.1).

/**
 * Runs `write` (plain `setState` calls) so that its updates are urgent wherever the caller is.
 *
 * In the synchronous part of an action React makes every `setState` a transition update and holds
 * it until the action has ended. An app that calls `hidePopover()` there runs the closing
 * `beforetoggle`, and with it the library's listener, inside that scope (#380). The scope cannot
 * be detected, and it is over in a microtask: `write` runs again there, unless `done()` says that a
 * commit has the updates by then (they were urgent) or that something newer has replaced them.
 * Before the `toggle` of the hide, which is a task.
 */
export function writeUrgently(write: () => void, done: () => boolean): void {
  write();
  queueMicrotask(() => {
    if (!done()) write();
  });
}
