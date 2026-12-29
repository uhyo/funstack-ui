"use client";
import { useState } from "react";
import { Checkbox } from "@funstack/ui/checkbox";
import { fakeSave } from "./fake-api.js";

// Two ways to handle a failing save. The first checkbox catches the error, shows its own message
// and calls `details.reject()`. The second has no code for errors, so the ActionErrorProvider of
// the app shows a toast. Both go back to the old value.
export function CheckboxReject() {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="demo-stack">
      <label className="demo-field">
        <Checkbox
          className="demo-checkbox"
          checkedChangeAction={async (_next, details) => {
            try {
              await fakeSave("the first task", { fail: true });
            } catch {
              setError("The task is locked.");
              details.reject();
            }
          }}
        />
        Own message
      </label>
      {error && (
        <p className="demo-inline-error" role="alert">
          {error}
        </p>
      )}
      <label className="demo-field">
        <Checkbox
          className="demo-checkbox"
          checkedChangeAction={() => fakeSave("the second task", { fail: true })}
        />
        Message of the app
      </label>
    </div>
  );
}
