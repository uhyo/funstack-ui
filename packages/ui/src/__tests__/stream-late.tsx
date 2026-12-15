// Selective hydration in a real browser (design/collection.md 17.11, #320): the server HTML comes
// from React's streaming renderer, the client hydrates a tree in which a boundary's content still
// suspends, and every frame and every mutation is watched for the fallback.
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { renderToReadableStream } from "react-dom/server";
import { leaveActEnvironment, onCleanup } from "./browser-helpers.js";

export interface StreamedLate {
  readonly container: HTMLElement;
  /** Errors React reported as recoverable (a hydration mismatch, a boundary given up). */
  readonly errors: readonly unknown[];
  /** The fallback text was in the container in some frame or after some mutation. */
  readonly sawFallback: () => boolean;
}

/**
 * Streams `server` with `renderToReadableStream` (every boundary complete, `allReady`), writes the
 * HTML into a container appended to `document.body` (Fizz's scripts left out: nothing is pending),
 * then hydrates `client` over it with `hydrateRoot`, outside React's act environment. Waits two
 * frames, and until the shell (the container's first element) has hydrated. Unmounted after the
 * test.
 */
export async function streamLate(
  server: ReactNode,
  client: ReactNode,
  { fallbackText = "Loading" }: { readonly fallbackText?: string } = {},
): Promise<StreamedLate> {
  const stream = await renderToReadableStream(server);
  await stream.allReady;
  const html = await new Response(stream).text();
  const container = document.createElement("div");
  container.innerHTML = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
  if (container.textContent?.includes(fallbackText)) {
    throw new Error(`streamLate: the server HTML already shows "${fallbackText}".`);
  }
  document.body.append(container);
  leaveActEnvironment();
  let fallback = false;
  const check = () => {
    if (container.textContent?.includes(fallbackText)) fallback = true;
  };
  const mo = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.textContent?.includes(fallbackText)) fallback = true;
      }
    }
    check();
  });
  mo.observe(container, { childList: true, subtree: true, characterData: true });
  let frame = 0;
  const tick = () => {
    check();
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  const errors: unknown[] = [];
  const root: Root = hydrateRoot(container, client, {
    onRecoverableError: (error) => errors.push(error),
  });
  onCleanup(() => {
    cancelAnimationFrame(frame);
    mo.disconnect();
    root.unmount();
    container.remove();
  });
  // The shell (the container's first element) has hydrated: two frames at least, more where the
  // engine is slower to start (WebKit in CI), bounded.
  await nextFrame();
  await nextFrame();
  for (let i = 0; ; i++) {
    const shell = container.firstElementChild;
    if (shell === null || isHydrated(shell)) break;
    if (i === 200) throw new Error("streamLate: the shell has not hydrated after 200 frames");
    await nextFrame();
  }
  return {
    container,
    errors,
    sawFallback: () => {
      for (const record of mo.takeRecords()) {
        for (const node of record.addedNodes) {
          if (node.textContent?.includes(fallbackText)) fallback = true;
        }
      }
      check();
      return fallback;
    },
  };
}

export const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** React has hydrated `element` (it carries React's internal keys). */
export function isHydrated(element: Element): boolean {
  return Object.keys(element).some((key) => key.startsWith("__react"));
}
