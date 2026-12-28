import type { PropRow } from "../components/Tables.js";

/** The `className` / `style` / `children` rows every rendering part shares. */
export function functionProps(state: string, childrenNote?: string): PropRow[] {
  return [
    {
      name: "className",
      type: `string | ((state: ${state}) => string | undefined)`,
      description: "A class name, or a function of the part's state.",
    },
    {
      name: "style",
      type: `CSSProperties | ((state: ${state}) => CSSProperties | undefined)`,
      description: "Inline style, or a function of the part's state.",
    },
    {
      name: "children",
      type: `ReactNode | ((state: ${state}) => ReactNode)`,
      description: childrenNote ?? "Content, or a function of the part's state.",
    },
  ];
}

/** The `className` / `style` rows alone, for a part whose `children` row is special or absent. */
export function stylingProps(state: string): PropRow[] {
  return functionProps(state).slice(0, 2);
}

/**
 * The closing sentence of every state change action row (`xChangeAction`, `valueCommitAction`),
 * identical on every page (#262). Inline Markdown: append it to a string description, or render
 * it with `inline()` in a JSX one.
 */
export const ACTION_WAITS =
  "The change waits for a promise that this action returns, and [not for other pending actions](/concepts/action-props#pending-actions-hold-transitions). Don't add it only to log: use the [event log](/concepts/event-log) or see [Logging without waiting](/concepts/action-props#logging).";

/** The opening sentence of every `render` row. */
export function renderDescription(element: string): string {
  return `Replaces the default <${element}> (element form), or takes over the rendering (function form).`;
}

/** The `render` row, with an optional note on what the replacement must keep. */
export function renderProp(element: string, state: string, note?: string): PropRow {
  return {
    name: "render",
    type: `ReactElement | ((props, state: ${state}) => ReactNode)`,
    description:
      note === undefined ? renderDescription(element) : `${renderDescription(element)} ${note}`,
  };
}
