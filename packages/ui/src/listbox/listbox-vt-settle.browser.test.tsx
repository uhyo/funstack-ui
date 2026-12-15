// What settles when an action ends, or when a controlled value or `disabled` is replaced in a
// transition, is rendered in that transition's commit, inside the view transition a consumer's per-item
// `<ViewTransition>` starts (design/collection.md 17.11 rules 1, 4; #320). The DOM is read at the
// end of the view transition's update callback, which is the new state the browser captures.
import { render, screen } from "@testing-library/react";
import { ViewTransition, startTransition, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { leaveActEnvironment, viewTransitionFinished } from "../__tests__/browser-helpers.js";
import { deferred } from "../__tests__/helpers.js";
import { TagGroup } from "../tag-group/index.js";
import { Tree } from "../tree/index.js";
import { Listbox } from "./index.js";

type StartArg = { update?: () => unknown } | (() => unknown) | undefined;

/** Records `read()` at the end of each view transition's update callback. */
function captureAtUpdate<T>(read: () => T): { captured: T[]; restore: () => void } {
  const captured: T[] = [];
  const original = document.startViewTransition.bind(document);
  const wrap = (update: (() => unknown) | undefined) => async (): Promise<void> => {
    await update?.();
    captured.push(read());
  };
  document.startViewTransition = ((arg: StartArg) =>
    typeof arg === "function" || arg === undefined
      ? original(wrap(arg))
      : original({
          ...arg,
          update: wrap(arg.update),
        } as StartViewTransitionOptions)) as typeof document.startViewTransition;
  return {
    captured,
    restore: () => {
      document.startViewTransition = original;
    },
  };
}

const VALUES = ["a", "b", "c"];
const option = (value: string) => screen.getByTestId(`option-${value}`);
const optionState = (value: string) =>
  `${option(value).getAttribute("aria-selected")}${option(value).hasAttribute("data-pending") ? "+pending" : ""}`;

function Options(): ReactNode {
  return VALUES.map((value) => (
    <ViewTransition key={value} name={`settle-${value}`}>
      <Listbox.Option value={value} data-testid={`option-${value}`}>
        {value}
      </Listbox.Option>
    </ViewTransition>
  ));
}

const row = (value: string) => screen.getByTestId(`row-${value}`);
const rowState = (value: string) =>
  `${row(value).getAttribute("aria-selected")}${row(value).hasAttribute("data-pending") ? "+pending" : ""}`;

function Rows(): ReactNode {
  return VALUES.map((value) => (
    <ViewTransition key={value} name={`settle-row-${value}`}>
      <Tree.Item value={value}>
        <Tree.Row data-testid={`row-${value}`}>{value}</Tree.Row>
      </Tree.Item>
    </ViewTransition>
  ));
}

describe("a settled action renders inside the view transition (collection.md 17.11)", () => {
  it("Listbox: a rejected pick rolls back, and data-pending clears, in the captured state", async () => {
    const d = deferred();
    render(
      <Listbox.Root
        defaultValue="a"
        valueChangeAction={async (_next, details) => {
          await d.promise;
          details.reject();
        }}
      >
        <Listbox.List aria-label="Letters">
          <Options />
        </Listbox.List>
      </Listbox.Root>,
    );
    await viewTransitionFinished();
    leaveActEnvironment();
    option("b").click();
    await expect.poll(() => optionState("b")).toBe("true+pending");
    await viewTransitionFinished();
    const vt = captureAtUpdate(() => [optionState("a"), optionState("b")]);
    try {
      d.resolve();
      await expect.poll(() => optionState("b")).toBe("false");
      await viewTransitionFinished();
      expect(vt.captured.at(-1)).toEqual(["true", "false"]);
    } finally {
      vt.restore();
    }
  });

  it("Listbox: a resolved pick clears data-pending in the captured state", async () => {
    const d = deferred();
    render(
      <Listbox.Root defaultValue="a" valueChangeAction={() => d.promise}>
        <Listbox.List aria-label="Letters">
          <Options />
        </Listbox.List>
      </Listbox.Root>,
    );
    await viewTransitionFinished();
    leaveActEnvironment();
    option("b").click();
    await expect.poll(() => optionState("b")).toBe("true+pending");
    await viewTransitionFinished();
    const vt = captureAtUpdate(() => [optionState("a"), optionState("b")]);
    try {
      d.resolve();
      await expect.poll(() => optionState("b")).toBe("true");
      await viewTransitionFinished();
      expect(vt.captured.at(-1)).toEqual(["false", "true"]);
    } finally {
      vt.restore();
    }
  });

  it("Listbox: a controlled value replaced in the parent's transition is in the captured state", async () => {
    let setValue!: (value: string) => void;
    function Parent(): ReactNode {
      const [value, set] = useState("a");
      setValue = set;
      return (
        <Listbox.Root value={value} valueChangeAction={(next: string | null) => set(next ?? "a")}>
          <Listbox.List aria-label="Letters">
            <Options />
          </Listbox.List>
        </Listbox.Root>
      );
    }
    render(<Parent />);
    await viewTransitionFinished();
    leaveActEnvironment();
    const vt = captureAtUpdate(() => [optionState("a"), optionState("c")]);
    try {
      startTransition(() => setValue("c"));
      await expect.poll(() => optionState("c")).toBe("true");
      await viewTransitionFinished();
      expect(vt.captured.length).toBeGreaterThan(0);
      expect(vt.captured.at(-1)).toEqual(["false", "true"]);
    } finally {
      vt.restore();
    }
  });

  it("Tree: a rejected pick rolls back, and data-pending clears, in the captured state", async () => {
    const d = deferred();
    render(
      <Tree.Root
        selectionMode="single"
        defaultValue="a"
        valueChangeAction={async (_next: unknown, details: { reject(): void }) => {
          await d.promise;
          details.reject();
        }}
      >
        <Tree.List aria-label="Letters">
          <Rows />
        </Tree.List>
      </Tree.Root>,
    );
    await viewTransitionFinished();
    leaveActEnvironment();
    row("b").click();
    await expect.poll(() => rowState("b")).toBe("true+pending");
    await viewTransitionFinished();
    const vt = captureAtUpdate(() => [rowState("a"), rowState("b")]);
    try {
      d.resolve();
      await expect.poll(() => rowState("b")).toBe("false");
      await viewTransitionFinished();
      expect(vt.captured.at(-1)).toEqual(["true", "false"]);
    } finally {
      vt.restore();
    }
  });

  it("Tree: a controlled value replaced in the parent's transition is in the captured state", async () => {
    let setValue!: (value: string | null) => void;
    function Parent(): ReactNode {
      const [value, set] = useState<string | null>("a");
      setValue = set;
      return (
        <Tree.Root
          selectionMode="single"
          value={value}
          valueChangeAction={(next: string | null) => set(next ?? "a")}
        >
          <Tree.List aria-label="Letters">
            <Rows />
          </Tree.List>
        </Tree.Root>
      );
    }
    render(<Parent />);
    await viewTransitionFinished();
    leaveActEnvironment();
    const vt = captureAtUpdate(() => [rowState("a"), rowState("c")]);
    try {
      startTransition(() => setValue("c"));
      await expect.poll(() => rowState("c")).toBe("true");
      await viewTransitionFinished();
      expect(vt.captured.length).toBeGreaterThan(0);
      expect(vt.captured.at(-1)).toEqual(["false", "true"]);
    } finally {
      vt.restore();
    }
  });

  it("Listbox: disabled set in the parent's transition is in the captured state", async () => {
    let setOff!: (off: boolean) => void;
    function Parent(): ReactNode {
      const [off, set] = useState(false);
      setOff = set;
      return (
        <Listbox.Root defaultValue="a" disabled={off}>
          <Listbox.List aria-label="Letters">
            <Options />
          </Listbox.List>
        </Listbox.Root>
      );
    }
    render(<Parent />);
    await viewTransitionFinished();
    leaveActEnvironment();
    const vt = captureAtUpdate(() => option("b").getAttribute("aria-disabled"));
    try {
      startTransition(() => setOff(true));
      await expect.poll(() => option("b").getAttribute("aria-disabled")).toBe("true");
      await viewTransitionFinished();
      expect(vt.captured.length).toBeGreaterThan(0);
      expect(vt.captured.at(-1)).toBe("true");
    } finally {
      vt.restore();
    }
  });

  it("Tree: disabled set in the parent's transition is in the captured state", async () => {
    let setOff!: (off: boolean) => void;
    function Parent(): ReactNode {
      const [off, set] = useState(false);
      setOff = set;
      return (
        <Tree.Root selectionMode="single" defaultValue="a" disabled={off}>
          <Tree.List aria-label="Letters">
            <Rows />
          </Tree.List>
        </Tree.Root>
      );
    }
    render(<Parent />);
    await viewTransitionFinished();
    leaveActEnvironment();
    const vt = captureAtUpdate(() => row("b").getAttribute("aria-disabled"));
    try {
      startTransition(() => setOff(true));
      await expect.poll(() => row("b").getAttribute("aria-disabled")).toBe("true");
      await viewTransitionFinished();
      expect(vt.captured.length).toBeGreaterThan(0);
      expect(vt.captured.at(-1)).toBe("true");
    } finally {
      vt.restore();
    }
  });

  it("TagGroup: disabled set in the parent's transition is in the captured state", async () => {
    let setOff!: (off: boolean) => void;
    function Parent(): ReactNode {
      const [off, set] = useState(false);
      setOff = set;
      return (
        <TagGroup.Root removeAction={() => {}} disabled={off}>
          <TagGroup.List aria-label="Letters">
            {VALUES.map((value) => (
              <ViewTransition key={value} name={`settle-tag-${value}`}>
                <TagGroup.Tag value={value} data-testid={`tag-${value}`}>
                  {value}
                  <TagGroup.Remove aria-label={`Remove ${value}`} data-testid={`rm-${value}`} />
                </TagGroup.Tag>
              </ViewTransition>
            ))}
          </TagGroup.List>
        </TagGroup.Root>
      );
    }
    render(<Parent />);
    await viewTransitionFinished();
    leaveActEnvironment();
    const read = () => [
      screen.getByTestId("tag-b").hasAttribute("data-disabled"),
      (screen.getByTestId("rm-b") as HTMLButtonElement).disabled,
    ];
    const vt = captureAtUpdate(read);
    try {
      startTransition(() => setOff(true));
      await expect.poll(read).toEqual([true, true]);
      await viewTransitionFinished();
      expect(vt.captured.length).toBeGreaterThan(0);
      expect(vt.captured.at(-1)).toEqual([true, true]);
    } finally {
      vt.restore();
    }
  });

  it("Listbox: controlled with no action prop, a pick reverts to the parent's value in the captured state", async () => {
    render(
      <Listbox.Root value="a">
        <Listbox.List aria-label="Letters">
          <Options />
        </Listbox.List>
      </Listbox.Root>,
    );
    await viewTransitionFinished();
    leaveActEnvironment();
    const vt = captureAtUpdate(() => [optionState("a"), optionState("b")]);
    try {
      option("b").click();
      await expect.poll(() => vt.captured.length).toBeGreaterThan(0);
      await viewTransitionFinished();
      expect(optionState("b")).toBe("false");
      expect(vt.captured.at(-1)).toEqual(["true", "false"]);
    } finally {
      vt.restore();
    }
  });

  it("Tree: controlled open with no action prop, an open reverts in the captured state", async () => {
    render(
      <Tree.Root open={[]}>
        <Tree.List aria-label="Letters">
          <ViewTransition name="settle-branch">
            <Tree.Item value="p" branch>
              <Tree.Row data-testid="row-p">
                <Tree.Indicator data-testid="ind-p">›</Tree.Indicator>p
              </Tree.Row>
              <Tree.Group>
                <Tree.Item value="p/1">
                  <Tree.Row>p/1</Tree.Row>
                </Tree.Item>
              </Tree.Group>
            </Tree.Item>
          </ViewTransition>
        </Tree.List>
      </Tree.Root>,
    );
    await viewTransitionFinished();
    leaveActEnvironment();
    const read = () => screen.getByTestId("row-p").hasAttribute("data-open");
    const vt = captureAtUpdate(read);
    try {
      screen.getByTestId("ind-p").click();
      await expect.poll(() => vt.captured.length).toBeGreaterThan(0);
      await viewTransitionFinished();
      expect(read()).toBe(false);
      expect(vt.captured.at(-1)).toBe(false);
    } finally {
      vt.restore();
    }
  });
});
