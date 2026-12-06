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
  "With this prop, even a synchronous one, the change runs in a transition and waits for every pending action in the app. Don't add it only to log: see [Logging without waiting](/concepts/action-props#logging).";

/**
 * The closing sentence of every overlay's `openChangeAction` row: `ACTION_WAITS`, pointing at the
 * request handler that logs without the wait (#282).
 */
export const OPEN_ACTION_WAITS =
  "With this prop, even a synchronous one, the change runs in a transition and waits for every pending action in the app. Don't add it only to log: `onOpenChangeRequest` hears the same requests without the wait ([Logging without waiting](/concepts/action-props#logging)).";

/**
 * The `onOpenChangeRequest` row of the nine owners of an overlay's `open` (#282, the same text on
 * every page). `details` is the page's details type; `examples` names the component's requests.
 */
export function openChangeRequestProp(details: string, examples: string): PropRow {
  return {
    name: "onOpenChangeRequest",
    type: `UrgentChangeHandler<boolean, ${details}>`,
    description: `Requests, observed: called once for each open or close a part asks for (${examples}), where it is asked and before \`openChangeAction\`, with or without one, with the same \`details\` minus \`reject\`. Not awaited and never puts the change in a transition: without \`openChangeAction\`, nothing waits. It cannot refuse the request and is not told the outcome. Not called for a dismissal (\`onOpenChange\`) or for an open that a controlled Root without \`openChangeAction\` drops. The place to log requests ([Request handlers](/concepts/action-props#request-handlers)). Selects library mode. May return a promise; a rejection or a throw goes to \`reportError\`.`,
  };
}

/** The opening sentence of every `render` row. */
export function renderDescription(element: string): string {
  return `Replace the default <${element}> (element form) or take over rendering (function form).`;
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
