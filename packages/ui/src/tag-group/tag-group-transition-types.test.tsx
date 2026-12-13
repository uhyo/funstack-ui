// View Transition types of TagGroup (conventions 5.3): `fsui-tag-group` and
// `fsui-tag-group-remove` on every `removeAction` dispatch, for the consumer's own boundaries; no
// instance type (no part has a `transition` prop, conventions 5.1). Isolated: it mocks "react"
// (see __tests__/transition-type-spy.ts).
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { deferred, setupUser } from "../__tests__/helpers.js";
import {
  addTransitionTypeSpy,
  recordedInstanceTypes,
  recordedTransitionTypes,
} from "../__tests__/transition-type-spy.js";
import { TagGroup } from "./index.js";

vi.mock("react", async (importOriginal) => {
  const { withTransitionTypeSpy } = await import("../__tests__/transition-type-spy.js");
  return withTransitionTypeSpy(await importOriginal<typeof import("react")>());
});

function Group({ action, id }: { action?: () => unknown; id: string }) {
  return (
    <TagGroup.Root removeAction={action}>
      <TagGroup.List>
        {["bug", "docs"].map((t) => (
          <TagGroup.Tag key={t} value={t}>
            {t}
            <TagGroup.Remove aria-label={`Remove ${t}`} data-testid={`${id}-${t}`} />
          </TagGroup.Tag>
        ))}
      </TagGroup.List>
    </TagGroup.Root>
  );
}

describe("TagGroup transition types", () => {
  it("every removeAction dispatch carries fsui-tag-group and -remove, and no instance type", async () => {
    const d = deferred();
    render(
      <>
        <Group id="a" action={() => d.promise} />
        <Group id="b" action={() => d.promise} />
      </>,
    );
    const user = setupUser();
    addTransitionTypeSpy.mockClear();
    await user.click(screen.getByTestId("a-bug"));
    expect(recordedTransitionTypes()).toEqual(["fsui-tag-group", "fsui-tag-group-remove"]);
    expect(recordedInstanceTypes()).toEqual([]);
    addTransitionTypeSpy.mockClear();
    await user.click(screen.getByTestId("b-docs"));
    expect(recordedTransitionTypes()).toEqual(["fsui-tag-group", "fsui-tag-group-remove"]);
    await act(async () => d.resolve());
  });

  it("no removeAction, or a disabled Root: no types", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Group id="a" />);
    addTransitionTypeSpy.mockClear();
    await setupUser().click(screen.getByTestId("a-bug"));
    expect(addTransitionTypeSpy).not.toHaveBeenCalled();
  });
});
