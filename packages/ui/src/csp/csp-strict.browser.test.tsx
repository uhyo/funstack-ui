// `<CSPProvider inlineStyles="after-hydration">` under a real strict policy (design/placement.md
// 12.1; testing.md 10.1 "Strict style attributes", the browser row). The policy comes from a
// `<meta http-equiv>` in an iframe document written by the test (no response header needed,
// memo/architect/probes-231/iframe-meta.mjs); violations are read from the iframe's document by a
// listener added between `open()` and the first `write()`. The server HTML is streamed into the
// iframe chunk by chunk, so a Suspense boundary that completes after the shell arrives the way a
// streamed response delivers it (a hidden segment, a value rule with `media="not all"`, the
// reveal script).
import { act, Suspense, use } from "react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { renderToReadableStream } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deferred } from "../__tests__/helpers.js";
import { browserName } from "../__tests__/engine.js";
import { StrictStyleSweep } from "../__tests__/strict-style-sweep.js";
import { NumberField } from "../number-field/index.js";
import { Popover } from "../popover/index.js";
import { Progress } from "../progress/index.js";
import { Slider } from "../slider/index.js";
import { CSPProvider } from "./index.js";

const NONCE = "fsui-test";
const POLICY = `style-src 'nonce-${NONCE}'`;

// The late boundary suspends in the server render only, until the test releases it after the
// shell has been written; the client hydrates it without suspending.
let serverGate: Promise<void> | null = null;
function Late({ children }: { children: ReactNode }) {
  if (serverGate !== null) use(serverGate);
  return children;
}

function Parts() {
  return (
    <>
      <NumberField.Root defaultValue={3} name="count">
        <NumberField.Label>Count</NumberField.Label>
        <NumberField.Input />
      </NumberField.Root>
      <Popover.Root>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup data-testid="popover" side="top" align="start" aria-label="Details">
          Details
        </Popover.Popup>
      </Popover.Root>
      <Slider.Root data-testid="slider" defaultValue={30} aria-label="Volume">
        <Slider.Track>
          <Slider.Thumb aria-label="Volume" />
        </Slider.Track>
      </Slider.Root>
      <Suspense fallback={<p>Loading</p>}>
        <Late>
          <Progress.Root data-testid="progress" value={60} aria-label="Upload" />
        </Late>
      </Suspense>
    </>
  );
}

function Doc({ strict, children }: { strict: boolean; children: ReactNode }) {
  return (
    <html lang="en">
      <head />
      <body>
        {strict ? (
          <CSPProvider nonce={NONCE} inlineStyles="after-hydration">
            {children}
          </CSPProvider>
        ) : (
          <CSPProvider nonce={NONCE}>{children}</CSPProvider>
        )}
      </body>
    </html>
  );
}

interface Frame {
  readonly iframe: HTMLIFrameElement;
  readonly doc: Document;
  readonly win: Window;
  readonly violations: SecurityPolicyViolationEvent[];
  readonly html: string;
}

const frames: HTMLIFrameElement[] = [];
const roots: Root[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  for (const iframe of frames.splice(0)) iframe.remove();
  serverGate = null;
});

const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Streams `ui` (a whole document) into a fresh iframe whose first head element is the policy.
 * The late boundary is released once the shell is in the iframe.
 */
async function streamIntoFrame(ui: ReactNode): Promise<Frame> {
  const iframe = document.createElement("iframe");
  document.body.append(iframe);
  frames.push(iframe);
  const doc = iframe.contentDocument!;
  const win = iframe.contentWindow!;
  doc.open();
  const violations: SecurityPolicyViolationEvent[] = [];
  let html = "";
  doc.addEventListener("securitypolicyviolation", (event) => {
    violations.push(event);
    // TEMPORARY (#231 WebKit diagnosis).
    const target = event.target as Element | null;
    const line = html.split("\n")[event.lineNumber - 1] ?? "";
    console.log(
      "[csp-diag]",
      JSON.stringify({
        directive: event.effectiveDirective,
        lineNumber: event.lineNumber,
        columnNumber: event.columnNumber,
        target: target?.nodeName,
        outer: target?.outerHTML?.slice(0, 200),
        context: line.slice(Math.max(0, event.columnNumber - 120), event.columnNumber + 120),
        styles: [...doc.querySelectorAll("style")].map(
          (s) =>
            `${s.getAttribute("data-precedence")}|${s.getAttribute("media")}|nonce=${s.nonce !== ""}|${s.parentNode?.nodeName}|${(s.textContent ?? "").slice(0, 40)}`,
        ),
        written: html.length,
      }),
    );
  });

  const late = deferred();
  serverGate = late.promise;
  const stream = await renderToReadableStream(ui, { nonce: { style: NONCE } });
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let first = true;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    let chunk = decoder.decode(value, { stream: true });
    if (first) {
      chunk = chunk.replace(
        "<head>",
        `<head><meta http-equiv="Content-Security-Policy" content="${POLICY}">`,
      );
      first = false;
    }
    html += chunk;
    doc.write(chunk);
    // The shell is written: let the late boundary complete in a later chunk.
    if (serverGate !== null) {
      await tick(20);
      late.resolve();
    }
  }
  serverGate = null;
  doc.close();
  // Violation reports are delivered in a task of their own.
  await tick(100);
  return { iframe, doc, win, violations, html };
}

const styleAttrViolations = (frame: Frame) =>
  frame.violations.filter((event) => event.effectiveDirective === "style-src-attr");

const onSelect = (event: SecurityPolicyViolationEvent) =>
  (event.target as Node | null)?.nodeName === "SELECT";

/**
 * The `style-src-attr` violations the engine itself reports for one `<select>` that has no
 * `style` attribute, under the same policy in the same kind of iframe document. WebKit reports one
 * per `<select>` (its own rendering of the control, not an attribute in the markup: #231 CI run
 * 46271949796 logged it on a `<select data-fsui-style="visually-hidden">`); Chromium and
 * Firefox report none. Measured rather than keyed on the engine name, so a WebKit that stops
 * doing it makes the rows below exact again on their own.
 */
async function bareSelectViolations(): Promise<number> {
  const iframe = document.createElement("iframe");
  document.body.append(iframe);
  frames.push(iframe);
  const doc = iframe.contentDocument!;
  doc.open();
  const seen: SecurityPolicyViolationEvent[] = [];
  doc.addEventListener("securitypolicyviolation", (event) => seen.push(event));
  doc.write(
    `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${POLICY}">` +
      "</head><body><select><option></option></select>" +
      '<select required><option value=""></option></select></body></html>',
  );
  doc.close();
  await tick(100);
  console.log("[csp-diag] bare select", JSON.stringify(seen.map((e) => e.effectiveDirective)));
  expect(
    seen.every((event) => event.effectiveDirective === "style-src-attr" && onSelect(event)),
  ).toBe(true);
  expect(seen.length % 2).toBe(0);
  return seen.length / 2;
}

describe('inlineStyles="after-hydration" under style-src without unsafe-inline (browser)', () => {
  it("the default mode: one style-src-attr violation per style attribute, nothing applied", async () => {
    const frame = await streamIntoFrame(
      <Doc strict={false}>
        <StrictStyleSweep />
        <Parts />
      </Doc>,
    );
    const styled = [...frame.doc.body.querySelectorAll("[style]")];
    const serverStyled = new DOMParser()
      .parseFromString(frame.html, "text/html")
      .body.querySelectorAll("[style]").length;
    expect(styled).toHaveLength(serverStyled);
    // One per attribute; on a `<select>`, plus what the engine reports for any `<select>`.
    const perSelect = await bareSelectViolations();
    const selects = frame.doc.body.querySelectorAll("select").length;
    const styledSelects = styled.filter((element) => element.nodeName === "SELECT").length;
    const attr = styleAttrViolations(frame);
    expect(attr.filter((event) => !onSelect(event))).toHaveLength(serverStyled - styledSelects);
    expect(attr.filter(onSelect)).toHaveLength(styledSelects + perSelect * selects);
    const hidden = frame.doc.querySelector("input[type=number]")!;
    expect(frame.win.getComputedStyle(hidden).opacity).toBe("1");
    if (browserName === "firefox") {
      // Firefox empties a blocked attribute (placement.md 12.1); React would then report a
      // hydration mismatch for every entry.
      for (const element of styled) expect(element.getAttribute("style")).toBe("");
    } else if (browserName === "chromium") {
      // Chromium keeps the text and applies nothing.
      for (const element of styled) expect(element.getAttribute("style")).not.toBe("");
    }
  });

  it("the switched HTML: no violation, the stand-in and the value rules apply before hydration", async () => {
    const frame = await streamIntoFrame(
      <Doc strict>
        <StrictStyleSweep />
        <Parts />
      </Doc>,
    );
    // The boundary was streamed after the shell (a hidden segment and its reveal).
    expect(frame.html).toMatch(/<div hidden id="S:/);
    // None from the library: only what the engine reports for any `<select>` (WebKit).
    const perSelect = await bareSelectViolations();
    const selects = frame.doc.body.querySelectorAll("select").length;
    // TEMPORARY soft (#231 WebKit diagnosis): see what else follows.
    expect.soft(frame.violations.filter((event) => !onSelect(event))).toEqual([]);
    expect(frame.violations.filter(onSelect).map((event) => event.effectiveDirective)).toEqual(
      Array.from({ length: perSelect * selects }, () => "style-src-attr"),
    );
    expect(frame.doc.body.querySelector("[style]")).toBeNull();
    const computed = (element: Element) => frame.win.getComputedStyle(element);

    // A hidden control (recipe `visually-hidden`).
    const hidden = frame.doc.querySelector("input[type=number]")!;
    expect(computed(hidden).opacity).toBe("0");
    expect(computed(hidden).position).toBe("absolute");

    // An opened JS-free Popover is placed (recipes `area-top-start flip`): its computed
    // `position-area` equals the one the CSSOM gives a reference element.
    const popover = frame.doc.querySelector<HTMLElement>("[data-testid=popover]")!;
    const reference = frame.doc.createElement("div");
    reference.style.setProperty("position-area", "top span-self-x-end");
    frame.doc.body.append(reference);
    popover.showPopover();
    expect(computed(popover).getPropertyValue("position-area")).toBe(
      computed(reference).getPropertyValue("position-area"),
    );
    expect(computed(popover).getPropertyValue("position-area")).not.toBe("none");
    popover.hidePopover();
    reference.remove();

    // Values (the value rules, under the nonce): a Slider in the shell, a Progress in the
    // boundary that streamed after it.
    const slider = frame.doc.querySelector("[data-testid=slider]")!;
    expect(computed(slider).getPropertyValue("--slider-end").trim()).toBe("30%");
    const progress = frame.doc.querySelector("[data-testid=progress]")!;
    expect(computed(progress).getPropertyValue("--progress-value").trim()).toBe("60%");
    // TEMPORARY (#231 WebKit diagnosis): anything reported after the checks above.
    await tick(100);
    expect.soft(frame.violations.filter((event) => !onSelect(event))).toEqual([]);
  });

  it("after hydrateRoot: no violation, no console error, the inline values applied", async () => {
    const ui = (
      <Doc strict>
        <StrictStyleSweep />
        <Parts />
      </Doc>
    );
    const frame = await streamIntoFrame(ui);
    const before = frame.violations.length;
    // Every part's server node, to check that applying the style is an update, never a remount.
    const serverNodes = [
      ...frame.doc.querySelectorAll("[data-sweep], [data-testid], [data-index], input, select"),
    ];
    expect(serverNodes.length).toBeGreaterThan(30);
    const error = vi.spyOn(console, "error");
    const recoverable: unknown[] = [];
    await act(async () => {
      roots.push(
        hydrateRoot(frame.doc, ui, { onRecoverableError: (reason) => recoverable.push(reason) }),
      );
      await tick(200);
    });
    expect(recoverable).toEqual([]);
    // Fizz ran in this realm a moment ago and left its renderer mark on the contexts it provided
    // (src/__tests__/isolated-files.ts): React's "multiple renderers" notice is that, not a page's
    // hydration. Everything else counts.
    const messages = error.mock.calls
      .map((call) => String(call[0]))
      .filter((message) => !message.startsWith("Detected multiple renderers"));
    expect(messages).toEqual([]);
    expect(frame.violations.slice(before)).toEqual([]);
    expect(frame.doc.querySelector("[data-fsui-style]")).toBeNull();
    expect(serverNodes.filter((node) => !node.isConnected).map((node) => node.outerHTML)).toEqual(
      [],
    );

    const hidden = frame.doc.querySelector<HTMLElement>("input[type=number]")!;
    expect(hidden.style.opacity).toBe("0");
    expect(frame.win.getComputedStyle(hidden).opacity).toBe("0");
    const slider = frame.doc.querySelector<HTMLElement>("[data-testid=slider]")!;
    expect(slider.style.getPropertyValue("--slider-end")).toBe("30%");
    const progress = frame.doc.querySelector<HTMLElement>("[data-testid=progress]")!;
    expect(progress.style.getPropertyValue("--progress-value")).toBe("60%");
    const popover = frame.doc.querySelector<HTMLElement>("[data-testid=popover]")!;
    expect(popover.style.getPropertyValue("position-area")).not.toBe("");
  });
});
