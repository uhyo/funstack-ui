import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gateCommitted, registerGateOwner } from "./submit-gate.js";
import type { GateOwner } from "./submit-gate.js";

let caughtUp = false;
const setHeld = vi.fn();
let stops: (() => void)[] = [];
function setup() {
  document.body.innerHTML = `<form><div></div><button></button></form>`;
  const form = document.querySelector("form")!;
  const element = document.querySelector("div")!;
  const owner: GateOwner = {
    scope: { hides: () => true, caughtUp: () => caughtUp },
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
