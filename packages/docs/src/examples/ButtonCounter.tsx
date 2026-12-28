"use client";
import { startTransition, useState } from "react";
import { Button } from "@funstack/ui/button";
import { fakeSave } from "./fake-api.js";

// Two Buttons where every click counts. The first action is synchronous, so there is nothing to
// wait for and every click runs. The second awaits a 1 s fake request, during which a Button
// ignores clicks by default: whilePending="run" makes every click run the action.
export function ButtonCounter() {
  const [count, setCount] = useState(0);
  const [jobs, setJobs] = useState(0);

  return (
    <div className="demo-stack">
      <div className="demo-row">
        <Button className="demo-btn" action={() => setCount((c) => c + 1)}>
          +1
        </Button>
        <output className="demo-readout">Count: {count}</output>
      </div>
      <div className="demo-row">
        <Button
          className="demo-btn"
          whilePending="run"
          action={async () => {
            await fakeSave("the job", { ms: 1000 });
            startTransition(() => setJobs((j) => j + 1));
          }}
        >
          Add job
        </Button>
        <output className="demo-readout">Jobs: {jobs}</output>
      </div>
    </div>
  );
}
