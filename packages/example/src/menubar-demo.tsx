import { startTransition, use, useState } from "react";
import { Menu } from "@funstack/ui/menu";
import { Menubar } from "@funstack/ui/menubar";
import { sleep } from "./shared/fake-backend.js";
import { Demo } from "./shared/Demo.js";
// The popups reuse the Menu demo's .menu rules.
import "./menu-demo.css";
import "./menubar-demo.css";

let recent: Promise<string[]> | null = null;
function RecentFiles({ onOpen }: { onOpen: (name: string) => void }) {
  // Suspends the first time: the submenu opens once the list has loaded.
  recent ??= sleep(1000).then(() => ["Quarterly report.txt", "Notes.md", "Budget.csv"]);
  return use(recent).map((name) => (
    <Menu.Item key={name} action={() => onOpen(name)}>
      {name}
    </Menu.Item>
  ));
}

export function MenubarDemo() {
  const [log, setLog] = useState<readonly string[]>([]);
  const note = (line: string) => startTransition(() => setLog((l) => [line, ...l].slice(0, 5)));
  const [wrap, setWrap] = useState(true);

  return (
    <Demo title="Menubar" eventLog>
      <p>
        A row of ordinary <code>Menu.Root</code>s in a <code>Menubar</code>. Tab enters on one
        Trigger; Left / Right move between them. Open a menu, then Left / Right inside it (or move
        the pointer across the bar) to switch menus. The old menu is dismissed (a fact), the new one
        requested: Edit's <code>openChangeAction</code> takes a second, so its Trigger shows{" "}
        <code>data-pending</code> and no menu is shown meanwhile. "Open recent" loads its list on
        first open. Help is disabled but focusable.
      </p>
      <Menubar aria-label="Application" className="menubar">
        <Menu.Root>
          <Menu.Trigger>File</Menu.Trigger>
          <Menu.Popup className="menu">
            <Menu.Item action={() => note("New file")}>New</Menu.Item>
            <Menu.Root>
              <Menu.SubmenuTrigger>Open recent ▸</Menu.SubmenuTrigger>
              <Menu.Popup className="menu">
                <RecentFiles onOpen={(name) => note(`Opened ${name}`)} />
              </Menu.Popup>
            </Menu.Root>
            <Menu.Separator />
            <Menu.Item
              action={async () => {
                await sleep(1000);
                note("Saved");
              }}
            >
              {({ pending }) => (pending ? "Saving…" : "Save")}
            </Menu.Item>
          </Menu.Popup>
        </Menu.Root>
        <Menu.Root openChangeAction={(open) => (open ? sleep(1000) : undefined)}>
          <Menu.Trigger>Edit</Menu.Trigger>
          <Menu.Popup className="menu">
            <Menu.Item action={() => note("Undo")}>Undo</Menu.Item>
            <Menu.Item action={() => note("Redo")}>Redo</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
        <Menu.Root>
          <Menu.Trigger>View</Menu.Trigger>
          <Menu.Popup className="menu">
            <Menu.CheckboxItem checked={wrap} checkedChangeAction={(next) => setWrap(next)}>
              Word wrap
            </Menu.CheckboxItem>
          </Menu.Popup>
        </Menu.Root>
        <Menu.Root>
          <Menu.Trigger disabled>Help</Menu.Trigger>
          <Menu.Popup className="menu">
            <Menu.Item>About</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </Menubar>
      <ul className="menu-log">
        {log.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </Demo>
  );
}
