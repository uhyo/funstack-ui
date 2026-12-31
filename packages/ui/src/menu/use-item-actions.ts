"use client";
import { useCallback, useRef, useState } from "react";
import { afterScope } from "../internal/action/action-scope.js";
import { isThenable } from "../internal/action/is-thenable.js";
import type { MenuContextValue } from "./menu-context.js";

/**
 * The actions of a menu's items that are unsettled (design/components/menu.md 2.3 rules 3 and 4):
 * while there is one, the Root is pending and the closed Popup keeps its content. An item of a
 * submenu counts in every menu on its path. Urgent state, set outside the item's transition: it
 * shows at once, and it ends with the promise, whatever else holds the commit.
 */
export function useItemActions(
  parent: MenuContextValue | null,
): Pick<MenuContextValue, "itemsPending" | "trackAction"> {
  const [itemsPending, setItemsPending] = useState(false);
  const unsettled = useRef(0);
  const trackInParent = parent?.trackAction;
  const trackAction = useCallback(
    (result: unknown): unknown => {
      if (!isThenable(result)) return result;
      // One `then` for a consumer's own thenable: the caller awaits the promise returned here.
      const promise = Promise.resolve(result);
      if (unsettled.current++ === 0) afterScope(() => setItemsPending(true));
      const settled = (): void => {
        if (--unsettled.current === 0) setItemsPending(false);
      };
      promise.then(settled, settled);
      return trackInParent === undefined ? promise : trackInParent(promise);
    },
    [trackInParent],
  );
  return { itemsPending, trackAction };
}
