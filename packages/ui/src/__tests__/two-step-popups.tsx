// The overlay Popups of conventions 5.1 "A closed Popup mounts in two steps" (#257), as one table
// shared by the jsdom rows (two-step-mount.test.tsx) and the browser rows
// (two-step-mount.browser.test.tsx). Each renders a library-mode Root with its Trigger (or Input)
// and the Popup, `data-testid="popup"`, and nothing else: no DOM element of its own around them,
// so a boundary the Popup places is the top of whatever subtree inserts or reveals the Root.
import type { ReactNode, Ref, ViewTransitionClass } from "react";
import { AlertDialog } from "../alert-dialog/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { Popover } from "../popover/index.js";

export interface TwoStepPopupProps {
  readonly transition?: ViewTransitionClass | undefined;
  readonly keepMounted?: boolean | undefined;
  /** `defaultOpen` on the Root (default `false`). */
  readonly defaultOpen?: boolean | undefined;
  /** A controlled `open` (with `openChangeAction`), instead of `defaultOpen`. */
  readonly open?: boolean | undefined;
  readonly popupRef?: Ref<HTMLElement> | undefined;
  /** Content inside the Popup, after its own. */
  readonly children?: ReactNode;
}

export interface TwoStepPopup {
  readonly name: string;
  readonly render: (props: TwoStepPopupProps) => ReactNode;
}

const noop = (): void => {};

function rootProps({ defaultOpen = false, open }: TwoStepPopupProps) {
  return open === undefined ? { defaultOpen } : { open, openChangeAction: noop };
}

/** The Popup's props every part shares. */
function popupProps({ transition, keepMounted }: TwoStepPopupProps) {
  return {
    "data-testid": "popup",
    ...(transition !== undefined && { transition }),
    ...(keepMounted !== undefined && { keepMounted }),
  };
}

export const TWO_STEP_POPUPS: readonly TwoStepPopup[] = [
  {
    name: "Dialog",
    render: (props) => (
      <Dialog.Root {...rootProps(props)}>
        <Dialog.Trigger data-testid="trigger">Edit</Dialog.Trigger>
        <Dialog.Popup
          {...popupProps(props)}
          aria-label="Edit"
          ref={props.popupRef as Ref<HTMLDialogElement>}
        >
          <span data-testid="content">content</span>
          {props.children}
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    name: "AlertDialog",
    render: (props) => (
      <AlertDialog.Root {...rootProps(props)}>
        <AlertDialog.Trigger data-testid="trigger">Delete</AlertDialog.Trigger>
        <AlertDialog.Popup {...popupProps(props)} ref={props.popupRef as Ref<HTMLDialogElement>}>
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <span data-testid="content">content</span>
          <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
          {props.children}
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  },
  {
    name: "Drawer",
    render: (props) => (
      <Drawer.Root {...rootProps(props)}>
        <Drawer.Trigger data-testid="trigger">Filters</Drawer.Trigger>
        <Drawer.Popup {...popupProps(props)} ref={props.popupRef as Ref<HTMLDialogElement>}>
          <Drawer.Title>Filters</Drawer.Title>
          <span data-testid="content">content</span>
          {props.children}
        </Drawer.Popup>
      </Drawer.Root>
    ),
  },
  {
    name: "Popover",
    render: (props) => (
      <Popover.Root {...rootProps(props)}>
        <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
        <Popover.Popup
          {...popupProps(props)}
          aria-label="Filters"
          ref={props.popupRef as Ref<HTMLDialogElement>}
        >
          <span data-testid="content">content</span>
          {props.children}
        </Popover.Popup>
      </Popover.Root>
    ),
  },
  {
    name: "HoverCard",
    render: (props) => (
      <HoverCard.Root {...rootProps(props)}>
        <HoverCard.Trigger data-testid="trigger" href="#profile">
          Profile
        </HoverCard.Trigger>
        <HoverCard.Popup {...popupProps(props)} ref={props.popupRef as Ref<HTMLDivElement>}>
          <span data-testid="content">content</span>
          {props.children}
        </HoverCard.Popup>
      </HoverCard.Root>
    ),
  },
  {
    name: "Menu",
    render: (props) => (
      <Menu.Root {...rootProps(props)}>
        <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
        <Menu.Popup {...popupProps(props)} ref={props.popupRef as Ref<HTMLDivElement>}>
          <Menu.Item>
            <span data-testid="content">content</span>
          </Menu.Item>
          {props.children}
        </Menu.Popup>
      </Menu.Root>
    ),
  },
  {
    name: "Combobox",
    render: (props) => (
      <Combobox.Root {...rootProps(props)}>
        <Combobox.Label>Command</Combobox.Label>
        <Combobox.Input data-testid="trigger" />
        <Combobox.Popup {...popupProps(props)} ref={props.popupRef as Ref<HTMLDivElement>}>
          <Combobox.List>
            <Combobox.Option value="copy">
              <span data-testid="content">content</span>
            </Combobox.Option>
          </Combobox.List>
          {props.children}
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  {
    name: "MultiSelect",
    render: (props) => (
      <MultiSelect.Root {...rootProps(props)}>
        <MultiSelect.Label>Toppings</MultiSelect.Label>
        <MultiSelect.Trigger data-testid="trigger">
          <MultiSelect.Value placeholder="Choose" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup {...popupProps(props)} ref={props.popupRef as Ref<HTMLDivElement>}>
          <MultiSelect.List>
            <MultiSelect.Option value="ham">
              <span data-testid="content">content</span>
            </MultiSelect.Option>
          </MultiSelect.List>
          {props.children}
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
];
