// Enter with `autoHighlight` (design/components/combobox.md 6.5, 6.6, 15.3), with the engine's own
// keys and React's own scheduling (no `act`): it never does what the user did not ask for. The
// table of what is active is in combobox-auto-highlight.test.tsx (jsdom).
import { render, screen } from "@testing-library/react";
import { Suspense, use, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment, quietPeriod, sleep } from "../__tests__/browser-helpers.js";
import { Combobox } from "./index.js";
import type { ComboboxRootMultipleProps, ComboboxRootSingleProps } from "./index.js";

const LANGUAGES = ["C", "Java", "JavaScript", "Ruby", "Rust"];
const matching = (query: string) =>
  LANGUAGES.filter((name) => name.toLowerCase().includes(query.trim().toLowerCase()));
const options = (names: readonly string[]) =>
  names.map((name) => (
    <Combobox.Option key={name} value={name}>
      {name}
    </Combobox.Option>
  ));

const parts = (
  <>
    <Combobox.Input data-testid="input" aria-label="Language" />
    <Combobox.Popup data-testid="popup" style={{ margin: 0, inset: "auto" }}>
      <Combobox.List>{({ query }) => options(matching(query))}</Combobox.List>
    </Combobox.Popup>
  </>
);

const field = () => screen.getByTestId<HTMLInputElement>("input");
const active = () => {
  const id = field().getAttribute("aria-activedescendant");
  return id === null ? null : document.getElementById(id)!.textContent;
};
const waitForActive = (name: string | null) => vi.waitFor(() => expect(active()).toBe(name));
const waitForOptions = (names: readonly string[]) =>
  vi.waitFor(() => {
    expect(field()).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryAllByRole("option").map((o) => o.textContent)).toEqual(names);
    expect(field()).not.toHaveAttribute("data-pending");
  });

beforeEach(() => leaveActEnvironment());

describe("single mode", () => {
  it("Enter does not pick from the options of an earlier text while a Status says that the List loads", async () => {
    const pick = vi.fn<NonNullable<ComboboxRootSingleProps["valueChangeAction"]>>();
    let load!: (query: string) => void;
    // An app that keeps the options it has until the new ones are there.
    function Results({ query }: { query: string }) {
      const [loaded, setLoaded] = useState("");
      load = setLoaded;
      return (
        <>
          {loaded !== query && <Combobox.Status>Loading</Combobox.Status>}
          {options(matching(loaded))}
        </>
      );
    }
    render(
      <Combobox.Root valueChangeAction={pick}>
        <Combobox.Input data-testid="input" aria-label="Language" />
        <Combobox.Popup data-testid="popup" style={{ margin: 0, inset: "auto" }}>
          <Combobox.List>{({ query }) => <Results query={query} />}</Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>,
    );
    await userEvent.click(field());
    await userEvent.keyboard("ru");
    await vi.waitFor(() => expect(screen.getByText("Loading")).toBeVisible());
    await quietPeriod(100, "a highlight, a pick or a submission");
    expect(active()).toBeNull();
    // The highlight still comes with the results.
    load("ru");
    await waitForActive("Ruby");

    await userEvent.keyboard("s{Enter}");
    await quietPeriod(100, "a highlight, a pick or a submission");
    expect(pick).not.toHaveBeenCalled();
    load("rus");
    await vi.waitFor(() => expect(pick.mock.calls.map(([next]) => next)).toEqual(["Rust"]));
  });

  it("Enter held down picks once and does not submit the form", async () => {
    const pick = vi.fn();
    const submit = vi.fn();
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Combobox.Root valueChangeAction={pick}>{parts}</Combobox.Root>
        <button>Save</button>
      </form>,
    );
    await userEvent.click(field());
    await userEvent.keyboard("ru");
    await waitForActive("Ruby");
    const repeats: boolean[] = [];
    field().addEventListener("keydown", (event) => repeats.push(event.repeat));
    await userEvent.keyboard("{Enter>12/}");
    await vi.waitFor(() => expect(field()).toHaveAttribute("aria-expanded", "false"));
    await quietPeriod(100, "a highlight, a pick or a submission");
    expect(repeats).toEqual([false, ...Array<boolean>(11).fill(true)]);
    expect(pick).toHaveBeenCalledTimes(1);
    expect(submit).not.toHaveBeenCalled();
    // A new press submits.
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  });

  it("a text that the app sets after the user typed is not a search of the user", async () => {
    const pick = vi.fn();
    let setText!: (next: string) => void;
    function App() {
      const [text, set] = useState("");
      setText = set;
      return (
        <Combobox.Root inputValue={text} onInputValueChange={set} valueChangeAction={pick}>
          {parts}
        </Combobox.Root>
      );
    }
    render(<App />);
    await userEvent.click(field());
    // Nothing matches; then a match that was highlighted for the typed text and stays in the list.
    for (const typed of ["x", "{Backspace}rub"]) {
      await userEvent.keyboard(typed);
      await waitForActive(typed === "x" ? null : "Ruby");
      setText("ruby");
      await waitForOptions(["Ruby"]);
      await quietPeriod(100, "a highlight, a pick or a submission");
      expect(active()).toBeNull();
      await userEvent.keyboard("{Enter}");
      await quietPeriod(100, "a highlight, a pick or a submission");
      expect(pick).not.toHaveBeenCalled();
      setText("");
      await waitForOptions(LANGUAGES);
    }
    await userEvent.keyboard("ru");
    await waitForActive("Ruby");
  });

  it("a blank text highlights nothing", async () => {
    const pick = vi.fn();
    render(<Combobox.Root valueChangeAction={pick}>{parts}</Combobox.Root>);
    await userEvent.click(field());
    await userEvent.keyboard("  ");
    await waitForOptions(LANGUAGES);
    await quietPeriod(100, "a highlight, a pick or a submission");
    expect(active()).toBeNull();
    await userEvent.keyboard("{Enter}");
    await quietPeriod(100, "a highlight, a pick or a submission");
    expect(pick).not.toHaveBeenCalled();
    await userEvent.keyboard("ru");
    await waitForActive("Ruby");
  });
});

describe("free text in single mode (allowCustomValue): the text wins, however fast the user is", () => {
  const cache = new Map<string, Promise<string[]>>();
  const search = (query: string, delay: number) => {
    const key = `${delay} ${query}`;
    let found = cache.get(key);
    if (found === undefined) {
      found = sleep(delay).then(() => matching(query));
      cache.set(key, found);
    }
    return found;
  };
  const Results = ({ query, delay }: { query: string; delay: number }) =>
    options(use(search(query, delay)));

  for (const delay of [0, 300]) {
    for (const pause of [0, 500]) {
      for (const [how, keys] of [
        ["Enter", "{Enter}"],
        ["Tab", "{Tab}"],
        ["a click elsewhere", null],
      ] as const) {
        it(`${how} ${pause} ms after "java", results after ${delay} ms`, async () => {
          const pick = vi.fn();
          const submit = vi.fn();
          cache.clear();
          render(
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <Combobox.Root allowCustomValue valueChangeAction={pick}>
                <Combobox.Input data-testid="input" aria-label="Language" />
                <Combobox.Popup data-testid="popup" style={{ margin: 0, inset: "auto" }}>
                  <Combobox.List>
                    {({ query }) => (
                      <Suspense fallback={<Combobox.Status>Loading</Combobox.Status>}>
                        <Results query={query} delay={delay} />
                      </Suspense>
                    )}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Root>
              <button type="button">Elsewhere</button>
              <button>Save</button>
            </form>,
          );
          field().focus();
          if (keys !== null && pause === 0) {
            await userEvent.keyboard(`java${keys}`);
          } else {
            await userEvent.keyboard("java");
            await sleep(pause);
            if (keys !== null) await userEvent.keyboard(keys);
            else await userEvent.click(screen.getByText("Elsewhere"));
          }
          await vi.waitFor(() => expect(pick).toHaveBeenCalled());
          await quietPeriod(400, "a pick from the late results or a submission");
          expect(pick.mock.calls.map(([next]) => next)).toEqual(["java"]);
          expect(field().value).toBe("java");
          expect(field()).toHaveAttribute("aria-expanded", "false");
          // The listbox was open or on its way: Enter took the text, and a second one submits.
          expect(submit).not.toHaveBeenCalled();
        });
      }
    }
  }
});

describe("multiple", () => {
  function Tags(props: Partial<ComboboxRootMultipleProps>) {
    return (
      <Combobox.Root selectionMode="multiple" allowCustomValue {...props}>
        {parts}
      </Combobox.Root>
    );
  }

  it.each([
    ["one after the other", true, ["{Enter}", "{Enter}"]],
    ["at once", true, ["{Enter}{Enter}"]],
    ["one after the other", false, ["{Enter}", "{Enter}"]],
    ["at once", false, ["{Enter}{Enter}"]],
  ])(
    "a second Enter does not remove the tag again: %s, allowCustomValue=%s",
    async (_, allowCustomValue, presses) => {
      const change = vi.fn<NonNullable<ComboboxRootMultipleProps["valueChangeAction"]>>();
      render(<Tags valueChangeAction={change} allowCustomValue={allowCustomValue} />);
      await userEvent.click(field());
      await userEvent.keyboard("java");
      await waitForActive("Java");
      for (const press of presses) {
        await userEvent.keyboard(press);
        await waitForActive(null);
      }
      await waitForOptions(LANGUAGES);
      await quietPeriod(100, "a highlight, a pick or a submission");
      expect(active()).toBeNull();
      expect(change.mock.calls.map(([next]) => next)).toEqual([["Java"]]);
    },
  );

  it.each([
    ["fast", 0],
    ["slow", 400],
  ])("slow results: Enter pressed twice picks the match, %s", async (_, pause) => {
    const change = vi.fn<NonNullable<ComboboxRootMultipleProps["valueChangeAction"]>>();
    const cache = new Map<string, Promise<string[]>>([["", Promise.resolve(LANGUAGES)]]);
    const search = (query: string) => {
      let found = cache.get(query);
      if (found === undefined) {
        found = sleep(300).then(() => matching(query));
        cache.set(query, found);
      }
      return found;
    };
    const Results = ({ query }: { query: string }) => options(use(search(query)));
    render(
      <Combobox.Root selectionMode="multiple" allowCustomValue valueChangeAction={change}>
        <Combobox.Input data-testid="input" aria-label="Language" />
        <Combobox.Popup data-testid="popup" style={{ margin: 0, inset: "auto" }}>
          <Combobox.List>
            {({ query }) => (
              <Suspense fallback={<Combobox.Status>Loading</Combobox.Status>}>
                <Results query={query} />
              </Suspense>
            )}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>,
    );
    await userEvent.click(field());
    await userEvent.keyboard("java");
    await sleep(pause);
    await userEvent.keyboard("{Enter}");
    await sleep(pause);
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(change).toHaveBeenCalled());
    await quietPeriod(100, "a second pick");
    expect(change.mock.calls.map(([next]) => next)).toEqual([["Java"]]);
    expect(field().value).toBe("");
  });

  it.each([
    [{ allowCustomValue: true, autoHighlight: false }, [["java"]]],
    [{ allowCustomValue: false, autoHighlight: false }, []],
    [{ allowCustomValue: true }, [["Java"]]],
    [{ allowCustomValue: false }, [["Java"]]],
  ])("in a form, Enter twice right after the text submits nothing: %o", async (props, values) => {
    const change = vi.fn<NonNullable<ComboboxRootMultipleProps["valueChangeAction"]>>();
    const submit = vi.fn();
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Tags
          valueChangeAction={change}
          // The listbox shows only after both.
          openChangeAction={() => sleep(300)}
          {...props}
        />
        <button>Save</button>
      </form>,
    );
    await userEvent.click(field());
    await userEvent.keyboard("java{Enter}{Enter}");
    await vi.waitFor(() => expect(field()).toHaveAttribute("aria-expanded", "true"));
    await vi.waitFor(() => expect(change).toHaveBeenCalledTimes(values.length));
    await quietPeriod(400, "a second pick or a submission");
    expect(change.mock.calls.map(([next]) => next)).toEqual(values);
    expect(submit).not.toHaveBeenCalled();
  });

  it.each([0, 400])("autoHighlight={false}: Enter %i ms after the text adds it", async (pause) => {
    const change = vi.fn<NonNullable<ComboboxRootMultipleProps["valueChangeAction"]>>();
    render(<Tags valueChangeAction={change} autoHighlight={false} />);
    field().focus();
    if (pause === 0) {
      await userEvent.keyboard("java{Enter}");
    } else {
      await userEvent.keyboard("java");
      await sleep(pause);
      await userEvent.keyboard("{Enter}");
    }
    await vi.waitFor(() => expect(change).toHaveBeenCalled());
    await quietPeriod(100, "a second pick");
    expect(change.mock.calls.map(([next]) => next)).toEqual([["java"]]);
    expect(field().value).toBe("");
  });

  it.each([
    ["with its option highlighted", "java", true],
    ["with the results still to come", "java", false],
    ["a custom tag", "mine", true],
  ])("a selected tag typed again stays: %s", async (_, text, wait) => {
    const change = vi.fn();
    render(<Tags valueChangeAction={change} defaultValue={["Java", "mine"]} />);
    await userEvent.click(field());
    await userEvent.keyboard(wait ? text : `${text}{Enter}`);
    if (wait) {
      await waitForActive(text === "java" ? "Java" : null);
      await userEvent.keyboard("{Enter}");
    }
    await vi.waitFor(() => expect(field().value).toBe(""));
    await quietPeriod(100, "a highlight, a pick or a submission");
    expect(change).not.toHaveBeenCalled();
    expect(active()).toBeNull();
  });
});
