// Conventions 9.5, #284: a closed Popup that an author `display` (a `style`, a class) makes
// visible logs one `console.error` naming the part. jsdom cascades `display` from inline styles
// and stylesheets, and the popover and dialog shims hide a closed popup as the UA does, so these
// rows drive every Popup; the exit animation wait and the real UA styles are in
// closed-display-check.browser.test.tsx.
import { act, render, screen } from "@testing-library/react";
import type { CSSProperties } from "react";
import { describe, expect, it } from "vitest";
import { onCleanup } from "../../__tests__/cleanups.js";
import { hydrateFromServer, silenceErrors } from "../../__tests__/helpers.js";
import { TWO_STEP_POPUPS } from "../../__tests__/two-step-popups.js";
import { Menu } from "../../menu/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";
import { createToastManager, Toast } from "../../toast/index.js";
import { Tooltip } from "../../tooltip/index.js";

const MESSAGE = "the element is closed but still displayed";

const popup = () => screen.getByTestId("popup");

function addStyle(css: string): void {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  onCleanup(() => style.remove());
}

/** The displayed-while-closed errors logged so far. */
function displayErrors(error: ReturnType<typeof silenceErrors>): string[] {
  return error.mock.calls
    .map(([message]) => String(message))
    .filter((message) => message.includes(MESSAGE));
}

/** Closes `element` as the platform would (a fact), and runs the queued `toggle` / `close`. */
async function closeNatively(element: HTMLElement): Promise<void> {
  await act(async () => {
    if (element.hasAttribute("popover")) element.hidePopover();
    else (element as HTMLDialogElement).close();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("a closed Popup shown by an author display (#284)", () => {
  describe.each(TWO_STEP_POPUPS)("$name.Popup", ({ name, render: renderPopup }) => {
    it("a class rule warns at mount, once, naming the part and the stylesheet", async () => {
      const error = silenceErrors();
      addStyle('[data-testid="popup"] { display: grid; }');
      render(renderPopup({}));
      expect(displayErrors(error)).toEqual([
        expect.stringContaining(`${name}.Popup: ${MESSAGE}, because a stylesheet rule`),
      ]);
      // Open and close again: still one message for the element.
      await act(async () => {
        if (popup().hasAttribute("popover")) popup().showPopover();
        else (popup() as HTMLDialogElement).showModal();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      await closeNatively(popup());
      expect(displayErrors(error)).toHaveLength(1);
    });

    it("no author display: nothing at mount, open or close", async () => {
      const error = silenceErrors();
      render(renderPopup({ defaultOpen: true }));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      await closeNatively(popup());
      expect(displayErrors(error)).toEqual([]);
    });

    it("a rule that applies after mount warns at the close", async () => {
      const error = silenceErrors();
      render(renderPopup({ defaultOpen: true }));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      addStyle('[data-testid="popup"] { display: flex; }');
      // Open: the rule shows nothing the browser would not.
      expect(displayErrors(error)).toEqual([]);
      await closeNatively(popup());
      expect(displayErrors(error)).toEqual([expect.stringContaining(`${name}.Popup: ${MESSAGE}`)]);
    });
  });

  it("an inline style names `style` and suggests the open-state rule", () => {
    const error = silenceErrors();
    render(
      <Popover.Root openChangeAction={() => {}}>
        <Popover.Trigger>Filters</Popover.Trigger>
        <Popover.Popup data-testid="popup" aria-label="Filters" style={{ display: "grid" }}>
          Content
        </Popover.Popup>
      </Popover.Root>,
    );
    expect(displayErrors(error)).toEqual([
      "Popover.Popup: the element is closed but still displayed, because `style` (display: " +
        "grid) overrides the browser's `display: none` for a closed popover. Users see it while " +
        "it is closed. Set `display` on the open state only, for example " +
        "`.popup:popover-open { display: grid; }`.",
    ]);
  });

  it("a rule on the open state only does not warn", () => {
    const error = silenceErrors();
    addStyle('[data-popover-shim-open][data-testid="popup"] { display: grid; }');
    render(
      <Popover.Root>
        <Popover.Trigger>Filters</Popover.Trigger>
        <Popover.Popup data-testid="popup" aria-label="Filters">
          Content
        </Popover.Popup>
      </Popover.Root>,
    );
    expect(displayErrors(error)).toEqual([]);
  });

  it("a JS-free Popup is checked too", () => {
    const error = silenceErrors();
    render(
      <Popover.Root>
        <Popover.Trigger>Filters</Popover.Trigger>
        <Popover.Popup
          data-testid="popup"
          aria-label="Filters"
          className="x"
          style={{ display: "block" }}
        >
          Content
        </Popover.Popup>
      </Popover.Root>,
    );
    expect(displayErrors(error)).toHaveLength(1);
  });

  it("Tooltip.Popup", () => {
    const error = silenceErrors();
    render(
      <Tooltip.Root>
        <Tooltip.Trigger>Save</Tooltip.Trigger>
        <Tooltip.Popup data-testid="popup" style={{ display: "flex" }}>
          Save the file
        </Tooltip.Popup>
      </Tooltip.Root>,
    );
    expect(displayErrors(error)).toEqual([
      expect.stringContaining(`Tooltip.Popup: ${MESSAGE}, because \`style\``),
    ]);
  });

  it("NavigationMenu.Popup", () => {
    const error = silenceErrors();
    render(
      <NavigationMenu.Root aria-label="Main">
        <NavigationMenu.List>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>Products</NavigationMenu.Trigger>
            <NavigationMenu.Popup data-testid="popup" style={{ display: "grid" }}>
              <NavigationMenu.Link href="#analytics">Analytics</NavigationMenu.Link>
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>,
    );
    expect(displayErrors(error)).toEqual([
      expect.stringContaining(`NavigationMenu.Popup: ${MESSAGE}`),
    ]);
  });

  it("Toast.Viewport: a region with no toast (checked after the commit places it)", async () => {
    const error = silenceErrors();
    render(
      <Toast.Viewport manager={createToastManager()} style={{ display: "flex" }}>
        {() => null}
      </Toast.Viewport>,
    );
    // The region attaches inside its portal host before the host is in the document.
    await act(async () => {});
    expect(displayErrors(error)).toEqual([expect.stringContaining(`Toast.Viewport: ${MESSAGE}`)]);
  });

  describe("one message per part and cause (#298)", () => {
    function Row({ id, style }: { id: string; style?: CSSProperties }) {
      return (
        <Menu.Root>
          <Menu.Trigger>Actions {id}</Menu.Trigger>
          <Menu.Popup className="menu" style={style} aria-label={`Actions ${id}`}>
            <Menu.Item>Edit</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      );
    }

    it("four rows with the same class rule: one message", () => {
      const error = silenceErrors();
      addStyle(".menu { display: flex; }");
      render(
        <>
          {["a", "b", "c", "d"].map((id) => (
            <Row key={id} id={id} />
          ))}
        </>,
      );
      expect(displayErrors(error)).toEqual([expect.stringContaining(`Menu.Popup: ${MESSAGE}`)]);
    });

    it("a style and a stylesheet rule on the same part: one message each", () => {
      const error = silenceErrors();
      addStyle(".menu { display: flex; }");
      render(
        <>
          <Row id="a" />
          <Row id="b" />
          <Row id="c" style={{ display: "grid" }} />
          <Row id="d" style={{ display: "grid" }} />
        </>,
      );
      expect(displayErrors(error)).toEqual([
        expect.stringContaining("a stylesheet rule (display: flex"),
        expect.stringContaining("`style` (display: grid)"),
      ]);
    });

    it("two stylesheet rules with different display values on one part: one message", () => {
      const error = silenceErrors();
      addStyle(".menu { display: flex; } .menu.wide { display: grid; }");
      render(
        <>
          <Row id="a" />
          <Menu.Root>
            <Menu.Trigger>Actions b</Menu.Trigger>
            <Menu.Popup className="menu wide" aria-label="Actions b">
              <Menu.Item>Edit</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </>,
      );
      expect(displayErrors(error)).toEqual([
        expect.stringContaining("a stylesheet rule (display: flex"),
      ]);
    });

    it("another part with the same rule has its own message", () => {
      const error = silenceErrors();
      addStyle(".menu { display: flex; }");
      render(
        <>
          <Row id="a" />
          <Popover.Root>
            <Popover.Trigger>Filters</Popover.Trigger>
            <Popover.Popup className="menu" aria-label="Filters">
              Content
            </Popover.Popup>
          </Popover.Root>
        </>,
      );
      expect(displayErrors(error)).toEqual([
        expect.stringContaining("Menu.Popup:"),
        expect.stringContaining("Popover.Popup:"),
      ]);
    });

    it("a hydrated Toast.Viewport logs once (its region is replaced by the portalled one)", async () => {
      const error = silenceErrors();
      const manager = createToastManager();
      await hydrateFromServer(
        <Toast.Viewport manager={manager} style={{ display: "flex" }}>
          {() => null}
        </Toast.Viewport>,
      );
      await act(async () => {});
      expect(displayErrors(error)).toEqual([expect.stringContaining(`Toast.Viewport: ${MESSAGE}`)]);
    });
  });

  it("`display: none` in the author style does not warn", () => {
    const error = silenceErrors();
    render(
      <Popover.Root>
        <Popover.Trigger>Filters</Popover.Trigger>
        <Popover.Popup data-testid="popup" aria-label="Filters" style={{ display: "none" }}>
          Content
        </Popover.Popup>
      </Popover.Root>,
    );
    expect(displayErrors(error)).toEqual([]);
  });
});
