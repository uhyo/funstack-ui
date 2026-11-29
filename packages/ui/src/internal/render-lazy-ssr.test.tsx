// The server render of a lazy-wrapped `render` element and its hydration (conventions 1.2,
// #226). Under `next dev` the SSR pass reads the Flight stream while an element prop's chunk is
// still blocked, so the part receives a lazy wrapper; the browser, reading the finished
// payload, receives the element itself. The server HTML must be the element's, and hydration
// must not report a mismatch. Isolated (a streamed server render, isolated-files.ts).
import { act } from "@testing-library/react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { pendingLazy, resolvedLazy } from "../__tests__/lazy-element.js";
import { Button } from "../button/index.js";
import { Toggle } from "../toggle/index.js";
import { ToggleGroup } from "../toggle-group/index.js";
import { Tooltip } from "../tooltip/index.js";
import type { TooltipTriggerProps } from "../tooltip/index.js";

async function serverHtml(ui: ReactNode): Promise<string> {
  const stream = await renderToReadableStream(ui);
  await stream.allReady;
  return new Response(stream).text();
}

async function hydrate(html: string, ui: ReactNode) {
  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.append(container);
  const errors: unknown[][] = [];
  const spy = vi.spyOn(console, "error").mockImplementation((...args) => {
    // An artifact of rendering server and client in one module graph: the streamed render left
    // its renderer mark on the library's contexts (isolated-files.ts). Not a hydration report.
    if (String(args[0]).startsWith("Detected multiple renderers")) return;
    errors.push(args);
  });
  const recoverable: unknown[] = [];
  const root = await act(async () =>
    hydrateRoot(container, ui, { onRecoverableError: (error) => recoverable.push(error) }),
  );
  onTestFinished(() => {
    spy.mockRestore();
    act(() => root.unmount());
    container.remove();
  });
  return { container, errors, recoverable };
}

type TriggerRender = TooltipTriggerProps["render"];

function Toolbar({ bold, track }: { bold: TriggerRender; track: TriggerRender }) {
  return (
    <div>
      <ToggleGroup.Root aria-label="Text style" defaultValue={["bold"]}>
        <Tooltip.Root>
          <Tooltip.Trigger render={bold}>B</Tooltip.Trigger>
          <Tooltip.Popup>Bold</Tooltip.Popup>
        </Tooltip.Root>
      </ToggleGroup.Root>
      <Tooltip.Root>
        <Tooltip.Trigger render={track}>Track</Tooltip.Trigger>
        <Tooltip.Popup>Track changes</Tooltip.Popup>
      </Tooltip.Root>
    </div>
  );
}

const boldItem = () => <ToggleGroup.Item value="bold" className="tool" />;
const trackToggle = () => <Toggle className="tool" defaultPressed />;

describe("server render of a lazy render element", () => {
  it("a pending chunk: the server waits for it and renders the element", async () => {
    const bold = pendingLazy();
    const track = pendingLazy();
    setTimeout(() => {
      bold.resolve(boldItem());
      track.resolve(trackToggle());
    }, 0);
    const html = await serverHtml(<Toolbar bold={bold.lazy} track={track.lazy} />);
    const plain = await serverHtml(<Toolbar bold={boldItem()} track={trackToggle()} />);
    expect(html).toBe(plain);
    expect(html).toContain('class="tool" aria-pressed="true"');
    expect(html).not.toMatch(/<button aria-describedby="[^"]*">/);
  });

  it("hydrates on the plain element the browser receives, without a mismatch", async () => {
    const bold = pendingLazy();
    const track = pendingLazy();
    setTimeout(() => {
      bold.resolve(boldItem());
      track.resolve(trackToggle());
    }, 0);
    const html = await serverHtml(<Toolbar bold={bold.lazy} track={track.lazy} />);
    const { container, errors, recoverable } = await hydrate(
      html,
      <Toolbar bold={boldItem()} track={trackToggle()} />,
    );
    expect(errors).toEqual([]);
    expect(recoverable).toEqual([]);
    const [item, toggle] = container.querySelectorAll("button");
    expect(item).toHaveAttribute("type", "button");
    expect(item).toHaveClass("tool");
    expect(item).toHaveAttribute("aria-pressed", "true");
    expect(item).toHaveAttribute("data-orientation", "horizontal");
    expect(toggle).toHaveClass("tool");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
  });

  it("hydrates on a resolved lazy element, without a mismatch", async () => {
    const html = await serverHtml(
      <Toolbar bold={resolvedLazy(boldItem())} track={resolvedLazy(trackToggle())} />,
    );
    const { errors, recoverable } = await hydrate(
      html,
      <Toolbar bold={resolvedLazy(boldItem())} track={resolvedLazy(trackToggle())} />,
    );
    expect(errors).toEqual([]);
    expect(recoverable).toEqual([]);
  });

  it("a host element: the link's attributes, no button type", async () => {
    const link = pendingLazy();
    setTimeout(() => link.resolve(<a href="/docs" className="k" />), 0);
    const html = await serverHtml(
      <Button render={link.lazy} className="part">
        Docs
      </Button>,
    );
    expect(html).toBe('<a href="/docs" class="part k">Docs</a>');
  });
});
