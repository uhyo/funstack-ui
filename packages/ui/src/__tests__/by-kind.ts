type OpenChange<D> = (next: boolean, details: D) => unknown;

/**
 * One `openChangeAction` out of two functions (conventions 3.9.1): `request` is asked, `fact` is
 * told. Without a `fact`, `request` hears both. `undefined` when both are, so that a harness can
 * render a Root with no callback.
 */
export function byKind<D>(
  request: OpenChange<D> | undefined,
  fact: OpenChange<D> | undefined,
):
  | ((next: boolean, details: D & { readonly kind: "request" | "fact" }) => Promise<void>)
  | undefined {
  if (request === undefined && fact === undefined) return undefined;
  return (next, details) =>
    (details.kind === "fact" && fact !== undefined ? fact : request)?.(
      next,
      details,
    ) as Promise<void>;
}
