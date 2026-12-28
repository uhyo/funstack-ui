"use client";
import { useDevWarning } from "../use-dev-warning.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Development check of an action prop (conventions 2.3.1): the dispatch function of
 * `useActionState` must be called inside a transition, and an action prop is called in the event
 * while another action is pending. React names the function `bound dispatchActionState` in its
 * development builds, so the mistake is found on the first render and not only under load. A
 * wrapper around it is not recognised. Not for `Form.Root action`, which always runs in a
 * transition.
 */
export const useDispatchCheck: (part: string, prop: string, action: unknown) => void = isDev
  ? useDispatchCheckDev
  : () => {};

function useDispatchCheckDev(part: string, prop: string, action: unknown): void {
  useDevWarning(
    typeof action === "function" && action.name === "bound dispatchActionState",
    isDev &&
      `${part}: \`${prop}\` was given the dispatch function of \`useActionState\`. React ` +
        "requires it to be called inside a transition, which this prop does not always do (it " +
        "is called in the event while another action is pending). Pass an async function that " +
        "awaits the work, or give the dispatch to `Form.Root action`.",
  );
}
