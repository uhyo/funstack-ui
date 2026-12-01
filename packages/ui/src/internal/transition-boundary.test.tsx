// Conventions 5.1 and issue #35: a part renders `<ViewTransition>` only when the consumer passes
// `transition`. react-dom starts a document view transition whenever a boundary mounts or is
// revealed by `<Activity>` in a transition-lane commit, even with "none"
// (docs/research/view-transition-mount-cost.md).
//
// jsdom has no `startViewTransition`. Each test installs a stub that records the call and throws:
// react-dom catches the throw and commits synchronously, exactly as in a browser without the API,
// so the count is the number of document view transitions a real engine would have started.
// The `"none"` rows assert react-dom 19.3's current behaviour (a mount or reveal starts one); if a
// React release makes "none" free on enter, they fail and the rule can be revisited.
import { act, render, screen, waitFor } from "@testing-library/react";
import {
  addTransitionType,
  isValidElement,
  startTransition,
  useState,
  ViewTransition,
} from "react";
import type { ReactElement, ReactNode, ViewTransitionClass } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import { setupUser, silenceErrors } from "../__tests__/helpers.js";
import { Accordion } from "../accordion/index.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Tabs } from "../tabs/index.js";
import { useTransitionBoundary } from "./transition-boundary.js";
import { instanceTransitionType } from "./transition-types.js";

let calls: Mock<() => never>;

beforeEach(() => {
  calls = vi.fn<() => never>(() => {
    throw new Error("startViewTransition stub");
  });
  Object.defineProperty(document, "startViewTransition", { configurable: true, value: calls });
});

afterEach(() => {
  Reflect.deleteProperty(document, "startViewTransition");
});

describe("useTransitionBoundary (conventions 5.1, #242)", () => {
  const TYPE = instanceTransitionType("_r_1_");
  type BoundaryProps = { default: unknown; enter?: unknown; exit?: unknown; children: unknown };
  let rendered: ReactNode[] = [];
  const node = <span />;
  function Part({
    transition,
    value = "a",
    tick: _tick,
  }: {
    transition?: ViewTransitionClass;
    value?: string;
    tick?: number;
  }) {
    const out = useTransitionBoundary("Thing.Part", transition, TYPE, node, value);
    rendered.push(out);
    return out;
  }
  const last = () => rendered.at(-1) as ReactElement<BoundaryProps>;

  beforeEach(() => {
    rendered = [];
  });

  it("instanceTransitionType escapes what a CSS identifier cannot hold", () => {
    expect(TYPE).toBe("fsui-i-_5f_r_5f_1_5f_");
    expect(instanceTransitionType("_r_1_", "a b")).toBe("fsui-i-_5f_r_5f_1_5f_-a_20_b");
    expect(instanceTransitionType("«r1»")).toMatch(/^fsui-i-[A-Za-z0-9_-]+$/);
    // `-` is escaped, so the id / key separator cannot be forged.
    expect(instanceTransitionType("a-b")).not.toBe(instanceTransitionType("a", "b"));
    expect(instanceTransitionType("a", "b-c")).not.toBe(instanceTransitionType("a-b", "c"));
  });

  it("returns the node itself when transition is undefined", () => {
    render(<Part />);
    expect(rendered.at(-1)).toBe(node);
  });

  it.each(["fade", "auto"])(
    "a string %j is a type map keyed on the owner's instance type in the render where the value changed, plus enter and exit",
    (transition) => {
      const { rerender } = render(<Part transition={transition} value="a" />);
      // A mount is not live: enter / exit animate mounts.
      expect(last().props.default).toBe("none");
      rendered = [];
      rerender(<Part transition={transition} value="b" />);
      const live = rendered[0] as ReactElement<BoundaryProps>;
      expect(isValidElement(live)).toBe(true);
      expect(live.type).toBe(ViewTransition);
      expect(live.props.default).toEqual({ [TYPE]: transition, default: "none" });
      expect(live.props.enter).toBe(transition);
      expect(live.props.exit).toBe(transition);
      expect(live.props.children).toBe(node);
      // The passive effect after that commit resets it: "none" in the next render.
      expect(last().props.default).toBe("none");
      expect(last().props.enter).toBe(transition);
    },
  );

  it("a value that changes again before it settled is live again in that render", () => {
    const { rerender } = render(<Part transition="fade" value="a" />);
    for (const value of ["b", "c", "b"]) {
      rendered = [];
      rerender(<Part transition="fade" value={value} />);
      expect((rendered[0] as ReactElement<BoundaryProps>).props.default).toEqual({
        [TYPE]: "fade",
        default: "none",
      });
      expect(last().props.default).toBe("none");
    }
    // An unchanged value is not live.
    rendered = [];
    rerender(<Part transition="fade" value="b" tick={1} />);
    expect(rendered.every((r) => (r as ReactElement<BoundaryProps>).props.default === "none")).toBe(
      true,
    );
  });

  it.each<ViewTransitionClass>([
    "none",
    { "fsui-tabs": "slide", default: "none" },
    { default: "fade" },
  ])("%j is forwarded as default, nothing else, whatever the value does", (transition) => {
    const { rerender } = render(<Part transition={transition} value="a" />);
    for (const el of [last(), (rerender(<Part transition={transition} value="b" />), last())]) {
      expect(el.type).toBe(ViewTransition);
      expect(el.props.default).toBe(transition);
      expect(el.props).not.toHaveProperty("enter");
      expect(el.props).not.toHaveProperty("exit");
    }
  });

  it("the map built from a string keeps its identity across live renders, and changes with the string", () => {
    const { rerender } = render(<Part transition="fade" value="a" tick={0} />);
    rendered = [];
    rerender(<Part transition="fade" value="b" tick={1} />);
    const first = (rendered[0] as ReactElement<BoundaryProps>).props.default;
    rendered = [];
    rerender(<Part transition="fade" value="c" tick={2} />);
    expect((rendered[0] as ReactElement<BoundaryProps>).props.default).toBe(first);
    rendered = [];
    rerender(<Part transition="slide" value="d" tick={3} />);
    const slide = (rendered[0] as ReactElement<BoundaryProps>).props.default;
    expect(slide).not.toBe(first);
    expect(slide).toEqual({ [TYPE]: "slide", default: "none" });
  });
});

describe("react-dom behaviour the rule relies on", () => {
  it("addTransitionType in a transition without any boundary starts no view transition", async () => {
    function App() {
      const [n, setN] = useState(0);
      return (
        <button
          type="button"
          onClick={() =>
            startTransition(() => {
              addTransitionType("fsui-test");
              setN((v) => v + 1);
            })
          }
        >
          {n === 0 ? "zero" : <em>more</em>}
        </button>
      );
    }
    const user = setupUser();
    render(<App />);
    await user.click(screen.getByRole("button"));
    await waitFor(() => expect(screen.getByText("more")).toBeInTheDocument());
    expect(calls).not.toHaveBeenCalled();
  });

  it("a 'none' boundary mounting in a transition starts one (react-dom 19.3)", async () => {
    const { mount } = mountInTransition(
      <ViewTransition default="none">
        <span>x</span>
      </ViewTransition>,
    );
    await mount();
    expect(calls).toHaveBeenCalled();
  });
});

/** A "show" button that flips `show` in a transition, as an action's settle would. */
function ShowHost({ part }: { part: (show: boolean) => ReactNode }) {
  const [show, setShow] = useState(false);
  return (
    <>
      <button type="button" onClick={() => startTransition(() => setShow(true))}>
        show
      </button>
      {part(show)}
    </>
  );
}

/** Renders `node` inside an existing container once a transition flips `show`. */
function mountInTransition(node: ReactNode) {
  const user = setupUser();
  render(<ShowHost part={(show) => <div data-testid="host">{show && node}</div>} />);
  return {
    mount: async () => {
      await user.click(screen.getByRole("button", { name: "show" }));
      await waitFor(() => expect(screen.getByTestId("host")).not.toBeEmptyDOMElement());
    },
  };
}

describe("parts mounting at the top of an inserted subtree", () => {
  const parts: [string, (t: ViewTransitionClass | undefined) => ReactNode][] = [
    ["Button", (t) => <Button transition={t}>B</Button>],
  ];

  describe.each(parts)("%s", (_name, part) => {
    it("without transition: no view transition", async () => {
      const { mount } = mountInTransition(part(undefined));
      await mount();
      expect(calls).not.toHaveBeenCalled();
    });

    it('with transition="none": the boundary exists and its mount starts one', async () => {
      const { mount } = mountInTransition(part("none"));
      await mount();
      expect(calls).toHaveBeenCalled();
    });
  });

  const grouped: [string, (t: ViewTransitionClass | undefined, show: boolean) => ReactNode][] = [
    [
      "Accordion.Item",
      (t, show) => (
        <Accordion.Root defaultValue={[]}>
          <Accordion.Item value="a">
            <Accordion.Trigger>A</Accordion.Trigger>
          </Accordion.Item>
          {show && (
            <Accordion.Item value="b" transition={t} data-testid="added">
              <Accordion.Trigger>B</Accordion.Trigger>
            </Accordion.Item>
          )}
        </Accordion.Root>
      ),
    ],
  ];

  describe.each(grouped)("%s", (_name, part) => {
    it("without transition: no view transition", async () => {
      const user = setupUser();
      render(<ShowHost part={(show) => part(undefined, show)} />);
      await user.click(screen.getByRole("button", { name: "show" }));
      await screen.findByTestId("added");
      expect(calls).not.toHaveBeenCalled();
    });

    it('with transition="none": the boundary exists and its mount starts one', async () => {
      const user = setupUser();
      render(<ShowHost part={(show) => part("none", show)} />);
      await user.click(screen.getByRole("button", { name: "show" }));
      await screen.findByTestId("added");
      expect(calls).toHaveBeenCalled();
    });
  });
});

describe("Tabs switch", () => {
  describe.each([false, true] as const)("keepMounted={%s}", (keepMounted) => {
    const tree = (transition: ViewTransitionClass | undefined) => (
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="x">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" keepMounted={keepMounted} transition={transition}>
          Alpha
        </Tabs.Panel>
        <Tabs.Panel value="b" keepMounted={keepMounted} transition={transition}>
          Beta
        </Tabs.Panel>
      </Tabs.Root>
    );

    it("without transition: no view transition (the switch still adds fsui-tabs types)", async () => {
      const user = setupUser();
      render(tree(undefined));
      await user.click(screen.getByRole("tab", { name: "B" }));
      await waitFor(() => expect(screen.getByText("Beta")).toBeVisible());
      expect(calls).not.toHaveBeenCalled();
    });

    it('with transition="none": the panel mount or reveal starts one', async () => {
      const user = setupUser();
      render(tree("none"));
      await user.click(screen.getByRole("tab", { name: "B" }));
      await waitFor(() => expect(screen.getByText("Beta")).toBeVisible());
      expect(calls).toHaveBeenCalled();
    });
  });

  it('keepMounted="until-found" with transition="none": an update only, none started', async () => {
    const user = setupUser();
    render(
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="x">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" keepMounted="until-found" transition="none">
          Alpha
        </Tabs.Panel>
        <Tabs.Panel value="b" keepMounted="until-found" transition="none">
          Beta
        </Tabs.Panel>
      </Tabs.Root>,
    );
    await user.click(screen.getByRole("tab", { name: "B" }));
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "B" })).toHaveAttribute("aria-selected", "true"),
    );
    expect(calls).not.toHaveBeenCalled();
  });
});

describe("Accordion", () => {
  const tree = (transition: ViewTransitionClass | undefined, inner?: ReactNode) => (
    <Accordion.Root defaultValue={[]}>
      <Accordion.Item value="a" transition={transition}>
        <Accordion.Trigger>A</Accordion.Trigger>
        <Accordion.Panel transition={transition}>{inner ?? "Alpha"}</Accordion.Panel>
      </Accordion.Item>
    </Accordion.Root>
  );

  it("expanding without transition starts no view transition", async () => {
    const user = setupUser();
    render(tree(undefined));
    await user.click(screen.getByText("A"));
    await waitFor(() => expect(screen.getByText("A").closest("details")).toHaveAttribute("open"));
    expect(calls).not.toHaveBeenCalled();
  });

  it('expanding with transition="none" is an update of always-mounted boundaries: none started', async () => {
    const user = setupUser();
    render(tree("none"));
    await user.click(screen.getByText("A"));
    await waitFor(() => expect(screen.getByText("A").closest("details")).toHaveAttribute("open"));
    expect(calls).not.toHaveBeenCalled();
  });

  it("JS-free mode renders no boundary even with transition set", async () => {
    silenceErrors();
    const { mount } = mountInTransition(
      <Accordion.Root>
        <Accordion.Item value="a" transition="none">
          <Accordion.Trigger>A</Accordion.Trigger>
          <Accordion.Panel transition="none">Alpha</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>,
    );
    // The Root renders no DOM element of its own, so the Item would be the top of the inserted
    // subtree: a boundary there would start a view transition.
    await mount();
    await waitFor(() => expect(screen.getByText("Alpha")).toBeInTheDocument());
    expect(calls).not.toHaveBeenCalled();
  });
});

describe("Dialog", () => {
  // A simple open mounts content under the always-mounted `<dialog>` (a host element), so only a
  // boundary inside the content (here a nested Dialog's Popup) is the top of the inserted subtree.
  const tree = (transition: ViewTransitionClass | undefined) => (
    <Dialog.Root defaultOpen={false}>
      <Dialog.Trigger>Outer</Dialog.Trigger>
      <Dialog.Popup aria-label="outer" transition={transition}>
        <Dialog.Root defaultOpen={false}>
          <Dialog.Trigger>Inner</Dialog.Trigger>
          <Dialog.Popup aria-label="inner" transition={transition}>
            inner content
          </Dialog.Popup>
        </Dialog.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );

  it("opening (with a nested Dialog inside) without transition starts no view transition", async () => {
    const user = setupUser();
    render(tree(undefined));
    await user.click(screen.getByRole("button", { name: "Outer" }));
    await user.click(await screen.findByRole("button", { name: "Inner" }));
    await waitFor(() => expect(screen.getByText("inner content")).toBeInTheDocument());
    expect(calls).not.toHaveBeenCalled();
  });

  it('with transition="none" a closed nested Popup mounting with the outer content starts none (two-step mount, #257)', async () => {
    const user = setupUser();
    render(tree("none"));
    await user.click(screen.getByRole("button", { name: "Outer" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Inner" })).toBeInTheDocument());
    await waitFor(() =>
      expect(document.querySelector('dialog[aria-label="inner"]')).toBeInTheDocument(),
    );
    expect(calls).not.toHaveBeenCalled();
  });

  it('with transition="none" a nested Popup that is open when it mounts with the outer content starts one (its enter)', async () => {
    const user = setupUser();
    render(
      <Dialog.Root defaultOpen={false}>
        <Dialog.Trigger>Outer</Dialog.Trigger>
        <Dialog.Popup aria-label="outer" transition="none">
          <Dialog.Root defaultOpen>
            <Dialog.Popup aria-label="inner" transition="none">
              inner content
            </Dialog.Popup>
          </Dialog.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await user.click(screen.getByRole("button", { name: "Outer" }));
    await waitFor(() => expect(screen.getByText("inner content")).toBeInTheDocument());
    expect(calls).toHaveBeenCalled();
  });

  it.each([false, true])(
    'a plain open with transition="none" (keepMounted={%s}) starts none: the <dialog> shields the content',
    async (keepMounted) => {
      const user = setupUser();
      render(
        <Dialog.Root defaultOpen={false}>
          <Dialog.Trigger>Open</Dialog.Trigger>
          <Dialog.Popup aria-label="d" transition="none" keepMounted={keepMounted}>
            <p>hello</p>
          </Dialog.Popup>
        </Dialog.Root>,
      );
      await user.click(screen.getByRole("button", { name: "Open" }));
      await waitFor(() => expect(screen.getByText("hello")).toBeInTheDocument());
      expect(calls).not.toHaveBeenCalled();
    },
  );
});

describe("transition is static", () => {
  const panels = (transition: ViewTransitionClass | undefined) => (
    <Tabs.Root defaultValue="a">
      <Tabs.List aria-label="x">
        <Tabs.Tab value="a">A</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="a" transition={transition}>
        <input aria-label="field" />
      </Tabs.Panel>
    </Tabs.Root>
  );

  it("undefined to a value remounts the part's element and warns once in development", async () => {
    const error = silenceErrors();
    const { rerender } = render(panels(undefined));
    const before = screen.getByRole("tabpanel");
    await act(async () => rerender(panels("fade")));
    expect(screen.getByRole("tabpanel")).not.toBe(before);
    await act(async () => rerender(panels(undefined)));
    await act(async () => rerender(panels("fade")));
    const messages = error.mock.calls.map((c) => String(c[0]));
    expect(messages.filter((m) => m.includes("Tabs.Panel: `transition` changed"))).toHaveLength(1);
  });

  it('"none" to a class keeps the boundary: no remount, no warning', async () => {
    const error = silenceErrors();
    const { rerender } = render(panels("none"));
    const before = screen.getByRole("tabpanel");
    await act(async () => rerender(panels("fade")));
    expect(screen.getByRole("tabpanel")).toBe(before);
    expect(error).not.toHaveBeenCalled();
  });

  it("the warning names the part", async () => {
    const error = silenceErrors();
    const { rerender } = render(<Button>B</Button>);
    await act(async () => rerender(<Button transition="fade">B</Button>));
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining("Button: `transition` changed between undefined and a value"),
    );
  });
});
