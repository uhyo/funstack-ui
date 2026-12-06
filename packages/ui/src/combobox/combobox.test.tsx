// Combobox tests (jsdom), mapped to design/components/combobox.md section 12.1. jsdom has no
// Popover API; `src/__tests__/popover-shim.ts` provides it (with `source` recording). No anchor
// positioning, no `ariaNotify` (stubbed for the announcement rows), no close watcher: dismissals
// are driven with `hidePopover()`.
//
// Covered by `combobox.browser.test.tsx` instead: placement and width, real pointer focus, Escape,
// Tab through the real focus order, implicit submission, nesting in Popover / Dialog (WebKit
// 302008), ViewTransition, IME, pre-hydration typing with the real keyboard.
//
// The other rows are split by topic, so the files run in parallel: combobox-open-state (the
// shared overlay suite), -keyboard, -focus-loss, -close, -forms and -label .test.tsx. The
// harness is src/__tests__/combobox-harness.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { Suspense, startTransition, useState, useTransition } from "react";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { popoverSource } from "../__tests__/popover-shim.js";
import {
  createSuspender,
  deferred,
  expectNotPending,
  expectPending,
  renderBoth,
  setupUser,
  flushTasks,
  PlainButton,
  silenceErrors,
} from "../__tests__/helpers.js";
import type { UrgentChangeHandler } from "../index.js";
import { Combobox } from "./index.js";
import { describeStrictStyle } from "../__tests__/strict-style-suite.js";
import type {
  ComboboxClearState,
  ComboboxInputState,
  ComboboxInputValueChangeDetails,
  ComboboxListState,
  ComboboxOptionState,
  ComboboxPopupState,
  ComboboxRootProps,
  ComboboxRootState,
  ComboboxTriggerState,
} from "./index.js";
import { watchShow } from "../__tests__/overlay-helpers.js";
import {
  Options,
  Harness,
  TextHarness,
  input,
  popup,
  list,
  option,
  trigger,
  clearButton,
  isOpen,
  optionTexts,
  hidden,
  typeText,
  createSearch,
} from "../__tests__/combobox-harness.js";
import type { ValueAction, TextAction, OpenAction } from "../__tests__/combobox-harness.js";

afterEach(() => {
  vi.useRealTimers();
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

    // #282 (design/overlay-open-state.md 3.9.17): a key that opens is a request.
    it("ArrowDown's open is observed by onOpenChangeRequest, with the keydown", async () => {
      const user = setupUser();
      const request = vi.fn<OpenAction>();
      render(<Harness root={{ onOpenChangeRequest: request }} />);
      await user.click(input());
      expect(request).not.toHaveBeenCalled();
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(request).toHaveBeenCalledTimes(1);
      expect(request.mock.calls[0]![0]).toBe(true);
      expect(request.mock.calls[0]![1].reason).toBe("activate");
      expect(request.mock.calls[0]![1].event?.type).toBe("keydown");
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
