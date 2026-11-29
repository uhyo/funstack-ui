// Probe app 2 for issue #231: `use(browser())` and per-instance values in a nonce'd hoisted <style>.
import { Suspense, use, useId, useState, useSyncExternalStore } from "react";
import type { CSSProperties, ReactNode } from "react";
import { browser } from "react-dom";

const noop = () => () => {};
const useWithheld = () => useSyncExternalStore(noop, () => false, () => true);

/** Idea 2: values in a per-instance rule while the style is withheld; inline afterwards. */
function Valued({ id: domId, value }: { id: string; value: number | null }) {
  const id = useId();
  const withheld = useWithheld();
  const [v, setV] = useState(value);
  const style = (v === null ? {} : { "--v": `${v}%` }) as CSSProperties;
  return (
    <>
      {withheld && v !== null ? (
        <style href={`fsui-v-${id}`} precedence="fsui-values" nonce="abc">
          {`[data-fsui-style~="${id}"]{--v:${v}%}`}
        </style>
      ) : null}
      <div
        id={domId}
        className="valued"
        style={withheld ? undefined : style}
        data-fsui-style={withheld ? id : undefined}
        onClick={() => setV((x) => (x === null ? 10 : null))}
      >
        valued
      </div>
    </>
  );
}

// Suspends on the server only when asked to (a boundary that streams after the shell).
export const lateGate: { promise: Promise<void> | null } = { promise: null };
function Late({ children }: { children: ReactNode }) {
  if (typeof window === "undefined" && lateGate.promise !== null) use(lateGate.promise);
  return children;
}

/** Idea 1: a part that only ever renders in the browser. */
function BrowserOnly() {
  use(browser("probe: strict CSP"));
  return (
    <div id="bo" style={{ "--v": "30%" } as CSSProperties}>
      browser only
    </div>
  );
}

export function Document2({ which }: { which: "values" | "browser" | "browser-no-boundary" }) {
  return (
    <html data-app={which}>
      <head>
        <style nonce="abc">{".valued{min-width:var(--v, 1px);display:inline-block}"}</style>
      </head>
      <body>
        <div id="root">
          {which === "values" ? (
            <>
              <Valued id="shell" value={30} />
              <Suspense fallback={<i id="fallback">…</i>}>
                <Late>
                  <Valued id="late" value={60} />
                </Late>
              </Suspense>
            </>
          ) : which === "browser" ? (
            <Suspense fallback={<i id="fallback">fallback</i>}>
              <BrowserOnly />
            </Suspense>
          ) : (
            <BrowserOnly />
          )}
        </div>
      </body>
    </html>
  );
}
