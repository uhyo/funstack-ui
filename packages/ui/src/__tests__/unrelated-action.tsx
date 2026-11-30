// An async action pending elsewhere in the app (conventions 2.3 item 5): every transition started
// while it runs is entangled with it. The "not held" rows (testing.md 10.1) render `Unrelated`
// next to the component, start it, act, and assert what happened before `settle()`. A row must
// settle it before it ends: React's entangled action lane is module-wide, so a pending one would
// hold every later file's transitions.
import { act, screen } from "@testing-library/react";
import { useTransition } from "react";
import type { ReactNode } from "react";
import { expect } from "vitest";
import { deferred } from "./helpers.js";
import type { setupUser } from "./helpers.js";

export interface UnrelatedAction {
  /** The button that starts the action (`data-testid="unrelated"`, `data-busy` while pending). */
  readonly Unrelated: () => ReactNode;
  /** Clicks it and checks that it is pending. */
  readonly start: (user: ReturnType<typeof setupUser>) => Promise<void>;
  /** Whether it is still pending (the row's "before it settled" check). */
  readonly busy: () => boolean;
  /** Settles it. */
  readonly settle: () => Promise<void>;
}

export function unrelatedAction(): UnrelatedAction {
  const work = deferred();
  function Unrelated() {
    const [busy, start] = useTransition();
    return (
      <button
        type="button"
        data-testid="unrelated"
        data-busy={busy ? "" : undefined}
        onClick={() => start(() => work.promise)}
      >
        Unrelated
      </button>
    );
  }
  const busy = () => screen.getByTestId("unrelated").hasAttribute("data-busy");
  return {
    Unrelated,
    start: async (user) => {
      await user.click(screen.getByTestId("unrelated"));
      expect(busy()).toBe(true);
    },
    busy,
    settle: async () => {
      await act(async () => work.resolve());
    },
  };
}
