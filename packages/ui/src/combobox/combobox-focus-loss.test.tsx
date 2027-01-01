// Combobox tests (jsdom), mapped to design/components/combobox.md section 12.1: custom values
// and focus loss.
// Split by topic from combobox.test.tsx, whose header lists what only the browser tests cover;
// the harness is src/__tests__/combobox-harness.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { expectNotPending, setupUser, flushTasks } from "../__tests__/helpers.js";
import { spyHide } from "../__tests__/overlay-helpers.js";
import {
  Harness,
  input,
  popup,
  option,
  trigger,
  clearButton,
  isOpen,
  hidden,
  typeText,
} from "../__tests__/combobox-harness.js";
import type { ValueAction, TextAction, OpenAction } from "../__tests__/combobox-harness.js";
import { byKind } from "../__tests__/by-kind.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("Combobox", () => {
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
      render(<Harness root={{ openChangeAction: byKind(openAction, fact) }} />);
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
        const fact = vi.fn<OpenAction>();
        const user = setupUser();
        render(
          <Harness
            root={{
              valueChangeAction: valueAction,
              openChangeAction: byKind(openAction, fact),
            }}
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
        return { openAction, valueAction, fact, inside: screen.getByTestId("inside") };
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

      // #296: focus that reached the Popup and then leaves every part closes the listbox, as
      // from the input (the Popup's own `focusout`).
      it("focus leaving the Popup's content to outside: closes, a 'dismiss' fact with that focusout, text reverts", async () => {
        const rows = await setup();
        act(() => rows.inside.focus());
        await expectStayed(rows);
        const seen: Event[] = [];
        rows.inside.addEventListener("focusout", (event) => seen.push(event));
        act(() => screen.getByTestId("next").focus());
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(input().value).not.toBe("Jamaicax");
        expect(seen).toHaveLength(1);
        expect(rows.openAction).not.toHaveBeenCalled();
        expect(rows.fact).toHaveBeenCalledTimes(1);
        expect(rows.fact.mock.calls[0]![1].reason).toBe("dismiss");
        expect(rows.fact.mock.calls[0]![1].event).toBe(seen[0]);
      });

      // #296: the Popup's focusout with no related target (a press moved focus to <body>) is the
      // deferred decision of #111, as from the input.
      it("focus in the Popup's content, then a released press on nothing focusable: closes, text reverts", async () => {
        const rows = await setup();
        act(() => rows.inside.focus());
        await expectStayed(rows);
        fireEvent.pointerDown(document.body);
        act(() => rows.inside.blur());
        await flushTasks(3);
        // Undecided while the press is held.
        expect(isOpen()).toBe(true);
        expect(input().value).toBe("Jamaicax");
        fireEvent.pointerUp(document.body);
        await flushTasks(3);
        expect(isOpen()).toBe(false);
        expect(input().value).not.toBe("Jamaicax");
        expect(rows.valueAction).not.toHaveBeenCalled();
        expect(rows.fact).toHaveBeenCalledTimes(1);
        expect(rows.fact.mock.calls[0]![1].reason).toBe("dismiss");
        expect(rows.fact.mock.calls[0]![1].event?.type).toBe("focusout");
      });

      it("focus in the Popup's content, then a press on the label (which focuses the input): text kept", async () => {
        const rows = await setup();
        act(() => rows.inside.focus());
        await expectStayed(rows);
        fireEvent.pointerDown(screen.getByTestId("label"));
        act(() => rows.inside.blur());
        await flushTasks(3);
        expect(isOpen()).toBe(true);
        // The release, then in the same task its click: the label's activation focuses the input.
        fireEvent.pointerUp(screen.getByTestId("label"));
        act(() => input().focus());
        await flushTasks(3);
        expect(input()).toHaveFocus();
        expect(isOpen()).toBe(true);
        expect(input().value).toBe("Jamaicax");
        expect(rows.openAction).not.toHaveBeenCalled();
        expect(rows.valueAction).not.toHaveBeenCalled();
        expect(rows.fact).not.toHaveBeenCalled();
      });

      // The Popup's `focusin` starts the press tracking too: here the input's own tracking has
      // ended (focus went to nowhere with no press held), so only the Popup's can make the label
      // press wait for its click.
      it("focus reaching the Popup's content from nowhere, then a press on the label: text kept", async () => {
        const rows = await setup();
        act(() => {
          input().blur();
          rows.inside.focus();
        });
        await expectStayed(rows);
        fireEvent.pointerDown(screen.getByTestId("label"));
        act(() => rows.inside.blur());
        await flushTasks(3);
        expect(isOpen()).toBe(true);
        expect(input().value).toBe("Jamaicax");
        fireEvent.pointerUp(screen.getByTestId("label"));
        act(() => input().focus());
        await flushTasks(3);
        expect(isOpen()).toBe(true);
        expect(input().value).toBe("Jamaicax");
        expect(rows.fact).not.toHaveBeenCalled();
      });

      it("focus going back from the Popup's content to the input: still open", async () => {
        const rows = await setup();
        act(() => rows.inside.focus());
        act(() => input().focus());
        await flushTasks(3);
        expect(isOpen()).toBe(true);
        expect(input().value).toBe("Jamaicax");
        expect(rows.openAction).not.toHaveBeenCalled();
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
        // Of its three listeners the one that is only the tracking's: the shown listbox listens to
        // `pointerdown` as well (conventions 3.9.19).
        const watched = (spy: typeof add) =>
          spy.mock.calls.filter(([type]) => type === "pointercancel").length;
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
});
