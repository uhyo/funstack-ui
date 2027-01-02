// #382 and #383 prototype checks, against the TextField patch in prototype-text-field.patch.
// Copy to packages/ui/src/probe382/ and run:
//   pnpm --filter @funstack/ui exec vitest run --project jsdom src/probe382
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { deferred, flushTasks, setupUser } from "../__tests__/helpers.js";
import { Field } from "../field/index.js";
import { TextField } from "../text-field/index.js";

const el = () => screen.getByTestId<HTMLInputElement>("el");
const error = () => screen.queryByTestId("error");
let setOutside: (v: string) => void = () => {};

type Action = (next: string, details: any) => unknown;
function App({ start, action }: { start: string; action?: Action }) {
  const [value, setValue] = useState(start);
  setOutside = setValue;
  return (
    <form data-testid="form">
      <Field.Root name="t" required>
        <Field.Label>T</Field.Label>
        <TextField
          data-testid="el"
          pattern="[a-z ]{3,}"
          value={value}
          valueCommitAction={action ? (n, d) => action(n, d) : (n) => setValue(n)}
        />
        <Field.Error data-testid="error" />
      </Field.Root>
      <output data-testid="parent">{value}</output>
      <button type="button" data-testid="other" />
    </form>
  );
}
const outside = async (v: string) => {
  await act(async () => setOutside(v));
  await flushTasks(2);
};
const type = (text: string) => fireEvent.change(el(), { target: { value: text } });
/** Leaves an invalid kept draft "ab" on the saved "saved". */
async function keepInvalid(user: ReturnType<typeof setupUser>) {
  await user.click(el());
  type("ab");
  await user.click(screen.getByTestId("other"));
  await flushTasks(2);
  expect(el()).toHaveValue("ab");
  expect(el()).toHaveAttribute("data-unsaved");
}

describe("383: a kept draft and a controlled value that changes", () => {
  it("while the user types, fresh data does not replace the text; Escape shows it", async () => {
    const user = setupUser();
    render(<App start="saved" />);
    await user.click(el());
    type("my te");
    await outside("from another user");
    expect(el()).toHaveValue("my te");
    await user.keyboard("{Escape}");
    expect(el()).toHaveValue("from another user");
  });

  it("a kept draft stays when the same value arrives again", async () => {
    const user = setupUser();
    render(<App start="saved" />);
    await keepInvalid(user);
    await outside("saved");
    await outside("saved");
    expect(el()).toHaveValue("ab");
    expect(el()).toHaveAttribute("data-unsaved");
  });

  it("a kept invalid draft is replaced by another value (Clear, a pick elsewhere, another user)", async () => {
    const user = setupUser();
    render(<App start="saved" />);
    await keepInvalid(user);
    expect(error()).not.toBeNull();
    await outside("picked elsewhere");
    expect(el()).toHaveValue("picked elsewhere");
    expect(el()).not.toHaveAttribute("data-unsaved");
    expect(error()).toBeNull();
  });

  it("a draft the action kept is replaced too, with its message", async () => {
    const user = setupUser();
    render(<App start="saved" action={(_n, d) => d.keepDraft("Taken")} />);
    await user.click(el());
    type("taken name");
    await user.click(screen.getByTestId("other"));
    await flushTasks(3);
    expect(el()).toHaveValue("taken name");
    expect(error()).toHaveTextContent("Taken");
    await outside("other");
    expect(el()).toHaveValue("other");
    expect(error()).toBeNull();
  });

  it("back in the field without an edit: the change waits, and shows when the user leaves", async () => {
    const user = setupUser();
    render(<App start="saved" />);
    await keepInvalid(user);
    await user.click(el());
    await outside("other");
    expect(el()).toHaveValue("ab");
    await user.click(screen.getByTestId("other"));
    await flushTasks(2);
    expect(el()).toHaveValue("other");
    expect(el()).not.toHaveAttribute("data-unsaved");
  });

  it("back in the field with an edit: the new text is the user's and stays", async () => {
    const user = setupUser();
    render(<App start="saved" />);
    await keepInvalid(user);
    await user.click(el());
    await outside("other");
    type("a");
    await user.click(screen.getByTestId("other"));
    await flushTasks(2);
    expect(el()).toHaveValue("a");
    expect(el()).toHaveAttribute("data-unsaved");
    // and it is now left on "other": the same value again changes nothing
    await outside("other");
    expect(el()).toHaveValue("a");
  });

  it("a parent that adopts at once and undoes on failure keeps the draft", async () => {
    const user = setupUser();
    const gate = deferred<void>();
    render(
      <App
        start="saved"
        action={async (next, details) => {
          setOutside(next);
          try {
            await gate.promise;
          } catch {
            setOutside("saved");
            details.keepDraft("Not saved");
          }
        }}
      />,
    );
    await user.click(el());
    type("long text");
    await user.click(screen.getByTestId("other"));
    await flushTasks(2);
    await act(async () => gate.reject(new Error("offline")));
    await flushTasks(3);
    expect(screen.getByTestId("parent")).toHaveTextContent("saved");
    expect(el()).toHaveValue("long text");
    expect(el()).toHaveAttribute("data-unsaved");
  });
});

describe("382: a reset to an invalid target", () => {
  const reset = async () => {
    await act(async () => screen.getByTestId<HTMLFormElement>("form").reset());
    await flushTasks(3);
  };

  it("a mirror: the parent gets the empty text with valid false, nothing is unsaved, no error", async () => {
    const user = setupUser();
    const calls: string[] = [];
    render(
      <App
        start=""
        action={(next, d) => {
          calls.push(`"${next}" ${d.reason} valid=${d.valid}`);
          setOutside(next);
        }}
      />,
    );
    await user.click(el());
    type("hello");
    await user.click(screen.getByTestId("other"));
    await flushTasks(2);
    expect(screen.getByTestId("parent")).toHaveTextContent("hello");
    await reset();
    expect(calls).toEqual(['"hello" activate valid=true', '"" platform valid=false']);
    expect(screen.getByTestId("parent")).toHaveTextContent("");
    expect(el()).toHaveValue("");
    expect(el()).not.toHaveAttribute("data-unsaved");
    expect(error()).toBeNull();
    expect(el()).not.toHaveAttribute("aria-invalid", "true");
  });

  it("a reset with a kept draft on screen: the draft goes, the parent hears the target", async () => {
    const user = setupUser();
    render(<App start="" />);
    await user.click(el());
    type("hello");
    await user.click(screen.getByTestId("other"));
    await user.click(el());
    type("ab");
    await user.click(screen.getByTestId("other"));
    await flushTasks(2);
    expect(el()).toHaveAttribute("data-unsaved");
    await reset();
    expect(screen.getByTestId("parent")).toHaveTextContent("");
    expect(el()).toHaveValue("");
    expect(el()).not.toHaveAttribute("data-unsaved");
    expect(error()).toBeNull();
  });

  it("an action that saves refuses it in one line, and gets what the field does today", async () => {
    const user = setupUser();
    const saved: string[] = [];
    function Saving() {
      const [value, setValue] = useState("");
      return (
        <form data-testid="form">
          <TextField
            aria-label="t"
            data-testid="el"
            required
            value={value}
            valueCommitAction={async (next, details: any) => {
              if (!details.valid) return details.keepDraft();
              saved.push(next);
              setValue(next);
            }}
          />
          <button type="button" data-testid="other" />
        </form>
      );
    }
    render(<Saving />);
    await user.click(el());
    type("hello");
    await user.click(screen.getByTestId("other"));
    await flushTasks(2);
    await reset();
    expect(saved).toEqual(["hello"]);
    expect(el()).toHaveValue("");
    expect(el()).toHaveAttribute("data-unsaved");
  });
});
