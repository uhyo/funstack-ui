"use client";
import { useState } from "react";
import { Menu } from "@funstack/ui/menu";
import { sleep } from "./fake-api.js";

// Checkbox and radio items show the new value at once, and the menu stays open so that several
// options can be changed in a row. "Dense rows" is local state, so its setter is the whole action.
// The other two are saved first, with `data-pending` during the save.
export function MenuViewOptions() {
  const [dense, setDense] = useState(false);
  const [archived, setArchived] = useState(true);
  const [sort, setSort] = useState("name");
  return (
    <div className="demo-stack">
      <Menu.Root>
        <Menu.Trigger className="demo-button">View</Menu.Trigger>
        <Menu.Popup className="demo-menu" experimental_focusGroup>
          <Menu.CheckboxItem checked={dense} checkedChangeAction={setDense}>
            Dense rows
          </Menu.CheckboxItem>
          <Menu.CheckboxItem
            checked={archived}
            checkedChangeAction={async (next) => {
              await sleep(600);
              setArchived(next);
            }}
          >
            Show archived
          </Menu.CheckboxItem>
          <Menu.Separator />
          <Menu.RadioGroup
            value={sort}
            valueChangeAction={async (next) => {
              await sleep(600);
              setSort(next);
            }}
          >
            <Menu.GroupLabel className="demo-menu-label">Sort by</Menu.GroupLabel>
            <Menu.RadioItem value="name">Name</Menu.RadioItem>
            <Menu.RadioItem value="modified">Last modified</Menu.RadioItem>
            <Menu.RadioItem value="size">Size</Menu.RadioItem>
          </Menu.RadioGroup>
        </Menu.Popup>
      </Menu.Root>
      <p className="demo-readout">
        dense: {String(dense)}, show archived: {String(archived)}, sort: {sort}
      </p>
    </div>
  );
}
