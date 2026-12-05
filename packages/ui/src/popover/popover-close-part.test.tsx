// Popover tests (jsdom): the shared Close part and disabled-render suites.
// Split by topic from popover.test.tsx, whose header lists what only the browser tests cover and
// the N/A rows; the harness is src/__tests__/popover-harness.tsx.
import { setupUser } from "../__tests__/helpers.js";
import { Popover } from "./index.js";
import type { PopoverOpenChangeDetails } from "./index.js";
import { spyHide, spyShow } from "../__tests__/overlay-helpers.js";
import { describeOverlayDisabledRenders } from "../__tests__/overlay-disabled-render-suite.js";
import type { DisabledPartProps } from "../__tests__/overlay-disabled-render-suite.js";
import { describeOverlayClosePart } from "../__tests__/overlay-close-part-suite.js";
import { Harness, trigger, popup, isOpen } from "../__tests__/popover-harness.js";

describeOverlayClosePart<PopoverOpenChangeDetails>({
  name: "Popover",
  Harness,
  isOpen,
  Close: (props) => <Popover.Close {...props} />,
  spyClose: spyHide,
  closeArgs: [],
  dismiss: () => popup().hidePopover(),
  // The Trigger's native `popovertarget` toggle.
  openStatic: async () => {
    await setupUser().click(trigger());
  },
});

describeOverlayDisabledRenders<PopoverOpenChangeDetails, { close?: DisabledPartProps }>({
  name: "Popover",
  Harness,
  isOpen: () => isOpen(),
  spyOpen: spyShow,
  popoverTarget: true,
  toolbar: true,
  close: {
    props: (props) => ({ close: props }),
    spyClose: spyHide,
    // JS-free: the Trigger's `popovertarget` activation opens it.
    openStatic: (user) => user.click(trigger()),
  },
});
