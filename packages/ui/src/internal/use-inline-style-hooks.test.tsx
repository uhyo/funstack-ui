// The style hook subscribes only under `inlineStyles="after-hydration"` (design/placement.md
// 12.1, #321): without a provider or under `"always"` a part calls no `useSyncExternalStore` for
// its style. Isolated (isolated-files.ts): it mocks "react" to count the calls.
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../button/index.js";
import { CSPProvider } from "../csp/index.js";
import { hydrateFromServer } from "../__tests__/helpers.js";
import { subscribeNever } from "./use-inline-style.js";

const { storeSpy } = vi.hoisted(() => ({ storeSpy: vi.fn<(subscribe: unknown) => void>() }));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useSyncExternalStore: ((...args: Parameters<typeof actual.useSyncExternalStore>) => {
      storeSpy(args[0]);
      return actual.useSyncExternalStore(...args);
    }) as typeof actual.useSyncExternalStore,
  };
});

/** The style hook's `useSyncExternalStore` calls since the last clear. */
const styleSubscriptions = () =>
  storeSpy.mock.calls.filter(([subscribe]) => subscribe === subscribeNever).length;

const ui = (
  <Button data-testid="b" style={{ color: "red" }}>
    Save
  </Button>
);

beforeEach(() => storeSpy.mockClear());

describe("the style hook's subscription", () => {
  it.each<[string, (ui: ReactNode) => ReactNode]>([
    ["no provider", (ui) => ui],
    ['inlineStyles="always"', (ui) => <CSPProvider nonce="n">{ui}</CSPProvider>],
  ])("%s: no subscription, and hydration renders the part once", async (_, wrap) => {
    let renders = 0;
    const counted = (
      <Button
        data-testid="b"
        style={{ color: "red" }}
        render={(props) => {
          renders++;
          return <button {...props} />;
        }}
      >
        Save
      </Button>
    );
    const result = await hydrateFromServer(wrap(counted), { mutate: () => void (renders = 0) });
    expect(renders).toBe(1);
    expect(result.getByTestId("b")).toHaveStyle({ color: "rgb(255, 0, 0)" });
    expect(styleSubscriptions()).toBe(0);
    result.unmount();
    render(wrap(ui));
    expect(styleSubscriptions()).toBe(0);
  });

  it('inlineStyles="after-hydration": a part subscribes', async () => {
    render(<CSPProvider inlineStyles="after-hydration">{ui}</CSPProvider>);
    expect(styleSubscriptions()).toBeGreaterThan(0);
  });
});
