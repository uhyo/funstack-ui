"use client";
import { useState } from "react";
import { Menu } from "@funstack/ui/menu";
import { Switch } from "@funstack/ui/switch";
import { TextField } from "@funstack/ui/text-field";
import { fakeSave } from "./fake-api.js";

// None of these components handles a failure itself: each action just throws. The menu has closed,
// the switch goes back, the text stays as an unsaved draft, and the ActionErrorProvider in
// AppRoot.tsx shows a toast.
export function ActionErrors() {
  const [fail, setFail] = useState(true);
  return (
    <div className="demo-stack">
      <label className="demo-field">
        <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />
        Make every save fail
      </label>
      <Menu.Root>
        <Menu.Trigger className="demo-button">
          {({ pending }) => (
            <>Report.pdf {pending ? <span className="demo-spinner" aria-hidden /> : "⋯"}</>
          )}
        </Menu.Trigger>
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
  );
}
