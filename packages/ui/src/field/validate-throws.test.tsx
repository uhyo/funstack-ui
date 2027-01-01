// A `validate` that throws where React runs it, in a layout effect (field-form.md 2.1, #351): the error is
// reported and the page stays.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { onCleanup } from "../__tests__/cleanups.js";
import { Button } from "../button/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Form } from "../form/index.js";
import { Field } from "./index.js";

const failure = new Error("a bug in the rule");
let broken = false;
const report = vi.fn();
const rule = (value: string) => {
  if (broken) throw failure;
  return value === "bad" ? "Refused" : null;
};
const input = () => screen.getByLabelText<HTMLInputElement>("a");

beforeEach(() => {
  broken = false;
  report.mockClear();
  vi.stubGlobal("reportError", report);
  onCleanup(() => vi.unstubAllGlobals());
});

/** `inline`: the rule is a new function in every render. */
interface AppProps {
  inline?: boolean;
  value?: string;
  autoReset?: boolean;
}
function App({ inline = false, value = "good", autoReset = false }: AppProps) {
  const [count, setCount] = useState(0);
  return (
    <Form.Root autoReset={autoReset} action={async () => {}}>
      <Field.Root name="a" validate={inline ? (next) => rule(next) : rule}>
        <Field.Control aria-label="a" defaultValue={value} />
        <Field.Error data-testid="error" />
      </Field.Root>
      <button type="button" onClick={() => setCount(count + 1)}>
        Render {count}
      </button>
      <button type="submit">Save</button>
    </Form.Root>
  );
}
const click = (name: RegExp) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name })));

describe("a `validate` that throws in an effect", () => {
  it("when the form settles", async () => {
    render(<App />);
    broken = true;
    await click(/Save/);
    expect(input().value).toBe("good");
    // Once by the check at the submission, once by the effect.
    expect(report.mock.calls).toEqual([[failure], [failure]]);
  });

  it("when React commits a success that another save held, and the form is reset", async () => {
    const other = Promise.withResolvers<void>();
    // Only in the commit: the check after the reset is an event's, and its error an uncaught one.
    report.mockImplementationOnce(() => void (broken = false));
    render(
      <>
        <Button action={() => other.promise}>Other</Button>
        <App autoReset />
      </>,
    );
    await click(/Other/);
    fireEvent.change(input(), { target: { value: "new" } });
    await click(/Save/);
    expect(input().value).toBe("new");
    broken = true;
    await act(async () => other.resolve());
    expect(input().value).toBe("good");
    expect(report.mock.calls).toEqual([[failure]]);
    expect(screen.getByRole("button", { name: /Save/ })).toBeInTheDocument();
  });

  it("at mount, and in StrictMode", () => {
    broken = true;
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    expect(input().validity.valid).toBe(true);
    expect(report.mock.calls).toEqual([[failure]]);
  });

  it("an inline rule: reported once, and again after it has answered", async () => {
    render(<App inline />);
    broken = true;
    for (let i = 0; i < 3; i++) await click(/Render/);
    expect(report).toHaveBeenCalledTimes(1);
    broken = false;
    await click(/Render/);
    broken = true;
    await click(/Render/);
    expect(report).toHaveBeenCalledTimes(2);
  });

  it("the message from before goes, as the rule has no answer", async () => {
    render(<App inline value="bad" />);
    expect(input().validationMessage).toBe("Refused");
    broken = true;
    await click(/Render/);
    expect(input().validity.valid).toBe(true);
    broken = false;
    await click(/Render/);
    expect(input().validationMessage).toBe("Refused");
  });

  it.each(["its own Field", "another Field"])(
    "a change that fires no event, of a control in %s",
    async (where) => {
      const own = where === "its own Field";
      const text = (
        <Field.Root key="a" name="a" {...(!own && { validate: rule })}>
          <Field.Control aria-label="a" />
        </Field.Root>
      );
      function Group() {
        const [values, setValues] = useState<readonly string[]>([]);
        return (
          <>
            <Field.Root name="g" {...(own && { validate: rule })}>
              <CheckboxGroup.Root value={values} valueChangeAction={setValues}>
                <CheckboxGroup.Item value="1" aria-label="one" />
              </CheckboxGroup.Root>
            </Field.Root>
            <button type="button" onClick={() => setValues(["1"])}>
              All
            </button>
          </>
        );
      }
      render(
        <Form.Root action={() => {}}>
          <Group />
          {text}
        </Form.Root>,
      );
      broken = true;
      await click(/All/);
      expect(screen.getByLabelText("one")).toBeChecked();
      expect(report.mock.calls).toEqual([[failure]]);
    },
  );
});
