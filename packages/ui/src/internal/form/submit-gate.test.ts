import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gateCommitted, holdInvalid, registerGateOwner } from "./submit-gate.js";
import type { GateOwner } from "./submit-gate.js";

let caughtUp = false;
const setHeld = vi.fn();
let stops: (() => void)[] = [];
function setup() {
  document.body.innerHTML = `<form><div></div><button></button></form>`;
  const form = document.querySelector("form")!;
  const element = document.querySelector("div")!;
  const owner: GateOwner = {
    scope: { hides: () => true, caughtUp: () => caughtUp, toReveal: () => [] },
    element: () => element,
    parent: null,
    request: () => {},
    setHeld,
    name: "Tabs.Root",
  };
  const submits = vi.fn((event: Event) => event.preventDefault());
  form.addEventListener("submit", submits);
  return { form, owner, submits };
}
const settle = async () => {
  gateCommitted();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

beforeEach(() => {
  caughtUp = false;
  setHeld.mockClear();
  vi.useFakeTimers();
});
afterEach(async () => {
  caughtUp = true;
  await settle();
  for (const stop of stops) stop();
  stops = [];
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("a submission that is held for long", () => {
  it("warns once after 10 seconds, and not when it has gone out", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { form, owner, submits } = setup();
    stops.push(registerGateOwner(owner));
    form.requestSubmit();
    vi.advanceTimersByTime(9_999);
    expect(warn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(20_000);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.lastCall![0]).toMatch(/^Tabs\.Root: a submission .* 10 seconds/);
    caughtUp = true;
    await settle();
    expect(submits).toHaveBeenCalledOnce();

    caughtUp = false;
    form.requestSubmit();
    caughtUp = true;
    await settle();
    vi.advanceTimersByTime(20_000);
    expect(warn).toHaveBeenCalledOnce();
  });
});

it("listens while there is an owner", () => {
  const { form, owner, submits } = setup();
  const first = registerGateOwner(owner);
  const second = registerGateOwner({ ...owner });
  first();
  form.requestSubmit();
  expect(submits).not.toHaveBeenCalled();
  second();
  const { form: other, submits: free } = setup();
  other.requestSubmit();
  expect(free).toHaveBeenCalledOnce();
});

it("the second submission is made when the event that was stopped is over", async () => {
  const { form, owner, submits } = setup();
  stops.push(registerGateOwner(owner));
  // Nothing is behind.
  caughtUp = true;
  const stopped = new SubmitEvent("submit", { bubbles: true, cancelable: true });
  const phases: number[] = [];
  vi.spyOn(form, "requestSubmit").mockImplementation(() => void phases.push(stopped.eventPhase));
  form.dispatchEvent(stopped);
  await settle();
  vi.runAllTimers();
  expect(phases).toEqual([Event.NONE]);
  expect(submits).not.toHaveBeenCalled();
});

it("what gains a control when it is revealed is revealed too, before the submission", async () => {
  const { form, owner, submits } = setup();
  const [a, b] = [{}, {}];
  let wanted: object[] = [a];
  const log: (object[] | string)[] = [];
  stops.push(
    registerGateOwner({
      ...owner,
      scope: { ...owner.scope, toReveal: () => wanted },
      request: (_tick, revealed) => {
        log.push([...revealed]);
        if (revealed.has(a)) wanted = [a, b];
      },
    }),
  );
  form.requestSubmit();
  caughtUp = true;
  submits.mockImplementation((event) => {
    event.preventDefault();
    log.push("submitted");
  });
  for (let i = 0; i < 4; i++) await settle();
  // Asked once more after the last: it may have begun to load something.
  expect(log).toEqual([[], [a], [a, b], [a, b], "submitted", []]);
});

describe("an attempt that a hidden control blocks", () => {
  /** `visible` comes before `hidden` in the form. */
  function blocked() {
    const { form, owner, submits } = setup();
    form.querySelector("div")!.innerHTML = `<input id="visible"><input id="hidden" required>`;
    const [visible, hidden] = form.querySelectorAll("input") as unknown as HTMLInputElement[];
    const button = form.querySelector("button")!;
    stops.push(
      registerGateOwner({
        ...owner,
        scope: { ...owner.scope, hides: (element) => element === undefined || element === hidden },
      }),
    );
    const answers: string[] = [];
    form.addEventListener(
      "invalid",
      ({ target }) => {
        const control = target as HTMLInputElement;
        const first = form.querySelector(":invalid") === control;
        answers.push(`${control.id} ${holdInvalid(control, first)}`);
      },
      true,
    );
    return { form, visible: visible!, hidden: hidden!, button, submits, answers };
  }

  it("is held when it is a click's, and made again after it with its button", async () => {
    const { form, hidden, button, submits, answers } = blocked();
    const again = vi.spyOn(form, "requestSubmit");
    caughtUp = true;
    button.click();
    expect(answers).toEqual(["hidden true"]);
    // Still validating.
    await settle();
    expect(again).not.toHaveBeenCalled();
    hidden.value = "new";
    vi.runAllTimers();
    expect(again.mock.calls).toEqual([[button]]);
    expect(submits).toHaveBeenCalledOnce();
  });

  it("another one meanwhile is dropped, and not heard", async () => {
    const { form, button, answers } = blocked();
    button.click();
    button.click();
    form.requestSubmit();
    expect(answers).toEqual(["hidden true", "hidden true", "hidden true"]);
  });

  it("is not held when the page shows the first that blocks", () => {
    const { visible, button, answers } = blocked();
    visible.required = true;
    button.click();
    expect(answers).toEqual(["visible false", "hidden false"]);
    expect(setHeld).not.toHaveBeenCalled();
  });

  it("is not a submission without a click, after a cancelled one, or in a later task", async () => {
    const { form, button, answers } = blocked();
    form.requestSubmit();
    button.addEventListener("click", (event) => event.preventDefault());
    button.click();
    form.checkValidity();
    expect(answers).toEqual(["hidden false", "hidden false"]);
    expect(setHeld).not.toHaveBeenCalled();
  });

  it("is not held during the click, whatever comes of it", () => {
    const { form, button, answers } = blocked();
    button.addEventListener("click", (event) => {
      form.checkValidity();
      event.preventDefault();
    });
    button.click();
    expect(answers).toEqual(["hidden false"]);
    expect(setHeld).not.toHaveBeenCalled();
  });

  it("a click is forgotten after its task", () => {
    const { form, hidden, button, answers } = blocked();
    hidden.value = "valid";
    caughtUp = true;
    const other = document.createElement("form");
    // Its click submits nothing that is held: the button has moved to another form and back.
    other.append(button);
    document.body.append(other);
    other.addEventListener("submit", (event) => event.preventDefault());
    button.click();
    form.append(button);
    hidden.value = "";
    vi.advanceTimersByTime(1);
    form.checkValidity();
    expect(answers).toEqual(["hidden false"]);
  });
});
