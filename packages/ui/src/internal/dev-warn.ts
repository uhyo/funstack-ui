// No "use client": usable during the render of a directive-free part that may run as a Server
// Component, where an effect (`useDevWarning`) never runs (design/components/progress.md 8.1,
// implementation note 14.3).

const isDev = process.env.NODE_ENV !== "production";

const seen = new Set<string>();

/**
 * Logs `message` through `console.error` once per `key` in development: misuse that breaks
 * behaviour or accessibility (conventions 9.5; advice goes through `adviseOnce`). Called during
 * render, so a discarded render may warn; keys name the part and the condition (a Server
 * Component has no element identity to key on).
 */
export function warnOnce(key: string, message: string): void {
  if (!isDev || seen.has(key)) return;
  seen.add(key);
  console.error(message);
}

/** `warnOnce` for advice (conventions 9.5): logs through `console.warn`. Shares its keys. */
export function adviseOnce(key: string, message: string): void {
  if (!isDev || seen.has(key)) return;
  seen.add(key);
  console.warn(message);
}

/**
 * `warnOnce` for a note about what the library did, where nothing is wrong (conventions 2.3.1, the
 * event path): logs through `console.info`. Shares its keys.
 */
export function noteOnce(key: string, message: string): void {
  if (!isDev || seen.has(key)) return;
  seen.add(key);
  console.info(message);
}

/** Tests only: forget every key, so the next `warnOnce` warns again. */
export function resetWarnOnce(): void {
  seen.clear();
}
