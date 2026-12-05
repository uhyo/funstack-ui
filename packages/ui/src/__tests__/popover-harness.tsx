// The Popover test harness, shared by popover*.test.tsx (jsdom): the parity harness of the
// shared overlay suites, the part queries and the open helper.
import { screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect } from "vitest";
import { setupUser, flushTasks } from "./helpers.js";
import { Popover } from "../popover/index.js";
import type {
  PopoverCloseProps,
  PopoverOpenChangeDetails,
  PopoverPopupProps,
  PopoverTriggerProps,
} from "../popover/index.js";
import { createOverlayHarness } from "./overlay-open-state-suite.js";
import type { OverlayHarnessMode } from "./overlay-open-state-suite.js";

export type ActionFn = (next: boolean, details: PopoverOpenChangeDetails) => unknown;
export const controlModesWithStatic: readonly OverlayHarnessMode[] = [
  "uncontrolled",
  "controlled",
  "static",
];

export interface PopoverHarnessProps {
  trigger?: Partial<PopoverTriggerProps> | false;
  popup?: Partial<PopoverPopupProps>;
  close?: Partial<PopoverCloseProps>;
  /** Popup content; default: a span and a Close button. */
  content?: ReactNode;
}

/** Controlled/uncontrolled parity harness (`createOverlayHarness`). */
export const Harness = createOverlayHarness<PopoverOpenChangeDetails, PopoverHarnessProps>(
  (rootProps, { trigger, popup, close, content }) => (
    <Popover.Root {...rootProps}>
      {trigger !== false && (
        <Popover.Trigger data-testid="trigger" {...trigger}>
          Filters
        </Popover.Trigger>
      )}
      <Popover.Popup data-testid="popup" {...popup}>
        <Popover.Title data-testid="title">Filters</Popover.Title>
        <Popover.Description data-testid="description">Narrow the list.</Popover.Description>
        {content ?? (
          <>
            <span data-testid="content">content</span>
            <Popover.Close data-testid="close" {...close}>
              Done
            </Popover.Close>
          </>
        )}
      </Popover.Popup>
    </Popover.Root>
  ),
);

export const trigger = () => screen.getByTestId("trigger");
export const popup = () => screen.getByTestId("popup");
export const content = () => screen.queryByTestId("content");
export const committedText = () => screen.getByTestId("committed").textContent;
export const isOpen = (element: Element = popup()) => element.matches(":popover-open");

/** Opens a library-mode popover through the Trigger and waits for it to be shown. */
export async function openThroughTrigger(user: ReturnType<typeof setupUser>) {
  await user.click(trigger());
  await flushTasks(2);
  expect(isOpen()).toBe(true);
}
