import { Component, use } from "react";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { expect, describe, vi } from "vitest";
import type { Mock, MockInstance } from "vitest";
import { userEvent } from "@testing-library/user-event";
import { act, configure, getConfig, render } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { ActionErrorProvider } from "../action-error/index.js";
import type { ActionErrorHandler } from "../action-error/index.js";
import { currentPress } from "../internal/form/press-hold.js";
import { onCleanup } from "./cleanups.js";

/** A promise whose settlement the test controls. */
export interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T | PromiseLike<T>) => void;
  readonly reject: (reason?: unknown) => void;
}

/**
 * Every deferred created by the current test that has not settled yet. A test that fails (or
 * forgets) before settling its deferred would leave an async action pending, and React entangles
 * every later transition in the same file with it: later tests' actions would stay pending. The
 * `afterEach` in vitest.setup.ts settles the leftovers with `settleOpenDeferreds()`.
 */
const openDeferreds = new Set<() => void>();

export function deferred<T = void>(): Deferred<T> {
  let res!: Deferred<T>["resolve"];
  let rej!: Deferred<T>["reject"];
  const promise = new Promise<T>((resolve, reject) => {
    res = resolve;
    rej = reject;
  });
  const settleLeftover = () => res(undefined as T);
  openDeferreds.add(settleLeftover);
  return {
    promise,
    resolve: (value) => {
      openDeferreds.delete(settleLeftover);
      res(value);
    },
    reject: (reason) => {
      openDeferreds.delete(settleLeftover);
      rej(reason);
    },
  };
}

/** `count` deferreds handed out in order by `next()`: the n-th call of an action awaits `[n]`. */
export interface DeferredSequence<T> extends ReadonlyArray<Deferred<T>> {
  /** The promise of the next unused deferred; throws once all `count` are used. */
  next(): Promise<T>;
  /** How many times `next()` has been called. */
  readonly calls: number;
}

/**
 * Deferreds for overlapping calls of one action: `action={() => ds.next()}` makes the first call
 * await `ds[0]`, the second `ds[1]`, so the test settles them in any order.
 */
export function sequencedDeferreds<T = void>(count: number): DeferredSequence<T> {
  const list = Array.from({ length: count }, () => deferred<T>());
  let calls = 0;
  return Object.defineProperties(list, {
    next: {
      value: () => {
        const d = list[calls++];
        if (d === undefined) {
          throw new Error(`sequencedDeferreds: call ${calls} but only ${count} deferreds`);
        }
        return d.promise;
      },
    },
    calls: { get: () => calls },
  }) as unknown as DeferredSequence<T>;
}

/**
 * Resolves every deferred (and `createSuspender` entry) still open, with `undefined`, inside
 * `act()` so that the async actions waiting on them finish and leave no entangled transition
 * behind. Called by vitest.setup.ts after each test, after `cleanup()`.
 */
export async function settleOpenDeferreds(): Promise<void> {
  // An act that waited for a settled one is called now (conventions 2.5), and may open another.
  for (let round = 0; round < 10 && openDeferreds.size > 0; round++) {
    const open = [...openDeferreds];
    openDeferreds.clear();
    await act(async () => {
      for (const settle of open) settle();
    });
  }
}

interface TrackedPromise<T> extends Promise<T> {
  status?: "pending" | "fulfilled" | "rejected";
  value?: T;
  reason?: unknown;
}

/**
 * A cached promise resource keyed by value. `<Suspender value="x" />` renders `x` through `use()`
 * and suspends until `resolve("x")` is called. Resolve a value before rendering it to make it
 * render synchronously (the promise is marked fulfilled the way React's `use` expects).
 */
export function createSuspender() {
  const cache = new Map<string, Deferred<string>>();

  function entry(key: string): Deferred<string> {
    let d = cache.get(key);
    if (d === undefined) {
      d = deferred<string>();
      (d.promise as TrackedPromise<string>).status = "pending";
      cache.set(key, d);
    }
    return d;
  }

  function Suspender({ value }: { value: string }) {
    const text = use(entry(value).promise);
    return <span data-testid="suspender">{text}</span>;
  }

  return {
    Suspender,
    resolve(key: string, text: string = key): void {
      const d = entry(key);
      const p = d.promise as TrackedPromise<string>;
      p.status = "fulfilled";
      p.value = text;
      d.resolve(text);
    },
    isResolved(key: string): boolean {
      return (entry(key).promise as TrackedPromise<string>).status === "fulfilled";
    },
  };
}

interface ErrorCatcherProps {
  children: ReactNode;
  /** Called with every error the boundary catches. */
  onError?: (error: unknown) => void;
}

/** Error Boundary that records the error and renders a marker element in place of its children. */
export class ErrorCatcher extends Component<
  ErrorCatcherProps,
  { error: unknown; caught: boolean }
> {
  state = { error: undefined as unknown, caught: false };

  static getDerivedStateFromError(error: unknown) {
    return { error, caught: true };
  }

  componentDidCatch(error: unknown) {
    this.props.onError?.(error);
  }

  render() {
    if (this.state.caught) {
      return (
        <div role="alert" data-testid="error-catcher">
          {this.state.error instanceof Error ? this.state.error.message : String(this.state.error)}
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Where the failed actions of a subtree went (conventions 2.4): to the app's
 * `ActionErrorProvider`, or to an Error Boundary around it, which nothing reaches unless `onError`
 * throws.
 */
export interface ErrorProbe {
  /** The provider's `onError`. Give it an implementation that throws for the boundary opt-in. */
  readonly reported: Mock<ActionErrorHandler>;
  /** Every error the boundary caught. */
  readonly caught: Mock<(error: unknown) => void>;
}

export function errorProbe(onError?: ActionErrorHandler): ErrorProbe {
  return { reported: vi.fn(onError), caught: vi.fn() };
}

/** An `ActionErrorProvider` inside an `ErrorCatcher`, both recording into `probe`. */
export function ErrorWatch({ probe, children }: { probe: ErrorProbe; children: ReactNode }) {
  return (
    <ErrorCatcher onError={probe.caught}>
      <ActionErrorProvider onError={probe.reported}>{children}</ActionErrorProvider>
    </ErrorCatcher>
  );
}

/**
 * Exactly these errors were reported to the provider, once each and in this order (none: nothing
 * failed), and the boundary caught none.
 */
export function expectReported(probe: ErrorProbe, ...errors: readonly unknown[]): void {
  expect(probe.reported.mock.calls.map(([error]) => error)).toEqual(errors);
  expect(probe.caught).not.toHaveBeenCalled();
}

export type ControlMode = "uncontrolled" | "controlled";

const controlModes: readonly ControlMode[] = ["uncontrolled", "controlled"];

/**
 * Runs a block of tests against both control modes (`describe.each`). The component test file
 * supplies a harness whose controlled variant follows the "update on success" pattern.
 */
export function renderBoth(name: string, body: (mode: ControlMode) => void): void {
  describe.each(controlModes)(`${name} (%s)`, (mode) => {
    body(mode);
  });
}

/** Asserts the presence form of `data-pending` (conventions 4.1). */
export function expectPending(el: Element): void {
  expect(el).toHaveAttribute("data-pending", "");
}

export function expectNotPending(el: Element): void {
  expect(el).not.toHaveAttribute("data-pending");
}

type UserEvent = ReturnType<typeof userEvent.setup>;

/**
 * Runs one user-event interaction inside a single async `act()`.
 *
 * Testing Library's `asyncWrapper` runs user-event with the act environment switched off, so
 * React renders the transition a click or key press starts on the real (time-sliced) Scheduler
 * while the wrapper only waits one `setTimeout(0)`. On a cold start the commit can land after the
 * interaction has returned, and the next assertion sees the optimistic state (the Accordion and
 * Tabs flakes of issue #36). Inside `act` React queues that work and drains it before returning.
 * The asyncWrapper is bypassed meanwhile: its act-environment-off window would make React warn
 * about the outer `act`. A pending deferred stays pending, so mid-flight assertions still work.
 */
async function inAct<T>(interaction: () => Promise<T>): Promise<T> {
  const { asyncWrapper } = getConfig();
  configure({ asyncWrapper: (cb) => cb() });
  try {
    return await act(async () => {
      const result = await interaction();
      // A Field shows or hides an error one task after the release of a press (field-form.md 2.4.1).
      // The app's tests wait for it: user-event's `delay`, off in `setupUser`, and Testing Library's
      // `asyncWrapper`, off here.
      if (currentPress(document)?.timer !== undefined && !vi.isFakeTimers()) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      return result;
    });
  } finally {
    configure({ asyncWrapper });
  }
}

/**
 * A `user-event` instance whose every interaction (`click`, `keyboard`, `tab`, `hover`, `type`,
 * …) runs inside `act()`, so the transitions it starts have committed when the call resolves.
 * Call it in each test, after `render`.
 *
 * `delay: null` drops user-event's `setTimeout(0)` between the steps of one interaction (each key
 * of `keyboard("ab")`, each pointer action): the surrounding `act()` already drains React's work,
 * so the wait only cost time (#101, audit T1). Pass `delay` to restore it for a row that needs a
 * task between two steps.
 */
export function setupUser(options?: Parameters<typeof userEvent.setup>[0]): UserEvent {
  const user = userEvent.setup({ delay: null, ...options });
  return new Proxy(user, {
    get(target, key, receiver) {
      const value: unknown = Reflect.get(target, key, receiver);
      // `setup` derives another instance synchronously; leave it (and non-functions) alone.
      if (typeof value !== "function" || key === "setup") return value;
      return (...args: unknown[]) =>
        inAct(() => Promise.resolve((value as (...a: unknown[]) => unknown).apply(target, args)));
    },
  });
}

/**
 * One async `act()` with nothing in it, then `ticks` more microtask turns inside it: React
 * renders and commits what the test's last step (a resolved promise, an event) scheduled. No
 * macrotask runs, so a `setTimeout` or a shim's queued event stays pending.
 */
export function flushMicrotasks(ticks = 0): Promise<void> {
  return act(async () => {
    for (let i = 0; i < ticks; i++) await Promise.resolve();
  });
}

/**
 * Runs `rounds` macrotasks (`setTimeout(0)` each) inside one async `act()`: events queued as a
 * task (the Popover shim's coalesced `toggle`) and React's work after them. The overlay files use
 * two rounds. jsdom's `<details>` `toggle` is queued with `setImmediate`, which a `setTimeout(0)`
 * can race (accordion.test.tsx waits for an immediate instead).
 */
export function flushTasks(rounds = 1): Promise<void> {
  return act(async () => {
    for (let i = 0; i < rounds; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/**
 * How this environment's CSSOM serialises `value` for `property`: a row compares an inline style
 * the library wrote with the keywords it wrote, whatever order the engine prints them in (jsdom 31
 * and the browsers print `position-area` in grammar order: `bottom span-self-x-end` reads back as
 * `span-self-x-end bottom`). Throws when the environment rejects the value, so a row cannot pass
 * on two empty strings.
 */
export function serializedStyle(property: string, value: string): string {
  const probe = document.createElement("div");
  probe.style.setProperty(property, value);
  const serialized = probe.style.getPropertyValue(property);
  if (serialized === "") throw new Error(`serializedStyle: ${property}: ${value} is rejected here`);
  return serialized;
}

/**
 * Silences `console.error` for the rest of the test (React's report of an error a boundary
 * caught, expected dev warnings) and returns the spy, so the test can still assert the calls.
 * Restored after each test by vitest.setup.ts.
 */
export function silenceErrors(): MockInstance<typeof console.error> {
  return vi.spyOn(console, "error").mockImplementation(() => {});
}

/**
 * Silences `console.warn` for the rest of the test (the development advice of conventions 9.5)
 * and returns the spy. Restored after each test by vitest.setup.ts.
 */
export function silenceWarnings(): MockInstance<typeof console.warn> {
  return vi.spyOn(console, "warn").mockImplementation(() => {});
}

/**
 * Records `defaultPrevented` of every click once it has bubbled past React's root listener (a
 * document listener runs after it), including the clicks user-event synthesises for Enter and
 * Space. The listener is removed after the test (`onCleanup`).
 */
export function recordClicks(): boolean[] {
  const seen: boolean[] = [];
  const listener = (event: Event) => seen.push(event.defaultPrevented);
  document.addEventListener("click", listener);
  onCleanup(() => document.removeEventListener("click", listener));
  return seen;
}

export interface HydrateFromServerOptions {
  /**
   * Changes the server HTML before hydration, the way a user gesture before hydration would
   * (a checked radio, an `open` attribute). May be async, e.g. to let a queued `toggle` go by.
   */
  mutate?: (container: HTMLElement) => void | Promise<void>;
  /** The tree to hydrate, when it differs from the server-rendered `ui`. Defaults to `ui`. */
  client?: ReactNode;
  /**
   * Hydrate inside an async `act()`: needed when the client tree suspends (late Suspense
   * boundaries), since a render that suspends in a sync `act` never retries in jsdom.
   */
  inAct?: boolean;
  /**
   * Run after the hydrating render; defaults to `flushMicrotasks()`. Pass `null` to return right
   * after `render`, or another flush (`() => flushTasks(2)`) where queued events must run.
   */
  flush?: (() => Promise<void>) | null;
}

/**
 * Server-renders `ui` with `renderToString` into a fresh container appended to `document.body`,
 * applies `mutate` to that HTML, then hydrates it (`render(…, { hydrate: true })`) and flushes.
 * Testing Library's `cleanup()` unmounts the root and removes the container after the test.
 */
export async function hydrateFromServer(
  ui: ReactNode,
  { mutate, client = ui, inAct = false, flush = flushMicrotasks }: HydrateFromServerOptions = {},
): Promise<RenderResult> {
  const container = document.createElement("div");
  document.body.append(container);
  container.innerHTML = renderToString(ui);
  try {
    await mutate?.(container);
  } catch (error) {
    // Not rendered yet, so `cleanup()` would not remove it: later tests would see its elements.
    container.remove();
    throw error;
  }
  let result!: RenderResult;
  if (inAct) {
    await act(async () => {
      result = render(client, { container, hydrate: true });
    });
  } else {
    result = render(client, { container, hydrate: true });
  }
  if (flush !== null) await flush();
  return result;
}

/**
 * A promise `use()` reads synchronously (already marked fulfilled, as React expects): the server
 * render of a `Gate`, so the server HTML contains what the client will hydrate later.
 */
export function fulfilledPromise(): Promise<void> {
  return Object.assign(Promise.resolve(), { status: "fulfilled", value: undefined });
}

/**
 * A pending promise for a `Gate` on the client: a Suspense boundary behind it stays dehydrated
 * until `open()`, which marks it fulfilled the way React's `use` expects, then resolves it.
 */
export function hydrationGate(): { readonly promise: Promise<void>; open(): void } {
  const d = deferred();
  const p = Object.assign(d.promise, { status: "pending" }) as Promise<void> & {
    status?: string;
    value?: unknown;
  };
  return {
    promise: d.promise,
    open() {
      p.status = "fulfilled";
      p.value = undefined;
      d.resolve();
    },
  };
}

/** Suspends until `promise` is fulfilled (React's `use`), then renders `children`. */
export function Gate({
  promise,
  children,
}: {
  promise: Promise<void>;
  children: ReactNode;
}): ReactNode {
  use(promise);
  return children;
}

/** A plain component for `render={<PlainButton />}`: forwards every prop to a `<button>`. */
export function PlainButton(props: ComponentPropsWithRef<"button">): ReactNode {
  return <button {...props} />;
}
