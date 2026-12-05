// Combobox tests (jsdom), mapped to design/components/combobox.md section 12.1: the keyboard,
// accepting a value, rejection and overlapping accepts, the active option's revalidation.
// Split by topic from combobox.test.tsx, whose header lists what only the browser tests cover;
// the harness is src/__tests__/combobox-harness.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deferred,
  expectNotPending,
  expectPending,
  renderBoth,
  setupUser,
  flushTasks,
  silenceErrors,
} from "../__tests__/helpers.js";
import { Combobox } from "./index.js";
import { spyHide } from "../__tests__/overlay-helpers.js";
import {
  Options,
  Harness,
  ValueHarness,
  TextHarness,
  input,
  popup,
  list,
  option,
  trigger,
  isOpen,
  optionTexts,
  hidden,
  typeText,
  createSearch,
} from "../__tests__/combobox-harness.js";
import type { ValueAction, TextAction } from "../__tests__/combobox-harness.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("Combobox", () => {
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
});
