// A form around Tabs in real engines (design/components/tabs.md 5.4 to 5.6): what the controls of
// a hidden panel do, the submission attempt that finds one invalid, and the reset. Real `display:
// none` and real validation, so no jsdom.
import { act, render, screen } from "@testing-library/react";
import { startTransition, StrictMode, useActionState, useState } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  leaveActEnvironment,
  onCleanup,
  quietPeriod,
  settle,
  sleep,
} from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import {
  deferred,
  errorProbe,
  expectReported,
  ErrorWatch,
  silenceErrors,
} from "../__tests__/helpers.js";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import type { FormErrors } from "../form/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NumberField } from "../number-field/index.js";
import { Select } from "../select/index.js";
import { Slider } from "../slider/index.js";
import { TextField } from "../text-field/index.js";
import { Tabs } from "./index.js";
import type { TabsPanelProps, TabsRootProps } from "./index.js";

const tab = (name: string) => screen.getByRole("tab", { name, hidden: true });
const selected = (name: string) => tab(name).getAttribute("aria-selected") === "true";
const byId = <E extends HTMLElement = HTMLInputElement>(id: string) =>
  document.querySelector<E>(`[data-testid="${id}"]`)!;
const form = () => document.querySelector("form")!;
const entries = () => Object.fromEntries(new FormData(form())) as Record<string, string>;
const go = async (name: string) => {
  await user.click(tab(name));
  await settle(() => expect(tab(name).getAttribute("aria-controls")).not.toBeNull());
};
const retype = async (id: string, text: string) => {
  await user.click(byId(id));
  await user.clear(byId(id));
  await user.keyboard(text);
};

/** Tabs named after the keys of `panels`, the first selected. */
function Sections({
  panels,
  keepMounted,
  ...rest
}: {
  panels: Record<string, ReactNode>;
  keepMounted?: TabsPanelProps["keepMounted"];
} & TabsRootProps) {
  const names = Object.keys(panels);
  return (
    <Tabs.Root {...(rest.value === undefined && { defaultValue: names[0] })} {...rest}>
      <Tabs.List aria-label={names.join(" ")}>
        {names.map((name) => (
          <Tabs.Tab key={name} value={name}>
            {name}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {names.map((name) => (
        // Not a direct child of the Root's element.
        <div key={name}>
          <Tabs.Panel value={name} keepMounted={keepMounted}>
            {panels[name]}
          </Tabs.Panel>
        </div>
      ))}
    </Tabs.Root>
  );
}

/** A `<form>` that records what it posts. */
function Around({ children, posts }: { children: ReactNode; posts?: Record<string, string>[] }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        posts?.push(entries());
      }}
    >
      {children}
    </form>
  );
}

function CodeField() {
  return (
    <Field.Root name="code" validate={(v) => (v === "bad" ? "Not this one" : null)}>
      <Field.Label>code</Field.Label>
      <Field.Control data-testid="code" />
      <Field.Error data-testid="code-error" />
    </Field.Root>
  );
}

/** What is announced, and on which element. */
function spyAnnouncements() {
  const notify = vi.fn<(message: string, on: Element) => void>();
  const proto = Element.prototype as { ariaNotify?: (message: string) => void };
  const own = Object.getOwnPropertyDescriptor(proto, "ariaNotify");
  Object.defineProperty(proto, "ariaNotify", {
    configurable: true,
    value(this: Element, message: string) {
      notify(message, this);
    },
  });
  onCleanup(() => {
    if (own) Object.defineProperty(proto, "ariaNotify", own);
    else delete proto.ariaNotify;
  });
  return notify;
}

// Firefox keeps the bubble of a native report over the next row's page, where it swallows a click,
// unless its control loses the focus first.
afterEach(() => (document.activeElement as HTMLElement | null)?.blur());

const save = <button type="submit">Save</button>;
const submit = () => user.click(screen.getByRole("button", { name: "Save" }));

describe("a submission from another tab", () => {
  it("posts the fields of every visited panel, and of no other", async () => {
    const posts: Record<string, string>[] = [];
    render(
      <Around posts={posts}>
        <Sections
          panels={{
            A: <input name="a" data-testid="a" />,
            B: (
              <>
                <input name="b" defaultValue="2" />
                {save}
              </>
            ),
            C: <input name="c" defaultValue="3" />,
          }}
        />
      </Around>,
    );
    await user.type(byId("a"), "1");
    await go("B");
    await submit();
    expect(posts).toEqual([{ a: "1", b: "2" }]);
  });

  it("a `validate` error in a hidden panel blocks, shows its tab, its message and gets the focus", async () => {
    const posts: Record<string, string>[] = [];
    const onChange = vi.fn();
    render(
      <Around posts={posts}>
        <Sections valueChangeAction={onChange} panels={{ A: <CodeField />, B: save }} />
      </Around>,
    );
    await user.type(byId("code"), "bad");
    await go("B");
    expect(byId("code").validity.customError).toBe(true);
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("code")));
    expect(posts).toEqual([]);
    expect(selected("A")).toBe(true);
    expect(byId("code-error").textContent).toBe("Not this one");
    expect(onChange).toHaveBeenLastCalledWith("A", expect.objectContaining({ reason: "platform" }));
    expect(onChange.mock.lastCall![1].event.type).toBe("invalid");

    // Corrected, the form goes out from tab B.
    await retype("code", "good");
    await go("B");
    await submit();
    expect(posts).toEqual([{ code: "good" }]);
    expect(selected("B")).toBe(true);
  });

  it("a native control without a Field: its tab, the focus, and the platform's own report", async () => {
    render(
      <Around>
        <Sections panels={{ A: <input name="a" data-testid="a" required />, B: save }} />
      </Around>,
    );
    await go("B");
    const reports: boolean[] = [];
    byId("a").addEventListener("invalid", (event) => reports.push(event.defaultPrevented));
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("a")));
    // The attempt, and the report once it can be seen.
    expect(reports).toEqual([false, false]);
  });

  it.each(["{Enter}", "requestSubmit()"])("the attempt by %s", async (how) => {
    render(
      <Around>
        <Sections
          panels={{
            A: <input name="a" data-testid="a" required />,
            B: (
              <>
                <input name="b" data-testid="b" />
                {save}
              </>
            ),
          }}
        />
      </Around>,
    );
    await go("B");
    // `requestSubmit()` by a script opens no tab while the user edits a field.
    if (how === "{Enter}") {
      await user.click(byId("b"));
      await user.keyboard(how);
    } else await act(async () => form().requestSubmit());
    await settle(() => expect(document.activeElement).toBe(byId("a")));
  });

  it("`checkValidity()` selects nothing", async () => {
    const onChange = vi.fn();
    render(
      <Around>
        <Sections
          valueChangeAction={onChange}
          panels={{ A: <input name="a" required />, B: save }}
        />
      </Around>,
    );
    await go("B");
    onChange.mockClear();
    act(() => expect(form().checkValidity()).toBe(false));
    await act(() => quietPeriod(100, "a tab is selected"));
    expect(onChange).not.toHaveBeenCalled();
    expect(selected("B")).toBe(true);
  });

  it("several invalid: the first in document order, also before one that is on screen", async () => {
    const onChange = vi.fn();
    render(
      <Around>
        <Sections
          valueChangeAction={onChange}
          panels={{
            A: <CodeField />,
            B: <input name="b" required />,
            C: (
              <>
                <Field.Root name="c">
                  <Field.Label>c</Field.Label>
                  <Field.Control data-testid="c" required />
                  <Field.Error data-testid="c-error" />
                </Field.Root>
                {save}
              </>
            ),
          }}
        />
      </Around>,
    );
    await user.type(byId("code"), "bad");
    await go("B");
    await go("C");
    onChange.mockClear();
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("code")));
    await act(() => quietPeriod(100, "another tab is selected"));
    expect(onChange.mock.calls.map(([next]) => next)).toEqual(["A"]);
    // The one that was on screen has its message too.
    await go("C");
    expect(byId("c-error").textContent).not.toBe("");
  });

  it("an invalid control before the Tabs keeps the focus and the tab", async () => {
    render(
      <Around>
        <input data-testid="first" required />
        <Sections panels={{ A: <input name="a" required />, B: save }} />
      </Around>,
    );
    await go("B");
    await submit();
    await act(() => quietPeriod(100, "a tab is selected"));
    expect(document.activeElement).toBe(byId("first"));
    expect(selected("B")).toBe(true);
  });

  it.each([undefined, "until-found"] as const)(
    "nested Tabs, keepMounted=%s: from the outside in",
    async (keepMounted) => {
      render(
        <Around>
          <Sections
            keepMounted={keepMounted}
            panels={{
              A: (
                <Sections
                  keepMounted={keepMounted}
                  panels={{ A1: <p>1</p>, A2: <input data-testid="a2" required /> }}
                />
              ),
              B: <input required />,
              C: save,
            }}
          />
        </Around>,
      );
      for (const name of ["A2", "A1", "B", "C"]) await go(name);
      await submit();
      await settle(() => expect(document.activeElement).toBe(byId("a2")));
      expect([selected("A"), selected("A2")]).toEqual([true, true]);
    },
  );

  it.each(["a click", "requestSubmit()"])(
    "nested Tabs, %s: the field is reported once, so the focus moves and nothing is spoken",
    async (how) => {
      leaveActEnvironment();
      const notify = spyAnnouncements();
      const code = (
        <Field.Root name="code" required>
          <Field.Control data-testid="code" />
          <Field.Error />
        </Field.Root>
      );
      const inner = <Sections keepMounted panels={{ A1: <p>1</p>, A2: code }} />;
      const around = <Sections keepMounted panels={{ B: save, A: inner }} />;
      render(<Around>{around}</Around>);
      const invalid = vi.fn();
      byId("code").addEventListener("invalid", invalid);
      if (how === "a click") await submit();
      else form().requestSubmit();
      await settle(() => expect(document.activeElement).toBe(byId("code")));
      await quietPeriod(100, "the message is spoken");
      // The submission's own, and the report of the control on screen.
      expect(invalid).toHaveBeenCalledTimes(2);
      expect(notify).not.toHaveBeenCalled();
    },
  );

  describe("a refused tab and no invalid control on screen: the field is named and announced", () => {
    let answer: Promise<unknown>;
    beforeEach(() => void (answer = sleep(20)));
    const refuse: TabsRootProps["valueChangeAction"] = async (_next, details) => {
      await answer;
      details.reject();
    };
    type Refusal = Partial<TabsRootProps>;
    const REFUSALS: [string, () => Refusal][] = [
      ["details.reject() after a while", () => ({ valueChangeAction: refuse })],
      [
        "details.reject() at once",
        () => ({ valueChangeAction: (_next, details) => details.reject() }),
      ],
      [
        "a throw",
        () => ({
          valueChangeAction: () => {
            throw new Error("no");
          },
        }),
      ],
      ["a parent that keeps its value", () => ({ value: null, valueChangeAction: () => {} })],
    ];
    const code = (
      <Field.Root name="code" required>
        <Field.Label>Code</Field.Label>
        <Field.Control data-testid="code" />
        <Field.Error />
      </Field.Root>
    );
    /** Tabs A > B > C around the field; Save is in the first panel of the outermost, or outside. */
    function setup(
      refusing: string,
      saveInside: boolean,
      field: ReactNode = code,
      refusal: Refusal = { valueChangeAction: refuse },
    ) {
      const level = (name: string, first: ReactNode, second: ReactNode) => (
        <Sections
          keepMounted
          {...(name === refusing && {
            ...refusal,
            ...(refusal.value === null && { value: `${name}1` }),
          })}
          panels={{ [`${name}1`]: first, [`${name}2`]: second }}
        />
      );
      const notify = spyAnnouncements();
      const advice = vi.spyOn(console, "warn").mockImplementation(() => {});
      onCleanup(() => advice.mockRestore());
      leaveActEnvironment();
      render(
        <Around>
          {level("A", saveInside ? save : "a", level("B", "b", level("C", "c", field)))}
          {!saveInside && save}
        </Around>,
      );
      return { notify, advice };
    }
    const message = () => `Code: ${byId("code").validationMessage}`;

    it.each(["B", "C"])("the Tabs %s: the focus that Save lost goes to its tab", async (name) => {
      const { notify, advice } = setup(name, true);
      await submit();
      await settle(() => expect(document.activeElement).toBe(tab(`${name}1`)));
      await quietPeriod(100, "the focus moves on, or the message is spoken again");
      expect(document.activeElement).toBe(tab(`${name}1`));
      expect(selected("A2")).toBe(true);
      expect(notify.mock.calls).toEqual([[message(), tab(`${name}1`)]]);
      expect(advice.mock.calls).toEqual([
        [expect.stringContaining("a submission was refused because of a field in a hidden Panel")],
      ]);
    });

    describe.each(REFUSALS)("%s", (_how, refusal) => {
      it.each([
        ["A", false],
        ["B", true],
        ["C", true],
        ["C", false],
      ])("the Tabs %s, Save inside: %s", async (name, inside) => {
        vi.spyOn(globalThis, "reportError").mockImplementation(() => {});
        const { notify, advice } = setup(name, inside, code, refusal());
        const button = screen.getByRole("button", { name: "Save" });
        button.focus();
        await user.keyboard("{Enter}");
        await expect.poll(() => notify.mock.calls.length).toBe(1);
        await quietPeriod(100, "the message is spoken again");
        const place = inside ? tab(`${name}1`) : button;
        expect(document.activeElement).toBe(place);
        expect(notify.mock.calls).toEqual([[message(), place]]);
        // A throw without an ActionErrorProvider has an advice of its own.
        const given = advice.mock.calls.filter(([text]) => String(text).includes("hidden Panel"));
        expect(given).toHaveLength(1);
      });
    });

    it("nothing is left of a refusal: opening the tab later does not move the focus", async () => {
      let refusing = true;
      const { notify } = setup("A", false, code, {
        valueChangeAction: (_next, details) => {
          if (refusing) details.reject();
        },
      });
      screen.getByRole("button", { name: "Save" }).focus();
      await user.keyboard("{Enter}");
      await expect.poll(() => notify.mock.calls.length).toBe(1);
      refusing = false;
      for (const name of ["A2", "B2", "C2"]) await user.click(tab(name));
      await settle(() => expect(byId("code").checkVisibility()).toBe(true));
      await quietPeriod(100, "the focus jumps into the field");
      expect(document.activeElement).toBe(tab("C2"));
    });

    it.each(["A", "B", "C"])("the Tabs %s, Save on screen: it keeps the focus", async (name) => {
      const { notify, advice } = setup(name, false);
      const button = screen.getByRole("button", { name: "Save" });
      for (let attempt = 1; attempt <= 2; attempt++) {
        button.focus();
        await user.keyboard("{Enter}");
        await expect.poll(() => notify.mock.calls.length).toBe(attempt);
        await quietPeriod(100, "the message is spoken again");
        expect(document.activeElement).toBe(button);
        expect(notify.mock.calls).toEqual(Array(attempt).fill([message(), button]));
      }
      expect(advice).toHaveBeenCalledTimes(1);
    });

    it("in a Dialog", async () => {
      const notify = spyAnnouncements();
      vi.spyOn(console, "warn").mockImplementation(() => {});
      leaveActEnvironment();
      render(
        <Dialog.Root defaultOpen>
          <Dialog.Popup aria-label="Profile">
            <Around>
              <Sections
                keepMounted
                panels={{
                  A1: save,
                  A2: (
                    <Sections
                      keepMounted
                      valueChangeAction={(_next, details) => details.reject()}
                      panels={{ B1: <p>b</p>, B2: code }}
                    />
                  ),
                }}
              />
            </Around>
          </Dialog.Popup>
        </Dialog.Root>,
      );
      await submit();
      await settle(() => expect(document.activeElement).toBe(tab("B1")));
      await quietPeriod(100, "the message is spoken again");
      expect(notify.mock.calls).toEqual([[message(), tab("B1")]]);
    });

    it("the user has moved the focus meanwhile: nothing", async () => {
      const pending = deferred();
      answer = pending.promise;
      const { notify } = setup("C", true);
      await submit();
      await settle(() => expect(selected("B2")).toBe(true));
      tab("A2").focus();
      pending.resolve();
      await quietPeriod(150, "the focus moves, or the message is spoken");
      expect(document.activeElement).toBe(tab("A2"));
      expect(notify).not.toHaveBeenCalled();
    });

    it.each([
      [
        "its <label>",
        <label key="1">
          Name <input data-testid="code" required />
        </label>,
        "Name: ",
      ],
      ["its aria-label", <input key="2" aria-label="Nick" data-testid="code" required />, "Nick: "],
      ["no name", <input key="3" data-testid="code" required />, ""],
    ])("without a Field: %s", async (_name, field, before) => {
      const { notify } = setup("A", false, field);
      screen.getByRole("button", { name: "Save" }).focus();
      await user.keyboard("{Enter}");
      await expect.poll(() => notify.mock.calls.length).toBe(1);
      expect(notify.mock.calls[0]![0]).toBe(before + byId("code").validationMessage);
    });
  });

  it("nested Tabs, the outer tab is refused: what is on screen gets the focus", async () => {
    render(
      <Around>
        <Sections
          valueChangeAction={(_next, details) => details.reject()}
          defaultValue="B"
          keepMounted
          panels={{
            A: (
              <Sections
                keepMounted
                panels={{ A1: <p>1</p>, A2: <input data-testid="a2" required /> }}
              />
            ),
            B: (
              <>
                <input data-testid="b" required />
                {save}
              </>
            ),
          }}
        />
      </Around>,
    );
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("b")));
    expect(selected("B")).toBe(true);
  });

  it("a panel that suspends when it is shown again: reported when it is on screen", async () => {
    const pending = deferred();
    render(
      <Around>
        <Sections
          valueChangeAction={(next) => (next === "A" ? pending.promise : undefined)}
          panels={{ A: <input data-testid="a" required />, B: save }}
        />
      </Around>,
    );
    await go("B");
    await submit();
    await act(() => quietPeriod(50, "the control is focused while its panel is hidden"));
    expect(selected("A")).toBe(true);
    expect(document.activeElement).not.toBe(byId("a"));
    await act(async () => pending.resolve());
    await settle(() => expect(document.activeElement).toBe(byId("a")));
  });

  it.each(["a parent that does not follow", "details.reject()"])(
    "refused by %s: no focus move, and the next attempt asks again",
    async (how) => {
      let refuse = true;
      const asked: string[] = [];
      function App() {
        const [value, setValue] = useState("A");
        return (
          <Around>
            <Sections
              value={value}
              valueChangeAction={async (next, details) => {
                asked.push(next);
                if (!refuse || next === "B") startTransition(() => setValue(next));
                else if (how === "details.reject()") details.reject();
              }}
              panels={{ A: <input data-testid="a" required />, B: save }}
            />
          </Around>
        );
      }
      render(<App />);
      await go("B");
      await submit();
      await settle(() => expect(selected("B")).toBe(true));
      await act(() => quietPeriod(100, "the control is reported"));
      expect(asked).toEqual(["B", "A"]);
      expect(document.activeElement).not.toBe(byId("a"));
      // The user goes back by hand: nothing is left of the request.
      refuse = false;
      await go("A");
      await act(() => quietPeriod(50, "the control is reported"));
      expect(document.activeElement).toBe(tab("A"));
      await go("B");
      await submit();
      await settle(() => expect(document.activeElement).toBe(byId("a")));
    },
  );

  it.each<[string, ReactNode, () => Element | null]>([
    [
      "Checkbox",
      <Checkbox key="c" required aria-label="x" />,
      () => screen.queryByRole("checkbox", { name: "x" }),
    ],
    [
      "CheckboxGroup",
      <CheckboxGroup.Root key="c" required name="g">
        <CheckboxGroup.Item value="1" aria-label="one" />
        <CheckboxGroup.Item value="2" aria-label="two" />
      </CheckboxGroup.Root>,
      () => screen.queryByRole("checkbox", { name: "one" }),
    ],
    [
      "Select",
      <Select.Root key="s" required aria-label="x">
        <Select.Option value="">none</Select.Option>
        <Select.Option value="1">1</Select.Option>
      </Select.Root>,
      () => screen.queryByRole("combobox", { name: "x" }),
    ],
    [
      "NumberField",
      <NumberField.Root key="n" name="n" required>
        <NumberField.Input aria-label="x" />
      </NumberField.Root>,
      () => screen.queryByRole("textbox", { name: "x" }),
    ],
    [
      "MultiSelect",
      <MultiSelect.Root key="m" name="m" required>
        <MultiSelect.Trigger aria-label="x">pick</MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List aria-label="x list">
            <MultiSelect.Option value="1">1</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>,
      () => screen.queryByRole("combobox", { name: /x/ }),
    ],
    [
      "Combobox",
      <Combobox.Root key="b" name="b">
        <Combobox.Input aria-label="x" required />
        <Combobox.Popup>
          <Combobox.List aria-label="x list">
            <Combobox.Option value="1">1</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>,
      () => screen.queryByRole("combobox", { name: "x" }),
    ],
  ])("%s in a Field: the control the user sees gets the focus", async (_name, control, target) => {
    render(
      <Around>
        <Sections
          panels={{
            A: (
              <Field.Root name="x">
                {control}
                <Field.Error data-testid="error" />
              </Field.Root>
            ),
            B: save,
          }}
        />
      </Around>,
    );
    await go("B");
    await submit();
    await settle(() => {
      expect(target()).not.toBeNull();
      expect(document.activeElement).toBe(target());
      expect(byId("error")?.textContent ?? "").not.toBe("");
    });
  });

  it("StrictMode, and with `transition` on the panels", async () => {
    render(
      <StrictMode>
        <Around>
          <Tabs.Root defaultValue="A">
            <Tabs.List aria-label="t">
              <Tabs.Tab value="A">A</Tabs.Tab>
              <Tabs.Tab value="B">B</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="A" transition="fade">
              <CodeField />
            </Tabs.Panel>
            <Tabs.Panel value="B" transition="fade">
              {save}
            </Tabs.Panel>
          </Tabs.Root>
        </Around>
      </StrictMode>,
    );
    await user.type(byId("code"), "bad");
    await go("B");
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("code")));
    await settle(() => expect(byId("code-error").textContent).toBe("Not this one"));
  });
});

describe("server errors", () => {
  interface State {
    readonly errors: FormErrors;
  }
  function Server({
    answers,
    children,
    delay = 30,
  }: {
    answers: FormErrors[];
    children: ReactNode;
    delay?: number;
  }) {
    const [state, action] = useActionState<State, FormData>(
      async () => {
        await sleep(delay);
        return { errors: answers.shift() ?? {} };
      },
      { errors: {} },
    );
    return (
      <Form.Root action={action} errors={state.errors} autoReset={false}>
        {children}
      </Form.Root>
    );
  }
  const field = (name: string) => (
    <Field.Root name={name}>
      <Field.Label>{name}</Field.Label>
      <Field.Control data-testid={name} defaultValue={name} />
      <Field.Error data-testid={`${name}-error`} />
    </Field.Root>
  );
  const onB = (rest?: ReactNode) => (
    <>
      {field("b")}
      {rest}
      {save}
    </>
  );

  it("for a field in a hidden panel: its tab, its message and the focus; the unchanged form is blocked", async () => {
    const onChange = vi.fn();
    render(
      <Server answers={[{ a: "Taken" }]}>
        <Sections valueChangeAction={onChange} panels={{ A: field("a"), B: onB() }} />
      </Server>,
    );
    await go("B");
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("a")));
    expect(byId("a-error").textContent).toBe("Taken");
    expect(onChange).toHaveBeenLastCalledWith("A", expect.objectContaining({ reason: "platform" }));
    expect(onChange.mock.lastCall![1].event).toBeUndefined();
    expect(byId("a").validity.customError).toBe(true);
  });

  it("an error by the name of a control without a Field, on screen, does not stop it", async () => {
    render(
      <Server answers={[{ plain: "Nobody shows this", a: "Taken" }]}>
        <input name="plain" />
        <Sections panels={{ A: field("a"), B: onB() }} />
      </Server>,
    );
    await go("B");
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("a")));
  });

  it("the error of a hidden Field stops blocking when another tab is edited, as on screen", async () => {
    render(
      <Server answers={[{ a: "Taken" }, {}]}>
        <Sections panels={{ A: field("a"), B: onB() }} />
      </Server>,
    );
    await go("B");
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("a")));
    await go("B");
    await submit();
    // The same values: the browser blocks them, and the tab is selected again.
    await settle(() => expect(selected("A")).toBe(true));
    await go("B");
    await retype("b", "other");
    expect(byId("a").validity.valid).toBe(true);
    await submit();
    await act(() => quietPeriod(150, "tab A is selected"));
    expect(selected("B")).toBe(true);
    await go("A");
    expect(byId("a-error")).toBeNull();
  });

  it("the first by document order gets the focus, on screen or not", async () => {
    render(
      <Server
        answers={[
          { a: "A is taken", b: "B is taken" },
          { b: "B is taken", c: "C is taken" },
        ]}
      >
        <Sections panels={{ A: field("a"), B: onB(), C: field("c") }} />
      </Server>,
    );
    await go("C");
    await go("B");
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("a")));
    await retype("a", "other");
    await go("B");
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("b")));
    await act(() => quietPeriod(100, "tab C is selected"));
    expect(selected("B")).toBe(true);
  });

  it("nested Tabs", async () => {
    render(
      <Server answers={[{ a2: "Taken" }]}>
        <Sections
          panels={{ A: <Sections panels={{ A1: <p>1</p>, A2: field("a2") }} />, B: onB() }}
        />
      </Server>,
    );
    for (const name of ["A2", "A1", "B"]) await go(name);
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("a2")));
  });

  describe("a refused tab and no error on screen: the field is named and its error announced", () => {
    const refuse: TabsRootProps["valueChangeAction"] = (_next, details) => {
      if (details.reason === "platform") details.reject();
    };
    const byActivity = (name: string) => <input name={name} aria-label="Nick" defaultValue="n" />;
    it.each([
      ["a Field", field("code"), "code: Taken"],
      ["a control without a Field", byActivity("code"), "Nick: Taken"],
    ])(
      "%s, the inner Tabs refuses: the outer one stays, and Save keeps the focus",
      async (_what, control, said) => {
        const notify = spyAnnouncements();
        const advice = vi.spyOn(console, "warn").mockImplementation(() => {});
        onCleanup(() => advice.mockRestore());
        leaveActEnvironment();
        render(
          <Server answers={[{ code: "Taken" }]}>
            <Sections
              keepMounted
              panels={{
                A1: save,
                A2: (
                  <Sections
                    keepMounted
                    valueChangeAction={refuse}
                    panels={{ B1: <p>b</p>, B2: control }}
                  />
                ),
              }}
            />
          </Server>,
        );
        const button = screen.getByRole("button", { name: "Save" });
        button.focus();
        await user.keyboard("{Enter}");
        await expect.poll(() => notify.mock.calls.length).toBe(1);
        await quietPeriod(100, "the message is spoken again");
        expect(notify.mock.calls).toEqual([[said, button]]);
        expect(document.activeElement).toBe(button);
        expect(selected("A1")).toBe(true);
        expect(advice).toHaveBeenCalledTimes(1);
      },
    );

    it("Save on screen keeps the focus", async () => {
      const notify = spyAnnouncements();
      vi.spyOn(console, "warn").mockImplementation(() => {});
      leaveActEnvironment();
      render(
        <Server answers={[{ code: "Taken" }]}>
          <Sections
            keepMounted
            valueChangeAction={refuse}
            panels={{ A1: <p>a</p>, A2: field("code") }}
          />
          {save}
        </Server>,
      );
      const button = screen.getByRole("button", { name: "Save" });
      button.focus();
      await user.keyboard("{Enter}");
      await expect.poll(() => notify.mock.calls.length).toBe(1);
      await quietPeriod(100, "the focus moves");
      expect(notify.mock.calls).toEqual([["code: Taken", button]]);
      expect(document.activeElement).toBe(button);
    });
  });

  it("the error of a Field in the shown panel of a hidden Tabs goes on blocking", async () => {
    render(
      <Server answers={[{ a2: "Taken" }, {}]}>
        <Sections panels={{ A: <Sections panels={{ A2: field("a2") }} />, B: onB() }} />
      </Server>,
    );
    await go("B");
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("a2")));
    await go("B");
    await submit();
    await settle(() => expect(selected("A")).toBe(true));
    expect(byId("a2-error").textContent).toBe("Taken");
    expect(byId("a2").validity.customError).toBe(true);
  });

  it("a selection that is refused: the first error on screen gets the focus", async () => {
    render(
      <Server answers={[{ a: "Taken", b: "Taken" }]}>
        <Sections
          valueChangeAction={async (next, details) => {
            if (next === "A") details.reject();
          }}
          panels={{ A: field("a"), B: onB() }}
        />
      </Server>,
    );
    await go("B");
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("b")));
    expect(selected("B")).toBe(true);
  });

  it("a value that was changed during the flight does not bring its tab back", async () => {
    const onChange = vi.fn();
    render(
      <Server answers={[{ a: "Taken" }]} delay={600}>
        <Sections valueChangeAction={onChange} panels={{ A: field("a"), B: onB() }} />
      </Server>,
    );
    await go("B");
    await submit();
    await go("A");
    await user.type(byId("a"), "2");
    await go("B");
    onChange.mockClear();
    await act(() => quietPeriod(800, "tab A is selected"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("the same answer again, after an edit that dismissed the first one", async () => {
    render(
      <Server answers={[{ a: "Taken" }, { a: "Taken" }]} delay={0}>
        <Sections panels={{ A: field("a"), B: onB() }} />
      </Server>,
    );
    await go("B");
    await submit();
    await settle(() => expect(byId("a-error")?.textContent).toBe("Taken"));
    await retype("a", "other");
    expect(byId("a-error")).toBeNull();
    await go("B");
    await submit();
    await settle(() => expect(byId("a-error")?.textContent).toBe("Taken"));
    expect(document.activeElement).toBe(byId("a"));
  });

  // Its control is not on screen either, and no panel hides it (`type="hidden"`, or the app's CSS).
  it.each<[string, ReactNode, ReactNode]>([
    ["before the Tabs", <input type="hidden" name="id" defaultValue="1" />, null],
    ["in the selected panel", null, <input type="hidden" name="id" defaultValue="1" />],
    ["hidden by a style", <input name="id" defaultValue="1" style={{ display: "none" }} />, null],
  ])(
    "an error of a control that no panel hides does not stop the reveal: %s",
    async (_, before, inside) => {
      render(
        <Server answers={[{ id: "Gone", a: "Taken" }]}>
          {before}
          <Sections panels={{ C: onB(inside), A: field("a") }} />
        </Server>,
      );
      await go("A");
      await go("C");
      await submit();
      await settle(() => expect(document.activeElement).toBe(byId("a")));
      expect(byId("a-error").textContent).toBe("Taken");
    },
  );

  it("only such an error: the first one on screen gets the focus", async () => {
    render(
      <Server answers={[{ id: "Gone", b: "Taken" }]}>
        <input type="hidden" name="id" defaultValue="1" />
        <Sections panels={{ B: onB(), A: field("a") }} />
      </Server>,
    );
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("b")));
  });

  describe("a form inside a panel", () => {
    let answer = deferred();
    function Inside() {
      const [errors, setErrors] = useState<FormErrors>({});
      const action = async () => {
        await answer.promise;
        setErrors((before) => ({ a: before["a"] === "Taken" ? "Taken again" : "Taken" }));
      };
      const a = (
        <Form.Root action={action} errors={errors} autoReset={false}>
          {field("a")}
          {save}
        </Form.Root>
      );
      return <Sections panels={{ A: a, B: <p>b</p> }} />;
    }
    const pending = () => form().hasAttribute("data-pending");
    beforeEach(() => void (answer = deferred()));

    it("answered while another tab is on screen, back with the arrow keys: the focus stays on the tab, and the message is there", async () => {
      render(<Inside />);
      await submit();
      await user.click(tab("B"));
      await settle(() => expect(form().checkVisibility()).toBe(false));
      await act(async () => answer.resolve());
      await act(() => sleep(100));
      await user.keyboard("{ArrowLeft}");
      await settle(() => expect(byId("a-error")?.textContent).toBe("Taken"));
      await settle(() => expect(pending()).toBe(false));
      await act(() => quietPeriod(100, "the focus moves"));
      expect(document.activeElement).toBe(tab("A"));

      // The next answer finds the form on screen.
      await retype("a", "other");
      await submit();
      await settle(() => expect(byId("a-error")?.textContent).toBe("Taken again"));
      await settle(() => expect(document.activeElement).toBe(byId("a")));
    });

    it("back before the answer: the field gets the focus", async () => {
      render(<Inside />);
      await submit();
      await user.click(tab("B"));
      await settle(() => expect(form().checkVisibility()).toBe(false));
      await user.click(tab("A"));
      await settle(() => expect(form().checkVisibility()).toBe(true));
      expect(pending()).toBe(true);
      await act(async () => answer.resolve());
      await settle(() => expect(document.activeElement).toBe(byId("a")));
      expect(byId("a-error").textContent).toBe("Taken");
    });
  });
});

describe("`validate` of a Field in a hidden panel", () => {
  describe("a Field that mounts while its panel is hidden", () => {
    const Extra = ({ name = "extra" }) => (
      <Field.Root name={name} validate={(v) => (v === "" ? "Fill this in" : null)}>
        <Field.Control data-testid="extra" />
        <Field.Error data-testid="extra-error" />
      </Field.Root>
    );
    it.each(["added from the other tab", "remounted by a `key`"])("%s", async (how) => {
      const posts: Record<string, string>[] = [];
      function App() {
        const [on, setOn] = useState(false);
        const b = how.startsWith("added") ? on && <Extra /> : <Extra key={String(on)} />;
        return (
          <Around posts={posts}>
            <Sections
              panels={{
                A: (
                  <>
                    <input
                      type="checkbox"
                      data-testid="on"
                      checked={on}
                      onChange={(event) => setOn(event.target.checked)}
                    />
                    {save}
                  </>
                ),
                B: <>{b}</>,
              }}
            />
          </Around>
        );
      }
      render(<App />);
      await go("B");
      if (!how.startsWith("added")) await user.type(byId("extra"), "x");
      await go("A");
      await user.click(byId("on"));
      await settle(() => expect(entries()["extra"]).toBe(""));
      await submit();
      await settle(() => expect(document.activeElement).toBe(byId("extra")));
      expect(byId("extra-error").textContent).toBe("Fill this in");
      expect(posts).toEqual([]);
      await user.type(byId("extra"), "1");
      await go("A");
      await submit();
      await settle(() => expect(posts).toHaveLength(1));
    });
  });

  const LATE = "Ends before it starts";
  const late = (end: unknown, start: unknown) => (Number(end) < Number(start) ? LATE : null);
  function End({ children, defaultValue }: { children?: ReactNode; defaultValue?: string }) {
    return (
      <Field.Root name="end" validate={(v, data) => late(v, data.get("start"))}>
        <Field.Label>end</Field.Label>
        {children ?? <Field.Control data-testid="end" defaultValue={defaultValue} />}
        <Field.Error data-testid="end-error" />
      </Field.Root>
    );
  }
  const onB = (
    <>
      <input name="start" data-testid="start" />
      {save}
    </>
  );
  const posting = (kind: string, posts: Record<string, string>[], children: ReactNode) =>
    kind === "<form>" ? (
      <Around posts={posts}>{children}</Around>
    ) : (
      <Form.Root
        autoReset={false}
        action={(data) => void posts.push(Object.fromEntries(data) as Record<string, string>)}
      >
        {children}
      </Form.Root>
    );

  describe.each(["<form>", "Form.Root"])("%s", (kind) => {
    it("refused by a value typed in another tab: its tab, its message, nothing posted; corrected there: posted at once", async () => {
      const posts: Record<string, string>[] = [];
      render(posting(kind, posts, <Sections panels={{ A: <End />, B: onB }} />));
      await user.type(byId("end"), "5");
      await go("B");
      await user.type(byId("start"), "9");
      await submit();
      await settle(() => expect(document.activeElement).toBe(byId("end")));
      expect(selected("A")).toBe(true);
      expect(byId("end-error").textContent).toBe(LATE);
      expect(posts).toEqual([]);

      await go("B");
      await retype("start", "3");
      await submit();
      await settle(() => expect(posts).toEqual([{ end: "5", start: "3" }]));
      expect(selected("B")).toBe(true);
      // The Field on screen again agrees.
      await go("A");
      expect(byId("end-error")).toBeNull();
    });

    it.each([true, "until-found"] as const)(
      "a panel that was never shown (keepMounted: %s)",
      async (keepMounted) => {
        const posts: Record<string, string>[] = [];
        render(
          posting(
            kind,
            posts,
            <Sections keepMounted={keepMounted} panels={{ B: onB, A: <End defaultValue="5" /> }} />,
          ),
        );
        await settle(() => expect(byId("end")).not.toBeNull());
        await user.type(byId("start"), "9");
        await submit();
        await settle(() => expect(document.activeElement).toBe(byId("end")));
        expect(byId("end-error").textContent).toBe(LATE);
        expect(posts).toEqual([]);
        await go("B");
        await retype("start", "3");
        await submit();
        await settle(() => expect(posts).toHaveLength(1));
      },
    );
  });

  it("a rule that refuses the defaults of a panel that was never shown", async () => {
    const posts: Record<string, string>[] = [];
    render(
      <Around posts={posts}>
        <Sections
          keepMounted
          panels={{
            B: save,
            A: (
              <Field.Root name="x" validate={(v) => (v === "" ? "Choose one" : null)}>
                <Field.Control data-testid="x" />
                <Field.Error data-testid="x-error" />
              </Field.Root>
            ),
          }}
        />
      </Around>,
    );
    await settle(() => expect(byId("x").validity.valid).toBe(false));
    await submit();
    await settle(() => expect(document.activeElement).toBe(byId("x")));
    expect(byId("x-error").textContent).toBe("Choose one");
    expect(posts).toEqual([]);
  });

  it("Tabs inside a panel that was never shown", async () => {
    const field = (name: string) => (
      <Field.Root name={name} validate={(v) => (v === "" ? "Fill this in" : null)}>
        <Field.Control data-testid={name} />
      </Field.Root>
    );
    render(
      <Around>
        <Sections
          keepMounted
          panels={{
            B: save,
            A: <Sections keepMounted panels={{ X: field("x"), Y: field("y") }} />,
          }}
        />
      </Around>,
    );
    await settle(() => {
      expect(byId("x").validationMessage).toBe("Fill this in");
      expect(byId("y").validationMessage).toBe("Fill this in");
    });
  });

  /** Each posts `end` through an element of its own kind. */
  const controls: [string, ReactNode][] = [
    ["TextField", <TextField defaultValue="5" />],
    [
      "NumberField",
      <NumberField.Root defaultValue={5}>
        <NumberField.Input />
      </NumberField.Root>,
    ],
    [
      "Slider",
      <Slider.Root defaultValue={5} max={10}>
        <Slider.Track>
          <Slider.Thumb />
        </Slider.Track>
      </Slider.Root>,
    ],
    [
      "Select",
      <Select.Root defaultValue="5">
        <Select.Option value="5">5</Select.Option>
      </Select.Root>,
    ],
    [
      "Combobox",
      <Combobox.Root defaultValue="5">
        <Combobox.Input />
        <Combobox.Popup>
          <Combobox.List>
            <Combobox.Option value="5">5</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>,
    ],
    [
      "MultiSelect",
      <MultiSelect.Root defaultValue={["5"]}>
        <MultiSelect.Trigger>5</MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List>
            <MultiSelect.Option value="5">5</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>,
    ],
    [
      "CheckboxGroup",
      <CheckboxGroup.Root defaultValue={["5"]}>
        <CheckboxGroup.Item value="5" aria-label="5" />
      </CheckboxGroup.Root>,
    ],
  ];
  describe.each(["visited", "never shown"])("in a panel that was %s", (how) => {
    it.each(controls)("%s", async (_name, control) => {
      const posts: Record<string, string>[] = [];
      const a = <End>{control}</End>;
      const panels: Record<string, ReactNode> =
        how === "visited" ? { A: a, B: onB } : { B: onB, A: a };
      render(
        <Around posts={posts}>
          <Sections keepMounted panels={panels} />
        </Around>,
      );
      await settle(() => expect(entries()["end"]).toBe("5"));
      if (how === "visited") await go("B");
      await user.type(byId("start"), "9");
      await submit();
      await settle(() => expect(selected("A")).toBe(true));
      await settle(() => expect(byId("end-error")?.textContent).toBe(LATE));
      expect(posts).toEqual([]);
      await go("B");
      await retype("start", "3");
      await submit();
      await settle(() => expect(posts).toHaveLength(1));
    });
  });

  it("a library control in the other tab, which changes with no event (a step button)", async () => {
    const posts: Record<string, string>[] = [];
    render(
      posting(
        "Form.Root",
        posts,
        <Sections
          panels={{
            A: <End defaultValue="5" />,
            B: (
              <>
                <NumberField.Root name="start" defaultValue={5}>
                  <NumberField.Input aria-label="start" />
                  <NumberField.Increment data-testid="inc" />
                </NumberField.Root>
                {save}
              </>
            ),
          }}
        />,
      ),
    );
    await go("B");
    await user.click(byId("inc"));
    await settle(() => expect(entries()["start"]).toBe("6"));
    await submit();
    await settle(() => expect(selected("A")).toBe(true));
    expect(posts).toEqual([]);
  });

  it("a rule that reads React state, changed from another tab and by the hidden panel itself", async () => {
    const posts: Record<string, string>[] = [];
    let setLimit!: (n: number) => void;
    function Limited({ start }: { start: string }) {
      const [limit, set] = useState(100);
      setLimit = set;
      return (
        <Field.Root
          name="end"
          validate={(v) => late(v, start) ?? (Number(v) > limit ? "Too much" : null)}
        >
          <Field.Control data-testid="end" defaultValue="5" />
          <Field.Error data-testid="end-error" />
        </Field.Root>
      );
    }
    function App() {
      const [start, setStart] = useState("");
      return (
        <Around posts={posts}>
          <Sections
            panels={{
              A: <Limited start={start} />,
              B: (
                <>
                  <input
                    data-testid="start"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                  {save}
                </>
              ),
            }}
          />
        </Around>
      );
    }
    render(<App />);
    await go("B");
    await user.type(byId("start"), "9");
    await settle(() => expect(byId("end").validationMessage).toBe(LATE));
    await submit();
    await settle(() => expect(byId("end-error")?.textContent).toBe(LATE));
    await go("B");
    await retype("start", "3");
    await settle(() => expect(byId("end").validationMessage).toBe(""));
    await act(async () => setLimit(4));
    await settle(() => expect(byId("end").validationMessage).toBe("Too much"));
    await submit();
    await settle(() => expect(selected("A")).toBe(true));
    expect(posts).toEqual([]);
  });

  it("a read-only Field blocks nothing", async () => {
    const posts: Record<string, string>[] = [];
    const field = (name: string, own: boolean) => (
      <Field.Root name={name} readOnly={!own} validate={() => "No"}>
        <Select.Root aria-label={name} readOnly={own} defaultValue="1">
          <Select.Option value="1">1</Select.Option>
        </Select.Root>
      </Field.Root>
    );
    for (const order of ["A,B", "B,A"]) {
      const panels: Record<string, ReactNode> = {};
      for (const name of order.split(","))
        panels[name] =
          name === "A"
            ? [field("x", true), field("y", false)].map((f, i) => <p key={i}>{f}</p>)
            : onB;
      const { unmount } = render(
        <Around posts={posts}>
          <Sections keepMounted panels={panels} />
        </Around>,
      );
      await settle(() => expect(entries()["y"]).toBe("1"));
      if (order === "A,B") await go("B");
      await user.type(byId("start"), "1");
      await submit();
      unmount();
    }
    expect(posts).toHaveLength(2);
  });
});

describe("a save that ends while its panel is hidden", () => {
  it.each(["TextField", "NumberField"] as const)(
    "%s: a refusal keeps the draft, `data-unsaved` and the Field's message; nothing is saved again",
    async (which) => {
      const answer = deferred();
      const calls: unknown[] = [];
      const refuse = async (next: unknown, details: { keepDraft(message?: string): void }) => {
        calls.push(next);
        await answer.promise;
        details.keepDraft("Not saved");
      };
      render(
        <Sections
          panels={{
            A: (
              <Field.Root>
                <Field.Label>x</Field.Label>
                {which === "TextField" ? (
                  <TextField data-testid="x" defaultValue="1" valueCommitAction={refuse} />
                ) : (
                  <NumberField.Root defaultValue={1} valueCommitAction={refuse}>
                    <NumberField.Input data-testid="x" />
                  </NumberField.Root>
                )}
                <Field.Error data-testid="error" />
              </Field.Root>
            ),
            B: "b",
          }}
        />,
      );
      await retype("x", "2");
      await go("B");
      expect(calls).toHaveLength(1);
      await act(async () => answer.resolve());
      await go("A");
      expect(byId("x").value).toBe("2");
      expect(document.querySelector("[data-unsaved]")).not.toBeNull();
      expect(byId("error").textContent).toBe("Not saved");
      // Away and back once more, with the draft at rest.
      await go("B");
      await go("A");
      expect(byId("x").value).toBe("2");
      expect(byId("error").textContent).toBe("Not saved");
      await act(() => quietPeriod(50, "the draft is saved with no act of the user"));
      expect(calls).toHaveLength(1);
      // The commit key tries again.
      await user.click(byId("x"));
      await user.keyboard("{Enter}");
      expect(calls).toHaveLength(2);
    },
  );

  it("a failure is reported once, and the draft is there on return", async () => {
    const answer = deferred();
    const errors = errorProbe();
    const failure = new Error("offline");
    silenceErrors();
    render(
      <ErrorWatch probe={errors}>
        <Sections
          panels={{
            A: (
              <TextField
                aria-label="x"
                data-testid="x"
                defaultValue="1"
                valueCommitAction={() => answer.promise}
              />
            ),
            B: "b",
          }}
        />
      </ErrorWatch>,
    );
    await retype("x", "2");
    await go("B");
    await act(async () => answer.reject(failure));
    expectReported(errors, failure);
    await go("A");
    expect(byId("x").value).toBe("2");
    expect(byId("x").hasAttribute("data-unsaved")).toBe(true);
    expectReported(errors, failure);
  });
});

function Volume({ name, ...rest }: { name: string; value?: number; defaultValue?: number }) {
  return (
    <Slider.Root name={name} {...rest}>
      <Slider.Track>
        <Slider.Thumb aria-label={name} />
      </Slider.Track>
    </Slider.Root>
  );
}
const slider = (name: string) => document.querySelector<HTMLInputElement>(`input[name=${name}]`)!;
const increase = async (name: string) => {
  await act(async () => slider(name).focus());
  await user.keyboard("{ArrowRight}");
};

describe("a reset of the form around the Tabs", () => {
  function Local() {
    const [count, setCount] = useState(0);
    return (
      <button type="button" data-testid="local" onClick={() => setCount(count + 1)}>
        {count}
      </button>
    );
  }

  it.each([undefined, true])(
    "keepMounted=%s: the hidden panels are at their defaults a microtask later",
    async (keepMounted) => {
      let setDefault!: (value: number) => void;
      function App() {
        const [value, set] = useState(10);
        setDefault = set;
        return (
          <Around>
            <Sections
              keepMounted={keepMounted}
              panels={{
                A: (
                  <>
                    <Volume name="vol" defaultValue={value} />
                    <Volume name="controlled" value={70} />
                    <input name="plain" defaultValue="p" data-testid="plain" />
                    <Local />
                  </>
                ),
                B: (
                  <>
                    <input name="b" defaultValue="b" data-testid="b" />
                    <input type="hidden" name="seen" />
                  </>
                ),
              }}
            />
          </Around>
        );
      }
      render(<App />);
      await increase("vol");
      await user.type(byId("plain"), "!");
      await user.click(byId("local"));
      await act(async () => setDefault(40));
      await go("B");
      await user.type(byId("b"), "!");
      const held = { vol: "11", controlled: "70", plain: "p!", b: "b!", seen: "" };
      expect(entries()).toEqual(held);
      const fresh = { vol: "40", controlled: "70", plain: "p", b: "b", seen: "" };
      const element = byId("plain");

      // Cancelled: nothing changes.
      const cancel = (event: Event) => event.preventDefault();
      form().addEventListener("reset", cancel, { once: true });
      await act(async () => form().reset());
      expect(entries()).toEqual(held);

      await act(async () => {
        form().reset();
        await Promise.resolve();
        await Promise.resolve();
        expect(entries()).toEqual(fresh);
      });
      await sleep(50);
      expect(entries()).toEqual(fresh);
      await go("A");
      expect(entries()).toEqual(fresh);
      // As on screen: nothing was mounted again.
      expect(byId("plain")).toBe(element);
      expect(byId("local").textContent).toBe("1");
    },
  );

  it.each(["validate", "required"])(
    "a field in a hidden panel is empty again, and `%s` blocks",
    async (rule) => {
      const posts: Record<string, string>[] = [];
      const props = rule === "required" ? { required: true } : {};
      const validate = (v: string) => (rule === "validate" && v === "" ? "Fill this in" : null);
      const a = (
        <Field.Root name="x" validate={validate} {...props}>
          <Field.Control data-testid="x" />
          <Field.Error data-testid="x-error" />
        </Field.Root>
      );
      render(
        <Around posts={posts}>
          <Sections keepMounted panels={{ A: a, B: save }} />
        </Around>,
      );
      await user.type(byId("x"), "1");
      await go("B");
      expect(byId("x").validity.valid).toBe(true);
      await act(async () => form().reset());
      await settle(() => {
        expect(byId("x").value).toBe("");
        expect(byId("x").validity.valid).toBe(false);
      });
      await submit();
      await settle(() => expect(document.activeElement).toBe(byId("x")));
      expect(byId("x-error").textContent).not.toBe("");
      expect(posts).toEqual([]);
    },
  );

  it("a click on a reset button", async () => {
    render(
      <Around>
        <Sections
          panels={{
            A: <Volume name="vol" defaultValue={10} />,
            B: <button type="reset">Reset</button>,
          }}
        />
      </Around>,
    );
    await increase("vol");
    await go("B");
    await user.click(screen.getByRole("button", { name: "Reset" }));
    await settle(() => expect(entries()).toEqual({ vol: "10" }));
    await go("A");
    expect(slider("vol").value).toBe("10");
  });

  it.each(["<form action>", "Form.Root autoReset"])(
    "%s: the second record holds nothing of the first",
    async (which) => {
      const errors = vi.spyOn(console, "error");
      const posts: Record<string, string>[] = [];
      const action = async (data: FormData) => {
        posts.push(Object.fromEntries(data) as Record<string, string>);
        await sleep(20);
      };
      const content = (
        <Sections
          keepMounted
          panels={{
            A: <Volume name="vol" defaultValue={10} />,
            B: (
              <>
                <input name="b" data-testid="b" />
                {save}
              </>
            ),
          }}
        />
      );
      render(
        which === "<form action>" ? (
          <form action={action}>{content}</form>
        ) : (
          <Form.Root action={action}>{content}</Form.Root>
        ),
      );
      await increase("vol");
      await go("B");
      await user.type(byId("b"), "1");
      await submit();
      await settle(() => expect(entries()).toEqual({ vol: "10", b: "" }));
      await user.type(byId("b"), "2");
      await submit();
      expect(posts).toEqual([
        { vol: "11", b: "1" },
        { vol: "10", b: "2" },
      ]);
      expect(errors).not.toHaveBeenCalled();
    },
  );

  it("a form inside a panel resets nothing outside; Tabs in it reset their hidden panels", async () => {
    render(
      <Sections
        panels={{
          A: <Volume name="outside" defaultValue={10} />,
          B: (
            <Around>
              <Sections
                panels={{
                  B1: <Volume name="inside" defaultValue={10} />,
                  B2: <button type="reset">Reset</button>,
                }}
              />
            </Around>
          ),
        }}
      />,
    );
    await increase("outside");
    await go("B");
    await increase("inside");
    await go("B2");
    await user.click(screen.getByRole("button", { name: "Reset" }));
    await settle(() => expect(slider("inside").value).toBe("10"));
    expect(slider("outside").value).toBe("11");
  });

  it("an action pending in a hidden panel reports its failure after a reset", async () => {
    const answer = deferred();
    const errors = errorProbe();
    const failure = new Error("offline");
    // The reset is a change too, with an action of its own.
    const action = vi.fn(async () => {}).mockImplementationOnce(() => answer.promise);
    silenceErrors();
    render(
      <ErrorWatch probe={errors}>
        <Around>
          <Sections
            panels={{
              A: <Checkbox aria-label="x" checkedChangeAction={action} />,
              B: "b",
            }}
          />
        </Around>
      </ErrorWatch>,
    );
    await user.click(screen.getByRole("checkbox"));
    await go("B");
    await act(async () => form().reset());
    await act(async () => answer.reject(failure));
    expectReported(errors, failure);
  });
});
