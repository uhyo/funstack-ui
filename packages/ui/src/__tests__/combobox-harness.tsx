// The Combobox test harness, shared by combobox*.test.tsx (jsdom): the countries, the harness
// with a controlled value or text parent, the part queries and the search cache.
import { screen } from "@testing-library/react";
import { startTransition, use, useState } from "react";
import type { ReactNode } from "react";
import { deferred, setupUser, flushTasks, ErrorWatch } from "./helpers.js";
import type { ErrorProbe } from "./helpers.js";
import type { ControlMode } from "./helpers.js";
import { Combobox } from "../combobox/index.js";
import type {
  ComboboxInputValueChangeDetails,
  ComboboxOpenChangeDetails,
  ComboboxPopupProps,
  ComboboxRootSingleProps,
  ComboboxTriggerProps,
  ComboboxValueChangeDetails,
} from "../combobox/index.js";
import type { Rejectable } from "../internal/types.js";

export type ValueAction = (
  next: string | null,
  details: ComboboxValueChangeDetails & Rejectable,
) => unknown;
export type TextAction = (next: string, details: ComboboxInputValueChangeDetails) => void;
export type OpenAction = (next: boolean, details: ComboboxOpenChangeDetails) => unknown;

export interface Country {
  readonly code: string;
  readonly name: string;
  readonly disabled?: boolean;
}

export const COUNTRIES: readonly Country[] = [
  { code: "jp", name: "Japan" },
  { code: "jm", name: "Jamaica" },
  { code: "je", name: "Jersey", disabled: true },
  { code: "fr", name: "France" },
];

export function matching(query: string): readonly Country[] {
  const q = query.toLowerCase();
  return COUNTRIES.filter((c) => c.name.toLowerCase().includes(q));
}

export function Options({ query }: { query: string }) {
  return matching(query).map((c) => (
    <Combobox.Option
      key={c.code}
      value={c.code}
      disabled={c.disabled}
      data-testid={`opt-${c.code}`}
    >
      {c.name}
    </Combobox.Option>
  ));
}

export interface HarnessProps {
  root?: Partial<ComboboxRootSingleProps>;
  trigger?: Partial<ComboboxTriggerProps>;
  popup?: Partial<ComboboxPopupProps>;
  /** List content for a query; default: the countries matching it. */
  results?: (query: string) => ReactNode;
  /** Extra Popup content after the List (default: an Empty). */
  afterList?: ReactNode;
  errors?: ErrorProbe;
}

export function Harness({ root, trigger, popup, results, afterList, errors }: HarnessProps) {
  let box: ReactNode = (
    <Combobox.Root {...root}>
      <Combobox.Label data-testid="label">Country</Combobox.Label>
      <Combobox.Input data-testid="input" />
      <Combobox.Trigger data-testid="trigger" aria-label="Show all" {...trigger} />
      <Combobox.Clear data-testid="clear" aria-label="Clear" />
      <Combobox.Popup data-testid="popup" {...popup}>
        <Combobox.List data-testid="list">
          {({ query }) => (results ? results(query) : <Options query={query} />)}
        </Combobox.List>
        {afterList ?? <Combobox.Empty data-testid="empty">No country</Combobox.Empty>}
      </Combobox.Popup>
    </Combobox.Root>
  );
  if (errors) box = <ErrorWatch probe={errors}>{box}</ErrorWatch>;
  return (
    <>
      <button type="button" data-testid="elsewhere">
        Elsewhere
      </button>
      {box}
      <input data-testid="next" />
    </>
  );
}

/** "Update on success" controlled parent for `value` (conventions 2.3 item 4). */
export function ControlledValue({
  action,
  root,
  ...rest
}: HarnessProps & { action?: ValueAction }) {
  const { defaultValue, ...others } = root ?? {};
  const [value, setValue] = useState<string | null>(defaultValue ?? null);
  return (
    <>
      <output data-testid="parent-value">{String(value)}</output>
      <Harness
        {...rest}
        root={{
          ...others,
          value,
          valueChangeAction: async (next, details) => {
            await action?.(next, details);
            startTransition(() => setValue(next));
          },
        }}
      />
    </>
  );
}

export function ValueHarness({
  mode,
  action,
  ...rest
}: HarnessProps & { mode: ControlMode; action?: ValueAction }) {
  if (mode === "controlled") return <ControlledValue action={action} {...rest} />;
  return <Harness {...rest} root={{ ...rest.root, valueChangeAction: action }} />;
}

/** Controlled `inputValue` with a plain urgent `setState` in the body. */
export function ControlledText({ action, ...rest }: HarnessProps & { action?: TextAction }) {
  const [text, setText] = useState(rest.root?.defaultInputValue ?? "");
  const { defaultInputValue: _ignored, ...others } = rest.root ?? {};
  return (
    <>
      <output data-testid="parent-text">{text}</output>
      <Harness
        {...rest}
        root={{
          ...others,
          inputValue: text,
          onInputValueChange: (next, details) => {
            action?.(next, details);
            setText(next);
          },
        }}
      />
    </>
  );
}

export function TextHarness({
  mode,
  action,
  ...rest
}: HarnessProps & { mode: ControlMode; action?: TextAction }) {
  if (mode === "controlled") return <ControlledText action={action} {...rest} />;
  return <Harness {...rest} root={{ ...rest.root, onInputValueChange: action }} />;
}

export const input = () => screen.getByTestId("input") as HTMLInputElement;
export const popup = () => screen.getByTestId("popup");
export const list = () => screen.getByTestId("list");
export const option = (code: string) => screen.getByTestId(`opt-${code}`);
export const trigger = () => screen.getByTestId("trigger");
export const clearButton = () => screen.getByTestId("clear");
export const isOpen = () => popup().matches(":popover-open");
export const optionTexts = () => screen.queryAllByRole("option").map((o) => o.textContent);
export const hidden = () => document.querySelector<HTMLInputElement>('input[type="hidden"]');

/** Types into the (focused) input and runs the open. */
export async function typeText(user: ReturnType<typeof setupUser>, text: string) {
  if (document.activeElement !== input()) await user.click(input());
  await user.keyboard(text);
  await flushTasks(2);
}

interface TrackedPromise extends Promise<void> {
  status?: "pending" | "fulfilled";
  value?: undefined;
}

/**
 * A search cache keyed by query (design 6.1): `<Results query>` suspends until `resolve(query)`,
 * then renders the matching countries. A resolved query renders synchronously.
 */
export function createSearch() {
  const cache = new Map<string, { promise: Promise<void>; resolve: () => void }>();
  const entry = (query: string) => {
    let found = cache.get(query);
    if (found === undefined) {
      const d = deferred();
      (d.promise as TrackedPromise).status = "pending";
      found = { promise: d.promise, resolve: () => d.resolve() };
      cache.set(query, found);
    }
    return found;
  };
  function Results({ query }: { query: string }) {
    use(entry(query).promise);
    return <Options query={query} />;
  }
  /** Suspends until `resolve(gate)`; for content that is not a result list. */
  function Gate({ gate, children }: { gate: string; children: ReactNode }) {
    use(entry(gate).promise);
    return children;
  }
  return {
    Results,
    Gate,
    resolve(query: string): void {
      const found = entry(query);
      (found.promise as TrackedPromise).status = "fulfilled";
      found.resolve();
    },
  };
}
