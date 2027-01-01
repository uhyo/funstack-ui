// #218, #236, #241: an owner references the ids of its Title, Description, GroupLabel, Trigger,
// List or Panel only while that part is mounted (conventions 1.1.1), with the SSR approach of
// #217: until the owner's first commit every part counts as mounted, so the server HTML keeps the
// references and hydration drops the ones without a part. The Field half is
// field/field-references.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { Activity, Fragment, StrictMode, Suspense, useState } from "react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { AlertDialog } from "../alert-dialog/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Menu } from "../menu/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { Popover } from "../popover/index.js";
import { createToastManager, Toast } from "../toast/index.js";
import type { ToastManager } from "../toast/index.js";
import { Tabs } from "../tabs/index.js";
import type { TabsRootProps } from "../tabs/index.js";
import {
  createSuspender,
  deferred,
  flushMicrotasks,
  flushTasks,
  sequencedDeferreds,
  setupUser,
} from "./helpers.js";

const IDREF_ATTRIBUTES = [
  "aria-labelledby",
  "aria-describedby",
  "aria-errormessage",
  "aria-controls",
  "aria-activedescendant",
  "aria-owns",
] as const;

/** Every idref token under `root` that names no element of the document. */
function danglingRefs(root: ParentNode): string[] {
  const out: string[] = [];
  for (const attribute of IDREF_ATTRIBUTES) {
    for (const element of root.querySelectorAll(`[${attribute}]`)) {
      for (const token of (element.getAttribute(attribute) ?? "").split(/\s+/)) {
        if (token !== "" && element.ownerDocument.getElementById(token) === null) {
          out.push(`${attribute}="${token}" on <${element.tagName.toLowerCase()}>`);
        }
      }
    }
  }
  return out;
}

const tokens = (element: Element, attribute: string): string[] =>
  (element.getAttribute(attribute) ?? "").split(/\s+/).filter((t) => t !== "");

const owner = (root: ParentNode = document) =>
  root.querySelector<HTMLElement>('[data-testid="owner"]')!;

/** Server-renders `ui`, hydrates it and checks that nothing warned. */
async function hydrate(ui: ReactNode) {
  const container = document.createElement("div");
  container.innerHTML = renderToString(ui);
  document.body.append(container);
  const server = container.cloneNode(true) as HTMLElement;
  const error = vi.spyOn(console, "error");
  const recoverable: unknown[] = [];
  const root = await act(async () =>
    hydrateRoot(container, ui, { onRecoverableError: (e) => recoverable.push(e) }),
  );
  onTestFinished(() => act(() => root.unmount()));
  await flushMicrotasks();
  expect(recoverable).toEqual([]);
  expect(error).not.toHaveBeenCalled();
  return { container, server };
}

// --- Title and Description ---------------------------------------------------------------------

interface Parts {
  readonly title: boolean;
  readonly description: boolean;
}
type Wrap = (parts: ReactNode) => ReactNode;

interface TitleCase {
  readonly name: string;
  /** The owner in JS-free mode (its content is always rendered, on the server too). */
  readonly ui: (parts: Parts, wrap?: Wrap, own?: Record<string, string>) => ReactNode;
}

function partsOf(
  { title, description }: Parts,
  Title: (p: { children: ReactNode }) => ReactNode,
  Description: (p: { children: ReactNode }) => ReactNode,
  wrap: Wrap = (p) => p,
): ReactNode {
  return wrap(
    <>
      {title && <Title>Title</Title>}
      {description && <Description>Description</Description>}
    </>,
  );
}

const TITLE_CASES: readonly TitleCase[] = [
  {
    name: "Dialog",
    ui: (parts, wrap, own) => (
      <Dialog.Root>
        <Dialog.Popup data-testid="owner" aria-label="Fallback" {...own}>
          {partsOf(parts, Dialog.Title, Dialog.Description, wrap)}
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    name: "AlertDialog",
    ui: (parts, wrap, own) => (
      <AlertDialog.Root>
        <AlertDialog.Popup data-testid="owner" aria-label="Fallback" {...own}>
          {partsOf(parts, AlertDialog.Title, AlertDialog.Description, wrap)}
          <AlertDialog.Cancel>Keep</AlertDialog.Cancel>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  },
  {
    name: "Drawer",
    ui: (parts, wrap, own) => (
      <Drawer.Root>
        <Drawer.Popup data-testid="owner" aria-label="Fallback" {...own}>
          {partsOf(parts, Drawer.Title, Drawer.Description, wrap)}
          <Drawer.Close>Done</Drawer.Close>
        </Drawer.Popup>
      </Drawer.Root>
    ),
  },
  {
    name: "Popover",
    ui: (parts, wrap, own) => (
      <Popover.Root>
        <Popover.Popup data-testid="owner" aria-label="Fallback" {...own}>
          {partsOf(parts, Popover.Title, Popover.Description, wrap)}
        </Popover.Popup>
      </Popover.Root>
    ),
  },
];

const ALL: Parts = { title: true, description: true };
const NONE: Parts = { title: false, description: false };

function expectAll(el: HTMLElement) {
  expect(tokens(el, "aria-labelledby")).toEqual([`${el.id}-title`]);
  expect(tokens(el, "aria-describedby")).toEqual([`${el.id}-description`]);
  expect(danglingRefs(document.body)).toEqual([]);
}
function expectNone(el: HTMLElement) {
  expect(el).not.toHaveAttribute("aria-labelledby");
  expect(el).not.toHaveAttribute("aria-describedby");
  expect(danglingRefs(document.body)).toEqual([]);
}

describe.each(TITLE_CASES)("$name Popup → Title and Description (#218)", (c) => {
  it("names only the mounted parts; a part mounted later is added, an unmounted one dropped", async () => {
    const { rerender } = render(c.ui(NONE));
    await flushMicrotasks();
    expectNone(owner());
    rerender(c.ui({ title: true, description: false }));
    await flushMicrotasks();
    expect(tokens(owner(), "aria-labelledby")).toEqual([`${owner().id}-title`]);
    expect(owner()).not.toHaveAttribute("aria-describedby");
    rerender(c.ui(ALL));
    await flushMicrotasks();
    expectAll(owner());
    rerender(c.ui(NONE));
    await flushMicrotasks();
    expectNone(owner());
  });

  it("no parts: the consumer's own tokens are kept exactly (the keys are omitted)", async () => {
    render(
      <>
        {c.ui(NONE, undefined, { "aria-labelledby": "mine", "aria-describedby": "hint" })}
        <span id="mine">Mine</span>
        <span id="hint">Hint</span>
      </>,
    );
    await flushMicrotasks();
    expect(owner()).toHaveAttribute("aria-labelledby", "mine");
    expect(owner()).toHaveAttribute("aria-describedby", "hint");
  });

  it("StrictMode: the double effects leave the parts registered", async () => {
    const { rerender } = render(<StrictMode>{c.ui(ALL)}</StrictMode>);
    await flushMicrotasks();
    expectAll(owner());
    rerender(<StrictMode>{c.ui(NONE)}</StrictMode>);
    await flushMicrotasks();
    expectNone(owner());
  });

  it("a keyed remount of the parts keeps the tokens", async () => {
    const { rerender } = render(c.ui(ALL, (p) => <div key={1}>{p}</div>));
    await flushMicrotasks();
    expectAll(owner());
    rerender(c.ui(ALL, (p) => <div key={2}>{p}</div>));
    await flushMicrotasks();
    expectAll(owner());
  });

  it("<Activity> hiding the parts drops their tokens while hidden", async () => {
    const at = (mode: "visible" | "hidden") =>
      c.ui(ALL, (p) => <Activity mode={mode}>{p}</Activity>);
    const { rerender } = render(at("visible"));
    await flushMicrotasks();
    expectAll(owner());
    rerender(at("hidden"));
    await flushMicrotasks();
    expectNone(owner());
    rerender(at("visible"));
    await flushMicrotasks();
    expectAll(owner());
  });

  it("parts revealed by a Suspense boundary are referenced once revealed", async () => {
    const { Suspender, resolve } = createSuspender();
    // In an async act: a render that suspends in a sync act never retries in jsdom.
    await act(async () => {
      render(
        c.ui(ALL, (p) => (
          <Suspense fallback={<span data-testid="fallback" />}>
            <Suspender value="x" />
            {p}
          </Suspense>
        )),
      );
    });
    expect(screen.getByTestId("fallback")).toBeInTheDocument();
    expectNone(owner());
    await act(async () => resolve("x"));
    await flushMicrotasks();
    expectAll(owner());
  });

  it("server HTML with both parts references them; hydration keeps them without a warning", async () => {
    const { container, server } = await hydrate(c.ui(ALL));
    for (const root of [server, container]) {
      const el = owner(root);
      expect(tokens(el, "aria-labelledby")).toEqual([`${el.id}-title`]);
      expect(tokens(el, "aria-describedby")).toEqual([`${el.id}-description`]);
    }
    expect(danglingRefs(container)).toEqual([]);
  });

  it("server HTML without the parts keeps the references; hydration drops them without a warning", async () => {
    // The trade-off of #217: before the first commit every part counts as mounted.
    const { container, server } = await hydrate(c.ui(NONE));
    const el = owner(server);
    expect(tokens(el, "aria-labelledby")).toEqual([`${el.id}-title`]);
    expect(tokens(el, "aria-describedby")).toEqual([`${el.id}-description`]);
    expectNone(owner(container));
  });
});

interface LibraryCase {
  readonly name: string;
  /**
   * The owner in library mode (controlled), named by its Title only: no `aria-label`, so a
   * missing-name false positive of the shown-name warning would be caught.
   */
  readonly ui: (open: boolean) => ReactNode;
  readonly isShown: (el: HTMLElement) => boolean;
}

const dialogShown = (el: HTMLElement) => (el as HTMLDialogElement).open;
const popoverShown = (el: HTMLElement) => el.matches(":popover-open");

const LIBRARY_CASES: readonly LibraryCase[] = [
  {
    name: "Dialog",
    isShown: dialogShown,
    ui: (open) => (
      <Dialog.Root open={open} openChangeAction={() => {}}>
        <Dialog.Popup data-testid="owner">
          <Dialog.Title>Title</Dialog.Title>
          <Dialog.Description>Description</Dialog.Description>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    name: "AlertDialog",
    isShown: dialogShown,
    ui: (open) => (
      <AlertDialog.Root open={open} openChangeAction={() => {}}>
        <AlertDialog.Popup data-testid="owner">
          <AlertDialog.Title>Title</AlertDialog.Title>
          <AlertDialog.Description>Description</AlertDialog.Description>
          <AlertDialog.Cancel>Keep</AlertDialog.Cancel>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  },
  {
    name: "Drawer",
    isShown: dialogShown,
    ui: (open) => (
      <Drawer.Root open={open} openChangeAction={() => {}}>
        <Drawer.Popup data-testid="owner">
          <Drawer.Title>Title</Drawer.Title>
          <Drawer.Description>Description</Drawer.Description>
          <Drawer.Close>Done</Drawer.Close>
        </Drawer.Popup>
      </Drawer.Root>
    ),
  },
  {
    name: "Popover",
    isShown: popoverShown,
    ui: (open) => (
      <Popover.Root open={open} openChangeAction={() => {}}>
        <Popover.Trigger>Filters</Popover.Trigger>
        <Popover.Popup data-testid="owner">
          <Popover.Title>Title</Popover.Title>
          <Popover.Description>Description</Popover.Description>
        </Popover.Popup>
      </Popover.Root>
    ),
  },
];

describe.each(LIBRARY_CASES)(
  "$name in library mode: the content is not rendered while closed (#218)",
  (c) => {
    it("closed: no reference; opened: both, named by the Title with no missing-name warning; closed again: none", async () => {
      const error = vi.spyOn(console, "error");
      const { rerender } = render(c.ui(false));
      await flushMicrotasks();
      expectNone(owner());
      await act(async () => rerender(c.ui(true)));
      await flushTasks(2);
      expect(c.isShown(owner())).toBe(true);
      expectAll(owner());
      await act(async () => rerender(c.ui(false)));
      // The content is held for the exit (an animation check after the close), then unmounts.
      await flushTasks(2);
      expectNone(owner());
      expect(error).not.toHaveBeenCalled();
    });
  },
);

describe("Popover: a Title outside the Popup counts (popover.md 1, #218)", () => {
  function App({ title }: { title: boolean }) {
    return (
      <Popover.Root>
        {title && <Popover.Title data-testid="title">Filters</Popover.Title>}
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup data-testid="owner">Content</Popover.Popup>
      </Popover.Root>
    );
  }

  it("names the Popup while the outside Title is mounted, and drops it when it unmounts", async () => {
    const { rerender } = render(<App title />);
    await flushMicrotasks();
    expect(owner()).toHaveAttribute("aria-labelledby", screen.getByTestId("title").id);
    expect(owner()).not.toHaveAttribute("aria-describedby");
    expect(danglingRefs(document.body)).toEqual([]);
    rerender(<App title={false} />);
    await flushMicrotasks();
    expect(owner()).not.toHaveAttribute("aria-labelledby");
    expect(danglingRefs(document.body)).toEqual([]);
  });
});

describe("The shown-name warning's microtask (#218)", () => {
  it("an owner unmounted before the microtask does not warn", async () => {
    const error = vi.spyOn(console, "error");
    // Shown (JS-free mode) and nameless: it would warn a microtask after the effect.
    const { unmount } = render(
      <Dialog.Root>
        <Dialog.Popup />
      </Dialog.Root>,
    );
    unmount();
    await flushMicrotasks();
    expect(error).not.toHaveBeenCalled();
  });

  it("a nameless owner still warns once the microtask runs", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Dialog.Root>
        <Dialog.Popup />
      </Dialog.Root>,
    );
    await flushMicrotasks();
    expect(error).toHaveBeenCalledWith(expect.stringContaining("no accessible name"));
  });
});

describe("Toast Root → Title and Description (#218)", () => {
  function App({ manager, description }: { manager: ToastManager; description: boolean }) {
    return (
      <Toast.Viewport manager={manager}>
        {({ toasts }) =>
          toasts.map((t) => (
            <Toast.Root key={t.id} toast={t} data-testid="owner">
              <Toast.Title />
              {description && <Toast.Description />}
            </Toast.Root>
          ))
        }
      </Toast.Viewport>
    );
  }

  it("names the Title, and the Description only while one renders an element", async () => {
    const manager = createToastManager();
    const { rerender } = render(<App manager={manager} description />);
    await act(async () => {
      manager.add({ title: "Saved", description: "All changes" });
      await Promise.resolve();
    });
    await flushMicrotasks();
    const el = owner();
    expect(tokens(el, "aria-labelledby")).toHaveLength(1);
    expect(tokens(el, "aria-describedby")).toHaveLength(1);
    expect(danglingRefs(document.body)).toEqual([]);

    // A Description part that is not rendered.
    rerender(<App manager={manager} description={false} />);
    await flushMicrotasks();
    expect(el).not.toHaveAttribute("aria-describedby");
    expect(danglingRefs(document.body)).toEqual([]);
  });

  it("a Description with no content renders nothing and is not referenced", async () => {
    const manager = createToastManager();
    render(<App manager={manager} description />);
    await act(async () => {
      manager.add({ title: "Saved" });
      await Promise.resolve();
    });
    await flushMicrotasks();
    expect(owner()).not.toHaveAttribute("aria-describedby");
    expect(tokens(owner(), "aria-labelledby")).toHaveLength(1);
    expect(danglingRefs(document.body)).toEqual([]);
  });
});

// --- GroupLabel --------------------------------------------------------------------------------

interface GroupCase {
  readonly name: string;
  /** An open owner whose group has `data-testid="owner"`; `label` renders its GroupLabel. */
  readonly ui: (label: boolean, own?: Record<string, string>, wrap?: Wrap) => ReactNode;
}

const GROUP_CASES: readonly GroupCase[] = [
  {
    name: "Menu.Group",
    ui: (label, own, wrap = (p) => p) => (
      <Menu.Root defaultOpen>
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Popup aria-label="Menu">
          <Menu.Group data-testid="owner" {...own}>
            {wrap(label && <Menu.GroupLabel>Group</Menu.GroupLabel>)}
            <Menu.Item>Item</Menu.Item>
          </Menu.Group>
        </Menu.Popup>
      </Menu.Root>
    ),
  },
  {
    name: "Menu.RadioGroup",
    ui: (label, own, wrap = (p) => p) => (
      <Menu.Root defaultOpen>
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Popup aria-label="Menu">
          <Menu.RadioGroup data-testid="owner" defaultValue="a" {...own}>
            {wrap(label && <Menu.GroupLabel>Sort</Menu.GroupLabel>)}
            <Menu.RadioItem value="a">A</Menu.RadioItem>
          </Menu.RadioGroup>
        </Menu.Popup>
      </Menu.Root>
    ),
  },
  {
    name: "Combobox.Group",
    ui: (label, own, wrap = (p) => p) => (
      <Combobox.Root defaultOpen>
        <Combobox.Input aria-label="Fruit" />
        <Combobox.Popup>
          <Combobox.List aria-label="Fruits">
            <Combobox.Group data-testid="owner" {...own}>
              {wrap(label && <Combobox.GroupLabel>Group</Combobox.GroupLabel>)}
              <Combobox.Option value="a">A</Combobox.Option>
            </Combobox.Group>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    name: "MultiSelect.Group",
    ui: (label, own, wrap = (p) => p) => (
      <MultiSelect.Root defaultOpen>
        <MultiSelect.Trigger aria-label="Fruit">
          <MultiSelect.Value />
        </MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List aria-label="Fruits">
            <MultiSelect.Group data-testid="owner" {...own}>
              {wrap(label && <MultiSelect.GroupLabel>Group</MultiSelect.GroupLabel>)}
              <MultiSelect.Option value="a">A</MultiSelect.Option>
            </MultiSelect.Group>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
];

/** The GroupLabel's id (the group's own `aria-labelledby` token while it is mounted). */
const labelOf = () => owner().querySelector<HTMLElement>("[id$='-label']")!;

describe.each(GROUP_CASES)("$name → GroupLabel (#218)", (c) => {
  it("names the group only while a GroupLabel is mounted", async () => {
    const { rerender } = render(c.ui(false));
    await flushMicrotasks();
    expect(owner()).toHaveAttribute("role", "group");
    expect(owner()).not.toHaveAttribute("aria-labelledby");
    expect(danglingRefs(document.body)).toEqual([]);
    rerender(c.ui(true));
    await flushMicrotasks();
    expect(tokens(owner(), "aria-labelledby")).toEqual([labelOf().id]);
    expect(danglingRefs(document.body)).toEqual([]);
    rerender(c.ui(false));
    await flushMicrotasks();
    expect(owner()).not.toHaveAttribute("aria-labelledby");
  });

  it("no GroupLabel: the consumer's own token is kept exactly", async () => {
    render(
      <>
        {c.ui(false, { "aria-labelledby": "mine" })}
        <span id="mine">Mine</span>
      </>,
    );
    await flushMicrotasks();
    expect(owner()).toHaveAttribute("aria-labelledby", "mine");
  });

  it("StrictMode, <Activity> and a Suspense reveal follow the GroupLabel", async () => {
    const { unmount } = render(<StrictMode>{c.ui(true)}</StrictMode>);
    await flushMicrotasks();
    expect(tokens(owner(), "aria-labelledby")).toEqual([labelOf().id]);
    const at = (mode: "visible" | "hidden") =>
      c.ui(true, undefined, (p) => <Activity mode={mode}>{p}</Activity>);
    unmount();
    const activity = render(at("visible"));
    await flushMicrotasks();
    expect(tokens(owner(), "aria-labelledby")).toEqual([labelOf().id]);
    activity.rerender(at("hidden"));
    await flushMicrotasks();
    expect(owner()).not.toHaveAttribute("aria-labelledby");
    activity.rerender(at("visible"));
    await flushMicrotasks();
    expect(tokens(owner(), "aria-labelledby")).toEqual([labelOf().id]);
    activity.unmount();

    const { Suspender, resolve } = createSuspender();
    await act(async () => {
      render(
        c.ui(true, undefined, (p) => (
          <Suspense fallback={null}>
            <Suspender value="g" />
            {p}
          </Suspense>
        )),
      );
    });
    expect(owner()).not.toHaveAttribute("aria-labelledby");
    await act(async () => resolve("g"));
    await flushMicrotasks();
    expect(tokens(owner(), "aria-labelledby")).toEqual([labelOf().id]);
    expect(danglingRefs(document.body)).toEqual([]);
  });

  it("hydrates without a warning", async () => {
    // The popup content of these owners is rendered on the client only, so the server HTML has
    // no group; hydration must still be clean.
    const { container } = await hydrate(c.ui(true));
    await flushMicrotasks();
    expect(danglingRefs(container)).toEqual([]);
  });
});

describe("A group first mounted inside a hidden keepMounted popup (#218)", () => {
  it("keeps the assumed token while never shown (no effects run there), and settles when shown", async () => {
    function App({ open }: { open: boolean }) {
      return (
        <Combobox.Root open={open} openChangeAction={() => {}}>
          <Combobox.Input aria-label="Fruit" />
          <Combobox.Popup keepMounted>
            <Combobox.List aria-label="Fruits">
              <Combobox.Group data-testid="owner">
                <Combobox.Option value="a">A</Combobox.Option>
              </Combobox.Group>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
      );
    }
    const { rerender } = render(<App open={false} />);
    await flushMicrotasks();
    // Hidden content: not in the accessibility tree, like the server HTML before hydration.
    expect(owner()).toHaveAttribute("aria-labelledby");
    await act(async () => rerender(<App open />));
    await flushTasks(2);
    expect(owner()).not.toHaveAttribute("aria-labelledby");
    expect(danglingRefs(document.body)).toEqual([]);
  });
});

// --- Menu Popup → Trigger ----------------------------------------------------------------------

describe("Menu Popup → Trigger (context-menu.md 10, #218)", () => {
  const popup = () => screen.getByRole("menu", { hidden: true });

  function App({ trigger, context = true }: { trigger: boolean; context?: boolean }) {
    return (
      <Menu.Root>
        {context && (
          <Menu.ContextTrigger>
            <p>Region</p>
          </Menu.ContextTrigger>
        )}
        {trigger && <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>}
        <Menu.Popup aria-label="Actions">
          <Menu.Item>Open</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    );
  }

  it("labelled by the Trigger only while one is mounted", async () => {
    const { rerender } = render(<App trigger={false} />);
    await flushMicrotasks();
    expect(popup()).not.toHaveAttribute("aria-labelledby");
    rerender(<App trigger />);
    await flushMicrotasks();
    expect(popup()).toHaveAttribute("aria-labelledby", screen.getByTestId("trigger").id);
    rerender(<App trigger={false} />);
    await flushMicrotasks();
    expect(popup()).not.toHaveAttribute("aria-labelledby");
    expect(danglingRefs(document.body)).toEqual([]);
  });

  it("StrictMode keeps the Trigger registered", async () => {
    render(
      <StrictMode>
        <App trigger />
      </StrictMode>,
    );
    await flushMicrotasks();
    expect(popup()).toHaveAttribute("aria-labelledby", screen.getByTestId("trigger").id);
  });

  it("a submenu Popup is labelled by its SubmenuTrigger", async () => {
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Popup aria-label="Actions">
          <Menu.Root>
            <Menu.SubmenuTrigger data-testid="sub-trigger">Move to</Menu.SubmenuTrigger>
            <Menu.Popup data-testid="sub-popup">
              <Menu.Item>Archive</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menu.Popup>
      </Menu.Root>,
    );
    await flushMicrotasks();
    expect(screen.getByTestId("sub-popup")).toHaveAttribute(
      "aria-labelledby",
      screen.getByTestId("sub-trigger").id,
    );
  });

  it("server HTML: the Trigger's token is there with a Trigger and before hydration without one; hydration drops it, no warning", async () => {
    const withTrigger = await hydrate(<App trigger context={false} />);
    const trigger = withTrigger.server.querySelector("button")!;
    expect(withTrigger.server.querySelector("[role=menu]")).toHaveAttribute(
      "aria-labelledby",
      trigger.id,
    );
    expect(withTrigger.container.querySelector("[role=menu]")).toHaveAttribute(
      "aria-labelledby",
      trigger.id,
    );

    const without = await hydrate(<App trigger={false} />);
    expect(without.server.querySelector("[role=menu]")).toHaveAttribute("aria-labelledby");
    expect(without.container.querySelector("[role=menu]")).not.toHaveAttribute("aria-labelledby");
  });
});

// --- Combobox and MultiSelect → List (#236) -----------------------------------------------------

type OpenAction = (next: boolean, details: { readonly reject: () => void }) => unknown;

interface ListProps {
  readonly open: boolean;
  readonly keepMounted?: boolean;
  /** The consumer's own `aria-controls` on every owner. */
  readonly own?: string;
  /** Wraps the List inside the Popup. */
  readonly wrap?: Wrap;
  /** The List's children (default: one option). */
  readonly results?: ReactNode;
}

interface ListCase {
  readonly name: string;
  /** Controlled; every element whose `aria-controls` names the List has `data-testid="owner"`. */
  readonly ui: (props: ListProps) => ReactNode;
  /** Uncontrolled, with an `openChangeAction` (and `defaultOpen`). */
  readonly uncontrolled: (action?: OpenAction, defaultOpen?: boolean) => ReactNode;
  /** The owner a click opens the listbox from. */
  readonly opener: () => HTMLElement;
  readonly Option: (p: { value: string; children: ReactNode }) => ReactNode;
}

const owners = () => screen.getAllByTestId("owner");
const listEl = () => document.querySelector<HTMLElement>("[role=listbox]");
const popupEl = () => screen.getByTestId("popup");

const LIST_CASES: readonly ListCase[] = [
  {
    name: "Combobox Input and Trigger",
    Option: Combobox.Option,
    opener: () => owners()[1]!,
    ui: ({ open, keepMounted, own, wrap = (p) => p, results }) => (
      <Combobox.Root open={open} openChangeAction={() => {}}>
        <Combobox.Input data-testid="owner" aria-label="Fruit" aria-controls={own} />
        <Combobox.Trigger data-testid="owner" aria-label="Show fruits" aria-controls={own} />
        <Combobox.Popup data-testid="popup" keepMounted={keepMounted}>
          {wrap(
            <Combobox.List aria-label="Fruits">
              {results ?? <Combobox.Option value="a">A</Combobox.Option>}
            </Combobox.List>,
          )}
        </Combobox.Popup>
      </Combobox.Root>
    ),
    uncontrolled: (action, defaultOpen) => (
      <Combobox.Root openChangeAction={action} defaultOpen={defaultOpen}>
        <Combobox.Input data-testid="owner" aria-label="Fruit" />
        <Combobox.Trigger data-testid="owner" aria-label="Show fruits" />
        <Combobox.Popup data-testid="popup">
          <Combobox.List aria-label="Fruits">
            <Combobox.Option value="a">A</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    name: "MultiSelect Trigger",
    Option: MultiSelect.Option,
    opener: () => owners()[0]!,
    ui: ({ open, keepMounted, own, wrap = (p) => p, results }) => (
      <MultiSelect.Root open={open} openChangeAction={() => {}}>
        <MultiSelect.Trigger data-testid="owner" aria-label="Fruit" aria-controls={own}>
          <MultiSelect.Value />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="popup" keepMounted={keepMounted}>
          {wrap(
            <MultiSelect.List aria-label="Fruits">
              {results ?? <MultiSelect.Option value="a">A</MultiSelect.Option>}
            </MultiSelect.List>,
          )}
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
    uncontrolled: (action, defaultOpen) => (
      <MultiSelect.Root openChangeAction={action} defaultOpen={defaultOpen}>
        <MultiSelect.Trigger data-testid="owner" aria-label="Fruit">
          <MultiSelect.Value />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="popup">
          <MultiSelect.List aria-label="Fruits">
            <MultiSelect.Option value="a">A</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
];

function expectNoList() {
  for (const el of owners()) expect(el).not.toHaveAttribute("aria-controls");
  expect(danglingRefs(document.body)).toEqual([]);
}
function expectList() {
  const list = listEl();
  expect(list).not.toBeNull();
  for (const el of owners()) expect(tokens(el, "aria-controls")).toEqual([list!.id]);
  expect(danglingRefs(document.body)).toEqual([]);
}

describe.each(LIST_CASES)("$name → List (conventions 1.1.1, #236)", (c) => {
  it("closed: no aria-controls (the List is not rendered); open: the List; closed again: none", async () => {
    const { rerender } = render(c.ui({ open: false }));
    await flushMicrotasks();
    expect(listEl()).toBeNull();
    expect(owners()[0]).toHaveAttribute("aria-expanded", "false");
    expectNoList();
    await act(async () => rerender(c.ui({ open: true })));
    await flushTasks(2);
    expect(popupEl().matches(":popover-open")).toBe(true);
    // The combobox element is expanded only with its reference in place.
    expect(owners()[0]).toHaveAttribute("aria-expanded", "true");
    expectList();
    await act(async () => rerender(c.ui({ open: false })));
    await flushTasks(2);
    expect(listEl()).toBeNull();
    expectNoList();
  });

  it("the consumer's own token is kept exactly while closed and merged while open", async () => {
    const ui = (open: boolean) => (
      <>
        {c.ui({ open, own: "mine" })}
        <span id="mine">Mine</span>
      </>
    );
    const { rerender } = render(ui(false));
    await flushMicrotasks();
    for (const el of owners()) expect(el).toHaveAttribute("aria-controls", "mine");
    await act(async () => rerender(ui(true)));
    await flushTasks(2);
    for (const el of owners()) {
      expect(tokens(el, "aria-controls")).toEqual(["mine", listEl()!.id]);
    }
    expect(danglingRefs(document.body)).toEqual([]);
  });

  it("StrictMode: the double effects leave the List registered", async () => {
    const { rerender } = render(<StrictMode>{c.ui({ open: true })}</StrictMode>);
    await flushTasks(2);
    expectList();
    await act(async () => rerender(<StrictMode>{c.ui({ open: false })}</StrictMode>));
    await flushTasks(2);
    expectNoList();
  });

  it("keepMounted: the hidden List is not referenced while closed, and is once shown", async () => {
    const { rerender } = render(c.ui({ open: false, keepMounted: true }));
    await flushMicrotasks();
    // In the DOM, inside `<Activity mode="hidden">`, which disconnects its layout effects.
    expect(document.querySelector("[id$='-list']")).not.toBeNull();
    expectNoList();
    await act(async () => rerender(c.ui({ open: true, keepMounted: true })));
    await flushTasks(2);
    expectList();
    await act(async () => rerender(c.ui({ open: false, keepMounted: true })));
    await flushTasks(2);
    expect(document.querySelector("[id$='-list']")).not.toBeNull();
    expectNoList();
  });

  it("suspending results inside the List: the List is mounted, so it is referenced while they load", async () => {
    const { Suspender, resolve } = createSuspender();
    const results = (
      <Suspense fallback={<span data-testid="loading">Loading</span>}>
        <Suspender value="r" />
        <c.Option value="a">A</c.Option>
      </Suspense>
    );
    // In an async act: a render that suspends in a sync act never retries in jsdom.
    await act(async () => {
      render(c.ui({ open: true, results }));
    });
    await flushTasks(2);
    expect(screen.getByTestId("loading")).toBeInTheDocument();
    expectList();
    await act(async () => resolve("r"));
    await flushTasks(2);
    expect(screen.queryByTestId("loading")).toBeNull();
    expectList();
  });

  it("a List behind a suspending boundary: not referenced during the fallback, referenced once revealed", async () => {
    const { Suspender, resolve } = createSuspender();
    const wrap: Wrap = (list) => (
      <Suspense fallback={<span data-testid="fallback" />}>
        <Suspender value="l" />
        {list}
      </Suspense>
    );
    await act(async () => {
      render(c.ui({ open: true, wrap }));
    });
    await flushTasks(2);
    expect(screen.getByTestId("fallback")).toBeInTheDocument();
    expect(listEl()).toBeNull();
    expectNoList();
    await act(async () => resolve("l"));
    await flushTasks(2);
    expectList();
  });

  it.each([false, true])(
    "closed server HTML (keepMounted %s) has no aria-controls: the Root knows the List is not rendered; hydration keeps it so, without a warning",
    async (keepMounted) => {
      const { container, server } = await hydrate(c.ui({ open: false, keepMounted }));
      const serverOwners = [...server.querySelectorAll('[data-testid="owner"]')];
      expect(serverOwners.length).toBeGreaterThan(0);
      expect(server.querySelector("[role=listbox]")).toBeNull();
      for (const el of serverOwners) expect(el).not.toHaveAttribute("aria-controls");
      expect(danglingRefs(server)).toEqual([]);
      for (const el of container.querySelectorAll('[data-testid="owner"]')) {
        expect(el).not.toHaveAttribute("aria-controls");
      }
      expect(danglingRefs(container)).toEqual([]);
    },
  );

  it("defaultOpen server HTML renders the List and references it; hydration keeps it, without a warning", async () => {
    const { container, server } = await hydrate(c.uncontrolled(undefined, true));
    const list = server.querySelector("[role=listbox]");
    expect(list).not.toBeNull();
    const serverOwners = [...server.querySelectorAll('[data-testid="owner"]')];
    expect(serverOwners.length).toBeGreaterThan(0);
    for (const el of serverOwners) expect(tokens(el, "aria-controls")).toEqual([list!.id]);
    const hydratedList = container.querySelector("[role=listbox]");
    expect(hydratedList).not.toBeNull();
    for (const el of container.querySelectorAll('[data-testid="owner"]')) {
      expect(tokens(el, "aria-controls")).toEqual([hydratedList!.id]);
    }
    expect(danglingRefs(container)).toEqual([]);
  });

  it("an async open: nothing dangles while it is pending; the List is named once it settles", async () => {
    const gate = deferred();
    render(c.uncontrolled(() => gate.promise));
    await flushMicrotasks();
    await act(async () => c.opener().click());
    await flushTasks(2);
    expect(owners()[0]).toHaveAttribute("data-pending");
    // Pending: the content renders from the committed state, so the List is not mounted yet and
    // nothing names it; the combobox is still collapsed.
    expect(listEl()).toBeNull();
    expect(owners()[0]).toHaveAttribute("aria-expanded", "false");
    expectNoList();
    await act(async () => gate.resolve());
    await flushTasks(2);
    expect(owners()[0]).not.toHaveAttribute("data-pending");
    expect(owners()[0]).toHaveAttribute("aria-expanded", "true");
    expectList();
  });

  it("a rejected open leaves no reference behind", async () => {
    render(
      c.uncontrolled(async (_next, details) => {
        await Promise.resolve();
        details.reject();
      }),
    );
    await flushMicrotasks();
    await act(async () => c.opener().click());
    await flushTasks(3);
    expect(listEl()).toBeNull();
    expect(owners()[0]).toHaveAttribute("aria-expanded", "false");
    expectNoList();
  });
});

// --- Tabs Tab → Panel --------------------------------------------------------------------------

interface TabsUiOptions {
  readonly root?: Partial<TabsRootProps>;
  readonly values?: readonly string[];
  /** The values that get a Panel (default: every value). */
  readonly panels?: readonly string[];
  readonly keepMounted?: boolean | "until-found";
  /** The consumer's own `aria-controls` on every Tab. */
  readonly own?: string;
  readonly panel?: (value: string) => ReactNode;
  /** Wraps each Panel. */
  readonly wrapPanel?: (value: string, panel: ReactNode) => ReactNode;
}

function tabsUi({
  root = { defaultValue: "a" },
  values = ["a", "b", "c"],
  panels = values,
  keepMounted,
  own,
  panel = (v) => `Panel ${v}`,
  wrapPanel = (_v, p) => p,
}: TabsUiOptions = {}): ReactNode {
  return (
    <Tabs.Root {...root}>
      <Tabs.List aria-label="Sections">
        {values.map((v) => (
          <Tabs.Tab key={v} value={v} aria-controls={own}>
            {v.toUpperCase()}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {panels.map((v) => (
        <Fragment key={v}>
          {wrapPanel(
            v,
            <Tabs.Panel value={v} keepMounted={keepMounted}>
              {panel(v)}
            </Tabs.Panel>,
          )}
        </Fragment>
      ))}
    </Tabs.Root>
  );
}

const tabEl = (name: string, root: ParentNode = document) =>
  [...root.querySelectorAll<HTMLElement>('[role="tab"]')].find((t) => t.textContent === name)!;
const panelIdOf = (t: Element) => t.id.replace("-tab-", "-panel-");

/**
 * `aria-controls` of every Tab under `root`: its panel id where `controlled` lists the Tab's
 * name, absent otherwise; and no IDREF under `root` dangles.
 */
function expectControls(controlled: readonly string[], root: ParentNode = document.body): void {
  const found = [...root.querySelectorAll('[role="tab"]')];
  expect(found.length).toBeGreaterThan(0);
  for (const t of found) {
    const name = t.textContent ?? "";
    if (controlled.includes(name)) {
      expect(t, name).toHaveAttribute("aria-controls", panelIdOf(t));
    } else {
      expect(t, name).not.toHaveAttribute("aria-controls");
    }
  }
  expect(danglingRefs(root)).toEqual([]);
}

describe("Tabs Tab → Panel (conventions 1.1.1, tabs.md 6, #241)", () => {
  it("default mount: only the selected tab, whose Panel is mounted, names it", async () => {
    render(tabsUi());
    await flushMicrotasks();
    expectControls(["A"]);
  });

  it("a pending switch: the optimistic tab is selected and names nothing, the previous tab keeps its mounted panel; the commit swaps them", async () => {
    const gate = deferred();
    render(tabsUi({ root: { defaultValue: "a", valueChangeAction: () => gate.promise } }));
    await flushMicrotasks();
    await act(async () => tabEl("B").click());
    await flushTasks(2);
    expect(tabEl("B")).toHaveAttribute("aria-selected", "true");
    expect(tabEl("B")).toHaveAttribute("data-pending");
    expect(tabEl("A")).toHaveAttribute("aria-selected", "false");
    expect(document.getElementById(panelIdOf(tabEl("A")))).not.toBeNull();
    expectControls(["A"]);
    await act(async () => gate.resolve());
    await flushTasks(2);
    expect(tabEl("B")).not.toHaveAttribute("data-pending");
    expectControls(["B"]);
  });

  it("a rejected action changes no reference", async () => {
    render(
      tabsUi({
        root: {
          defaultValue: "a",
          valueChangeAction: async (_next, details) => {
            await Promise.resolve();
            details.reject();
          },
        },
      }),
    );
    await flushMicrotasks();
    await act(async () => tabEl("B").click());
    await flushTasks(3);
    expect(tabEl("A")).toHaveAttribute("aria-selected", "true");
    expectControls(["A"]);
  });

  it("a controlled parent that ignores the change: no reference changes", async () => {
    const gate = deferred();
    render(tabsUi({ root: { value: "a", valueChangeAction: () => gate.promise } }));
    await flushMicrotasks();
    await act(async () => tabEl("B").click());
    await flushTasks(2);
    expectControls(["A"]);
    await act(async () => gate.resolve());
    await flushTasks(2);
    expect(tabEl("A")).toHaveAttribute("aria-selected", "true");
    expectControls(["A"]);
  });

  it("a Panel that suspends in the transition: as pending until it commits", async () => {
    const { Suspender, resolve } = createSuspender();
    resolve("a");
    await act(async () => {
      render(
        <Suspense fallback={<span data-testid="fallback" />}>
          {tabsUi({ panel: (v) => <Suspender value={v} /> })}
        </Suspense>,
      );
    });
    await flushMicrotasks();
    expectControls(["A"]);
    await act(async () => tabEl("B").click());
    await flushTasks(2);
    expect(tabEl("B")).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByTestId("fallback")).toBeNull();
    expectControls(["A"]);
    await act(async () => resolve("b"));
    await flushTasks(2);
    expectControls(["B"]);
  });

  it("a Suspense boundary around the Panel showing its fallback: the selected tab names nothing, then its panel once revealed", async () => {
    const { Suspender, resolve } = createSuspender();
    await act(async () => {
      render(
        tabsUi({
          panel: (v) => <Suspender value={v} />,
          wrapPanel: (v, p) => (
            <Suspense key={v} fallback={<span data-testid="fallback" />}>
              {p}
            </Suspense>
          ),
        }),
      );
    });
    await flushTasks(2);
    expect(screen.getByTestId("fallback")).toBeInTheDocument();
    expect(tabEl("A")).toHaveAttribute("aria-selected", "true");
    expectControls([]);
    await act(async () => resolve("a"));
    await flushTasks(2);
    expect(screen.queryByTestId("fallback")).toBeNull();
    expectControls(["A"]);
  });

  it("keepMounted: a hidden panel is not referenced; revealed, it is", async () => {
    render(tabsUi({ keepMounted: true }));
    await flushTasks(2);
    // In the DOM, inside `<Activity mode="hidden">`, which disconnects its layout effects.
    expect(document.getElementById(panelIdOf(tabEl("B")))).not.toBeNull();
    expectControls(["A"]);
    await act(async () => tabEl("B").click());
    await flushTasks(2);
    expectControls(["B"]);
  });

  it('keepMounted="until-found": every panel is mounted, so every tab names its panel', async () => {
    render(tabsUi({ keepMounted: "until-found" }));
    await flushMicrotasks();
    expectControls(["A", "B", "C"]);
    await act(async () => tabEl("C").click());
    await flushTasks(2);
    expectControls(["A", "B", "C"]);
  });

  it("a Tab with no Panel names nothing, selected or not", async () => {
    render(tabsUi({ panels: ["a"], root: { defaultValue: "b" } }));
    await flushMicrotasks();
    expect(tabEl("B")).toHaveAttribute("aria-selected", "true");
    expectControls([]);
    await act(async () => tabEl("A").click());
    await flushTasks(2);
    expectControls(["A"]);
  });

  it("the consumer's own token is kept exactly without the library's and merged with it", async () => {
    render(
      <>
        {tabsUi({ own: "mine" })}
        <span id="mine">Mine</span>
      </>,
    );
    await flushMicrotasks();
    expect(tokens(tabEl("A"), "aria-controls")).toEqual(["mine", panelIdOf(tabEl("A"))]);
    expect(tabEl("B")).toHaveAttribute("aria-controls", "mine");
    expect(tabEl("C")).toHaveAttribute("aria-controls", "mine");
    await act(async () => tabEl("B").click());
    await flushTasks(2);
    expect(tabEl("A")).toHaveAttribute("aria-controls", "mine");
    expect(tokens(tabEl("B"), "aria-controls")).toEqual(["mine", panelIdOf(tabEl("B"))]);
    expect(danglingRefs(document.body)).toEqual([]);
  });

  it("StrictMode: the double effects leave the Panels registered", async () => {
    render(<StrictMode>{tabsUi()}</StrictMode>);
    await flushMicrotasks();
    expectControls(["A"]);
    await act(async () => tabEl("B").click());
    await flushTasks(2);
    expectControls(["B"]);
  });

  it("an <Activity> around the whole Tabs: hidden, nothing is asserted; shown again, the selected tab names its Panel", async () => {
    const ui = (mode: "visible" | "hidden") => <Activity mode={mode}>{tabsUi()}</Activity>;
    const { rerender } = render(ui("visible"));
    await flushMicrotasks();
    expectControls(["A"]);
    await act(async () => rerender(ui("hidden")));
    await flushTasks(2);
    await act(async () => rerender(ui("visible")));
    await flushTasks(2);
    expectControls(["A"]);
    await act(async () => tabEl("B").click());
    await flushTasks(2);
    expectControls(["B"]);
  });

  // tabs.md 6 "Mechanism": a presence change re-renders the Tabs and no Panel, whatever form the
  // Root's `children` takes (#241 review S1). Same counts as before #241.
  it.each([
    ["element", false],
    ["function", true],
  ] as const)(
    "%s children: the settling renders re-render no Panel content",
    async (_name, asFunction) => {
      const renders: string[] = [];
      function Probe({ value }: { value: string }) {
        renders.push(value);
        return `Panel ${value}`;
      }
      const content = () => (
        <>
          <Tabs.List aria-label="Sections">
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a">
            <Probe value="a" />
          </Tabs.Panel>
          <Tabs.Panel value="b">
            <Probe value="b" />
          </Tabs.Panel>
        </>
      );
      render(<Tabs.Root defaultValue="a">{asFunction ? content : content()}</Tabs.Root>);
      await flushMicrotasks();
      expect(renders).toEqual(["a"]);
      renders.length = 0;
      await act(async () => tabEl("B").click());
      await flushTasks(2);
      // Function children re-run for the optimistic render, which re-renders the old Panel, and
      // for the committed one, in which it is hidden and rendered last (tabs.md 5.1).
      expect(renders).toEqual(asFunction ? ["a", "b", "a"] : ["b"]);
      expectControls(["B"]);
    },
  );

  it("two Panels sharing a value: the tab keeps its reference while one is still mounted", async () => {
    let setSecond!: (on: boolean) => void;
    function Twice() {
      const [second, set] = useState(true);
      setSecond = set;
      return (
        <Tabs.Root defaultValue="a">
          <Tabs.List aria-label="Sections">
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a">One</Tabs.Panel>
          {second && <Tabs.Panel value="a">Two</Tabs.Panel>}
        </Tabs.Root>
      );
    }
    render(<Twice />);
    await flushMicrotasks();
    expectControls(["A"]);
    await act(async () => setSecond(false));
    await flushMicrotasks();
    expectControls(["A"]);
  });

  it("server HTML names every tab's panel; hydration matches without a warning, then drops the unmounted ones", async () => {
    const { container, server } = await hydrate(tabsUi());
    for (const t of server.querySelectorAll('[role="tab"]')) {
      expect(t).toHaveAttribute("aria-controls", panelIdOf(t));
    }
    // The selected tab's panel is in the server HTML; the other tabs are unselected.
    expect(server.querySelector(`[id="${panelIdOf(tabEl("A", server))}"]`)).not.toBeNull();
    expect(tabEl("B", server)).toHaveAttribute("aria-selected", "false");
    expectControls(["A"], container);
  });

  it("rapid arrow keys with automatic activation never leave a dangling id (tabs.md 9.3)", async () => {
    const ds = sequencedDeferreds(3);
    render(
      tabsUi({
        values: ["a", "b", "c", "d"],
        root: { defaultValue: "a", valueChangeAction: () => ds.next() },
      }),
    );
    await flushMicrotasks();
    const user = setupUser();
    await user.tab();
    for (let i = 0; i < 3; i++) {
      await user.keyboard("{ArrowRight}");
      expectControls(["A"]);
    }
    expect(tabEl("D")).toHaveAttribute("aria-selected", "true");
    await act(async () => {
      ds[0]!.resolve();
      ds[1]!.resolve();
    });
    await flushTasks(2);
    expect(danglingRefs(document.body)).toEqual([]);
    await act(async () => ds[2]!.resolve());
    await flushTasks(2);
    expectControls(["D"]);
  });
});
