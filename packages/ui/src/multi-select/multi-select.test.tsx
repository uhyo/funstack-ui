// MultiSelect (design/components/multi-select.md), jsdom. The value contract (pending,
// optimistic, rejections, overlap and the replay of resolved changes, controlled veto, details)
// runs through the shared value-action suite with the driver in __tests__/drivers/multi-select.tsx;
// this file covers what is MultiSelect's own: the markup and ARIA, open and close, a pick that
// toggles and keeps the listbox open, the keys and typeahead, the initial active option, options
// that suspend on open, the Value part, the Label, the hidden inputs, `required`, form reset,
// `disabled`, Field, and the Select `multiple` warning.
//
// In multi-select.browser.test.tsx instead: the top layer and light dismiss, the Trigger's press
// while open, the validity element in each engine (blocked submit, focus hand-over), the real
// keyboard (Space on a button), anchoring.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Suspense, startTransition, use, useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { multiSelectDriver } from "../__tests__/drivers/multi-select.js";
import {
  createSuspender,
  deferred,
  expectNotPending,
  expectPending,
  flushTasks,
  setupUser,
  silenceErrors,
  silenceWarnings,
  errorProbe,
  ErrorWatch,
  expectReported,
} from "../__tests__/helpers.js";
import type { ErrorProbe } from "../__tests__/helpers.js";
import {
  createOverlayHarness,
  describeOverlayOpenState,
  popoverLikeDriver,
} from "../__tests__/overlay-open-state-suite.js";
import { describeValueAction } from "../__tests__/value-action-suite.js";
import { Field } from "../field/index.js";
import { Select } from "../select/index.js";
import { MultiSelect } from "./index.js";
import { MultiSelectContext } from "./multi-select-context.js";
import { describeStrictStyle } from "../__tests__/strict-style-suite.js";
import type { Rejectable } from "../internal/types.js";
import type {
  MultiSelectOpenChangeDetails,
  MultiSelectPopupProps,
  MultiSelectRootProps,
  MultiSelectRootState,
  MultiSelectTriggerProps,
  MultiSelectTriggerState,
  MultiSelectValueChangeDetails,
  MultiSelectValueState,
} from "./index.js";

describeValueAction(multiSelectDriver);

interface OpenStateHarnessProps {
  trigger?: Partial<MultiSelectTriggerProps> | false;
  popup?: Partial<MultiSelectPopupProps>;
  /** Popup content; default: a List (`content`) with two options. */
  content?: ReactNode;
}

/** The parity harness of the shared open-state suite (`createOverlayHarness`). */
const OpenStateHarness = createOverlayHarness<MultiSelectOpenChangeDetails, OpenStateHarnessProps>(
  (rootProps, { trigger, popup, content }) => (
    <MultiSelect.Root {...rootProps}>
      <MultiSelect.Label>Toppings</MultiSelect.Label>
      {trigger !== false && (
        <MultiSelect.Trigger data-testid="trigger" {...trigger}>
          <MultiSelect.Value placeholder="Choose" />
        </MultiSelect.Trigger>
      )}
      <MultiSelect.Popup data-testid="popup" {...popup}>
        {content ?? (
          // The List carries `content`: the top-level element of the Popup's content, which
          // `keepMounted`'s Activity hides with `display: none`.
          <MultiSelect.List data-testid="content">
            <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
            <MultiSelect.Option value="olive">Olive</MultiSelect.Option>
          </MultiSelect.List>
        )}
      </MultiSelect.Popup>
    </MultiSelect.Root>
  ),
);

// #270 safety net (memo/reviewer/refactor-audit-2.md 1.5): MultiSelect's open state is the
// useOverlayRoot contract of Popover, Menu and Combobox. A pick keeps the listbox open, so the
// one part-initiated close is a Trigger click while open (a `popovertarget` invoker); a
// dismissal is a `hidePopover()` (Escape, light dismiss). The Trigger renders `aria-expanded`
// and must be a `<button>` (no link variant), as Dialog's rows run.
describeOverlayOpenState<MultiSelectOpenChangeDetails>({
  ...popoverLikeDriver(),
  name: "MultiSelect",
  component: "multi-select",
  Harness: OpenStateHarness,
  popoverTarget: false,
  partCloses: [
    {
      name: "the Trigger",
      close: (user) => user.click(screen.getByTestId("trigger")),
      cancelsClick: true,
      closeArgs: [],
      returnsFocus: false,
    },
  ],
  closeIntents: {
    render: (probe) => (
      <MultiSelect.Root defaultOpen>
        {probe}
        <MultiSelect.Trigger aria-label="Probe" />
        <MultiSelect.Popup data-testid="popup">
          <MultiSelect.List aria-label="Probe" />
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
    useIntents: () => use(MultiSelectContext)!.popover,
  },
});

type Action = (next: string[], details: MultiSelectValueChangeDetails) => unknown;

const TOPPINGS = [
  { value: "ham", name: "Ham" },
  { value: "olive", name: "Olive" },
  { value: "corn", name: "Corn" },
  { value: "onion", name: "Onion" },
] as const;

function Options({ disabled = [] }: { disabled?: readonly string[] }) {
  return TOPPINGS.map((t) => (
    <MultiSelect.Option
      key={t.value}
      value={t.value}
      disabled={disabled.includes(t.value)}
      data-testid={`opt-${t.value}`}
    >
      {t.name}
    </MultiSelect.Option>
  ));
}

interface HarnessProps {
  root?: Partial<MultiSelectRootProps>;
  value?: ReactNode;
  list?: ReactNode;
  errors?: ErrorProbe;
  disabledOptions?: readonly string[];
}

function Box({ root, value, list, disabledOptions }: HarnessProps) {
  return (
    <MultiSelect.Root {...root}>
      <MultiSelect.Label data-testid="label">Toppings</MultiSelect.Label>
      <MultiSelect.Trigger data-testid="trigger">
        {value ?? <MultiSelect.Value data-testid="value" placeholder="Choose toppings" />}
      </MultiSelect.Trigger>
      <MultiSelect.Popup data-testid="popup">
        <MultiSelect.List data-testid="list">
          {list ?? <Options disabled={disabledOptions} />}
        </MultiSelect.List>
        <MultiSelect.Empty>No toppings</MultiSelect.Empty>
      </MultiSelect.Popup>
    </MultiSelect.Root>
  );
}

function Harness(props: HarnessProps) {
  const box = props.errors ? (
    <ErrorWatch probe={props.errors}>
      <Box {...props} />
    </ErrorWatch>
  ) : (
    <Box {...props} />
  );
  return (
    <form data-testid="form">
      <button type="button" data-testid="elsewhere">
        Elsewhere
      </button>
      {box}
      <input data-testid="next" aria-label="Next" />
    </form>
  );
}

const trigger = () => screen.getByTestId("trigger");
const popup = () => screen.getByTestId("popup");
const list = () => screen.getByTestId("list");
const option = (v: string) => screen.getByTestId(`opt-${v}`);
const isOpen = () => popup().matches(":popover-open");
const shown = () => screen.getByTestId("value").textContent;
const activeValue = () => {
  const id = trigger().getAttribute("aria-activedescendant");
  return id === null ? null : (document.getElementById(id)?.getAttribute("data-testid") ?? "?");
};
const formValues = () =>
  new FormData(screen.getByTestId("form") as HTMLFormElement).getAll("toppings");
const validity = () => trigger().nextElementSibling as HTMLSelectElement;

async function openWithClick(user: ReturnType<typeof setupUser>) {
  await user.click(trigger());
  await flushTasks(2);
}

describe("MultiSelect (jsdom)", () => {
  describe("markup and ARIA (B.1, B.9)", () => {
    it("renders a button combobox, a multiselectable listbox and one hidden input per value", async () => {
      const user = setupUser();
      render(<Harness root={{ name: "toppings", defaultValue: ["ham", "olive"] }} />);
      const t = trigger();
      expect(t.tagName).toBe("BUTTON");
      expect(t).toHaveAttribute("type", "button");
      expect(t).toHaveAttribute("role", "combobox");
      expect(t).toHaveAttribute("aria-expanded", "false");
      // The List is not rendered while closed, so nothing names it (conventions 1.1.1, #236).
      expect(t).not.toHaveAttribute("aria-controls");
      expect(t).not.toHaveAttribute("aria-activedescendant");
      expect(t).not.toHaveAttribute("aria-required");
      expect(t).not.toHaveAttribute("aria-haspopup");
      expect(t).toHaveAttribute("popovertarget", popup().id);
      expect(t).toHaveAccessibleName("Toppings");
      expect(screen.getByTestId("label")).toHaveAttribute("for", t.id);
      expect(popup()).toHaveAttribute("popover", "auto");
      // The values are shown raw until their options were seen (B.7).
      expect(shown()).toBe("ham, olive");
      expect(formValues()).toEqual(["ham", "olive"]);
      expect(t.nextElementSibling?.tagName).not.toBe("SELECT");

      await openWithClick(user);
      expect(isOpen()).toBe(true);
      expect(t).toHaveAttribute("aria-expanded", "true");
      expect(t).toHaveAttribute("data-open", "");
      expect(t).toHaveAttribute("aria-controls", list().id);
      expect(list()).toHaveAttribute("role", "listbox");
      expect(list()).toHaveAttribute("aria-multiselectable", "true");
      expect(list()).toHaveAttribute("aria-labelledby", screen.getByTestId("label").id);
      expect(list()).not.toHaveAttribute("aria-busy");
      for (const t of TOPPINGS) {
        expect(option(t.value)).toHaveAttribute("role", "option");
        expect(option(t.value)).toHaveAttribute(
          "aria-selected",
          String(["ham", "olive"].includes(t.value)),
        );
      }
      expect(option("ham")).toHaveAttribute("data-selected", "");
      expect(option("corn")).not.toHaveAttribute("data-selected");
      // The labels are learnt from the mounted options.
      expect(shown()).toBe("Ham, Olive");
      expect(screen.queryByText("No toppings")).toBeNull();
      expect(document.activeElement).toBe(trigger());
    });

    it("keeps one nameless hidden input while empty and shows the placeholder", () => {
      render(<Harness root={{ name: "toppings" }} />);
      const inputs = document.querySelectorAll<HTMLInputElement>('input[type="hidden"]');
      expect(inputs).toHaveLength(1);
      expect(inputs[0]!.name).toBe("");
      expect(formValues()).toEqual([]);
      expect(shown()).toBe("Choose toppings");
      expect(screen.getByTestId("value")).toHaveAttribute("data-empty", "");
    });

    it("server-renders no popovertarget, the Value and the validity element", () => {
      const html = renderToString(
        <MultiSelect.Root name="toppings" defaultValue={["ham"]} required>
          <MultiSelect.Label>Toppings</MultiSelect.Label>
          <MultiSelect.Trigger>
            <MultiSelect.Value>
              {({ value }) => value.map((v) => v.toUpperCase())}
            </MultiSelect.Value>
          </MultiSelect.Trigger>
          <MultiSelect.Popup>
            <MultiSelect.List>
              <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
            </MultiSelect.List>
          </MultiSelect.Popup>
        </MultiSelect.Root>,
      );
      expect(html).not.toContain("popovertarget");
      expect(html).toContain('role="combobox"');
      expect(html).toContain('aria-expanded="false"');
      expect(html).toContain('aria-required="true"');
      expect(html).toContain("HAM");
      expect(html).toContain('<input type="hidden" name="toppings" value="ham"/>');
      expect(html).toMatch(/<select tabindex="-1" aria-hidden="true"[^>]*>/);
      // The default selection is not empty: the validity element is not required.
      expect(html).not.toMatch(/<select[^>]* required/);
      // The children render only while open.
      expect(html).not.toContain('role="option"');
    });

    it("warns in development when the Trigger has no name", async () => {
      const errors = silenceErrors();
      render(
        <MultiSelect.Root>
          <MultiSelect.Trigger />
          <MultiSelect.Popup>
            <MultiSelect.List aria-label="x" />
          </MultiSelect.Popup>
        </MultiSelect.Root>,
      );
      await flushTasks();
      expect(errors.mock.calls.map((c) => String(c[0]))).toContainEqual(
        expect.stringContaining("MultiSelect.Trigger: the combobox has no accessible name"),
      );
    });
  });

  describe("open and close (B.4)", () => {
    it("the Trigger toggles the listbox through openChangeAction; Escape is a fact", async () => {
      const user = setupUser();
      const openChangeAction = vi.fn<(next: boolean, d: MultiSelectOpenChangeDetails) => void>();
      const onOpenChange = vi.fn<(next: boolean, d: MultiSelectOpenChangeDetails) => void>();
      render(<Harness root={{ openChangeAction, onOpenChange }} />);
      await openWithClick(user);
      expect(isOpen()).toBe(true);
      expect(openChangeAction).toHaveBeenLastCalledWith(
        true,
        expect.objectContaining({ reason: "activate" }),
      );
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(openChangeAction).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "activate" }),
      );
      expect(onOpenChange).not.toHaveBeenCalled();

      await openWithClick(user);
      // A dismissal (Escape, light dismiss: the platform's, see the browser tests).
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "dismiss" }),
      );
      expect(document.activeElement).toBe(trigger());
    });

    // #207 (conventions 2.4.1): `open` stays as it was, in both directions.
    it("focus leaving while an open is on its way cancels the open", async () => {
      const opening = deferred();
      const openChangeAction = vi.fn((next: boolean, _: MultiSelectOpenChangeDetails) =>
        next ? opening.promise : undefined,
      );
      const user = setupUser();
      render(<Harness root={{ openChangeAction }} />);
      act(() => trigger().focus());
      await user.keyboard("{ArrowDown}");
      act(() => trigger().blur());
      await flushTasks(2);
      await act(async () => opening.resolve());
      await flushTasks(2);
      expect(popup().matches(":popover-open")).toBe(false);
      expect(trigger()).toHaveAttribute("aria-expanded", "false");
      expect(openChangeAction).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "activate" }),
      );
    });

    it("openChangeAction with details.reject(): an open stays closed, a close stays open", async () => {
      const user = setupUser();
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      let refuse = true;
      const openChangeAction = vi.fn(
        (_next: boolean, d: MultiSelectOpenChangeDetails & Rejectable) => {
          if (refuse) d.reject();
        },
      );
      render(<Harness root={{ openChangeAction }} />);
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      refuse = false;
      await openWithClick(user);
      expect(isOpen()).toBe(true);
      refuse = true;
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(openChangeAction).toHaveBeenCalledTimes(3);
      expect(reportError).not.toHaveBeenCalled();
    });

    it("Alt+ArrowUp closes without toggling; Tab closes without toggling", async () => {
      const user = setupUser();
      const action = vi.fn<Action>();
      const onOpenChange = vi.fn();
      render(<Harness root={{ valueChangeAction: action, onOpenChange }} />);
      trigger().focus();
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(activeValue()).toBe("opt-ham");
      await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(action).not.toHaveBeenCalled();

      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      expect(activeValue()).toBe("opt-ham");
      await user.tab();
      await flushTasks(2);
      expect(document.activeElement).toBe(screen.getByTestId("next"));
      expect(isOpen()).toBe(false);
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "dismiss" }),
      );
      expect(action).not.toHaveBeenCalled();
    });

    it("the Label focuses the Trigger and does not open the listbox", async () => {
      const user = setupUser();
      const openChangeAction = vi.fn();
      render(<Harness root={{ openChangeAction }} />);
      await user.click(screen.getByTestId("label"));
      await flushTasks(2);
      expect(document.activeElement).toBe(trigger());
      expect(isOpen()).toBe(false);
      expect(openChangeAction).not.toHaveBeenCalled();
    });

    it("an open held by a slow openChangeAction shows data-pending on the Trigger", async () => {
      const user = setupUser();
      const gate = deferred();
      render(<Harness root={{ openChangeAction: () => gate.promise }} />);
      await user.click(trigger());
      expectPending(trigger());
      expect(trigger()).toHaveAttribute("data-open", "");
      expect(isOpen()).toBe(false);
      await act(async () => gate.resolve());
      await flushTasks(2);
      expectNotPending(trigger());
      expect(isOpen()).toBe(true);
    });
  });

  describe("a pick (B.5)", () => {
    it("toggles with a click and Enter / Space, keeps the listbox open and the focus", async () => {
      const user = setupUser();
      const action = vi.fn<Action>();
      render(<Harness root={{ name: "toppings", valueChangeAction: action }} />);
      await openWithClick(user);
      await user.click(option("olive"));
      expect(action).toHaveBeenLastCalledWith(
        ["olive"],
        expect.objectContaining({ reason: "activate", added: ["olive"], removed: [] }),
      );
      expect(action.mock.lastCall![1].event?.type).toBe("click");
      expect(isOpen()).toBe(true);
      expect(document.activeElement).toBe(trigger());
      expect(activeValue()).toBe("opt-olive");
      expect(shown()).toBe("Olive");

      await user.keyboard("{ArrowUp}");
      expect(activeValue()).toBe("opt-ham");
      await user.keyboard("{Enter}");
      expect(action).toHaveBeenLastCalledWith(
        ["olive", "ham"],
        expect.objectContaining({ added: ["ham"], removed: [] }),
      );
      expect(action.mock.lastCall![1].event?.type).toBe("keydown");
      // Pick order (B.6).
      expect(shown()).toBe("Olive, Ham");
      expect(formValues()).toEqual(["olive", "ham"]);
      await user.keyboard(" ");
      expect(action).toHaveBeenLastCalledWith(
        ["olive"],
        expect.objectContaining({ added: [], removed: ["ham"] }),
      );
      expect(isOpen()).toBe(true);
      expect(option("ham")).toHaveAttribute("aria-selected", "false");
    });

    it("never toggles a disabled option; Enter with no active option does nothing", async () => {
      const user = setupUser();
      const action = vi.fn<Action>();
      render(<Harness root={{ valueChangeAction: action }} disabledOptions={["olive"]} />);
      trigger().focus();
      await user.keyboard("{Home}");
      await flushTasks(2);
      expect(activeValue()).toBe("opt-ham");
      await user.click(option("olive"));
      expect(action).not.toHaveBeenCalled();
      expect(option("olive")).toHaveAttribute("aria-disabled", "true");
      expect(document.activeElement).toBe(trigger());
      // The arrows skip it.
      await user.keyboard("{ArrowDown}");
      expect(activeValue()).toBe("opt-corn");
    });

    it("a rejection rolls back that pick only; the listbox, the active option and focus stay", async () => {
      const user = setupUser();
      const first = deferred();
      const second = deferred();
      const calls = [first, second];
      const errors = errorProbe();
      render(
        <Harness
          root={{ name: "toppings", valueChangeAction: () => calls.shift()!.promise }}
          errors={errors}
        />,
      );
      await openWithClick(user);
      await user.click(option("ham"));
      await user.click(option("olive"));
      expect(shown()).toBe("Ham, Olive");
      expectPending(option("ham"));
      expectPending(option("olive"));
      expectPending(trigger());
      await act(async () => second.resolve());
      expectPending(trigger());
      const failure = new Error("ham failed");
      await act(async () => first.reject(failure));
      await flushTasks(2);
      expectReported(errors, failure);
      expect(shown()).toBe("Olive");
      expect(option("ham")).toHaveAttribute("aria-selected", "false");
      expectNotPending(trigger());
      expect(isOpen()).toBe(true);
      expect(activeValue()).toBe("opt-olive");
      expect(document.activeElement).toBe(trigger());
    });

    it("a dismissal while a pick is pending closes at once; the pick still commits", async () => {
      const user = setupUser();
      const gate = deferred();
      render(<Harness root={{ valueChangeAction: () => gate.promise }} />);
      await openWithClick(user);
      await user.click(option("corn"));
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expectPending(trigger());
      await act(async () => gate.resolve());
      expect(shown()).toBe("Corn");
      expectNotPending(trigger());
    });
  });

  describe("keyboard (B.8)", () => {
    it("opens on Enter / Space / ArrowDown at the first selected option, else the first one", async () => {
      const user = setupUser();
      render(<Harness root={{ defaultValue: ["corn", "olive"] }} />);
      trigger().focus();
      for (const key of ["{Enter}", " ", "{ArrowDown}", "{Alt>}{ArrowDown}{/Alt}"]) {
        await user.keyboard(key);
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        // Document order, not pick order.
        expect(activeValue()).toBe("opt-olive");
        act(() => popup().hidePopover());
        await flushTasks(2);
      }
    });

    it("opens on ArrowUp at the first selected option, else the last; Home / End at the edges", async () => {
      const user = setupUser();
      render(<Harness disabledOptions={["onion"]} />);
      trigger().focus();
      await user.keyboard("{ArrowUp}");
      await flushTasks(2);
      expect(activeValue()).toBe("opt-corn");
      act(() => popup().hidePopover());
      await flushTasks(2);
      await user.keyboard("{Home}");
      await flushTasks(2);
      expect(activeValue()).toBe("opt-ham");
      act(() => popup().hidePopover());
      await flushTasks(2);
      await user.keyboard("{End}");
      await flushTasks(2);
      expect(activeValue()).toBe("opt-corn");
    });

    it("moves with the arrows, Home / End and PageUp / PageDown; stays at the ends unless loop", async () => {
      const user = setupUser();
      const { unmount } = render(<Harness />);
      trigger().focus();
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      expect(activeValue()).toBe("opt-ham");
      await user.keyboard("{ArrowUp}");
      expect(activeValue()).toBe("opt-ham");
      await user.keyboard("{End}");
      expect(activeValue()).toBe("opt-onion");
      await user.keyboard("{ArrowDown}");
      expect(activeValue()).toBe("opt-onion");
      await user.keyboard("{PageUp}");
      expect(activeValue()).toBe("opt-ham");
      await user.keyboard("{PageDown}");
      expect(activeValue()).toBe("opt-onion");
      await user.keyboard("{Home}");
      expect(activeValue()).toBe("opt-ham");
      unmount();

      render(<Harness root={{ loop: true }} />);
      trigger().focus();
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      await user.keyboard("{ArrowUp}");
      expect(activeValue()).toBe("opt-onion");
      await user.keyboard("{ArrowDown}");
      expect(activeValue()).toBe("opt-ham");
    });

    it("typeahead opens at the match, cycles on a repeated letter, and Space joins a live buffer", async () => {
      const user = setupUser();
      const action = vi.fn<Action>();
      render(
        <Harness
          root={{ valueChangeAction: action }}
          list={
            <>
              <MultiSelect.Option value="a" data-testid="opt-a">
                Green olive
              </MultiSelect.Option>
              <MultiSelect.Option value="b" data-testid="opt-b">
                Green pepper
              </MultiSelect.Option>
              <MultiSelect.Option value="c" data-testid="opt-c" label="Garlic">
                <span aria-hidden>🧄</span> Garlic
              </MultiSelect.Option>
              <MultiSelect.Option value="d" data-testid="opt-d">
                Ham
              </MultiSelect.Option>
            </>
          }
        />,
      );
      trigger().focus();
      await user.keyboard("h");
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(activeValue()).toBe("opt-d");
      expect(action).not.toHaveBeenCalled();
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        vi.advanceTimersByTime(600);
        await user.keyboard("g");
        expect(activeValue()).toBe("opt-a");
        await user.keyboard("g");
        expect(activeValue()).toBe("opt-b");
        await user.keyboard("g");
        // The `label` prop is the typeahead text.
        expect(activeValue()).toBe("opt-c");
        vi.advanceTimersByTime(600);
        await user.keyboard("green p");
        expect(activeValue()).toBe("opt-b");
        // Space was part of the buffer: nothing toggled.
        expect(action).not.toHaveBeenCalled();
        vi.advanceTimersByTime(600);
        await user.keyboard(" ");
        expect(action).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });

    it("ignores Ctrl / Meta chords and does nothing while disabled", async () => {
      const user = setupUser();
      const { unmount } = render(<Harness />);
      trigger().focus();
      await user.keyboard("{Control>}{ArrowDown}{/Control}{Meta>}a{/Meta}");
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      unmount();
      render(<Harness root={{ disabled: true }} />);
      expect(trigger()).toBeDisabled();
      expect(trigger()).toHaveAttribute("data-disabled", "");
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
    });

    it("pointermove makes an enabled option active", async () => {
      const user = setupUser();
      render(<Harness disabledOptions={["corn"]} />);
      await openWithClick(user);
      fireEvent.pointerMove(option("olive"));
      expect(activeValue()).toBe("opt-olive");
      fireEvent.pointerMove(option("corn"));
      expect(activeValue()).toBe("opt-olive");
      await user.keyboard("{ArrowDown}");
      expect(activeValue()).toBe("opt-onion");
    });
  });

  describe("options that suspend on open (B.4, B.11 walkthrough 1)", () => {
    it("shows Status, marks the list busy, then activates the first selected option once loaded", async () => {
      const user = setupUser();
      const suspender = createSuspender();
      function Loaded() {
        return (
          <>
            <suspender.Suspender value="toppings" />
            <Options />
          </>
        );
      }
      render(
        <Harness
          root={{ defaultValue: ["corn"] }}
          list={
            <Suspense fallback={<MultiSelect.Status>Loading…</MultiSelect.Status>}>
              <Loaded />
            </Suspense>
          }
        />,
      );
      trigger().focus();
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(list()).toHaveAttribute("aria-busy", "true");
      expect(screen.getByText("Loading…")).toHaveAttribute("role", "none");
      expect(screen.queryByText("No toppings")).toBeNull();
      expect(activeValue()).toBeNull();
      await act(async () => suspender.resolve("toppings"));
      await flushTasks(2);
      expect(list()).not.toHaveAttribute("aria-busy");
      expect(activeValue()).toBe("opt-corn");
      expect(shown()).toBe("Corn");
    });

    it("a key pressed while the list loads is not overridden when the options arrive", async () => {
      const user = setupUser();
      const suspender = createSuspender();
      render(
        <Harness
          root={{ defaultValue: ["corn"] }}
          list={
            <>
              <MultiSelect.Option value="first" data-testid="opt-first">
                First
              </MultiSelect.Option>
              <MultiSelect.Option value="second" data-testid="opt-second">
                Second
              </MultiSelect.Option>
              <Suspense fallback={<MultiSelect.Status>Loading…</MultiSelect.Status>}>
                <suspender.Suspender value="rest" />
                <Options />
              </Suspense>
            </>
          }
        />,
      );
      trigger().focus();
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      expect(list()).toHaveAttribute("aria-busy", "true");
      // The armed edge waits for the load; the user moves meanwhile.
      await user.keyboard("{ArrowDown}");
      expect(activeValue()).toBe("opt-first");
      await act(async () => suspender.resolve("rest"));
      await flushTasks(2);
      expect(activeValue()).toBe("opt-first");
    });

    it("hover while the list loads is not overridden either", async () => {
      const user = setupUser();
      const suspender = createSuspender();
      render(
        <Harness
          root={{ defaultValue: ["corn"] }}
          list={
            <>
              <MultiSelect.Option value="second" data-testid="opt-second">
                Second
              </MultiSelect.Option>
              <Suspense fallback={<MultiSelect.Status>Loading…</MultiSelect.Status>}>
                <suspender.Suspender value="rest" />
                <Options />
              </Suspense>
            </>
          }
        />,
      );
      trigger().focus();
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      fireEvent.pointerMove(option("second"));
      await act(async () => suspender.resolve("rest"));
      await flushTasks(2);
      expect(activeValue()).toBe("opt-second");
    });

    it("shows Empty when the list has no option", async () => {
      const user = setupUser();
      render(<Harness list={<></>} />);
      await openWithClick(user);
      expect(screen.getByText("No toppings")).toBeInTheDocument();
      expect(list()).toHaveAttribute("data-empty", "");
    });
  });

  describe("Value (B.7)", () => {
    it("renders function children from the optimistic value with the labels it has seen", async () => {
      const user = setupUser();
      const seen: (readonly (string | undefined)[])[] = [];
      render(
        <Harness
          root={{ defaultValue: ["ham"] }}
          value={
            <MultiSelect.Value data-testid="value">
              {({ value, labels }) => {
                seen.push(labels);
                return value.length === 0 ? "Any" : `${value.length} toppings`;
              }}
            </MultiSelect.Value>
          }
        />,
      );
      expect(shown()).toBe("1 toppings");
      expect(seen.at(-1)).toEqual([undefined]);
      await openWithClick(user);
      expect(seen.at(-1)).toEqual(["Ham"]);
      await user.click(option("ham"));
      expect(shown()).toBe("Any");
      expect(screen.getByTestId("value")).toHaveAttribute("data-empty", "");
    });

    // #239 (combobox.md 2.3): `labels[i]` is the last text an Option showed for the value; after
    // a language switch it is the old name until the Option mounts again with the new one.
    it("labels[i] follows an Option that mounts again with a new label", async () => {
      const NAMES: Record<string, string> = { en: "Ham", fr: "Jambon" };
      const user = setupUser();
      const ui = (locale: string) => (
        <Harness
          root={{ defaultValue: ["ham"] }}
          value={
            <MultiSelect.Value data-testid="value">
              {({ labels }) => labels.map((l) => l ?? "?").join(", ")}
            </MultiSelect.Value>
          }
          list={
            <MultiSelect.Option value="ham" label={NAMES[locale]}>
              {NAMES[locale]}
            </MultiSelect.Option>
          }
        />
      );
      const { rerender } = render(ui("en"));
      await openWithClick(user);
      expect(shown()).toBe("Ham");
      act(() => popup().hidePopover());
      await flushTasks(2);
      rerender(ui("fr"));
      expect(shown()).toBe("Ham");
      await openWithClick(user);
      expect(shown()).toBe("Jambon");
    });

    // B.7: a value that joins from outside (here a controlled parent, while the listbox is closed
    // and no Option is mounted) takes the label cache's entry from an earlier open.
    it("a value set from outside shows the label an Option showed before", async () => {
      const user = setupUser();
      const ui = (value: string[]) => <Harness root={{ value, valueChangeAction: () => {} }} />;
      const { rerender } = render(ui(["ham"]));
      await openWithClick(user);
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(screen.queryByTestId("opt-olive")).toBeNull();
      rerender(ui(["ham", "olive"]));
      expect(shown()).toBe("Ham, Olive");
    });

    describe("placeholder wins while the selection is empty (#209)", () => {
      it("function children, empty: the placeholder is rendered and the function is not called", () => {
        const fn = vi.fn(({ value }: MultiSelectValueState) => `${value.length} toppings`);
        render(
          <Harness
            value={
              <MultiSelect.Value data-testid="value" placeholder="Choose">
                {fn}
              </MultiSelect.Value>
            }
          />,
        );
        expect(shown()).toBe("Choose");
        expect(fn).not.toHaveBeenCalled();
        expect(screen.getByTestId("value")).toHaveAttribute("data-empty", "");
      });

      it("function children, not empty: the function's result", () => {
        render(
          <Harness
            root={{ defaultValue: ["ham", "corn"] }}
            value={
              <MultiSelect.Value data-testid="value" placeholder="Choose">
                {({ value }) => `${value.length} toppings`}
              </MultiSelect.Value>
            }
          />,
        );
        expect(shown()).toBe("2 toppings");
        expect(screen.getByTestId("value")).not.toHaveAttribute("data-empty");
      });

      it("static children, empty: the placeholder is rendered", () => {
        render(
          <Harness
            value={
              <MultiSelect.Value data-testid="value" placeholder="Choose">
                Some toppings
              </MultiSelect.Value>
            }
          />,
        );
        expect(shown()).toBe("Choose");
        expect(screen.getByTestId("value")).toHaveAttribute("data-empty", "");
      });

      it("no placeholder, function children, empty: the function is called with empty state", () => {
        const fn = vi.fn(({ empty }: MultiSelectValueState) => (empty ? "Any" : "Some"));
        render(<Harness value={<MultiSelect.Value data-testid="value">{fn}</MultiSelect.Value>} />);
        expect(shown()).toBe("Any");
        expect(fn).toHaveBeenCalledWith(expect.objectContaining({ empty: true }));
        expect(screen.getByTestId("value")).toHaveAttribute("data-empty", "");
      });

      it("placeholder={null} is treated as not given", () => {
        render(
          <Harness
            value={
              <MultiSelect.Value data-testid="value" placeholder={null}>
                {({ empty }) => (empty ? "Any" : "Some")}
              </MultiSelect.Value>
            }
          />,
        );
        expect(shown()).toBe("Any");
        expect(screen.getByTestId("value")).toHaveAttribute("data-empty", "");
      });

      it("no children: the placeholder while empty, else the labels", async () => {
        const user = setupUser();
        render(<Harness />);
        expect(shown()).toBe("Choose toppings");
        expect(screen.getByTestId("value")).toHaveAttribute("data-empty", "");
        await openWithClick(user);
        await user.click(option("ham"));
        expect(shown()).toBe("Ham");
      });

      it.each<[string, (gate: ReturnType<typeof deferred<void>>) => void]>([
        ["a parent that does not adopt it", (gate) => gate.resolve()],
        ["a rejection", (gate) => gate.reject(new Error("no"))],
      ])("a first pick that rolls back (%s) returns to the placeholder", async (_label, settle) => {
        const errors = errorProbe();
        const user = setupUser();
        const gate = deferred();
        render(
          <Harness
            errors={errors}
            root={{ value: [], valueChangeAction: () => gate.promise }}
            value={
              <MultiSelect.Value data-testid="value" placeholder="Choose">
                {({ value }) => `${value.length} toppings`}
              </MultiSelect.Value>
            }
          />,
        );
        await openWithClick(user);
        await user.click(option("ham"));
        expect(shown()).toBe("1 toppings");
        expect(screen.getByTestId("value")).not.toHaveAttribute("data-empty");
        await act(async () => {
          settle(gate);
          await flushTasks(2);
        });
        expect(shown()).toBe("Choose");
        expect(screen.getByTestId("value")).toHaveAttribute("data-empty", "");
      });

      it("the render function receives the placeholder as props.children while empty", () => {
        render(
          <Harness
            value={
              <MultiSelect.Value
                placeholder="Choose"
                render={(props, state) => (
                  <strong data-testid="value" data-empty-state={String(state.empty)}>
                    {props.children}
                  </strong>
                )}
              >
                {({ value }) => `${value.length} toppings`}
              </MultiSelect.Value>
            }
          />,
        );
        expect(shown()).toBe("Choose");
        expect(screen.getByTestId("value")).toHaveAttribute("data-empty-state", "true");
      });
    });

    it("the Root's and the Trigger's function children receive the state", async () => {
      const user = setupUser();
      const states: MultiSelectRootState[] = [];
      render(
        <MultiSelect.Root defaultValue={["ham"]}>
          {(state) => {
            states.push(state);
            return (
              <>
                <MultiSelect.Trigger aria-label="Toppings" data-testid="trigger">
                  {({ value, open }) => `${value.join("+")}:${open ? "open" : "closed"}`}
                </MultiSelect.Trigger>
                <MultiSelect.Popup data-testid="popup">
                  <MultiSelect.List aria-label="Toppings">
                    <Options />
                  </MultiSelect.List>
                </MultiSelect.Popup>
              </>
            );
          }}
        </MultiSelect.Root>,
      );
      expect(trigger()).toHaveTextContent("ham:closed");
      await openWithClick(user);
      expect(trigger()).toHaveTextContent("ham:open");
      expect(states.at(-1)).toMatchObject({ value: ["ham"], open: true, disabled: false });
    });
  });

  describe("form (B.10)", () => {
    it("required: the validity element is required only while the optimistic value is empty", async () => {
      const user = setupUser();
      const gate = deferred();
      // A controlled parent that never adopts the removal: the optimistic value rolls back.
      render(
        <Harness
          root={{
            name: "toppings",
            required: true,
            value: ["ham"],
            valueChangeAction: () => gate.promise,
          }}
        />,
      );
      expect(trigger()).toHaveAttribute("aria-required", "true");
      const select = validity();
      expect(select.tagName).toBe("SELECT");
      expect(select).toHaveAttribute("tabindex", "-1");
      expect(select).toHaveAttribute("aria-hidden", "true");
      expect(select).not.toHaveAttribute("name");
      expect(select).not.toBeRequired();
      expect(select.options).toHaveLength(1);
      // Visually hidden, with no anchoring: there is no bubble to point at the Trigger (B.10).
      expect(select.style.position).toBe("absolute");
      expect(select.style.getPropertyValue("position-anchor")).toBe("");
      expect(trigger().style.getPropertyValue("anchor-name")).toBe("");
      expect(trigger()).not.toHaveAttribute("form");
      await openWithClick(user);
      await user.click(option("ham"));
      // Optimistic: required at once, before the removal commits (B.11 walkthrough 5).
      expect(select).toBeRequired();
      expect(select.validity.valueMissing).toBe(true);
      expect((screen.getByTestId("form") as HTMLFormElement).checkValidity()).toBe(false);
      await act(async () => gate.resolve());
      await flushTasks(2);
      expect(select).not.toBeRequired();
      expect(formValues()).toEqual(["ham"]);
    });

    it("the validity element passes focus to the Trigger", () => {
      render(<Harness root={{ required: true }} />);
      act(() => validity().focus());
      expect(document.activeElement).toBe(trigger());
    });

    it("a form reset dispatches the reset target whole with reason platform", async () => {
      const user = setupUser();
      const action = vi.fn<Action>();
      render(
        <Harness root={{ name: "toppings", defaultValue: ["ham"], valueChangeAction: action }} />,
      );
      await openWithClick(user);
      await user.click(option("olive"));
      await user.click(option("ham"));
      expect(formValues()).toEqual(["olive"]);
      await act(async () => {
        (screen.getByTestId("form") as HTMLFormElement).reset();
      });
      await flushTasks(2);
      expect(formValues()).toEqual(["ham"]);
      expect(action).toHaveBeenLastCalledWith(
        ["ham"],
        expect.objectContaining({ reason: "platform", added: ["ham"], removed: ["olive"] }),
      );
      expect(action.mock.lastCall![1].event?.type).toBe("reset");
    });

    it("a form reset during a save keeps the reset (B.11 walkthrough 6)", async () => {
      const user = setupUser();
      const gate = deferred();
      const calls: MultiSelectValueChangeDetails[] = [];
      render(
        <Harness
          root={{
            name: "toppings",
            defaultValue: ["ham"],
            valueChangeAction: (_n, d) => {
              calls.push(d);
              return calls.length === 1 ? gate.promise : undefined;
            },
          }}
        />,
      );
      await openWithClick(user);
      await user.click(option("olive"));
      await act(async () => {
        (screen.getByTestId("form") as HTMLFormElement).reset();
      });
      await flushTasks(2);
      expect(formValues()).toEqual(["ham"]);
      await act(async () => gate.resolve());
      expect(calls[1]).toMatchObject({ reason: "platform", removed: ["olive"] });
      expect(formValues()).toEqual(["ham"]);
    });

    it("the Trigger carries the Root's `form`", () => {
      render(
        <>
          <form id="other" data-testid="other" />
          <MultiSelect.Root form="other">
            <MultiSelect.Trigger aria-label="Toppings" data-testid="trigger" />
          </MultiSelect.Root>
        </>,
      );
      expect(trigger()).toHaveAttribute("form", "other");
      expect((trigger() as HTMLButtonElement).form).toBe(screen.getByTestId("other"));
    });

    it("works without name: the reset listener follows the Trigger's form", async () => {
      const user = setupUser();
      render(<Harness root={{ defaultValue: ["corn"] }} />);
      await openWithClick(user);
      await user.click(option("ham"));
      expect(shown()).toBe("Corn, Ham");
      await act(async () => {
        (screen.getByTestId("form") as HTMLFormElement).reset();
      });
      await flushTasks(2);
      expect(shown()).toBe("Corn");
    });

    it("disabled: the Trigger is natively disabled and nothing is posted (conventions 3.6)", () => {
      render(<Harness root={{ name: "toppings", defaultValue: ["ham"], disabled: true }} />);
      expect(trigger()).toBeDisabled();
      expect(formValues()).toEqual([]);
    });

    it("controlled, update on success with a functional update of the diff", async () => {
      const user = setupUser();
      function Controlled() {
        const [toppings, setToppings] = useState<string[]>(["ham"]);
        return (
          <Harness
            root={{
              name: "toppings",
              value: toppings,
              valueChangeAction: async (_next, { added, removed }) => {
                await Promise.resolve();
                startTransition(() =>
                  setToppings((prev) => [
                    ...prev.filter((v) => !removed.includes(v)),
                    ...added.filter((v) => !prev.includes(v)),
                  ]),
                );
              },
            }}
          />
        );
      }
      render(<Controlled />);
      await openWithClick(user);
      await user.click(option("olive"));
      await user.click(option("ham"));
      await flushTasks(2);
      expect(formValues()).toEqual(["olive"]);
    });
  });

  describe("Field (B.10)", () => {
    it("the Trigger is the Field's control; Field.Label focuses it without opening", async () => {
      const user = setupUser();
      render(
        <form data-testid="form">
          <Field.Root name="toppings" required>
            <Field.Label data-testid="field-label">Toppings</Field.Label>
            <MultiSelect.Root>
              <MultiSelect.Trigger data-testid="trigger">
                <MultiSelect.Value />
              </MultiSelect.Trigger>
              <MultiSelect.Popup data-testid="popup">
                <MultiSelect.List data-testid="list">
                  <Options />
                </MultiSelect.List>
              </MultiSelect.Popup>
            </MultiSelect.Root>
            <Field.Description>Pick one or more.</Field.Description>
            <Field.Error data-testid="error" />
          </Field.Root>
        </form>,
      );
      const t = trigger();
      expect(screen.getByTestId("field-label")).toHaveAttribute("for", t.id);
      expect(t).toHaveAccessibleName("Toppings");
      expect(t).toHaveAccessibleDescription("Pick one or more.");
      expect(t).toHaveAttribute("aria-invalid", "false");
      expect(t).toHaveAttribute("aria-required", "true");
      expect(validity()).toBeRequired();
      await user.click(screen.getByTestId("field-label"));
      await flushTasks(2);
      expect(document.activeElement).toBe(t);
      expect(isOpen()).toBe(false);
      await openWithClick(user);
      expect(list()).toHaveAttribute("aria-labelledby", screen.getByTestId("field-label").id);
    });

    it("a submit with nothing selected shows Field.Error and focuses the Trigger", async () => {
      const onSubmit = vi.fn((e: Event) => e.preventDefault());
      render(
        <form data-testid="form" onSubmit={(e) => onSubmit(e.nativeEvent)}>
          <Field.Root name="toppings">
            <Field.Label>Toppings</Field.Label>
            <MultiSelect.Root required>
              <MultiSelect.Trigger data-testid="trigger">
                <MultiSelect.Value />
              </MultiSelect.Trigger>
              <MultiSelect.Popup data-testid="popup">
                <MultiSelect.List>
                  <Options />
                </MultiSelect.List>
              </MultiSelect.Popup>
            </MultiSelect.Root>
            <Field.Error data-testid="error" />
          </Field.Root>
          <button type="submit">Save</button>
        </form>,
      );
      const invalid = vi.fn();
      validity().addEventListener("invalid", invalid);
      await act(async () => {
        (screen.getByTestId("form") as HTMLFormElement).requestSubmit();
      });
      await flushTasks(2);
      expect(onSubmit).not.toHaveBeenCalled();
      expect(invalid).toHaveBeenCalled();
      // The Field cancelled the bubble and shows the message itself.
      expect(invalid.mock.calls[0]![0].defaultPrevented).toBe(true);
      expect(screen.getByTestId("error")).toBeInTheDocument();
      expect(trigger()).toHaveAttribute("aria-invalid", "true");
      expect(trigger()).toHaveAttribute("data-invalid", "");
      expect(document.activeElement).toBe(trigger());
    });
  });

  describe("Select.Root multiple", () => {
    it("warns in development, names MultiSelect and renders a single select", () => {
      const warnings = silenceWarnings();
      render(
        <Select.Root
          aria-label="Fruit"
          data-testid="select"
          // @ts-expect-error `multiple` is not part of Select (MultiSelect is)
          multiple
        >
          <Select.Option value="a">Apple</Select.Option>
        </Select.Root>,
      );
      expect(screen.getByTestId("select")).not.toHaveAttribute("multiple");
      const messages = warnings.mock.calls.map((c) => String(c[0]));
      expect(messages.filter((m) => m.startsWith("Select.Root: `multiple`"))).toHaveLength(1);
      expect(messages.find((m) => m.startsWith("Select.Root: `multiple`"))).toContain(
        "@funstack/ui/multi-select",
      );
    });
  });
});

// #200, the consistency alignment (conventions 3.1, 3.6, 4.1; testing.md 10.1 "Disabled
// submission", "Function props", "Types").
describe("MultiSelect alignment rows", () => {
  it("disabled by the Field: every hidden input is disabled and nothing posts; a reset still dispatches", async () => {
    const action = vi.fn<Action>();
    const ui = (defaultValue: readonly string[]) => (
      <form data-testid="form">
        <Field.Root name="toppings" disabled>
          <Field.Label>Toppings</Field.Label>
          <MultiSelect.Root defaultValue={defaultValue} valueChangeAction={action}>
            <MultiSelect.Trigger data-testid="trigger">
              <MultiSelect.Value />
            </MultiSelect.Trigger>
          </MultiSelect.Root>
        </Field.Root>
      </form>
    );
    const { rerender } = render(ui(["ham", "olive"]));
    const hiddenInputs = () => [
      ...document.querySelectorAll<HTMLInputElement>('input[type="hidden"]'),
    ];
    expect(trigger()).toBeDisabled();
    expect(hiddenInputs()).toHaveLength(2);
    expect(hiddenInputs().every((i) => i.disabled)).toBe(true);
    expect(formValues()).toEqual([]);
    rerender(ui(["corn"]));
    await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
    await flushTasks(2);
    expect(action.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([
      [["corn"], "platform"],
    ]);
    expect(formValues()).toEqual([]);
  });

  it("an empty disabled selection keeps one unnamed, disabled input", () => {
    render(<Harness root={{ name: "toppings", disabled: true }} />);
    const inputs = [...document.querySelectorAll<HTMLInputElement>('input[type="hidden"]')];
    expect(inputs).toHaveLength(1);
    expect(inputs[0]!.name).toBe("");
    expect(inputs[0]).toBeDisabled();
  });

  it("the Label carries the Root's data-disabled and data-pending, with the state fields", async () => {
    const d = deferred();
    const labelState = vi.fn();
    const user = setupUser();
    const { rerender } = render(<Harness root={{ valueChangeAction: () => d.promise }} />);
    const label = screen.getByTestId("label");
    expect(label).not.toHaveAttribute("data-pending");
    expect(label).not.toHaveAttribute("data-disabled");
    await openWithClick(user);
    await user.click(option("ham"));
    expect(label).toHaveAttribute("data-pending", "");
    await act(async () => d.resolve());
    expect(label).not.toHaveAttribute("data-pending");
    rerender(
      <MultiSelect.Root disabled>
        <MultiSelect.Label data-testid="label" className={labelState}>
          Toppings
        </MultiSelect.Label>
        <MultiSelect.Trigger data-testid="trigger" />
      </MultiSelect.Root>,
    );
    expect(screen.getByTestId("label")).toHaveAttribute("data-disabled", "");
    expect(labelState).toHaveBeenLastCalledWith({
      disabled: true,
      readOnly: false,
      pending: false,
    });
  });

  it("Value: data-empty and state.empty while nothing is selected; data-disabled", async () => {
    const valueState = vi.fn((s: MultiSelectValueState) => (s.empty ? "none" : "some"));
    const user = setupUser();
    render(
      <Harness
        value={
          <MultiSelect.Value data-testid="value" placeholder="Choose" className={valueState} />
        }
      />,
    );
    const value = screen.getByTestId("value");
    expect(value).toHaveAttribute("data-empty", "");
    expect(value).not.toHaveAttribute("data-placeholder");
    expect(value).toHaveClass("none");
    await openWithClick(user);
    await user.click(option("ham"));
    expect(value).not.toHaveAttribute("data-empty");
    expect(value).toHaveClass("some");
    render(
      <MultiSelect.Root disabled>
        <MultiSelect.Trigger aria-label="t">
          <MultiSelect.Value data-testid="value-off" />
        </MultiSelect.Trigger>
      </MultiSelect.Root>,
    );
    expect(screen.getByTestId("value-off")).toHaveAttribute("data-disabled", "");
  });

  it("Trigger: state.required with data-required; state.invalid with data-invalid", async () => {
    let seen: MultiSelectTriggerState | undefined;
    render(
      <form>
        <Field.Root name="toppings" required>
          <Field.Label>Toppings</Field.Label>
          <MultiSelect.Root>
            <MultiSelect.Trigger
              data-testid="trigger"
              className={(s: MultiSelectTriggerState) => {
                seen = s;
                return "";
              }}
            >
              <MultiSelect.Value />
            </MultiSelect.Trigger>
            <MultiSelect.Popup>
              <MultiSelect.List>
                <Options />
              </MultiSelect.List>
            </MultiSelect.Popup>
          </MultiSelect.Root>
          <Field.Error />
        </Field.Root>
        <button type="submit">Save</button>
      </form>,
    );
    await act(async () => {});
    expect(trigger()).toHaveAttribute("data-required", "");
    expect(seen).toMatchObject({ required: true, invalid: false });
    await setupUser().click(screen.getByRole("button", { name: "Save" }));
    await act(async () => {});
    expect(trigger()).toHaveAttribute("data-invalid", "");
    expect(seen?.invalid).toBe(true);
  });

  it("Root: state.required is the prop or the Field's", () => {
    let seen: MultiSelectRootState | undefined;
    render(
      <MultiSelect.Root required>
        {(s) => {
          seen = s;
          return <MultiSelect.Trigger aria-label="t" />;
        }}
      </MultiSelect.Root>,
    );
    expect(seen?.required).toBe(true);
    expect(trigger).toBeDefined();
  });

  it("types: value and defaultValue accept a readonly string[]", () => {
    const list = ["ham", "olive"] as const;
    const props: MultiSelectRootProps = { value: list, defaultValue: list };
    expect(props.value).toBe(list);
  });
});

describeStrictStyle(
  (() => {
    const ui = (
      <MultiSelect.Root required name="tags">
        <MultiSelect.Label>Tags</MultiSelect.Label>
        <MultiSelect.Trigger>
          <MultiSelect.Value placeholder="None" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="popup">
          <MultiSelect.List>
            <MultiSelect.Option value="a">A</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    );
    return [
      {
        name: "MultiSelect.Popup",
        ui,
        select: (r: ParentNode) => r.querySelector("[data-testid=popup]"),
        tokens: "listbox",
      },
      {
        name: "MultiSelect.Trigger's validity <select> (required)",
        ui,
        select: (r: ParentNode) => r.querySelector("select"),
        tokens: "visually-hidden",
      },
    ];
  })(),
);
// #256 (conventions 3.9.14): MultiSelect is not in the shared overlay suite. On a controlled Root
// with no `openChangeAction`, the Trigger's close is performed at once and told to
// `onOpenChange(false, "activate")`, and its open to `onOpenChange(true, "activate")`.
describe("MultiSelect: a controlled Root without openChangeAction holds no close (#256)", () => {
  function HandlerOnly({ fact }: { fact: (next: boolean, details: { reason: string }) => void }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" data-testid="app-open" onClick={() => setOpen(true)}>
          Open
        </button>
        <output data-testid="committed">{String(open)}</output>
        <Harness
          root={{
            open,
            onOpenChange: (next, details) => {
              fact(next, details);
              setOpen(next);
            },
          }}
        />
      </>
    );
  }

  it("the Trigger while open closes at once as a fact; a Trigger open is told to onOpenChange", async () => {
    const user = setupUser();
    const fact = vi.fn<(next: boolean, details: { reason: string }) => void>();
    render(<HandlerOnly fact={fact} />);
    await user.click(screen.getByTestId("app-open"));
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    await user.click(trigger());
    expect(isOpen()).toBe(false);
    expectNotPending(trigger());
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![0]).toBe(false);
    expect(fact.mock.calls[0]![1].reason).toBe("activate");
    expect(screen.getByTestId("committed")).toHaveTextContent("false");
    await user.click(trigger());
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    expect(trigger()).toHaveAttribute("data-open", "");
    expectNotPending(trigger());
    expect(fact.mock.calls.map(([next, { reason }]) => [next, reason])).toEqual([
      [false, "activate"],
      [true, "activate"],
    ]);
  });
});

// #296: the List and the Popup are never Tab stops, and focus that reached something inside the
// Popup closes the listbox once it leaves every part (multi-select.md B.4).
describe("Tab stops and focus leaving the Popup (#296)", () => {
  it("the List and the Popup are tabindex=-1", async () => {
    const user = setupUser();
    render(
      <OpenStateHarness
        mode="uncontrolled"
        content={
          <MultiSelect.List data-testid="list">
            <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
          </MultiSelect.List>
        }
      />,
    );
    await user.click(screen.getByTestId("trigger"));
    await flushTasks(2);
    expect(screen.getByTestId("popup")).toHaveAttribute("tabindex", "-1");
    expect(screen.getByTestId("list")).toHaveAttribute("tabindex", "-1");
  });

  it("focus leaving the Popup's content to outside closes: a 'dismiss' fact with that focusout", async () => {
    const user = setupUser();
    const fact = vi.fn<(next: boolean, details: MultiSelectOpenChangeDetails) => void>();
    render(
      <>
        <OpenStateHarness
          mode="uncontrolled"
          fact={fact}
          content={
            <>
              <MultiSelect.List>
                <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
              </MultiSelect.List>
              <button type="button" data-testid="inside">
                Add a topping
              </button>
            </>
          }
        />
        <button type="button" data-testid="outside">
          Outside
        </button>
      </>,
    );
    await user.click(screen.getByTestId("trigger"));
    await flushTasks(2);
    const popup = screen.getByTestId("popup");
    expect(popup.matches(":popover-open")).toBe(true);
    act(() => screen.getByTestId("inside").focus());
    act(() => screen.getByTestId("trigger").focus());
    act(() => screen.getByTestId("inside").focus());
    await flushTasks(2);
    expect(popup.matches(":popover-open")).toBe(true);
    expect(fact).not.toHaveBeenCalled();
    const seen: Event[] = [];
    screen.getByTestId("inside").addEventListener("focusout", (event) => seen.push(event));
    act(() => screen.getByTestId("outside").focus());
    await flushTasks(2);
    expect(popup.matches(":popover-open")).toBe(false);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
    expect(fact.mock.calls[0]![1].event).toBe(seen[0]);
  });
});
