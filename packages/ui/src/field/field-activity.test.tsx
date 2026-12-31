// A Field under an `<Activity>` of the app's own (field-form.md 2.6): it does nothing while hidden,
// and its control goes on as it was.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity, useActionState } from "react";
import { describe, expect, it, vi } from "vitest";
import { flushTasks } from "../__tests__/helpers.js";
import { Form } from "../form/index.js";
import { Field } from "./index.js";

type Mode = "visible" | "hidden";
const input = (name: string) => document.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
const type = async (name: string, value: string) => {
  fireEvent.input(input(name), { target: { value } });
  await flushTasks(2);
};
const notBad = vi.fn((_: string, data: FormData) => (data.get("other") === "bad" ? "No" : null));

describe.each(["form", "Form.Root"])("%s", (kind) => {
  function App({ mode = "visible", show = true }: { mode?: Mode; show?: boolean }) {
    const children = (
      <>
        <input name="other" aria-label="other" />
        <Activity mode={mode}>
          {show && (
            <Field.Root name="x" validate={notBad}>
              <Field.Control aria-label="x" />
              <Field.Error data-testid="error" />
            </Field.Root>
          )}
        </Activity>
      </>
    );
    return kind === "form" ? (
      <form>{children}</form>
    ) : (
      <Form.Root action={() => {}}>{children}</Form.Root>
    );
  }

  it("keeps the validity it had at the hide, and reads its rule again when it is shown", async () => {
    const { rerender } = render(<App />);
    await type("other", "bad");
    expect(input("x").validationMessage).toBe("No");
    rerender(<App mode="hidden" />);
    expect(input("x").validationMessage).toBe("No");
    notBad.mockClear();
    await type("other", "good");
    expect(notBad).not.toHaveBeenCalled();
    expect(input("x").validationMessage).toBe("No");
    rerender(<App />);
    expect(input("x").validationMessage).toBe("");

    rerender(<App mode="hidden" />);
    await type("other", "bad");
    expect(input("x").validationMessage).toBe("");
    rerender(<App />);
    expect(input("x").validationMessage).toBe("No");
  });

  it("an unmount while hidden clears the element", async () => {
    const { rerender } = render(<App />);
    await type("other", "bad");
    rerender(<App mode="hidden" />);
    const element = input("x");
    expect(element.validationMessage).toBe("No");
    rerender(<App mode="hidden" show={false} />);
    expect(element.isConnected).toBe(false);
    expect(element.validationMessage).toBe("");
  });

  it("hidden right after an edit: the rule does not run", async () => {
    const { rerender } = render(<App />);
    fireEvent.input(input("other"), { target: { value: "2" } });
    rerender(<App mode="hidden" />);
    notBad.mockClear();
    await flushTasks(3);
    expect(notBad).not.toHaveBeenCalled();
  });
});

it("a server error blocks while hidden, until its Field is shown again", async () => {
  const errors = { x: "Taken" };
  const app = (mode: Mode) => (
    <Form.Root errors={errors} action={() => {}} data-testid="form">
      <input name="other" defaultValue="1" />
      <Activity mode={mode}>
        <Field.Root name="x">
          <Field.Control aria-label="x" defaultValue="1" />
        </Field.Root>
      </Activity>
    </Form.Root>
  );
  const { rerender } = render(app("visible"));
  expect(input("x").validationMessage).toBe("Taken");
  rerender(app("hidden"));
  await type("other", "2");
  expect(input("x").validationMessage).toBe("Taken");
  await act(async () => rerender(app("visible")));
  await flushTasks(2);
  expect(input("x").validationMessage).toBe("");
  expect(screen.getByTestId("form")).toBeInTheDocument();
});

it("hidden right after an edit: the next server error blocks and gets the focus", async () => {
  function App({ mode }: { mode: Mode }) {
    const [errors, submit] = useActionState(async () => ({ x: "Taken" }), { x: "At first" });
    return (
      <Form.Root errors={errors} action={submit} data-testid="form">
        <Activity mode={mode}>
          <Field.Root name="x">
            <Field.Control aria-label="x" defaultValue="1" />
          </Field.Root>
        </Activity>
      </Form.Root>
    );
  }
  const { rerender } = render(<App mode="visible" />);
  fireEvent.input(input("x"), { target: { value: "2" } });
  rerender(<App mode="hidden" />);
  rerender(<App mode="visible" />);
  await flushTasks(2);
  await act(async () => screen.getByTestId<HTMLFormElement>("form").requestSubmit());
  await flushTasks(2);
  expect(input("x").validationMessage).toBe("Taken");
  expect(input("x")).toHaveFocus();
});
