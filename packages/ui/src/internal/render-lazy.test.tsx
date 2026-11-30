// A lazy-wrapped `render` element (conventions 1.2, #226): a Server Component's element prop
// that reaches a part as a lazy wrapper (a blocked Flight chunk in the dev stream) renders as
// the element it resolves to, suspends while pending and throws to the nearest error boundary
// when rejected. A `render` that is neither an element nor a function warns. The server render
// and hydration rows are in render-lazy-ssr.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { Component, Suspense, createRef, lazy, memo } from "react";
import type { ComponentPropsWithRef, ReactElement, ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { PlainButton, setupUser, silenceErrors } from "../__tests__/helpers.js";
import { pendingLazy, resolvedLazy } from "../__tests__/lazy-element.js";
import { Button } from "../button/index.js";
import { Toggle } from "../toggle/index.js";
import { ToggleGroup } from "../toggle-group/index.js";
import { Tooltip } from "../tooltip/index.js";
import { disabledButton, isHostButton, rendersButton, resolveRender } from "./render-element.js";
import type { RenderProp } from "./types.js";

type Render = RenderProp<ComponentPropsWithRef<"button">, object> | undefined;

class Catch extends Component<{ children: ReactNode }, { error: unknown }> {
  override state = { error: undefined as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  override render() {
    return this.state.error === undefined ? (
      this.props.children
    ) : (
      <p role="alert">{String((this.state.error as Error).message)}</p>
    );
  }
}

const warnings = (spy: ReturnType<typeof silenceErrors>) =>
  spy.mock.calls.map((c) => String(c[0])).filter((m) => m.includes("`render` prop"));

describe("resolveRender", () => {
  it("returns anything but a lazy element unchanged", () => {
    const element = <a href="#x" />;
    const fn = () => null;
    expect(resolveRender(element)).toBe(element);
    expect(resolveRender(fn)).toBe(fn);
    expect(resolveRender(undefined)).toBeUndefined();
  });

  it("returns the element a resolved lazy stands for, key included", () => {
    const element = <a key="k" href="#x" />;
    expect(resolveRender(resolvedLazy(element))).toBe(element);
  });

  it("unwraps a lazy that resolves to another lazy", () => {
    const element = <a href="#x" />;
    expect(resolveRender(resolvedLazy(resolvedLazy(element) as ReactNode))).toBe(element);
  });

  it("throws a rejected lazy's error", () => {
    const entry = pendingLazy();
    entry.reject(new Error("chunk failed"));
    expect(() => resolveRender(entry.lazy)).toThrow("chunk failed");
  });
});

describe("the predicates see the resolved element", () => {
  const cases: readonly (readonly [string, ReactElement])[] = [
    ["a host <button>", <button key="b" />],
    ["a host <input>", <input key="i" type="submit" />],
    ["a component", <PlainButton key="c" />],
    ["a host <a>", <a key="a" href="#x" />],
  ];
  it.each(cases)("%s", (_, element) => {
    const lazyRender = resolvedLazy(element) as Render;
    const plain = element as Render;
    expect(rendersButton(lazyRender)).toBe(rendersButton(plain));
    expect(isHostButton(lazyRender)).toBe(isHostButton(plain));
    for (const handlesClick of [true, false]) {
      expect(
        disabledButton(lazyRender, { disabled: true, unavailable: true }, { handlesClick }),
      ).toEqual(disabledButton(plain, { disabled: true, unavailable: true }, { handlesClick }));
    }
  });
});

describe("a resolved lazy render element", () => {
  it("renders the same element as the plain element", () => {
    const { container: plain } = render(
      <Button render={<a href="#x" className="k" />} className="part">
        Go
      </Button>,
    );
    const { container: lazyOne } = render(
      <Button render={resolvedLazy(<a href="#x" className="k" />)} className="part">
        Go
      </Button>,
    );
    expect(lazyOne.innerHTML).toBe(plain.innerHTML);
    const link = lazyOne.querySelector("a")!;
    expect(link).toHaveAttribute("href", "#x");
    expect(link).toHaveClass("part", "k");
    expect(link).not.toHaveAttribute("type");
  });

  it("takes the disabled branch of its element (a link: aria-disabled)", () => {
    render(
      <Button render={resolvedLazy(<a href="#x" />)} disabled action={() => {}}>
        Go
      </Button>,
    );
    const link = screen.getByText("Go");
    expect(link.tagName).toBe("A");
    expect(link).toHaveAttribute("aria-disabled", "true");
    expect(link).not.toHaveAttribute("disabled");
  });

  it("attaches the element's ref and the part's ref", () => {
    const elementRef = createRef<HTMLAnchorElement>();
    const partRef = createRef<HTMLButtonElement>();
    render(
      <Button ref={partRef} render={resolvedLazy(<a ref={elementRef} href="#x" />)}>
        Go
      </Button>,
    );
    const link = screen.getByText("Go");
    expect(elementRef.current).toBe(link);
    expect(partRef.current).toBe(link);
  });

  // The dogfood repro (#226): Tooltip.Trigger rendered as a ToggleGroup.Item from a Server
  // Component, where the item element arrived lazy.
  it("Tooltip.Trigger render={<ToggleGroup.Item />}: the item, pressed state and action", async () => {
    const user = setupUser();
    const calls: string[][] = [];
    render(
      <ToggleGroup.Root
        aria-label="Text style"
        defaultValue={["bold"]}
        valueChangeAction={async (next) => {
          calls.push([...next]);
        }}
      >
        <Tooltip.Root>
          <Tooltip.Trigger
            render={resolvedLazy(<ToggleGroup.Item value="bold" className="tool" />)}
          >
            B
          </Tooltip.Trigger>
          <Tooltip.Popup>Bold</Tooltip.Popup>
        </Tooltip.Root>
        <Tooltip.Root>
          <Tooltip.Trigger
            render={resolvedLazy(<ToggleGroup.Item value="italic" className="tool" />)}
          >
            I
          </Tooltip.Trigger>
          <Tooltip.Popup>Italic</Tooltip.Popup>
        </Tooltip.Root>
      </ToggleGroup.Root>,
    );
    const bold = screen.getByText("B");
    const italic = screen.getByText("I");
    expect(bold).toHaveAttribute("type", "button");
    expect(bold).toHaveClass("tool");
    expect(bold).toHaveAttribute("aria-pressed", "true");
    expect(bold).toHaveAttribute("data-orientation", "horizontal");
    expect(bold).toHaveAttribute("aria-describedby");
    expect(italic).toHaveAttribute("aria-pressed", "false");

    await user.click(italic);
    expect(italic).toHaveAttribute("aria-pressed", "true");
    expect(calls).toEqual([["bold", "italic"]]);

    // The roving focus of the group works through the lazy items.
    bold.focus();
    await user.keyboard("{ArrowRight}");
    expect(italic).toHaveFocus();
  });

  it("Tooltip.Trigger render={<Toggle />}: the Toggle's pressed state", async () => {
    const user = setupUser();
    render(
      <Tooltip.Root>
        <Tooltip.Trigger render={resolvedLazy(<Toggle className="tool" defaultPressed />)}>
          Track
        </Tooltip.Trigger>
        <Tooltip.Popup>Track changes</Tooltip.Popup>
      </Tooltip.Root>,
    );
    const toggle = screen.getByRole("button", { name: "Track" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle).toHaveClass("tool");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
  });
});

describe("a pending lazy render element", () => {
  it("suspends the part until the chunk resolves, then renders the element", async () => {
    const entry = pendingLazy();
    // An awaited act: a part that suspends in a synchronous act is not retried.
    await act(async () => {
      render(
        <Suspense fallback={<p>loading</p>}>
          <Button render={entry.lazy} className="part">
            Go
          </Button>
        </Suspense>,
      );
    });
    expect(screen.getByText("loading")).toBeInTheDocument();
    expect(screen.queryByText("Go")).toBeNull();

    await act(async () => {
      entry.resolve(<a href="#x" className="k" />);
    });
    const link = screen.getByText("Go");
    expect(link.tagName).toBe("A");
    expect(link).toHaveClass("part", "k");
    expect(screen.queryByText("loading")).toBeNull();
  });

  it("a React.lazy node suspends and resolves the same way", async () => {
    let resolve!: (module: { default: ReactNode }) => void;
    const node = lazy(
      () =>
        new Promise<{ default: ReactNode }>((r) => {
          resolve = r;
        }) as never,
    ) as unknown as ReactElement<never>;
    await act(async () => {
      render(
        <Suspense fallback={<p>loading</p>}>
          <Toggle render={node}>Star</Toggle>
        </Suspense>,
      );
    });
    expect(screen.getByText("loading")).toBeInTheDocument();
    await act(async () => {
      resolve({ default: <a href="#x" className="star" /> });
    });
    const link = screen.getByText("Star");
    expect(link.tagName).toBe("A");
    expect(link).toHaveClass("star");
    expect(link).toHaveAttribute("aria-pressed", "false");
  });

  it("a rejected chunk throws to the nearest error boundary", async () => {
    silenceErrors();
    const entry = pendingLazy();
    await act(async () => {
      render(
        <Catch>
          <Suspense fallback={<p>loading</p>}>
            <Button render={entry.lazy}>Go</Button>
          </Suspense>
        </Catch>,
      );
    });
    expect(screen.getByText("loading")).toBeInTheDocument();
    await act(async () => {
      entry.reject(new Error("chunk failed"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("chunk failed");
  });

  it("a lazy that resolves to another pending lazy suspends until both resolve", async () => {
    const outer = pendingLazy();
    const inner = pendingLazy();
    const spy = silenceErrors();
    await act(async () => {
      render(
        <Suspense fallback={<p>loading</p>}>
          <Button render={outer.lazy} className="part">
            Go
          </Button>
        </Suspense>,
      );
    });
    // Settled in a microtask: React replays the part with its retained thenable state.
    await act(async () => {
      outer.resolve(inner.lazy);
    });
    expect(screen.getByText("loading")).toBeInTheDocument();
    await act(async () => {
      inner.resolve(<a href="#x" className="k" />);
    });
    const link = screen.getByText("Go");
    expect(link.tagName).toBe("A");
    expect(link).toHaveClass("part", "k");
    // No "suspended by an uncached promise": the nested thenable is not passed to `use()`.
    expect(spy.mock.calls.map((c) => String(c[0]))).toEqual([]);
  });

  it("an initializer that throws the same settled thenable again is not retried forever", () => {
    const settled = Object.assign(Promise.resolve(), { status: "fulfilled", value: undefined });
    const broken = {
      $$typeof: Symbol.for("react.lazy"),
      _payload: null,
      _init: () => {
        throw settled;
      },
    } as unknown as ReactElement<never>;
    // Outside a component `use()` would throw; here it is the part's render, so render it.
    let thrown: unknown;
    function Probe() {
      try {
        resolveRender(broken);
      } catch (error) {
        thrown = error;
      }
      return null;
    }
    render(<Probe />);
    expect(thrown).toBe(settled);
  });
});

describe("dev warning for an invalid render", () => {
  it.each([
    ["null", null],
    ["a string", "a"],
    ["a number", 1],
  ])("%s warns once and renders the default element", (what, value) => {
    const spy = silenceErrors();
    const { rerender } = render(<Button render={value as never}>Go</Button>);
    rerender(<Button render={value as never}>Go</Button>);
    expect(screen.getByRole("button", { name: "Go" }).tagName).toBe("BUTTON");
    const messages = warnings(spy);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain(`is ${what === "a number" ? "a value of type number" : what}`);
    expect(messages[0]).toContain("default <button>");
  });

  it("a lazy that resolves to a non-element warns", () => {
    const spy = silenceErrors();
    render(<Button render={resolvedLazy("text")}>Go</Button>);
    expect(screen.getByRole("button", { name: "Go" }).tagName).toBe("BUTTON");
    expect(warnings(spy)).toHaveLength(1);
    expect(warnings(spy)[0]).toContain("is a string");
  });

  it("a lazy that resolves to an array warns and renders the default, like an array", () => {
    const spy = silenceErrors();
    render(
      <>
        <Button render={resolvedLazy([<a key="a" href="#a" />])}>A</Button>
        <Button render={[<a key="b" href="#b" />] as never}>B</Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "A" }).tagName).toBe("BUTTON");
    expect(screen.getByRole("button", { name: "B" }).tagName).toBe("BUTTON");
    expect(warnings(spy)).toHaveLength(1);
    expect(warnings(spy)[0]).toContain("is an array");
  });

  it("a lazy component passed without JSX warns with the element advice", async () => {
    const spy = silenceErrors();
    const LazyLink = lazy(async () => ({
      default: function DocsLink(props: ComponentPropsWithRef<"a">) {
        return <a href="#docs" {...props} />;
      },
    }));
    await act(async () => {
      render(
        <Suspense fallback={<p>loading</p>}>
          <Button render={LazyLink as never}>Go</Button>
        </Suspense>,
      );
    });
    expect(screen.getByRole("button", { name: "Go" }).tagName).toBe("BUTTON");
    const messages = warnings(spy);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain("a lazy component (DocsLink), not an element");
    expect(messages[0]).toContain("`render={<X />}`, not `render={X}`");
  });

  it("a memo component passed without JSX warns", () => {
    const spy = silenceErrors();
    const Memo = memo(PlainButton);
    render(<Button render={Memo as never}>Go</Button>);
    expect(warnings(spy)).toHaveLength(1);
    expect(warnings(spy)[0]).toContain("a component (memo / forwardRef), not an element");
  });

  it("an element, a lazy element, a function or nothing does not warn", () => {
    const spy = silenceErrors();
    render(
      <>
        <Button render={<a href="#a" />}>A</Button>
        <Button render={resolvedLazy(<a href="#b" />)}>B</Button>
        <Button render={(props) => <button {...props} />}>C</Button>
        <Button>D</Button>
      </>,
    );
    expect(warnings(spy)).toEqual([]);
  });
});
