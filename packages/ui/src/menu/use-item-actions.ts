"use client";
import { useCallback, useRef, useState } from "react";
import { afterScope } from "../internal/action/action-scope.js";
import { isThenable } from "../internal/action/is-thenable.js";
import type { MenuContextValue } from "./menu-context.js";

/**
 * The actions of a menu's items that are unsettled (design/components/menu.md 2.3 rules 3 and 4):
 * while there is one, the Root is pending, and while one is `keep` the closed Popup keeps its
 * content. An item of a submenu counts in every menu on its path. Urgent state, set outside the
 * item's transition: it shows at once, and it ends with the promise, whatever else holds the commit.
 */
export function useItemActions(
  parent: MenuContextValue | null,
): Pick<MenuContextValue, "itemsPending" | "itemsKept" | "trackAction"> {
  const [itemsPending, setItemsPending] = useState(false);
  const [itemsKept, setItemsKept] = useState(false);
  const counts = useRef({ unsettled: 0, kept: 0 });
  const trackInParent = parent?.trackAction;
  const trackAction = useCallback(
    (result: unknown, keep: boolean): unknown => {
      if (!isThenable(result)) return result;
      // One `then` for a consumer's own thenable: the caller awaits the promise returned here.
      const promise = Promise.resolve(result);
      const count = (by: 1 | -1): void => {
        const now = counts.current;
        now.unsettled += by;
        if (keep) now.kept += by;
        setItemsPending(now.unsettled > 0);
        setItemsKept(now.kept > 0);
      };
      afterScope(() => count(1));
      const settled = (): void => count(-1);
      promise.then(settled, settled);
      return trackInParent === undefined ? promise : trackInParent(promise, keep);
    },
    [trackInParent],
  );
  return { itemsPending, itemsKept, trackAction };
}
