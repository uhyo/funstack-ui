import type { ReactNode } from "react";
import { EventLogProvider } from "@funstack/ui/event-log";
import type { EventLogEntry } from "@funstack/ui/event-log";

/** `kind`: "request" (the component asked its action) or "fact" (told after the browser did it). */
function printEntry({ scope, component, state, value, kind, reason }: EventLogEntry) {
  console.log(`[${scope.join(" / ")}] ${component} ${state}=${String(value)}: ${kind}, ${reason}`);
}

/** The frame of one playground demo: an article with the component's name as its heading. */
export function Demo({
  title,
  className,
  eventLog = false,
  children,
}: {
  title: string;
  /** Extra class for the demo's own rules (custom properties and the like). */
  className?: string;
  /** Print the demo's event log to the console. */
  eventLog?: boolean;
  children: ReactNode;
}) {
  return (
    <article className={className === undefined ? "demo" : `demo ${className}`}>
      <h2>{title}</h2>
      {eventLog ? (
        <EventLogProvider id={title} onEvent={printEntry}>
          {children}
        </EventLogProvider>
      ) : (
        children
      )}
    </article>
  );
}
