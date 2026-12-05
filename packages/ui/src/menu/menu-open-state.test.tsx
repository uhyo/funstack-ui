// Menu tests (jsdom): the shared overlay open-state and disabled-render suites.
// Split by topic from menu.test.tsx, whose header lists what only the browser tests cover;
// the harness is src/__tests__/menu-harness.tsx.
import { screen } from "@testing-library/react";
import { use } from "react";
import type { ReactNode } from "react";
import { afterEach, vi } from "vitest";
import { Menu } from "./index.js";
import type { MenuOpenChangeDetails, MenuPopupProps, MenuTriggerProps } from "./index.js";
import { spyShow } from "../__tests__/overlay-helpers.js";
import { describeOverlayDisabledRenders } from "../__tests__/overlay-disabled-render-suite.js";
import {
  createOverlayHarness,
  describeOverlayOpenState,
  popoverLikeDriver,
} from "../__tests__/overlay-open-state-suite.js";
import { MenuContext } from "./menu-context.js";
import { isOpen } from "../__tests__/menu-harness.js";

afterEach(() => {
  vi.useRealTimers();
});

interface OpenStateHarnessProps {
  trigger?: Partial<MenuTriggerProps> | false;
  popup?: Partial<MenuPopupProps>;
  /** Popup content; default: two items, `content` and the action-less `close`. */
  content?: ReactNode;
}

/** The parity harness of the shared open-state suite (`createOverlayHarness`). */
const OpenStateHarness = createOverlayHarness<MenuOpenChangeDetails, OpenStateHarnessProps>(
  (rootProps, { trigger, popup, content }) => (
    <Menu.Root {...rootProps}>
      {trigger !== false && (
        <Menu.Trigger data-testid="trigger" {...trigger}>
          Actions
        </Menu.Trigger>
      )}
      <Menu.Popup data-testid="popup" {...popup}>
        {content ?? (
          <>
            <Menu.Item data-testid="content">Rename</Menu.Item>
            <Menu.Item data-testid="close">Close</Menu.Item>
          </>
        )}
      </Menu.Popup>
    </Menu.Root>
  ),
);

// Menu's open state is the same useOverlayRoot contract as Popover's. The part-initiated close is an
// item's activation; a Trigger click while open is a library-owned close as for Popover (the
// Trigger's press moves no focus out of the popup, design/components/menu.md 2.2, #110). A
// dismissal is a `hidePopover()` (Escape, light dismiss). Item actions, submenus and hover intent have their own
// rows below.
describeOverlayOpenState<MenuOpenChangeDetails>({
  ...popoverLikeDriver(),
  name: "Menu",
  Harness: OpenStateHarness,
  partCloses: [
    {
      name: "an item",
      close: (user) => user.click(screen.getByTestId("close")),
      cancelsClick: false,
      closeArgs: [],
      returnsFocus: true,
    },
    {
      // Menu's Trigger prevents its mousedown while open: the click is the only close and focus
      // stays in the menu until the library returns it (design/components/menu.md 2.2, #110).
      name: "the Trigger",
      close: (user) => user.click(screen.getByTestId("trigger")),
      cancelsClick: true,
      closeArgs: [],
      returnsFocus: true,
    },
  ],
  closeIntents: {
    // Library mode (Menu has no JS-free mode): `defaultOpen`; the popup's content is mounted only
    // while open, so the probe is a child of the Root.
    render: (probe) => (
      <Menu.Root defaultOpen>
        {probe}
        <Menu.Popup data-testid="popup" aria-label="Probe" />
      </Menu.Root>
    ),
    useIntents: () => use(MenuContext)!.popover,
  },
});

// Menu has no Close part and no JS-free mode: the Trigger rows only.
describeOverlayDisabledRenders<MenuOpenChangeDetails, object>({
  name: "Menu",
  Harness: OpenStateHarness,
  isOpen: () => isOpen(),
  spyOpen: spyShow,
  popoverTarget: true,
  toolbar: true,
});
