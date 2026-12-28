// The Menu test harness, shared by menu*.test.tsx (jsdom): a Root with a Trigger and a Popup,
// the submenu content, the part queries and the open helper.
import { screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect } from "vitest";
import { setupUser, flushTasks, ErrorWatch } from "./helpers.js";
import type { ErrorProbe } from "./helpers.js";
import { Menu } from "../menu/index.js";
import type {
  MenuItemActionDetails,
  MenuOpenChangeDetails,
  MenuPopupProps,
  MenuRootProps,
  MenuSubmenuTriggerProps,
} from "../menu/index.js";

export type OpenAction = (next: boolean, details: MenuOpenChangeDetails) => unknown;

export interface HarnessProps {
  /** Root props (`openChangeAction`, `loop`, ...). */
  root?: Partial<MenuRootProps>;
  popup?: Partial<MenuPopupProps>;
  /** Popup content; default: four plain items, the second disabled. */
  content?: ReactNode;
  /** Wrap the component in an `ErrorWatch`: where its failed actions go. */
  errors?: ErrorProbe;
}

export function Harness({ root, popup, content, errors }: HarnessProps) {
  let menu: ReactNode = (
    <Menu.Root {...root}>
      <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
      <Menu.Popup data-testid="popup" {...popup}>
        {content ?? (
          <>
            <Menu.Item data-testid="rename">Rename</Menu.Item>
            <Menu.Item data-testid="archive" disabled>
              Archive
            </Menu.Item>
            <Menu.Item data-testid="duplicate">Duplicate</Menu.Item>
            <Menu.Item data-testid="delete">Delete</Menu.Item>
          </>
        )}
      </Menu.Popup>
    </Menu.Root>
  );
  if (errors) menu = <ErrorWatch probe={errors}>{menu}</ErrorWatch>;
  return (
    <>
      <button type="button" data-testid="elsewhere">
        Elsewhere
      </button>
      {menu}
    </>
  );
}

/** A menu with a submenu ("Move to" > Inbox / Later) between two items. */
export function SubmenuContent({
  sub,
  subTrigger,
  subPopup,
  onItem,
}: {
  sub?: Partial<MenuRootProps>;
  subTrigger?: Partial<MenuSubmenuTriggerProps>;
  subPopup?: Partial<MenuPopupProps>;
  onItem?: (details: MenuItemActionDetails) => unknown;
}) {
  return (
    <>
      <Menu.Item data-testid="rename">Rename</Menu.Item>
      <Menu.Root {...sub}>
        <Menu.SubmenuTrigger data-testid="move" {...subTrigger}>
          Move to
        </Menu.SubmenuTrigger>
        <Menu.Popup data-testid="subpopup" {...subPopup}>
          <Menu.Item data-testid="inbox" action={onItem}>
            Inbox
          </Menu.Item>
          <Menu.Item data-testid="later">Later</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
      <Menu.Item data-testid="delete">Delete</Menu.Item>
    </>
  );
}

export const trigger = () => screen.getByTestId("trigger");
export const popup = () => screen.getByTestId("popup");
export const item = (id: string) => screen.getByTestId(id);
export const isOpen = (element: Element = popup()) => element.matches(":popover-open");

export async function openMenu(user: ReturnType<typeof setupUser>) {
  await user.click(trigger());
  await flushTasks(2);
  expect(isOpen()).toBe(true);
}
