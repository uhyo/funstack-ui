"use client";
import { useState } from "react";
import { ActionErrorProvider } from "@funstack/ui/action-error";
import { Menu } from "@funstack/ui/menu";
import { Switch } from "@funstack/ui/switch";
import { TextField } from "@funstack/ui/text-field";
import { toast } from "@funstack/ui/toast";
import { fakeSave } from "./fake-api.js";
import { ToastNotifications } from "./ToastNotifications.js";

// One provider for three components. None of them handles a failure itself: each action just
// throws. The menu stays open, the switch goes back, the text stays as an unsaved draft, and the
// provider shows the toast. An app renders the provider once, at its root, around its Toast.Viewport
// too (here in ToastNotifications): the action of a button in a toast can fail as well.
export function ActionErrors() {
  const [fail, setFail] = useState(true);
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
      <div className="demo-stack">
        <label className="demo-field">
          <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />
          Make every save fail
        </label>
        <Menu.Root>
          <Menu.Trigger className="demo-button">Report.pdf ⋯</Menu.Trigger>
          <Menu.Popup className="demo-menu">
            <Menu.Item action={() => fakeSave("the archive", { fail })}>
              {({ pending }) => (pending ? "Archiving…" : "Archive")}
            </Menu.Item>
          </Menu.Popup>
        </Menu.Root>
        <label className="demo-field">
          <Switch
            className="demo-switch"
            checkedChangeAction={() => fakeSave("the switch", { fail })}
          />
          Share with the team
        </label>
        <TextField
          aria-label="Title"
          className="demo-text-title"
          defaultValue="Quarterly report"
          valueCommitAction={() => fakeSave("the title", { fail })}
        />
      </div>
      <ToastNotifications />
    </ActionErrorProvider>
  );
}
