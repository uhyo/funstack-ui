// Popover tests (jsdom): the shared overlay open-state suite.
// Split by topic from popover.test.tsx, whose header lists what only the browser tests cover and
// the N/A rows; the harness is src/__tests__/popover-harness.tsx.
import { use } from "react";
import { PopoverContext } from "./popover-context.js";
import { Popover } from "./index.js";
import type { PopoverOpenChangeDetails } from "./index.js";
import {
  describeOverlayOpenState,
  popoverLikeDriver,
} from "../__tests__/overlay-open-state-suite.js";
import { Harness, trigger } from "../__tests__/popover-harness.js";

describeOverlayOpenState<PopoverOpenChangeDetails>({
  ...popoverLikeDriver(),
  name: "Popover",
  jsFreeCloses: ["the Trigger"],
  Harness,
  partCloses: [
    {
      name: "the Trigger",
      close: (user) => user.click(trigger()),
      cancelsClick: true,
      closeArgs: [],
      returnsFocus: false,
    },
  ],
  closeIntents: {
    render: (probe) => (
      <Popover.Root>
        <Popover.Popup data-testid="popup" aria-label="Probe">
          {probe}
        </Popover.Popup>
      </Popover.Root>
    ),
    useIntents: () => use(PopoverContext)!,
    open: (element) => element.showPopover(),
  },
});
