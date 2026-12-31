// React does not document this. `useMounted`, `useFormOwnerEvent` and the custom validity of a Field
// rely on it: if it fails after an upgrade of React, they take a hide by an `<Activity>` for an
// unmount, or never end.
import { render } from "@testing-library/react";
import { Activity, StrictMode, useInsertionEffect, useLayoutEffect } from "react";
import { expect, it } from "vitest";

type Mode = "visible" | "hidden";

it.each([false, true])(
  "React runs the cleanup of an insertion effect at the unmount only (StrictMode: %s)",
  (strict) => {
    const log: string[] = [];
    function Child() {
      useInsertionEffect(() => {
        log.push("insertion");
        return () => void log.push("insertion cleanup");
      }, []);
      useLayoutEffect(() => {
        log.push("layout");
        return () => void log.push("layout cleanup");
      }, []);
      return null;
    }
    const app = (mode: Mode, outer: Mode = "visible", child = true) => {
      const ui = (
        <Activity mode={outer}>
          <Activity mode={mode}>{child && <Child />}</Activity>
        </Activity>
      );
      return strict ? <StrictMode>{ui}</StrictMode> : ui;
    };
    const { rerender, unmount } = render(app("visible"));
    const step = (ui: React.ReactNode) => {
      log.length = 0;
      rerender(ui);
      return [...log];
    };
    expect(step(app("hidden"))).toEqual(["layout cleanup"]);
    expect(step(app("hidden", "hidden"))).toEqual([]);
    expect(step(app("visible", "hidden"))).toEqual([]);
    expect(step(app("visible"))[0]).toBe("layout");
    // At the unmount it is told apart from a hide: the insertion effect's cleanup is first.
    log.length = 0;
    rerender(app("visible", "visible", false));
    expect(log).toEqual(["insertion cleanup", "layout cleanup"]);
    rerender(app("visible"));
    rerender(app("hidden"));
    expect(step(app("hidden", "visible", false))).toEqual(["insertion cleanup"]);
    rerender(app("visible"));
    rerender(app("hidden"));
    log.length = 0;
    unmount();
    expect(log).toEqual(["insertion cleanup"]);
  },
);
