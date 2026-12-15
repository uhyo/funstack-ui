// A Suspense boundary inside the TagGroup that is still dehydrated keeps its server HTML in a real
// browser, through the first commit and a removal (design/collection.md 17.11, #320): the server
// HTML is streamed, every frame is watched for the fallback. Runs on Chromium, Firefox and WebKit.
import { screen } from "@testing-library/react";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { Gate, deferred, fulfilledPromise, hydrationGate } from "../__tests__/helpers.js";
import { isHydrated, nextFrame, streamLate } from "../__tests__/stream-late.js";
import { TagGroup } from "./index.js";

const tag = (value: string) => screen.queryByTestId(`tag-${value}`);
const rm = (value: string) => screen.getByTestId(`rm-${value}`);

function Tag({ value }: { value: string }): ReactNode {
  return (
    <TagGroup.Tag value={value} data-testid={`tag-${value}`}>
      {value}
      <TagGroup.Remove aria-label={`Remove ${value}`} data-testid={`rm-${value}`} />
    </TagGroup.Tag>
  );
}

function LateTags({ gate }: { gate: Promise<void> }): ReactNode {
  return (
    <Suspense fallback={<li>Loading</li>}>
      <Gate promise={gate}>
        <Tag value="late" />
      </Gate>
    </Suspense>
  );
}

function Labels({
  gate,
  removeAction,
}: {
  gate: Promise<void>;
  removeAction?: () => Promise<void>;
}): ReactNode {
  return (
    <TagGroup.Root removeAction={removeAction}>
      <TagGroup.Label>Labels</TagGroup.Label>
      <TagGroup.List data-testid="list">
        <Tag value="bug" />
        <Tag value="docs" />
        <LateTags gate={gate} />
      </TagGroup.List>
      <TagGroup.Empty>No labels</TagGroup.Empty>
    </TagGroup.Root>
  );
}

describe("TagGroup: a dehydrated boundary keeps its server HTML (browser, collection.md 17.11)", () => {
  it("hydration alone", async () => {
    const g = hydrationGate();
    const h = await streamLate(<Labels gate={fulfilledPromise()} />, <Labels gate={g.promise} />);
    expect(isHydrated(tag("bug")!)).toBe(true);
    expect(isHydrated(tag("late")!)).toBe(false);
    g.open();
    await expect.poll(() => isHydrated(tag("late")!)).toBe(true);
    expect(h.sawFallback()).toBe(false);
    expect(h.errors).toEqual([]);
  });

  it("a removal during the window", async () => {
    const d = deferred();
    const g = hydrationGate();
    const removeAction = () => d.promise;
    const h = await streamLate(
      <Labels gate={fulfilledPromise()} removeAction={removeAction} />,
      <Labels gate={g.promise} removeAction={removeAction} />,
    );
    rm("docs").click();
    await nextFrame();
    expect(tag("docs")).toBeNull();
    expect(h.sawFallback()).toBe(false);
    // The app keeps the tag (no data change): it comes back in the transition that ends the
    // action, which waits for the boundary (and React holds the boundary's hydration while the
    // action is in flight).
    d.resolve();
    await nextFrame();
    await nextFrame();
    expect(tag("docs")).toBeNull();
    g.open();
    await expect.poll(() => isHydrated(tag("late")!)).toBe(true);
    await expect.poll(() => tag("docs")).not.toBeNull();
    expect(h.sawFallback()).toBe(false);
    expect(h.errors).toEqual([]);
  });
});
