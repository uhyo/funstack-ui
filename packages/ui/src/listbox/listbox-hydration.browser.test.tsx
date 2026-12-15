// A Suspense boundary inside the Listbox that is still dehydrated keeps its server HTML in a real
// browser, through the first commit and a pick (design/collection.md 17.11, #320): the server HTML
// is streamed, every frame is watched for the fallback. Runs on Chromium, Firefox and WebKit.
import { screen } from "@testing-library/react";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { Gate, deferred, fulfilledPromise, hydrationGate } from "../__tests__/helpers.js";
import { isHydrated, nextFrame, streamLate } from "../__tests__/stream-late.js";
import { Listbox } from "./index.js";

const option = (value: string) => screen.getByTestId(`option-${value}`);

/** The boundary is created by a consumer component inside the List (the common shape). */
function LateOptions({ gate }: { gate: Promise<void> }): ReactNode {
  return (
    <Suspense fallback={<Listbox.Status>Loading</Listbox.Status>}>
      <Gate promise={gate}>
        <Listbox.Option value="c" data-testid="option-c">
          Cherry
        </Listbox.Option>
      </Gate>
    </Suspense>
  );
}

function Fruits({
  gate,
  action,
}: {
  gate: Promise<void>;
  action?: () => Promise<void>;
}): ReactNode {
  return (
    <Listbox.Root defaultValue="c" valueChangeAction={action}>
      <Listbox.Label>Fruits</Listbox.Label>
      <Listbox.List data-testid="list">
        <Listbox.Option value="a" data-testid="option-a">
          Apple
        </Listbox.Option>
        <LateOptions gate={gate} />
      </Listbox.List>
      <Listbox.Empty>Nothing</Listbox.Empty>
    </Listbox.Root>
  );
}

describe("Listbox: a dehydrated boundary keeps its server HTML (browser, collection.md 17.11)", () => {
  it("hydration alone", async () => {
    const g = hydrationGate();
    const h = await streamLate(<Fruits gate={fulfilledPromise()} />, <Fruits gate={g.promise} />);
    expect(isHydrated(option("a"))).toBe(true);
    expect(isHydrated(option("c"))).toBe(false);
    expect(screen.getByTestId("list").getAttribute("aria-busy")).toBe("true");
    g.open();
    await expect.poll(() => isHydrated(option("c"))).toBe(true);
    await expect.poll(() => screen.getByTestId("list").hasAttribute("aria-busy")).toBe(false);
    expect(h.sawFallback()).toBe(false);
    expect(h.errors).toEqual([]);
  });

  it("a pick during the window; its commit and the late option once the boundary hydrated", async () => {
    const d = deferred();
    const g = hydrationGate();
    const action = () => d.promise;
    const h = await streamLate(
      <Fruits gate={fulfilledPromise()} action={action} />,
      <Fruits gate={g.promise} action={action} />,
    );
    option("a").click();
    await nextFrame();
    expect(option("a").getAttribute("aria-selected")).toBe("true");
    expect(option("a").hasAttribute("data-pending")).toBe(true);
    d.resolve();
    await nextFrame();
    await nextFrame();
    // The commit that ends the action waits for the boundary (collection.md 17.11 rule 5).
    expect(option("a").hasAttribute("data-pending")).toBe(true);
    expect(h.sawFallback()).toBe(false);
    g.open();
    await expect.poll(() => isHydrated(option("c"))).toBe(true);
    await expect.poll(() => option("a").hasAttribute("data-pending")).toBe(false);
    await expect.poll(() => option("c").getAttribute("aria-selected")).toBe("false");
    expect(h.sawFallback()).toBe(false);
    expect(h.errors).toEqual([]);
  });
});
