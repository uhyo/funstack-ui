// Selective hydration with a Suspense boundary kept dehydrated (design/collection.md 17.11): the
// server renders the boundary's content, the client hydrates a tree in which that content
// suspends, and the row watches whether React threw the server HTML away for the fallback.
import { vi } from "vitest";
import { act } from "@testing-library/react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { onCleanup } from "./cleanups.js";
import { flushTasks } from "./helpers.js";

export interface LateHydration {
  readonly container: HTMLElement;
  /** Errors React reported as recoverable (a hydration mismatch, a boundary given up). */
  readonly errors: readonly unknown[];
  /** The fallback text appeared in the container at some point since hydration started. */
  readonly sawFallback: () => boolean;
  readonly root: Root;
}

/**
 * Server-renders `server` with `renderToString` into a container appended to `document.body`,
 * then hydrates `client` over it with `hydrateRoot` inside an async `act` and flushes two tasks.
 * Every mutation is watched for `fallbackText` (the Status fallback), so a fallback that showed
 * and went again still counts. Unmounted after the test.
 */
export async function hydrateLate(
  server: ReactNode,
  client: ReactNode,
  { fallbackText = "Loading" }: { readonly fallbackText?: string } = {},
): Promise<LateHydration> {
  const container = document.createElement("div");
  container.innerHTML = renderToString(server);
  if (container.textContent?.includes(fallbackText)) {
    throw new Error(`hydrateLate: the server HTML already shows "${fallbackText}".`);
  }
  document.body.append(container);
  let fallback = false;
  const check = (records: readonly MutationRecord[]) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.textContent?.includes(fallbackText)) fallback = true;
      }
    }
    if (container.textContent?.includes(fallbackText)) fallback = true;
  };
  const mo = new MutationObserver(check);
  mo.observe(container, { childList: true, subtree: true, characterData: true });
  const errors: unknown[] = [];
  let root!: Root;
  await act(async () => {
    root = hydrateRoot(container, client, {
      onRecoverableError: (error) => errors.push(error),
    });
  });
  let unmounted = false;
  onCleanup(() => {
    if (unmounted) return;
    unmounted = true;
    mo.disconnect();
    act(() => root.unmount());
    container.remove();
  });
  await flushTasks(2);
  return {
    container,
    errors,
    root,
    sawFallback: () => {
      check(mo.takeRecords());
      return fallback;
    },
  };
}

/**
 * Runs `body` with React's real scheduler instead of `act`'s queue (`IS_REACT_ACT_ENVIRONMENT`
 * off). A transition that reaches a dehydrated boundary waits for it to hydrate; under `act` the
 * two never resume after the boundary's data arrives (measured with React alone, 19.3.1), in a
 * browser and with the real scheduler they do. Dispatch events natively inside (`click`), not
 * through Testing Library's `fireEvent`, which wraps them in `act`.
 */
export async function withRealScheduler(body: () => Promise<void>): Promise<void> {
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = env.IS_REACT_ACT_ENVIRONMENT;
  env.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    await body();
  } finally {
    env.IS_REACT_ACT_ENVIRONMENT = previous;
  }
}

/**
 * Retries `assertion` until it passes, bounded (2 s): for what must happen under the real
 * scheduler. A row that checks that something has *not* happened yet waits a fixed `realTime`
 * instead.
 */
export async function eventually(assertion: () => void): Promise<void> {
  await vi.waitFor(assertion, { timeout: 2000, interval: 10 });
}

/** Real time for React's scheduler to run: `rounds` timeouts of 20 ms. */
export async function realTime(rounds = 5): Promise<void> {
  for (let i = 0; i < rounds; i++) await new Promise((resolve) => setTimeout(resolve, 20));
}

/** A native click (no `act`), for `withRealScheduler`. */
export function nativeClick(element: Element, init: MouseEventInit = {}): void {
  element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...init }));
}

/** React has hydrated `element` (it carries React's internal keys). */
export function isHydrated(element: Element): boolean {
  return Object.keys(element).some((key) => key.startsWith("__react"));
}
