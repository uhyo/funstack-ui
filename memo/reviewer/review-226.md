# Review: dev/226 (lazy-wrapped `render` element), 294ec26d

Verdict: **acceptable with minor fixes**. Typecheck, lint and the 25 new rows pass.

## Verified
- React 19.3.1 `mapIntoArray` (react.development.js): `REACT_LAZY_TYPE` -> `_init(_payload)`
  recursively, thenables via `resolveThenable`; `forEach` wraps `mapChildren` but its callback
  returns undefined, so the raw child (original key) reaches the callback. The react-server build
  exports `Children` and `use`, so the directive-free parts (Progress, Meter, Separator...) work.
- `use()` (react-dom-client) accepts thenables/contexts only; a lazy would throw. Passing the
  thrown chunk is right; Flight's `then` initialises `resolved_model` chunks.
- Every call site of `resolveRender` / predicates / `mergeRenderRef` is in a render body
  (prop literals, hook bodies); none in a handler, effect or `useMemo` callback.
- Plain element cost: one `typeof`/`$$typeof` check per reader. Fine.
- SSR rows compare lazy HTML to plain HTML byte-for-byte and hydrate with no errors.

## Findings
1. (minor) Undocumented dependency. Lazy resolution in `Children` is implementation behaviour
   (not on react.dev; `Children` is listed as a legacy API). Acceptable since the rows use the
   `_init/_payload` shape and real `React.lazy`, so a React change fails CI. Say so in the
   conventions 1.2 bullet ("relies on undocumented behaviour, pinned by render-lazy.test.tsx").
2. (minor) Loop guard: only the last settled thenable is remembered. A broken initializer that
   alternates T1/T2 (both settled) loops forever; use a `Set`. Also with a nested pending chain
   (lazy -> pending lazy) on a replay with retained thenable state, `use(T2)` at index 0 meets
   T1 and React logs "suspended by an uncached promise", then the guard rethrows T2 raw. Could
   not reproduce under act (tried two variants); theoretical, but worth a row.
3. (minor) Array flattening: a lazy resolving to `[<a/>]` becomes `<a/>` while a plain
   `render={[<a/>]}` warns. A lazy resolving to a component function (`render={LazyComp}`
   without JSX) yields `[]` and warns "an array", misleading. Return `resolved[0]` only when
   the lazy resolved to a single non-array value, or describe `[]` as "nothing".
4. (nit) `warnInvalidRender` runs in production and its message ships in the bundle; gate the
   call with `isDev` like other warnings.
5. (nit) Dev warning: no false positives found. `null`/`false` are outside `RenderProp`, so a
   warning there is correct; no internal caller passes them (Drawer forwards `render` as is).

## Alternatives considered
- Wrapper component rendering the lazy as a child: cannot work, the part must know the
  resolved type before render (`rendersButton`, `type`, disabled branch) and must clone it.
- Reading `_payload.status/value`: Flight-specific (React.lazy uses `_status/_result`); more
  private than `Children`. Calling `render._init(render._payload)` directly would be simpler and
  skip flattening, but is private API. Current choice is defensible.
