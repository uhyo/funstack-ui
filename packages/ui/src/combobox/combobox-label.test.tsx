// Combobox tests (jsdom), mapped to design/components/combobox.md section 12.1: the label
// cache and the pick (its close, its pending state, the label that is not a search).
// Split by topic from combobox.test.tsx, whose header lists what only the browser tests cover;
// the harness is src/__tests__/combobox-harness.tsx.
import { act, render, screen } from "@testing-library/react";
import * as React from "react";
import { Suspense, startTransition, useState } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deferred,
  expectNotPending,
  expectPending,
  renderBoth,
  setupUser,
  flushTasks,
} from "../__tests__/helpers.js";
import { Combobox } from "./index.js";
import type { ComboboxRootSingleProps, ComboboxRootState } from "./index.js";
import { unrelatedAction } from "../__tests__/unrelated-action.js";
import {
  Options,
  Harness,
  ControlledValue,
  ValueHarness,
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
import type { ValueAction, TextAction, OpenAction } from "../__tests__/combobox-harness.js";

afterEach(() => {
  vi.useRealTimers();
});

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
      <Combobox.Root selectionMode="multiple" defaultValue={["jp"]} defaultInputValue="Ja">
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

// #329 (combobox.md 5.2): the pick's close does not wait for the value's pending action, with an
// `openChangeAction` or without one; `open` + `onOpenChange` alone closes in the pick's event.
describe("Combobox: the pick's close and openChangeAction (#253, S2)", () => {
  it("a synchronous openChangeAction: the listbox closes with the pick, while the save is pending", async () => {
    const save = deferred();
    const user = setupUser();
    render(
      <Harness root={{ openChangeAction: () => {}, valueChangeAction: () => save.promise }} />,
    );
    await typeText(user, "ja");
    await user.click(option("jm"));
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expectPending(input());
    await act(async () => save.resolve());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expectNotPending(input());
  });

  /** What the user can see of the Combobox. */
  const look = () => ({
    open: isOpen(),
    text: input().value,
    pending: input().hasAttribute("data-pending"),
    dataOpen: input().hasAttribute("data-open"),
    expanded: input().getAttribute("aria-expanded"),
    value: hidden()?.value,
    options: isOpen()
      ? screen
          .getAllByRole("option")
          .map((o) => `${o.textContent}${o.hasAttribute("data-selected") ? "*" : ""}`)
      : [],
  });

  /** A pick with a slow save, a second look at the listbox if `reopen`, the save's end. */
  async function story(
    root: "no openChangeAction" | "openChangeAction={() => {}}" | "controlled",
    outcome: "resolves" | "throws" | "reject()",
    reopen: boolean,
  ) {
    const save = deferred();
    const user = setupUser();
    vi.stubGlobal("reportError", () => {});
    function Parent() {
      const [open, setOpen] = useState(false);
      return (
        <Harness
          root={{
            name: "country",
            defaultValue: "fr",
            defaultInputValue: "France",
            valueChangeAction: async (_next, details) => {
              await save.promise;
              if (outcome === "reject()") details.reject();
            },
            ...(root === "openChangeAction={() => {}}" && { openChangeAction: () => {} }),
            ...(root === "controlled" && {
              open,
              openChangeAction: setOpen,
              onOpenChange: setOpen,
            }),
          }}
        />
      );
    }
    const view = render(<Parent />);
    const looks = [look()];
    const next = () => looks.push(look());
    await user.clear(input());
    await typeText(user, "ja");
    next();
    await user.click(option("jm"));
    // Right after the click, without `aria-expanded`: it follows the popup's `toggle` event, a task
    // that may or may not have run by now.
    looks.push({ ...look(), expanded: null });
    await flushTasks(2);
    next();
    if (reopen) {
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      next();
    }
    await act(async () => {
      if (outcome === "throws") save.reject(new Error("offline"));
      else save.resolve();
    });
    await flushTasks(2);
    next();
    view.unmount();
    return looks;
  }

  for (const outcome of ["resolves", "throws", "reject()"] as const) {
    for (const reopen of [false, true]) {
      it(`the save ${outcome}${reopen ? ", the listbox opened again meanwhile" : ""}: every step looks as without an openChangeAction`, async () => {
        const plain = await story("no openChangeAction", outcome, reopen);
        const done = outcome === "resolves";
        expect(plain[2]).toMatchObject({ open: false, text: "Jamaica", pending: true });
        expect(plain.at(-1)).toMatchObject({
          open: reopen,
          text: done ? "Jamaica" : "France",
          value: done ? "jm" : "fr",
          pending: false,
        });
        expect(await story("openChangeAction={() => {}}", outcome, reopen)).toEqual(plain);
        expect(await story("controlled", outcome, reopen)).toEqual(plain);
      });
    }
  }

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

// #280 (design 2.2, 2.3): a "create new" option. The parent answers the pick of `new:Zed` with a
// different value (the created record's id) and the text for it, in one update: that text is
// the consumer's, not the pick's, and the library must not roll it back.
describe("Combobox: a parent that adopts another value with its text (#280)", () => {
  const AGENTS = [
    { id: "a1", name: "Mango" },
    { id: "a2", name: "Priya" },
  ];

  function CreateBox({
    texts,
    create,
    urgent = false,
    withText = true,
    nameLabel = false,
    listCreated = true,
    refuse = false,
    alwaysCreate = false,
    initial = { value: null, text: "" },
    redirect,
  }: {
    texts?: TextAction;
    create: () => Promise<string>;
    /** The parent sets both states urgently after the await (else in one transition). */
    urgent?: boolean;
    /** The parent sets the text with the value (else the value alone). */
    withText?: boolean;
    /**
     * The create option's `label` is the typed name (the dogfood repro): the pick writes "Zed"
     * and the parent's `setText("Zed")` changes nothing the Root can see.
     */
    nameLabel?: boolean;
    /** The created record joins the results (else no Option ever shows it). */
    listCreated?: boolean;
    /** The parent ignores a `new:` pick (a refusal: the value stays). */
    refuse?: boolean;
    /** The create option is offered also for a name that exists. */
    alwaysCreate?: boolean;
    initial?: { value: string | null; text: string };
    /** The parent answers a pick of an existing record with this other id, alone (a dedupe). */
    redirect?: string;
  }) {
    const [value, setValue] = useState<string | null>(initial.value);
    const [text, setText] = useState(initial.text);
    const [agents, setAgents] = useState(AGENTS);
    return (
      <>
        <output data-testid="parent-value">{String(value)}</output>
        <Combobox.Root
          value={value}
          inputValue={text}
          onInputValueChange={(next, details) => {
            texts?.(next, details);
            setText(next);
          }}
          valueChangeAction={async (next) => {
            if (next?.startsWith("new:")) {
              const name = next.slice(4);
              const id = await create();
              if (refuse) return;
              const apply = () => {
                // An id that exists already (a merge) keeps its record.
                if (listCreated) {
                  setAgents((list) =>
                    list.some((a) => a.id === id) ? list : [...list, { id, name }],
                  );
                }
                setValue(id);
                if (withText) setText(name);
              };
              if (urgent) apply();
              else startTransition(apply);
              return;
            }
            startTransition(() => setValue(redirect ?? next));
          }}
        >
          <Combobox.Label>Agent</Combobox.Label>
          <Combobox.Input data-testid="input" />
          <Combobox.Popup data-testid="popup">
            <Combobox.List>
              {({ query }) => {
                const found = agents.filter((a) =>
                  a.name.toLowerCase().includes(query.toLowerCase()),
                );
                return (
                  <>
                    {found.map((a) => (
                      <Combobox.Option key={a.id} value={a.id} data-testid={`opt-${a.id}`}>
                        {a.name}
                      </Combobox.Option>
                    ))}
                    {query !== "" && (alwaysCreate || !found.some((a) => a.name === query)) ? (
                      <Combobox.Option
                        value={`new:${query}`}
                        label={nameLabel ? query : undefined}
                        data-testid="opt-new"
                      >
                        {`Create “${query}”`}
                      </Combobox.Option>
                    ) : null}
                  </>
                );
              }}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
        <button type="button" data-testid="elsewhere">
          Elsewhere
        </button>
      </>
    );
  }

  it.each([
    ["in one transition", false],
    ["both urgent", true],
  ] as const)("the parent's text survives (%s), and a blur keeps it", async (_label, urgent) => {
    const texts = vi.fn<TextAction>();
    const created = deferred<string>();
    const picked = "Create “Zed”";
    const user = setupUser();
    render(<CreateBox texts={texts} create={() => created.promise} urgent={urgent} />);
    await typeText(user, "Zed");
    await user.click(screen.getByTestId("opt-new"));
    expect(input().value).toBe(picked);
    await act(async () => created.resolve("a3"));
    await flushTasks(3);
    expect(screen.getByTestId("parent-value")).toHaveTextContent("a3");
    expect(input().value).toBe("Zed");
    expect(texts.mock.calls.map(([t, d]) => [t, d.reason])).toEqual([
      ["Z", "activate"],
      ["Ze", "activate"],
      ["Zed", "activate"],
      [picked, "activate"],
    ]);
    // "Zed" is the label of a3 now: the search for it is "" (design 6.2), an edit reverts to it.
    await user.keyboard("{ArrowDown}");
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    expect(optionTexts()).toEqual(["Mango", "Priya", "Zed"]);
    expect(screen.getByTestId("opt-a3")).toHaveAttribute("aria-selected", "true");
    act(() => popup().hidePopover());
    await flushTasks(2);
    await typeText(user, "x");
    await user.click(screen.getByTestId("elsewhere"));
    await flushTasks(2);
    expect(input().value).toBe("Zed");
  });

  // The user's decision (R1, design 2.2): a value with no known text gets the empty field,
  // never the picked text, which could name another record.
  it.each([
    ["the value alone", { withText: false }],
    // The dogfood repro: the option's label is the name, so the parent's text changes nothing.
    ["the option labelled with the name, in one transition", { nameLabel: true }],
    ["the option labelled with the name, both urgent", { nameLabel: true, urgent: true }],
  ] as const)(
    'another value with no known text (%s): the text rolls back to ""',
    async (_l, shape) => {
      const texts = vi.fn<TextAction>();
      const created = deferred<string>();
      const user = setupUser();
      render(
        <CreateBox texts={texts} create={() => created.promise} listCreated={false} {...shape} />,
      );
      await typeText(user, "Zed");
      await user.click(screen.getByTestId("opt-new"));
      await act(async () => created.resolve("a3"));
      await flushTasks(3);
      expect(screen.getByTestId("parent-value")).toHaveTextContent("a3");
      expect(input().value).toBe("");
      expect(texts.mock.calls.filter(([, d]) => d.reason === "dismiss")).toEqual([
        ["", expect.anything()],
      ]);
    },
  );

  it('a pick of a record answered with another, uncached record alone: the text rolls back to ""', async () => {
    const texts = vi.fn<TextAction>();
    const user = setupUser();
    render(<CreateBox texts={texts} create={() => Promise.resolve("")} redirect="a9" />);
    await typeText(user, "Man");
    await user.click(screen.getByTestId("opt-a1"));
    await flushTasks(3);
    expect(screen.getByTestId("parent-value")).toHaveTextContent("a9");
    // Not "Mango": that names a1, and a9's name is unknown.
    expect(input().value).toBe("");
    expect(texts.mock.calls.slice(-2).map(([t, d]) => [t, d.reason])).toEqual([
      ["Mango", "activate"],
      ["", "dismiss"],
    ]);
  });

  it("another value set alone, with a text known for it: the text rolls back to that text", async () => {
    const texts = vi.fn<TextAction>();
    const created = deferred<string>();
    const user = setupUser();
    render(<CreateBox texts={texts} create={() => created.promise} withText={false} />);
    // Mango's Option registers: the cache knows its text.
    act(() => input().focus());
    await user.keyboard("{ArrowDown}");
    await flushTasks(2);
    expect(screen.getByTestId("opt-a1")).toBeInTheDocument();
    act(() => popup().hidePopover());
    await flushTasks(2);
    await typeText(user, "Zed");
    await user.click(screen.getByTestId("opt-new"));
    await act(async () => created.resolve("a1"));
    await flushTasks(3);
    expect(screen.getByTestId("parent-value")).toHaveTextContent("a1");
    expect(input().value).toBe("Mango");
    expect(texts.mock.lastCall![1].reason).toBe("dismiss");
  });

  it.each([
    ["in one transition", false],
    ["both urgent", true],
  ] as const)(
    "a known value answered with a new text of the parent's (%s): the parent's text stays",
    async (_label, urgent) => {
      const texts = vi.fn<TextAction>();
      const created = deferred<string>();
      const user = setupUser();
      render(<CreateBox texts={texts} create={() => created.promise} urgent={urgent} />);
      act(() => input().focus());
      await user.keyboard("{ArrowDown}");
      await flushTasks(2);
      act(() => popup().hidePopover());
      await flushTasks(2);
      await typeText(user, "Zed");
      await user.click(screen.getByTestId("opt-new"));
      // The parent merges into the existing record a1 ("Mango") and names it "Zed".
      await act(async () => created.resolve("a1"));
      await flushTasks(3);
      expect(screen.getByTestId("parent-value")).toHaveTextContent("a1");
      expect(input().value).toBe("Zed");
      expect(texts.mock.lastCall![1].reason).toBe("activate");
      // "Zed" replaced a1's older entry: an edit reverts to it (review-280 finding 2: the urgent
      // shape must drop the pick's record, or the entry is never written).
      await typeText(user, "x");
      await user.click(screen.getByTestId("elsewhere"));
      await flushTasks(2);
      expect(input().value).toBe("Zed");
    },
  );

  it("the urgent create with no Option for the new id: the parent's text is its label (review-280)", async () => {
    const texts = vi.fn<TextAction>();
    const created = deferred<string>();
    const user = setupUser();
    render(<CreateBox texts={texts} create={() => created.promise} urgent listCreated={false} />);
    await typeText(user, "Zed");
    await user.click(screen.getByTestId("opt-new"));
    await act(async () => created.resolve("a3"));
    await flushTasks(3);
    expect(input().value).toBe("Zed");
    await typeText(user, "x");
    await user.click(screen.getByTestId("elsewhere"));
    await flushTasks(2);
    expect(input().value).toBe("Zed");
  });

  it('a refusal from a null value: the text rolls back to "" with one dismiss write (review-280)', async () => {
    const texts = vi.fn<TextAction>();
    const created = deferred<string>();
    const user = setupUser();
    render(<CreateBox texts={texts} create={() => created.promise} refuse />);
    await typeText(user, "Zed");
    await user.click(screen.getByTestId("opt-new"));
    await act(async () => created.resolve("a3"));
    await flushTasks(3);
    expect(screen.getByTestId("parent-value")).toHaveTextContent("null");
    expect(input().value).toBe("");
    expect(texts.mock.calls.filter(([, d]) => d.reason === "dismiss")).toEqual([
      ["", expect.anything()],
    ]);
  });

  it("a refusal whose pick showed the kept value's own text: no write, and the text is a label again (review-280)", async () => {
    const texts = vi.fn<TextAction>();
    const created = deferred<string>();
    const user = setupUser();
    render(
      <CreateBox
        texts={texts}
        create={() => created.promise}
        refuse
        nameLabel
        alwaysCreate
        initial={{ value: "a1", text: "Mango" }}
      />,
    );
    // Retype the selection's name (an edit: the search is "Mango"), pick "create Mango".
    await user.click(input());
    await user.keyboard("{Backspace}o");
    await flushTasks(2);
    expect(input().value).toBe("Mango");
    await user.click(screen.getByTestId("opt-new"));
    await act(async () => created.resolve("a3"));
    await flushTasks(3);
    expect(screen.getByTestId("parent-value")).toHaveTextContent("a1");
    expect(input().value).toBe("Mango");
    // The text already is a1's: nothing is written back.
    expect(texts.mock.calls.some(([, d]) => d.reason === "dismiss")).toBe(false);
    // ...and it is the selection's label again: the search is "" (design 6.2).
    await user.keyboard("{ArrowDown}");
    await flushTasks(2);
    expect(optionTexts()).toEqual(["Mango", "Priya"]);
  });
});

// #287 (design 5.2 item 3, 6.2): the first pick sets the search to "" while the listbox closes.
// The List held through the hiding commit renders the results it showed, not those for "", so an
// async search that has not loaded "" yet holds neither the hide nor the value.
describe('Combobox: the closing listbox does not hold the pick on the search for "" (#287)', () => {
  const cases = [
    ["controlled, update on success", "controlled"],
    ["uncontrolled with a valueChangeAction", "uncontrolled"],
    ["uncontrolled with no action", "none"],
  ] as const;

  it.each(cases)(
    '%s: hidden, committed and not pending before the results for "" load',
    async (_l, mode) => {
      const search = createSearch();
      const results = (query: string) => (
        <Suspense fallback={<Combobox.Status data-testid="status">Searching</Combobox.Status>}>
          <search.Results query={query} />
        </Suspense>
      );
      const user = setupUser();
      const root = { name: "country" };
      render(
        mode === "none" ? (
          <Harness root={root} results={results} />
        ) : (
          <ValueHarness mode={mode} action={() => undefined} root={root} results={results} />
        ),
      );
      await typeText(user, "ja");
      await act(async () => search.resolve("ja"));
      await flushTasks(3);
      expect(optionTexts()).toEqual(["Japan", "Jamaica"]);
      await user.keyboard("{ArrowDown}{Enter}");
      await flushTasks(5);
      // The search for "" has not loaded: nothing waits for it.
      expect(input().value).toBe("Japan");
      expect(isOpen()).toBe(false);
      expect(input()).toHaveAttribute("aria-expanded", "false");
      expectNotPending(input());
      expect(hidden()!.value).toBe("jp");
      if (mode === "controlled") expect(screen.getByTestId("parent-value")).toHaveTextContent("jp");
      // Opened again, the List mounts for "" (the label is no search): the fallback, then the
      // full list.
      await user.keyboard("{ArrowDown}");
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      expect(screen.getByTestId("status")).toBeInTheDocument();
      await act(async () => search.resolve(""));
      await flushTasks(3);
      expect(optionTexts()).toEqual(["Japan", "Jamaica", "Jersey", "France"]);
    },
  );

  // review-287 finding 1: the Popup's render-prop `query` is public; results rendered from it
  // must not reintroduce the hold.
  it('results rendered from the Popup\'s render-prop query: hidden and committed before "" loads', async () => {
    const search = createSearch();
    const seen: string[] = [];
    const user = setupUser();
    function App() {
      const [value, setValue] = useState<string | null>(null);
      return (
        <>
          <output data-testid="parent-value">{String(value)}</output>
          <Combobox.Root
            value={value}
            valueChangeAction={(next) => startTransition(() => setValue(next))}
          >
            <Combobox.Label>Country</Combobox.Label>
            <Combobox.Input data-testid="input" />
            <Combobox.Popup data-testid="popup">
              {({ query }) => {
                seen.push(query);
                return (
                  <Combobox.List>
                    <Suspense fallback={<Combobox.Status>Searching</Combobox.Status>}>
                      <search.Results query={query} />
                    </Suspense>
                  </Combobox.List>
                );
              }}
            </Combobox.Popup>
          </Combobox.Root>
        </>
      );
    }
    render(<App />);
    await typeText(user, "ja");
    await act(async () => search.resolve("ja"));
    await flushTasks(3);
    expect(optionTexts()).toEqual(["Japan", "Jamaica"]);
    seen.length = 0;
    await user.keyboard("{ArrowDown}{Enter}");
    await flushTasks(5);
    expect(isOpen()).toBe(false);
    expect(input()).toHaveAttribute("aria-expanded", "false");
    expectNotPending(input());
    expect(screen.getByTestId("parent-value")).toHaveTextContent("jp");
    // The held content never rendered for the new search.
    expect(seen).not.toContain("");
  });
});
