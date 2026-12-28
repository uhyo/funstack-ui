// No directive: no client-only API, so directive-free modules (`call-urgent-handler.ts`) import
// it too (conventions 7.1). `useConnected` lives in `use-connected.ts`.

/**
 * Passes an error nobody else handles to the global `reportError`: a window `error` event, seen by
 * monitoring tools and by test runners, while the UI stays up. `console.error` where there is no
 * `reportError`. Used for a failed action without an `ActionErrorProvider`, for what an `onError`
 * throws once the owner is gone and for the rejection of a promise it returns (conventions
 * 2.4.3), and for an `on*` handler's throw or rejection (`callUrgentHandler`, 2.1).
 */
export function reportDropped(error: unknown): void {
  if (typeof reportError === "function") reportError(error);
  else console.error(error);
}
