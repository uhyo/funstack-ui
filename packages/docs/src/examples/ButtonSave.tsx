"use client";
import { startTransition, useOptimistic, useState } from "react";
import { Button } from "@funstack/ui/button";
import { toast } from "@funstack/ui/toast";
import { DemoActionErrors } from "./DemoActionErrors.js";
import { fakeSave } from "./fake-api.js";

// Three Buttons with a 1.2 s fake save. Click Save several times quickly: the action runs once
// (the call counter, optimistic so it counts at once), because whilePending="ignore" makes the
// Button ignore activation while its own action is pending. The second Button rejects: the
// message comes from the ActionErrorProvider in DemoActionErrors. The third shows its own toast.
export function ButtonSave() {
  const [calls, setCalls] = useState(0);
  const [saved, setSaved] = useState(0);
  const [optimisticCalls, addCall] = useOptimistic(calls, (n) => n + 1);

  return (
    <div className="demo-stack">
      <div className="demo-row">
        <Button
          className="demo-btn"
          whilePending="ignore"
          action={async () => {
            addCall(undefined);
            setCalls((c) => c + 1);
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
        <output className="demo-readout">
          Action calls: {optimisticCalls}. Saves: {saved}.
        </output>
      </div>

      <DemoActionErrors>
        <Button
          className="demo-btn"
          action={() => fakeSave("the deletion", { ms: 1200, fail: true })}
        >
          {({ pending }) => (pending ? "Deleting…" : "Delete (rejects)")}
        </Button>
      </DemoActionErrors>

      <Button
        className="demo-btn"
        action={async (details) => {
          try {
            await fakeSave("the copy", { ms: 1200, fail: true });
            toast({ title: "Copied" });
          } catch (error) {
            toast({ title: "Copy failed", description: String(error), type: "error" });
            details.reject(); // handled here: nothing goes to the ActionErrorProvider
          }
        }}
      >
        {({ pending }) => (pending ? "Copying…" : "Copy (fails, caught)")}
      </Button>
    </div>
  );
}
