"use client";
import { useId, useState } from "react";
import { CheckboxGroup } from "@funstack/ui/checkbox-group";
import { fakeSave } from "./fake-api.js";

const toppings = [
  { value: "cheese", label: "Cheese" },
  { value: "ham", label: "Ham" },
  { value: "olives", label: "Olives" },
  { value: "basil", label: "Basil" },
];

// Controlled: your state takes a change after its save has succeeded. A click on "All toppings"
// goes from mixed to all, to none, and back to the last combination that was saved. If a save
// fails, only that change is undone, and the ActionErrorProvider of the app shows a toast.
export function CheckboxGroupToppings() {
  const idPrefix = useId();
  const itemId = (value: string) => `${idPrefix}-${value}`;
  const [selected, setSelected] = useState<readonly string[]>(["cheese"]);
  const [fail, setFail] = useState(false);

  return (
    <>
      <CheckboxGroup.Root
        className="demo-checkbox-group"
        value={selected}
        valueChangeAction={async (next) => {
          await fakeSave(`[${next.join(", ")}]`, { fail });
          setSelected(next);
        }}
      >
        <CheckboxGroup.Label>
          {({ pending }) => (
            <>Toppings {pending && <span className="demo-checkbox-group-saving">saving…</span>}</>
          )}
        </CheckboxGroup.Label>
        <label className="demo-field">
          <CheckboxGroup.Parent
            values={toppings.map((t) => t.value)}
            aria-controls={toppings.map((t) => itemId(t.value)).join(" ")}
            className="demo-checkbox"
          />
          All toppings
          <span className="demo-spinner demo-checkbox-group-spinner" aria-hidden />
        </label>
        {toppings.map((topping) => (
          <label key={topping.value} className="demo-field demo-nested">
            <CheckboxGroup.Item
              id={itemId(topping.value)}
              value={topping.value}
              className="demo-checkbox"
            />
            {topping.label}
            <span className="demo-spinner demo-checkbox-group-spinner" aria-hidden />
          </label>
        ))}
      </CheckboxGroup.Root>
      <div className="demo-row demo-options">
        <label className="demo-field">
          <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />
          Make the save fail
        </label>
      </div>
      <output className="demo-readout">
        saved toppings: <code>{selected.join(", ") || "none"}</code>
      </output>
    </>
  );
}
