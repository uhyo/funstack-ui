// Listbox in the three engines (design/components/listbox.md 10, the browser rows of the #319
// test plan in design/CHANGELOG.md): the List's hand-over and `:focus-visible`, Shift+Tab out of
// an option after a re-render of the List, the focus repair on removal with no `focusout`
// towards `<body>`, a keyed reorder of the focused option, scrolling with `block: "nearest"`,
// the Tab order of a scrolling List (the #296 rows adapted), a Shift+press without a text
// selection, a real Suspense boundary, axe, and the script-time budget of 3,000 options.
import { act, render, screen } from "@testing-library/react";
import { Suspense, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { axeViolations } from "../__tests__/axe.js";
import { settle } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { supportsFocusVisibleOption } from "../__tests__/engine.js";
import { createSuspender } from "../__tests__/helpers.js";
import { Listbox } from "./index.js";

const NAMES = Array.from({ length: 40 }, (_, i) => `Person ${i + 1}`);
const FRUITS = ["Apple", "Banana", "Cherry", "Date", "Elderberry"];

const byId = (id: string) => screen.getByTestId(id);
const opt = (v: string) => byId(`opt-${v}`);
const list = () => screen.getByRole("listbox");
const active = () => document.activeElement;

function Frame({ children }: { children: ReactNode }): ReactNode {
  return (
    <div style={{ padding: 20 }}>
      <button type="button" data-testid="before">
        Before
      </button>
      <div style={{ margin: "10px 0" }}>{children}</div>
      <button type="button" data-testid="after">
        After
      </button>
    </div>
  );
}

function People({
  multiple = false,
  scroll = true,
}: {
  multiple?: boolean;
  scroll?: boolean;
}): ReactNode {
  const options = NAMES.map((n) => (
    <Listbox.Option key={n} value={n} data-testid={`opt-${n}`}>
      {n}
    </Listbox.Option>
  ));
  const style = scroll ? { maxBlockSize: "10rem", overflow: "auto", padding: 12 } : undefined;
  return (
    <Frame>
      {multiple ? (
        <Listbox.Root selectionMode="multiple">
          <Listbox.Label>People</Listbox.Label>
          <Listbox.List style={style}>{options}</Listbox.List>
        </Listbox.Root>
      ) : (
        <Listbox.Root>
          <Listbox.Label>People</Listbox.Label>
          <Listbox.List style={style}>{options}</Listbox.List>
        </Listbox.Root>
      )}
    </Frame>
  );
}

describe("Listbox (browser)", () => {
  describe("the List's hand-over (collection.md 17.4 rules 2, 5)", () => {
    it("Tab: the entry option has focus and matches :focus-visible", async () => {
      render(<People />);
      await user.click(byId("before"));
      await user.tab();
      expect(active()).toBe(opt("Person 1"));
      expect(opt("Person 1").matches(":focus-visible")).toBe(true);
      expect(list().getAttribute("tabindex")).toBe("-1");
    });

    it("a press on the List's padding hands focus on without the ring", async () => {
      render(<People />);
      await user.click(list(), { position: { x: 4, y: 4 } });
      expect(active()).toBe(opt("Person 1"));
      if (supportsFocusVisibleOption) {
        expect(opt("Person 1").matches(":focus-visible")).toBe(false);
      }
    });

    it("Shift+Tab from an option leaves the Listbox, also after a re-render of the List", async () => {
      render(<People multiple />);
      await user.click(byId("before"));
      await user.tab();
      await user.keyboard("{ArrowDown} ");
      // The pick re-rendered the List (`data-pending`, the hidden inputs): the DOM-written
      // `tabindex="-1"` survives it.
      expect(opt("Person 2").getAttribute("aria-selected")).toBe("true");
      expect(list().getAttribute("tabindex")).toBe("-1");
      await user.tab({ shift: true });
      expect(active()).toBe(byId("before"));
      expect(list().getAttribute("tabindex")).toBe("0");
      await user.tab();
      expect(active()).toBe(opt("Person 2"));
    });
  });

  describe("Tab order with a scrolling List (#296 adapted)", () => {
    it("the List is the one Tab stop: Tab goes Before → option → After, and back", async () => {
      render(<People />);
      await user.click(byId("before"));
      await user.tab();
      expect(active()).toBe(opt("Person 1"));
      await user.keyboard("{End}");
      await user.tab();
      expect(active()).toBe(byId("after"));
      await user.tab({ shift: true });
      expect(active()).toBe(opt("Person 40"));
      await user.tab({ shift: true });
      expect(active()).toBe(byId("before"));
    });

    it("axe: no violation for a scrolling List", async () => {
      render(<People />);
      expect(await axeViolations(byId("before").parentElement!)).toEqual([]);
    });
  });

  describe("scrolling (17.4 rule 5)", () => {
    it("a move scrolls the List by the smallest amount and leaves the page still", async () => {
      render(<People />);
      await user.click(byId("before"));
      await user.tab();
      const pageY = window.scrollY;
      expect(list().scrollTop).toBe(0);
      await user.keyboard("{ArrowDown}{ArrowDown}");
      // Still visible: nothing scrolls.
      expect(list().scrollTop).toBe(0);
      expect(window.scrollY).toBe(pageY);
      await user.keyboard("{End}");
      const box = list().getBoundingClientRect();
      const item = opt("Person 40").getBoundingClientRect();
      expect(item.bottom).toBeLessThanOrEqual(box.bottom + 1);
      expect(item.top).toBeGreaterThanOrEqual(box.top - 1);
      expect(window.scrollY).toBe(pageY);
      // "nearest": Home scrolls back until the first option's top meets the scrollport's top
      // (the List's padding stays scrolled out), not to the centre.
      await user.keyboard("{Home}");
      expect(opt("Person 1").getBoundingClientRect().top).toBeCloseTo(
        list().getBoundingClientRect().top + list().clientTop,
        0,
      );
    });
  });

  describe("focus repair (17.5)", () => {
    function Removable(): ReactNode {
      const [items, setItems] = useState(FRUITS);
      return (
        <div data-testid="wrapper">
          <button type="button" data-testid="remove" onClick={() => setItems(items.slice(1))}>
            Remove first
          </button>
          <Listbox.Root selectionMode="multiple">
            <Listbox.List aria-label="Fruits">
              {items.map((f) => (
                <Listbox.Option key={f} value={f} data-testid={`opt-${f}`}>
                  {f}
                </Listbox.Option>
              ))}
            </Listbox.List>
          </Listbox.Root>
        </div>
      );
    }

    it("the focused option removed: focus is on the next option before the next frame; no focusout towards <body>", async () => {
      render(<Removable />);
      const outs: (EventTarget | null)[] = [];
      byId("wrapper").addEventListener("focusout", (e) => outs.push(e.relatedTarget));
      act(() => opt("Apple").focus());
      // Remove from a script while the option keeps focus (a click would move focus first).
      act(() => byId("remove").click());
      expect(active()).toBe(opt("Banana"));
      await new Promise((r) => requestAnimationFrame(r));
      expect(active()).toBe(opt("Banana"));
      // Through the List (focus leaves the option before it leaves the DOM), then to Banana.
      expect(outs).toEqual([list(), opt("Banana")]);
      expect(list().getAttribute("tabindex")).toBe("-1");
    });
  });

  describe("a keyed reorder of the focused option (17.4 rule 7)", () => {
    it("keeps focus, the List's tabindex and the selection", async () => {
      function Reorder(): ReactNode {
        const [items, setItems] = useState(FRUITS);
        return (
          <>
            <button
              type="button"
              data-testid="reverse"
              onClick={() => setItems([...items].reverse())}
            >
              Reverse
            </button>
            <Listbox.Root selectionMode="multiple" defaultValue={["Cherry"]}>
              <Listbox.List aria-label="Fruits">
                {items.map((f) => (
                  <Listbox.Option key={f} value={f} data-testid={`opt-${f}`}>
                    {f}
                  </Listbox.Option>
                ))}
              </Listbox.List>
            </Listbox.Root>
          </>
        );
      }
      render(<Reorder />);
      act(() => opt("Banana").focus());
      act(() => byId("reverse").click());
      await settle(() => {
        expect(opt("Banana").parentElement!.firstElementChild).toBe(opt("Elderberry"));
      });
      if (active() !== opt("Banana")) {
        // An engine that drops focus when the element moves: recorded, then the row stops here.
        throw new Error(`focus after the reorder: ${String(active()?.outerHTML.slice(0, 60))}`);
      }
      expect(list().getAttribute("tabindex")).toBe("-1");
      expect(opt("Cherry").getAttribute("aria-selected")).toBe("true");
      await user.keyboard("{ArrowDown}");
      expect(active()).toBe(opt("Apple"));
    });
  });

  describe("pointer (17.6 rule 5)", () => {
    it("a Shift+click extends the range and selects no text", async () => {
      render(<People multiple scroll={false} />);
      await user.click(opt("Person 2"));
      await userEvent.keyboard("{Shift>}");
      try {
        await user.click(opt("Person 5"));
      } finally {
        await userEvent.keyboard("{/Shift}");
      }
      expect(active()).toBe(opt("Person 5"));
      expect(
        ["Person 2", "Person 3", "Person 4", "Person 5"].every(
          (n) => opt(n).getAttribute("aria-selected") === "true",
        ),
      ).toBe(true);
      expect(window.getSelection()?.toString() ?? "").toBe("");
    });
  });

  describe("loading (17.8)", () => {
    it("a real Suspense boundary: aria-busy, focus waits on the List, then hands on", async () => {
      const suspender = createSuspender();
      // Rendered in an awaited act: React schedules no retry for a suspension inside a sync one.
      await act(async () => {
        render(
          <Frame>
            <Listbox.Root defaultValue="Cherry">
              <Listbox.Label>Fruits</Listbox.Label>
              <Listbox.List>
                <Suspense fallback={<Listbox.Status>Loading…</Listbox.Status>}>
                  <suspender.Suspender value="fruits" />
                  {FRUITS.map((f) => (
                    <Listbox.Option key={f} value={f} data-testid={`opt-${f}`}>
                      {f}
                    </Listbox.Option>
                  ))}
                </Suspense>
              </Listbox.List>
              <Listbox.Empty>No fruit</Listbox.Empty>
            </Listbox.Root>
          </Frame>,
        );
      });
      expect(list().getAttribute("aria-busy")).toBe("true");
      expect(await axeViolations(list().parentElement!)).toEqual([]);
      await user.click(byId("before"));
      await user.tab();
      expect(active()).toBe(list());
      await act(async () => suspender.resolve("fruits", ""));
      await settle(() => {
        expect(active()).toBe(opt("Cherry"));
      });
      expect(list().hasAttribute("aria-busy")).toBe(false);
    });

    it("axe: no violation for an empty List with Empty", async () => {
      render(
        <div data-testid="box">
          <Listbox.Root>
            <Listbox.Label>Fruits</Listbox.Label>
            <Listbox.List />
            <Listbox.Empty>No fruit</Listbox.Empty>
          </Listbox.Root>
        </div>,
      );
      expect(await axeViolations(byId("box"))).toEqual([]);
    });

    it("axe: no violation for a multiple List with a selection, a group and a disabled option", async () => {
      render(
        <div data-testid="box">
          <Listbox.Root selectionMode="multiple" defaultValue={["a"]} required>
            <Listbox.Label>Letters</Listbox.Label>
            <Listbox.List>
              <Listbox.Group>
                <Listbox.GroupLabel>Vowels</Listbox.GroupLabel>
                <Listbox.Option value="a">A</Listbox.Option>
                <Listbox.Option value="e" disabled>
                  E
                </Listbox.Option>
              </Listbox.Group>
              <Listbox.Option value="b">B</Listbox.Option>
            </Listbox.List>
          </Listbox.Root>
        </div>,
      );
      expect(await axeViolations(byId("box"))).toEqual([]);
    });
  });

  describe("3,000 options (17.8)", () => {
    it("an arrow key renders no option; a toggle renders the content of the toggled one only", async () => {
      const many = Array.from({ length: 3000 }, (_, i) => `item-${i}`);
      const rendered: string[] = [];
      render(
        <Listbox.Root selectionMode="multiple">
          <Listbox.List aria-label="Many" style={{ maxBlockSize: "20rem", overflow: "auto" }}>
            {many.map((v) => (
              <Listbox.Option key={v} value={v} data-testid={`opt-${v}`}>
                {() => {
                  rendered.push(v);
                  return v;
                }}
              </Listbox.Option>
            ))}
          </Listbox.List>
        </Listbox.Root>,
      );
      act(() => opt("item-0").focus());
      const key = (k: string) =>
        new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true });
      act(() => {
        opt("item-0").dispatchEvent(key("ArrowDown"));
      });
      rendered.length = 0;
      const arrowStart = performance.now();
      act(() => {
        opt("item-1").dispatchEvent(key("ArrowDown"));
      });
      const arrow = performance.now() - arrowStart;
      expect(active()).toBe(opt("item-2"));
      expect(rendered).toEqual([]);
      const toggleStart = performance.now();
      act(() => {
        opt("item-2").click();
      });
      const toggle = performance.now() - toggleStart;
      expect(opt("item-2").getAttribute("aria-selected")).toBe("true");
      expect(new Set(rendered)).toEqual(new Set(["item-2"]));
      // Development React; Firefox's development build takes about 350 ms for any context change
      // seen by 3,000 components, so the toggle's time is recorded, not bounded
      // (memo/developer/issue-319.md).
      console.info(`Listbox 3000: arrow ${arrow.toFixed(1)} ms, toggle ${toggle.toFixed(1)} ms`);
      // The render count above is the real check; this bound only catches a gross regression
      // (an arrow that re-renders the list). 50 ms flaked on WebKit in CI (exactly 50 ms).
      expect(arrow).toBeLessThan(250);
    });
  });
});
