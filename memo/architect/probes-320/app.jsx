// One app, rendered on the server (renderToString) and hydrated. `Late` suspends on the client
// only, so its Suspense boundary stays dehydrated until `window.__resolve()` is called.
import {
  createContext, memo, startTransition, Suspense, use, useContext, useDeferredValue,
  useLayoutEffect, useOptimistic, useState, useSyncExternalStore, useTransition,
} from "react";

const isClient = typeof window !== "undefined";
const S = () => (isClient ? window.__scenario : globalThis.__scenario);
const gate = isClient ? new Promise((r) => (window.__resolve = r)) : null;

const Ctx = createContext(0);
const Other = createContext(0);

// A tiny keyed store, as the design proposes.
function createStore(initial) {
  let value = initial;
  const listeners = new Set();
  return {
    initial,
    get: () => value,
    set(next) { value = next; for (const l of listeners) l(); },
    subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
  };
}
const store = createStore(0);

function StoreReader({ id }) {
  const v = useSyncExternalStore(store.subscribe, store.get, () => store.initial);
  return <span id={id}>{v}</span>;
}
function CtxReader({ id }) {
  return <span id={id}>{useContext(Ctx)}</span>;
}
function Late() {
  if (isClient) use(gate);
  if (isClient) window.__lateRenders = (window.__lateRenders ?? 0) + 1;
  return (
    <p id="late">
      content <StoreReader id="late-store" /> <CtxReader id="late-ctx" />
    </p>
  );
}
// The consumer's part of the tree: stable element identity from the root render.
const Body = memo(function Body() {
  return (
    <div>
      <StoreReader id="store" />
      {S().includes("no-outside-reader") || S().includes("reader-after") ? null : <CtxReader id="ctx" />}
      <Suspense fallback={<p id="fb">fallback</p>}>
        <Late />
      </Suspense>
      {S().includes("reader-after") ? <CtxReader id="ctx" /> : null}
    </div>
  );
});

// A library part: re-renders from the store, passes `children` through untouched.
function Part({ children }) {
  const v = useSyncExternalStore(store.subscribe, store.get, () => store.initial);
  return <section id="part" data-v={v}>{children}</section>;
}
// A consumer component that owns state and creates the <Suspense> element itself.
function Owner() {
  const [n, setN] = useState(0);
  if (isClient) window.__owner = { sync: () => setN(1), transition: () => startTransition(() => setN(1)) };
  return (
    <div id="owner" data-n={n}>
      <Suspense fallback={<p id="fb">fallback</p>}>
        <Late />
      </Suspense>
    </div>
  );
}
const PartBody = memo(function PartBody() {
  return (
    <Part>
      <Suspense fallback={<p id="fb">fallback</p>}>
        <Late />
      </Suspense>
    </Part>
  );
});

function Root({ children }) {
  const [v, setV] = useState(0);
  const [plain, setPlain] = useState(0);
  const [isPending, start] = useTransition();
  const deferred = useDeferredValue(v);
  const [optimistic, addOptimistic] = useOptimistic(v, (_, next) => next);
  const [effectValue, setEffectValue] = useState(0);
  useLayoutEffect(() => {
    if (S().startsWith("layout-effect-context")) setEffectValue(1);
  }, []);
  if (isClient) {
    window.__act = {
      "sync-context": () => setV(1),
      "transition-context": () => start(() => setV(1)),
      "plain-transition-context": () => startTransition(() => setV(1)),
      "deferred-context": () => setV(1),
      "optimistic-context": () => start(async () => { addOptimistic(1); await new Promise((r) => setTimeout(r, 300)); startTransition(() => setV(1)); }),
      "store": () => store.set(1),
      "plain-state": () => setPlain(1),
      "store-in-layout-effect": () => setPlain(1),
      "layout-effect-context": () => {},
      "other-context-sync": () => setV(1),
      "part-store": () => store.set(1),
      "owner-sync-rerender": () => window.__owner.sync(),
      "owner-transition-rerender": () => window.__owner.transition(),
      "optimistic-store": () => start(async () => { addOptimistic(1); await new Promise((r) => setTimeout(r, 300)); startTransition(() => setV(1)); }),
      "optimistic-store-reject": () => start(async () => { addOptimistic(1); await new Promise((r) => setTimeout(r, 300)); }),
      "sync-context-no-outside-reader": () => setV(1),
      "sync-context-reader-after": () => setV(1),
      "transition-context-no-outside-reader": () => start(() => setV(1)),
      "deferred-context-no-outside-reader": () => setV(1),
      "optimistic-context-no-outside-reader": () => start(async () => { addOptimistic(1); await new Promise((r) => setTimeout(r, 300)); startTransition(() => setV(1)); }),
      "layout-effect-context-no-outside-reader": () => {},
    };
    window.__pending = isPending;
  }
  useLayoutEffect(() => {
    if (S() === "store-in-layout-effect" && plain === 1) store.set(1);
  }, [plain]);
  // The design: the Root publishes what it rendered (optimistic value, pending) after every commit.
  useLayoutEffect(() => {
    if (S().startsWith("optimistic-store") && store.get() !== optimistic) store.set(optimistic);
  }, [optimistic]);
  const ctxValue =
    S().startsWith("deferred-context") ? deferred
    : S().startsWith("optimistic-context") ? optimistic
    : S().startsWith("layout-effect-context") ? effectValue
    : S().startsWith("optimistic-store") || S().startsWith("owner") || S() === "part-store" || S() === "other-context-sync" || S() === "store" || S() === "plain-state" || S() === "store-in-layout-effect" ? 0
    : v;
  return (
    <Other value={S() === "other-context-sync" ? v : 0}>
      <Ctx value={ctxValue}>
        <div id="root" data-plain={plain} data-pending={isPending ? "" : undefined}>{children}</div>
      </Ctx>
    </Other>
  );
}

export function App() {
  return (
    <Root>
      {S() === "part-store" ? <PartBody /> : S().startsWith("owner") ? <Owner /> : <Body />}
    </Root>
  );
}
