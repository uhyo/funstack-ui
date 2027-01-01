// The focus on the first invalid field of a refused submission fires `blur`, and an app that checks its
// form there fires `invalid` again (field-form.md 2.5, #353). Real input and validation.
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { leaveActEnvironment, onCleanup, quietPeriod } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { Field } from "./index.js";

let moves: string[] = [];
let spoken: string[] = [];
beforeEach(() => {
  leaveActEnvironment();
  moves = [];
  spoken = [];
  const onFocus = (event: Event) => void moves.push((event.target as HTMLInputElement).name);
  document.addEventListener("focusin", onFocus);
  onCleanup(() => document.removeEventListener("focusin", onFocus));
  const proto = Element.prototype as { ariaNotify?: (message: string) => void };
  const own = Object.getOwnPropertyDescriptor(proto, "ariaNotify");
  Object.defineProperty(proto, "ariaNotify", {
    configurable: true,
    value: (message: string) => void spoken.push(message),
  });
  onCleanup(() => {
    if (own) Object.defineProperty(proto, "ariaNotify", own);
    else delete proto.ariaNotify;
  });
});

describe("a form that is checked in onBlur", () => {
  it.each([
    ["checkValidity", "Enter"],
    ["checkValidity", "a click"],
    // Not with a click: the app's own report has moved the focus to the first field before it.
    ["reportValidity", "Enter"],
  ] as const)("%s(): a Save with %s moves the focus once", async (method, how) => {
    render(
      <form
        onBlur={(event) => void event.currentTarget[method]()}
        onSubmit={(event) => event.preventDefault()}
      >
        {["a", "b", "c"].map((name) => (
          <Field.Root key={name} name={name} required>
            <Field.Control />
            <Field.Error data-testid={`error-${name}`} />
          </Field.Root>
        ))}
        <input name="z" data-testid="z" />
        <button name="save">Save</button>
      </form>,
    );
    screen.getByTestId("z").focus();
    if (how === "Enter") await user.keyboard("{Enter}");
    else {
      // Pressed without a blur of its own first: that check is a script's.
      screen.getByText("Save").focus();
      await quietPeriod(50, "the check in the blur moves the focus");
      moves = [];
      spoken = [];
      screen.getByText("Save").click();
    }
    await quietPeriod(150, "the focus goes on to another field, or the message is spoken");
    expect(moves.filter((name) => name !== "z")).toEqual(["a"]);
    expect(spoken).toEqual([]);
    for (const name of ["a", "b", "c"]) {
      expect(screen.getByTestId(`error-${name}`).textContent).not.toBe("");
    }
    // The next attempt, with the focus on the first one, is a new one: spoken.
    await user.keyboard("{Enter}");
    await quietPeriod(150, "the focus moves");
    expect(moves.filter((name) => name !== "z")).toEqual(["a"]);
    expect(spoken).toHaveLength(1);
  });
});
