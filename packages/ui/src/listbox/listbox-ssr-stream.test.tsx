// Selective hydration of a streamed Suspense boundary inside the List (design/collection.md
// 17.9): the shell arrives with the boundary still pending, its `Listbox.Status` fallback in the
// server HTML. No commit may show the List idle or empty, nor the Empty after it. In this jsdom
// setup the Root's first update after hydration reaches the dehydrated boundary and React
// renders it on the client (its fallback Status then registers in the same sync pass); the rows
// of listbox.test.tsx cover the boundary that stays dehydrated. Isolated (a streamed server
// render, isolated-files.ts).
import { act, screen } from "@testing-library/react";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { flushTasks, Gate, hydrationGate } from "../__tests__/helpers.js";
import { Listbox } from "./index.js";

function Late({ gate }: { gate: Promise<void> }): ReactNode {
  return (
    <Listbox.Root>
      <Listbox.List aria-label="Fruits">
        <Suspense fallback={<Listbox.Status>Loading</Listbox.Status>}>
          <Gate promise={gate}>
            <Listbox.Option value="apple">Apple</Listbox.Option>
          </Gate>
        </Suspense>
      </Listbox.List>
      <Listbox.Empty data-testid="empty">Nothing</Listbox.Empty>
    </Listbox.Root>
  );
}

/**
 * The shell only: the first chunk, while the boundary is still pending on the server. `finish`
 * opens the server's gate and reads the rest, so Fizz ends its render (not used as HTML).
 */
async function shellHtml(
  ui: ReactNode,
  open: () => void,
): Promise<{ readonly html: string; readonly finish: () => Promise<void> }> {
  const stream = await renderToReadableStream(ui);
  const reader = stream.getReader();
  const { value } = await reader.read();
  return {
    html: new TextDecoder().decode(value),
    async finish() {
      open();
      while (!(await reader.read()).done);
    },
  };
}

describe("Listbox: a streamed boundary still pending at hydration (17.9)", () => {
  it("the server Status fallback keeps the List busy and not empty after the shell commits", async () => {
    const server = hydrationGate();
    const { html, finish } = await shellHtml(<Late gate={server.promise} />, server.open);
    await finish();
    expect(html).toContain("<!--$?-->");
    expect(html).toContain("Loading");
    const container = document.createElement("div");
    // Fizz's timing script is not part of the React tree: hydrating over it would mismatch.
    container.innerHTML = html.replace(/<script>[^<]*<\/script>/g, "");
    document.body.append(container);
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const seen: string[] = [];
    const mo = new MutationObserver(() => {
      const box = container.querySelector('[role="listbox"]');
      seen.push(
        `${box?.getAttribute("aria-busy") ?? "-"} ${box?.hasAttribute("data-empty") === true} ${container.textContent?.includes("Nothing") === true}`,
      );
    });
    mo.observe(container, { attributes: true, childList: true, subtree: true });
    const client = hydrationGate();
    const root = await act(async () =>
      hydrateRoot(container, <Late gate={client.promise} />, { onRecoverableError: () => {} }),
    );
    // Unmounted inside the test: the teardown settles the client's gate, and a boundary whose
    // server content never streams in would then retry without end.
    let unmounted = false;
    const unmount = () => {
      if (unmounted) return;
      unmounted = true;
      mo.disconnect();
      act(() => root.unmount());
      container.remove();
      spy.mockRestore();
    };
    onTestFinished(unmount);
    await flushTasks(3);
    mo.takeRecords();
    const box = container.querySelector('[role="listbox"]')!;
    expect(box.getAttribute("aria-busy")).toBe("true");
    expect(box.hasAttribute("data-empty")).toBe(false);
    expect(screen.queryByTestId("empty")).toBeNull();
    expect(container.textContent).toContain("Loading");
    // No intermediate commit showed the List idle or empty.
    expect(seen.filter((s) => !s.startsWith("true") || s.includes(" true"))).toEqual([]);
    unmount();
  });
});
