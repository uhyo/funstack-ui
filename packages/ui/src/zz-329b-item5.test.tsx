// proto/329b item 5: useActionState above a form that is mounted again.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useActionState, useState } from "react";
import { expect, it } from "vitest";
import { Field } from "./field/index.js";
import { Form } from "./form/index.js";

it("329b item 5: a form mounted again does not show the errors of the one before", async () => {
  function App() {
    const [show, setShow] = useState(true);
    const [state, formAction] = useActionState(
      async (_prev: { errors?: Record<string, string> }, data: FormData) =>
        data.get("email") === "ok" ? {} : { errors: { email: "Taken" } },
      {},
    );
    return (
      <>
        <button onClick={() => setShow(!show)}>toggle</button>
        {show && (
          <Form.Root action={formAction} errors={state.errors}>
            <Field.Root name="email">
              <Field.Label>email</Field.Label>
              <Field.Control data-testid="c" />
              <Field.Error data-testid="e" />
            </Field.Root>
            <Form.Submit>Save</Form.Submit>
          </Form.Root>
        )}
      </>
    );
  }
  render(<App />);
  fireEvent.change(screen.getByTestId("c"), { target: { value: "bad" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
  await act(async () => {});
  const first = screen.queryByTestId("e")?.textContent ?? null;
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "toggle" })));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "toggle" })));
  const reopened = screen.queryByTestId("e")?.textContent ?? null;
  fireEvent.change(screen.getByTestId("c"), { target: { value: "bad2" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
  await act(async () => {});
  const again = screen.queryByTestId("e")?.textContent ?? null;
  expect({ first, reopened, again }).toEqual({ first: "Taken", reopened: null, again: "Taken" });
});
