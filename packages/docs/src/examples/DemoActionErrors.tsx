"use client";
import { useState } from "react";
import type { ReactNode } from "react";
import { ActionErrorProvider } from "@funstack/ui/action-error";

/**
 * Shows the message of a failed action below one example. An app renders one provider at its
 * root instead, and usually shows a toast.
 */
export function DemoActionErrors({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <>
      <ActionErrorProvider
        onError={(error) => setMessage(error instanceof Error ? error.message : String(error))}
      >
        {children}
      </ActionErrorProvider>
      <div role="alert">
        {message !== null && (
          <div className="demo-error">
            <p>The action failed: {message}</p>
            <button type="button" className="demo-button" onClick={() => setMessage(null)}>
              Dismiss
            </button>
          </div>
        )}
      </div>
    </>
  );
}
