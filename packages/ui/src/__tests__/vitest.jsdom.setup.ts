// jsdom-only setup (the `jsdom` and `jsdom-isolated` projects), run before vitest.setup.ts.
//
// Focus-fixup stress mode (#272): `FUNSTACK_FOCUS_FIXUP=microtask pnpm test:jsdom`. jsdom 31 runs
// HTML's focus fixup on its own rendering timer (a 16 ms interval started by a style change while
// an element has focus), so whether it moves focus out of a hidden popup before or after a
// shim's queued `toggle` / `close` task depends on timing: a row that reads focus at such an
// event can flake. In this mode the fixup also runs in a microtask after every request, so it
// always comes before any queued task: an order dependence fails every time instead of now and
// then. Off by default (the normal order is the more common one in browsers); patched once per
// window (`isolate: false`).
import { createRequire } from "node:module";

interface FixupWindow {
  _requestFocusFixup?: () => void;
  _document?: { _isDestroyed?: boolean };
}

const PATCHED = Symbol.for("funstack-ui.test.focusFixupMicrotask");

// `typeof window`: a file of these projects may ask for `@vitest-environment node`.
if (process.env["FUNSTACK_FOCUS_FIXUP"] === "microtask" && typeof window !== "undefined") {
  const win = window as unknown as FixupWindow & Record<symbol, unknown>;
  const request = win._requestFocusFixup;
  if (typeof request !== "function") {
    throw new Error("FUNSTACK_FOCUS_FIXUP=microtask: this jsdom has no _requestFocusFixup.");
  }
  if (!(PATCHED in win)) {
    const require = createRequire(import.meta.url);
    // jsdom has no `exports` map: its internals are reachable by path.
    const { focusFixup } = require("jsdom/lib/jsdom/living/helpers/focusing.js") as {
      focusFixup: (document: unknown) => void;
    };
    win._requestFocusFixup = function (this: FixupWindow) {
      request.call(this);
      queueMicrotask(() => {
        const document = win._document;
        if (document !== undefined && document._isDestroyed !== true) focusFixup(document);
      });
    };
    Object.defineProperty(win, PATCHED, { value: true });
  }
}
