// Listbox (design/components/listbox.md, design/collection.md): the value-action conformance of
// both modes (drivers in __tests__/drivers/listbox.tsx), then the rows of the test plan in
// design/CHANGELOG.md "2026-12-12, #319": server HTML, picks, ranges, select-all, keys,
// typeahead, the real-focus hand-over, the focus repair on removal, loading, forms and Field,
// disabled and read-only, dev warnings. Transition types: listbox-transition-types.test.tsx;
// types: listbox.types.test.tsx. Browser-only rows (`:focus-visible`, scrolling, Tab order with
// a scrolling List, axe): listbox.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Suspense, startTransition, useOptimistic, useState } from "react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { onCleanup } from "../__tests__/cleanups.js";
import { describe, expect, it, vi } from "vitest";
import { listboxMultipleDriver, listboxSingleDriver } from "../__tests__/drivers/listbox.js";
import {
  Gate,
  createSuspender,
  fulfilledPromise,
  hydrationGate,
  deferred,
  expectNotPending,
  expectPending,
  flushTasks,
  hydrateFromServer,
  setupUser,
  silenceErrors,
  silenceWarnings,
  errorProbe,
  ErrorWatch,
  expectReported,
} from "../__tests__/helpers.js";
import { describeValueAction } from "../__tests__/value-action-suite.js";
import { Field } from "../field/index.js";
import { TYPEAHEAD_RESET_MS } from "../internal/typeahead.js";
import type { Rejectable } from "../internal/types.js";
import { Listbox } from "./index.js";
import type { ListboxMultipleValueChangeDetails, ListboxValueChangeDetails } from "./index.js";

describeValueAction(listboxSingleDriver);
describeValueAction(listboxMultipleDriver);

const FRUITS = [
  ["apple", "Apple"],
  ["banana", "Banana"],
  ["cherry", "Cherry"],
  ["date", "Date"],
  ["elder", "Elderberry"],
] as const;
const ALL = FRUITS.map(([v]) => v);

function Fruits({
  disabled = [],
  only,
}: {
  disabled?: readonly string[];
  only?: readonly string[];
}): ReactNode {
  return FRUITS.filter(([v]) => only === undefined || only.includes(v)).map(([v, name]) => (
    <Listbox.Option key={v} value={v} disabled={disabled.includes(v)} data-testid={`opt-${v}`}>
      {name}
    </Listbox.Option>
  ));
}

const opt = (v: string) => screen.getByTestId(`opt-${v}`);
const list = () => screen.getByRole("listbox");
const active = () => document.activeElement;
const selected = () =>
  [...document.querySelectorAll<HTMLElement>('[role="option"][aria-selected="true"]')].map(
    (el) => el.dataset.testid?.slice(4) ?? "",
  );
const hidden = (name = "f") =>
  [...document.querySelectorAll<HTMLInputElement>(`input[type="hidden"][name="${name}"]`)].map(
    (el) => el.value,
  );

/** Focus an option as a press would (real focus, collection.md 17.4). */
function focusOption(v: string): void {
  act(() => opt(v).focus());
}

/** Dispatches a `keydown` on `target` and returns whether it was prevented. */
function keyDown(target: Element, init: KeyboardEventInit): boolean {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  act(() => {
    target.dispatchEvent(event);
  });
  return event.defaultPrevented;
}

type MultiAction = (
  next: string[],
  details: ListboxMultipleValueChangeDetails & Rejectable,
) => unknown;
type SingleAction = (next: string | null, details: ListboxValueChangeDetails) => unknown;

function Multi({
  action,
  defaultValue = [],
  disabled = [],
  only,
  loop,
  unnamed = false,
}: {
  action?: MultiAction;
  defaultValue?: readonly string[];
  disabled?: readonly string[];
  only?: readonly string[];
  loop?: boolean;
  /** No `name`: no hidden inputs, the List is the reset target. */
  unnamed?: boolean;
}): ReactNode {
  return (
    <Listbox.Root
      selectionMode="multiple"
      {...(!unnamed && { name: "f" })}
      defaultValue={defaultValue}
      {...(action !== undefined && { valueChangeAction: action })}
      {...(loop !== undefined && { loop })}
    >
      <Listbox.Label>Fruits</Listbox.Label>
      <Listbox.List>
        <Fruits disabled={disabled} {...(only !== undefined && { only })} />
      </Listbox.List>
    </Listbox.Root>
  );
}

describe("Listbox (jsdom)", () => {
  describe("server HTML and hydration (collection.md 17.9)", () => {
    it("renders roles, ids, aria-selected, one Tab stop and the hidden inputs", () => {
      const host = document.createElement("div");
      host.innerHTML = renderToString(
        <Listbox.Root selectionMode="multiple" name="f" defaultValue={["banana"]}>
          <Listbox.Label>Fruits</Listbox.Label>
          <Listbox.List>
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      const box = host.querySelector('[role="listbox"]')!;
      expect(box.getAttribute("tabindex")).toBe("0");
      expect(box.getAttribute("aria-multiselectable")).toBe("true");
      expect(box.getAttribute("aria-orientation")).toBe("vertical");
      const label = host.querySelector(`[id="${box.getAttribute("aria-labelledby")}"]`);
      expect(label?.textContent).toBe("Fruits");
      const options = [...host.querySelectorAll('[role="option"]')];
      expect(options).toHaveLength(5);
      for (const option of options) {
        expect(option.getAttribute("tabindex")).toBe("-1");
        expect(option.id).toContain("-option-");
      }
      expect(options.map((o) => o.getAttribute("aria-selected"))).toEqual([
        "false",
        "true",
        "false",
        "false",
        "false",
      ]);
      expect(options[1]!.hasAttribute("data-selected")).toBe(true);
      const inputs = [...host.querySelectorAll<HTMLInputElement>('input[type="hidden"]')];
      expect(inputs.map((i) => [i.name, i.value])).toEqual([["f", "banana"]]);
    });

    it("single mode: no aria-multiselectable; a null value keeps one nameless input", () => {
      const host = document.createElement("div");
      host.innerHTML = renderToString(
        <Listbox.Root name="f">
          <Listbox.List aria-label="Fruits">
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      expect(host.querySelector('[role="listbox"]')!.hasAttribute("aria-multiselectable")).toBe(
        false,
      );
      const inputs = [...host.querySelectorAll<HTMLInputElement>('input[type="hidden"]')];
      expect(inputs).toHaveLength(1);
      expect(inputs[0]!.name).toBe("");
    });

    it("server HTML with options: busy until hydrated, never empty, no Empty under the options", async () => {
      const ui = (
        <Listbox.Root>
          <Listbox.List aria-label="Fruits">
            <Fruits />
          </Listbox.List>
          <Listbox.Empty data-testid="empty">Nothing</Listbox.Empty>
        </Listbox.Root>
      );
      const host = document.createElement("div");
      host.innerHTML = renderToString(ui);
      const box = host.querySelector('[role="listbox"]')!;
      expect(box.getAttribute("aria-busy")).toBe("true");
      expect(box.hasAttribute("data-empty")).toBe(false);
      expect(host.textContent).not.toContain("Nothing");
      const errors = vi.spyOn(console, "error");
      await hydrateFromServer(ui);
      expect(errors).not.toHaveBeenCalled();
      expect(list()).not.toHaveAttribute("aria-busy");
      expect(list()).not.toHaveAttribute("data-empty");
      expect(screen.queryByTestId("empty")).toBeNull();
    });

    it("server HTML of a Suspense fallback: the Status row in a busy List, no Empty", () => {
      const suspender = createSuspender();
      const host = document.createElement("div");
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      host.innerHTML = renderToString(
        <Listbox.Root>
          <Listbox.List aria-label="Fruits">
            <Suspense fallback={<Listbox.Status>Loading</Listbox.Status>}>
              <suspender.Suspender value="never" />
              <Fruits />
            </Suspense>
          </Listbox.List>
          <Listbox.Empty>Nothing</Listbox.Empty>
        </Listbox.Root>,
      );
      errors.mockRestore();
      const box = host.querySelector('[role="listbox"]')!;
      expect(box.getAttribute("aria-busy")).toBe("true");
      expect(box.hasAttribute("data-empty")).toBe(false);
      expect(box.querySelector('[role="none"]')?.textContent).toBe("Loading");
      expect(host.textContent).not.toContain("Nothing");
    });

    it("server HTML of a List with no options: not empty until hydrated, then Empty shows", async () => {
      const ui = (
        <Listbox.Root>
          <Listbox.List aria-label="Fruits" />
          <Listbox.Empty data-testid="empty">Nothing</Listbox.Empty>
        </Listbox.Root>
      );
      const host = document.createElement("div");
      host.innerHTML = renderToString(ui);
      expect(host.querySelector('[role="listbox"]')!.hasAttribute("data-empty")).toBe(false);
      expect(host.textContent).not.toContain("Nothing");
      await hydrateFromServer(ui);
      expect(list()).toHaveAttribute("data-empty", "");
      expect(list()).not.toHaveAttribute("aria-busy");
      expect(screen.getByTestId("empty")).toHaveTextContent("Nothing");
    });

    describe("selective hydration of a Suspense boundary in the List (17.9)", () => {
      function Late({ gate }: { gate: Promise<void> }): ReactNode {
        return (
          <Listbox.Root>
            <Listbox.List aria-label="Fruits">
              <Suspense fallback={<Listbox.Status>Loading</Listbox.Status>}>
                <Gate promise={gate}>
                  <Fruits />
                </Gate>
              </Suspense>
            </Listbox.List>
            <Listbox.Empty data-testid="empty">Nothing</Listbox.Empty>
          </Listbox.Root>
        );
      }

      /** Every state the List showed: one entry per attribute change or Empty insertion. */
      function recordStates(host: Element) {
        const seen: string[] = [];
        const record = () => {
          const box = host.querySelector('[role="listbox"]');
          if (box === null) return;
          seen.push(
            [
              box.getAttribute("aria-busy") === "true" ? "busy" : "idle",
              box.hasAttribute("data-empty") ? "empty" : "-",
              host.textContent?.includes("Nothing") === true ? "Empty" : "-",
            ].join(" "),
          );
        };
        const mo = new MutationObserver(record);
        mo.observe(host, { attributes: true, childList: true, subtree: true });
        return {
          seen,
          stop: () => {
            mo.takeRecords();
            mo.disconnect();
          },
          record,
        };
      }

      it("a consumer's role=none element alone in a boundary does not keep the List busy after hydration", async () => {
        const ui = (
          <Listbox.Root>
            <Listbox.List aria-label="Fruits">
              <Listbox.Option value="a">A</Listbox.Option>
              <Suspense fallback={<Listbox.Status>Loading</Listbox.Status>}>
                <div role="none">note</div>
              </Suspense>
            </Listbox.List>
          </Listbox.Root>
        );
        await hydrateFromServer(ui, { inAct: true });
        await flushTasks(2);
        expect(screen.getByRole("listbox")).not.toHaveAttribute("aria-busy");
      });

      it("server options in a boundary that hydrates later: busy and not empty until it does", async () => {
        const g = hydrationGate();
        const { container } = await hydrateFromServer(<Late gate={fulfilledPromise()} />, {
          client: <Late gate={g.promise} />,
          inAct: true,
        });
        const states = recordStates(container);
        // The shell committed; the boundary still holds the server options.
        await flushTasks(2);
        states.record();
        expect(list()).toHaveAttribute("aria-busy", "true");
        expect(list()).not.toHaveAttribute("data-empty");
        expect(screen.queryByTestId("empty")).toBeNull();
        await act(async () => g.open());
        await flushTasks(2);
        states.record();
        states.stop();
        expect(list()).not.toHaveAttribute("aria-busy");
        expect(list()).not.toHaveAttribute("data-empty");
        expect(screen.queryByTestId("empty")).toBeNull();
        expect(states.seen.filter((x) => x.includes("empty") || x.includes("Empty"))).toEqual([]);
        expect(opt("apple")).toBeInTheDocument();
      });

      it("a server-rendered Status inside a boundary that hydrates later keeps the List busy", async () => {
        function LateStatus({ gate }: { gate: Promise<void> }): ReactNode {
          return (
            <Listbox.Root>
              <Listbox.List aria-label="Fruits">
                <Suspense fallback={null}>
                  <Gate promise={gate}>
                    <Listbox.Status>Loading</Listbox.Status>
                  </Gate>
                </Suspense>
              </Listbox.List>
              <Listbox.Empty data-testid="empty">Nothing</Listbox.Empty>
            </Listbox.Root>
          );
        }
        const g = hydrationGate();
        await hydrateFromServer(<LateStatus gate={fulfilledPromise()} />, {
          client: <LateStatus gate={g.promise} />,
          inAct: true,
        });
        await flushTasks(2);
        expect(list()).toHaveAttribute("aria-busy", "true");
        expect(list()).not.toHaveAttribute("data-empty");
        expect(screen.queryByTestId("empty")).toBeNull();
        await act(async () => g.open());
        await flushTasks(2);
        // Hydrated: the Status registered, still loading.
        expect(list()).toHaveAttribute("aria-busy", "true");
      });

      it("a server Status fallback in a pending boundary: busy and no Empty until the options arrive", async () => {
        const g = hydrationGate();
        const silence = vi.spyOn(console, "error").mockImplementation(() => {});
        const container = document.createElement("div");
        container.innerHTML = renderToString(<Late gate={g.promise} />);
        silence.mockRestore();
        expect(container.querySelector('[role="none"]')?.textContent).toBe("Loading");
        document.body.append(container);
        const states = recordStates(container);
        // renderToString cannot wait: the boundary is rendered on the client (a recoverable
        // error), and suspends there again until the gate opens.
        let root!: ReturnType<typeof hydrateRoot>;
        await act(async () => {
          root = hydrateRoot(container, <Late gate={g.promise} />, {
            onRecoverableError: () => {},
          });
        });
        onCleanup(() => {
          act(() => root.unmount());
          container.remove();
        });
        await flushTasks(2);
        states.record();
        expect(list()).toHaveAttribute("aria-busy", "true");
        expect(screen.queryByTestId("empty")).toBeNull();
        await act(async () => g.open());
        await flushTasks(2);
        states.record();
        states.stop();
        expect(list()).not.toHaveAttribute("aria-busy");
        expect(opt("apple")).toBeInTheDocument();
        expect(states.seen.filter((x) => x.includes("empty") || x.includes("Empty"))).toEqual([]);
      });
    });

    it("hydrates without an error, and the keys work after hydration", async () => {
      const errors = vi.spyOn(console, "error");
      await hydrateFromServer(
        <Listbox.Root defaultValue="banana">
          <Listbox.Label>Fruits</Listbox.Label>
          <Listbox.List>
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      expect(errors).not.toHaveBeenCalled();
      const user = setupUser();
      await user.tab();
      expect(active()).toBe(opt("banana"));
      await user.keyboard("{ArrowDown}");
      expect(active()).toBe(opt("cherry"));
    });
  });

  describe("single selection (listbox.md 4)", () => {
    it("a click, Space or Enter on an option that is not selected dispatches it once", async () => {
      const action = vi.fn<SingleAction>();
      const user = setupUser();
      render(
        <Listbox.Root name="f" valueChangeAction={action}>
          <Listbox.List aria-label="Fruits">
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      await user.click(opt("banana"));
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toBe("banana");
      expect(hidden()).toEqual(["banana"]);
      await user.keyboard("{ArrowDown} ");
      expect(action.mock.calls[1]![0]).toBe("cherry");
      await user.keyboard("{ArrowDown}{Enter}");
      expect(action.mock.calls[2]![0]).toBe("date");
      expect(action).toHaveBeenCalledTimes(3);
      expect(selected()).toEqual(["date"]);
    });

    it("picking the selected option dispatches nothing (no clearing, decided #319)", async () => {
      const action = vi.fn();
      const user = setupUser();
      render(
        <Listbox.Root defaultValue="banana" valueChangeAction={action}>
          <Listbox.List aria-label="Fruits">
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      await user.click(opt("banana"));
      await user.keyboard(" {Enter}");
      expect(action).not.toHaveBeenCalled();
      expect(selected()).toEqual(["banana"]);
    });

    it("Shift is ignored: Shift+ArrowDown moves only; Ctrl+A is not handled", async () => {
      const action = vi.fn();
      const user = setupUser();
      render(
        <Listbox.Root valueChangeAction={action}>
          <Listbox.List aria-label="Fruits">
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      focusOption("apple");
      await user.keyboard("{Shift>}{ArrowDown}{ArrowDown}{/Shift}");
      expect(active()).toBe(opt("cherry"));
      expect(keyDown(opt("cherry"), { key: "a", ctrlKey: true })).toBe(false);
      expect(action).not.toHaveBeenCalled();
    });

    it("optimistic aria-selected and data-pending on the options and the List; a rejection rolls back and is reported", async () => {
      const d = deferred();
      const errors = errorProbe();
      const user = setupUser();
      render(
        <ErrorWatch probe={errors}>
          <Listbox.Root defaultValue="apple" valueChangeAction={() => d.promise}>
            <Listbox.List aria-label="Fruits">
              <Fruits />
            </Listbox.List>
          </Listbox.Root>
        </ErrorWatch>,
      );
      await user.click(opt("cherry"));
      expect(selected()).toEqual(["cherry"]);
      expectPending(list());
      expectPending(opt("cherry"));
      expectPending(opt("apple"));
      expectNotPending(opt("banana"));
      await act(async () => {
        d.reject(new Error("no"));
      });
      expectReported(errors, expect.objectContaining({ message: "no" }));
      expect(selected()).toEqual(["apple"]);
      expectNotPending(list());
    });

    it("details.reject(): the selection rolls back and focus stays", async () => {
      const user = setupUser();
      render(
        <Listbox.Root
          defaultValue="apple"
          valueChangeAction={async (_next, details) => {
            await Promise.resolve();
            details.reject();
          }}
        >
          <Listbox.List aria-label="Fruits">
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      await user.click(opt("cherry"));
      await flushTasks();
      expect(selected()).toEqual(["apple"]);
      expect(active()).toBe(opt("cherry"));
    });

    it("a controlled parent that does not adopt: the selection reverts, focus does not move", async () => {
      const user = setupUser();
      render(
        <Listbox.Root value="apple" valueChangeAction={async () => {}}>
          <Listbox.List aria-label="Fruits">
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      await user.click(opt("cherry"));
      await flushTasks();
      expect(selected()).toEqual(["apple"]);
      expect(active()).toBe(opt("cherry"));
    });
  });

  describe("multiple selection (collection.md 17.6)", () => {
    it("click, Space and Enter toggle with added / removed; next is in pick order", async () => {
      const action = vi.fn<MultiAction>();
      const user = setupUser();
      render(<Multi action={action} defaultValue={["cherry"]} />);
      await user.click(opt("elder"));
      expect(action.mock.calls[0]![0]).toEqual(["cherry", "elder"]);
      expect(action.mock.calls[0]![1].added).toEqual(["elder"]);
      await user.keyboard("{Home} ");
      expect(action.mock.calls[1]![0]).toEqual(["cherry", "elder", "apple"]);
      await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
      expect(action.mock.calls[2]![0]).toEqual(["elder", "apple"]);
      expect(action.mock.calls[2]![1].removed).toEqual(["cherry"]);
      expect(hidden()).toEqual(["elder", "apple"]);
    });

    it("two stacked toggles, the first refused with details.reject(): it rolls back, the second stays", async () => {
      const first = deferred<boolean>();
      const second = deferred<boolean>();
      const waits = [first, second];
      const user = setupUser();
      render(
        <Multi
          action={async (_next, details) => {
            const refuse = await waits.shift()!.promise;
            if (refuse) details.reject();
          }}
        />,
      );
      await user.click(opt("banana"));
      await user.click(opt("cherry"));
      expect(selected()).toEqual(["banana", "cherry"]);
      expectPending(opt("banana"));
      expectPending(opt("cherry"));
      await act(async () => {
        second.resolve(false);
      });
      await act(async () => {
        first.resolve(true);
      });
      await flushTasks();
      expect(selected()).toEqual(["cherry"]);
      expect(hidden()).toEqual(["cherry"]);
    });
  });

  describe("range gestures (collection.md 17.6 rule 5)", () => {
    it("Shift+ArrowDown x3 then Shift+ArrowUp: the range grows, then shrinks; the base stays", async () => {
      const action = vi.fn<MultiAction>();
      const user = setupUser();
      render(<Multi action={action} defaultValue={["elder"]} />);
      // A plain toggle sets the anchor (apple) and the base (elder, apple).
      await user.click(opt("apple"));
      await user.keyboard("{Shift>}{ArrowDown}{ArrowDown}{ArrowDown}{/Shift}");
      expect(active()).toBe(opt("date"));
      expect(selected()).toEqual(["apple", "banana", "cherry", "date", "elder"]);
      expect(action).toHaveBeenCalledTimes(4);
      expect(action.mock.calls[1]![1].added).toEqual(["banana"]);
      await user.keyboard("{Shift>}{ArrowUp}{/Shift}");
      expect(active()).toBe(opt("cherry"));
      expect(selected()).toEqual(["apple", "banana", "cherry", "elder"]);
      expect(action.mock.calls[4]![1]).toMatchObject({ added: [], removed: ["date"] });
      // Shift+Home: the range is apple alone; the base (elder) is kept.
      await user.keyboard("{Shift>}{Home}{/Shift}");
      expect(selected()).toEqual(["apple", "elder"]);
      expect(action.mock.calls[5]![1].removed).toEqual(["banana", "cherry"]);
    });

    it("Shift+click extends across a disabled option, which is skipped; focus moves to it", async () => {
      const action = vi.fn<MultiAction>();
      const user = setupUser();
      render(<Multi action={action} disabled={["cherry"]} />);
      await user.click(opt("banana"));
      await user.keyboard("{Shift>}");
      await user.click(opt("elder"));
      await user.keyboard("{/Shift}");
      expect(selected()).toEqual(["banana", "date", "elder"]);
      expect(action.mock.calls[1]![1].added).toEqual(["date", "elder"]);
      expect(active()).toBe(opt("elder"));
    });

    it("Shift+click with no anchor: the anchor is the option that had focus", async () => {
      const action = vi.fn<MultiAction>();
      const user = setupUser();
      render(<Multi action={action} />);
      focusOption("banana");
      await user.keyboard("{Shift>}");
      await user.click(opt("date"));
      await user.keyboard("{/Shift}");
      expect(selected()).toEqual(["banana", "cherry", "date"]);
    });

    it("Shift+Space ranges to the focused option; with no anchor it is the focused option", async () => {
      const user = setupUser();
      render(<Multi />);
      focusOption("date");
      await user.keyboard("{Shift>} {/Shift}");
      expect(selected()).toEqual(["date"]);
      await user.keyboard("{Shift>}{ArrowUp}{ArrowUp}{/Shift}");
      expect(selected()).toEqual(["banana", "cherry", "date"]);
    });

    it("the anchor is the option of the last plain toggle, not the focused one", async () => {
      const action = vi.fn<MultiAction>();
      const user = setupUser();
      render(<Multi action={action} />);
      await user.click(opt("banana"));
      // Plain moves leave the anchor where it is.
      await user.keyboard("{ArrowDown}{ArrowDown}");
      expect(active()).toBe(opt("date"));
      await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
      expect(action.mock.calls.at(-1)![1].added).toEqual(["cherry", "date", "elder"]);
      expect(selected()).toEqual(["banana", "cherry", "date", "elder"]);
    });

    it("the base is the selection right after the toggle: a deselecting toggle anchors an additive range", async () => {
      const user = setupUser();
      render(<Multi defaultValue={["apple", "banana", "cherry"]} />);
      // Deselect banana: anchor banana, base { apple, cherry }.
      await user.click(opt("banana"));
      await user.keyboard("{Shift>}{ArrowDown}{ArrowDown}{/Shift}");
      expect(selected()).toEqual(["apple", "banana", "cherry", "date"]);
      // Back to the anchor: date leaves the range; cherry stays (in the base).
      await user.keyboard("{Shift>}{ArrowUp}{ArrowUp}{/Shift}");
      expect(selected()).toEqual(["apple", "banana", "cherry"]);
    });

    it("a toggle renders the content of the changed option only (collection.md 17.8)", async () => {
      const rendered: string[] = [];
      const user = setupUser();
      render(
        <Listbox.Root selectionMode="multiple">
          <Listbox.List aria-label="Fruits">
            {ALL.map((f) => (
              <Listbox.Option key={f} value={f} data-testid={`opt-${f}`}>
                {() => {
                  rendered.push(f);
                  return f;
                }}
              </Listbox.Option>
            ))}
          </Listbox.List>
        </Listbox.Root>,
      );
      rendered.length = 0;
      await user.click(opt("banana"));
      expect(new Set(rendered)).toEqual(new Set(["banana"]));
    });

    it("a range that changes nothing dispatches nothing", async () => {
      const action = vi.fn<MultiAction>();
      const user = setupUser();
      render(<Multi action={action} defaultValue={["apple", "banana"]} />);
      focusOption("apple");
      await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
      expect(action).not.toHaveBeenCalled();
      expect(active()).toBe(opt("banana"));
    });

    it("the anchor's option unmounted: the next range starts from the focused option", async () => {
      const action = vi.fn<MultiAction>();
      const user = setupUser();
      const { rerender } = render(<Multi action={action} />);
      await user.click(opt("apple"));
      rerender(<Multi action={action} only={["banana", "cherry", "date", "elder"]} />);
      focusOption("cherry");
      await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
      // Anchor cherry, base the current selection (apple stays selected while unmounted).
      expect(action.mock.calls.at(-1)![1].added).toEqual(["cherry", "date"]);
      expect(action.mock.calls.at(-1)![0]).toEqual(["apple", "cherry", "date"]);
    });

    it("a Shift+press starts no text selection and focuses the option", () => {
      render(<Multi />);
      focusOption("apple");
      expect(fireEvent.mouseDown(opt("cherry"), { shiftKey: true, button: 0 })).toBe(false);
      expect(active()).toBe(opt("cherry"));
    });
  });

  describe("Ctrl+A / Meta+A (collection.md 17.6 rule 5)", () => {
    it("selects every enabled option in document order; all selected: deselects them", async () => {
      const action = vi.fn<MultiAction>();
      const user = setupUser();
      render(<Multi action={action} defaultValue={["date"]} disabled={["banana"]} />);
      focusOption("apple");
      await user.keyboard("{Control>}a{/Control}");
      expect(action.mock.calls[0]![1].added).toEqual(["apple", "cherry", "elder"]);
      expect(selected()).toEqual(["apple", "cherry", "date", "elder"]);
      await user.keyboard("{Meta>}a{/Meta}");
      expect(action.mock.calls[1]![1].removed).toEqual(["date", "apple", "cherry", "elder"]);
      expect(selected()).toEqual([]);
    });

    it("a disabled selected option stays selected", async () => {
      const user = setupUser();
      render(<Multi defaultValue={["banana"]} disabled={["banana"]} />);
      focusOption("apple");
      await user.keyboard("{Control>}a{/Control}");
      expect(selected()).toEqual(["apple", "banana", "cherry", "date", "elder"]);
      await user.keyboard("{Control>}a{/Control}");
      expect(selected()).toEqual(["banana"]);
    });
  });

  describe("keys (listbox.md 5, conventions 3.10)", () => {
    it("arrows, Home, End; no wrap by default; a disabled option is reached and never picked", async () => {
      const user = setupUser();
      render(<Multi disabled={["banana"]} />);
      focusOption("apple");
      await user.keyboard("{ArrowUp}");
      expect(active()).toBe(opt("apple"));
      await user.keyboard("{ArrowDown}");
      expect(active()).toBe(opt("banana"));
      await user.keyboard(" ");
      expect(selected()).toEqual([]);
      await user.keyboard("{End}");
      expect(active()).toBe(opt("elder"));
      await user.keyboard("{ArrowDown}");
      expect(active()).toBe(opt("elder"));
      await user.keyboard("{Home}");
      expect(active()).toBe(opt("apple"));
    });

    it("loop wraps at both ends", async () => {
      const user = setupUser();
      render(<Multi loop />);
      focusOption("elder");
      await user.keyboard("{ArrowDown}");
      expect(active()).toBe(opt("apple"));
      await user.keyboard("{ArrowUp}");
      expect(active()).toBe(opt("elder"));
    });

    it("PageDown / PageUp move ten options, clamped", async () => {
      const user = setupUser();
      const many = Array.from({ length: 25 }, (_, i) => `o${i}`);
      render(
        <Listbox.Root>
          <Listbox.List aria-label="Many">
            {many.map((v) => (
              <Listbox.Option key={v} value={v} data-testid={`opt-${v}`}>
                {v}
              </Listbox.Option>
            ))}
          </Listbox.List>
        </Listbox.Root>,
      );
      focusOption("o0");
      await user.keyboard("{PageDown}");
      expect(active()).toBe(opt("o10"));
      await user.keyboard("{PageDown}{PageDown}");
      expect(active()).toBe(opt("o24"));
      await user.keyboard("{PageUp}");
      expect(active()).toBe(opt("o14"));
      await user.keyboard("{PageUp}{PageUp}");
      expect(active()).toBe(opt("o0"));
    });

    it("horizontal: Left / Right, mirrored under rtl; Up / Down are not handled", async () => {
      const user = setupUser();
      const ui = (rtl: boolean) => (
        <Listbox.Root orientation="horizontal">
          <Listbox.List aria-label="Fruits" style={rtl ? { direction: "rtl" } : undefined}>
            <Fruits />
          </Listbox.List>
        </Listbox.Root>
      );
      const { rerender } = render(ui(false));
      expect(list()).toHaveAttribute("aria-orientation", "horizontal");
      expect(list()).toHaveAttribute("data-orientation", "horizontal");
      focusOption("banana");
      await user.keyboard("{ArrowRight}");
      expect(active()).toBe(opt("cherry"));
      expect(keyDown(opt("cherry"), { key: "ArrowDown" })).toBe(false);
      expect(active()).toBe(opt("cherry"));
      rerender(ui(true));
      await user.keyboard("{ArrowRight}");
      expect(active()).toBe(opt("banana"));
      await user.keyboard("{ArrowLeft}");
      expect(active()).toBe(opt("cherry"));
    });

    it("a key with Alt, Ctrl or Meta is left alone; Escape is not handled", () => {
      render(<Multi />);
      focusOption("banana");
      for (const init of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
        expect(keyDown(opt("banana"), { key: "ArrowDown", ...init })).toBe(false);
        expect(active()).toBe(opt("banana"));
      }
      expect(keyDown(opt("banana"), { key: "Escape" })).toBe(false);
    });

    it("a consumer's preventDefault() on an Option opts the key out", async () => {
      const action = vi.fn();
      const user = setupUser();
      render(
        <Listbox.Root selectionMode="multiple" valueChangeAction={action}>
          <Listbox.List aria-label="Letters">
            <Listbox.Option
              value="a"
              data-testid="opt-a"
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === " ") e.preventDefault();
              }}
            >
              A
            </Listbox.Option>
            <Listbox.Option value="b">B</Listbox.Option>
          </Listbox.List>
        </Listbox.Root>,
      );
      focusOption("a");
      await user.keyboard("{ArrowDown} ");
      expect(active()).toBe(opt("a"));
      expect(action).not.toHaveBeenCalled();
    });

    it("Enter does not submit an enclosing form", async () => {
      const onSubmit = vi.fn((e: { preventDefault(): void }) => e.preventDefault());
      const user = setupUser();
      render(
        <form onSubmit={onSubmit}>
          <Multi />
          <button type="submit">Save</button>
        </form>,
      );
      focusOption("apple");
      await user.keyboard("{Enter}");
      expect(onSubmit).not.toHaveBeenCalled();
      expect(selected()).toEqual(["apple"]);
    });

    it("an IME composition key is left alone", () => {
      render(<Multi />);
      focusOption("apple");
      expect(keyDown(opt("apple"), { key: "ArrowDown", isComposing: true })).toBe(false);
      expect(active()).toBe(opt("apple"));
    });
  });

  describe("typeahead (collection.md 17.7)", () => {
    it("a prefix moves focus without selecting; a repeated letter cycles", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        const action = vi.fn();
        const user = setupUser();
        render(
          <Listbox.Root selectionMode="multiple" valueChangeAction={action}>
            <Listbox.List aria-label="Words">
              {["bat", "ball", "cat", "bee"].map((v) => (
                <Listbox.Option key={v} value={v} data-testid={`opt-${v}`}>
                  {v}
                </Listbox.Option>
              ))}
            </Listbox.List>
          </Listbox.Root>,
        );
        focusOption("cat");
        await user.keyboard("b");
        expect(active()).toBe(opt("bee"));
        await user.keyboard("b");
        expect(active()).toBe(opt("bat"));
        await user.keyboard("b");
        expect(active()).toBe(opt("ball"));
        vi.setSystemTime(Date.now() + TYPEAHEAD_RESET_MS + 1);
        await user.keyboard("bat");
        expect(active()).toBe(opt("bat"));
        expect(action).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it("Space inside a live buffer is a character; `label` wins over the text", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        const action = vi.fn();
        const user = setupUser();
        render(
          <Listbox.Root selectionMode="multiple" valueChangeAction={action}>
            <Listbox.List aria-label="Places">
              <Listbox.Option value="ny" data-testid="opt-ny" label="New York">
                NY
              </Listbox.Option>
              <Listbox.Option value="nz" data-testid="opt-nz" label="New Zealand">
                NZ
              </Listbox.Option>
            </Listbox.List>
          </Listbox.Root>,
        );
        focusOption("ny");
        await user.keyboard("new z");
        expect(active()).toBe(opt("nz"));
        expect(action).not.toHaveBeenCalled();
        vi.setSystemTime(Date.now() + TYPEAHEAD_RESET_MS + 1);
        await user.keyboard(" ");
        expect(action).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe("real focus (collection.md 17.4)", () => {
    it("focus on the List goes to the last-focused option, else the first selected in document order", async () => {
      const user = setupUser();
      render(
        <>
          <Multi defaultValue={["date", "banana"]} />
          <button type="button">After</button>
        </>,
      );
      await user.tab();
      expect(active()).toBe(opt("banana"));
      await user.keyboard("{ArrowDown}");
      await user.tab();
      expect(active()).toBe(screen.getByText("After"));
      await user.tab({ shift: true });
      expect(active()).toBe(opt("cherry"));
    });

    it("single: the selected option", async () => {
      const user = setupUser();
      render(
        <Listbox.Root defaultValue="cherry">
          <Listbox.List aria-label="Fruits">
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      await user.tab();
      expect(active()).toBe(opt("cherry"));
    });

    it("with nothing selected: the first enabled option, else the first", async () => {
      const user = setupUser();
      const { unmount } = render(<Multi disabled={["apple"]} />);
      await user.tab();
      expect(active()).toBe(opt("banana"));
      unmount();
      render(<Multi disabled={ALL} />);
      await user.tab();
      expect(active()).toBe(opt("apple"));
    });

    it("the List's tabindex is -1 while an option has focus and 0 after", async () => {
      const user = setupUser();
      render(
        <>
          <Multi />
          <button type="button">After</button>
        </>,
      );
      expect(list()).toHaveAttribute("tabindex", "0");
      await user.tab();
      expect(active()).toBe(opt("apple"));
      expect(list()).toHaveAttribute("tabindex", "-1");
      await user.tab();
      expect(active()).toBe(screen.getByText("After"));
      expect(list()).toHaveAttribute("tabindex", "0");
    });

    it("an empty List keeps focus and hands it on when the options register", async () => {
      const suspender = createSuspender();
      const user = setupUser();
      // An awaited act: React schedules no retry for a suspension inside a sync one.
      await act(async () => {
        render(
          <Listbox.Root defaultValue="cherry">
            <Listbox.List aria-label="Fruits">
              <Suspense fallback={<Listbox.Status>Loading</Listbox.Status>}>
                <suspender.Suspender value="fruits" />
                <Fruits />
              </Suspense>
            </Listbox.List>
          </Listbox.Root>,
        );
      });
      expect(list()).toHaveAttribute("aria-busy", "true");
      await user.tab();
      expect(active()).toBe(list());
      await act(async () => suspender.resolve("fruits", ""));
      await flushTasks(2);
      expect(list()).not.toHaveAttribute("aria-busy");
      expect(active()).toBe(opt("cherry"));
    });

    it("an option registering while focus is elsewhere moves nothing", async () => {
      const user = setupUser();
      const ui = (only: readonly string[]) => (
        <>
          <button type="button">Before</button>
          <Multi only={only} />
        </>
      );
      const { rerender } = render(ui(["apple"]));
      await user.click(screen.getByText("Before"));
      rerender(ui(["apple", "banana"]));
      expect(active()).toBe(screen.getByText("Before"));
    });

    it("a press on the Label focuses the List, which hands focus on", async () => {
      const user = setupUser();
      render(<Multi defaultValue={["cherry"]} />);
      await user.click(screen.getByText("Fruits"));
      expect(active()).toBe(opt("cherry"));
    });
  });

  describe("focus repair on removal (collection.md 17.5)", () => {
    function Removable({ items }: { items: readonly string[] }): ReactNode {
      return (
        <Listbox.Root selectionMode="multiple">
          <Listbox.List aria-label="Fruits">
            <Fruits only={items} />
          </Listbox.List>
        </Listbox.Root>
      );
    }

    it("the focused option removed: next, else previous, else the List", () => {
      const { rerender } = render(<Removable items={ALL} />);
      focusOption("cherry");
      rerender(<Removable items={ALL.filter((v) => v !== "cherry")} />);
      expect(active()).toBe(opt("date"));
      focusOption("elder");
      rerender(<Removable items={["apple", "banana", "date"]} />);
      expect(active()).toBe(opt("date"));
      rerender(<Removable items={[]} />);
      expect(active()).toBe(list());
    });

    it("several removed in one commit: the nearest survivor", () => {
      const { rerender } = render(<Removable items={ALL} />);
      focusOption("banana");
      rerender(<Removable items={["apple", "elder"]} />);
      expect(active()).toBe(opt("elder"));
      rerender(<Removable items={["apple"]} />);
      expect(active()).toBe(opt("apple"));
    });

    function Many({ ids }: { ids: readonly string[] }): ReactNode {
      return (
        <Listbox.Root selectionMode="multiple">
          <Listbox.List aria-label="Many">
            {ids.map((id) => (
              <Listbox.Option key={id} value={id} data-testid={`opt-${id}`}>
                {id}
              </Listbox.Option>
            ))}
          </Listbox.List>
        </Listbox.Root>
      );
    }
    const range = (prefix: string, from: number, to: number) =>
      Array.from({ length: to - from }, (_, i) => `${prefix}${from + i}`);

    it("removing the focused option and the 400 after it moves focus once, to the survivor before them", () => {
      const { rerender } = render(<Many ids={range("o", 0, 500)} />);
      focusOption("o99");
      const ins: EventTarget[] = [];
      const onIn = (e: FocusEvent) => ins.push(e.target!);
      document.addEventListener("focusin", onIn);
      try {
        rerender(<Many ids={range("o", 0, 99)} />);
      } finally {
        document.removeEventListener("focusin", onIn);
      }
      expect(active()).toBe(opt("o98"));
      expect(ins).toEqual([list(), opt("o98")]);
    });

    it("a keyed replacement of 400 options with focus on the first: one move, then the entry option", () => {
      const { rerender } = render(<Many ids={range("a", 0, 400)} />);
      focusOption("a0");
      const ins: EventTarget[] = [];
      const onIn = (e: FocusEvent) => ins.push(e.target!);
      document.addEventListener("focusin", onIn);
      try {
        rerender(<Many ids={range("b", 0, 400)} />);
      } finally {
        document.removeEventListener("focusin", onIn);
      }
      expect(active()).toBe(opt("b0"));
      expect(ins).toEqual([list(), opt("b0")]);
    });

    it("a new value on the focused element keeps focus there", () => {
      function Renamed({ value }: { value: string }): ReactNode {
        return (
          <Listbox.Root>
            <Listbox.List aria-label="Fruits">
              <Listbox.Option key="same" value={value} data-testid="renamed">
                Same element
              </Listbox.Option>
              <Listbox.Option value="other">Other</Listbox.Option>
            </Listbox.List>
          </Listbox.Root>
        );
      }
      const { rerender } = render(<Renamed value="x" />);
      act(() => screen.getByTestId("renamed").focus());
      const element = screen.getByTestId("renamed");
      rerender(<Renamed value="y" />);
      expect(screen.getByTestId("renamed")).toBe(element);
      expect(element.id).toContain("-option-y");
      expect(active()).toBe(element);
    });

    it("no focusout towards <body> is dispatched by the removal", () => {
      const { rerender } = render(<Removable items={ALL} />);
      focusOption("cherry");
      const outs: (EventTarget | null)[] = [];
      const onOut = (e: FocusEvent) => outs.push(e.relatedTarget);
      document.addEventListener("focusout", onOut);
      try {
        rerender(<Removable items={ALL.filter((v) => v !== "cherry")} />);
      } finally {
        document.removeEventListener("focusout", onOut);
      }
      // Through the List (focus leaves the option before it leaves the DOM), then to date.
      expect(outs).toEqual([list(), opt("date")]);
    });

    it("a changed label or disabled of the focused option is not a removal", () => {
      const ui = (label: string, disabled: boolean) => (
        <Listbox.Root>
          <Listbox.List aria-label="Letters">
            <Listbox.Option value="a" data-testid="opt-a" label={label} disabled={disabled}>
              A
            </Listbox.Option>
            <Listbox.Option value="b">B</Listbox.Option>
          </Listbox.List>
        </Listbox.Root>
      );
      const { rerender } = render(ui("x", false));
      focusOption("a");
      rerender(ui("y", true));
      expect(active()).toBe(opt("a"));
    });

    it("an option that comes back (a rolled-back optimistic removal) does not take focus", async () => {
      const d = deferred<boolean>();
      function OptimisticList(): ReactNode {
        const [items, setItems] = useState<readonly string[]>(ALL);
        const [shown, removeOptimistic] = useOptimistic(items, (prev, v: string) =>
          prev.filter((x) => x !== v),
        );
        return (
          <>
            <button
              type="button"
              onClick={() =>
                startTransition(async () => {
                  removeOptimistic("cherry");
                  if (await d.promise) setItems((prev) => prev.filter((x) => x !== "cherry"));
                })
              }
            >
              Remove
            </button>
            <Listbox.Root selectionMode="multiple">
              <Listbox.List aria-label="Fruits">
                <Fruits only={shown} />
              </Listbox.List>
            </Listbox.Root>
          </>
        );
      }
      render(<OptimisticList />);
      focusOption("cherry");
      act(() => {
        screen.getByText("Remove").click();
      });
      expect(screen.queryByTestId("opt-cherry")).toBeNull();
      expect(active()).toBe(opt("date"));
      await act(async () => {
        d.resolve(false);
      });
      expect(opt("cherry")).toBeInTheDocument();
      expect(active()).toBe(opt("date"));
    });
  });

  describe("loading and Empty (collection.md 17.8)", () => {
    it("Status marks the List loading and hides Empty; Empty shows with no options", async () => {
      const suspender = createSuspender();
      await act(async () => {
        render(
          <Listbox.Root>
            <Listbox.List aria-label="Fruits">
              <Suspense fallback={<Listbox.Status data-testid="status">Loading</Listbox.Status>}>
                <suspender.Suspender value="none" />
              </Suspense>
            </Listbox.List>
            <Listbox.Empty data-testid="empty">Nothing</Listbox.Empty>
          </Listbox.Root>,
        );
      });
      expect(screen.getByTestId("status")).toHaveAttribute("role", "none");
      expect(list()).toHaveAttribute("aria-busy", "true");
      expect(list()).not.toHaveAttribute("data-empty");
      expect(screen.queryByTestId("empty")).toBeNull();
      await act(async () => suspender.resolve("none", ""));
      await flushTasks(2);
      expect(list()).not.toHaveAttribute("aria-busy");
      expect(list()).toHaveAttribute("data-empty", "");
      expect(screen.getByTestId("empty")).toHaveTextContent("Nothing");
    });

    it("a client mount scans no server content: a consumer's role=none element does not hold Empty back", () => {
      render(
        <Listbox.Root>
          <Listbox.List aria-label="Fruits">
            <div role="none" data-testid="note">
              Nothing matches yet
            </div>
          </Listbox.List>
          <Listbox.Empty data-testid="empty">Nothing</Listbox.Empty>
        </Listbox.Root>,
      );
      expect(screen.getByTestId("note")).toBeInTheDocument();
      expect(list()).not.toHaveAttribute("aria-busy");
      expect(list()).toHaveAttribute("data-empty", "");
      expect(screen.getByTestId("empty")).toBeInTheDocument();
    });
  });

  describe("Empty, onFocus, Shift+press", () => {
    it("while Empty renders, the List is described by it (token-merged)", async () => {
      function Toggle({ items }: { items: readonly string[] }): ReactNode {
        return (
          <Listbox.Root>
            <Listbox.List aria-label="Fruits" aria-describedby="mine">
              <Fruits only={items} />
            </Listbox.List>
            <Listbox.Empty data-testid="empty">Nothing</Listbox.Empty>
            <p id="mine">Mine</p>
          </Listbox.Root>
        );
      }
      const { rerender } = render(<Toggle items={[]} />);
      const empty = screen.getByTestId("empty");
      expect(list().getAttribute("aria-describedby")!.split(" ").sort()).toEqual(
        ["mine", empty.id].sort(),
      );
      rerender(<Toggle items={["apple"]} />);
      expect(list()).toHaveAttribute("aria-describedby", "mine");
    });

    it("the List's onFocus is the consumer's and runs on the hand-over", async () => {
      const onFocus = vi.fn();
      const user = setupUser();
      render(
        <Listbox.Root>
          <Listbox.List aria-label="Fruits" onFocus={onFocus}>
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      await user.tab();
      expect(active()).toBe(opt("apple"));
      expect(onFocus).toHaveBeenCalled();
    });

    it("single mode: a Shift+press starts no text selection (mousedown cancelled)", () => {
      render(
        <Listbox.Root>
          <Listbox.List aria-label="Fruits">
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      const event = new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        shiftKey: true,
        button: 0,
      });
      act(() => {
        opt("cherry").dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBe(true);
      expect(active()).toBe(opt("cherry"));
    });
  });

  describe("forms (listbox.md 7)", () => {
    it("without name and required, the reset target is the List itself: its form's reset dispatches", async () => {
      const action = vi.fn<MultiAction>();
      const user = setupUser();
      render(
        <form data-testid="form">
          <Multi action={action} defaultValue={["banana"]} unnamed />
        </form>,
      );
      expect(document.querySelectorAll('input[type="hidden"]')).toHaveLength(0);
      await user.click(opt("cherry"));
      action.mockClear();
      await act(async () => (screen.getByTestId("form") as HTMLFormElement).reset());
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toEqual(["banana"]);
      expect(action.mock.calls[0]![1].reason).toBe("platform");
      expect(selected()).toEqual(["banana"]);
    });

    it("multiple: one hidden input per value in value order; a nameless one while empty", async () => {
      const user = setupUser();
      render(<Multi />);
      expect(hidden()).toEqual([]);
      expect(document.querySelectorAll('input[type="hidden"]')).toHaveLength(1);
      await user.click(opt("cherry"));
      await user.click(opt("apple"));
      expect(hidden()).toEqual(["cherry", "apple"]);
    });

    it.each(["uncontrolled", "controlled"] as const)(
      "single: a form reset dispatches the reset target with reason platform (%s)",
      async (mode) => {
        const action = vi.fn<SingleAction>();
        function Harness(): ReactNode {
          const [value, setValue] = useState<string | null>("banana");
          return (
            <form data-testid="form">
              {mode === "controlled" ? (
                <Listbox.Root
                  name="f"
                  value={value}
                  valueChangeAction={(next, details) => {
                    action(next, details);
                    setValue(next);
                  }}
                >
                  <Listbox.List aria-label="Fruits">
                    <Fruits />
                  </Listbox.List>
                </Listbox.Root>
              ) : (
                <Listbox.Root name="f" defaultValue="banana" valueChangeAction={action}>
                  <Listbox.List aria-label="Fruits">
                    <Fruits />
                  </Listbox.List>
                </Listbox.Root>
              )}
            </form>
          );
        }
        const user = setupUser();
        render(<Harness />);
        await user.click(opt("date"));
        expect(hidden()).toEqual(["date"]);
        await act(async () => {
          (screen.getByTestId("form") as HTMLFormElement).reset();
        });
        await flushTasks();
        expect(action.mock.calls.at(-1)![0]).toBe("banana");
        expect(action.mock.calls.at(-1)![1].reason).toBe("platform");
        expect(hidden()).toEqual(["banana"]);
      },
    );

    it.each(["uncontrolled", "controlled"] as const)(
      "multiple: a form reset dispatches the whole target (%s)",
      async (mode) => {
        const action = vi.fn<MultiAction>();
        function Harness(): ReactNode {
          const [value, setValue] = useState<readonly string[]>(["banana"]);
          return (
            <form data-testid="form">
              {mode === "controlled" ? (
                <Listbox.Root
                  selectionMode="multiple"
                  value={value}
                  valueChangeAction={(next, details) => {
                    action(next, details);
                    setValue(next);
                  }}
                >
                  <Listbox.List aria-label="Fruits">
                    <Fruits />
                  </Listbox.List>
                </Listbox.Root>
              ) : (
                <Listbox.Root
                  selectionMode="multiple"
                  defaultValue={["banana"]}
                  valueChangeAction={action}
                >
                  <Listbox.List aria-label="Fruits">
                    <Fruits />
                  </Listbox.List>
                </Listbox.Root>
              )}
            </form>
          );
        }
        const user = setupUser();
        render(<Harness />);
        await user.click(opt("date"));
        await user.click(opt("banana"));
        expect(selected()).toEqual(["date"]);
        await act(async () => {
          (screen.getByTestId("form") as HTMLFormElement).reset();
        });
        await flushTasks();
        const last = action.mock.calls.at(-1)!;
        expect(last[0]).toEqual(["banana"]);
        expect(last[1]).toMatchObject({ reason: "platform", added: ["banana"], removed: ["date"] });
        expect(selected()).toEqual(["banana"]);
      },
    );

    it("required: the validity element after the List is required only while nothing is selected", async () => {
      const user = setupUser();
      render(
        <Listbox.Root selectionMode="multiple" required>
          <Listbox.List aria-label="Fruits">
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      const validity = document.querySelector("select")!;
      expect(validity).toHaveAttribute("aria-hidden", "true");
      expect(validity).toHaveAttribute("tabindex", "-1");
      expect(validity).toBeRequired();
      expect(list()).toHaveAttribute("aria-required", "true");
      expect(list()).toHaveAttribute("data-required", "");
      expect(list().nextElementSibling).toBe(validity);
      await user.click(opt("apple"));
      expect(validity).not.toBeRequired();
    });

    it("details.valid follows required", async () => {
      const action = vi.fn<MultiAction>();
      const user = setupUser();
      render(
        <Listbox.Root
          selectionMode="multiple"
          required
          defaultValue={["apple"]}
          valueChangeAction={action}
        >
          <Listbox.List aria-label="Fruits">
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      await user.click(opt("apple"));
      expect(action.mock.calls[0]![1].valid).toBe(false);
      await user.click(opt("banana"));
      expect(action.mock.calls[1]![1].valid).toBe(true);
    });

    it("disabled: not submitted, keys move, nothing dispatches; aria-disabled on the List", async () => {
      const action = vi.fn();
      const user = setupUser();
      render(
        <Listbox.Root
          selectionMode="multiple"
          name="f"
          disabled
          defaultValue={["apple"]}
          valueChangeAction={action}
        >
          <Listbox.Label data-testid="label">Fruits</Listbox.Label>
          <Listbox.List>
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      expect(list()).toHaveAttribute("aria-disabled", "true");
      expect(list()).toHaveAttribute("data-disabled", "");
      expect(list()).toHaveAttribute("tabindex", "0");
      expect(screen.getByTestId("label")).toHaveAttribute("data-disabled", "");
      expect(opt("banana")).toHaveAttribute("data-disabled", "");
      expect(document.querySelector('input[type="hidden"]')).toBeDisabled();
      await user.tab();
      expect(active()).toBe(opt("apple"));
      await user.keyboard("{ArrowDown} {Enter}{Control>}a{/Control}");
      expect(active()).toBe(opt("banana"));
      await user.click(opt("cherry"));
      expect(action).not.toHaveBeenCalled();
      expect(selected()).toEqual(["apple"]);
    });

    it("readOnly: aria-readonly, focus and moves work, nothing dispatches, the value posts", async () => {
      const action = vi.fn();
      const user = setupUser();
      render(
        <Listbox.Root name="f" readOnly required defaultValue="apple" valueChangeAction={action}>
          <Listbox.List aria-label="Fruits">
            <Fruits />
          </Listbox.List>
        </Listbox.Root>,
      );
      expect(list()).toHaveAttribute("aria-readonly", "true");
      expect(list()).toHaveAttribute("data-readonly", "");
      expect(document.querySelector("select")).not.toBeRequired();
      await user.tab();
      await user.keyboard("{ArrowDown} ");
      expect(active()).toBe(opt("banana"));
      await user.click(opt("cherry"));
      expect(action).not.toHaveBeenCalled();
      expect(hidden()).toEqual(["apple"]);
      expect(document.querySelector('input[type="hidden"]')).not.toBeDisabled();
    });
  });

  describe("Field (listbox.md 7)", () => {
    it("the List is the Field's control: labelled, described, name from the Field", async () => {
      const user = setupUser();
      render(
        <Field.Root name="fruits" required>
          <Field.Label data-testid="field-label">Fruits</Field.Label>
          <Listbox.Root selectionMode="multiple">
            <Listbox.List>
              <Fruits />
            </Listbox.List>
          </Listbox.Root>
          <Field.Description>Pick some.</Field.Description>
        </Field.Root>,
      );
      const label = screen.getByTestId("field-label");
      expect(label).not.toHaveAttribute("for");
      expect(list()).toHaveAccessibleName("Fruits");
      expect(list()).toHaveAccessibleDescription("Pick some.");
      expect(list()).toHaveAttribute("aria-invalid", "false");
      expect(list()).toHaveAttribute("aria-required", "true");
      await user.click(opt("banana"));
      expect(hidden("fruits")).toEqual(["banana"]);
      act(() => (active() as HTMLElement).blur());
      await user.click(label);
      expect(active()).toBe(opt("banana"));
    });

    it("a submit with nothing selected shows Field.Error and focuses the List, which hands on", async () => {
      const onSubmit = vi.fn((e: Event) => e.preventDefault());
      render(
        <form data-testid="form" onSubmit={(e) => onSubmit(e.nativeEvent)}>
          <Field.Root name="fruits">
            <Field.Label>Fruits</Field.Label>
            <Listbox.Root selectionMode="multiple" required>
              <Listbox.List>
                <Fruits />
              </Listbox.List>
            </Listbox.Root>
            <Field.Error data-testid="error" />
          </Field.Root>
          <button type="submit">Save</button>
        </form>,
      );
      await act(async () => {
        (screen.getByTestId("form") as HTMLFormElement).requestSubmit();
      });
      await flushTasks(2);
      expect(onSubmit).not.toHaveBeenCalled();
      expect(screen.getByTestId("error")).toBeInTheDocument();
      expect(list()).toHaveAttribute("aria-invalid", "true");
      expect(list()).toHaveAttribute("data-invalid", "");
      expect(active()).toBe(opt("apple"));
    });

    it("the form's edits and reset reach the Field through the List (its nearest <form>)", async () => {
      const validate = vi.fn((_value: unknown, formData: FormData) =>
        formData.get("note") === "bad" ? "The note says bad." : null,
      );
      const user = setupUser();
      render(
        <form data-testid="form" onSubmit={(e) => e.preventDefault()}>
          <Field.Root name="fruits" required validate={validate}>
            <Field.Label>Fruits</Field.Label>
            <Listbox.Root selectionMode="multiple" defaultValue={["apple"]}>
              <Listbox.List>
                <Fruits />
              </Listbox.List>
            </Listbox.Root>
            <Field.Error data-testid="error" />
          </Field.Root>
          <input name="note" aria-label="Note" />
        </form>,
      );
      const form = screen.getByTestId("form") as HTMLFormElement;
      await user.type(screen.getByLabelText("Note"), "bad");
      await act(async () => form.requestSubmit());
      await flushTasks(2);
      expect(screen.getByTestId("error")).toHaveTextContent("The note says bad.");
      // An edit elsewhere in the form re-runs the rule over the form data.
      await user.type(screen.getByLabelText("Note"), "!");
      await flushTasks(2);
      expect(screen.queryByTestId("error")).toBeNull();
      await user.clear(screen.getByLabelText("Note"));
      await user.type(screen.getByLabelText("Note"), "bad");
      await act(async () => form.requestSubmit());
      await flushTasks(2);
      expect(screen.getByTestId("error")).toBeInTheDocument();
      // The reset hides the shown error (the note is empty again).
      await act(async () => form.reset());
      await flushTasks(2);
      expect(screen.queryByTestId("error")).toBeNull();
    });

    it("disabled and readOnly default from the Field", () => {
      render(
        <Field.Root name="fruits" disabled readOnly>
          <Field.Label>Fruits</Field.Label>
          <Listbox.Root>
            <Listbox.List>
              <Fruits />
            </Listbox.List>
          </Listbox.Root>
        </Field.Root>,
      );
      expect(list()).toHaveAttribute("aria-disabled", "true");
      expect(list()).toHaveAttribute("aria-readonly", "true");
    });
  });

  describe("state, function props and groups", () => {
    it("Option state: selected, pending, disabled; the Root's children function", async () => {
      const d = deferred();
      const user = setupUser();
      render(
        <Listbox.Root selectionMode="multiple" valueChangeAction={() => d.promise}>
          {({ value, pending }) => (
            <>
              <output data-testid="out">{`${value.join(",")}|${pending}`}</output>
              <Listbox.List aria-label="Letters">
                <Listbox.Option
                  value="a"
                  data-testid="opt-a"
                  className={(s) => `${s.selected}-${s.pending}-${s.disabled}`}
                >
                  A
                </Listbox.Option>
              </Listbox.List>
            </>
          )}
        </Listbox.Root>,
      );
      await user.click(opt("a"));
      expect(screen.getByTestId("out")).toHaveTextContent("a|true");
      expect(opt("a")).toHaveClass("true-true-false");
      await act(async () => {
        d.resolve();
      });
      expect(opt("a")).toHaveClass("true-false-false");
    });

    it("Group: role group named while a GroupLabel is mounted", () => {
      render(
        <Listbox.Root>
          <Listbox.List aria-label="Food">
            <Listbox.Group data-testid="group">
              <Listbox.GroupLabel>Fruit</Listbox.GroupLabel>
              <Listbox.Option value="a">Apple</Listbox.Option>
            </Listbox.Group>
          </Listbox.List>
        </Listbox.Root>,
      );
      expect(screen.getByTestId("group")).toHaveAttribute("role", "group");
      expect(screen.getByTestId("group")).toHaveAccessibleName("Fruit");
    });
  });

  describe("dev warnings", () => {
    const messages = (spy: ReturnType<typeof silenceErrors>) =>
      spy.mock.calls.map((c) => String(c[0]));

    it("a duplicate value", () => {
      const errors = silenceErrors();
      render(
        <Listbox.Root>
          <Listbox.List aria-label="Dup">
            <Listbox.Option value="a">A</Listbox.Option>
            <Listbox.Option value="a">A again</Listbox.Option>
          </Listbox.List>
        </Listbox.Root>,
      );
      expect(messages(errors).some((m) => m.includes("two items have the value"))).toBe(true);
    });

    it("an Empty inside the List", () => {
      const errors = silenceErrors();
      render(
        <Listbox.Root>
          <Listbox.List aria-label="Fruits">
            <Listbox.Empty>Nothing</Listbox.Empty>
          </Listbox.List>
        </Listbox.Root>,
      );
      expect(messages(errors).some((m) => m.startsWith("Listbox.Empty: rendered inside"))).toBe(
        true,
      );
    });

    it("an Option outside a List", () => {
      const errors = silenceErrors();
      render(
        <Listbox.Root>
          <Listbox.Option value="a">A</Listbox.Option>
        </Listbox.Root>,
      );
      expect(messages(errors).some((m) => m.startsWith("Listbox.Option: rendered outside"))).toBe(
        true,
      );
    });

    it("a List without an accessible name", async () => {
      const errors = silenceErrors();
      render(
        <Listbox.Root>
          <Listbox.List>
            <Listbox.Option value="a">A</Listbox.Option>
          </Listbox.List>
        </Listbox.Root>,
      );
      await act(async () => {});
      expect(messages(errors).some((m) => m.startsWith("Listbox.List: the listbox has no"))).toBe(
        true,
      );
    });

    it("`selectionMode` changed after mount: warned, the mount-time mode stays", () => {
      const errors = silenceErrors();
      const { rerender } = render(
        <Listbox.Root>
          <Listbox.List aria-label="A" />
        </Listbox.Root>,
      );
      rerender(
        <Listbox.Root selectionMode="multiple">
          <Listbox.List aria-label="A" />
        </Listbox.Root>,
      );
      expect(
        messages(errors).some((m) => m.startsWith("Listbox.Root: `selectionMode` changed")),
      ).toBe(true);
      expect(list()).not.toHaveAttribute("aria-multiselectable");
    });
  });
});

// Conventions 3.1, listbox.md 3: `multiple` is the deprecated alias of `selectionMode="multiple"`,
// read once at mount; `selectionMode` wins; any `multiple` prop warns once per Root.
describe("deprecated `multiple` alias", () => {
  const DEPRECATED = 'Listbox.Root: "multiple" is deprecated. Use selectionMode="multiple".';
  const deprecations = (spy: ReturnType<typeof silenceWarnings>) =>
    spy.mock.calls.filter((c) => String(c[0]) === DEPRECATED).length;
  const listEl = () => screen.getByRole("listbox");
  const options = (
    <>
      <Listbox.Option value="apple">Apple</Listbox.Option>
      <Listbox.Option value="banana">Banana</Listbox.Option>
    </>
  );

  it("`multiple` alone is multiple mode and warns once per Root", async () => {
    const warnings = silenceWarnings();
    const action = vi.fn();
    const user = setupUser();
    const ui = (label: string) => (
      <Listbox.Root multiple defaultValue={["apple"]} valueChangeAction={action}>
        <Listbox.List aria-label={label}>{options}</Listbox.List>
      </Listbox.Root>
    );
    const { rerender } = render(ui("A"));
    rerender(ui("B"));
    expect(listEl()).toHaveAttribute("aria-multiselectable", "true");
    await user.click(screen.getByRole("option", { name: "Banana" }));
    expect(action).toHaveBeenLastCalledWith(["apple", "banana"], expect.anything());
    expect(deprecations(warnings)).toBe(1);
  });

  it("each Root that receives `multiple` warns", () => {
    const warnings = silenceWarnings();
    render(
      <>
        <Listbox.Root multiple>
          <Listbox.List aria-label="A" />
        </Listbox.Root>
        <Listbox.Root multiple>
          <Listbox.List aria-label="B" />
        </Listbox.Root>
      </>,
    );
    expect(deprecations(warnings)).toBe(2);
  });

  it("`selectionMode` alone does not warn", () => {
    const warnings = silenceWarnings();
    render(
      <Listbox.Root selectionMode="multiple">
        <Listbox.List aria-label="A">{options}</Listbox.List>
      </Listbox.Root>,
    );
    expect(listEl()).toHaveAttribute("aria-multiselectable", "true");
    expect(warnings).not.toHaveBeenCalled();
  });

  it('`multiple` with `selectionMode="single"`: `selectionMode` wins (single mode), and it warns', () => {
    const warnings = silenceWarnings();
    render(
      // @ts-expect-error `multiple` contradicts `selectionMode="single"` (listbox.md 3).
      <Listbox.Root selectionMode="single" multiple defaultValue="apple">
        <Listbox.List aria-label="A">{options}</Listbox.List>
      </Listbox.Root>,
    );
    expect(listEl()).not.toHaveAttribute("aria-multiselectable");
    expect(screen.getByRole("option", { name: "Apple" })).toHaveAttribute("aria-selected", "true");
    expect(deprecations(warnings)).toBe(1);
  });

  it("`multiple={false}` is single mode and warns", () => {
    const warnings = silenceWarnings();
    render(
      <Listbox.Root multiple={false} defaultValue="apple">
        <Listbox.List aria-label="A">{options}</Listbox.List>
      </Listbox.Root>,
    );
    expect(listEl()).not.toHaveAttribute("aria-multiselectable");
    expect(deprecations(warnings)).toBe(1);
  });

  it("changing `multiple` after mount warns as a mode switch and is ignored", () => {
    silenceWarnings();
    const errors = silenceErrors();
    const ui = (multiple: boolean) => (
      <Listbox.Root multiple={multiple as true}>
        <Listbox.List aria-label="A">{options}</Listbox.List>
      </Listbox.Root>
    );
    const { rerender } = render(ui(true));
    rerender(ui(false));
    expect(
      errors.mock.calls.some((c) =>
        String(c[0]).startsWith("Listbox.Root: `selectionMode` changed after mount"),
      ),
    ).toBe(true);
    expect(listEl()).toHaveAttribute("aria-multiselectable", "true");
  });
});
