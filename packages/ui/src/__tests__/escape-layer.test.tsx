// The eight Escape handlers of conventions 15 through the shared escape-layer suite
// (escape-layer-suite.tsx; #270). Each driver brings its component to where an Escape is its to
// take, in the plainest way jsdom allows; the component files keep the rest of their Escape rows.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect } from "vitest";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { HoverCard } from "../hover-card/index.js";
import { isPopoverOpen } from "../internal/overlay/popover-open.js";
import { Menu } from "../menu/index.js";
import { Menubar } from "../menubar/index.js";
import { NumberField } from "../number-field/index.js";
import { DateField } from "../date-field/index.js";
import { DatePicker } from "../date-picker/index.js";
import { hasTemporal } from "./temporal.js";
import { TextField } from "../text-field/index.js";
import { createToastManager, Toast } from "../toast/index.js";
import { Tooltip } from "../tooltip/index.js";
import { describeEscapeLayer } from "./escape-layer-suite.js";
import { flushTasks, setupUser } from "./helpers.js";

const byId = (id: string) => screen.getByTestId(id);

/** Types `text` as one `input` event (the draft of a text-like part). */
function typeInto(element: Element, text: string): void {
  act(() => {
    (element as HTMLElement).focus();
    fireEvent.change(element, { target: { value: text } });
  });
}

describeEscapeLayer({
  name: "non-modal Dialog",
  does: "closes it",
  consumes: true,
  setup: async (wrap) => {
    render(
      wrap(
        <Dialog.Root defaultOpen modal={false}>
          <Dialog.Trigger>Details</Dialog.Trigger>
          <Dialog.Popup data-testid="dialog" aria-label="Details">
            <button type="button" data-testid="inside">
              Inside
            </button>
          </Dialog.Popup>
        </Dialog.Root>,
      ),
    );
    await flushTasks(2);
    expect((byId("dialog") as HTMLDialogElement).open).toBe(true);
    return {
      target: () => byId("inside"),
      acted: () => !(byId("dialog") as HTMLDialogElement).open,
    };
  },
});

describeEscapeLayer({
  name: "Toast",
  does: "dismisses the toast holding focus",
  consumes: true,
  setup: async (wrap) => {
    const manager = createToastManager();
    render(
      wrap(
        <Toast.Viewport manager={manager}>
          {({ toasts }) =>
            toasts.map((t) => (
              <Toast.Root key={t.id} toast={t} data-testid="toast">
                <Toast.Title />
                <Toast.Close data-testid="toast-close" aria-label="Close">
                  ×
                </Toast.Close>
              </Toast.Root>
            ))
          }
        </Toast.Viewport>,
      ),
    );
    await act(async () => {
      manager({ title: "Saved", duration: null });
      await Promise.resolve();
    });
    act(() => byId("toast-close").focus());
    return {
      target: () => byId("toast-close"),
      acted: () => screen.queryByTestId("toast") === null,
    };
  },
});

describeEscapeLayer({
  name: "Tooltip",
  does: "hides it",
  consumes: true,
  setup: async (wrap) => {
    render(
      wrap(
        <Tooltip.Root delay={0}>
          <Tooltip.Trigger data-testid="tip-trigger">Save</Tooltip.Trigger>
          <Tooltip.Popup data-testid="tip">Saves the document</Tooltip.Popup>
        </Tooltip.Root>,
      ),
    );
    act(() => {
      byId("tip-trigger").dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    });
    await flushTasks(2);
    expect(isPopoverOpen(byId("tip"))).toBe(true);
    return {
      target: () => byId("tip-trigger"),
      acted: () => !isPopoverOpen(byId("tip")),
    };
  },
});

describeEscapeLayer({
  name: "HoverCard",
  does: "closes it",
  consumes: true,
  setup: async (wrap) => {
    render(
      wrap(
        <HoverCard.Root defaultOpen>
          <HoverCard.Trigger
            href="#ada"
            data-testid="card-trigger"
            onClick={(event) => event.preventDefault()}
          >
            @ada
          </HoverCard.Trigger>
          <HoverCard.Popup data-testid="card">Ada Lovelace</HoverCard.Popup>
        </HoverCard.Root>,
      ),
    );
    await flushTasks(2);
    expect(isPopoverOpen(byId("card"))).toBe(true);
    return {
      target: () => byId("card-trigger"),
      acted: () => !isPopoverOpen(byId("card")),
    };
  },
});

describeEscapeLayer({
  name: "TextField",
  does: "reverts the draft",
  consumes: true,
  setup: async (wrap) => {
    render(wrap(<TextField aria-label="Title" data-testid="text" defaultValue="Groceries" />));
    const input = byId("text") as HTMLInputElement;
    typeInto(input, "Groceriesx");
    expect(input.value).toBe("Groceriesx");
    return { target: () => input, acted: () => input.value === "Groceries" };
  },
});

if (hasTemporal) {
  describeEscapeLayer({
    name: "DateField",
    does: "reverts the draft",
    consumes: true,
    setup: async (wrap) => {
      render(
        wrap(
          <DateField.Root locale="en-US" defaultValue="2027-01-15">
            <DateField.Input aria-label="Due" data-testid="date" />
          </DateField.Root>,
        ),
      );
      const input = byId("date") as HTMLInputElement;
      typeInto(input, "01/16");
      expect(input.value).toBe("01/16");
      return { target: () => input, acted: () => input.value === "01/15/2027" };
    },
  });
  describeEscapeLayer({
    name: "DatePicker",
    does: "reverts the draft",
    consumes: true,
    setup: async (wrap) => {
      render(
        wrap(
          <DatePicker.Root locale="en-US" defaultValue="2027-01-15">
            <DatePicker.Input aria-label="Due" data-testid="date" />
          </DatePicker.Root>,
        ),
      );
      const input = byId("date") as HTMLInputElement;
      typeInto(input, "01/16");
      return { target: () => input, acted: () => input.value === "01/15/2027" };
    },
  });
}

describeEscapeLayer({
  name: "NumberField",
  does: "reverts the draft",
  consumes: true,
  setup: async (wrap) => {
    render(
      wrap(
        <NumberField.Root defaultValue={5} locale="en-US">
          <NumberField.Label>Quantity</NumberField.Label>
          <NumberField.Input data-testid="number" />
        </NumberField.Root>,
      ),
    );
    const input = byId("number") as HTMLInputElement;
    typeInto(input, "7");
    expect(input.value).toBe("7");
    return { target: () => input, acted: () => input.value === "5" };
  },
});

describeEscapeLayer({
  name: "Combobox input (listbox closed)",
  does: "reverts the edited text",
  consumes: true,
  setup: async (wrap) => {
    render(
      wrap(
        <Combobox.Root
          open={false}
          openChangeAction={() => {}}
          defaultValue="jp"
          defaultInputValue="Japan"
        >
          <Combobox.Label>Country</Combobox.Label>
          <Combobox.Input data-testid="combo" />
          <Combobox.Popup>
            <Combobox.List>
              <Combobox.Option value="jp">Japan</Combobox.Option>
              <Combobox.Option value="fr">France</Combobox.Option>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>,
      ),
    );
    const input = byId("combo") as HTMLInputElement;
    await flushTasks(2);
    const user = setupUser();
    await user.click(input);
    await user.keyboard("x");
    expect(input.value).toBe("Japanx");
    return { target: () => input, acted: () => input.value === "Japan" };
  },
});

describeEscapeLayer({
  name: "Menubar (held Trigger)",
  does: "ends menu mode",
  // Ending menu mode closes nothing shown (conventions 15 rule 3).
  consumes: false,
  setup: async (wrap) => {
    render(
      wrap(
        <Menubar aria-label="Application">
          <Menu.Root>
            <Menu.Trigger data-testid="file">File</Menu.Trigger>
            <Menu.Popup data-testid="file-popup">
              <Menu.Item>New</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
          <Menu.Root>
            <Menu.Trigger data-testid="edit">Edit</Menu.Trigger>
            <Menu.Popup data-testid="edit-popup">
              <Menu.Item data-testid="undo">Undo</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
          <Menu.Root>
            <Menu.Trigger data-testid="view" disabled>
              View
            </Menu.Trigger>
            <Menu.Popup>
              <Menu.Item>Zoom</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menubar>,
      ),
    );
    const user = setupUser();
    // From an open menu onto the disabled Trigger: menu mode is held there.
    act(() => byId("edit").focus());
    await user.keyboard("{ArrowDown}");
    await flushTasks(2);
    expect(byId("undo")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    await flushTasks(2);
    expect(byId("view")).toHaveFocus();
    return {
      target: () => byId("view"),
      // Held, the next ArrowRight opens File's menu; ended, it only moves focus there.
      acted: async () => {
        await user.keyboard("{ArrowRight}");
        await flushTasks(2);
        return !isPopoverOpen(byId("file-popup"));
      },
    };
  },
});
