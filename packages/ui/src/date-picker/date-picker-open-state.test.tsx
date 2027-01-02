// DatePicker in the shared overlay open-state suite (conventions 3.9): the open state is Popover's, in
// library mode only. The close of a pick, which is a fact, is in date-picker.test.tsx.
import { screen } from "@testing-library/react";
import { use } from "react";
import type { ReactNode } from "react";
import { describe, expect } from "vitest";
import {
  createOverlayHarness,
  describeOverlayOpenState,
  popoverLikeDriver,
} from "../__tests__/overlay-open-state-suite.js";
import { hasTemporal } from "../__tests__/temporal.js";
import { DatePickerContext } from "./date-picker-context.js";
import { DatePicker } from "./index.js";
import type {
  DatePickerOpenChangeDetails,
  DatePickerPopupProps,
  DatePickerTriggerProps,
} from "./index.js";

interface HarnessProps {
  trigger?: Partial<DatePickerTriggerProps> | false;
  popup?: Partial<DatePickerPopupProps>;
  content?: ReactNode;
}

const Harness = createOverlayHarness<DatePickerOpenChangeDetails, HarnessProps>(
  (rootProps, { trigger, popup, content }) => (
    <DatePicker.Root locale="en-US" data-testid="root" {...rootProps}>
      {trigger !== false && (
        <DatePicker.Trigger data-testid="trigger" {...trigger}>
          Open
        </DatePicker.Trigger>
      )}
      <DatePicker.Popup data-testid="popup" aria-label="Due" {...popup}>
        {content ?? <span data-testid="content">content</span>}
      </DatePicker.Popup>
    </DatePicker.Root>
  ),
);

describe.runIf(hasTemporal)("DatePicker", () => {
  describeOverlayOpenState<DatePickerOpenChangeDetails>({
    ...popoverLikeDriver(),
    name: "DatePicker",
    Harness,
    // The anchor is the Root, which is there without a Trigger too.
    openArgs: () => [{ source: screen.getByTestId("root") }],
    controlledOpenArgs: [{ source: expect.any(HTMLDivElement) }],
    partCloses: [
      {
        name: "the Trigger",
        close: (user) => user.click(screen.getByTestId("trigger")),
        cancelsClick: true,
        closeArgs: [],
        returnsFocus: false,
      },
    ],
    closeIntents: {
      render: (probe) => (
        <DatePicker.Root locale="en-US" defaultOpen>
          {probe}
          <DatePicker.Popup data-testid="popup" aria-label="Probe" />
        </DatePicker.Root>
      ),
      useIntents: () => use(DatePickerContext)!.popover,
    },
  });
});
