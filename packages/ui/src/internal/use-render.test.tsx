// The ref `useRender` gives a part's element (conventions 1.4 "Merged refs", #321): on the part's
// own host element one ref is passed through and none gives none; two refs, a `render` element or
// a function-form `render` get the memoised merge (a component there may call it with `null`).
import { render } from "@testing-library/react";
import { createRef, isValidElement } from "react";
import type { ReactNode, Ref } from "react";
import { describe, expect, it } from "vitest";
import { PlainButton } from "../__tests__/helpers.js";
import { useRender } from "./use-render.js";
import type { RenderProp } from "./types.js";

type Render = RenderProp<{ ref?: Ref<unknown> }, object> | undefined;

/** Renders a part with these refs and returns the `ref` its element got, per render. */
function elementRefs(
  own: Ref<unknown> | undefined,
  consumer: Ref<unknown> | undefined,
  how: Render,
) {
  const seen: unknown[] = [];
  function Part({ version }: { version: number }): ReactNode {
    const element = useRender<{ ref?: Ref<unknown> }, object>({
      defaultElement: "div",
      render: how,
      state: {},
      className: undefined,
      style: undefined,
      children: version,
      props: { ref: consumer },
      ref: own,
    });
    // The function form receives the ref in its props instead.
    if (isValidElement<{ ref?: unknown }>(element)) seen.push(element.props.ref);
    return element;
  }
  const result = render(<Part version={0} />);
  result.rerender(<Part version={1} />);
  result.unmount();
  return seen;
}

describe("useRender's element ref", () => {
  const own = createRef<HTMLElement>();
  const ownCallback = (_node: unknown) => {};
  const consumer = createRef<HTMLElement>();

  it("on the host element, one ref is passed through as it is", () => {
    expect(elementRefs(own, undefined, undefined)).toEqual([own, own]);
    expect(elementRefs(undefined, consumer, undefined)).toEqual([consumer, consumer]);
    const callbacks = elementRefs(ownCallback, undefined, undefined);
    expect(callbacks[0]).toBe(ownCallback);
    expect(callbacks[1]).toBe(ownCallback);
  });

  it("on the host element, no ref gives none", () => {
    expect(elementRefs(undefined, undefined, undefined)).toEqual([undefined, undefined]);
  });

  it("two refs are merged into one callback, stable across renders, attaching both", () => {
    const own = createRef<HTMLElement>();
    const consumer = createRef<HTMLElement>();
    const seen: unknown[] = [];
    function Part({ version }: { version: number }): ReactNode {
      const element = useRender<{ ref?: Ref<unknown> }, object>({
        defaultElement: "div",
        render: undefined,
        state: {},
        className: undefined,
        style: undefined,
        children: version,
        props: { ref: consumer, "data-testid": "p" } as { ref?: Ref<unknown> },
        ref: own,
      });
      if (isValidElement<{ ref?: unknown }>(element)) seen.push(element.props.ref);
      return element;
    }
    const result = render(<Part version={0} />);
    result.rerender(<Part version={1} />);
    expect(typeof seen[0]).toBe("function");
    expect(seen[0]).not.toBe(own);
    expect(seen[1]).toBe(seen[0]);
    const node = result.getByTestId("p");
    expect(own.current).toBe(node);
    expect(consumer.current).toBe(node);
  });

  it("a render element or a function-form render keeps the merge, even for one ref", () => {
    for (const how of [<PlainButton key="c" />, <div key="d" />]) {
      const refs = elementRefs(ownCallback, undefined, how);
      expect(typeof refs[0]).toBe("function");
      expect(refs[0]).not.toBe(ownCallback);
      expect(refs[1]).toBe(refs[0]);
    }
    const received: unknown[] = [];
    const fn: Render = (props) => {
      received.push(props.ref);
      return <div ref={props.ref as Ref<HTMLDivElement>} />;
    };
    elementRefs(ownCallback, undefined, fn);
    expect(typeof received[0]).toBe("function");
    expect(received[0]).not.toBe(ownCallback);
    expect(received[1]).toBe(received[0]);
  });
});
