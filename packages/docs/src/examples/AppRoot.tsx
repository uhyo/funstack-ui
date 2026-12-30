"use client";
import type { ReactNode } from "react";
import { ActionErrorProvider } from "@funstack/ui/action-error";
import { Toast, toast } from "@funstack/ui/toast";
import type { ToastItem } from "@funstack/ui/toast";

// The root of an app, rendered once around every page. When an action fails, the component goes
// back by itself and the provider shows a toast, so the examples on this site need no code for
// errors. The Viewport is inside the provider, because the button in a toast can fail too.
export function AppRoot({ children }: { children: ReactNode }) {
  return (
    <ActionErrorProvider
      onError={(error) => {
        toast({
          type: "error",
          title: "That did not work",
          description: error instanceof Error ? error.message : undefined,
        });
      }}
    >
      {children}
      <Toast.Viewport className="demo-toasts">
        {({ toasts, queued }) => (
          <div className="demo-toast-stack">
            {toasts.map(renderToast)}
            {queued > 0 && <p className="demo-toast-queued">+{queued} more</p>}
          </div>
        )}
      </Toast.Viewport>
    </ActionErrorProvider>
  );
}

function renderToast(t: ToastItem) {
  return (
    <div className="demo-toast-slot" key={t.id}>
      <Toast.Root toast={t} className="demo-toast">
        <div className="demo-toast-text">
          <Toast.Title className="demo-toast-title" />
          <Toast.Description className="demo-toast-description" />
        </div>
        <Toast.Action className="demo-button demo-toast-action">
          {({ pending }) => (pending ? "Undoing…" : t.action?.label)}
        </Toast.Action>
        <Toast.Close className="demo-toast-close" aria-label="Close">
          ×
        </Toast.Close>
      </Toast.Root>
    </div>
  );
}
