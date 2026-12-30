// A commit that fails while the next gesture is open, and another action is pending (slider.md 2.4;
// conventions 2.5 rule 7): how that gesture ends decides, compared with the value saved now.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActionErrorProvider } from "../action-error/index.js";
import { Button } from "../button/index.js";
import { mockTrack, Parts, pointer, press, thumbInput } from "../__tests__/drivers/slider.js";
import { deferred, flushTasks } from "../__tests__/helpers.js";
import type { Deferred } from "../__tests__/helpers.js";
import { Slider } from "./index.js";

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
});

const MODES = [
  "uncontrolled, valueCommitAction",
  "controlled, valueCommitAction",
  "controlled, valueChangeAction alone",
] as const;

async function setup(mode: (typeof MODES)[number]) {
  const other = deferred();
  const calls: { readonly next: number; readonly answer: Deferred<void> }[] = [];
  function App(): ReactNode {
    const [value, setValue] = useState(40);
    const save = async (next: number): Promise<void> => {
      const answer = deferred();
      calls.push({ next, answer });
      await answer.promise;
      setValue(next);
    };
    return (
      <ActionErrorProvider onError={() => {}}>
        <Button action={() => other.promise}>Other</Button>
        <Slider.Root
          {...(mode.startsWith("controlled") ? { value } : { defaultValue: 40 })}
          {...(mode.endsWith("alone") ? { valueChangeAction: save } : { valueCommitAction: save })}
        >
          <Parts count={1} />
        </Slider.Root>
      </ActionErrorProvider>
    );
  }
  render(<App />);
  const track = mockTrack();
  await act(async () => void fireEvent.click(screen.getByText("Other")));
  press(thumbInput(), 60);
  await flushTasks(2);
  expect(calls.map(({ next }) => next)).toEqual([60]);
  return {
    track,
    nexts: () => calls.map(({ next }) => next),
    settle: async (ok: boolean) => {
      const { answer } = calls.at(-1)!;
      await act(async () => (ok ? answer.resolve() : answer.reject(new Error("offline"))));
      await flushTasks(2);
    },
    endOther: async () => {
      await act(async () => other.resolve());
      await flushTasks(2);
    },
  };
}

describe.each(MODES)("Slider, %s: the commit fails during the next drag", (mode) => {
  it("a drag that ends on the failed value asks for it again", async () => {
    const { track, nexts, settle, endOther } = await setup(mode);
    pointer("pointerDown", track, 60);
    if (mode.endsWith("alone")) {
      // Each step is a call, one at a time: the drag's own come after the failure.
      await settle(false);
      pointer("pointerMove", track, 70);
      await settle(true);
    } else {
      pointer("pointerMove", track, 70);
      await settle(false);
      expect(thumbInput().value).toBe("70");
    }
    pointer("pointerMove", track, 60);
    pointer("pointerUp", track, 60);
    await flushTasks(2);
    expect(thumbInput().value).toBe("60");
    expect(nexts().at(-1)).toBe(60);
    expect(nexts().length).toBeGreaterThan(1);
    await settle(false);
    const saved = mode.endsWith("alone") ? "70" : "40";
    expect(thumbInput().value).toBe(saved);
    await endOther();
    expect(thumbInput().value).toBe(saved);
  });

  it("a press that moves nothing asks for nothing, and the saved value shows at its end", async () => {
    const { track, nexts, settle, endOther } = await setup(mode);
    pointer("pointerDown", track, 60);
    await settle(false);
    pointer("pointerUp", track, 60);
    await flushTasks(2);
    expect(thumbInput().value).toBe("40");
    expect(nexts()).toEqual([60]);
    await endOther();
    expect(thumbInput().value).toBe("40");
  });

  it("what the drag has reached stays, and is asked for", async () => {
    const { track, nexts, settle, endOther } = await setup(mode);
    pointer("pointerDown", track, 60);
    pointer("pointerMove", track, 80);
    await settle(false);
    expect(thumbInput().value).toBe("80");
    pointer("pointerUp", track, 80);
    await flushTasks(2);
    expect(nexts()).toEqual([60, 80]);
    await settle(true);
    await endOther();
    expect(thumbInput().value).toBe("80");
  });
});
