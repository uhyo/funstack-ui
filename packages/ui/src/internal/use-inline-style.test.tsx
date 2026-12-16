// The `inlineStyles="after-hydration"` decision of `useRender` (design/placement.md 12.1;
// testing.md 10.1 "Strict style attributes": the consumer / `render` element row, a late
// Suspense boundary, the render counter, StrictMode). The per-part rows live with the parts
// (`describeStrictStyle`), the library-wide ones in csp/csp.test.tsx.
import { act, render } from "@testing-library/react";
import { StrictMode, Suspense } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Accordion } from "../accordion/index.js";
import { Button } from "../button/index.js";
import { CSPProvider } from "../csp/index.js";
import { INLINE_STYLES_HREF } from "../csp/inline-styles.js";
import {
  fulfilledPromise,
  Gate,
  hydrateFromServer,
  hydrationGate,
  serializedStyle,
} from "../__tests__/helpers.js";

const button = (
  <Button data-testid="b" style={{ color: "red" }}>
    Save
  </Button>
);

const strict = (ui: ReactNode) => <CSPProvider inlineStyles="after-hydration">{ui}</CSPProvider>;

function serverElement(ui: ReactNode, selector: string): Element {
  const template = document.createElement("template");
  template.innerHTML = renderToString(ui);
  return template.content.querySelector(selector)!;
}

describe("a consumer style and a render element's style", () => {
  const ui = (
    <Button
      data-testid="b"
      style={{ color: "red", background: "white" }}
      render={<button style={{ color: "blue", outline: "none" }} />}
    >
      Save
    </Button>
  );

  it("are withheld from the server HTML (no token: no library style)", () => {
    const element = serverElement(strict(ui), "[data-testid=b]");
    expect(element.hasAttribute("style")).toBe(false);
    expect(element.hasAttribute("data-fsui-style")).toBe(false);
  });

  it("are applied at hydration, merged as in the default mode (the render element wins)", async () => {
    const expected = render(ui);
    const text = expected.getByTestId("b").getAttribute("style");
    expected.unmount();
    expected.container.remove();
    // jsdom 31 prints `outline: none` as `outline: medium`.
    const outline = serializedStyle("outline", "none");
    expect(text).toBe(`color: blue; background: white; outline: ${outline};`);
    const error = vi.spyOn(console, "error");
    const result = await hydrateFromServer(strict(ui));
    expect(error).not.toHaveBeenCalled();
    expect(result.getByTestId("b").getAttribute("style")).toBe(text);
  });

  it("a function-form render receives no style while withheld, and the style after hydration", async () => {
    const seen: (CSSProperties | undefined)[] = [];
    const fn = (props: ComponentPropsWithRef<"button">) => {
      seen.push(props.style);
      return <button {...props} />;
    };
    const ui = (
      <Button data-testid="b" style={{ color: "red" }} render={fn}>
        Save
      </Button>
    );
    renderToString(strict(ui));
    expect(seen).toEqual([undefined]);
    seen.length = 0;
    await hydrateFromServer(strict(ui), { mutate: () => void (seen.length = 0) });
    expect(seen).toEqual([undefined, { color: "red" }]);
  });

  it("a render element's own data-fsui-style is owned: never rendered", () => {
    const ui = <Button data-testid="b" render={<button data-fsui-style="cover" />} />;
    expect(serverElement(ui, "[data-testid=b]").hasAttribute("data-fsui-style")).toBe(false);
    expect(serverElement(strict(ui), "[data-testid=b]").hasAttribute("data-fsui-style")).toBe(
      false,
    );
  });
});

describe("the decision is per part", () => {
  it("a part with nothing to apply commits once at hydration", async () => {
    let renders = 0;
    const fn = (props: ComponentPropsWithRef<"button">) => {
      renders++;
      return <button {...props} />;
    };
    await hydrateFromServer(strict(<Button render={fn}>Save</Button>), {
      mutate: () => void (renders = 0),
    });
    expect(renders).toBe(1);
  });

  it("a part with a style renders once more after its hydration, in the same task", async () => {
    let renders = 0;
    const fn = (props: ComponentPropsWithRef<"button">) => {
      renders++;
      return <button {...props} />;
    };
    await hydrateFromServer(
      strict(
        <Button render={fn} style={{ color: "red" }}>
          Save
        </Button>,
      ),
      { mutate: () => void (renders = 0) },
    );
    expect(renders).toBe(2);
  });

  it("a part inside a Suspense boundary that hydrates late withholds until its own hydration", async () => {
    const gate = hydrationGate();
    const tree = (promise: Promise<void>) =>
      strict(
        <Suspense fallback={null}>
          <Gate promise={promise}>
            <Accordion.Root data-testid="a" experimental_interpolateSize style={{ color: "red" }} />
          </Gate>
        </Suspense>,
      );
    const error = vi.spyOn(console, "error");
    const result = await hydrateFromServer(tree(fulfilledPromise()), {
      client: tree(gate.promise),
      inAct: true,
    });
    // The provider has hydrated; the boundary has not: the server HTML is untouched.
    const element = result.getByTestId("a");
    expect(element.getAttribute("data-fsui-style")).toBe("interpolate-size");
    expect(element.hasAttribute("style")).toBe(false);
    await act(async () => gate.open());
    expect(element.hasAttribute("data-fsui-style")).toBe(false);
    expect(element.getAttribute("style")).toBe("interpolate-size: allow-keywords; color: red;");
    expect(error).not.toHaveBeenCalled();
  });

  it("StrictMode: hydration logs nothing and applies the style", async () => {
    const error = vi.spyOn(console, "error");
    const result = await hydrateFromServer(
      <StrictMode>
        {strict(
          <Button data-testid="b" style={{ color: "red" }}>
            Save
          </Button>,
        )}
      </StrictMode>,
    );
    expect(error).not.toHaveBeenCalled();
    expect(result.getByTestId("b").getAttribute("style")).toBe("color: red;");
  });

  it("without the provider, or in the default mode, nothing is withheld on the server", () => {
    const ui = (
      <Button data-testid="b" style={{ color: "red" }}>
        Save
      </Button>
    );
    expect(serverElement(ui, "[data-testid=b]").getAttribute("style")).toBe("color:red");
    expect(
      serverElement(<CSPProvider nonce="n">{ui}</CSPProvider>, "[data-testid=b]").getAttribute(
        "style",
      ),
    ).toBe("color:red");
  });
});

describe("inlineStyles is fixed at mount", () => {
  const message = "CSPProvider: `inlineStyles` changed after mount";
  const stylesheet = () => document.querySelector(`style[data-href="${INLINE_STYLES_HREF}"]`);

  it('"always" then "after-hydration": the first value stays, with a development error', () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = render(<CSPProvider inlineStyles="always">{button}</CSPProvider>);
    expect(error).not.toHaveBeenCalled();
    result.rerender(<CSPProvider inlineStyles="after-hydration">{button}</CSPProvider>);
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]![0])).toContain(message);
    // Still the default mode: no stand-in stylesheet, the style rendered.
    expect(stylesheet()).toBeNull();
    expect(result.getByTestId("b").getAttribute("style")).toBe("color: red;");
    result.rerender(<CSPProvider inlineStyles="always">{button}</CSPProvider>);
    result.rerender(<CSPProvider inlineStyles="after-hydration">{button}</CSPProvider>);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('"after-hydration" then "always" after hydration: the first value stays, with a development error', async () => {
    const result = await hydrateFromServer(strict(button));
    expect(stylesheet()).not.toBeNull();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    result.rerender(<CSPProvider inlineStyles="always">{button}</CSPProvider>);
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]![0])).toContain(message);
    expect(stylesheet()).not.toBeNull();
    expect(result.getByTestId("b").getAttribute("style")).toBe("color: red;");
  });

  it("the default (no inlineStyles) is the first value too", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = render(<CSPProvider nonce="n">{button}</CSPProvider>);
    result.rerender(
      <CSPProvider nonce="n" inlineStyles="after-hydration">
        {button}
      </CSPProvider>,
    );
    expect(error).toHaveBeenCalledTimes(1);
    expect(stylesheet()).toBeNull();
  });

  it("the nonce may still change", () => {
    const error = vi.spyOn(console, "error");
    const result = render(<CSPProvider nonce="a">{button}</CSPProvider>);
    result.rerender(<CSPProvider nonce="b">{button}</CSPProvider>);
    expect(error).not.toHaveBeenCalled();
  });
});
