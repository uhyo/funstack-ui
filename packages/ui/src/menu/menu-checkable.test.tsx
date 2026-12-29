// Menu tests (jsdom), mapped to design/components/menu.md section 13.1: CheckboxItem,
// RadioGroup and the checkable items' urgent path.
// Split by topic from menu.test.tsx, whose header lists what only the browser tests cover;
// the harness is src/__tests__/menu-harness.tsx.
import { act, render } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { ChangeReason, Rejectable } from "../internal/types.js";
import {
  deferred,
  expectNotPending,
  expectPending,
  renderBoth,
  setupUser,
  flushTasks,
  silenceErrors,
  errorProbe,
  ErrorWatch,
  expectReported,
} from "../__tests__/helpers.js";
import { Menu } from "./index.js";
import type {
  MenuCheckboxItemCheckedChangeDetails,
  MenuCheckboxItemProps,
  MenuCheckboxItemState,
  MenuRadioGroupProps,
  MenuRadioGroupState,
  MenuRadioGroupValueChangeDetails,
  MenuRadioItemState,
  MenuRootProps,
} from "./index.js";
import { spyHide } from "../__tests__/overlay-helpers.js";
import { unrelatedAction } from "../__tests__/unrelated-action.js";
import { Harness, trigger, popup, item, isOpen, openMenu } from "../__tests__/menu-harness.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("Menu.CheckboxItem", () => {
  // Conventions 9.4 (#201): a named change details type with `reason`.
  it('passes MenuCheckboxItemCheckedChangeDetails with reason "activate" and the native event', async () => {
    const user = setupUser();
    const action = vi.fn<(next: boolean, details: MenuCheckboxItemCheckedChangeDetails) => void>();
    expectTypeOf<
      Parameters<NonNullable<MenuCheckboxItemProps["checkedChangeAction"]>>[1]
    >().toEqualTypeOf<MenuCheckboxItemCheckedChangeDetails & Rejectable>();
    expectTypeOf<MenuCheckboxItemCheckedChangeDetails["reason"]>().toEqualTypeOf<ChangeReason>();
    render(
      <Harness content={<Menu.CheckboxItem data-testid="box" checkedChangeAction={action} />} />,
    );
    await openMenu(user);
    await user.click(item("box"));
    await flushTasks(2);
    const details = action.mock.calls[0]![1];
    expect(details.reason).toBe("activate");
    expect(details.event?.type).toBe("click");
    expect(Object.keys(details)).toEqual(["reason"]);
  });

  renderBoth("toggle", (mode) => {
    function Box({
      action,
      closeOnActivate,
    }: {
      action?: (next: boolean) => unknown;
      closeOnActivate?: boolean;
    }) {
      const [checked, setChecked] = useState(false);
      const props =
        mode === "controlled"
          ? {
              checked,
              checkedChangeAction: async (next: boolean) => {
                await action?.(next);
                startTransition(() => setChecked(next));
              },
            }
          : { defaultChecked: false, checkedChangeAction: action };
      return (
        <Harness
          content={
            <Menu.CheckboxItem data-testid="box" closeOnActivate={closeOnActivate} {...props}>
              {({ checked: c, pending }: MenuCheckboxItemState) =>
                `Compact ${c ? "on" : "off"}${pending ? "…" : ""}`
              }
            </Menu.CheckboxItem>
          }
        />
      );
    }

    it("flips aria-checked at once, data-pending while pending, commits; stays open", async () => {
      const user = setupUser();
      const work = deferred();
      const action = vi.fn((_next: boolean) => work.promise);
      const hide = spyHide();
      render(<Box action={action} />);
      await openMenu(user);
      await user.click(item("box"));
      expect(item("box")).toHaveAttribute("aria-checked", "true");
      expect(item("box")).toHaveAttribute("data-checked", "");
      expectPending(item("box"));
      expect(item("box")).toHaveTextContent("Compact on…");
      expect(action.mock.calls[0]![0]).toBe(true);
      await act(async () => work.resolve());
      await flushTasks(2);
      expectNotPending(item("box"));
      expect(item("box")).toHaveAttribute("aria-checked", "true");
      expect(hide).not.toHaveBeenCalled();
      expect(isOpen()).toBe(true);
      // Space toggles back.
      item("box").focus();
      await user.keyboard(" ");
      await flushTasks(2);
      expect(item("box")).toHaveAttribute("aria-checked", "false");
    });

    it("closeOnActivate closes the menu after the change settles", async () => {
      const user = setupUser();
      const work = deferred();
      render(<Box action={() => work.promise} closeOnActivate />);
      await openMenu(user);
      await user.click(item("box"));
      expect(isOpen()).toBe(true);
      await act(async () => work.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
    });

    it("closeOnActivate: dismissed and re-opened while the change runs, the menu stays open", async () => {
      const user = setupUser();
      const work = deferred();
      const action = vi.fn((_next: boolean) => work.promise);
      render(<Box action={action} closeOnActivate />);
      await openMenu(user);
      await user.click(item("box"));
      expect(action).toHaveBeenCalledTimes(1);
      // Escape (the platform's hide), then a new open while the change still runs. React holds
      // the re-open's commit until the change settles (entangled transitions); the stack close,
      // which belongs to the first opening, is then dropped.
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      await user.click(trigger());
      await act(async () => work.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
    });

    it("a rejection is reported and rolls back; the menu stays open", async () => {
      const user = setupUser();
      const errors = errorProbe();
      render(
        <ErrorWatch probe={errors}>
          <Box
            action={async () => {
              throw new Error("save failed");
            }}
          />
        </ErrorWatch>,
      );
      await openMenu(user);
      await user.click(item("box"));
      await flushTasks(2);
      expectReported(errors, expect.objectContaining({ message: "save failed" }));
      expect(item("box")).toHaveAttribute("aria-checked", "false");
      expect(isOpen()).toBe(true);
    });
  });

  it("a rejection with the provider above Root: optimistic until then, rolled back, the menu stays open", async () => {
    const user = setupUser();
    const errors = errorProbe();
    const failing = deferred();
    render(
      <Harness
        content={
          <Menu.CheckboxItem data-testid="box" checkedChangeAction={() => failing.promise}>
            Compact
          </Menu.CheckboxItem>
        }
        errors={errors}
      />,
    );
    await openMenu(user);
    await user.click(item("box"));
    expect(item("box")).toHaveAttribute("aria-checked", "true");
    await act(async () => failing.reject(new Error("save failed")));
    await flushTasks(2);
    expectReported(errors, expect.objectContaining({ message: "save failed" }));
    expect(item("box")).toHaveAttribute("aria-checked", "false");
    expect(isOpen()).toBe(true);
  });

  it("a controlled parent that catches the error itself: aria-checked rolls back, menu open", async () => {
    const user = setupUser();
    function Caught() {
      const [checked, setChecked] = useState(false);
      return (
        <Harness
          content={
            <Menu.CheckboxItem
              data-testid="box"
              checked={checked}
              checkedChangeAction={async (next) => {
                try {
                  await Promise.reject(new Error("save failed"));
                  startTransition(() => setChecked(next));
                } catch {
                  // Shown elsewhere; the state is not adopted.
                }
              }}
            >
              Compact
            </Menu.CheckboxItem>
          }
        />
      );
    }
    render(<Caught />);
    await openMenu(user);
    await user.click(item("box"));
    await flushTasks(2);
    expect(item("box")).toHaveAttribute("aria-checked", "false");
    expect(isOpen()).toBe(true);
  });

  it("an older toggle rejecting while a newer one is pending is reported; the newer one stands", async () => {
    const user = setupUser();
    const errors = errorProbe();
    const runs = [deferred(), deferred()];
    let call = 0;
    render(
      <Harness
        content={
          <ErrorWatch probe={errors}>
            <Menu.CheckboxItem data-testid="box" checkedChangeAction={() => runs[call++]!.promise}>
              Compact
            </Menu.CheckboxItem>
          </ErrorWatch>
        }
      />,
    );
    await openMenu(user);
    await user.click(item("box"));
    await user.click(item("box"));
    expect(item("box")).toHaveAttribute("aria-checked", "false");
    const err = new Error("older failed");
    await act(async () => runs[0]!.reject(err));
    await flushTasks(2);
    expectReported(errors, err);
    await act(async () => runs[1]!.resolve());
    await flushTasks(2);
    expectReported(errors, err);
    expect(item("box")).toHaveAttribute("aria-checked", "false");
  });
});

describe("Menu.RadioGroup", () => {
  // Conventions 9.4 (#201): a named change details type with `reason`.
  it('passes MenuRadioGroupValueChangeDetails with reason "activate" and the native event', async () => {
    const user = setupUser();
    const action = vi.fn<(next: string, details: MenuRadioGroupValueChangeDetails) => void>();
    expectTypeOf<
      Parameters<NonNullable<MenuRadioGroupProps["valueChangeAction"]>>[1]
    >().toEqualTypeOf<MenuRadioGroupValueChangeDetails & Rejectable>();
    expectTypeOf<MenuRadioGroupValueChangeDetails["reason"]>().toEqualTypeOf<ChangeReason>();
    render(
      <Harness
        content={
          <Menu.RadioGroup defaultValue="a" valueChangeAction={action}>
            <Menu.RadioItem value="a">A</Menu.RadioItem>
            <Menu.RadioItem data-testid="b" value="b">
              B
            </Menu.RadioItem>
          </Menu.RadioGroup>
        }
      />,
    );
    await openMenu(user);
    item("b").focus();
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(action.mock.calls[0]![0]).toBe("b");
    const details = action.mock.calls[0]![1];
    expect(details.reason).toBe("activate");
    expect(details.event).toBeInstanceOf(Event);
    expect(Object.keys(details)).toEqual(["reason"]);
  });

  renderBoth("select", (mode) => {
    function Radios({
      action,
      closeOnActivate,
    }: {
      action?: (next: string) => unknown;
      closeOnActivate?: boolean;
    }) {
      const [value, setValue] = useState<string | null>("name");
      const props =
        mode === "controlled"
          ? {
              value,
              valueChangeAction: async (next: string) => {
                await action?.(next);
                startTransition(() => setValue(next));
              },
            }
          : { defaultValue: "name", valueChangeAction: action };
      return (
        <Harness
          // Kept mounted: uncontrolled item state would otherwise reset on every open (walkthrough 4).
          popup={{ keepMounted: true }}
          content={
            <Menu.RadioGroup data-testid="group" {...props}>
              {({ value: v, pending }: MenuRadioGroupState) => (
                <>
                  <output data-testid="state">{`${v}${pending ? "…" : ""}`}</output>
                  <Menu.RadioItem data-testid="name" value="name" closeOnActivate={closeOnActivate}>
                    {({ checked }: MenuRadioItemState) => `Name${checked ? " ✓" : ""}`}
                  </Menu.RadioItem>
                  <Menu.RadioItem data-testid="date" value="date" closeOnActivate={closeOnActivate}>
                    Date
                  </Menu.RadioItem>
                  <Menu.RadioItem data-testid="size" value="size" disabled>
                    Size
                  </Menu.RadioItem>
                </>
              )}
            </Menu.RadioGroup>
          }
        />
      );
    }

    // #113 API2
    it("RadioItem state carries the item's value", () => {
      const className = vi.fn((s: MenuRadioItemState) => `radio-${s.value}`);
      render(
        <Harness
          popup={{ keepMounted: true }}
          content={
            <Menu.RadioGroup defaultValue="date">
              <Menu.RadioItem data-testid="name" value="name" className={className}>
                Name
              </Menu.RadioItem>
              <Menu.RadioItem data-testid="date" value="date" className={className}>
                Date
              </Menu.RadioItem>
            </Menu.RadioGroup>
          }
        />,
      );
      expect(item("name")).toHaveClass("radio-name");
      expect(item("date")).toHaveClass("radio-date");
      expect(className).toHaveBeenCalledWith({
        value: "date",
        checked: true,
        pending: false,
        disabled: false,
      });
    });

    it("pending on the group and the chosen item; previous item unchecked at once", async () => {
      const user = setupUser();
      const work = deferred();
      const action = vi.fn((_next: string) => work.promise);
      render(<Radios action={action} />);
      await openMenu(user);
      expect(item("name")).toHaveTextContent("Name ✓");
      await user.click(item("date"));
      expect(action.mock.calls[0]![0]).toBe("date");
      expect(item("date")).toHaveAttribute("aria-checked", "true");
      expect(item("name")).toHaveAttribute("aria-checked", "false");
      expectPending(item("group"));
      expectPending(item("date"));
      expectNotPending(item("name"));
      expect(item("state")).toHaveTextContent("date…");
      await act(async () => work.resolve());
      await flushTasks(2);
      expectNotPending(item("group"));
      expect(item("date")).toHaveAttribute("aria-checked", "true");
      expect(isOpen()).toBe(true);
    });

    it("the selected item and disabled items never dispatch", async () => {
      const user = setupUser();
      const action = vi.fn();
      render(<Radios action={action} />);
      await openMenu(user);
      await user.click(item("name"));
      await user.click(item("size"));
      await flushTasks(2);
      expect(action).not.toHaveBeenCalled();
      expect(isOpen()).toBe(true);
    });

    it("a second pick while the action runs shows at once and is called after it", async () => {
      const user = setupUser();
      const runs = [deferred(), deferred()];
      let call = 0;
      render(<Radios action={() => runs[call++]!.promise} />);
      await openMenu(user);
      await user.click(item("date"));
      await user.click(item("name"));
      expect(item("name")).toHaveAttribute("aria-checked", "true");
      expectPending(item("name"));
      expectNotPending(item("date"));
      expect(call).toBe(1);
      await act(async () => runs[0]!.resolve());
      expect(call).toBe(2);
      expect(item("name")).toHaveAttribute("aria-checked", "true");
      expectPending(item("name"));
      await act(async () => runs[1]!.resolve());
      await flushTasks(2);
      expectNotPending(item("group"));
      expect(item("name")).toHaveAttribute("aria-checked", "true");
    });

    it("a rejection is reported and rolls back; the menu stays open", async () => {
      const user = setupUser();
      const errors = errorProbe();
      render(
        <ErrorWatch probe={errors}>
          <Radios
            action={async () => {
              throw new Error("sort failed");
            }}
          />
        </ErrorWatch>,
      );
      await openMenu(user);
      await user.click(item("date"));
      await flushTasks(2);
      expectReported(errors, expect.objectContaining({ message: "sort failed" }));
      expect(item("name")).toHaveAttribute("aria-checked", "true");
      expect(item("date")).toHaveAttribute("aria-checked", "false");
      expect(isOpen()).toBe(true);
    });

    it("closeOnActivate: dismissed and re-opened while the change runs, the menu stays open", async () => {
      const user = setupUser();
      const work = deferred();
      const action = vi.fn((_next: string) => work.promise);
      render(<Radios action={action} closeOnActivate />);
      await openMenu(user);
      await user.click(item("date"));
      expect(action).toHaveBeenCalledTimes(1);
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      await user.click(trigger());
      await act(async () => work.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(item("date")).toHaveAttribute("aria-checked", "true");
    });

    it("closeOnActivate closes after the change; re-activating the selected item closes too", async () => {
      const user = setupUser();
      const action = vi.fn();
      render(<Radios action={action} closeOnActivate />);
      await openMenu(user);
      await user.click(item("date"));
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      await openMenu(user);
      await user.click(item("date"));
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(false);
    });
  });

  it("a rejection caught inside the popup rolls the selection back", async () => {
    const user = setupUser();
    silenceErrors();
    const errors = errorProbe();
    render(
      <Harness
        content={
          <ErrorWatch probe={errors}>
            <Menu.RadioGroup
              defaultValue="a"
              valueChangeAction={async () => {
                throw new Error("failed");
              }}
            >
              <Menu.RadioItem data-testid="a" value="a">
                A
              </Menu.RadioItem>
              <Menu.RadioItem data-testid="b" value="b">
                B
              </Menu.RadioItem>
            </Menu.RadioGroup>
          </ErrorWatch>
        }
      />,
    );
    await openMenu(user);
    await user.click(item("b"));
    await flushTasks(2);
    expect(errors.reported).toHaveBeenCalled();
    expect(isOpen()).toBe(true);
  });

  it("a superseded rejection is reported; the newer one stands", async () => {
    const user = setupUser();
    const errors = errorProbe();
    const runs = [deferred(), deferred()];
    let call = 0;
    render(
      <Harness
        content={
          <ErrorWatch probe={errors}>
            <Menu.RadioGroup defaultValue="a" valueChangeAction={() => runs[call++]!.promise}>
              <Menu.RadioItem data-testid="a" value="a">
                A
              </Menu.RadioItem>
              <Menu.RadioItem data-testid="b" value="b">
                B
              </Menu.RadioItem>
            </Menu.RadioGroup>
          </ErrorWatch>
        }
      />,
    );
    await openMenu(user);
    await user.click(item("b"));
    await user.click(item("a"));
    await act(async () => runs[1]!.resolve());
    const err = new Error("older failed");
    await act(async () => runs[0]!.reject(err));
    await flushTasks(2);
    expectReported(errors, err);
    expect(item("a")).toHaveAttribute("aria-checked", "true");
    expect(item("b")).toHaveAttribute("aria-checked", "false");
  });

  it("a RadioItem outside a RadioGroup throws", () => {
    silenceErrors();
    expect(() =>
      render(
        <Menu.Root defaultOpen>
          <Menu.Popup>
            <Menu.RadioItem value="x">X</Menu.RadioItem>
          </Menu.Popup>
        </Menu.Root>,
      ),
    ).toThrow(/Menu.RadioGroup/);
  });
});

// #251 (conventions 2.3, "Action prop means the consumer's"; menu.md 2.2): the wrapper that adds
// `closeOnActivate`'s close is the library's. An uncontrolled checkable item or group with no
// action of its own writes on the urgent path, and its close is requested in the activation.
describe.each(["checkbox", "radio"] as const)(
  "Menu checkable items (%s): not held by an unrelated pending action (#251)",
  (kind) => {
    type Mode = "none" | "sync" | "controlled";
    function Checkable({
      mode,
      closeOnActivate,
      action,
      before,
      root,
    }: {
      mode: Mode;
      closeOnActivate?: boolean;
      action?: (next: unknown, details: Rejectable) => unknown;
      before?: ReactNode;
      root?: Partial<MenuRootProps>;
    }) {
      const [checked, setChecked] = useState(false);
      const [value, setValue] = useState<string | null>("a");
      const content =
        kind === "checkbox" ? (
          <Menu.CheckboxItem
            data-testid="target"
            closeOnActivate={closeOnActivate}
            {...(mode === "controlled"
              ? { checked, checkedChangeAction: setChecked }
              : mode === "sync"
                ? { checkedChangeAction: action ?? (() => {}) }
                : {})}
          >
            Compact
          </Menu.CheckboxItem>
        ) : (
          <Menu.RadioGroup
            data-testid="group"
            {...(mode === "controlled"
              ? { value, valueChangeAction: setValue }
              : mode === "sync"
                ? { defaultValue: "a", valueChangeAction: action ?? (() => {}) }
                : { defaultValue: "a" })}
          >
            <Menu.RadioItem value="a">A</Menu.RadioItem>
            <Menu.RadioItem data-testid="target" value="b" closeOnActivate={closeOnActivate}>
              B
            </Menu.RadioItem>
          </Menu.RadioGroup>
        );
      return (
        <>
          {before}
          <Harness root={root} popup={{ keepMounted: true }} content={content} />
        </>
      );
    }
    /** The owner surfaces: the item, and a radio item's group. */
    const owners = () => (kind === "checkbox" ? [item("target")] : [item("target"), item("group")]);

    it("uncontrolled, no action: checked in the activation, nothing pending, the menu stays open", async () => {
      const user = setupUser();
      const unrelated = unrelatedAction();
      render(<Checkable mode="none" before={<unrelated.Unrelated />} />);
      await unrelated.start(user);
      await openMenu(user);
      await user.click(item("target"));
      await flushTasks(2);
      expect(unrelated.busy()).toBe(true);
      expect(item("target")).toHaveAttribute("aria-checked", "true");
      for (const owner of owners()) expectNotPending(owner);
      expect(isOpen()).toBe(true);
      await unrelated.settle();
      expect(item("target")).toHaveAttribute("aria-checked", "true");
    });

    for (const mode of ["sync", "controlled"] as const)
      it(`contrast, ${mode === "sync" ? "a synchronous action" : "controlled"}: optimistic and pending until the unrelated action settles`, async () => {
        const user = setupUser();
        const unrelated = unrelatedAction();
        render(<Checkable mode={mode} before={<unrelated.Unrelated />} />);
        await unrelated.start(user);
        await openMenu(user);
        await user.click(item("target"));
        await flushTasks(2);
        expect(item("target")).toHaveAttribute("aria-checked", "true");
        for (const owner of owners()) expectPending(owner);
        await unrelated.settle();
        await flushTasks(2);
        expect(item("target")).toHaveAttribute("aria-checked", "true");
        for (const owner of owners()) expectNotPending(owner);
      });

    it("closeOnActivate, no action: the close is requested in the activation's own event", async () => {
      const user = setupUser();
      // Whether the request was made while its event was still being dispatched (the sync part
      // of the activation), not in a continuation after it.
      const duringEvent: boolean[] = [];
      render(
        <Checkable
          mode="none"
          closeOnActivate
          root={{
            openChangeAction: (next, details) => {
              if (!next)
                duringEvent.push(details.event !== undefined && details.event.eventPhase !== 0);
            },
          }}
        />,
      );
      await openMenu(user);
      await user.click(item("target"));
      await flushTasks(2);
      expect(duringEvent).toEqual([true]);
      expect(isOpen()).toBe(false);
    });

    it("closeOnActivate with an action: the menu closes after it resolved", async () => {
      const user = setupUser();
      const work = deferred();
      render(<Checkable mode="sync" closeOnActivate action={() => work.promise} />);
      await openMenu(user);
      await user.click(item("target"));
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expectPending(item("target"));
      await act(async () => work.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
    });

    it("closeOnActivate with details.reject(): the menu stays open and the item rolls back", async () => {
      const user = setupUser();
      const work = deferred();
      render(
        <Checkable
          mode="sync"
          closeOnActivate
          action={async (_next, details) => {
            await work.promise;
            details.reject();
          }}
        />,
      );
      await openMenu(user);
      await user.click(item("target"));
      await act(async () => work.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(item("target")).toHaveAttribute("aria-checked", "false");
    });
  },
);
