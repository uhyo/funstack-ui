// Combobox tests (jsdom), mapped to design/components/combobox.md section 12.1: mount
// reconciliation, form reset, a Combobox inside a Field.
// Split by topic from combobox.test.tsx, whose header lists what only the browser tests cover;
// the harness is src/__tests__/combobox-harness.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { StrictMode } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deferred,
  expectNotPending,
  expectPending,
  renderBoth,
  setupUser,
  flushTasks,
  hydrateFromServer,
} from "../__tests__/helpers.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import type { FormErrors } from "../form/index.js";
import { Combobox } from "./index.js";
import type { ComboboxRootSingleProps } from "./index.js";
import {
  Harness,
  ValueHarness,
  TextHarness,
  input,
  list,
  option,
  isOpen,
  optionTexts,
  hidden,
  typeText,
} from "../__tests__/combobox-harness.js";
import type { ValueAction, TextAction, OpenAction } from "../__tests__/combobox-harness.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("Combobox", () => {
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
});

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
    await user.keyboard("{Enter}");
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

// Design 11.1.1. The submissions themselves, with the browser's message, are in
// combobox-post.browser.test.tsx.
describe("the text on screen and the form", () => {
  const FRANCE = { name: "country", defaultValue: "fr", defaultInputValue: "France" } as const;
  const MESSAGE = (() => {
    const select = document.createElement("select");
    select.required = true;
    return select.validationMessage;
  })();

  it("has an English text where the browser gives no message", async () => {
    const message = vi
      .spyOn(HTMLSelectElement.prototype, "validationMessage", "get")
      .mockReturnValue("");
    try {
      const user = setupUser();
      render(<Harness root={FRANCE} />);
      await typeText(user, "x");
      expect(input().validationMessage).toBe("Select an option from the list.");
    } finally {
      message.mockRestore();
    }
  });

  it("a search refuses with the browser's message of a select; an edit back to the label meets it", async () => {
    const user = setupUser();
    render(<Harness root={FRANCE} />);
    await user.clear(input());
    await typeText(user, "Ja");
    expect(input().validationMessage).toBe(MESSAGE);
    expect(hidden()).toHaveValue("fr");
    await user.clear(input());
    expect(input().validity.valid).toBe(true);
    expect(hidden()).toHaveValue("");
    await typeText(user, "France");
    expect(input().validity.valid).toBe(true);
    expect(hidden()).toHaveValue("fr");
  });

  describe("without a name", () => {
    const root = (
      <Combobox.Root defaultValue="fr" defaultInputValue="France">
        <Combobox.Input data-testid="input" aria-label="Country" />
      </Combobox.Root>
    );
    it("a search does not refuse the form: nothing is posted", async () => {
      const user = setupUser();
      render(root);
      await user.type(input(), "x");
      expect(input().validity.valid).toBe(true);
    });

    it("it does where the Input is required", async () => {
      const user = setupUser();
      render(
        <Combobox.Root defaultValue="fr" defaultInputValue="France">
          <Combobox.Input data-testid="input" aria-label="Country" required />
        </Combobox.Root>,
      );
      await user.type(input(), "x");
      expect(input().validationMessage).toBe(MESSAGE);
    });

    it("it does in a Field", async () => {
      const user = setupUser();
      render(<Field.Root>{root}</Field.Root>);
      await user.type(input(), "x");
      expect(input().validationMessage).toBe(MESSAGE);
    });
  });

  it.each([{ readOnly: true }, { disabled: true }])("%j: a search is not refused", async (lock) => {
    const user = setupUser();
    const { rerender } = render(<Harness root={FRANCE} />);
    await typeText(user, "x");
    expect(input().validity.customError).toBe(true);
    rerender(<Harness root={{ ...FRANCE, ...lock }} />);
    await flushTasks(1);
    expect(input().validity.customError).toBe(false);
    expect(hidden()).toHaveValue("fr");
  });

  it("Field.Error's function sees badInput alone; validate is not run for a search", async () => {
    const user = setupUser();
    const validate = vi.fn(() => "From validate");
    render(
      <form data-testid="form" onSubmit={(event) => event.preventDefault()}>
        <Field.Root name="country" validate={validate}>
          <Combobox.Root defaultValue="fr" defaultInputValue="France">
            <Combobox.Input data-testid="input" aria-label="Country" />
            <Combobox.Popup data-testid="popup">
              <Combobox.List aria-label="Country">
                {() => <Combobox.Option value="fr">France</Combobox.Option>}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Root>
          <Field.Error data-testid="error">
            {({ validity }) =>
              `badInput ${validity?.badInput} customError ${validity?.customError}`
            }
          </Field.Error>
        </Field.Root>
      </form>,
    );
    await typeText(user, "x");
    validate.mockClear();
    expect(screen.queryByTestId("error")).toBeNull();
    await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
    expect(screen.getByTestId("error")).toHaveTextContent("badInput true customError false");
    expect(validate).not.toHaveBeenCalled();
  });

  renderBoth("an emptied input", (mode) => {
    it("dispatches null when the focus leaves", async () => {
      const user = setupUser();
      const action = vi.fn<ValueAction>();
      render(<ValueHarness mode={mode} action={action} root={FRANCE} />);
      await user.clear(input());
      await user.click(screen.getByTestId("elsewhere"));
      await flushTasks(2);
      expect(action.mock.calls.map(([next, d]) => [next, d.reason, d.custom])).toEqual([
        [null, "activate", false],
      ]);
      expect(input()).toHaveValue("");
      expect(hidden()).toHaveValue("");
    });
  });

  it("an emptied input with a parent that does not adopt null", async () => {
    const user = setupUser();
    const action = vi.fn();
    render(
      <Harness
        root={{
          name: "country",
          value: "fr",
          defaultInputValue: "France",
          valueChangeAction: (next) => action(next),
        }}
      />,
    );
    await user.clear(input());
    await user.click(screen.getByTestId("elsewhere"));
    await flushTasks(2);
    expect(action.mock.calls).toEqual([[null]]);
    // The rollback: the label is back, and the value with it.
    expect([input().value, hidden()?.value]).toEqual(["France", "fr"]);
  });

  renderBoth("clearing the text to search again", (mode) => {
    it.each([false, true])(
      "saves the pick only, not null on the way (allowCustomValue %s)",
      async (allowCustomValue) => {
        const user = setupUser();
        const action = vi.fn<ValueAction>();
        render(<ValueHarness mode={mode} action={action} root={{ ...FRANCE, allowCustomValue }} />);
        await user.clear(input());
        await flushTasks(2);
        // The Trigger keeps the focus in the Input; so does a press on the list.
        await user.click(screen.getByTestId("trigger"));
        await flushTasks(2);
        await typeText(user, "Jap");
        await user.clear(input());
        await typeText(user, "Jam");
        await user.click(option("jm"));
        await flushTasks(2);
        expect(action.mock.calls.map(([next]) => next)).toEqual(["jm"]);
        expect(hidden()).toHaveValue("jm");
      },
    );

    it("the window losing the focus is not leaving the field", async () => {
      const user = setupUser();
      const action = vi.fn<ValueAction>();
      render(<ValueHarness mode={mode} action={action} root={FRANCE} />);
      await user.clear(input());
      // The document keeps its active element then.
      fireEvent.blur(input());
      await flushTasks(3);
      expect(action).not.toHaveBeenCalled();
    });
  });

  it("Clear and then the focus leaving: null once", async () => {
    const user = setupUser();
    const action = vi.fn<ValueAction>();
    render(<ValueHarness mode="uncontrolled" action={action} root={FRANCE} />);
    await user.click(screen.getByTestId("clear"));
    await flushTasks(2);
    await user.click(screen.getByTestId("elsewhere"));
    await flushTasks(2);
    expect(action.mock.calls.map(([next]) => next)).toEqual([null]);
    expect(hidden()).toHaveValue("");
  });

  it.each(["x", ""])(
    'a reset with "%s" on screen: the form is valid, and posts the default',
    async (text) => {
      const user = setupUser();
      render(
        <form data-testid="form">
          <Harness root={FRANCE} />
        </form>,
      );
      await user.clear(input());
      if (text !== "") await typeText(user, text);
      await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
      await flushTasks(2);
      expect(input()).toHaveValue("France");
      expect(input().validity.valid).toBe(true);
      expect(hidden()).toHaveValue("fr");
    },
  );

  describe("a controlled parent takes the selection away, and the label stays", () => {
    const setup = async (allowCustomValue: boolean, required: boolean) => {
      const action = vi.fn();
      const posts: unknown[] = [];
      const ui = (value: string | null) => (
        <form
          data-testid="form"
          onSubmit={(event) => {
            event.preventDefault();
            posts.push(new FormData(event.currentTarget).get("country"));
          }}
        >
          <Combobox.Root
            name="country"
            value={value}
            defaultInputValue="France"
            allowCustomValue={allowCustomValue}
            valueChangeAction={(next) => action(next)}
          >
            <Combobox.Input data-testid="input" aria-label="Country" required={required} />
          </Combobox.Root>
        </form>
      );
      const { rerender } = render(ui("fr"));
      rerender(ui(null));
      await flushTasks(1);
      expect(input()).toHaveValue("France");
      await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
      return { action, posts };
    };

    it.each([true, false])("without allowCustomValue: refused (required %s)", async (required) => {
      const { action, posts } = await setup(false, required);
      expect(posts).toEqual([]);
      expect(input().validationMessage).toBe(MESSAGE);
      expect(action).not.toHaveBeenCalled();
    });

    it.each([true, false])("with it: posts the text (required %s)", async (required) => {
      const { action, posts } = await setup(true, required);
      expect(posts).toEqual(["France"]);
      expect(action.mock.calls).toEqual([["France"]]);
    });
  });

  it("outside a Field: a message of the app outlives a search, and refuses too", async () => {
    const user = setupUser();
    render(<Harness root={FRANCE} />);
    input().setCustomValidity("From the app");
    await typeText(user, "x");
    expect(input().validationMessage).toBe("From the app");
    await user.click(screen.getByTestId("elsewhere"));
    await flushTasks(2);
    expect(input()).toHaveValue("France");
    expect(input().validationMessage).toBe("From the app");
    input().setCustomValidity("");
    await typeText(user, "x");
    expect(input().validationMessage).toBe(MESSAGE);
  });

  it("an app that clears the message at every input does not let a search through", async () => {
    const user = setupUser();
    render(
      <form onInput={(event) => (event.target as HTMLInputElement).setCustomValidity("")}>
        <Harness root={FRANCE} />
      </form>,
    );
    await typeText(user, "xy");
    expect(input().validationMessage).toBe(MESSAGE);
  });

  it.each(["country", undefined])(
    "free text committed by the submission is no edit after it: the form is reset (name %s)",
    async (name) => {
      const user = setupUser();
      const action = vi.fn();
      const onReset = vi.fn();
      render(
        <Form.Root data-testid="form" action={() => action()} onReset={onReset}>
          <Combobox.Root name={name} allowCustomValue>
            <Combobox.Input data-testid="input" aria-label="Country" />
          </Combobox.Root>
        </Form.Root>,
      );
      await user.type(input(), "zz");
      await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(onReset).toHaveBeenCalledTimes(1);
      expect(input()).toHaveValue("");
    },
  );

  it("a search typed before hydration refuses after the mount", async () => {
    await hydrateFromServer(<Harness root={FRANCE} />, {
      mutate: (c) => {
        c.querySelector<HTMLInputElement>('[role="combobox"]')!.value = "Ja";
      },
      flush: () => flushTasks(2),
    });
    expect(input()).toHaveValue("Ja");
    expect(input().validationMessage).toBe(MESSAGE);
    expect(hidden()).toHaveValue("fr");
  });
});
