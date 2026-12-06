"use client";
import { use } from "react";
import { Popover } from "@funstack/ui/popover";
import { sleep } from "./fake-api.js";

interface Build {
  readonly status: string;
  readonly duration: string;
  readonly failed: readonly string[];
}

// A pretend CI API with a cache: one promise per build, read with `use()`. The first open fetches
// (900 ms); later ones open at once.
const cache = new Map<number, Promise<Build>>();
function fetchBuild(id: number): Promise<Build> {
  let promise = cache.get(id);
  if (promise === undefined) {
    promise = sleep(900).then(() => ({
      status: "2 tests failed",
      duration: "4 min 12 s",
      failed: ["checkout.test.ts", "cart.test.ts"],
    }));
    cache.set(id, promise);
  }
  return promise;
}

// Suspends until the build has loaded: the open is a transition, so the popup appears complete and
// meanwhile both buttons are `data-pending`.
function BuildSummary({ id }: { id: number }) {
  const build = use(fetchBuild(id));
  return (
    <>
      <p>
        {build.status}, {build.duration}.
      </p>
      <ul>
        {build.failed.map((file) => (
          <li key={file}>
            <code>{file}</code>
          </li>
        ))}
      </ul>
    </>
  );
}

// "Build #482" opens the Popover on interest (hover or keyboard focus, Chromium); "Details" is
// the Trigger, which opens it on click in every engine. A popup opened by interest hides when
// interest is lost; one opened by the Trigger stays until dismissed. The Popup is a <div>, so an
// open moves no focus (a <dialog> would take focus from the button on hover).
export function PopoverInterest() {
  return (
    <div className="demo-row">
      <Popover.Root defaultOpen={false}>
        <Popover.experimental_InterestTrigger className="demo-button">
          {({ pending }) => (
            <>Build #482{pending && <span className="demo-spinner" aria-hidden />}</>
          )}
        </Popover.experimental_InterestTrigger>
        <Popover.Trigger className="demo-button">Details</Popover.Trigger>
        <Popover.Popup render={<div />} role="region" className="demo-popover" align="start">
          <Popover.Title>Build #482</Popover.Title>
          <BuildSummary id={482} />
        </Popover.Popup>
      </Popover.Root>
    </div>
  );
}
