// View Transition types of a Button action run (design/components/button.md 9, conventions 5.3,
// #242): `fsui-button` in the transition of each `action` run, the type a string `transition` is
// keyed on. A Button without `action` adds none. See __tests__/transition-type-spy.ts.
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deferred, setupUser } from "../__tests__/helpers.js";
import { addTransitionTypeSpy, recordedTransitionTypes } from "../__tests__/transition-type-spy.js";
import { countPending } from "../internal/action/pending-actions.js";
import { Button } from "./index.js";

vi.mock("react", async (importOriginal) => {
  const { withTransitionTypeSpy } = await import("../__tests__/transition-type-spy.js");
  return withTransitionTypeSpy(await importOriginal<typeof import("react")>());
});

beforeEach(() => {
  addTransitionTypeSpy.mockClear();
});

describe("Button transition types", () => {
  it("an action run adds fsui-button in its sync prefix, and again once the action resolved", async () => {
    const user = setupUser();
    const d = deferred();
    render(<Button action={() => d.promise}>Save</Button>);
    await user.click(screen.getByRole("button"));
    // The sync prefix: the type is in the run's transition before the action is awaited.
    expect(recordedTransitionTypes()).toEqual(["fsui-button"]);
    await act(async () => d.resolve());
    // Named again while the action is entangled, so the commit that ends it carries it (button.tsx).
    expect(recordedTransitionTypes()).toEqual(["fsui-button", "fsui-button"]);
  });

  it("a synchronous action: the same, its run ends in a commit too", async () => {
    render(<Button action={() => {}}>Save</Button>);
    await setupUser().click(screen.getByRole("button"));
    expect(recordedTransitionTypes()).toEqual(["fsui-button", "fsui-button"]);
  });

  // Conventions 2.3: called in the event, it ends in no commit of its own. A type named anyway would
  // wait and land on the commit of the action that is pending.
  it("a synchronous action while another action is pending adds none", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    countPending();
    render(<Button action={() => {}}>Save</Button>);
    await setupUser().click(screen.getByRole("button"));
    expect(recordedTransitionTypes()).toEqual([]);
  });

  it("each run adds it (whilePending='run' overlaps two runs)", async () => {
    const user = setupUser();
    render(
      <Button action={async () => {}} whilePending="run">
        Save
      </Button>,
    );
    await user.click(screen.getByRole("button"));
    await user.click(screen.getByRole("button"));
    expect(recordedTransitionTypes().filter((t) => t === "fsui-button").length).toBe(4);
    expect(new Set(recordedTransitionTypes())).toEqual(new Set(["fsui-button"]));
  });

  it("a Button without action adds none", async () => {
    const user = setupUser();
    render(<Button transition="fade">Plain</Button>);
    await user.click(screen.getByRole("button"));
    expect(recordedTransitionTypes()).toEqual([]);
  });
});
