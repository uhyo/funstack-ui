// Tab out of a Combobox or MultiSelect whose listbox scrolls (#296; combobox.md 5.4 and 8,
// multi-select.md B.4). Chromium and Firefox make a scrolling element with no focusable content a
// Tab stop; WebKit does not. The List and the Popup are `tabindex="-1"`, so Tab from the focus
// surface (the Input, the Trigger) goes on to the next field and the listbox closes: one
// `"dismiss"` fact named by the `focusout`. A scroller of the consumer's inside the Popup can still
// be a Tab stop; focus leaving it closes the listbox the same way (the Popup's own `focusout`).
// The CSS is the docs' (`packages/docs/src/examples/combobox.css`, `multi-select.css`): the
// scroll on the List, `max-block-size: 16rem`; the rows also put it on the Popup. axe reports no
// `scrollable-region-focusable` for either.
import { render, screen } from "@testing-library/react";
import type { CSSProperties, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { axeViolations } from "../__tests__/axe.js";
import { quietPeriod, settle } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { browserName } from "../__tests__/engine.js";
import { Combobox } from "../combobox/index.js";
import type { ComboboxOpenChangeDetails } from "../combobox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import type { MultiSelectOpenChangeDetails } from "../multi-select/index.js";

type Fact = (
  next: boolean,
  details: ComboboxOpenChangeDetails | MultiSelectOpenChangeDetails,
) => void;

const NAMES = Array.from({ length: 40 }, (_, i) => `Person ${i + 1}`);

/** Where the scroll is: the docs' List, the Popup, or a wrapper of the consumer's around the List. */
type Scroll = "list" | "popup" | "wrapper";

const SCROLL: CSSProperties = { maxBlockSize: "16rem", overflow: "auto" };
const POPUP: CSSProperties = { margin: 0, inset: "auto", padding: 0, border: "1px solid" };

function Frame({ children }: { children: ReactNode }) {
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

function ComboboxTree({ scroll, onOpenChange }: { scroll: Scroll; onOpenChange: Fact }) {
  const list = (
    <Combobox.List data-testid="list" style={scroll === "list" ? SCROLL : undefined}>
      {({ query }) =>
        NAMES.filter((n) => n.toLowerCase().includes(query.toLowerCase())).map((n) => (
          <Combobox.Option key={n} value={n}>
            {n}
          </Combobox.Option>
        ))
      }
    </Combobox.List>
  );
  return (
    <Frame>
      <Combobox.Root onOpenChange={onOpenChange}>
        <Combobox.Label>Person</Combobox.Label>
        <Combobox.Input data-testid="surface" />
        <Combobox.Popup
          data-testid="popup"
          style={{ ...POPUP, ...(scroll === "popup" ? SCROLL : undefined) }}
        >
          {scroll === "wrapper" ? (
            <div data-testid="wrapper" style={SCROLL}>
              {list}
            </div>
          ) : (
            list
          )}
        </Combobox.Popup>
      </Combobox.Root>
    </Frame>
  );
}

function MultiSelectTree({ scroll, onOpenChange }: { scroll: Scroll; onOpenChange: Fact }) {
  const list = (
    <MultiSelect.List data-testid="list" style={scroll === "list" ? SCROLL : undefined}>
      {NAMES.map((n) => (
        <MultiSelect.Option key={n} value={n}>
          {n}
        </MultiSelect.Option>
      ))}
    </MultiSelect.List>
  );
  return (
    <Frame>
      <MultiSelect.Root onOpenChange={onOpenChange}>
        <MultiSelect.Label>People</MultiSelect.Label>
        <MultiSelect.Trigger data-testid="surface">
          <MultiSelect.Value placeholder="Choose" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup
          data-testid="popup"
          style={{ ...POPUP, ...(scroll === "popup" ? SCROLL : undefined) }}
        >
          {scroll === "wrapper" ? (
            <div data-testid="wrapper" style={SCROLL}>
              {list}
            </div>
          ) : (
            list
          )}
        </MultiSelect.Popup>
      </MultiSelect.Root>
    </Frame>
  );
}

const byId = (id: string) => screen.getByTestId(id);
const isOpen = () => byId("popup").matches(":popover-open");

const components = [
  {
    name: "Combobox",
    Tree: ComboboxTree,
    // Typing opens it with focus in the Input.
    open: async () => {
      await user.click(byId("surface"));
      await user.keyboard("p");
    },
  },
  {
    name: "MultiSelect",
    Tree: MultiSelectTree,
    // The Trigger's click opens it and keeps focus on the Trigger.
    open: async () => {
      await user.click(byId("surface"));
    },
  },
] as const;

/** The listbox closed once, as a `"dismiss"` fact named by a `focusout`, and stays closed. */
async function expectClosedByFocusLeaving(fact: ReturnType<typeof vi.fn<Fact>>) {
  await settle(() => expect(isOpen()).toBe(false));
  await quietPeriod(100, "a re-open or a second report");
  expect(isOpen()).toBe(false);
  expect(byId("surface")).toHaveAttribute("aria-expanded", "false");
  expect(fact).toHaveBeenCalledTimes(1);
  expect(fact.mock.calls[0]![0]).toBe(false);
  expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
  expect(fact.mock.calls[0]![1].event?.type).toBe("focusout");
}

describe.each(components)("$name: Tab out of a scrolling listbox (#296)", ({ Tree, open }) => {
  for (const scroll of ["list", "popup"] as const) {
    it(`scroll on the ${scroll === "list" ? "List (the docs' CSS)" : "Popup"}: Tab goes to the next field and closes the listbox`, async () => {
      const fact = vi.fn<Fact>();
      render(<Tree scroll={scroll} onOpenChange={fact} />);
      await open();
      await settle(() => expect(isOpen()).toBe(true));
      // The listbox does scroll: without the fix this is the Tab stop the engine adds.
      const scroller = scroll === "list" ? byId("list") : byId("popup");
      expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
      expect(byId("list")).toHaveAttribute("tabindex", "-1");
      expect(byId("popup")).toHaveAttribute("tabindex", "-1");
      // axe: a scrollable region that can take focus (by script) passes.
      const violations = await axeViolations(document.body);
      expect(violations.map((v) => v.id)).not.toContain("scrollable-region-focusable");
      await user.tab();
      await settle(() => expect(document.activeElement).toBe(byId("after")));
      await expectClosedByFocusLeaving(fact);
    });
  }

  it("Shift+Tab goes back to the field before and closes the listbox", async () => {
    const fact = vi.fn<Fact>();
    render(<Tree scroll="list" onOpenChange={fact} />);
    await open();
    await settle(() => expect(isOpen()).toBe(true));
    const log: string[] = [];
    const describeEl = (t: EventTarget | null) =>
      t instanceof Element
        ? `${t.tagName}${t.getAttribute("data-testid") ? "#" + t.getAttribute("data-testid") : ""}${t.getAttribute("role") ? "[" + t.getAttribute("role") + "]" : ""}`
        : String(t);
    for (const type of ["focusin", "focusout", "keydown", "toggle", "beforetoggle"]) {
      document.addEventListener(
        type,
        (e) =>
          log.push(
            `${type} ${describeEl(e.target)} rel=${describeEl((e as FocusEvent).relatedTarget ?? null)} key=${(e as KeyboardEvent).key ?? ""} prevented=${e.defaultPrevented}`,
          ),
        true,
      );
    }
    await user.tab({ shift: true });
    await quietPeriod(200, "diag");
    if (document.activeElement !== byId("before")) {
      expect({ active: describeEl(document.activeElement), log }).toEqual({});
    }
    await settle(() => expect(document.activeElement).toBe(byId("before")));
    await expectClosedByFocusLeaving(fact);
  });

  // A scroller of the consumer's own is not the library's to change: where the engine makes it a
  // Tab stop (Chromium, Firefox), the first Tab lands on it, inside the popup, and the listbox
  // stays open; the next Tab leaves every part and closes it.
  it("a scrolling wrapper of the consumer's around the List: focus leaving it closes the listbox", async () => {
    const fact = vi.fn<Fact>();
    render(<Tree scroll="wrapper" onOpenChange={fact} />);
    await open();
    await settle(() => expect(isOpen()).toBe(true));
    await user.tab();
    if (document.activeElement === screen.queryByTestId("wrapper")) {
      expect(browserName).not.toBe("webkit");
      expect(isOpen()).toBe(true);
      expect(fact).not.toHaveBeenCalled();
      await user.tab();
    }
    await settle(() => expect(document.activeElement).toBe(byId("after")));
    await expectClosedByFocusLeaving(fact);
  });
});
