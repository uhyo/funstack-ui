"use client";
import { startTransition, useState } from "react";
import { Menu } from "@funstack/ui/menu";
import type { MenuOpenChangeDetails } from "@funstack/ui/menu";
import { fakeSave } from "./fake-api.js";

// The menu closes when an item is chosen, with a view transition (`transition` on the Popup), and
// the item's `action` runs on: the Trigger shows data-pending (here a spinner) while the fake server
// call runs. Open the menu again meanwhile: "Archiving…" ignores a click, the other items work.
// "Move to" is a submenu: hover it, or press ArrowRight. If Archive fails, a toast shows the message.
export function MenuRowActions() {
  const [status, setStatus] = useState("Report.pdf");
  const [last, setLast] = useState("(none yet)");
  const [fail, setFail] = useState(false);
  const record = (open: boolean, { reason }: MenuOpenChangeDetails) => {
    setLast(`openChangeAction(${open}, "${reason}")`);
  };
  const done = (text: string) => () => setStatus(text);

  return (
    <div className="demo-stack">
      <div className="demo-row">
        <span>{status}</span>
        <Menu.Root openChangeAction={record}>
          <Menu.Trigger className="demo-button" aria-label="Actions for Report.pdf">
            {({ pending }) => (pending ? <span className="demo-spinner" aria-hidden /> : "⋯")}
          </Menu.Trigger>
          <Menu.Popup
            className="demo-menu"
            transition={{
              "fsui-menu-open": "menu-in",
              "fsui-menu-close": "menu-out",
              default: "none",
            }}
          >
            <Menu.Item action={done("Report.pdf (renamed)")}>Rename</Menu.Item>
            <Menu.Item
              action={async () => {
                await fakeSave("the archive", { ms: 1200, fail });
                startTransition(done("Report.pdf (archived)"));
              }}
            >
              {({ pending }) => (pending ? "Archiving…" : "Archive")}
            </Menu.Item>
            <Menu.Item disabled>Share</Menu.Item>
            <Menu.Separator />
            <Menu.Root>
              <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>
              <Menu.Popup className="demo-menu">
                <Menu.Item action={done("Report.pdf (in Inbox)")}>Inbox</Menu.Item>
                <Menu.Item action={done("Report.pdf (in Later)")}>Later</Menu.Item>
              </Menu.Popup>
            </Menu.Root>
            <Menu.Separator />
            <Menu.Item className="demo-menu-danger" action={done("(deleted)")}>
              Delete
            </Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </div>
      <label className="demo-row">
        <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />
        Make Archive fail
      </label>
      <p className="demo-readout">Last call: {last}</p>
    </div>
  );
}
