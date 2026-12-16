"use client";
import { isValidElement, use, useMemo } from "react";
import type { ReactNode, Ref } from "react";
import { useCopyCheck } from "./use-copy-check.js";
import { CSPContext } from "./csp-context.js";
import {
  hasEntries,
  mayRenderValueRule,
  useStyleWithheld,
  withheldStyle,
} from "./use-inline-style.js";
import { mergeRefs } from "./merge-props.js";
import { renderElement, resolveRender } from "./render-element.js";
import type { ElementLikeProps, RenderElementOptions } from "./render-element.js";

export {
  availability,
  cancelClick,
  disabledButton,
  isHostButton,
  rendersButton,
  resolveRender,
  resolveStateValue,
} from "./render-element.js";
export type { Availability, DataAttributes } from "./render-element.js";

export interface UseRenderOptions<Props extends ElementLikeProps, State> extends Omit<
  RenderElementOptions<Props, State>,
  "ref" | "withheld"
> {
  /** The library's own ref, if the part needs the DOM node. */
  ref?: Ref<unknown> | undefined;
  /**
   * The id token of the part's value rule (placement.md 12.1): only the parts with values
   * (`libraryStyle`) pass one, from a `useId()` they already have.
   */
  styleId?: string | undefined;
}

/**
 * Resolves `render` and the function-form `className` / `style` / `children` of a part against
 * its state and produces the element (conventions 1.2, 1.3, 1.4). The pure work is
 * `renderElement` (`render-element.ts`); this hook adds the memoised ref merge, the
 * `inlineStyles="after-hydration"` decision (placement.md 12.1: no `style` in a server render nor
 * the part's hydration render, the recipe tokens and, under a nonce, the value rule beside the
 * element instead), and in development the duplicate-copy check (`use-copy-check.ts`,
 * conventions 9.5).
 */
export function useRender<Props extends ElementLikeProps, State>(
  options: UseRenderOptions<Props, State>,
): ReactNode {
  const { props, ref, styleRecipe, libraryStyle, styleId } = options;
  useCopyCheck();
  // A lazy element (a Server Component's element prop from a blocked Flight chunk, #226) is
  // resolved once here, so the ref merge and `renderElement` see the element itself.
  const render = resolveRender(options.render);

  // Something to withhold: library entries, a consumer `style` (function form included), a
  // `render` element (it may carry a `style`), or a style the part owns in `libraryProps`.
  const hasStyle =
    (styleRecipe !== undefined && styleRecipe.length > 0) ||
    hasEntries(libraryStyle) ||
    options.style !== undefined ||
    isValidElement(render) ||
    (options.libraryProps as ElementLikeProps | undefined)?.style !== undefined;
  const csp = useStyleWithheld(hasStyle);
  const withheld =
    csp === null ? undefined : withheldStyle(csp, styleRecipe, libraryStyle, styleId);

  const consumerRef = (props as ElementLikeProps).ref;
  const elementRef = isValidElement<ElementLikeProps>(render) ? render.props.ref : undefined;
  // Memoised so that the callback ref keeps its identity across renders and React does not
  // detach and re-attach the node every time. On the part's own host element one ref is passed
  // through as it is and none gives no ref (no wrapper to allocate): only a `render` element or
  // function can hand the ref to a component that calls it with `null` React-18-style, which a
  // library cleanup-style callback does not take (conventions 1.4 "Merged refs").
  const host = render === undefined;
  const mergedRef = useMemo(
    () => elementRefFor(host, ref, consumerRef, elementRef),
    [host, ref, consumerRef, elementRef],
  );

  const element = renderElement<Props, State>({ ...options, render, ref: mergedRef, withheld });
  if (!mayRenderValueRule(use(CSPContext), styleId)) return element;
  // Beside the element, never in its children: a `render` element with children of its own wins
  // over `children` (the tooltip skip-delay rule's placement). Hoisted into <head> by React. The
  // shape is the same whether or not this render has a rule, so the element is not remounted by
  // the render right after hydration (a lone element reconciled against an array is a new one).
  return (
    <>
      {withheld?.rule ?? null}
      {element}
    </>
  );
}

/** The ref of a part's element: the merge, or on a host element the one ref there is (or none). */
function elementRefFor(
  host: boolean,
  own: Ref<unknown> | undefined,
  consumer: Ref<unknown> | undefined,
  element: Ref<unknown> | undefined,
): Ref<unknown> | undefined {
  if (host && (own == null || consumer == null)) return own ?? consumer ?? undefined;
  return mergeRefs(own, consumer, element);
}
