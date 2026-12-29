"use client";
import { startTransition, useState } from "react";
import { Button } from "@funstack/ui/button";
import { fakeSave } from "./fake-api.js";

// Click Save several times quickly: the action runs once, because a Button ignores clicks until
// the promise of its action has settled. The second Button rejects: it can be used again, and the
// ActionErrorProvider of the app shows a toast.
export function ButtonSave() {
  const [saved, setSaved] = useState(0);

  return (
    <div className="demo-stack">
      <div className="demo-row">
        <Button
          className="demo-btn"
          action={async () => {
            await fakeSave("the draft", { ms: 1200 });
            startTransition(() => setSaved((s) => s + 1));
          }}
        >
          {({ pending }) => (
            <>
              {pending && <span className="demo-spinner" aria-hidden />}
              {pending ? "Saving…" : "Save"}
            </>
          )}
        </Button>
        <output className="demo-readout">Saves: {saved}</output>
      </div>
      <Button
        className="demo-btn"
        action={() => fakeSave("the deletion", { ms: 1200, fail: true })}
      >
        {({ pending }) => (pending ? "Deleting…" : "Delete (rejects)")}
      </Button>
    </div>
  );
}
