// Combobox tests (jsdom), mapped to design/components/combobox.md section 12.1. jsdom has no
// Popover API; `src/__tests__/popover-shim.ts` provides it (with `source` recording). No anchor
// positioning, no `ariaNotify` (stubbed for the announcement rows), no close watcher: dismissals
// are driven with `hidePopover()`.
//
// Covered by `combobox.browser.test.tsx` instead: placement and width, real pointer focus, Escape,
// Tab through the real focus order, implicit submission, nesting in Popover / Dialog (WebKit
// 302008), ViewTransition, IME, pre-hydration typing with the real keyboard.
import { act, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { StrictMode, Suspense, startTransition, use, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, expectTypeOf, it, onTestFinished, vi } from "vitest";
import { capturedPointers } from "../__tests__/pointer-capture-shim.js";
import { popoverSource } from "../__tests__/popover-shim.js";
import {
  createSuspender,
  deferred,
  ErrorCatcher,
  expectNotPending,
  expectPending,
  renderBoth,
  setupUser,
  flushTasks,
  hydrateFromServer,
  PlainButton,
  silenceErrors,
} from "../__tests__/helpers.js";
import type { ControlMode } from "../__tests__/helpers.js";
import type { UrgentChangeHandler } from "../index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import type { FormErrors } from "../form/index.js";
import { Combobox } from "./index.js";
import { describeStrictStyle } from "../__tests__/strict-style-suite.js";
import type {
  ComboboxClearState,
  ComboboxInputProps,
  ComboboxInputState,
  ComboboxInputValueChangeDetails,
  ComboboxListState,
  ComboboxOpenChangeDetails,
  ComboboxOptionState,
  ComboboxPopupProps,
  ComboboxPopupState,
  ComboboxRootBaseProps,
  ComboboxRootMultipleProps,
  ComboboxRootProps,
  ComboboxRootSingleProps,
  ComboboxRootState,
  ComboboxTriggerProps,
  ComboboxTriggerState,
  ComboboxValueChangeDetails,
} from "./index.js";
import { spyHide, watchShow } from "../__tests__/overlay-helpers.js";
import {
  createOverlayHarness,
  describeOverlayOpenState,
  popoverLikeDriver,
} from "../__tests__/overlay-open-state-suite.js";
import { ComboboxContext } from "./combobox-context.js";
import type { Rejectable } from "../internal/types.js";
import { unrelatedAction } from "../__tests__/unrelated-action.js";

type ValueAction = (
  next: string | null,
  details: ComboboxValueChangeDetails & Rejectable,
) => unknown;
type TextAction = (next: string, details: ComboboxInputValueChangeDetails) => void;
type OpenAction = (next: boolean, details: ComboboxOpenChangeDetails) => unknown;

interface Country {
  readonly code: string;
  readonly name: string;
  readonly disabled?: boolean;
}

const COUNTRIES: readonly Country[] = [
  { code: "jp", name: "Japan" },
  { code: "jm", name: "Jamaica" },
  { code: "je", name: "Jersey", disabled: true },
  { code: "fr", name: "France" },
];

function matching(query: string): readonly Country[] {
  const q = query.toLowerCase();
  return COUNTRIES.filter((c) => c.name.toLowerCase().includes(q));
}

function Options({ query }: { query: string }) {
  return matching(query).map((c) => (
    <Combobox.Option
      key={c.code}
      value={c.code}
      disabled={c.disabled}
      data-testid={`opt-${c.code}`}
    >
      {c.name}
    </Combobox.Option>
  ));
}

interface HarnessProps {
  root?: Partial<ComboboxRootSingleProps>;
  trigger?: Partial<ComboboxTriggerProps>;
  popup?: Partial<ComboboxPopupProps>;
  /** List content for a query; default: the countries matching it. */
  results?: (query: string) => ReactNode;
  /** Extra Popup content after the List (default: an Empty). */
  afterList?: ReactNode;
  boundary?: (error: unknown) => void;
}

function Harness({ root, trigger, popup, results, afterList, boundary }: HarnessProps) {
  let box: ReactNode = (
    <Combobox.Root {...root}>
      <Combobox.Label data-testid="label">Country</Combobox.Label>
      <Combobox.Input data-testid="input" />
      <Combobox.Trigger data-testid="trigger" aria-label="Show all" {...trigger} />
      <Combobox.Clear data-testid="clear" aria-label="Clear" />
      <Combobox.Popup data-testid="popup" {...popup}>
        <Combobox.List data-testid="list">
          {({ query }) => (results ? results(query) : <Options query={query} />)}
        </Combobox.List>
        {afterList ?? <Combobox.Empty data-testid="empty">No country</Combobox.Empty>}
      </Combobox.Popup>
    </Combobox.Root>
  );
  if (boundary) box = <ErrorCatcher onError={boundary}>{box}</ErrorCatcher>;
  return (
    <>
      <button type="button" data-testid="elsewhere">
        Elsewhere
      </button>
      {box}
      <input data-testid="next" />
    </>
  );
}

/** "Update on success" controlled parent for `value` (conventions 2.3 item 4). */
function ControlledValue({ action, root, ...rest }: HarnessProps & { action?: ValueAction }) {
  const { defaultValue, ...others } = root ?? {};
  const [value, setValue] = useState<string | null>(defaultValue ?? null);
  return (
    <>
      <output data-testid="parent-value">{String(value)}</output>
      <Harness
        {...rest}
        root={{
          ...others,
          value,
          valueChangeAction: async (next, details) => {
            await action?.(next, details);
            startTransition(() => setValue(next));
          },
        }}
      />
    </>
  );
}

function ValueHarness({
  mode,
  action,
  ...rest
}: HarnessProps & { mode: ControlMode; action?: ValueAction }) {
  if (mode === "controlled") return <ControlledValue action={action} {...rest} />;
  return <Harness {...rest} root={{ ...rest.root, valueChangeAction: action }} />;
}

/** Controlled `inputValue` with a plain urgent `setState` in the body. */
function ControlledText({ action, ...rest }: HarnessProps & { action?: TextAction }) {
  const [text, setText] = useState(rest.root?.defaultInputValue ?? "");
  const { defaultInputValue: _ignored, ...others } = rest.root ?? {};
  return (
    <>
      <output data-testid="parent-text">{text}</output>
      <Harness
        {...rest}
        root={{
          ...others,
          inputValue: text,
          onInputValueChange: (next, details) => {
            action?.(next, details);
            setText(next);
          },
        }}
      />
    </>
  );
}

function TextHarness({
  mode,
  action,
  ...rest
}: HarnessProps & { mode: ControlMode; action?: TextAction }) {
  if (mode === "controlled") return <ControlledText action={action} {...rest} />;
  return <Harness {...rest} root={{ ...rest.root, onInputValueChange: action }} />;
}

const input = () => screen.getByTestId("input") as HTMLInputElement;
const popup = () => screen.getByTestId("popup");
const list = () => screen.getByTestId("list");
const option = (code: string) => screen.getByTestId(`opt-${code}`);
const trigger = () => screen.getByTestId("trigger");
const clearButton = () => screen.getByTestId("clear");
const isOpen = () => popup().matches(":popover-open");
const optionTexts = () => screen.queryAllByRole("option").map((o) => o.textContent);
const hidden = () => document.querySelector<HTMLInputElement>('input[type="hidden"]');

/** Types into the (focused) input and runs the open. */
async function typeText(user: ReturnType<typeof setupUser>, text: string) {
  if (document.activeElement !== input()) await user.click(input());
  await user.keyboard(text);
  await flushTasks(2);
}

afterEach(() => {
  vi.useRealTimers();
});

interface OpenStateHarnessProps {
  trigger?: Partial<ComboboxTriggerProps> | false;
  popup?: Partial<ComboboxPopupProps>;
  /** Popup content; default: a List (`content`) with two options, the second `close`. */
  content?: ReactNode;
}

/** The parity harness of the shared open-state suite (`createOverlayHarness`). */
const OpenStateHarness = createOverlayHarness<ComboboxOpenChangeDetails, OpenStateHarnessProps>(
  (rootProps, { trigger, popup, content }) => (
    <Combobox.Root {...rootProps}>
      <Combobox.Label>Country</Combobox.Label>
      <Combobox.Input data-testid="input" />
      {trigger !== false && (
        <Combobox.Trigger data-testid="trigger" aria-label="Show all" {...trigger} />
      )}
      <Combobox.Popup data-testid="popup" {...popup}>
        {content ?? (
          // The List carries `content`: the top-level element of the Popup's content, which
          // `keepMounted`'s Activity hides with `display: none`.
          <Combobox.List data-testid="content">
            <Combobox.Option value="jp">Japan</Combobox.Option>
            <Combobox.Option value="fr" data-testid="close">
              France
            </Combobox.Option>
          </Combobox.List>
        )}
      </Combobox.Popup>
    </Combobox.Root>
  ),
);

// #157 safety net (memo/reviewer/refactor-test-safety.md 2.5): Combobox's open state is the same
// useOverlayRoot contract as Popover's and Menu's, and had the shared suite in no project. The
// part-initiated closes are an option's selection and a Trigger click while open (a
// `popovertarget` invoker, as Popover's and Menu's); a dismissal is a `hidePopover()` (Escape,
// light dismiss).
describeOverlayOpenState<ComboboxOpenChangeDetails>({
  ...popoverLikeDriver(),
  name: "Combobox",
  Harness: OpenStateHarness,
  // Every library show names the Input as its source (the anchor), not the Trigger.
  openArgs: () => [{ source: screen.getByTestId("input") }],
  controlledOpenArgs: [{ source: expect.any(HTMLInputElement) }],
  partCloses: [
    {
      name: "an option",
      close: (user) => user.click(screen.getByTestId("close")),
      cancelsClick: false,
      closeArgs: [],
      returnsFocus: false,
    },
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
      <Combobox.Root defaultOpen>
        {probe}
        <Combobox.Input aria-label="Probe" />
        <Combobox.Popup data-testid="popup">
          <Combobox.List aria-label="Probe" />
        </Combobox.Popup>
      </Combobox.Root>
    ),
    useIntents: () => use(ComboboxContext)!.popover,
  },
});

describe("Combobox", () => {
  describe("roles and ARIA", () => {
    it("renders the documented closed markup", () => {
      render(<Harness />);
      const i = input();
      const label = screen.getByTestId("label");
      expect(i.tagName).toBe("INPUT");
      expect(i).toHaveAttribute("type", "text");
      expect(i).toHaveAttribute("role", "combobox");
      expect(i).toHaveAttribute("aria-autocomplete", "list");
      expect(i).toHaveAttribute("aria-expanded", "false");
      expect(i).toHaveAttribute("autocomplete", "off");
      expect(i).not.toHaveAttribute("aria-activedescendant");
      expect(label.tagName).toBe("LABEL");
      expect(label).toHaveAttribute("for", i.id);
      expect(label.id).not.toBe("");
      // The List is not rendered while closed, so nothing names it (conventions 1.1.1, #236).
      expect(i).not.toHaveAttribute("aria-controls");
      const t = trigger();
      expect(t).toHaveAttribute("type", "button");
      expect(t).toHaveAttribute("tabindex", "-1");
      // The browser exposes the listbox's state on the invoker: no `aria-expanded` (#121).
      expect(t).not.toHaveAttribute("aria-expanded");
      expect(t).not.toHaveAttribute("aria-controls");
      // Written after hydration (#112, #121); absent from the server HTML (the "Trigger close"
      // rows).
      expect(t).toHaveAttribute("popovertarget", popup().id);
      expect(t).not.toHaveAttribute("popovertargetaction");
      expect(t).not.toHaveAttribute("commandfor");
      expect(t).not.toHaveAttribute("command");
      expect(clearButton()).toHaveAttribute("type", "button");
      expect(clearButton()).toHaveAttribute("tabindex", "-1");
      const p = popup();
      expect(p.tagName).toBe("DIV");
      expect(p).toHaveAttribute("popover", "auto");
      expect(p).not.toHaveAttribute("role");
      // `self-*` keywords (wave 11, #53): the popup's own direction, so an RTL container counts.
      expect(p.style.getPropertyValue("position-area")).toBe("self-block-end span-self-inline-end");
      expect(p.style.getPropertyValue("position-try-fallbacks")).toBe("flip-block");
      // No resolved-placement hook on the listbox (combobox.md 7.2).
      expect(p).not.toHaveAttribute("data-side");
      expect(p).not.toHaveAttribute("data-align");
      // Children render on open (conventions 3.7).
      expect(p.children).toHaveLength(0);
      expect(hidden()).toBeNull();
      // The label is visible text and names the input.
      expect(screen.getByRole("combobox", { name: "Country" })).toBe(i);
    });

    it("wires the listbox, options and active option when open", async () => {
      const user = setupUser();
      render(<Harness />);
      await typeText(user, "j");
      const l = list();
      expect(l).toHaveAttribute("role", "listbox");
      expect(input()).toHaveAttribute("aria-controls", l.id);
      expect(trigger()).toHaveAttribute("aria-controls", l.id);
      expect(l).toHaveAttribute("aria-labelledby", screen.getByTestId("label").id);
      expect(input()).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("listbox", { name: "Country" })).toBe(l);
      const jp = option("jp");
      expect(jp).toHaveAttribute("role", "option");
      expect(jp.id).toBe(`${l.id.replace(/-list$/, "")}-option-jp`);
      expect(jp).toHaveAttribute("aria-selected", "false");
      expect(jp).not.toHaveAttribute("tabindex");
      expect(option("je")).toHaveAttribute("aria-disabled", "true");
      expect(option("je")).toHaveAttribute("data-disabled", "");
      await user.keyboard("{ArrowDown}");
      expect(input()).toHaveAttribute("aria-activedescendant", jp.id);
      expect(jp).toHaveAttribute("data-active", "");
    });

    it("merges consumer aria-labelledby and aria-controls tokens", async () => {
      const user = setupUser();
      render(
        <Combobox.Root>
          <Combobox.Label>Country</Combobox.Label>
          <Combobox.Input data-testid="input" aria-controls="extra" />
          <Combobox.Popup data-testid="popup">
            <Combobox.List data-testid="list" aria-labelledby="heading">
              <Combobox.Option value="a">A</Combobox.Option>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>,
      );
      await typeText(user, "a");
      expect(input().getAttribute("aria-controls")).toBe(`extra ${list().id}`);
      expect(list().getAttribute("aria-labelledby")?.split(" ")).toEqual([
        "heading",
        expect.stringMatching(/-label$/),
      ]);
    });

    it("names the listbox only when a Label is rendered (no dangling aria-labelledby)", async () => {
      const user = setupUser();
      render(
        <Combobox.Root>
          <Combobox.Input data-testid="input" aria-label="Country" />
          <Combobox.Popup data-testid="popup">
            <Combobox.List data-testid="list">
              <Combobox.Option value="a">A</Combobox.Option>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>,
      );
      await typeText(user, "a");
      expect(list()).not.toHaveAttribute("aria-labelledby");
    });

    it("warns about a List with no name, not one named by a Label or aria-label", async () => {
      const error = silenceErrors();
      const user = setupUser();
      const noName = () =>
        error.mock.calls.filter(([m]) => String(m).includes("no accessible name")).length;
      const Box = ({ label, listLabel }: { label?: boolean; listLabel?: string }) => (
        <Combobox.Root>
          {label && <Combobox.Label>Country</Combobox.Label>}
          <Combobox.Input data-testid="input" aria-label="Country" />
          <Combobox.Popup data-testid="popup">
            <Combobox.List data-testid="list" aria-label={listLabel}>
              <Combobox.Option value="a">A</Combobox.Option>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
      );
      const first = render(<Box label />);
      await typeText(user, "a");
      expect(noName()).toBe(0);
      first.unmount();
      const second = render(<Box listLabel="Countries" />);
      await typeText(user, "a");
      expect(noName()).toBe(0);
      second.unmount();
      render(<Box />);
      await typeText(user, "a");
      expect(noName()).toBe(1);
    });

    it("derives option ids from the value with encodeURIComponent", async () => {
      const user = setupUser();
      render(
        <Harness results={() => <Combobox.Option value="new york">New York</Combobox.Option>} />,
      );
      await typeText(user, "n");
      expect(screen.getByRole("option").id).toMatch(/-option-new%20york$/);
    });

    it("marks only the selected option aria-selected=true", async () => {
      const user = setupUser();
      render(
        <Harness
          root={{ defaultValue: "jm", defaultInputValue: "Jamaica" }}
          results={() => <Options query="" />}
        />,
      );
      await user.click(trigger());
      await flushTasks(2);
      expect(option("jm")).toHaveAttribute("aria-selected", "true");
      expect(option("jm")).toHaveAttribute("data-selected", "");
      expect(option("jp")).toHaveAttribute("aria-selected", "false");
      expect(input()).not.toHaveAttribute("data-empty");
      expect(input().value).toBe("Jamaica");
    });

    it('renders a hidden input only with name, `""` for null', () => {
      const { unmount } = render(<Harness root={{ name: "country", form: "f" }} />);
      expect(hidden()).toHaveAttribute("name", "country");
      expect(hidden()).toHaveAttribute("form", "f");
      expect(hidden()!.value).toBe("");
      unmount();
      render(
        <Harness root={{ name: "country", defaultValue: "fr", defaultInputValue: "France" }} />,
      );
      expect(hidden()!.value).toBe("fr");
    });

    it("passes required to the input (native validation)", () => {
      render(
        <Combobox.Root>
          <Combobox.Input data-testid="input" required />
        </Combobox.Root>,
      );
      expect(input()).toBeRequired();
      expect(input().validity.valueMissing).toBe(true);
    });

    it("renders Status, Group and GroupLabel with their roles", async () => {
      const user = setupUser();
      render(
        <Harness
          results={() => (
            <Combobox.Group data-testid="group">
              <Combobox.GroupLabel data-testid="glabel">Europe</Combobox.GroupLabel>
              <Combobox.Option value="fr">France</Combobox.Option>
            </Combobox.Group>
          )}
          afterList={<Combobox.Status data-testid="status">Hint</Combobox.Status>}
        />,
      );
      await typeText(user, "f");
      expect(screen.getByTestId("group")).toHaveAttribute("role", "group");
      expect(screen.getByTestId("group")).toHaveAttribute(
        "aria-labelledby",
        screen.getByTestId("glabel").id,
      );
      expect(screen.getByTestId("status")).toHaveAttribute("role", "status");
    });

    it("warns about two options with one value", async () => {
      const user = setupUser();
      const error = silenceErrors();
      render(
        <Harness
          results={() => (
            <>
              <Combobox.Option value="a">A</Combobox.Option>
              <Combobox.Option value="a">A again</Combobox.Option>
            </>
          )}
        />,
      );
      await typeText(user, "a");
      expect(error.mock.calls.some(([m]) => String(m).includes("two options have the value"))).toBe(
        true,
      );
    });

    it("warns about an Option outside a List and a List outside a Popup", () => {
      const error = silenceErrors();
      render(
        <Combobox.Root>
          <Combobox.List>
            <Combobox.Option value="a">A</Combobox.Option>
          </Combobox.List>
          <Combobox.Option value="b">B</Combobox.Option>
        </Combobox.Root>,
      );
      const messages = error.mock.calls.map(([m]) => String(m));
      expect(messages.some((m) => m.includes("Combobox.List: rendered outside"))).toBe(true);
      expect(messages.some((m) => m.includes("Combobox.Option: rendered outside"))).toBe(true);
    });

    it("throws when a part is rendered outside a Root", () => {
      silenceErrors();
      expect(() => render(<Combobox.Input />)).toThrow(/inside a Combobox.Root/);
    });

    it("warns when a value is set without a text prop", () => {
      const error = silenceErrors();
      render(<Harness root={{ defaultValue: "jp" }} />);
      expect(error.mock.calls.some(([m]) => String(m).includes("neither `inputValue`"))).toBe(true);
    });

    it("warns about a Trigger without an accessible name", async () => {
      const error = silenceErrors();
      render(
        <Combobox.Root>
          <Combobox.Input />
          <Combobox.Trigger />
        </Combobox.Root>,
      );
      await act(async () => {});
      expect(error.mock.calls.some(([m]) => String(m).includes("no accessible name"))).toBe(true);
    });
  });

  renderBoth("urgent text", (mode) => {
    it("updates the DOM and calls onInputValueChange synchronously per keystroke", async () => {
      const calls: { next: string; dom: string; type: string | undefined; reason: string }[] = [];
      const action = vi.fn<TextAction>((next, details) => {
        calls.push({
          next,
          dom: input().value,
          type: details.event?.type,
          reason: details.reason,
        });
      });
      const user = setupUser();
      render(<TextHarness mode={mode} action={action} />);
      await user.type(input(), "jap");
      expect(input().value).toBe("jap");
      expect(calls).toEqual([
        { next: "j", dom: "j", type: "input", reason: "activate" },
        { next: "ja", dom: "ja", type: "input", reason: "activate" },
        { next: "jap", dom: "jap", type: "input", reason: "activate" },
      ]);
      expect(JSON.stringify(action.mock.calls[0]![1])).toBe('{"reason":"activate"}');
      if (mode === "controlled") expect(screen.getByTestId("parent-text")).toHaveTextContent("jap");
    });

    it("is not a transition: typing stays in sync while an async action holds every transition", async () => {
      const save = deferred();
      const seen: string[] = [];
      const user = setupUser();
      function Probe() {
        // A transition started in the parent: React entangles it with the pending save.
        const [isPending, start] = useTransition();
        const [, set] = useState(0);
        return (
          <button type="button" data-testid="probe" onClick={() => start(() => set((n) => n + 1))}>
            {String(isPending)}
          </button>
        );
      }
      render(
        <>
          <Probe />
          <TextHarness
            mode={mode}
            action={(next) => {
              seen.push(next);
            }}
            root={{ valueChangeAction: () => save.promise }}
          />
        </>,
      );
      await typeText(user, "j");
      await user.keyboard("{ArrowDown}{Enter}");
      await flushTasks(2);
      // #253: the listbox closed with the pick; the Input shows the pending save.
      expect(isOpen()).toBe(false);
      expectPending(input());
      // Transitions are now held by the pending save.
      await user.click(screen.getByTestId("probe"));
      expect(screen.getByTestId("probe")).toHaveTextContent("true");
      await user.click(input());
      await user.keyboard("{End}xy");
      expect(input().value).toBe("Japanxy");
      expect(seen.slice(-2)).toEqual(["Japanx", "Japanxy"]);
      if (mode === "controlled")
        expect(screen.getByTestId("parent-text")).toHaveTextContent("Japanxy");
      await act(async () => save.resolve());
      await flushTasks(2);
    });

    // #148: the rule of every `on*` handler (conventions 2.1).
    it("onInputValueChange may return a promise: no warning; a rejection goes to reportError", async () => {
      const error = silenceErrors();
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const user = setupUser();
      const err = new Error("save failed");
      render(<Harness root={{ onInputValueChange: () => Promise.reject(err) }} />);
      await typeText(user, "ab");
      expect(
        error.mock.calls.filter(([m]) => String(m).includes("onInputValueChange")),
      ).toHaveLength(0);
      expect(reportError).toHaveBeenCalledTimes(2);
      expect(reportError).toHaveBeenCalledWith(err);
      expect(input().value).toBe("ab");
    });

    it("onInputValueChange throws: reportError, and the text write stands", async () => {
      silenceErrors();
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const user = setupUser();
      const err = new Error("handler bug");
      render(
        <Harness
          root={{
            onInputValueChange: () => {
              throw err;
            },
          }}
        />,
      );
      await typeText(user, "a");
      expect(reportError).toHaveBeenCalledExactlyOnceWith(err);
      expect(input().value).toBe("a");
      // The keystroke still opened the listbox (the library's bookkeeping after the call ran).
      expect(isOpen()).toBe(true);
    });
  });

  it("restores the DOM when a controlled parent does not adopt a keystroke", async () => {
    const user = setupUser();
    const action = vi.fn();
    render(<Harness root={{ inputValue: "Fr", onInputValueChange: action }} />);
    await user.click(input());
    await user.keyboard("a");
    expect(action).toHaveBeenCalledWith("Fra", expect.anything());
    expect(input().value).toBe("Fr");
  });

  describe("deferred query", () => {
    it("passes the query to the List's children function", async () => {
      const seen: ComboboxListState[] = [];
      const user = setupUser();
      render(
        <Harness
          results={(query) => {
            seen.push({ query, stale: false, empty: false });
            return <Options query={query} />;
          }}
        />,
      );
      await typeText(user, "ja");
      expect(seen.at(-1)!.query).toBe("ja");
      expect(optionTexts()).toEqual(["Japan", "Jamaica"]);
    });

    it("keeps the old results, stale, while the new ones suspend; then swaps", async () => {
      const search = createSearch();
      search.resolve("j");
      const user = setupUser();
      render(<Harness results={(query) => <search.Results query={query} />} />);
      await typeText(user, "j");
      expect(optionTexts()).toEqual(["Japan", "Jamaica", "Jersey"]);
      expect(list()).not.toHaveAttribute("data-stale");
      await user.keyboard("a");
      await flushTasks(2);
      expect(input().value).toBe("ja");
      expect(optionTexts()).toEqual(["Japan", "Jamaica", "Jersey"]);
      expect(list()).toHaveAttribute("data-stale", "");
      expect(list()).toHaveAttribute("aria-busy", "true");
      expect(popup()).toHaveAttribute("data-stale", "");
      expect(input()).toHaveAttribute("data-stale", "");
      await act(async () => search.resolve("ja"));
      await flushTasks(2);
      expect(optionTexts()).toEqual(["Japan", "Jamaica"]);
      expect(list()).not.toHaveAttribute("data-stale");
      expect(list()).not.toHaveAttribute("aria-busy");
    });

    it("never shows a slow earlier query's results after a later one's", async () => {
      const search = createSearch();
      search.resolve("j");
      const user = setupUser();
      render(<Harness results={(query) => <search.Results query={query} />} />);
      await typeText(user, "j");
      await user.keyboard("a");
      await flushTasks(2);
      await user.keyboard("m");
      await flushTasks(2);
      await act(async () => search.resolve("jam"));
      await flushTasks(2);
      expect(optionTexts()).toEqual(["Jamaica"]);
      await act(async () => search.resolve("ja"));
      await flushTasks(2);
      expect(optionTexts()).toEqual(["Jamaica"]);
      expect(list()).not.toHaveAttribute("data-stale");
    });

    it("re-renders the results for a new query while a save is pending (design 4, walkthrough 6)", async () => {
      const save = deferred();
      const user = setupUser();
      render(<Harness root={{ valueChangeAction: () => save.promise }} />);
      await typeText(user, "j");
      await user.keyboard("{ArrowDown}{Enter}");
      await flushTasks(2);
      // #253: closed with the pick, the save pending on the Input.
      expect(isOpen()).toBe(false);
      expectPending(input());
      await user.clear(input());
      await user.keyboard("fr");
      await flushTasks(2);
      // Typing opens the listbox again at once (the open is on the urgent path), and the
      // deferred render ran although the save still holds every transition.
      expect(isOpen()).toBe(true);
      expect(optionTexts()).toEqual(["France"]);
      expect(list()).not.toHaveAttribute("data-stale");
      expectPending(input());
      await act(async () => save.resolve());
      await flushTasks(2);
      // Nothing of the value's closes the listbox afterwards.
      expect(isOpen()).toBe(true);
      expectNotPending(input());
    });
  });

  describe("open", () => {
    it("opens on typing: openChangeAction(true, activate) and showPopover({ source: input })", async () => {
      const { calls: shows } = watchShow();
      const openAction = vi.fn<OpenAction>();
      const user = setupUser();
      render(<Harness root={{ openChangeAction: openAction }} />);
      await typeText(user, "j");
      expect(openAction).toHaveBeenCalledTimes(1);
      const [next, details] = openAction.mock.calls[0]!;
      expect(next).toBe(true);
      expect(details.reason).toBe("activate");
      expect(details.event?.type).toBe("input");
      expect(shows).toHaveLength(1);
      expect(shows[0]!.source).toBe(input());
      // After the open commit: the content is in the popup when it is shown.
      expect(shows[0]!.children).toBeGreaterThan(0);
      expect(popoverSource(popup())).toBe(input());
      expect(document.activeElement).toBe(input());
      await user.keyboard("a");
      await flushTasks(2);
      expect(openAction).toHaveBeenCalledTimes(1);
    });

    it("opens on an emptied text too", async () => {
      const user = setupUser();
      render(<Harness root={{ defaultInputValue: "j" }} />);
      await user.click(input());
      await user.keyboard("{Backspace}");
      await flushTasks(2);
      expect(input().value).toBe("");
      expect(isOpen()).toBe(true);
    });

    it("ArrowDown opens with the first enabled option active", async () => {
      const user = setupUser();
      render(<Harness />);
      await user.click(input());
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(input()).toHaveAttribute("aria-activedescendant", option("jp").id);
    });

    it("ArrowUp opens with the last enabled option active", async () => {
      const user = setupUser();
      render(<Harness />);
      await user.click(input());
      await user.keyboard("{ArrowUp}");
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(input()).toHaveAttribute("aria-activedescendant", option("fr").id);
    });

    it("Alt+ArrowDown opens with no option active", async () => {
      const user = setupUser();
      render(<Harness />);
      await user.click(input());
      await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(input()).not.toHaveAttribute("aria-activedescendant");
    });

    it("does not open on focus or on a click without openOnClick", async () => {
      const user = setupUser();
      render(<Harness />);
      await user.click(input());
      await user.tab();
      await user.tab({ shift: true });
      await flushTasks(2);
      expect(document.activeElement).toBe(input());
      expect(isOpen()).toBe(false);
    });

    it("opens on a click with openOnClick", async () => {
      const user = setupUser();
      render(<Harness root={{ openOnClick: true }} />);
      await user.click(input());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
    });

    it("the Trigger toggles and focuses the input", async () => {
      const openAction = vi.fn<OpenAction>();
      const user = setupUser();
      render(<Harness root={{ openChangeAction: openAction }} />);
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(document.activeElement).toBe(input());
      expect(input()).toHaveAttribute("aria-expanded", "true");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expect(trigger()).toHaveAttribute("data-open", "");
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(openAction.mock.calls.map(([n, d]) => [n, d.reason])).toEqual([
        [true, "activate"],
        [false, "activate"],
      ]);
    });

    it("disabled: nothing opens, the input and buttons are disabled", async () => {
      const openAction = vi.fn<OpenAction>();
      const user = setupUser();
      render(<Harness root={{ disabled: true, openChangeAction: openAction }} />);
      expect(input()).toBeDisabled();
      expect(input()).toHaveAttribute("data-disabled", "");
      expect(trigger()).toBeDisabled();
      expect(clearButton()).toBeDisabled();
      await user.click(trigger());
      fireEvent.keyDown(input(), { key: "ArrowDown" });
      await flushTasks(2);
      expect(openAction).not.toHaveBeenCalled();
      expect(isOpen()).toBe(false);
    });

    it("a refused controlled open keeps aria-expanded false, snaps data-open back and keeps the text", async () => {
      const user = setupUser();
      render(<Harness root={{ open: false, openChangeAction: () => {} }} />);
      await typeText(user, "j");
      expect(input().value).toBe("j");
      expect(input()).toHaveAttribute("aria-expanded", "false");
      expect(input()).not.toHaveAttribute("data-open");
      expect(isOpen()).toBe(false);
    });
  });

  describe("keyboard", () => {
    it("ArrowDown / ArrowUp move the active option, skip disabled, and stop at the ends", async () => {
      const user = setupUser();
      render(<Harness />);
      await typeText(user, "j");
      const active = () => input().getAttribute("aria-activedescendant");
      await user.keyboard("{ArrowDown}");
      expect(active()).toBe(option("jp").id);
      await user.keyboard("{ArrowDown}");
      expect(active()).toBe(option("jm").id);
      expect(option("jm")).toHaveAttribute("data-active", "");
      expect(option("jp")).not.toHaveAttribute("data-active");
      // Jersey is disabled: skipped; Jamaica is the last enabled one.
      await user.keyboard("{ArrowDown}");
      expect(active()).toBe(option("jm").id);
      await user.keyboard("{ArrowUp}{ArrowUp}");
      expect(active()).toBe(option("jp").id);
    });

    it("ArrowUp with none active goes to the last enabled option", async () => {
      const user = setupUser();
      render(<Harness />);
      await typeText(user, "j");
      await user.keyboard("{ArrowUp}");
      expect(input()).toHaveAttribute("aria-activedescendant", option("jm").id);
    });

    it("wraps with loop", async () => {
      const user = setupUser();
      render(<Harness root={{ loop: true }} />);
      await typeText(user, "j");
      await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
      expect(input()).toHaveAttribute("aria-activedescendant", option("jp").id);
      await user.keyboard("{ArrowUp}");
      expect(input()).toHaveAttribute("aria-activedescendant", option("jm").id);
    });

    it("prevents the arrow keys and Enter while open, not Home / End", async () => {
      const user = setupUser();
      render(<Harness />);
      await typeText(user, "j");
      const prevented = (key: string) => !fireEvent.keyDown(input(), { key });
      expect(prevented("ArrowDown")).toBe(true);
      expect(prevented("ArrowUp")).toBe(true);
      expect(prevented("Home")).toBe(false);
      expect(prevented("End")).toBe(false);
      act(() => input().focus());
      expect(prevented("Enter")).toBe(true);
    });

    it("Enter with no active option does nothing while open (prevented), is not handled while closed", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(<Harness root={{ valueChangeAction: action }} />);
      await typeText(user, "j");
      expect(fireEvent.keyDown(input(), { key: "Enter" })).toBe(false);
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(fireEvent.keyDown(input(), { key: "Enter" })).toBe(true);
      expect(action).not.toHaveBeenCalled();
    });

    it("Alt+ArrowUp accepts the active option, or closes when there is none", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(<Harness root={{ valueChangeAction: action }} />);
      await typeText(user, "j");
      await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(action).not.toHaveBeenCalled();
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
      await flushTasks(2);
      expect(action).toHaveBeenCalledWith("jp", expect.anything());
      expect(input().value).toBe("Japan");
      expect(isOpen()).toBe(false);
    });

    it("ignores Ctrl / Meta combinations", async () => {
      const user = setupUser();
      render(<Harness />);
      await user.click(input());
      expect(fireEvent.keyDown(input(), { key: "ArrowDown", ctrlKey: true })).toBe(true);
      await flushTasks(2);
      expect(isOpen()).toBe(false);
    });

    it("ignores keys during IME composition", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(<Harness root={{ valueChangeAction: action }} />);
      await typeText(user, "j");
      await user.keyboard("{ArrowDown}");
      expect(fireEvent.keyDown(input(), { key: "Enter", isComposing: true })).toBe(true);
      expect(fireEvent.keyDown(input(), { key: "Enter", keyCode: 229 })).toBe(true);
      expect(action).not.toHaveBeenCalled();
    });

    it("pointermove makes an enabled option active, not a disabled one", async () => {
      const user = setupUser();
      render(<Harness />);
      await typeText(user, "j");
      fireEvent.pointerMove(option("jm"));
      expect(input()).toHaveAttribute("aria-activedescendant", option("jm").id);
      fireEvent.pointerMove(option("je"));
      expect(input()).toHaveAttribute("aria-activedescendant", option("jm").id);
      // Arrows continue from the hovered option.
      await user.keyboard("{ArrowUp}");
      expect(input()).toHaveAttribute("aria-activedescendant", option("jp").id);
    });
  });

  renderBoth("accept", (mode) => {
    // #253 (conventions 2.3, "One state's action holds one state"): the listbox closes in the
    // pick's own event; the save shows on the Input, and on the picked option if the listbox is
    // opened again while it runs.
    it("Enter: text at once, dispatch with the keydown, closed at once, the Input pending until settle", async () => {
      const save = deferred();
      const action = vi.fn<ValueAction>(() => save.promise);
      const texts = vi.fn<TextAction>();
      const hide = spyHide();
      const user = setupUser();
      render(
        <ValueHarness
          mode={mode}
          action={action}
          root={{ name: "country", onInputValueChange: texts }}
          results={() => <Options query="ja" />}
        />,
      );
      await typeText(user, "ja");
      await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
      expect(input().value).toBe("Jamaica");
      expect(texts).toHaveBeenLastCalledWith("Jamaica", expect.anything());
      expect(texts.mock.lastCall![1].reason).toBe("activate");
      expect(texts.mock.lastCall![1].event?.type).toBe("keydown");
      expect(action).toHaveBeenCalledTimes(1);
      const [next, details] = action.mock.calls[0]!;
      expect(next).toBe("jm");
      expect(details.reason).toBe("activate");
      expect(details.custom).toBe(false);
      expect(details.event?.type).toBe("keydown");
      expect(JSON.stringify(details)).toBe('{"reason":"activate","custom":false,"valid":true}');
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(hide).toHaveBeenCalledTimes(1);
      expectPending(input());
      expect(input()).not.toHaveAttribute("data-empty");
      expect(hidden()!.value).toBe("jm");
      if (mode === "controlled")
        expect(screen.getByTestId("parent-value")).toHaveTextContent("null");
      // Opened again while the save runs: the picked option carries the pending state.
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(option("jm")).toHaveAttribute("aria-selected", "true");
      expect(option("jm")).toHaveAttribute("data-selected", "");
      expectPending(option("jm"));
      expectNotPending(option("jp"));
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      await act(async () => save.resolve());
      await flushTasks(2);
      // Nothing of the value's opens or closes the listbox (the second hide is the dismissal).
      expect(isOpen()).toBe(false);
      expect(hide).toHaveBeenCalledTimes(2);
      expectNotPending(input());
      expect(input()).not.toHaveAttribute("data-empty");
      expect(hidden()!.value).toBe("jm");
      expect(document.activeElement).toBe(input());
      if (mode === "controlled") expect(screen.getByTestId("parent-value")).toHaveTextContent("jm");
    });

    it("click: the label prop (else the trimmed text) and the click event", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(
        <ValueHarness
          mode={mode}
          action={action}
          results={() => (
            <>
              <Combobox.Option value="a" label="Apple (fruit)" data-testid="opt-a">
                <b>Apple</b>
              </Combobox.Option>
              <Combobox.Option value="b" data-testid="opt-b">
                {"  Banana  "}
              </Combobox.Option>
            </>
          )}
        />,
      );
      await typeText(user, "x");
      await user.click(option("a"));
      await flushTasks(2);
      expect(input().value).toBe("Apple (fruit)");
      expect(action.mock.calls[0]![1].event?.type).toBe("click");
      expect(isOpen()).toBe(false);
      await user.click(trigger());
      await flushTasks(2);
      await user.click(option("b"));
      await flushTasks(2);
      expect(input().value).toBe("Banana");
      expect(action.mock.calls.map(([n]) => n)).toEqual(["a", "b"]);
    });

    it("re-accepting the selected option closes without dispatching", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(
        <ValueHarness
          mode={mode}
          action={action}
          root={{ defaultValue: "fr", defaultInputValue: "France" }}
        />,
      );
      await user.click(trigger());
      await flushTasks(2);
      await user.click(option("fr"));
      await flushTasks(2);
      expect(action).not.toHaveBeenCalled();
      expect(isOpen()).toBe(false);
      expect(input().value).toBe("France");
    });

    it("never accepts a disabled option", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(<ValueHarness mode={mode} action={action} />);
      await typeText(user, "je");
      await user.click(option("je"));
      await flushTasks(2);
      expect(action).not.toHaveBeenCalled();
      expect(input().value).toBe("je");
      expect(isOpen()).toBe(true);
    });

    it("drops the close when the user dismissed and re-opened while the action ran", async () => {
      const save = deferred();
      const user = setupUser();
      render(<ValueHarness mode={mode} action={() => save.promise} />);
      await typeText(user, "j");
      await user.keyboard("{ArrowDown}{Enter}");
      act(() => popup().hidePopover());
      await flushTasks(2);
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      await act(async () => save.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(input()).not.toHaveAttribute("data-empty");
    });
  });

  renderBoth("rejection", (mode) => {
    it("reaches the boundary; the text rolls back with reason dismiss", async () => {
      silenceErrors();
      const save = deferred();
      const caught = vi.fn();
      const texts = vi.fn<TextAction>();
      const user = setupUser();
      render(
        <ValueHarness
          mode={mode}
          action={() => save.promise}
          boundary={caught}
          root={{ defaultValue: "fr", defaultInputValue: "France", onInputValueChange: texts }}
        />,
      );
      await user.click(input());
      await user.clear(input());
      await user.keyboard("ja");
      await flushTasks(2);
      await user.keyboard("{ArrowDown}{Enter}");
      expect(input().value).toBe("Japan");
      await act(async () => save.reject(new Error("nope")));
      await flushTasks(2);
      expect(caught).toHaveBeenCalledTimes(1);
      expect(texts).toHaveBeenLastCalledWith("France", expect.anything());
      expect(texts.mock.lastCall![1].reason).toBe("dismiss");
      expect(texts.mock.lastCall![1].event).toBeUndefined();
    });

    it("a synchronous throw: the rollback write runs outside the transition", async () => {
      silenceErrors();
      const internals = (
        React as unknown as {
          __CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE: { T: unknown };
        }
      ).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
      const writes: { next: string; inTransition: boolean }[] = [];
      const caught = vi.fn();
      const user = setupUser();
      render(
        <TextHarness
          mode={mode}
          action={(next) => writes.push({ next, inTransition: internals.T != null })}
          boundary={caught}
          root={{
            defaultValue: "fr",
            defaultInputValue: "France",
            valueChangeAction: () => {
              throw new Error("invalid");
            },
          }}
        />,
      );
      await user.click(input());
      await user.clear(input());
      await user.keyboard("ja");
      await flushTasks(2);
      await user.keyboard("{ArrowDown}{Enter}");
      await flushTasks(2);
      expect(caught).toHaveBeenCalledTimes(1);
      expect(writes.at(-1)).toEqual({ next: "France", inTransition: false });
      expect(writes.every((w) => !w.inTransition)).toBe(true);
      if (mode === "controlled")
        expect(screen.getByTestId("parent-text")).toHaveTextContent("France");
    });

    it("caught inside the action: commits (uncontrolled) / reverts without an error (controlled)", async () => {
      const caught = vi.fn();
      const user = setupUser();
      render(
        <ValueHarness
          mode={mode}
          boundary={caught}
          action={async () => {
            try {
              await Promise.reject(new Error("offline"));
            } catch {
              // inline error UI
            }
          }}
          root={{ defaultValue: "fr", defaultInputValue: "France", name: "country" }}
        />,
      );
      await user.click(input());
      await user.clear(input());
      await user.keyboard("ja");
      await flushTasks(2);
      await user.keyboard("{ArrowDown}{Enter}");
      await flushTasks(2);
      expect(caught).not.toHaveBeenCalled();
      // Controlled parents in this suite always adopt after the action, so both commit.
      expect(input().value).toBe("Japan");
      expect(hidden()!.value).toBe("jp");
    });
  });

  // #207 (conventions 2.4.1): a handled rejection rolls the text back like a thrown one. #253:
  // the listbox closed with the pick and is not re-opened.
  it("details.reject(): the selection and text roll back with the listbox closed, no boundary", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const save = deferred();
    const caught = vi.fn();
    const texts = vi.fn<TextAction>();
    const user = setupUser();
    render(
      <ValueHarness
        mode="uncontrolled"
        action={async (_next, details) => {
          await save.promise;
          details.reject();
        }}
        boundary={caught}
        root={{
          defaultValue: "fr",
          defaultInputValue: "France",
          onInputValueChange: texts,
          name: "country",
        }}
      />,
    );
    await user.click(input());
    await user.clear(input());
    await user.keyboard("ja");
    await flushTasks(2);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(input().value).toBe("Japan");
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expectPending(input());
    await act(async () => save.resolve());
    await flushTasks(2);
    expect(caught).not.toHaveBeenCalled();
    expect(reportError).not.toHaveBeenCalled();
    expect(texts).toHaveBeenLastCalledWith("France", expect.anything());
    expect(texts.mock.lastCall![1].reason).toBe("dismiss");
    expect(hidden()!.value).toBe("fr");
    expect(isOpen()).toBe(false);
    expectNotPending(input());
  });

  it("a controlled parent that refuses the value: text and selection revert", async () => {
    const texts = vi.fn<TextAction>();
    const user = setupUser();
    render(
      <Harness
        root={{
          value: "fr",
          defaultInputValue: "France",
          valueChangeAction: async () => {},
          onInputValueChange: texts,
          name: "country",
        }}
        results={() => <Options query="" />}
      />,
    );
    await user.click(input());
    await user.clear(input());
    await user.keyboard("ja");
    await flushTasks(2);
    await user.keyboard("{ArrowDown}{Enter}");
    await flushTasks(2);
    expect(input().value).toBe("France");
    expect(texts.mock.lastCall).toEqual(["France", expect.anything()]);
    expect(texts.mock.lastCall![1].reason).toBe("dismiss");
    expect(hidden()!.value).toBe("fr");
    expect(input()).not.toHaveAttribute("data-empty");
    // #253: closed by the pick, and it stays closed (5.5).
    expect(isOpen()).toBe(false);
  });

  renderBoth("overlap", (mode) => {
    // #253: pick, open again, pick: each pick closes the listbox in its own event.
    it("follows the latest accept; each pick closes the listbox at once", async () => {
      const first = deferred();
      const second = deferred();
      const queue = [first, second];
      const hide = spyHide();
      const user = setupUser();
      render(
        <ValueHarness
          mode={mode}
          action={() => queue.shift()!.promise}
          results={() => <Options query="" />}
        />,
      );
      await typeText(user, "j");
      await user.click(option("jp"));
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(hide).toHaveBeenCalledTimes(1);
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expectPending(option("jp"));
      await user.click(option("jm"));
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(hide).toHaveBeenCalledTimes(2);
      expect(input().value).toBe("Jamaica");
      expectPending(input());
      await user.click(trigger());
      await flushTasks(2);
      expectPending(option("jm"));
      expectNotPending(option("jp"));
      act(() => popup().hidePopover());
      await flushTasks(2);
      await act(async () => second.resolve());
      await flushTasks(2);
      await act(async () => first.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expectNotPending(input());
      expect(input()).not.toHaveAttribute("data-empty");
      if (mode === "controlled") {
        // "Update on success" parents land writes in completion order (conventions 2.5): the
        // older intent wins, and the text follows the committed value.
        expect(screen.getByTestId("parent-value")).toHaveTextContent("jp");
        expect(input().value).toBe("Japan");
      } else {
        expect(input().value).toBe("Jamaica");
      }
    });

    it.each([
      ["after the newer resolved", true],
      ["while the newer is pending", false],
    ] as const)("an older rejection %s is reported, not thrown", async (_label, newerFirst) => {
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const first = deferred();
      const second = deferred();
      const queue = [first, second];
      const caught = vi.fn();
      const user = setupUser();
      render(
        <ValueHarness
          mode={mode}
          action={() => queue.shift()!.promise}
          boundary={caught}
          results={() => <Options query="" />}
        />,
      );
      await typeText(user, "j");
      await user.click(option("jp"));
      await flushTasks(2);
      await user.click(trigger());
      await flushTasks(2);
      await user.click(option("jm"));
      await flushTasks(2);
      if (newerFirst) {
        await act(async () => second.resolve());
        await flushTasks(2);
      }
      const err = new Error("older");
      await act(async () => first.reject(err));
      await flushTasks(2);
      expect(reportError).toHaveBeenCalledExactlyOnceWith(err);
      if (!newerFirst) {
        await act(async () => second.resolve());
        await flushTasks(2);
      }
      expect(caught).not.toHaveBeenCalled();
      expect(reportError).toHaveBeenCalledTimes(1);
      // The newer accept stands: the older one never reached the parent.
      expect(input().value).toBe("Jamaica");
      expect(input()).not.toHaveAttribute("data-empty");
    });
  });

  describe("custom value", () => {
    it("Enter with no active option dispatches the text with custom: true and closes", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(<Harness root={{ allowCustomValue: true, valueChangeAction: action, name: "tag" }} />);
      await typeText(user, "Narnia");
      await user.keyboard("{Enter}");
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      const [next, details] = action.mock.calls[0]!;
      expect(next).toBe("Narnia");
      expect(details.custom).toBe(true);
      expect(details.reason).toBe("activate");
      expect(details.event?.type).toBe("keydown");
      expect(hidden()!.value).toBe("Narnia");
      expect(isOpen()).toBe(false);
      // Unchanged text: Enter again commits nothing.
      fireEvent.keyDown(input(), { key: "Enter" });
      expect(action).toHaveBeenCalledTimes(1);
    });

    it("Enter while closed commits a changed text without preventing the key", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(<Harness root={{ allowCustomValue: true, valueChangeAction: action, name: "tag" }} />);
      await typeText(user, "Oz");
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(fireEvent.keyDown(input(), { key: "Enter" })).toBe(true);
      expect(action).toHaveBeenCalledWith("Oz", expect.anything());
      expect(hidden()!.value).toBe("Oz");
    });

    it("Enter while closed: the hidden input holds the text before the key's default action", async () => {
      const user = setupUser();
      render(<Harness root={{ allowCustomValue: true, name: "tag" }} />);
      await typeText(user, "Oz");
      act(() => popup().hidePopover());
      await flushTasks(2);
      let seen: string | undefined;
      const listener = () => {
        seen = hidden()!.value;
      };
      // Runs after React's root listener, still inside the keydown dispatch (Firefox submits
      // implicitly before a scheduled flush would run; probed in combobox.browser.test.tsx).
      document.addEventListener("keydown", listener);
      try {
        fireEvent.keyDown(input(), { key: "Enter" });
      } finally {
        document.removeEventListener("keydown", listener);
      }
      expect(seen).toBe("Oz");
      await flushTasks(2);
    });

    it("Enter right after a dismissal, before its toggle task, is the closed Enter", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(<Harness root={{ allowCustomValue: true, valueChangeAction: action, name: "tag" }} />);
      await typeText(user, "Oz");
      // The platform hides the popup at once and queues `toggle`; Enter arrives in between.
      let notPrevented = false;
      act(() => {
        popup().hidePopover();
        notPrevented = fireEvent.keyDown(input(), { key: "Enter" });
      });
      expect(notPrevented).toBe(true);
      expect(action).toHaveBeenCalledWith("Oz", expect.anything());
      expect(hidden()!.value).toBe("Oz");
      await flushTasks(2);
    });

    // #160 M3: `writeText` updates the latest text synchronously, so a read later in the same
    // event (here an Enter dispatched from `onInputValueChange`, before any render) sees it.
    it("Enter dispatched while the text is being written commits the new text", async () => {
      const action = vi.fn<ValueAction>();
      const texts = vi.fn<TextAction>((next) => {
        if (next === "Oz") fireEvent.keyDown(input(), { key: "Enter" });
      });
      render(
        <Harness
          root={{
            allowCustomValue: true,
            valueChangeAction: action,
            onInputValueChange: texts,
            name: "tag",
          }}
        />,
      );
      fireEvent.change(input(), { target: { value: "Oz" } });
      await flushTasks(2);
      expect(texts).toHaveBeenCalledWith("Oz", expect.anything());
      expect(action).toHaveBeenCalledTimes(1);
      expect(action).toHaveBeenCalledWith("Oz", expect.objectContaining({ custom: true }));
      expect(hidden()!.value).toBe("Oz");
    });

    it("focus leaving with changed text dispatches with the focusout event", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(<Harness root={{ allowCustomValue: true, valueChangeAction: action }} />);
      await typeText(user, "Oz");
      await user.click(screen.getByTestId("next"));
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toBe("Oz");
      expect(action.mock.calls[0]![1].custom).toBe(true);
      expect(action.mock.calls[0]![1].event?.type).toBe("focusout");
      expect(isOpen()).toBe(false);
    });

    it("empty text with a value dispatches null", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(
        <Harness
          root={{
            allowCustomValue: true,
            defaultValue: "Oz",
            defaultInputValue: "Oz",
            valueChangeAction: action,
          }}
        />,
      );
      await user.click(input());
      await user.clear(input());
      await user.click(screen.getByTestId("next"));
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toBeNull();
      expect(action.mock.calls[0]![1].custom).toBe(false);
    });

    it("an accepted option is still a value with custom: false", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(<Harness root={{ allowCustomValue: true, valueChangeAction: action }} />);
      await typeText(user, "fr");
      await user.keyboard("{ArrowDown}{Enter}");
      expect(action).toHaveBeenCalledWith("fr", expect.anything());
      expect(action.mock.calls[0]![1].custom).toBe(false);
    });

    it("without allowCustomValue focus leaving reverts the text and dispatches nothing", async () => {
      const action = vi.fn<ValueAction>();
      const texts = vi.fn<TextAction>();
      const user = setupUser();
      render(
        <Harness
          root={{
            defaultValue: "fr",
            defaultInputValue: "France",
            valueChangeAction: action,
            onInputValueChange: texts,
          }}
        />,
      );
      await user.click(input());
      await user.clear(input());
      await user.keyboard("Jam");
      await flushTasks(2);
      await user.click(screen.getByTestId("next"));
      await flushTasks(2);
      expect(action).not.toHaveBeenCalled();
      expect(input().value).toBe("France");
      expect(texts.mock.lastCall![0]).toBe("France");
      expect(texts.mock.lastCall![1].reason).toBe("dismiss");
      expect(texts.mock.lastCall![1].event?.type).toBe("focusout");
    });

    it("reverts to the label learnt from the option, or empty for null", async () => {
      const user = setupUser();
      render(<Harness />);
      await typeText(user, "ja");
      await user.click(screen.getByTestId("next"));
      await flushTasks(2);
      expect(input().value).toBe("");
      await typeText(user, "ja");
      await user.click(option("jm"));
      await flushTasks(2);
      await user.clear(input());
      await user.keyboard("zzz");
      await user.click(screen.getByTestId("next"));
      await flushTasks(2);
      expect(input().value).toBe("Jamaica");
    });
  });

  describe("focus loss", () => {
    it("disabled: focus leaving reverts and commits nothing", async () => {
      const action = vi.fn<ValueAction>();
      const texts = vi.fn<TextAction>();
      const user = setupUser();
      for (const allowCustomValue of [true, false]) {
        const root = { allowCustomValue, valueChangeAction: action, onInputValueChange: texts };
        const { rerender, unmount } = render(<Harness root={root} />);
        await typeText(user, "jam");
        texts.mockClear();
        rerender(<Harness root={{ ...root, disabled: true }} />);
        fireEvent.focusOut(input(), { relatedTarget: screen.getByTestId("next") });
        await flushTasks(2);
        expect(action).not.toHaveBeenCalled();
        expect(texts).not.toHaveBeenCalled();
        expect(input().value).toBe("jam");
        unmount();
      }
    });

    it("closes at once when focus moves outside: a 'dismiss' fact with the focusout", async () => {
      const openAction = vi.fn<OpenAction>();
      const fact = vi.fn<OpenAction>();
      const hide = spyHide();
      const user = setupUser();
      render(<Harness root={{ openChangeAction: openAction, onOpenChange: fact }} />);
      await typeText(user, "j");
      await user.click(screen.getByTestId("elsewhere"));
      expect(hide).toHaveBeenCalledTimes(1);
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      // The library's immediate hide, which it cannot hold: a fact, not a request.
      expect(openAction.mock.calls.map(([n]) => n)).toEqual([true]);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![0]).toBe(false);
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
      expect(fact.mock.calls[0]![1].event?.type).toBe("focusout");
      expectNotPending(input());
    });

    // Focusable content inside the Popup is not outside (design 5.4): focus
    // moving there, reported on the input's focusout or found by the deferred check, keeps the
    // listbox, the typed text and every dispatch.
    describe("focus moving into the Popup's content", () => {
      async function setup() {
        const openAction = vi.fn<OpenAction>();
        const valueAction = vi.fn<ValueAction>();
        const user = setupUser();
        render(
          <Harness
            root={{ openChangeAction: openAction, valueChangeAction: valueAction }}
            afterList={
              <button type="button" data-testid="inside">
                Add a country
              </button>
            }
          />,
        );
        // Unmatched text (`allowCustomValue` off): leaving would revert it.
        await typeText(user, "Jamaicax");
        expect(isOpen()).toBe(true);
        openAction.mockClear();
        return { openAction, valueAction, inside: screen.getByTestId("inside") };
      }

      async function expectStayed({
        openAction,
        valueAction,
        inside,
      }: Awaited<ReturnType<typeof setup>>) {
        await flushTasks(3);
        expect(inside).toHaveFocus();
        expect(isOpen()).toBe(true);
        expect(input().value).toBe("Jamaicax");
        expect(openAction).not.toHaveBeenCalled();
        expect(valueAction).not.toHaveBeenCalled();
      }

      it("the input's focusout names the element inside the Popup: nothing closes", async () => {
        const rows = await setup();
        const seen: (EventTarget | null)[] = [];
        input().addEventListener("focusout", (event) => seen.push(event.relatedTarget));
        act(() => rows.inside.focus());
        expect(seen).toEqual([rows.inside]);
        await expectStayed(rows);
      });

      it("a focusout with no related target, focus inside the Popup by the deferred check: nothing closes", async () => {
        const rows = await setup();
        // Focus moves without the input's own focusout reaching the library; the focusout that
        // does carries no related target (a press: focus to <body> first), so the check is the
        // deferred one.
        const silence = (event: Event) => event.stopImmediatePropagation();
        window.addEventListener("focusout", silence, true);
        window.addEventListener("blur", silence, true);
        try {
          act(() => rows.inside.focus());
        } finally {
          window.removeEventListener("focusout", silence, true);
          window.removeEventListener("blur", silence, true);
        }
        fireEvent.focusOut(input(), { relatedTarget: null });
        await expectStayed(rows);
      });
    });

    it("closes nothing when focus leaves to nowhere (window blur)", async () => {
      const user = setupUser();
      render(<Harness />);
      await typeText(user, "j");
      fireEvent.blur(input(), { relatedTarget: null });
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(input().value).toBe("j");
    });

    // #111: focus moving to <body> during a press is decided one task after the release, when
    // the click has run (a `<label for>` refocuses the input there).
    describe("focus to nowhere during a press", () => {
      it("waits for the release: a press that refocuses the input keeps the text", async () => {
        const action = vi.fn<ValueAction>();
        const user = setupUser();
        for (const allowCustomValue of [false, true]) {
          const { unmount } = render(
            <Harness root={{ allowCustomValue, valueChangeAction: action }} />,
          );
          await typeText(user, "ja");
          fireEvent.pointerDown(screen.getByTestId("label"));
          input().blur();
          await flushTasks(3);
          expect(input().value).toBe("ja");
          // The release, then in the same task its click: the label's activation focuses.
          fireEvent.pointerUp(screen.getByTestId("label"));
          input().focus();
          await flushTasks(3);
          expect(input().value).toBe("ja");
          expect(isOpen()).toBe(true);
          expect(action).not.toHaveBeenCalled();
          unmount();
        }
      });

      it("a released press on nothing focusable reverts, or commits with allowCustomValue", async () => {
        const action = vi.fn<ValueAction>();
        const user = setupUser();
        for (const allowCustomValue of [false, true]) {
          const { unmount } = render(
            <Harness root={{ allowCustomValue, valueChangeAction: action }} />,
          );
          await typeText(user, "ja");
          fireEvent.pointerDown(document.body);
          input().blur();
          await flushTasks(3);
          expect(input().value).toBe("ja");
          expect(isOpen()).toBe(true);
          fireEvent.pointerUp(document.body);
          await flushTasks(3);
          expect(isOpen()).toBe(false);
          if (allowCustomValue) {
            expect(action).toHaveBeenCalledWith("ja", expect.anything());
            expect(action.mock.calls[0]![1].event?.type).toBe("focusout");
          } else {
            expect(input().value).toBe("");
            expect(action).not.toHaveBeenCalled();
          }
          unmount();
        }
      });

      it("a cancelled press decides too", async () => {
        const user = setupUser();
        render(<Harness />);
        await typeText(user, "ja");
        fireEvent.pointerDown(document.body);
        input().blur();
        fireEvent.pointerCancel(document.body);
        await flushTasks(3);
        expect(input().value).toBe("");
      });

      it("waits for the last of several pointers", async () => {
        const user = setupUser();
        render(<Harness />);
        await typeText(user, "ja");
        fireEvent.pointerDown(document.body, { pointerId: 1 });
        fireEvent.pointerDown(document.body, { pointerId: 2 });
        input().blur();
        fireEvent.pointerUp(document.body, { pointerId: 1 });
        await flushTasks(3);
        expect(input().value).toBe("ja");
        fireEvent.pointerUp(document.body, { pointerId: 2 });
        await flushTasks(3);
        expect(input().value).toBe("");
      });

      it("a window blur forgets the presses: a swallowed release does not hold the check", async () => {
        const user = setupUser();
        render(<Harness />);
        await typeText(user, "ja");
        fireEvent.pointerDown(document.body);
        input().blur();
        await flushTasks(3);
        expect(input().value).toBe("ja");
        fireEvent.blur(window);
        await flushTasks(3);
        expect(input().value).toBe("");
      });

      it("focus arriving in the input forgets a press whose release never came", async () => {
        const user = setupUser();
        render(<Harness />);
        await typeText(user, "ja");
        fireEvent.pointerDown(document.body);
        input().blur();
        input().focus();
        input().blur();
        await flushTasks(3);
        expect(input().value).toBe("");
      });

      it("presses are tracked only while the input is focused, until the leave is decided", async () => {
        const add = vi.spyOn(document, "addEventListener");
        const remove = vi.spyOn(document, "removeEventListener");
        onTestFinished(() => {
          add.mockRestore();
          remove.mockRestore();
        });
        const watched = (spy: typeof add) =>
          spy.mock.calls.filter(([type]) => type === "pointerdown").length;
        const user = setupUser();
        const { unmount } = render(<Harness />);
        expect(watched(add)).toBe(0);
        await typeText(user, "ja");
        expect(watched(add)).toBe(1);
        // A leave decided at once stops watching; focus starts again.
        input().blur();
        await flushTasks(3);
        expect(watched(remove)).toBe(1);
        input().focus();
        expect(watched(add)).toBe(2);
        // A leave deferred to a release keeps watching until the release.
        fireEvent.pointerDown(document.body);
        input().blur();
        expect(watched(remove)).toBe(1);
        fireEvent.pointerUp(document.body);
        expect(watched(remove)).toBe(2);
        input().focus();
        expect(watched(add)).toBe(3);
        // Focus moving to another element stops watching.
        await user.click(screen.getByTestId("next"));
        expect(watched(remove)).toBe(3);
        await user.click(input());
        expect(watched(add)).toBe(4);
        // Unmounting while focused stops watching.
        unmount();
        expect(watched(remove)).toBe(4);
      });

      it("an input focused before hydration (no focus event) is watched from the mount", async () => {
        const ui = <Harness root={{ defaultValue: "fr", defaultInputValue: "France" }} />;
        const host = document.createElement("div");
        host.innerHTML = renderToString(ui);
        document.body.append(host);
        onTestFinished(() => host.remove());
        const field = host.querySelector<HTMLInputElement>('[role="combobox"]')!;
        field.focus();
        const root = await act(async () => hydrateRoot(host, ui));
        onTestFinished(() => act(() => root.unmount()));
        fireEvent.change(field, { target: { value: "Ja" } });
        await flushTasks(3);
        fireEvent.pointerDown(document.body);
        field.blur();
        await flushTasks(3);
        expect(field.value).toBe("Ja");
        fireEvent.pointerUp(document.body);
        await flushTasks(3);
        expect(field.value).toBe("France");
      });

      it("without a press, focus to <body> decides one task later", async () => {
        const user = setupUser();
        render(<Harness />);
        await typeText(user, "ja");
        input().blur();
        await flushTasks(3);
        expect(input().value).toBe("");
        expect(isOpen()).toBe(false);
      });
    });

    it("a press on an option or the popup is prevented and keeps focus in the input", async () => {
      const user = setupUser();
      render(<Harness />);
      await typeText(user, "j");
      expect(fireEvent.pointerDown(option("jp"))).toBe(false);
      expect(fireEvent.mouseDown(option("jp"))).toBe(false);
      expect(fireEvent.pointerDown(popup())).toBe(false);
      expect(fireEvent.mouseDown(screen.getByTestId("list"))).toBe(false);
      expect(fireEvent.pointerDown(trigger())).toBe(false);
      expect(fireEvent.mouseDown(clearButton())).toBe(false);
      expect(document.activeElement).toBe(input());
    });
  });

  describe("active option revalidation", () => {
    it("removes aria-activedescendant when the active option unmounts", async () => {
      const user = setupUser();
      render(<Harness />);
      await typeText(user, "j");
      await user.keyboard("{ArrowDown}");
      expect(input()).toHaveAttribute("aria-activedescendant", option("jp").id);
      await user.keyboard("am");
      await flushTasks(2);
      expect(optionTexts()).toEqual(["Jamaica"]);
      expect(input()).not.toHaveAttribute("aria-activedescendant");
    });

    it("typing clears the active option even when it stays mounted (APG)", async () => {
      const user = setupUser();
      render(<Harness />);
      await typeText(user, "j");
      await user.keyboard("{ArrowDown}{ArrowDown}");
      expect(input()).toHaveAttribute("aria-activedescendant", option("jm").id);
      await user.keyboard("a");
      expect(input()).not.toHaveAttribute("aria-activedescendant");
      await flushTasks(2);
      expect(optionTexts()).toEqual(["Japan", "Jamaica"]);
      expect(input()).not.toHaveAttribute("aria-activedescendant");
      expect(option("jm")).not.toHaveAttribute("data-active");
      // The arrows start again from the top.
      await user.keyboard("{ArrowDown}");
      expect(input()).toHaveAttribute("aria-activedescendant", option("jp").id);
    });

    it("Home, End, Left and Right clear the active option without being prevented", async () => {
      const user = setupUser();
      render(<Harness root={{ autoHighlight: true }} />);
      await typeText(user, "j");
      for (const key of ["Home", "End", "ArrowLeft", "ArrowRight"]) {
        await user.keyboard("{ArrowDown}");
        expect(input()).toHaveAttribute("aria-activedescendant");
        expect(fireEvent.keyDown(input(), { key })).toBe(true);
        await flushTasks(2);
        // autoHighlight does not take it back: the results did not change.
        expect(input()).not.toHaveAttribute("aria-activedescendant");
        expect(isOpen()).toBe(true);
      }
    });

    it("Enter after typing past the highlight commits the typed text, not the old option", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(<Harness root={{ allowCustomValue: true, valueChangeAction: action }} />);
      await typeText(user, "ja");
      await user.keyboard("{ArrowDown}");
      await user.keyboard("p{Enter}");
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.lastCall![0]).toBe("jap");
      expect(action.mock.lastCall![1].custom).toBe(true);
    });

    it("autoHighlight: the first enabled option once the results are not stale", async () => {
      const search = createSearch();
      search.resolve("j");
      const user = setupUser();
      render(
        <Harness
          root={{ autoHighlight: true }}
          results={(query) => <search.Results query={query} />}
        />,
      );
      await typeText(user, "j");
      expect(input()).toHaveAttribute("aria-activedescendant", option("jp").id);
      await user.keyboard("{ArrowDown}");
      expect(input()).toHaveAttribute("aria-activedescendant", option("jm").id);
      await user.keyboard("{Backspace}f");
      await flushTasks(2);
      // Stale: the old results stay, nothing is active (typing cleared it; not re-highlighted).
      expect(list()).toHaveAttribute("data-stale", "");
      expect(input()).not.toHaveAttribute("aria-activedescendant");
      await act(async () => search.resolve("f"));
      await flushTasks(2);
      expect(input()).toHaveAttribute("aria-activedescendant", option("fr").id);
      await user.keyboard("{Enter}");
      expect(input().value).toBe("France");
    });

    it("autoHighlight never highlights stale results: a fast Enter commits the text or does nothing", async () => {
      for (const allowCustomValue of [true, false]) {
        const search = createSearch();
        search.resolve("ja");
        const action = vi.fn<ValueAction>();
        const user = setupUser();
        const { unmount } = render(
          <Harness
            root={{ autoHighlight: true, allowCustomValue, valueChangeAction: action }}
            results={(query) => <search.Results query={query} />}
          />,
        );
        await typeText(user, "ja");
        expect(input()).toHaveAttribute("aria-activedescendant", option("jp").id);
        await user.keyboard("m");
        await flushTasks(2);
        expect(list()).toHaveAttribute("data-stale", "");
        expect(input()).not.toHaveAttribute("aria-activedescendant");
        await user.keyboard("{Enter}");
        await flushTasks(2);
        if (allowCustomValue) {
          expect(action).toHaveBeenCalledTimes(1);
          expect(action.mock.lastCall![0]).toBe("jam");
        } else {
          expect(action).not.toHaveBeenCalled();
          expect(input().value).toBe("jam");
          expect(isOpen()).toBe(true);
        }
        unmount();
      }
    });

    it("forgets the active option when the listbox closes", async () => {
      const user = setupUser();
      render(<Harness />);
      await typeText(user, "j");
      await user.keyboard("{ArrowDown}");
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(input()).not.toHaveAttribute("aria-activedescendant");
    });
  });

  describe("Empty and Status", () => {
    it("Empty shows only with no options and settled results; data-empty likewise", async () => {
      const search = createSearch();
      const user = setupUser();
      render(
        <Harness
          results={(query) => (
            <Suspense
              fallback={<Combobox.Status data-testid="loading">Searching…</Combobox.Status>}
            >
              <search.Results query={query} />
            </Suspense>
          )}
        />,
      );
      await typeText(user, "j");
      // First load: the fallback shows, Empty does not. The listbox is busy and the Status is
      // no live region (a listbox owns only options and groups).
      expect(screen.getByTestId("loading")).toHaveTextContent("Searching…");
      expect(screen.getByTestId("loading")).toHaveAttribute("role", "none");
      expect(list()).toHaveAttribute("aria-busy", "true");
      expect(list()).not.toHaveAttribute("data-stale");
      expect(screen.queryByTestId("empty")).toBeNull();
      expect(list()).not.toHaveAttribute("data-empty");
      await act(async () => search.resolve("j"));
      await flushTasks(2);
      expect(screen.queryByTestId("loading")).toBeNull();
      expect(list()).not.toHaveAttribute("aria-busy");
      expect(screen.queryByTestId("empty")).toBeNull();
      await user.keyboard("zz");
      await flushTasks(2);
      // Stale old results: no Empty.
      expect(list()).toHaveAttribute("data-stale", "");
      expect(screen.queryByTestId("empty")).toBeNull();
      await act(async () => search.resolve("jzz"));
      await flushTasks(2);
      expect(optionTexts()).toEqual([]);
      expect(screen.getByTestId("empty")).toHaveTextContent("No country");
      expect(list()).toHaveAttribute("data-empty", "");
    });

    it("a Status outside the List is a hint and does not hide Empty", async () => {
      const user = setupUser();
      render(
        <Harness
          afterList={
            <>
              <Combobox.Status>Type a country</Combobox.Status>
              <Combobox.Empty data-testid="empty">No country</Combobox.Empty>
            </>
          }
        />,
      );
      await typeText(user, "zz");
      expect(screen.getByTestId("empty")).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("Type a country");
      expect(list()).not.toHaveAttribute("aria-busy");
    });
  });

  describe("announcements", () => {
    function stubAriaNotify() {
      const notify = vi.fn();
      Object.defineProperty(Element.prototype, "ariaNotify", {
        configurable: true,
        value: function (this: Element, message: string) {
          notify(this, message);
        },
      });
      return notify;
    }
    afterEach(() => {
      delete (Element.prototype as { ariaNotify?: unknown }).ariaNotify;
    });

    it("announces the default English count on the List once per settled result set", async () => {
      const notify = stubAriaNotify();
      const user = setupUser();
      render(<Harness />);
      await typeText(user, "j");
      expect(notify).toHaveBeenCalledTimes(1);
      expect(notify).toHaveBeenLastCalledWith(list(), "3 results");
      await user.keyboard("a");
      await flushTasks(2);
      expect(notify).toHaveBeenLastCalledWith(list(), "2 results");
      await user.keyboard("m");
      await flushTasks(2);
      expect(notify).toHaveBeenLastCalledWith(list(), "1 result");
      await user.keyboard("z");
      await flushTasks(2);
      expect(notify).toHaveBeenLastCalledWith(list(), "No results");
      expect(notify).toHaveBeenCalledTimes(4);
      // A re-render with the same results announces nothing.
      await user.keyboard("{ArrowDown}");
      expect(notify).toHaveBeenCalledTimes(4);
    });

    it("announces nothing while stale", async () => {
      const notify = stubAriaNotify();
      const search = createSearch();
      search.resolve("j");
      const user = setupUser();
      render(<Harness results={(query) => <search.Results query={query} />} />);
      await typeText(user, "j");
      expect(notify).toHaveBeenCalledTimes(1);
      await user.keyboard("a");
      await flushTasks(2);
      expect(list()).toHaveAttribute("data-stale", "");
      expect(notify).toHaveBeenCalledTimes(1);
      await act(async () => search.resolve("ja"));
      await flushTasks(2);
      expect(notify).toHaveBeenCalledTimes(2);
      expect(notify).toHaveBeenLastCalledWith(list(), "2 results");
    });

    it("announces nothing while the Suspense fallback shows in the List, then the count", async () => {
      const notify = stubAriaNotify();
      const search = createSearch();
      const user = setupUser();
      render(
        <Harness
          results={(query) => (
            <Suspense
              fallback={<Combobox.Status data-testid="loading">Searching…</Combobox.Status>}
            >
              <search.Results query={query} />
            </Suspense>
          )}
        />,
      );
      await typeText(user, "j");
      expect(screen.getByTestId("loading")).toBeInTheDocument();
      expect(isOpen()).toBe(true);
      await flushTasks(2);
      expect(notify).not.toHaveBeenCalled();
      await act(async () => search.resolve("j"));
      await flushTasks(2);
      expect(notify).toHaveBeenCalledTimes(1);
      expect(notify).toHaveBeenLastCalledWith(list(), "3 results");
    });

    it("uses announce(count, state), and nothing when it returns null", async () => {
      const notify = stubAriaNotify();
      const announce = vi.fn((count: number, state: ComboboxRootState) =>
        state.query === "x" ? null : `${count} countries`,
      );
      const user = setupUser();
      render(<Harness root={{ announce }} />);
      await typeText(user, "j");
      expect(notify).toHaveBeenLastCalledWith(list(), "3 countries");
      await user.clear(input());
      await user.keyboard("x");
      await flushTasks(2);
      expect(announce).toHaveBeenLastCalledWith(0, expect.objectContaining({ query: "x" }));
      // "3 countries" for "j", "4 countries" for the emptied text, nothing for "x".
      expect(notify).toHaveBeenCalledTimes(2);
      expect(notify).toHaveBeenLastCalledWith(list(), "4 countries");
    });

    it("does nothing where ariaNotify is missing", async () => {
      const announce = vi.fn(() => "x");
      const user = setupUser();
      render(<Harness root={{ announce }} />);
      await typeText(user, "j");
      expect(announce).not.toHaveBeenCalled();
    });
  });

  describe("Clear", () => {
    it("writes empty text, dispatches null with the click and keeps focus", async () => {
      const action = vi.fn<ValueAction>();
      const texts = vi.fn<TextAction>();
      const user = setupUser();
      render(
        <Harness
          root={{
            defaultValue: "fr",
            defaultInputValue: "France",
            valueChangeAction: action,
            onInputValueChange: texts,
            name: "country",
          }}
        />,
      );
      await user.click(input());
      await user.click(clearButton());
      await flushTasks(2);
      expect(input().value).toBe("");
      expect(texts).toHaveBeenCalledWith("", expect.anything());
      expect(texts.mock.lastCall![1].reason).toBe("activate");
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toBeNull();
      expect(action.mock.calls[0]![1].reason).toBe("activate");
      expect(action.mock.calls[0]![1].custom).toBe(false);
      expect(action.mock.calls[0]![1].event?.type).toBe("click");
      expect(hidden()!.value).toBe("");
      expect(input()).toHaveAttribute("data-empty", "");
      expect(document.activeElement).toBe(input());
      await user.click(clearButton());
      expect(action).toHaveBeenCalledTimes(1);
    });
  });

  // #83
  describe("disabled on component renders (design/components/button.md 17.3)", () => {
    function Box({
      disabled,
      render: element,
    }: {
      disabled: boolean;
      render?: React.ReactElement<React.ComponentPropsWithRef<"button">>;
    }) {
      return (
        <Combobox.Root
          defaultValue="fr"
          defaultInputValue="France"
          openChangeAction={openAction}
          valueChangeAction={valueAction}
        >
          <Combobox.Input data-testid="input" />
          <Combobox.Trigger
            data-testid="trigger"
            aria-label="Show all"
            disabled={disabled}
            render={element}
          />
          <Combobox.Clear
            data-testid="clear"
            aria-label="Clear"
            disabled={disabled}
            render={element}
          />
          <Combobox.Popup data-testid="popup">
            <Combobox.List data-testid="list">
              {({ query }) => <Options query={query} />}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
      );
    }
    const openAction = vi.fn<OpenAction>();
    const valueAction = vi.fn<ValueAction>();
    afterEach(() => {
      openAction.mockReset();
      valueAction.mockReset();
    });

    it("a component render disabled: aria-disabled, tabIndex -1, a click neither opens nor clears", async () => {
      render(<Box disabled render={<PlainButton />} />);
      for (const el of [trigger(), clearButton()]) {
        expect(el).toHaveAttribute("aria-disabled", "true");
        expect(el).not.toHaveAttribute("disabled");
        expect(el).toHaveAttribute("data-disabled", "");
        expect(el).toHaveAttribute("tabindex", "-1");
        expect(fireEvent.click(el)).toBe(false); // cancelled
      }
      await setupUser().click(trigger());
      await setupUser().click(clearButton());
      await flushTasks(2);
      expect(openAction).not.toHaveBeenCalled();
      expect(valueAction).not.toHaveBeenCalled();
      expect(isOpen()).toBe(false);
      expect(input().value).toBe("France");
    });

    it("a host button (no render) disabled: native disabled, no aria-disabled (unchanged)", () => {
      render(<Box disabled />);
      for (const el of [trigger(), clearButton()]) {
        expect(el).toBeDisabled();
        expect(el).not.toHaveAttribute("aria-disabled");
      }
    });
  });

  // Design 12.1 Trigger row (#112). The popover shim never light-dismisses, so the browser rows
  // ("Trigger close") are the ones that prove a press is not a light dismiss.
  describe("Trigger close", () => {
    it("a <button> Trigger names the Popup as its invoker after mount, never in the server HTML", () => {
      const html = renderToString(<Harness />);
      const server = document.createElement("div");
      server.innerHTML = html;
      const serverTrigger = server.querySelector('[data-testid="trigger"]')!;
      expect(serverTrigger.tagName).toBe("BUTTON");
      expect(serverTrigger).not.toHaveAttribute("popovertarget");
      expect(serverTrigger).not.toHaveAttribute("commandfor");
      expect(serverTrigger).not.toHaveAttribute("command");
      // No state before hydration either (#121): the Input carries it.
      expect(serverTrigger).not.toHaveAttribute("aria-expanded");
      render(<Harness />);
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).not.toHaveAttribute("commandfor");
      expect(trigger()).not.toHaveAttribute("command");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
    });

    it("a non-button render gets no popovertarget, renders aria-expanded from shown and warns", async () => {
      const error = silenceErrors();
      render(
        <Combobox.Root>
          <Combobox.Input aria-label="Country" />
          <Combobox.Trigger data-testid="trigger" aria-label="Show all" render={<span />} />
          <Combobox.Popup data-testid="popup">
            <Combobox.List aria-label="Countries">
              {({ query }) => <Options query={query} />}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>,
      );
      expect(trigger().tagName).toBe("SPAN");
      expect(trigger()).not.toHaveAttribute("popovertarget");
      expect(trigger()).not.toHaveAttribute("commandfor");
      expect(trigger()).not.toHaveAttribute("command");
      // No invoker, so the Trigger exposes the shown listbox itself (#118, #121).
      expect(trigger()).toHaveAttribute("aria-expanded", "false");
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      // The `toggle` that reports it shown is a task after `showPopover()`.
      await flushTasks(2);
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(trigger()).toHaveAttribute("aria-expanded", "false");
      const messages = error.mock.calls.map(([message]) => String(message));
      expect(
        messages.filter((m) => m.includes("Combobox.Trigger: rendered a <span>. Only a <button>")),
      ).toHaveLength(1);
    });

    it("removes popovertarget when the Trigger's element goes away (a render swap)", () => {
      const error = silenceErrors();
      function Swap({ span }: { span: boolean }) {
        return (
          <Combobox.Root>
            <Combobox.Input aria-label="Country" />
            <Combobox.Trigger
              data-testid="trigger"
              aria-label="Show all"
              render={span ? <span /> : undefined}
            />
            <Combobox.Popup data-testid="popup">
              <Combobox.List aria-label="Countries">
                {({ query }) => <Options query={query} />}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Root>
        );
      }
      const { rerender } = render(<Swap span={false} />);
      const button = trigger();
      expect(button).toHaveAttribute("popovertarget", popup().id);
      rerender(<Swap span />);
      expect(trigger()).not.toBe(button);
      expect(button).not.toHaveAttribute("popovertarget");
      expect(trigger()).not.toHaveAttribute("popovertarget");
      expect(error).toHaveBeenCalled();
    });

    // #132
    it("a disabled component render is no invoker: aria-disabled, no popovertarget, aria-expanded from shown", async () => {
      const openAction = vi.fn<OpenAction>();
      const user = setupUser();
      const { rerender } = render(
        <Harness
          root={{ openChangeAction: openAction }}
          trigger={{ disabled: true, render: <PlainButton /> }}
        />,
      );
      expect(trigger().tagName).toBe("BUTTON");
      expect(trigger()).toHaveAttribute("aria-disabled", "true");
      expect(trigger()).not.toHaveAttribute("disabled");
      expect(trigger()).not.toHaveAttribute("popovertarget");
      expect(trigger()).toHaveAttribute("aria-expanded", "false");
      // A cancelled click that opens nothing.
      expect(fireEvent.click(trigger())).toBe(false);
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(openAction).not.toHaveBeenCalled();
      // Shown through typing: the Trigger exposes it itself.
      await typeText(user, "j");
      expect(isOpen()).toBe(true);
      await flushTasks(2);
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
      // Enabled: an invoker again, the browser exposes the state.
      rerender(
        <Harness
          root={{ openChangeAction: openAction }}
          trigger={{ disabled: false, render: <PlainButton /> }}
        />,
      );
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expect(trigger()).not.toHaveAttribute("aria-disabled");
      // And back.
      rerender(
        <Harness
          root={{ openChangeAction: openAction }}
          trigger={{ disabled: true, render: <PlainButton /> }}
        />,
      );
      expect(trigger()).not.toHaveAttribute("popovertarget");
      expect(trigger()).toHaveAttribute("aria-expanded", "true");
    });

    it("a natively disabled host button keeps popovertarget (an invoker; the browser's own disabled check applies)", () => {
      render(<Harness trigger={{ disabled: true }} />);
      expect(trigger()).toBeDisabled();
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).not.toHaveAttribute("aria-expanded");
    });

    it("popoverTarget, popoverTargetAction, commandfor and command are owned keys", () => {
      // @ts-expect-error -- owned key, omitted from ComboboxTriggerProps
      const popoverTarget: ComboboxTriggerProps = { popoverTarget: "elsewhere" };
      // @ts-expect-error -- owned key, omitted from ComboboxTriggerProps
      const popoverTargetAction: ComboboxTriggerProps = { popoverTargetAction: "show" };
      // @ts-expect-error -- reserved key, omitted from ComboboxTriggerProps
      const commandfor: ComboboxTriggerProps = { commandfor: "elsewhere" };
      // @ts-expect-error -- reserved key, omitted from ComboboxTriggerProps
      const command: ComboboxTriggerProps = { command: "show-popover" };
      expect([popoverTarget, popoverTargetAction, commandfor, command]).toHaveLength(4);
      // A render element cannot set them either: the ref writes the Popup's id.
      render(
        <Harness
          trigger={{
            render: (
              <button
                type="button"
                popoverTarget="elsewhere"
                popoverTargetAction="show"
                commandfor="elsewhere"
                command="show-popover"
              />
            ),
          }}
        />,
      );
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).not.toHaveAttribute("popovertargetaction");
      expect(trigger()).not.toHaveAttribute("commandfor");
      expect(trigger()).not.toHaveAttribute("command");
    });

    it("every click is cancelled, closed and open (the command never runs)", async () => {
      render(<Harness />);
      expect(fireEvent.click(trigger())).toBe(false);
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(popoverSource(popup())).toBe(input());
      expect(fireEvent.click(trigger())).toBe(false);
      await flushTasks(2);
      expect(isOpen()).toBe(false);
    });

    it("toggles against the intended state: a click while open closes with one (false, activate)", async () => {
      const openAction = vi.fn<OpenAction>();
      render(<Harness root={{ openChangeAction: openAction }} />);
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      openAction.mockClear();
      const click = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 });
      act(() => {
        trigger().dispatchEvent(click);
      });
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(openAction).toHaveBeenCalledTimes(1);
      expect(openAction.mock.calls[0]![0]).toBe(false);
      expect(openAction.mock.calls[0]![1].reason).toBe("activate");
      expect(openAction.mock.calls[0]![1].event).toBe(click);
      // Closed some other way (a dismissal): the next click opens.
      act(() => trigger().click());
      await flushTasks(2);
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      openAction.mockClear();
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(openAction.mock.calls.map(([n, d]) => [n, d.reason])).toEqual([[true, "activate"]]);
    });

    // #118, #148
    it("a dismissal: a fact, not expanded and not pending once the listbox is hidden", async () => {
      const openAction = vi.fn<OpenAction>();
      const fact = vi.fn<OpenAction>();
      render(<Harness root={{ openChangeAction: openAction, onOpenChange: fact }} />);
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      // The `toggle` that reports it shown is a task after `showPopover()`.
      await flushTasks(2);
      expect(input()).toHaveAttribute("aria-expanded", "true");
      // What Escape or a light dismiss does: the browser hides the listbox at once.
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(fact.mock.calls.map(([n, d]) => [n, d.reason])).toEqual([[false, "dismiss"]]);
      expect(openAction.mock.calls.map(([n]) => n)).toEqual([true]);
      expectNotPending(input());
      expect(input()).not.toHaveAttribute("data-open");
      expect(input()).toHaveAttribute("aria-expanded", "false");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
    });

    // #118, #148: the fact's commit is urgent, so an unrelated pending action does not hold it.
    it("a dismissal while an unrelated action is pending: committed closed at once, not expanded", async () => {
      const save = deferred();
      const fact = vi.fn<OpenAction>();
      render(<Harness root={{ onOpenChange: fact }} />);
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      // An unrelated async action holds every transition, but not an urgent update.
      act(() => startTransition(() => save.promise));
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(fact).toHaveBeenCalledTimes(1);
      expectNotPending(input());
      expect(input()).not.toHaveAttribute("data-open");
      expect(input()).toHaveAttribute("aria-expanded", "false");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      await act(async () => save.resolve());
      await flushTasks(2);
      expectNotPending(input());
      expect(input()).toHaveAttribute("aria-expanded", "false");
    });

    // #148, combobox.md 5.6
    it("a controlled parent that keeps open={true} re-opens the listbox at once after Escape", async () => {
      const fact = vi.fn<OpenAction>();
      render(<Harness root={{ open: true, onOpenChange: fact }} />);
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(true);
      expectNotPending(input());
    });

    it("a controlled open={true} parent that refuses the close keeps the listbox shown", async () => {
      const close = deferred();
      const openAction = vi.fn<OpenAction>(() => close.promise);
      const hide = spyHide();
      render(<Harness root={{ open: true, openChangeAction: openAction }} />);
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expectPending(trigger());
      // Optimistically closed, but the listbox is still shown: the input's `aria-expanded` is the
      // shown state (#118); the Trigger renders none, the browser exposes it (#121).
      expect(trigger()).not.toHaveAttribute("data-open");
      expect(trigger()).toHaveAttribute("popovertarget", popup().id);
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expect(input()).toHaveAttribute("aria-expanded", "true");
      await act(async () => close.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expectNotPending(trigger());
      expect(input()).toHaveAttribute("aria-expanded", "true");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expect(hide).not.toHaveBeenCalled();
      expect(openAction.mock.calls.map(([n, d]) => [n, d.reason])).toEqual([[false, "activate"]]);
    });
  });

  // #125
  describe("foreign popovertarget invoker", () => {
    it("a close that moves no focus is an 'activate' fact with the ToggleEvent", async () => {
      const openAction = vi.fn<OpenAction>();
      const user = setupUser();
      render(<Harness root={{ onOpenChange: openAction }} />);
      await typeText(user, "j");
      expect(isOpen()).toBe(true);
      openAction.mockClear();
      const foreign = screen.getByTestId("elsewhere");
      foreign.setAttribute("popovertarget", popup().id);
      // The click alone: the press keeps focus in the input (#126, the guard rows below).
      act(() => foreign.click());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(openAction).toHaveBeenCalledTimes(1);
      const [next, details] = openAction.mock.calls[0]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("activate");
      expect(details.event!.type).toBe("beforetoggle");
      expect((details.event as ToggleEvent & { source?: unknown }).source).toBe(foreign);
    });
  });

  // #126
  describe("a press on a foreign invoker of the shown listbox", () => {
    // The Popup's document capture `mousedown` guard: the input keeps focus, so its focusout never
    // pre-empts the click's own toggle and the text is left alone (design 5.4, conventions 3.5).
    // Which buttons are invokers is internal/overlay/invokers.test.ts; the real press is the browser suite.
    it("a popovertarget or commandfor button: prevented while shown, the input keeps focus", async () => {
      const user = setupUser();
      render(<Harness />);
      const foreign = screen.getByTestId("elsewhere");
      foreign.setAttribute("popovertarget", popup().id);
      // Closed: an ordinary press.
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(true);
      await typeText(user, "j");
      expect(isOpen()).toBe(true);
      expect(fireEvent.mouseDown(foreign, { button: 2 })).toBe(true);
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(false);
      foreign.removeAttribute("popovertarget");
      foreign.setAttribute("commandfor", popup().id);
      foreign.setAttribute("command", "hide-popover");
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(false);
      expect(input()).toHaveFocus();
      expect(input().value).toBe("j");
      expect(isOpen()).toBe(true);
      // Closed again (a dismissal: `hidePopover()` in jsdom): the guard is gone.
      act(() => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(true);
    });

    // HTML's invoker relationship: a submit button with a form owner invokes nothing, so its press
    // is an outside press (#126 review F1).
    it("a submit button in a form naming the popup: focus leaves, a 'dismiss' fact, the text reverts", async () => {
      const openAction = vi.fn<OpenAction>();
      const user = setupUser();
      render(<Harness root={{ onOpenChange: openAction }} />);
      const form = document.createElement("form");
      form.addEventListener("submit", (event) => event.preventDefault());
      const foreign = document.createElement("button");
      foreign.textContent = "Submit";
      foreign.setAttribute("popovertarget", popup().id);
      form.append(foreign);
      document.body.append(form);
      onTestFinished(() => form.remove());
      await typeText(user, "Jamaicax");
      expect(isOpen()).toBe(true);
      openAction.mockClear();
      expect(fireEvent.mouseDown(foreign, { button: 0 })).toBe(true);
      await user.click(foreign);
      await flushTasks(2);
      expect(foreign).toHaveFocus();
      expect(isOpen()).toBe(false);
      expect(input().value).toBe("");
      expect(openAction.mock.calls.map(([n, d]) => [n, d.reason])).toEqual([[false, "dismiss"]]);
    });

    it("unmounting while shown removes the listener", async () => {
      const added: EventListenerOrEventListenerObject[] = [];
      const user = setupUser();
      const { unmount } = render(<Harness />);
      const add = vi.spyOn(document, "addEventListener").mockImplementation(function (
        this: Document,
        ...args: Parameters<Document["addEventListener"]>
      ) {
        if (args[0] === "mousedown" && args[2] === true) added.push(args[1]!);
        return EventTarget.prototype.addEventListener.apply(this, args);
      });
      await typeText(user, "j");
      expect(isOpen()).toBe(true);
      add.mockRestore();
      expect(added).toHaveLength(1);
      const remove = vi.spyOn(document, "removeEventListener");
      unmount();
      expect(remove).toHaveBeenCalledWith("mousedown", added[0], true);
    });
  });

  // #123
  describe("Input press", () => {
    // `source` is no light-dismiss exemption: a primary press on the field while the listbox is
    // shown captures the pointer to the Popup, so the release is not a light dismiss (design 5.4).
    // The real-pointer outcome is in combobox.browser.test.tsx; these rows pin the call.
    const press = (init: PointerEventInit = {}) =>
      act(() => {
        input().dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            cancelable: true,
            composed: true,
            button: 0,
            buttons: 1,
            pointerId: 7,
            pointerType: "mouse",
            isPrimary: true,
            ...init,
          }),
        );
      });
    const spyCapture = () => vi.spyOn(Element.prototype, "setPointerCapture");

    it("while shown: captures the pointer to the Popup once, with the press's pointer id", async () => {
      const openAction = vi.fn<OpenAction>();
      render(<Harness root={{ openChangeAction: openAction }} />);
      act(() => trigger().click());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      openAction.mockClear();
      const capture = spyCapture();
      press();
      expect(capture).toHaveBeenCalledTimes(1);
      expect(capture).toHaveBeenCalledWith(7);
      expect(capture.mock.contexts[0]).toBe(popup());
      expect(capturedPointers.get(7)).toBe(popup());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(openAction).not.toHaveBeenCalled();
    });

    it("a touch press is captured too (capture at pointerdown, not the compat mousedown)", async () => {
      render(<Harness />);
      act(() => trigger().click());
      await flushTasks(2);
      const capture = spyCapture();
      press({ pointerType: "touch", pointerId: 3 });
      expect(capture).toHaveBeenCalledWith(3);
      expect(capture.mock.contexts[0]).toBe(popup());
    });

    it("while closed: nothing is captured", async () => {
      render(<Harness />);
      const capture = spyCapture();
      press();
      expect(isOpen()).toBe(false);
      expect(capture).not.toHaveBeenCalled();
    });

    it("a secondary-button press is not captured (the field's own context menu)", async () => {
      render(<Harness />);
      act(() => trigger().click());
      await flushTasks(2);
      const capture = spyCapture();
      press({ button: 2, buttons: 2 });
      press({ button: 1, buttons: 4 });
      expect(capture).not.toHaveBeenCalled();
    });

    it("disabled while shown: nothing is captured", async () => {
      function Toggle() {
        const [disabled, setDisabled] = useState(false);
        return (
          <>
            <button type="button" data-testid="disable" onClick={() => setDisabled(true)}>
              Disable
            </button>
            <Harness root={{ disabled, open: true }} />
          </>
        );
      }
      render(<Toggle />);
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      act(() => screen.getByTestId("disable").click());
      await flushTasks(2);
      // A controlled open={true} parent keeps it shown; the disabled Root still captures nothing.
      expect(isOpen()).toBe(true);
      expect(input()).toBeDisabled();
      const capture = spyCapture();
      press();
      expect(capture).not.toHaveBeenCalled();
    });

    it("judged on :popover-open: a press during a pending close is still captured", async () => {
      const close = deferred();
      const openAction = vi.fn<OpenAction>(() => close.promise);
      render(<Harness root={{ open: true, openChangeAction: openAction }} />);
      await flushTasks(2);
      act(() => trigger().click());
      await flushTasks(2);
      // Optimistically closed, still shown.
      expect(input()).not.toHaveAttribute("data-open");
      expect(isOpen()).toBe(true);
      const capture = spyCapture();
      press();
      expect(capture).toHaveBeenCalledTimes(1);
      expect(capture.mock.contexts[0]).toBe(popup());
      await act(async () => close.resolve());
    });

    it("a throwing setPointerCapture is swallowed", async () => {
      render(<Harness />);
      act(() => trigger().click());
      await flushTasks(2);
      vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => {
        throw new DOMException("No active pointer", "NotFoundError");
      });
      expect(() => press()).not.toThrow();
      expect(isOpen()).toBe(true);
    });

    it("openOnClick still opens from a press and click while closed", async () => {
      const capture = spyCapture();
      const user = setupUser();
      render(<Harness root={{ openOnClick: true }} />);
      await user.click(input());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(capture).not.toHaveBeenCalled();
    });

    it("onPointerDown is an owned key", () => {
      // @ts-expect-error -- owned key, omitted from ComboboxInputProps
      const props: ComboboxInputProps = { onPointerDown: () => {} };
      expect(props).toBeDefined();
    });

    it("onFocus is an owned key; onFocusCapture passes through", () => {
      // @ts-expect-error -- owned key, omitted from ComboboxInputProps
      const props: ComboboxInputProps = { onFocus: () => {} };
      const capture: ComboboxInputProps = { onFocusCapture: () => {} };
      expect(props).toBeDefined();
      expect(capture).toBeDefined();
    });
  });

  describe("platform: mount reconciliation", () => {
    const hydrate = (ui: ReactNode, typed: string) =>
      hydrateFromServer(ui, {
        mutate: (c) => {
          c.querySelector<HTMLInputElement>('[role="combobox"]')!.value = typed;
        },
        flush: () => flushTasks(2),
      });

    renderBoth("typed before hydration", (mode) => {
      it("adopts the DOM text once with reason platform, opens nothing, dispatches no value", async () => {
        const texts = vi.fn<TextAction>();
        const action = vi.fn<ValueAction>();
        const openAction = vi.fn<OpenAction>();
        await hydrate(
          <StrictMode>
            <TextHarness
              mode={mode}
              action={texts}
              root={{ valueChangeAction: action, openChangeAction: openAction }}
            />
          </StrictMode>,
          "jap",
        );
        expect(texts).toHaveBeenCalledTimes(1);
        expect(texts.mock.calls[0]![0]).toBe("jap");
        expect(texts.mock.calls[0]![1].reason).toBe("platform");
        expect(texts.mock.calls[0]![1].event).toBeUndefined();
        expect(input().value).toBe("jap");
        expect(action).not.toHaveBeenCalled();
        expect(openAction).not.toHaveBeenCalled();
        expect(isOpen()).toBe(false);
        if (mode === "controlled")
          expect(screen.getByTestId("parent-text")).toHaveTextContent("jap");
        // The next ArrowDown opens with results for the adopted text.
        const user = setupUser();
        await user.click(input());
        await user.keyboard("{ArrowDown}");
        await flushTasks(2);
        expect(optionTexts()).toEqual(["Japan"]);
      });
    });

    it("dispatches nothing when the DOM text matches", async () => {
      const texts = vi.fn<TextAction>();
      await hydrate(
        <Harness root={{ defaultInputValue: "Fr", onInputValueChange: texts }} />,
        "Fr",
      );
      expect(texts).not.toHaveBeenCalled();
    });
  });

  renderBoth("platform: form reset", (mode) => {
    function Form({ action, texts }: { action?: ValueAction; texts?: TextAction }) {
      return (
        <form data-testid="form">
          <ValueHarness
            mode={mode}
            action={action}
            root={{
              name: "country",
              defaultValue: "fr",
              defaultInputValue: "France",
              onInputValueChange: texts,
            }}
          />
          <button type="reset">Reset</button>
        </form>
      );
    }

    it("form.reset(): one platform value dispatch and one text write, from the mirrored defaults", async () => {
      const action = vi.fn<ValueAction>();
      const texts = vi.fn<TextAction>();
      const user = setupUser();
      render(<Form action={action} texts={texts} />);
      await user.click(input());
      await user.clear(input());
      await user.keyboard("ja");
      await flushTasks(2);
      await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
      await flushTasks(2);
      expect(hidden()!.value).toBe("jm");
      expect(input().value).toBe("Jamaica");
      action.mockClear();
      texts.mockClear();
      await act(async () => {
        (screen.getByTestId("form") as HTMLFormElement).reset();
      });
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toBe("fr");
      expect(action.mock.calls[0]![1].reason).toBe("platform");
      expect(action.mock.calls[0]![1].event?.type).toBe("reset");
      expect(texts).toHaveBeenCalledTimes(1);
      expect(texts.mock.calls[0]![0]).toBe("France");
      expect(texts.mock.calls[0]![1].reason).toBe("platform");
      expect(input().value).toBe("France");
      expect(input().defaultValue).toBe("France");
      expect(hidden()!.value).toBe("fr");
    });

    it("<button type=reset> resets too; a cancelled reset dispatches nothing", async () => {
      const action = vi.fn<ValueAction>();
      const user = setupUser();
      render(<Form action={action} />);
      await user.click(input());
      await user.clear(input());
      await user.keyboard("ja");
      await flushTasks(2);
      await user.click(option("jp"));
      await flushTasks(2);
      action.mockClear();
      const form = screen.getByTestId("form");
      const cancel = (event: Event) => event.preventDefault();
      form.addEventListener("reset", cancel);
      await user.click(screen.getByRole("button", { name: "Reset" }));
      await flushTasks(2);
      expect(action).not.toHaveBeenCalled();
      form.removeEventListener("reset", cancel);
      await user.click(screen.getByRole("button", { name: "Reset" }));
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(input().value).toBe("France");
      expect(hidden()!.value).toBe("fr");
    });
  });

  it("reset targets: the latest defaults (uncontrolled), the mount-time values (controlled)", async () => {
    const action = vi.fn<ValueAction>();
    const texts = vi.fn<TextAction>();
    const form = () => screen.getByTestId("form") as HTMLFormElement;
    const ui = (root: Partial<ComboboxRootSingleProps>) => (
      <form data-testid="form">
        <Harness
          root={{ name: "c", valueChangeAction: action, onInputValueChange: texts, ...root }}
        />
      </form>
    );
    const { rerender, unmount } = render(ui({ defaultValue: "fr", defaultInputValue: "France" }));
    rerender(ui({ defaultValue: "jp", defaultInputValue: "Japan" }));
    await act(async () => form().reset());
    await flushTasks(2);
    expect(action.mock.calls.map(([n]) => n)).toEqual(["jp"]);
    expect(texts.mock.calls.map(([t]) => t)).toEqual(["Japan"]);
    unmount();
    action.mockClear();
    texts.mockClear();
    const controlled = render(ui({ value: "fr", inputValue: "France" }));
    controlled.rerender(ui({ value: "jm", inputValue: "Jamaica" }));
    await act(async () => form().reset());
    await flushTasks(2);
    expect(action.mock.calls.map(([n]) => n)).toEqual(["fr"]);
    expect(texts.mock.calls.map(([t]) => t)).toEqual(["France"]);
  });

  it("React's automatic reset after a form action restores the defaults", async () => {
    const submit = deferred();
    const action = vi.fn<ValueAction>();
    const user = setupUser();
    render(
      <form
        action={async () => {
          await submit.promise;
        }}
      >
        <Harness root={{ name: "country", valueChangeAction: action }} />
        <button type="submit">Send</button>
      </form>,
    );
    await typeText(user, "fr");
    await user.keyboard("{ArrowDown}{Enter}");
    await flushTasks(2);
    expect(hidden()!.value).toBe("fr");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await act(async () => submit.resolve());
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(2);
    expect(action.mock.calls[1]![0]).toBeNull();
    expect(action.mock.calls[1]![1].reason).toBe("platform");
    expect(input().value).toBe("");
    expect(hidden()!.value).toBe("");
  });

  it("a controlled text parent that refuses the reset gets the DOM re-synced", async () => {
    const user = setupUser();
    render(
      <form data-testid="form">
        <Harness root={{ inputValue: "Kept", onInputValueChange: () => {} }} />
      </form>,
    );
    await user.click(input());
    await act(async () => {
      (screen.getByTestId("form") as HTMLFormElement).reset();
    });
    await flushTasks(2);
    expect(input().value).toBe("Kept");
  });

  renderBoth("suspending content", (mode) => {
    it("content keyed on the value keeps the old content with the input pending", async () => {
      const content = createSuspender();
      content.resolve("none");
      const user = setupUser();
      function Detail({ value }: { value: string | null }) {
        return <content.Suspender value={value ?? "none"} />;
      }
      function App() {
        const [value, setValue] = useState<string | null>(null);
        return (
          <Suspense fallback={<p data-testid="fallback">loading</p>}>
            <Harness
              root={
                mode === "controlled"
                  ? {
                      value,
                      valueChangeAction: (next) => startTransition(() => setValue(next)),
                    }
                  : {
                      valueChangeAction: (next) => startTransition(() => setValue(next)),
                    }
              }
            />
            <Detail value={value} />
          </Suspense>
        );
      }
      render(<App />);
      await typeText(user, "fr");
      await user.keyboard("{ArrowDown}{Enter}");
      await flushTasks(2);
      expect(screen.queryByTestId("fallback")).toBeNull();
      expect(screen.getByTestId("suspender")).toHaveTextContent("none");
      expectPending(input());
      await act(async () => content.resolve("fr", "France detail"));
      await flushTasks(2);
      expect(screen.getByTestId("suspender")).toHaveTextContent("France detail");
      expectNotPending(input());
    });

    it("results suspending outside the List hold the open with the input and Trigger pending", async () => {
      const { calls: shows } = watchShow();
      const results = createSearch();
      const user = setupUser();
      function Slow() {
        return (
          <results.Gate gate="all">
            <Combobox.Option value="x">X</Combobox.Option>
          </results.Gate>
        );
      }
      render(
        <Combobox.Root>
          <Combobox.Input data-testid="input" />
          <Combobox.Trigger data-testid="trigger" aria-label="Show" />
          <Combobox.Popup data-testid="popup">
            <Combobox.List>
              <Slow />
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>,
      );
      await user.click(trigger());
      await flushTasks(2);
      expectPending(input());
      expectPending(trigger());
      // Optimistically open, nothing shown yet (#118).
      expect(input()).toHaveAttribute("data-open", "");
      expect(input()).toHaveAttribute("aria-expanded", "false");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expect(shows).toHaveLength(0);
      await act(async () => results.resolve("all"));
      await flushTasks(2);
      expect(shows).toHaveLength(1);
      expect(isOpen()).toBe(true);
      expect(input()).toHaveAttribute("aria-expanded", "true");
      expect(trigger()).not.toHaveAttribute("aria-expanded");
      expectNotPending(input());
    });
  });

  describe("function props and render", () => {
    it("passes the documented state to every part", async () => {
      const seen: Record<string, unknown> = {};
      const save = deferred();
      const user = setupUser();
      render(
        <Combobox.Root valueChangeAction={() => save.promise}>
          {(state: ComboboxRootState) => {
            seen.root = state;
            return (
              <>
                <Combobox.Input
                  data-testid="input"
                  className={(s: ComboboxInputState) => {
                    seen.input = s;
                    return "in";
                  }}
                />
                <Combobox.Trigger aria-label="t">
                  {(s: ComboboxTriggerState) => {
                    seen.trigger = s;
                    return "v";
                  }}
                </Combobox.Trigger>
                <Combobox.Clear aria-label="c">
                  {(s: ComboboxClearState) => {
                    seen.clear = s;
                    return "x";
                  }}
                </Combobox.Clear>
                <Combobox.Popup
                  data-testid="popup"
                  className={(s: ComboboxPopupState) => {
                    seen.popup = s;
                    return "pop";
                  }}
                >
                  <Combobox.List
                    className={(s: ComboboxListState) => {
                      seen.list = s;
                      return "lst";
                    }}
                  >
                    <Combobox.Option value="a" data-testid="opt-a">
                      {(s: ComboboxOptionState) => {
                        seen.option = s;
                        return "A";
                      }}
                    </Combobox.Option>
                  </Combobox.List>
                </Combobox.Popup>
              </>
            );
          }}
        </Combobox.Root>,
      );
      await typeText(user, "a");
      await user.keyboard("{ArrowDown}{Enter}");
      await flushTasks(2);
      // #253: the pick closed the listbox; the save is pending on the Input. The text is the
      // selection's label, so the search is "" (design 6.2).
      expect(seen.root).toEqual({
        value: "a",
        inputValue: "A",
        query: "",
        stale: false,
        activeValue: null,
        open: false,
        pending: true,
        disabled: false,
        readOnly: false,
      });
      expect(seen.input).toEqual({
        value: "a",
        values: ["a"],
        inputValue: "A",
        open: false,
        pending: true,
        stale: false,
        empty: false,
        disabled: false,
        readOnly: false,
        invalid: false,
        required: false,
      });
      expect(seen.trigger).toEqual({
        open: false,
        pending: false,
        disabled: false,
        readOnly: false,
      });
      expect(seen.clear).toEqual({
        value: "a",
        values: ["a"],
        inputValue: "A",
        disabled: false,
        readOnly: false,
      });
      // Opened again while the save runs: the picked option is pending.
      await user.click(screen.getByRole("button", { name: "t" }));
      await flushTasks(2);
      expect(seen.popup).toEqual({ open: true, stale: false, query: "" });
      expect(seen.list).toEqual({ query: "", stale: false, empty: false });
      expect(seen.option).toEqual({
        value: "a",
        selected: true,
        active: false,
        pending: true,
        disabled: false,
      });
      expect(input()).toHaveClass("in");
      expect(popup()).toHaveClass("pop");
      await act(async () => save.resolve());
      await flushTasks(2);
    });

    it("render={<input type=search />} keeps the role and the handlers", async () => {
      const user = setupUser();
      render(<Harness root={{}} results={(q) => <Options query={q} />} popup={{}} />);
      document.body.innerHTML = "";
      render(
        <Combobox.Root>
          <Combobox.Input render={<input type="search" className="s" />} data-testid="input" />
          <Combobox.Popup data-testid="popup">
            <Combobox.List>{({ query }) => <Options query={query} />}</Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>,
      );
      expect(input()).toHaveAttribute("type", "search");
      expect(input()).toHaveAttribute("role", "combobox");
      expect(input()).toHaveClass("s");
      await typeText(user, "fr");
      expect(isOpen()).toBe(true);
      expect(optionTexts()).toEqual(["France"]);
    });

    it("warns about an Input rendered as something else", () => {
      const error = silenceErrors();
      render(
        <Combobox.Root>
          <Combobox.Input render={<button type="button" />} />
        </Combobox.Root>,
      );
      expect(
        error.mock.calls.some(([m]) => String(m).includes("Combobox.Input: rendered <button")),
      ).toBe(true);
    });

    it("Popup render element merges className and keeps the popover attributes", () => {
      render(<Harness popup={{ className: "a", render: <div className="b" /> }} />);
      expect(popup()).toHaveClass("a", "b");
      expect(popup()).toHaveAttribute("popover", "auto");
    });

    it("consumer style wins per property over the inline placement", () => {
      render(<Harness popup={{ style: { positionTryFallbacks: "none" } }} />);
      expect(popup().style.getPropertyValue("position-try-fallbacks")).toBe("none");
      expect(popup().style.getPropertyValue("position-area")).toBe(
        "self-block-end span-self-inline-end",
      );
    });

    it("forwards refs", () => {
      let inputEl: HTMLInputElement | null = null;
      let popupEl: HTMLDivElement | null = null;
      render(
        <Combobox.Root>
          <Combobox.Input
            ref={(el) => {
              inputEl = el;
            }}
          />
          <Combobox.Popup
            ref={(el) => {
              popupEl = el;
            }}
          />
        </Combobox.Root>,
      );
      expect(inputEl).toBeInstanceOf(HTMLInputElement);
      expect(popupEl).toBeInstanceOf(HTMLDivElement);
    });
  });

  describe("transition", () => {
    it("renders with and without transition", async () => {
      const user = setupUser();
      const { unmount } = render(<Harness popup={{ transition: "pop" }} />);
      await typeText(user, "j");
      expect(isOpen()).toBe(true);
      unmount();
      render(<Harness />);
      await typeText(user, "j");
      expect(isOpen()).toBe(true);
    });

    it("an accept-close holds the children through the close commit without transition, unmounts them with it", async () => {
      for (const transition of [undefined, { default: "none" } as const]) {
        const user = setupUser();
        let childrenAtHide = -1;
        const original = HTMLElement.prototype.hidePopover;
        const spy = vi.spyOn(HTMLElement.prototype, "hidePopover").mockImplementation(function (
          this: HTMLElement,
        ) {
          childrenAtHide = screen.queryAllByRole("option").length;
          return original.call(this);
        });
        const { unmount } = render(<Harness popup={transition ? { transition } : {}} />);
        await typeText(user, "j");
        await user.click(option("jp"));
        await flushTasks(2);
        if (transition) expect(childrenAtHide).toBe(0);
        else expect(childrenAtHide).toBeGreaterThan(0);
        spy.mockRestore();
        unmount();
      }
    });
  });

  it("types: UrgentChangeHandler is exported, UrgentChangeAction and inputValueChangeAction are not; multiple selects the other variant", () => {
    expectTypeOf<ComboboxRootProps["onInputValueChange"]>().toEqualTypeOf<
      UrgentChangeHandler<string, ComboboxInputValueChangeDetails> | undefined
    >();
    const anySync: UrgentChangeHandler<string> = (next) => {
      void next;
    };
    void anySync;
    // @ts-expect-error `inputValueChangeAction` was renamed `onInputValueChange` (#96), no alias.
    const renamed: ComboboxRootProps = { inputValueChangeAction: () => {} };
    void renamed;
    // `multiple` (design 15.2): the variant with a list value.
    const props: ComboboxRootProps = { multiple: true, defaultValue: ["jp"] };
    void props;
    // @ts-expect-error a list value needs `multiple`.
    const listWithoutFlag: ComboboxRootProps = { defaultValue: ["jp"] };
    void listWithoutFlag;
    // @ts-expect-error a single value is not a list.
    const singleWithFlag: ComboboxRootProps = { multiple: true, defaultValue: "jp" };
    void singleWithFlag;
    // @ts-expect-error `announceRemoved` is a `multiple` prop.
    const removedWithoutFlag: ComboboxRootProps = { announceRemoved: () => null };
    void removedWithoutFlag;
  });
});

// --- helpers ---------------------------------------------------------------------------------

interface TrackedPromise extends Promise<void> {
  status?: "pending" | "fulfilled";
  value?: undefined;
}

/**
 * A search cache keyed by query (design 6.1): `<Results query>` suspends until `resolve(query)`,
 * then renders the matching countries. A resolved query renders synchronously.
 */
function createSearch() {
  const cache = new Map<string, { promise: Promise<void>; resolve: () => void }>();
  const entry = (query: string) => {
    let found = cache.get(query);
    if (found === undefined) {
      const d = deferred();
      (d.promise as TrackedPromise).status = "pending";
      found = { promise: d.promise, resolve: () => d.resolve() };
      cache.set(query, found);
    }
    return found;
  };
  function Results({ query }: { query: string }) {
    use(entry(query).promise);
    return <Options query={query} />;
  }
  /** Suspends until `resolve(gate)`; for content that is not a result list. */
  function Gate({ gate, children }: { gate: string; children: ReactNode }) {
    use(entry(gate).promise);
    return children;
  }
  return {
    Results,
    Gate,
    resolve(query: string): void {
      const found = entry(query);
      (found.promise as TrackedPromise).status = "fulfilled";
      found.resolve();
    },
  };
}
// design/components/field-form.md 13.1, "Controls inside a Field".
describe("Combobox inside a Field.Root", () => {
  it("the Input is the Field's control; the List is named by Field.Label; name / disabled / required from the Field", async () => {
    const own = deferred();
    const submission = deferred();
    render(
      <Form.Root action={() => submission.promise}>
        <Field.Root name="country" required data-testid="root">
          <Field.Label data-testid="label">Country</Field.Label>
          <Combobox.Root valueChangeAction={() => own.promise}>
            <Combobox.Input data-testid="input" />
            <Combobox.Popup>
              <Combobox.List data-testid="list">
                <Combobox.Option value="jp" data-testid="opt-jp">
                  Japan
                </Combobox.Option>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Root>
          <Field.Description data-testid="desc">Where you live.</Field.Description>
          <Field.Error data-testid="error" />
        </Field.Root>
        <Form.Submit>Save</Form.Submit>
      </Form.Root>,
    );
    await act(async () => {});
    const i = input();
    expect(screen.getByTestId("label")).toHaveAttribute("for", i.id);
    expect(i).toHaveAccessibleName("Country");
    expect(i).toBeRequired();
    expect(i).toHaveAttribute("aria-describedby", screen.getByTestId("desc").id);
    expect(i).toHaveAttribute("aria-invalid", "false");
    expect(hidden()).toHaveAttribute("name", "country");

    const user = setupUser();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await act(async () => {});
    expect(i).toHaveAttribute("aria-invalid", "true");
    expect(document.activeElement).toBe(i);

    await typeText(user, "j");
    expect(list()).toHaveAttribute("aria-labelledby", screen.getByTestId("label").id);
    await user.click(option("jp"));
    expectPending(i);
    expectNotPending(screen.getByTestId("root"));
    await act(async () => own.resolve());
    expect(hidden()).toHaveValue("jp");

    await user.click(screen.getByRole("button", { name: "Save" }));
    expectPending(screen.getByTestId("root"));
    expectNotPending(i);
    await act(async () => submission.resolve());
  });

  // Review H1: React writes the hidden input with no `input` / `change` event; the Field is told
  // after the commit.
  function Country({
    errors,
    validate,
    action,
    cities = false,
  }: {
    errors?: FormErrors;
    validate?: (value: string) => string | null;
    action: (formData: FormData) => unknown;
    cities?: boolean;
  }) {
    return (
      <Form.Root action={action} errors={errors} autoReset={false}>
        <Field.Root name="country" validate={validate} data-testid="root">
          <Field.Label>Country</Field.Label>
          <Combobox.Root openOnClick>
            <Combobox.Input data-testid="input" />
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Option value="jp" data-testid="opt-jp">
                  Japan
                </Combobox.Option>
                <Combobox.Option value="fr" data-testid="opt-fr">
                  France
                </Combobox.Option>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
        {cities && (
          <Field.Root
            name="city"
            validate={(_value, formData) =>
              formData.get("country") === "" ? "Pick a country first." : null
            }
          >
            <Field.Label>City</Field.Label>
            <Field.Control data-testid="city" />
          </Field.Root>
        )}
        <Form.Submit>Save</Form.Submit>
      </Form.Root>
    );
  }

  it("a selection re-runs validate at once: Enter right after picking submits", async () => {
    const action = vi.fn();
    render(
      <Country action={action} validate={(v) => (v === "" ? "Pick a country." : null)} cities />,
    );
    await act(async () => {});
    expect(input().validationMessage).toBe("Pick a country.");
    expect((screen.getByTestId("city") as HTMLInputElement).validationMessage).toBe(
      "Pick a country first.",
    );
    const user = setupUser();
    await typeText(user, "Jap");
    await user.keyboard("{ArrowDown}{Enter}");
    await act(async () => {});
    expect(hidden()).toHaveValue("jp");
    expect(input().validationMessage).toBe("");
    // A cross-field rule on another Field of the Form follows too.
    expect((screen.getByTestId("city") as HTMLInputElement).validationMessage).toBe("");
    await user.keyboard("{Enter}");
    await act(async () => {});
    expect(action).toHaveBeenCalledTimes(1);
    expect((action.mock.calls[0]![0] as FormData).get("country")).toBe("jp");
    expect(screen.queryByTestId("error")).toBeNull();
  });

  it("picking another option dismisses a server error, so the corrected value can be saved", async () => {
    const action = vi.fn();
    render(<Country action={action} errors={{ country: "We do not ship there." }} />);
    await act(async () => {});
    expect(screen.getByTestId("error")).toHaveTextContent("We do not ship there.");
    const user = setupUser();
    await user.click(input());
    await user.click(option("fr"));
    await act(async () => {});
    expect(hidden()).toHaveValue("fr");
    expect(screen.queryByTestId("error")).toBeNull();
    expect(input()).toHaveAttribute("aria-invalid", "false");
    expect(input().validationMessage).toBe("");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await act(async () => {});
    expect(action).toHaveBeenCalledTimes(1);
    expect((action.mock.calls[0]![0] as FormData).get("country")).toBe("fr");
  });

  it("Field disabled disables the Input", async () => {
    render(
      <Field.Root name="country" disabled>
        <Field.Label>Country</Field.Label>
        <Combobox.Root>
          <Combobox.Input data-testid="input" />
        </Combobox.Root>
      </Field.Root>,
    );
    await act(async () => {});
    expect(input()).toBeDisabled();
  });
});

// #159 (usePopoverPopup, as Popover's): a dismissal whose popup element remounts before its
// `toggle` (a change of `transition`) is replayed a task later and reported.
describe("Combobox: a remount during a hide (#159)", () => {
  it("a dismissal is reported, and the listbox stays closed", async () => {
    const user = setupUser();
    const onOpenChange = vi.fn();
    const { rerender } = render(<Harness root={{ onOpenChange }} />);
    await user.click(screen.getByTestId("trigger"));
    await flushTasks(2);
    const first = screen.getByTestId("popup");
    expect(first.matches(":popover-open")).toBe(true);
    first.hidePopover();
    rerender(<Harness root={{ onOpenChange }} popup={{ transition: { default: "none" } }} />);
    await flushTasks(2);
    const second = screen.getByTestId("popup");
    expect(second).not.toBe(first);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "dismiss" }),
    );
    expect(second.matches(":popover-open")).toBe(false);
  });
});

// #200, the consistency alignment (conventions 3.1, 3.6, 4.1, 15; testing.md 10.1 "Draft revert",
// "Disabled submission", "Mode warnings", "Types", "Function props"). The Escape rows with an open
// listbox and inside a Dialog need a close watcher: combobox.browser.test.tsx.
describe("Combobox alignment rows", () => {
  /** A closed listbox (controlled `open={false}`) with the selection Japan and its text. */
  function ClosedHarness(props: {
    root?: Partial<ComboboxRootSingleProps>;
    onText?: TextAction;
    onValue?: ValueAction;
  }) {
    return (
      <Harness
        root={{
          open: false,
          onOpenChange: () => {},
          defaultValue: "jp",
          defaultInputValue: "Japan",
          onInputValueChange: props.onText,
          valueChangeAction: props.onValue,
          ...props.root,
        }}
      />
    );
  }

  describe("Escape with the listbox closed (draft revert)", () => {
    it("reverts edited text to the selection's label, dispatches no value, is consumed", async () => {
      const onText = vi.fn<TextAction>();
      const onValue = vi.fn<ValueAction>();
      render(<ClosedHarness onText={onText} onValue={onValue} />);
      const user = setupUser();
      await user.click(input());
      await user.keyboard("x");
      expect(input().value).toBe("Japanx");
      onText.mockClear();
      const seen: KeyboardEvent[] = [];
      document.addEventListener("keydown", (e) => seen.push(e), { once: true });
      await user.keyboard("{Escape}");
      expect(input().value).toBe("Japan");
      expect(onText).toHaveBeenCalledTimes(1);
      const [next, details] = onText.mock.calls[0]!;
      expect(next).toBe("Japan");
      expect(details.reason).toBe("dismiss");
      expect(details.event?.type).toBe("keydown");
      expect(seen[0]?.defaultPrevented).toBe(true);
      expect(onValue).not.toHaveBeenCalled();
      expect(input()).not.toHaveAttribute("data-empty");
    });

    it('with no selection the text reverts to ""', async () => {
      const onText = vi.fn<TextAction>();
      render(
        <ClosedHarness onText={onText} root={{ defaultValue: null, defaultInputValue: "" }} />,
      );
      const user = setupUser();
      await user.click(input());
      await user.keyboard("ja");
      // The keystroke's open settles first (an open on its way takes the Escape).
      await flushTasks(2);
      await user.keyboard("{Escape}");
      expect(input().value).toBe("");
      expect(onText.mock.lastCall?.[1].reason).toBe("dismiss");
    });

    it("with allowCustomValue the committed custom value is the target", async () => {
      render(
        <ClosedHarness
          root={{ allowCustomValue: true, defaultValue: null, defaultInputValue: "" }}
        />,
      );
      const user = setupUser();
      await user.click(input());
      await user.keyboard("Atlantis{Enter}");
      await flushTasks(2);
      await user.keyboard("x");
      // The keystroke's open settles first (an open on its way takes the Escape).
      await flushTasks(2);
      await user.keyboard("{Escape}");
      expect(input().value).toBe("Atlantis");
    });

    it("text that a blur would leave as it is: the key is untouched", async () => {
      const onText = vi.fn<TextAction>();
      render(<ClosedHarness onText={onText} />);
      const user = setupUser();
      await user.click(input());
      const seen: KeyboardEvent[] = [];
      document.addEventListener("keydown", (e) => seen.push(e), { once: true });
      await user.keyboard("{Escape}");
      expect(seen[0]?.defaultPrevented).toBe(false);
      expect(onText).not.toHaveBeenCalled();
    });

    it("while composing, or already prevented, the key is untouched", async () => {
      render(
        <div onKeyDownCapture={(e) => e.key === "Escape" && e.shiftKey && e.preventDefault()}>
          <ClosedHarness />
        </div>,
      );
      const user = setupUser();
      await user.click(input());
      await user.keyboard("x");
      fireEvent.keyDown(input(), { key: "Escape", isComposing: true });
      expect(input().value).toBe("Japanx");
      fireEvent.keyDown(input(), { key: "Escape", keyCode: 229 });
      expect(input().value).toBe("Japanx");
      fireEvent.keyDown(input(), { key: "Escape", shiftKey: true });
      expect(input().value).toBe("Japanx");
    });

    it("with multiple: leftover search text is cleared and the chips stay", async () => {
      const onText = vi.fn<TextAction>();
      const onValue = vi.fn();
      render(
        <Combobox.Root
          multiple
          open={false}
          onOpenChange={() => {}}
          defaultValue={["jp"]}
          onInputValueChange={onText}
          valueChangeAction={onValue}
        >
          <Combobox.Label>Country</Combobox.Label>
          <Combobox.Chips data-testid="chips">
            {({ value }) => value.map((v) => <Combobox.Chip key={v} value={v} label={v} />)}
          </Combobox.Chips>
          <Combobox.Input data-testid="input" />
          <Combobox.Popup>
            <Combobox.List />
          </Combobox.Popup>
        </Combobox.Root>,
      );
      const user = setupUser();
      await user.click(input());
      await user.keyboard("fr");
      // The keystroke's open settles first (an open on its way takes the Escape).
      await flushTasks(2);
      await user.keyboard("{Escape}");
      expect(input().value).toBe("");
      expect(onText.mock.lastCall).toEqual(["", expect.objectContaining({ reason: "dismiss" })]);
      expect(onValue).not.toHaveBeenCalled();
      expect(screen.getAllByRole("listitem")).toHaveLength(1);
    });
  });

  it.each(["own", "field"] as const)(
    "disabled submission (%s): the hidden input is disabled and posts nothing; a reset still dispatches",
    async (source) => {
      const onValue = vi.fn<ValueAction>();
      const root = (defaultValue: string | null) => (
        <Combobox.Root
          name="country"
          defaultValue={defaultValue}
          defaultInputValue=""
          disabled={source === "own"}
          valueChangeAction={onValue}
        >
          <Combobox.Label>Country</Combobox.Label>
          <Combobox.Input />
        </Combobox.Root>
      );
      const ui = (defaultValue: string | null) => (
        <form data-testid="form">
          {source === "field" ? (
            <Field.Root name="country" disabled>
              {root(defaultValue)}
            </Field.Root>
          ) : (
            root(defaultValue)
          )}
        </form>
      );
      silenceErrors();
      const { rerender } = render(ui("jp"));
      const form = screen.getByTestId("form") as HTMLFormElement;
      expect(hidden()).toBeDisabled();
      expect([...new FormData(form)]).toEqual([]);
      rerender(ui("fr"));
      await act(async () => form.reset());
      await flushTasks(2);
      expect(onValue.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([["fr", "platform"]]);
      expect([...new FormData(form)]).toEqual([]);
    },
  );

  it("disabled submission with multiple: every hidden input, the unnamed one included, is disabled", () => {
    render(
      <form data-testid="form">
        <Combobox.Root multiple name="c" defaultValue={["jp", "fr"]} disabled>
          <Combobox.Input aria-label="c" />
        </Combobox.Root>
      </form>,
    );
    const inputs = () => [...document.querySelectorAll<HTMLInputElement>('input[type="hidden"]')];
    expect(inputs()).toHaveLength(2);
    expect(inputs().every((i) => i.disabled)).toBe(true);
    expect([...new FormData(screen.getByTestId("form") as HTMLFormElement)]).toEqual([]);
    render(
      <Combobox.Root multiple name="e" defaultValue={[]} disabled>
        <Combobox.Input aria-label="e" />
      </Combobox.Root>,
    );
    const unnamed = inputs().filter((i) => i.name === "");
    expect(unnamed).toHaveLength(1);
    expect(unnamed[0]).toBeDisabled();
  });

  it("mode warnings for inputValue: both set warns once; a switch after mount warns once", () => {
    const error = silenceErrors();
    const { rerender } = render(
      <Combobox.Root inputValue="a" defaultInputValue="b">
        <Combobox.Input aria-label="c" />
      </Combobox.Root>,
    );
    rerender(
      <Combobox.Root inputValue="a" defaultInputValue="b">
        <Combobox.Input aria-label="c" />
      </Combobox.Root>,
    );
    const both = error.mock.calls.filter(([m]) =>
      String(m).includes("both `inputValue` and `defaultInputValue`"),
    );
    expect(both).toHaveLength(1);
    expect(String(both[0]?.[0])).toMatch(/^Combobox\.Root: /);
    error.mockClear();
    const switching = (inputValue: string | undefined) => (
      <Combobox.Root inputValue={inputValue} key="s">
        <Combobox.Input aria-label="c" />
      </Combobox.Root>
    );
    const second = render(switching(undefined));
    second.rerender(switching("x"));
    second.rerender(switching(undefined));
    expect(
      error.mock.calls.filter(([m]) => String(m).includes("`inputValue` changed from")),
    ).toHaveLength(1);
  });

  it("the Label carries the Root's data-disabled and data-pending, with the state fields", async () => {
    const d = deferred();
    const labelClass = vi.fn(
      (s: { disabled: boolean; pending: boolean }) =>
        `${s.disabled ? "off" : "on"}${s.pending ? " busy" : ""}`,
    );
    render(
      <Combobox.Root valueChangeAction={() => d.promise}>
        <Combobox.Label data-testid="label" className={labelClass}>
          Country
        </Combobox.Label>
        <Combobox.Input data-testid="input" />
        <Combobox.Popup data-testid="popup">
          <Combobox.List>
            <Options query="" />
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>,
    );
    const label = screen.getByTestId("label");
    expect(label).not.toHaveAttribute("data-pending");
    expect(label).not.toHaveAttribute("data-disabled");
    const user = setupUser();
    await typeText(user, "ja");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(label).toHaveAttribute("data-pending", "");
    expect(label).toHaveClass("on", "busy");
    await act(async () => d.resolve());
    expect(label).not.toHaveAttribute("data-pending");
    render(
      <Combobox.Root disabled>
        <Combobox.Label data-testid="label-off" className={labelClass}>
          Off
        </Combobox.Label>
        <Combobox.Input />
      </Combobox.Root>,
    );
    expect(screen.getByTestId("label-off")).toHaveAttribute("data-disabled", "");
    expect(screen.getByTestId("label-off")).toHaveClass("off");
  });

  it("Input: data-empty and state.empty while nothing is selected; state.required and state.invalid", async () => {
    let seen: ComboboxInputState | undefined;
    render(
      <form>
        <Field.Root name="country" required>
          <Field.Label>Country</Field.Label>
          <Combobox.Root>
            <Combobox.Input
              data-testid="input"
              className={(s: ComboboxInputState) => {
                seen = s;
                return "";
              }}
            />
          </Combobox.Root>
          <Field.Error />
        </Field.Root>
        <button type="submit">Save</button>
      </form>,
    );
    await act(async () => {});
    expect(input()).toHaveAttribute("data-empty", "");
    expect(seen).toMatchObject({ empty: true, required: true, invalid: false });
    await setupUser().click(screen.getByRole("button", { name: "Save" }));
    await act(async () => {});
    expect(input()).toHaveAttribute("data-invalid", "");
    expect(seen?.invalid).toBe(true);
  });

  it("Chips: state.empty equals data-empty", () => {
    let seen: { empty: boolean } | undefined;
    render(
      <Combobox.Root multiple defaultValue={[]}>
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Chips
          data-testid="chips"
          className={(s) => {
            seen = s;
            return "";
          }}
        />
        <Combobox.Input />
      </Combobox.Root>,
    );
    expect(screen.getByTestId("chips")).toHaveAttribute("data-empty", "");
    expect(seen?.empty).toBe(true);
  });

  it("types: readOnly is not an Input prop; the multiple value is a readonly string[]", () => {
    // @ts-expect-error The attribute would block typing while the options still change the value.
    const readOnly: ComboboxInputProps = { readOnly: true };
    const list = ["jp", "fr"] as const;
    const multiple: ComboboxRootMultipleProps = { multiple: true, value: list, defaultValue: list };
    expectTypeOf<ComboboxRootProps>().toEqualTypeOf<
      ComboboxRootSingleProps | ComboboxRootMultipleProps
    >();
    expectTypeOf<ComboboxRootSingleProps>().toMatchTypeOf<ComboboxRootBaseProps>();
    expect([readOnly, multiple]).toHaveLength(2);
  });
});

// Design 8, the Escape row "open requested, not shown": an open on its way is the listbox's as
// if it were shown. The browser rows (the keystroke's own open, a modal Dialog) are in
// combobox.browser.test.tsx.
describe("Combobox: Escape while an open is on its way", () => {
  it("cancels the open by a close request, keeps the text and consumes the key; the next Escape reverts", async () => {
    const opening = deferred();
    const openAction = vi.fn<OpenAction>((next) => (next ? opening.promise : undefined));
    const onText = vi.fn<TextAction>();
    render(
      <Harness
        root={{
          defaultValue: "jp",
          defaultInputValue: "Japan",
          openChangeAction: openAction,
          onInputValueChange: onText,
        }}
      />,
    );
    const user = setupUser();
    await user.click(input());
    await user.keyboard("x");
    expect(openAction).toHaveBeenLastCalledWith(true, expect.anything());
    expect(isOpen()).toBe(false);
    onText.mockClear();
    const seen: KeyboardEvent[] = [];
    document.addEventListener("keydown", (e) => seen.push(e), { once: true });
    await user.keyboard("{Escape}");
    expect(seen[0]?.defaultPrevented).toBe(true);
    expect(input().value).toBe("Japanx");
    expect(onText).not.toHaveBeenCalled();
    const [next, details] = openAction.mock.lastCall!;
    expect(next).toBe(false);
    expect(details.reason).toBe("activate");
    expect(details.event?.type).toBe("keydown");
    await act(async () => opening.resolve());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    await user.keyboard("{Escape}");
    expect(input().value).toBe("Japan");
    expect(onText.mock.lastCall?.[1].reason).toBe("dismiss");
  });
});

describeStrictStyle([
  {
    name: "Combobox.Popup",
    ui: (
      <Combobox.Root>
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Input />
        <Combobox.Popup data-testid="popup">
          <Combobox.List>
            <Combobox.Option value="jp">Japan</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
    select: (r) => r.querySelector("[data-testid=popup]"),
    tokens: "listbox",
  },
]);

// #239 (design 2.3): the label cache is the last text shown for a value. A controlled
// `inputValue` the consumer changes on its own (a language switch) renames the selection; an
// Option that registers a new label refreshes it, and the old text under it is not an edit.
describe("Combobox: the label cache learns the consumer's text (#239)", () => {
  const CITIES: Record<string, Record<string, string>> = {
    en: { dxb: "Dubai", cai: "Cairo" },
    ar: { dxb: "دبي", cai: "القاهرة" },
  };
  const cityName = (locale: string, v: string) => CITIES[locale]![v]!;

  function CityOptions({
    locale,
    query,
    filter,
  }: {
    locale: string;
    query: string;
    filter: boolean;
  }) {
    return Object.entries(CITIES[locale]!)
      .filter(([, name]) => !filter || name.toLowerCase().includes(query.toLowerCase()))
      .map(([v, name]) => (
        <Combobox.Option key={v} value={v} label={name} data-testid={`opt-${v}`}>
          {name}
        </Combobox.Option>
      ));
  }

  interface CityBoxProps {
    locale: string;
    root?: Partial<ComboboxRootSingleProps>;
    /** The results match the query (the selection's option can be filtered out). */
    filter?: boolean;
  }

  function CityBox({ locale, root, filter = false }: CityBoxProps) {
    return (
      <>
        <Combobox.Root {...root}>
          <Combobox.Label>City</Combobox.Label>
          <Combobox.Input data-testid="input" />
          <Combobox.Popup data-testid="popup">
            <Combobox.List>
              {({ query }) => <CityOptions locale={locale} query={query} filter={filter} />}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
        <button type="button" data-testid="elsewhere">
          Elsewhere
        </button>
      </>
    );
  }

  interface ParentApi {
    setValue: (v: string | null) => void;
    setText: (t: string) => void;
  }

  /**
   * A controlled parent of both states that rewrites the text when the locale changes (the
   * value is kept). `valueAction` runs before the parent adopts the value (update on success).
   */
  function ControlledCity({
    locale,
    apiRef,
    texts,
    valueAction,
    transform = (t) => t,
    root,
    filter,
  }: CityBoxProps & {
    apiRef?: { current: ParentApi | null };
    texts?: TextAction;
    valueAction?: ValueAction;
    transform?: (t: string) => string;
  }) {
    const [value, setValue] = useState<string | null>("dxb");
    const [text, setText] = useState(cityName(locale, "dxb"));
    const [shown, setShown] = useState(locale);
    if (shown !== locale) {
      setShown(locale);
      setText(value === null ? "" : cityName(locale, value));
    }
    React.useLayoutEffect(() => {
      if (apiRef) apiRef.current = { setValue, setText };
    }, [apiRef]);
    return (
      <CityBox
        locale={locale}
        filter={filter}
        root={{
          ...root,
          value,
          valueChangeAction: async (next, details) => {
            await valueAction?.(next, details);
            startTransition(() => setValue(next));
          },
          inputValue: text,
          onInputValueChange: (next, details) => {
            texts?.(next, details);
            setText(transform(next));
          },
        }}
      />
    );
  }

  async function leave(user: ReturnType<typeof setupUser>) {
    await user.click(screen.getByTestId("elsewhere"));
    await flushTasks(2);
  }

  /** Escape on the shown listbox (jsdom has no close watcher: the dismissal is `hidePopover()`). */
  async function dismiss() {
    act(() => popup().hidePopover());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
  }

  it("the #239 repro: a controlled inputValue rewritten on a language switch survives focus and leave", async () => {
    const texts = vi.fn<TextAction>();
    const user = setupUser();
    const { rerender } = render(<ControlledCity locale="en" texts={texts} />);
    rerender(<ControlledCity locale="ar" texts={texts} />);
    expect(input().value).toBe("دبي");
    act(() => input().focus());
    await leave(user);
    expect(input().value).toBe("دبي");
    expect(texts).not.toHaveBeenCalled();
  });

  it.each([
    ["the results show every option", false],
    ["the selection's option is filtered out and never mounts", true],
  ] as const)("typed text then leaving reverts to the new name (%s)", async (_label, filter) => {
    const texts = vi.fn<TextAction>();
    const user = setupUser();
    const { rerender } = render(<ControlledCity locale="en" texts={texts} filter={filter} />);
    rerender(<ControlledCity locale="ar" texts={texts} filter={filter} />);
    await typeText(user, "x");
    expect(input().value).toBe("دبيx");
    if (filter) expect(screen.queryByTestId("opt-dxb")).toBeNull();
    await leave(user);
    expect(input().value).toBe("دبي");
    expect(texts.mock.lastCall![1].reason).toBe("dismiss");
  });

  it("the switch made while the input holds typed text: leaving shows the new name", async () => {
    const user = setupUser();
    const { rerender } = render(<ControlledCity locale="en" filter />);
    await typeText(user, "x");
    expect(input().value).toBe("Dubaix");
    rerender(<ControlledCity locale="ar" filter />);
    expect(input().value).toBe("دبي");
    await typeText(user, "y");
    await leave(user);
    expect(input().value).toBe("دبي");
  });

  it("a handler that transforms the typed text: the text is still typed and reverts; the cache is unchanged", async () => {
    const texts = vi.fn<TextAction>();
    const user = setupUser();
    render(<ControlledCity locale="en" texts={texts} transform={(t) => t.toUpperCase()} filter />);
    await typeText(user, "x");
    expect(input().value).toBe("DUBAIX");
    await leave(user);
    // The revert writes the cache's entry (the handler upper-cases it again).
    expect(texts).toHaveBeenLastCalledWith("Dubai", expect.anything());
    expect(texts.mock.lastCall![1].reason).toBe("dismiss");
    expect(input().value).toBe("DUBAI");
    await typeText(user, "y");
    await leave(user);
    expect(texts).toHaveBeenLastCalledWith("Dubai", expect.anything());
  });

  it("the parent sets value and inputValue together: the new text replaces an older entry", async () => {
    const apiRef: { current: ParentApi | null } = { current: null };
    const user = setupUser();
    render(<ControlledCity locale="en" apiRef={apiRef} />);
    // The Option for "cai" mounts with "Cairo": the cache has an entry for it.
    act(() => input().focus());
    await user.keyboard("{ArrowDown}");
    await flushTasks(2);
    expect(screen.getByTestId("opt-cai")).toBeInTheDocument();
    await dismiss();
    await flushTasks(2);
    act(() => {
      apiRef.current!.setValue("cai");
      apiRef.current!.setText("Le Caire");
    });
    await leave(user);
    expect(input().value).toBe("Le Caire");
  });

  it("the parent sets value alone: the cache's entry stands", async () => {
    const apiRef: { current: ParentApi | null } = { current: null };
    const user = setupUser();
    render(<ControlledCity locale="en" apiRef={apiRef} />);
    act(() => input().focus());
    await user.keyboard("{ArrowDown}");
    await flushTasks(2);
    await dismiss();
    await flushTasks(2);
    act(() => apiRef.current!.setValue("cai"));
    expect(input().value).toBe("Dubai");
    await leave(user);
    expect(input().value).toBe("Cairo");
  });

  // Review S1: "together" means the same update. The Root cannot see a parent's pending
  // transition, so a text that commits before its value names the old selection.
  it("a text committed before its value (the value in a transition) renames the old selection", async () => {
    const apiRef: { current: ParentApi | null } = { current: null };
    const user = setupUser();
    render(<ControlledCity locale="en" apiRef={apiRef} filter root={{ name: "city" }} />);
    await act(async () => {
      startTransition(() => apiRef.current!.setValue("cai"));
      apiRef.current!.setText("Cairo");
    });
    await flushTasks(2);
    expect(hidden()!.value).toBe("cai");
    // Back to "dxb" alone: its entry is now the text committed with it, "Cairo".
    act(() => apiRef.current!.setValue("dxb"));
    await typeText(user, "x");
    await leave(user);
    expect(input().value).toBe("Cairo");
  });

  it("a text filled in from outside with a selection renames it (review N5)", async () => {
    const apiRef: { current: ParentApi | null } = { current: null };
    const user = setupUser();
    render(<ControlledCity locale="en" apiRef={apiRef} filter />);
    act(() => apiRef.current!.setText("par"));
    await typeText(user, "x");
    await leave(user);
    expect(input().value).toBe("par");
  });

  it('an inputValue set to "" is not learnt: typed text reverts to the label', async () => {
    const apiRef: { current: ParentApi | null } = { current: null };
    const user = setupUser();
    render(<ControlledCity locale="en" apiRef={apiRef} filter />);
    act(() => apiRef.current!.setText(""));
    expect(input().value).toBe("");
    await typeText(user, "x");
    await leave(user);
    expect(input().value).toBe("Dubai");
  });

  it("a pick pending, the consumer rewrites the text, the action rejects: the text rolls back", async () => {
    const apiRef: { current: ParentApi | null } = { current: null };
    const save = deferred();
    const user = setupUser();
    render(
      <ControlledCity
        locale="en"
        apiRef={apiRef}
        valueAction={async (_next, details) => {
          await save.promise;
          details.reject();
        }}
      />,
    );
    act(() => input().focus());
    await user.keyboard("{ArrowDown}");
    await flushTasks(2);
    await user.click(screen.getByTestId("opt-cai"));
    expect(input().value).toBe("Cairo");
    act(() => apiRef.current!.setText("القاهرة"));
    await act(async () => save.resolve());
    await flushTasks(2);
    expect(input().value).toBe("Dubai");
  });

  describe("an Option refreshes the label", () => {
    it("a new label while mounted, then Escape and leave: the text becomes the new label", async () => {
      const texts = vi.fn<TextAction>();
      const user = setupUser();
      const root = { defaultValue: "dxb", defaultInputValue: "Dubai", onInputValueChange: texts };
      const { rerender } = render(<CityBox locale="en" root={root} />);
      act(() => input().focus());
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      rerender(<CityBox locale="ar" root={root} />);
      await flushTasks(2);
      expect(screen.getByTestId("opt-dxb")).toHaveTextContent("دبي");
      expect(input().value).toBe("Dubai");
      await dismiss();
      await flushTasks(2);
      await leave(user);
      expect(input().value).toBe("دبي");
      expect(texts).toHaveBeenLastCalledWith("دبي", expect.anything());
      expect(texts.mock.lastCall![1].reason).toBe("dismiss");
    });

    it("uncontrolled text, no key, the listbox opened after the switch: the same on blur", async () => {
      const user = setupUser();
      const root = { defaultValue: "dxb", defaultInputValue: "Dubai" };
      const { rerender } = render(<CityBox locale="en" root={root} />);
      rerender(<CityBox locale="ar" root={root} />);
      act(() => input().focus());
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      await dismiss();
      await flushTasks(2);
      expect(input().value).toBe("Dubai");
      await leave(user);
      expect(input().value).toBe("دبي");
    });

    describe("with allowCustomValue: the unedited old text is not a custom value", () => {
      async function setup() {
        const action = vi.fn<ValueAction>();
        const user = setupUser();
        const root = {
          defaultValue: "dxb",
          defaultInputValue: "Dubai",
          allowCustomValue: true,
          valueChangeAction: action,
        };
        const { rerender } = render(<CityBox locale="en" root={root} />);
        rerender(<CityBox locale="ar" root={root} />);
        act(() => input().focus());
        // The Options mount with the new names: the entry of "dxb" becomes "دبي".
        await user.keyboard("{ArrowDown}");
        await flushTasks(2);
        await dismiss();
        await flushTasks(2);
        expect(input().value).toBe("Dubai");
        return { action, user };
      }

      it("leaving dispatches nothing and writes the new label", async () => {
        const { action, user } = await setup();
        await leave(user);
        expect(action).not.toHaveBeenCalled();
        expect(input().value).toBe("دبي");
      });

      it("Enter with no active option dispatches nothing", async () => {
        const { action, user } = await setup();
        await user.keyboard("{Enter}");
        await flushTasks(2);
        expect(action).not.toHaveBeenCalled();
        expect(input().value).toBe("Dubai");
      });

      it("after one typed character the text is committed as before", async () => {
        const { action, user } = await setup();
        await typeText(user, "x");
        await leave(user);
        expect(action).toHaveBeenCalledTimes(1);
        expect(action.mock.calls[0]![0]).toBe("Dubaix");
        expect(action.mock.calls[0]![1].custom).toBe(true);
      });
    });
  });
});
// #251 (conventions 2.3, "Action prop means the consumer's"): the Root's value wrapper is the
// library's. Uncontrolled with no `valueChangeAction`, a pick is written on the urgent path.
describe("Combobox: a pick is not held by an unrelated pending action (#251)", () => {
  it("uncontrolled, no valueChangeAction: the value is written in the pick's event, nothing pending, closed", async () => {
    const user = setupUser();
    const unrelated = unrelatedAction();
    const states: ComboboxRootState[] = [];
    render(
      <>
        <unrelated.Unrelated />
        <Combobox.Root name="country">
          {(state: ComboboxRootState) => {
            states.push(state);
            return (
              <>
                <Combobox.Label>Country</Combobox.Label>
                <Combobox.Input data-testid="input" />
                <Combobox.Popup data-testid="popup">
                  <Combobox.List data-testid="list">
                    {({ query }) => <Options query={query} />}
                  </Combobox.List>
                </Combobox.Popup>
              </>
            );
          }}
        </Combobox.Root>
      </>,
    );
    await unrelated.start(user);
    await typeText(user, "ja");
    await user.click(option("jm"));
    await flushTasks(2);
    expect(unrelated.busy()).toBe(true);
    expect(hidden()!.value).toBe("jm");
    expect(input().value).toBe("Jamaica");
    expect(states.at(-1)).toMatchObject({ value: "jm", pending: false, open: false });
    expectNotPending(input());
    expect(isOpen()).toBe(false);
    await unrelated.settle();
    expect(hidden()!.value).toBe("jm");
    expectNotPending(input());
  });

  for (const mode of ["sync", "controlled"] as const)
    it(`contrast, ${mode === "sync" ? "a synchronous valueChangeAction" : "controlled"}: optimistic, the Input pending until the unrelated action settles`, async () => {
      const user = setupUser();
      const unrelated = unrelatedAction();
      render(
        <>
          <unrelated.Unrelated />
          {mode === "sync" ? (
            <Harness root={{ name: "country", valueChangeAction: () => {} }} />
          ) : (
            <ControlledValue root={{ name: "country" }} />
          )}
        </>,
      );
      await unrelated.start(user);
      await typeText(user, "ja");
      await user.click(option("jm"));
      await flushTasks(2);
      expect(hidden()!.value).toBe("jm");
      expectPending(input());
      // The listbox's `open` is on its own path (uncontrolled, no `openChangeAction`).
      expect(isOpen()).toBe(false);
      await unrelated.settle();
      await flushTasks(2);
      expect(hidden()!.value).toBe("jm");
      expectNotPending(input());
    });
});

// #253 (a) (design 5.2; conventions 2.3, "One state's action holds one state"): a pick asks the
// listbox to close in its own event; the save is pending on the Input.
describe("Combobox: a pick closes the listbox in its own event (#253)", () => {
  renderBoth("click", (mode) => {
    it("closed in the click with an awaited valueChangeAction; the Input pending until it settled", async () => {
      const save = deferred();
      const user = setupUser();
      render(<ValueHarness mode={mode} action={() => save.promise} root={{ name: "country" }} />);
      await typeText(user, "ja");
      await user.click(option("jm"));
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(input().value).toBe("Jamaica");
      expect(hidden()!.value).toBe("jm");
      expectPending(input());
      await act(async () => save.resolve());
      await flushTasks(2);
      expectNotPending(input());
      expect(isOpen()).toBe(false);
      expect(hidden()!.value).toBe("jm");
    });
  });

  it("details.reject(): text and data-selected back with the listbox closed, never re-opened by the library", async () => {
    const save = deferred();
    const user = setupUser();
    render(
      <Harness
        root={{
          defaultValue: "fr",
          defaultInputValue: "France",
          name: "country",
          valueChangeAction: async (_next, details) => {
            await save.promise;
            details.reject();
          },
        }}
        results={() => <Options query="" />}
      />,
    );
    await user.click(trigger());
    await flushTasks(2);
    await user.click(option("jp"));
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    await act(async () => save.resolve());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expect(input().value).toBe("France");
    expect(hidden()!.value).toBe("fr");
    // Open again by the user: the selection is the old one.
    await user.click(trigger());
    await flushTasks(2);
    expect(option("fr")).toHaveAttribute("data-selected", "");
    expect(option("jp")).not.toHaveAttribute("data-selected");
  });

  it("with an openChangeAction the close is that request: (false, activate, the pick's event), awaited", async () => {
    const opening = vi.fn<OpenAction>();
    const closing = deferred();
    const user = setupUser();
    render(
      <Harness
        root={{
          openChangeAction: (next, details) => {
            opening(next, details);
            if (!next) return closing.promise;
          },
        }}
      />,
    );
    await typeText(user, "ja");
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    opening.mockClear();
    await user.click(option("jm"));
    await flushTasks(2);
    expect(opening).toHaveBeenCalledTimes(1);
    const [next, details] = opening.mock.calls[0]!;
    expect(next).toBe(false);
    expect(details.reason).toBe("activate");
    expect(details.event?.type).toBe("click");
    expect(input().value).toBe("Jamaica");
    // Awaited: still shown until the close request settles.
    expect(isOpen()).toBe(true);
    await act(async () => closing.resolve());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
  });

  it("a controlled open that refuses the close keeps the listbox; the value still lands", async () => {
    const user = setupUser();
    render(
      <Harness
        root={{
          open: true,
          openChangeAction: () => {},
          onOpenChange: () => {},
          name: "country",
        }}
        results={() => <Options query="" />}
      />,
    );
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    await user.click(option("jm"));
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    expect(input().value).toBe("Jamaica");
    expect(hidden()!.value).toBe("jm");
    expect(option("jm")).toHaveAttribute("data-selected", "");
  });

  it("allowCustomValue: Enter on free text closes at once, the save pending on the Input", async () => {
    const save = deferred();
    const action = vi.fn<ValueAction>(() => save.promise);
    const user = setupUser();
    render(<Harness root={{ allowCustomValue: true, valueChangeAction: action }} />);
    await typeText(user, "Atlantis");
    expect(isOpen()).toBe(true);
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(action).toHaveBeenCalledWith("Atlantis", expect.objectContaining({ custom: true }));
    expect(isOpen()).toBe(false);
    expectPending(input());
    await act(async () => save.resolve());
    await flushTasks(2);
    expectNotPending(input());
    expect(isOpen()).toBe(false);
  });
});

// #253 (b) (design 6.2): the selection's own label is not a search. `query` is "" while the text
// is a label put there for the current selection and the user has not edited it.
describe("Combobox: the selection's label is not a search (#253)", () => {
  /** The Harness with the List's `query` and `stale` recorded per render. */
  function renderRecorded(
    root: Partial<ComboboxRootSingleProps>,
    wrap?: (ui: ReactNode) => ReactNode,
  ) {
    const queries: string[] = [];
    const ui = (
      <Harness
        root={root}
        results={(query) => {
          queries.push(query);
          return <Options query={query} />;
        }}
      />
    );
    const result = render(<>{wrap ? wrap(ui) : ui}</>);
    return { queries, result };
  }
  const SELECTED = { defaultValue: "fr", defaultInputValue: "France" } as const;
  const ALL = ["Japan", "Jamaica", "Jersey", "France"];

  const opens: readonly (readonly [
    string,
    (user: ReturnType<typeof setupUser>) => Promise<void>,
    Partial<ComboboxRootSingleProps>?,
  ])[] = [
    ["the Trigger", (user) => user.click(trigger())],
    [
      "ArrowDown",
      async (user) => {
        input().focus();
        await user.keyboard("{ArrowDown}");
      },
    ],
    [
      "Alt+ArrowDown",
      async (user) => {
        input().focus();
        await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
      },
    ],
    ["a click with openOnClick", (user) => user.click(input()), { openOnClick: true }],
  ];
  for (const [name, open, extra] of opens)
    it(`a selected field opened by ${name}: query "" and the full list, not stale`, async () => {
      const user = setupUser();
      const { queries } = renderRecorded({ ...SELECTED, ...extra });
      await open(user);
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(input().value).toBe("France");
      expect(queries.at(-1)).toBe("");
      expect(optionTexts()).toEqual(ALL);
      expect(list()).not.toHaveAttribute("data-stale");
    });

  it("one typed character makes the query the text; state.inputValue stays the raw text", async () => {
    const user = setupUser();
    const states: ComboboxRootState[] = [];
    render(
      <Combobox.Root {...SELECTED} openOnClick>
        {(state: ComboboxRootState) => {
          states.push(state);
          return (
            <>
              <Combobox.Label>Country</Combobox.Label>
              <Combobox.Input data-testid="input" />
              <Combobox.Popup data-testid="popup">
                <Combobox.List data-testid="list">
                  {({ query }) => <Options query={query} />}
                </Combobox.List>
              </Combobox.Popup>
            </>
          );
        }}
      </Combobox.Root>,
    );
    expect(states.at(-1)).toMatchObject({ inputValue: "France", query: "", stale: false });
    await user.click(input());
    await user.keyboard("{Backspace}");
    await flushTasks(2);
    expect(states.at(-1)).toMatchObject({ inputValue: "Franc", query: "Franc", stale: false });
    expect(optionTexts()).toEqual(["France"]);
  });

  it("retyping the same label is a search for it", async () => {
    const user = setupUser();
    const { queries } = renderRecorded(SELECTED);
    await user.click(input());
    await user.keyboard("{Backspace}e");
    await flushTasks(2);
    expect(input().value).toBe("France");
    expect(queries.at(-1)).toBe("France");
    expect(optionTexts()).toEqual(["France"]);
  });

  it("the label written by a pick is not a search", async () => {
    const user = setupUser();
    const { queries } = renderRecorded({});
    await typeText(user, "ja");
    await user.click(option("jm"));
    await flushTasks(2);
    expect(input().value).toBe("Jamaica");
    await user.click(trigger());
    await flushTasks(2);
    expect(queries.at(-1)).toBe("");
    expect(optionTexts()).toEqual(ALL);
  });

  it('the rollback of a rejected pick restores the label, and with it query ""', async () => {
    const user = setupUser();
    const { queries } = renderRecorded({
      ...SELECTED,
      valueChangeAction: (_next, details) => details.reject(),
    });
    await user.click(input());
    await user.clear(input());
    await typeText(user, "ja");
    await user.click(option("jp"));
    await flushTasks(2);
    expect(input().value).toBe("France");
    await user.click(trigger());
    await flushTasks(2);
    expect(queries.at(-1)).toBe("");
    expect(optionTexts()).toEqual(ALL);
  });

  it('the focus-leaving revert restores query ""', async () => {
    const user = setupUser();
    const { queries } = renderRecorded(SELECTED);
    await typeText(user, "{Backspace}");
    expect(queries.at(-1)).toBe("Franc");
    await user.click(screen.getByTestId("next"));
    await flushTasks(2);
    expect(input().value).toBe("France");
    await user.click(trigger());
    await flushTasks(2);
    expect(queries.at(-1)).toBe("");
  });

  it('the Escape revert restores query ""', async () => {
    const user = setupUser();
    const { queries } = renderRecorded(SELECTED);
    await typeText(user, "{Backspace}");
    act(() => popup().hidePopover());
    await flushTasks(2);
    await user.keyboard("{Escape}");
    await flushTasks(2);
    expect(input().value).toBe("France");
    await user.click(trigger());
    await flushTasks(2);
    expect(queries.at(-1)).toBe("");
  });

  it("defaultValue with defaultInputValue at mount, and after a form reset", async () => {
    const user = setupUser();
    const { queries } = renderRecorded({ ...SELECTED, name: "country" }, (ui) => (
      <form data-testid="form">{ui}</form>
    ));
    await user.click(input());
    await user.clear(input());
    await typeText(user, "ja");
    await user.click(option("jp"));
    await flushTasks(2);
    await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
    await flushTasks(2);
    expect(input().value).toBe("France");
    expect(hidden()!.value).toBe("fr");
    await user.click(trigger());
    await flushTasks(2);
    expect(queries.at(-1)).toBe("");
    expect(optionTexts()).toEqual(ALL);
  });

  it("a controlled parent changing value and inputValue together gives a label; inputValue alone ends it", async () => {
    const user = setupUser();
    const queries: string[] = [];
    function Parent() {
      const [value, setValue] = useState<string | null>(null);
      const [text, setText] = useState("");
      return (
        <>
          <button
            type="button"
            data-testid="both"
            onClick={() => {
              setValue("jp");
              setText("Japan");
            }}
          />
          <button type="button" data-testid="text-only" onClick={() => setText("Jap")} />
          <Harness
            root={{
              value,
              inputValue: text,
              valueChangeAction: (next) => setValue(next),
              onInputValueChange: setText,
            }}
            results={(query) => {
              queries.push(query);
              return <Options query={query} />;
            }}
          />
        </>
      );
    }
    render(<Parent />);
    await user.click(screen.getByTestId("both"));
    await user.click(trigger());
    await flushTasks(2);
    expect(input().value).toBe("Japan");
    expect(queries.at(-1)).toBe("");
    expect(optionTexts()).toEqual(ALL);
    act(() => popup().hidePopover());
    await user.click(screen.getByTestId("text-only"));
    await user.click(trigger());
    await flushTasks(2);
    expect(input().value).toBe("Jap");
    expect(queries.at(-1)).toBe("Jap");
    expect(optionTexts()).toEqual(["Japan"]);
  });

  it("allowCustomValue: the committed free text is not a search", async () => {
    const user = setupUser();
    const { queries } = renderRecorded({ allowCustomValue: true });
    await typeText(user, "Fra");
    act(() => popup().hidePopover());
    await flushTasks(2);
    await user.keyboard("{Enter}");
    await flushTasks(2);
    await user.click(trigger());
    await flushTasks(2);
    expect(input().value).toBe("Fra");
    expect(queries.at(-1)).toBe("");
    expect(optionTexts()).toEqual(ALL);
  });
});
describe("Combobox multiple: the text is always the search (#253, design 6.2)", () => {
  it("a selection with text: query is the text", async () => {
    const queries: string[] = [];
    const user = setupUser();
    render(
      <Combobox.Root multiple defaultValue={["jp"]} defaultInputValue="Ja">
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Input data-testid="input" />
        <Combobox.Trigger data-testid="trigger" aria-label="Show all" />
        <Combobox.Popup data-testid="popup">
          <Combobox.List data-testid="list">
            {({ query }) => {
              queries.push(query);
              return <Options query={query} />;
            }}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>,
    );
    await user.click(trigger());
    await flushTasks(2);
    expect(queries.at(-1)).toBe("Ja");
    expect(optionTexts()).toEqual(["Japan", "Jamaica"]);
  });
});
// #253 S2 ruling (combobox.md 5.2): any `openChangeAction`, even a synchronous one, makes the
// pick's close a request that waits for the value's pending action; `open` + `onOpenChange`
// alone closes in the pick's event.
describe("Combobox: the pick's close and openChangeAction (#253, S2)", () => {
  it("a synchronous openChangeAction: the listbox closes when the save settles (the documented wait)", async () => {
    const save = deferred();
    const user = setupUser();
    render(
      <Harness root={{ openChangeAction: () => {}, valueChangeAction: () => save.promise }} />,
    );
    await typeText(user, "ja");
    await user.click(option("jm"));
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    expectPending(input());
    await act(async () => save.resolve());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
  });

  it("open + onOpenChange alone: the pick closes the listbox in its event, told as a fact", async () => {
    const save = deferred();
    const fact = vi.fn<OpenAction>();
    const user = setupUser();
    function Parent() {
      const [open, setOpen] = useState(true);
      return (
        <Harness
          root={{
            open,
            onOpenChange: (next, details) => {
              fact(next, details);
              setOpen(next);
            },
            valueChangeAction: () => save.promise,
          }}
          results={() => <Options query="" />}
        />
      );
    }
    render(<Parent />);
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    await user.click(option("jm"));
    expect(isOpen()).toBe(false);
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![0]).toBe(false);
    expect(fact.mock.calls[0]![1].reason).toBe("activate");
    expectPending(input());
    await act(async () => save.resolve());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expectNotPending(input());
  });
});
