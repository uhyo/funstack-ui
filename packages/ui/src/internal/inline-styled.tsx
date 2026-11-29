"use client";
// The one client component through which a directive-free Root with library styles renders its
// element (`Progress.Root`, `Meter.Root`; design/placement.md 12.1 "Implementers", conventions
// 7.1's second exception): a Root that a Server Component renders cannot read `<CSPProvider>`,
// so the rule is applied here, to the finished element.
import { cloneElement, isValidElement } from "react";
import type { CSSProperties, ReactNode } from "react";
import { resolveRender } from "./render-element.js";
import type { ElementLikeProps } from "./render-element.js";
import { hasEntries, useStyleWithheld, withheldStyle } from "./use-inline-style.js";

export interface InlineStyledProps {
  /** The Root's element, rendered without the library entries (its own `style` is the consumer's). */
  readonly element: ReactNode;
  /** The library entries, merged under the element's `style`. */
  readonly libraryStyle: CSSProperties | undefined;
  /** The id token of the value rule (the Root's `useId()`). */
  readonly styleId: string;
}

/**
 * Renders `element` with `libraryStyle` merged under its `style`, or, while the style is
 * withheld, with no `style`, the value rule's token in `data-fsui-style` and the rule beside it.
 * A lazy element (a Flight chunk still blocked, #226) is resolved first, as `renderElement`
 * resolves `render`.
 */
export function InlineStyled({ element: elementProp, libraryStyle, styleId }: InlineStyledProps) {
  const element = resolveRender(elementProp);
  const valid = isValidElement<ElementLikeProps>(element);
  const own = valid ? element.props.style : undefined;
  const csp = useStyleWithheld(valid && (hasEntries(libraryStyle) || own !== undefined));
  if (!valid) return element;
  if (csp === null) {
    const style = hasEntries(libraryStyle) ? { ...libraryStyle, ...own } : own;
    return cloneElement(element, { style, "data-fsui-style": undefined } as ElementLikeProps);
  }
  const { tokens, rule } = withheldStyle(csp, undefined, libraryStyle, styleId);
  const clone = cloneElement(element, {
    style: undefined,
    "data-fsui-style": tokens,
  } as ElementLikeProps);
  if (rule === null) return clone;
  return (
    <>
      {rule}
      {clone}
    </>
  );
}
