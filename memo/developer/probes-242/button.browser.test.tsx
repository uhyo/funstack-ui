// Temporary probe for #242 (not committed): does the commit ending an async transition carry
// the types added in its sync prefix?
import { render, screen } from "@testing-library/react";
import { addTransitionType, startTransition, useTransition, ViewTransition } from "react";
import { expect, it } from "vitest";
import { server } from "vitest/browser";
import { deferred } from "../__tests__/helpers.js";
import { outsideAct, spyViewTransitions } from "../__tests__/browser-helpers.js";

const lines: string[] = [];

function Probe({ d, map, requeue }: { d: Promise<void>; map: boolean; requeue: boolean }) {
  const [pending, start] = useTransition();
  return (
    <ViewTransition default={map ? { x: "auto", default: "none" } : "auto"}>
      <button
        type="button"
        onClick={() =>
          start(async () => {
            addTransitionType("x");
            await d;
            if (requeue) startTransition(() => addTransitionType("x"));
          })
        }
      >
        {pending ? <span>Saving</span> : <span>Save</span>}
      </button>
    </ViewTransition>
  );
}

for (const [map, requeue] of [[false, false], [true, false], [true, true]] as const) {
  it(`map=${map} ${requeue}`, async () => {
    const d = deferred();
    render(<Probe d={d.promise} map={map} requeue={requeue} />);
    const vt = spyViewTransitions();
    await outsideAct(async () => {
      screen.getByRole("button").click();
      await expect.poll(() => screen.queryByText("Saving")).not.toBeNull();
      const atPending = vt.calls();
      d.resolve();
      await expect.poll(() => screen.queryByText("Save")).not.toBeNull();
      lines.push(`[${server.browser}] map=${map} requeue=${requeue}: atPending=${atPending} total=${vt.calls()}`);
    });
    vt.restore();
  });
}

it("report", () => {
  expect(lines).toEqual([]);
});
