// The focus a natively disabled part takes when it is asked (conventions 3.6). The overlays that ask
// are in `src/__tests__/focus-return-disabled.browser.test.tsx`.
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../button/index.js";
import { focusDisabled } from "./kept-focus.js";

function setup() {
  render(
    <>
      <Button disabled>Save</Button>
      <Button>Other</Button>
    </>,
  );
  return {
    save: screen.getByRole("button", { name: "Save" }),
    other: screen.getByRole("button", { name: "Other" }),
  };
}

describe("focusDisabled", () => {
  it("makes the part focusable, focuses it, and disables it again after the blur", () => {
    const { save, other } = setup();
    act(() => expect(focusDisabled(save)).toBe(true));
    expect(save).toHaveFocus();
    expect(save).toHaveAttribute("aria-disabled", "true");
    act(() => other.focus());
    expect(save).toBeDisabled();
    expect(save).not.toHaveAttribute("aria-disabled");
  });

  it("does not take the focus from what got it before the commit", () => {
    const { save, other } = setup();
    act(() => {
      focusDisabled(save);
      other.focus();
    });
    expect(other).toHaveFocus();
    expect(save).toBeDisabled();
  });

  it("leaves a part that cannot be focused (hidden, inert) natively disabled", () => {
    const { save } = setup();
    save.focus = () => {};
    act(() => void focusDisabled(save));
    expect(save).toBeDisabled();
  });

  it("answers false for an enabled part and for another element", () => {
    const { other } = setup();
    expect(focusDisabled(other)).toBe(false);
    expect(focusDisabled(document.body)).toBe(false);
  });
});
