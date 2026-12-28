import { useState } from "react";
import type { ReactNode } from "react";
import { ActionErrorProvider } from "@funstack/ui/action-error";

interface Props {
  children: ReactNode;
  /** Class of the message box; `error-box` (shared/demo.css) by default. */
  className?: string;
}

/** Shows the message of a failed action below the demo, which stays as it is. */
export function DemoActionErrors({ children, className = "error-box" }: Props) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <>
      <ActionErrorProvider
        onError={(error, { component }) =>
          setMessage(`${component}: ${error instanceof Error ? error.message : String(error)}`)
        }
      >
        {children}
      </ActionErrorProvider>
      <div role="alert">
        {message !== null && (
          <div className={className}>
            <p>The action failed. {message}</p>
            <button type="button" onClick={() => setMessage(null)}>
              Dismiss
            </button>
          </div>
        )}
      </div>
    </>
  );
}
