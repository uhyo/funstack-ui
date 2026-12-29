// proto/329b item 2: can an action's first updates commit before the action ends, as transition
// updates, while the app's own useOptimistic lasts until the end? Three ways to call it.
import { act, render, screen } from "@testing-library/react";
import { startTransition, useOptimistic, useState } from "react";
import { describe, expect, it } from "vitest";
import { deferred } from "./__tests__/helpers.js";

let api: { setStep: (s: string) => void; setOpt: (s: string) => void };
function App() {
  const [step, setStep] = useState("idle");
  const [opt, setOpt] = useOptimistic("none");
  api = { setStep, setOpt };
  return <p data-testid="out">{`${step}/${opt}`}</p>;
}
const out = () => screen.getByTestId("out").textContent;

describe("329b item 2", () => {
  it("today (one async transition): the first update is held, the optimistic one shows", async () => {
    render(<App />);
    const d = deferred();
    await act(async () => {
      startTransition(async () => {
        api.setOpt("saving");
        api.setStep("preparing");
        await d.promise;
      });
    });
    expect(out()).toBe("idle/saving");
    await act(async () => d.resolve());
    expect(out()).toBe("preparing/none");
  });

  it("a synchronous transition for the call, the await in a later one: the optimistic value ends with the first commit", async () => {
    render(<App />);
    const d = deferred();
    await act(async () => {
      startTransition(() => {
        api.setOpt("saving");
        api.setStep("preparing");
      });
      await new Promise((r) => setTimeout(r, 0));
      startTransition(async () => {
        await d.promise;
      });
    });
    expect(out()).toBe("preparing/none");
    await act(async () => d.resolve());
  });

  it("the scope opened first, the call in a transition: everything is held again", async () => {
    render(<App />);
    const d = deferred();
    await act(async () => {
      startTransition(async () => {
        await d.promise;
      });
      startTransition(() => {
        api.setOpt("saving");
        api.setStep("preparing");
      });
    });
    expect(out()).toBe("idle/saving");
    await act(async () => d.resolve());
    expect(out()).toBe("preparing/none");
  });

  it("the scope opened first, the call outside a transition (the event path): both show, but the update is urgent", async () => {
    render(<App />);
    const d = deferred();
    await act(async () => {
      startTransition(async () => {
        await d.promise;
      });
      api.setOpt("saving");
      api.setStep("preparing");
    });
    expect(out()).toBe("preparing/saving");
    await act(async () => d.resolve());
    expect(out()).toBe("preparing/none");
  });
});
