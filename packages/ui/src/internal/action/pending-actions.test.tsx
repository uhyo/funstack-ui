// The count behind "something is pending" (conventions 2.3.1, "The count" and "What counts").
import { act, render, screen } from "@testing-library/react";
import { Activity, useActionState } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectReported,
  sequencedDeferreds,
  silenceErrors,
} from "../../__tests__/helpers.js";
import { runnableActionPropRows } from "../../__tests__/action-prop-rows.js";
import { Button } from "../../button/index.js";
import { Form } from "../../form/index.js";
import { Popover } from "../../popover/index.js";
import { Toggle } from "../../toggle/index.js";
import { createToastManager } from "../../toast/index.js";
import type { ActionDetails, Rejectable } from "../types.js";
import { callAction } from "./call-action.js";
import { countPending, isActionPending } from "./pending-actions.js";
import { byKind } from "../../__tests__/by-kind.js";

const KEY = Symbol.for("@funstack/ui/pending-actions");
const count = () => (globalThis as { [KEY]?: { count: number } })[KEY]?.count;
const click = (name = "Go") => act(() => screen.getByRole("button", { name }).click());

describe("the count", () => {
  it("does not exist until something is counted; a release counts once", () => {
    expect(isActionPending()).toBe(false);
    expect(count()).toBeUndefined();
    const first = countPending();
    const second = countPending();
    first();
    first();
    expect(isActionPending()).toBe(true);
    second();
    expect(count()).toBe(0);
    expect(isActionPending()).toBe(false);
  });

  // Two copies of the library on a page, and a module that hot reloading replaced.
  it("is shared by two copies of the module, and a release of the old copy still counts", async () => {
    const release = countPending();
    // A query makes it another module. Do not reset the module graph: the files of a worker share
    // it, and every later file would get a second copy of the test shims.
    const path = "./pending-actions.js?copy";
    const copy = (await import(path)) as typeof import("./pending-actions.js");
    expect(copy.countPending).not.toBe(countPending);
    expect(copy.isActionPending()).toBe(true);
    const other = copy.countPending();
    release();
    expect(isActionPending()).toBe(true);
    other();
    expect(isActionPending()).toBe(false);
    expect(copy.isActionPending()).toBe(false);
  });

  it("is not created by a server render of any part that has an action", () => {
    silenceErrors();
    for (const row of runnableActionPropRows) {
      renderToString(row.ui(async () => {}, createToastManager()));
    }
    renderToString(<Form.Root action={async () => {}} />);
    expect(KEY in globalThis).toBe(false);
  });
});

describe("what counts, and until when", () => {
  it("a promise the action returned; not a synchronous action, nor work it does not return", async () => {
    const work = deferred();
    const view = render(<Button action={() => {}}>Go</Button>);
    click();
    expect(count()).toBeUndefined();
    view.rerender(<Button action={() => void work.promise}>Go</Button>);
    click();
    expect(count()).toBeUndefined();
    view.rerender(<Button action={() => work.promise}>Go</Button>);
    click();
    expect(count()).toBe(1);
    await act(async () => work.resolve());
    expect(count()).toBe(0);
  });

  it("a promise that an on* handler returned does not count", async () => {
    const fact = deferred();
    render(
      <Popover.Root defaultOpen openChangeAction={byKind(undefined, () => fact.promise)}>
        <Popover.Trigger>Share</Popover.Trigger>
        <Popover.Popup aria-label="Share" data-testid="popup">
          Content
        </Popover.Popup>
      </Popover.Root>,
    );
    await act(async () => {});
    await act(async () => screen.getByTestId("popup").hidePopover());
    expect(isActionPending()).toBe(false);
  });

  it("two React roots share it", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const work = deferred();
    render(<Button action={() => work.promise}>Go</Button>);
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () => root.render(<Toggle pressedChangeAction={() => {}}>Bold</Toggle>));
    click();
    const pressed = container.querySelector("button")!;
    act(() => pressed.click());
    expect(pressed).toHaveAttribute("aria-pressed", "true");
    // Written in the event, not in a transition that the other root's action would hold.
    expect(pressed).not.toHaveAttribute("data-pending");
    await act(async () => work.resolve());
    await act(async () => root.unmount());
  });

  it("an owner that left while its action is pending still releases, and never early", async () => {
    const work = sequencedDeferreds(2);
    const view = render(<Button action={() => work[0]!.promise}>Go</Button>);
    click();
    view.unmount();
    expect(count()).toBe(1);
    await act(async () => work[0]!.resolve());
    expect(count()).toBe(0);
    const ui = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Button action={() => work[1]!.promise}>Go</Button>
      </Activity>
    );
    const second = render(ui("visible"));
    click();
    second.rerender(ui("hidden"));
    expect(count()).toBe(1);
    await act(async () => work[1]!.resolve());
    expect(count()).toBe(0);
  });

  it("rejected, refused (details.reject()) and replaced actions release", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const errors = errorProbe();
    const work = sequencedDeferreds(2);
    let call = 0;
    const action = async (_next: boolean, details: ActionDetails & Rejectable) => {
      const index = call++;
      await work[index]!.promise;
      if (index === 1) details.reject();
    };
    render(
      <ErrorWatch probe={errors}>
        <Toggle pressedChangeAction={action}>Go</Toggle>
      </ErrorWatch>,
    );
    click();
    click();
    click();
    // One runs; the second click was replaced before its turn, the third waits.
    expect(count()).toBe(2);
    const error = new Error("offline");
    await act(async () => work[0]!.reject(error));
    expect(count()).toBe(1);
    await act(async () => work[1]!.resolve());
    expect(count()).toBe(0);
    expectReported(errors, error);
  });
});

describe("Form.Root", () => {
  const submit = () =>
    act(() => (document.querySelector("form") as HTMLFormElement).requestSubmit());

  it("counts the promise of its action until it settles, a rejected one too", async () => {
    const errors = errorProbe();
    const work = sequencedDeferreds(2);
    let call = 0;
    render(
      <ErrorWatch probe={errors}>
        <Form.Root action={() => work[call++]!.promise} />
      </ErrorWatch>,
    );
    submit();
    expect(count()).toBe(1);
    const error = new Error("offline");
    await act(async () => work[0]!.reject(error));
    expect(count()).toBe(0);
    expectReported(errors, error);
    submit();
    expect(count()).toBe(1);
    await act(async () => work[1]!.resolve());
    expect(count()).toBe(0);
  });

  /** A `useActionState` form with a text field, whose state shows in the document. */
  function setup(work: () => Promise<unknown>) {
    let started = 0;
    function App({ hidden = false }: { hidden?: boolean }) {
      const [done, dispatch, pending] = useActionState(async (n: number) => {
        started += 1;
        await work();
        return n + 1;
      }, 0);
      return (
        <>
          <output data-testid="state">{`${done}|${pending}`}</output>
          <Activity mode={hidden ? "hidden" : "visible"}>
            <Form.Root action={dispatch} autoReset={false}>
              <input name="title" defaultValue="one" aria-label="Title" />
            </Form.Root>
          </Activity>
        </>
      );
    }
    const view = render(<App />);
    return { ...view, App, started: () => started, state: () => screen.getByTestId("state") };
  }
  const setTitle = (value: string) => {
    screen.getByLabelText<HTMLInputElement>("Title").value = value;
  };

  it("counts a useActionState dispatch, which returns nothing, until the form's status ends", async () => {
    const errors = silenceErrors();
    const work = deferred();
    const form = setup(() => work.promise);
    submit();
    expect(count()).toBe(1);
    await act(async () => {});
    expect(count()).toBe(1);
    expect(form.state()).toHaveTextContent("0|true");
    await act(async () => work.resolve());
    expect(form.state()).toHaveTextContent("1|false");
    expect(count()).toBe(0);
    expect(errors).not.toHaveBeenCalled();
  });

  // The form always submits in its transition: outside one React logs an error for the dispatch
  // of `useActionState` and never shows it pending. The Form cannot tell what its action is.
  it("a second submission with other data runs in the form's transition, too: no React error, both counted", async () => {
    const errors = silenceErrors();
    vi.spyOn(console, "info").mockImplementation(() => {});
    const work = sequencedDeferreds(2);
    let call = 0;
    const form = setup(() => work[call++]!.promise);
    submit();
    setTitle("two");
    submit();
    expect(count()).toBe(2);
    await act(async () => work[0]!.resolve());
    expect(form.started()).toBe(2);
    expect(form.state()).toHaveTextContent("true");
    expect(isActionPending()).toBe(true);
    await act(async () => work[1]!.resolve());
    expect(form.state()).toHaveTextContent("2|false");
    expect(count()).toBe(0);
    expect(errors).not.toHaveBeenCalled();
    expect(console.info).not.toHaveBeenCalled();
  });

  it("a submission while another component's save is pending: the same", async () => {
    const errors = silenceErrors();
    const save = deferred();
    const work = deferred();
    render(<Button action={() => save.promise}>Go</Button>);
    const form = setup(() => work.promise);
    click();
    submit();
    expect(count()).toBe(2);
    expect(form.state()).toHaveTextContent("0|true");
    await act(async () => work.resolve());
    await act(async () => save.resolve());
    expect(form.state()).toHaveTextContent("1|false");
    expect(count()).toBe(0);
    expect(errors).not.toHaveBeenCalled();
  });

  it("a form that unmounts with a useActionState submission pending releases it", async () => {
    const work = deferred();
    const form = setup(() => work.promise);
    submit();
    expect(count()).toBe(1);
    form.unmount();
    expect(count()).toBe(0);
    await act(async () => work.resolve());
    expect(count()).toBe(0);
  });

  it("a form hidden by <Activity> releases it when the submission ends", async () => {
    const work = deferred();
    const form = setup(() => work.promise);
    submit();
    form.rerender(<form.App hidden />);
    expect(count()).toBe(1);
    await act(async () => work.resolve());
    expect(form.state()).toHaveTextContent("1|false");
    expect(count()).toBe(0);
  });

  it("a synchronous action, and one that throws, leave nothing counted", async () => {
    const errors = errorProbe();
    const error = new Error("no");
    let call = 0;
    render(
      <ErrorWatch probe={errors}>
        <Form.Root
          action={() => {
            if (call++ === 1) throw error;
          }}
        />
      </ErrorWatch>,
    );
    submit();
    await act(async () => {});
    expect(count()).toBe(0);
    submit();
    await act(async () => {});
    expect(count()).toBe(0);
    expectReported(errors, error);
  });

  it("a control used while a form is saving takes the event path, and the form's result lands", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const work = deferred();
    const form = setup(() => work.promise);
    render(<Toggle pressedChangeAction={() => {}}>Go</Toggle>);
    submit();
    click();
    const toggle = screen.getByRole("button", { name: "Go" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle).not.toHaveAttribute("data-pending");
    expect(form.state()).toHaveTextContent("0|true");
    await act(async () => work.resolve());
    expect(form.state()).toHaveTextContent("1|false");
  });
});

it("a promise that throws when it is wrapped leaves the count at zero", () => {
  const broken = Promise.resolve();
  Object.defineProperty(broken, "constructor", {
    get() {
      throw new Error("no constructor");
    },
  });
  expect(() => callAction("Part", { reason: "activate", event: undefined }, () => broken)).toThrow(
    "no constructor",
  );
  expect(isActionPending()).toBe(false);
});
