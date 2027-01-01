// A form ignores a duplicate of its pending submission by default; a submit with other data waits
// its turn, see form-turns.test.tsx (#329 step 2; conventions 2.5.1 and 2.7, design/components/field-form.md 3.6): every way to
// submit, every kind of action, every way a submission ends, and the dialog forms. `whilePending="run"` is in form.test.tsx (overlap).
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity, Component, Suspense, use, useActionState } from "react";
import { useState, useTransition } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectNotPending,
  expectPending,
  expectReported,
  flushMicrotasks,
  flushTasks,
  hydrateFromServer,
  sequencedDeferreds,
  setupUser,
  silenceErrors,
} from "../__tests__/helpers.js";
import { isActionPending } from "../internal/action/pending-actions.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Form } from "./index.js";
import type { FormRootProps } from "./index.js";

const button = (name: string) => screen.getByRole("button", { name });
const save = () => button("Save");
const form = () => screen.getByTestId("form") as HTMLFormElement;
const title = () => screen.getByLabelText("Title") as HTMLInputElement;

function SaveForm({ children, ...props }: FormRootProps & { children?: ReactNode }) {
  return (
    <Form.Root data-testid="form" {...props}>
      <input aria-label="Title" name="title" />
      <Form.Submit>Save</Form.Submit>
      {children}
    </Form.Root>
  );
}

/** Records whether each submit event was cancelled before anything else could see it. */
function recordSubmits(): boolean[] {
  const submits: boolean[] = [];
  form().addEventListener("submit", (event) => submits.push(event.defaultPrevented));
  return submits;
}

describe("Form.Root: a duplicate of the pending submission", () => {
  it.each([
    ["default", undefined],
    ['"ignore"', "ignore"],
  ] as const)(
    "%s: a second click, Enter in a field and requestSubmit() start nothing; then the next one runs",
    async (_label, whilePending) => {
      const runs = sequencedDeferreds(2);
      const action = vi.fn<(formData: FormData) => Promise<void>>(() => runs.next());
      render(<SaveForm action={action} whilePending={whilePending} autoReset={false} />);
      const submits = recordSubmits();
      const user = setupUser();
      await user.type(title(), "one");
      await user.click(save());
      expect(save()).toHaveFocus();
      await user.click(save());
      // Not unavailable: with other data it would submit.
      expect(save()).toHaveFocus();
      expect(save()).not.toHaveAttribute("aria-disabled");
      expectPending(save());
      expect(save()).not.toBeDisabled();
      expect(save()).not.toHaveAttribute("data-disabled");
      await user.type(title(), "{Enter}");
      act(() => form().requestSubmit());
      expect(submits).toEqual([false, true, true, true]);
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0].get("title")).toBe("one");
      expectPending(form());

      await act(async () => runs[0]!.resolve());
      await flushMicrotasks();
      expectNotPending(form());
      await user.click(save());
      expect(action).toHaveBeenCalledTimes(2);
      expect(action.mock.calls[1]![0].get("title")).toBe("one");
      await act(async () => runs[1]!.resolve());
    },
  );

  it("two clicks in one task are one submission", async () => {
    const d = deferred();
    const action = vi.fn(() => d.promise);
    render(<SaveForm action={action} />);
    act(() => {
      save().click();
      save().click();
    });
    expect(action).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve());
  });

  it("a useActionState dispatch holds the guard until the form's status ends", async () => {
    const runs = sequencedDeferreds(2);
    const work = vi.fn(async (count: number) => {
      await runs.next();
      return count + 1;
    });
    function App() {
      const [count, dispatch] = useActionState(work, 0);
      return (
        <SaveForm action={dispatch}>
          <output data-testid="count">{count}</output>
        </SaveForm>
      );
    }
    render(<App />);
    const user = setupUser();
    act(() => {
      save().click();
      save().click();
    });
    await user.click(save());
    await user.type(title(), "{Enter}");
    await act(async () => runs[0]!.resolve());
    await flushMicrotasks();
    // Nothing was queued behind it either.
    expect(work).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("count")).toHaveTextContent("1");
    expectNotPending(form());
    await user.click(save());
    expect(work).toHaveBeenCalledTimes(2);
    await act(async () => runs[1]!.resolve());
    expect(screen.getByTestId("count")).toHaveTextContent("2");
  });

  it("an action that returns no promise can be submitted again at once", async () => {
    const action = vi.fn();
    render(<SaveForm action={action} />);
    const user = setupUser();
    await user.click(save());
    await user.click(save());
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(3);
  });

  it("as long as the form is pending: also while an unrelated action holds the commit", async () => {
    const other = deferred();
    const runs = sequencedDeferreds(2);
    const action = vi.fn(() => runs.next());
    function Other() {
      const [, start] = useTransition();
      return (
        <button type="button" onClick={() => start(() => other.promise)}>
          Other
        </button>
      );
    }
    render(
      <>
        <Other />
        <SaveForm action={action} />
      </>,
    );
    const user = setupUser();
    await user.click(button("Other"));
    await user.click(save());
    await act(async () => runs[0]!.resolve());
    expectPending(form());
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(1);
    await act(async () => other.resolve());
    expectNotPending(form());
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(2);
    await act(async () => runs[1]!.resolve());
  });

  it("a change of the prop applies to the next submit", async () => {
    const runs = sequencedDeferreds(2);
    const action = vi.fn(() => runs.next());
    const { rerender } = render(<SaveForm action={action} whilePending="run" />);
    const user = setupUser();
    await user.click(save());
    rerender(<SaveForm action={action} whilePending="ignore" />);
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(1);
    rerender(<SaveForm action={action} whilePending="run" />);
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(2);
    await act(async () => {
      runs[0]!.resolve();
      runs[1]!.resolve();
    });
  });

  it("a submitter with its own formAction is React's: not ignored, and it holds nothing", async () => {
    const own = deferred();
    const drafts = deferred();
    const action = vi.fn(() => own.promise);
    const draft = vi.fn(() => drafts.promise);
    render(
      <SaveForm action={action}>
        <Button formAction={draft}>Save draft</Button>
        <Form.Submit formAction={draft}>Draft too</Form.Submit>
      </SaveForm>,
    );
    const user = setupUser();
    await user.click(button("Save draft"));
    expect(draft).toHaveBeenCalledTimes(1);
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(1);
    await user.click(button("Draft too"));
    expect(draft).toHaveBeenCalledTimes(2);
    await act(async () => {
      own.resolve();
      drafts.resolve();
    });
  });
});

describe("Form.Root: a submit with other data than the pending one", () => {
  const sent = (action: { mock: { calls: [FormData][] } }) =>
    action.mock.calls.map(([data]) => [...data].map(([name, value]) => [name, value]));

  /** Lets every call settle in turn, those that waited included. */
  const settleAll = async (runs: readonly { resolve: () => void }[]) => {
    for (const run of runs) await act(async () => run.resolve());
    expectNotPending(form());
  };

  it("is sent in its turn; going back to the first data is no duplicate of the newest", async () => {
    const runs = sequencedDeferreds(3);
    const action = vi.fn<(formData: FormData) => Promise<void>>(() => runs.next());
    render(<SaveForm action={action} autoReset={false} />);
    const user = setupUser();
    await user.type(title(), "a{Enter}");
    await user.type(title(), "b{Enter}");
    await user.type(title(), "{Enter}"); // a duplicate of "ab"
    await user.type(title(), "{Backspace}{Enter}");
    expect(sent(action)).toEqual([[["title", "a"]]]);
    await settleAll(runs);
    expect(sent(action)).toEqual([[["title", "a"]], [["title", "ab"]], [["title", "a"]]]);
  });

  it('whilePending="run": judged against no submission, every one runs at once', async () => {
    const runs = sequencedDeferreds(3);
    const action = vi.fn<(formData: FormData) => Promise<void>>(() => runs.next());
    render(<SaveForm action={action} autoReset={false} whilePending="run" />);
    const user = setupUser();
    await user.type(title(), "a{Enter}{Enter}");
    await user.type(title(), "b{Enter}");
    expect(sent(action)).toEqual([[["title", "a"]], [["title", "a"]], [["title", "ab"]]]);
    await act(async () => runs[2]!.resolve());
    await act(async () => runs.forEach((run) => run.resolve()));
    expectNotPending(form());
  });

  it("another submitter's name and value are other data", async () => {
    const runs = sequencedDeferreds(2);
    const action = vi.fn<(formData: FormData) => Promise<void>>(() => runs.next());
    render(
      <Form.Root action={action}>
        <Form.Submit name="then" value="stay">
          Save
        </Form.Submit>
        <Form.Submit name="then" value="close">
          Save and close
        </Form.Submit>
      </Form.Root>,
    );
    const user = setupUser();
    await user.click(save());
    await user.click(button("Save and close"));
    await user.click(button("Save and close"));
    for (const run of runs) await act(async () => run.resolve());
    expect(sent(action)).toEqual([[["then", "stay"]], [["then", "close"]]]);
  });

  it("an entry more or less, its name and the order are other data", async () => {
    const runs = sequencedDeferreds(5);
    const action = vi.fn<(formData: FormData) => Promise<void>>(() => runs.next());
    const ui = (names: string[]) => (
      <Form.Root action={action} autoReset={false}>
        {names.map((name) => (
          <input key={name} type="hidden" name={name} value="1" />
        ))}
        <Form.Submit>Save</Form.Submit>
      </Form.Root>
    );
    const { rerender } = render(ui([]));
    const user = setupUser();
    const all = [["a", "b"], ["a"], ["b"], ["b", "a"], ["a", "b"]];
    for (const names of all) {
      rerender(ui(names));
      await user.click(save());
      await user.click(save());
    }
    for (const run of runs) await act(async () => run.resolve());
    expect(action.mock.calls.map(([data]) => [...data.keys()])).toEqual(all);
  });

  it("an empty file input is the same each time, though its data has a new date", async () => {
    const d = deferred();
    const action = vi.fn(() => d.promise);
    render(
      <SaveForm action={action}>
        <input type="file" name="file" />
      </SaveForm>,
    );
    fireEvent.click(save());
    await new Promise((resolve) => setTimeout(resolve, 5));
    fireEvent.click(save());
    expect(action).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve());
  });

  it("an edit of a control without a name is a change that the data does not show", async () => {
    const runs = sequencedDeferreds(3);
    const saved: string[] = [];
    // The action of the submit is called, and it reads the state that the user submitted.
    function App() {
      const [text, setText] = useState("");
      return (
        <SaveForm
          autoReset={false}
          action={() => {
            saved.push(text);
            return runs.next();
          }}
        >
          <input aria-label="Note" value={text} onChange={(e) => setText(e.target.value)} />
        </SaveForm>
      );
    }
    render(<App />);
    const user = setupUser();
    const note = screen.getByLabelText("Note");
    await user.type(note, "one{Enter}");
    await user.click(save()); // the field loses focus: no edit
    expect(saved).toEqual(["one"]);
    await user.type(note, " two{Enter}{Enter}");
    expect(saved).toEqual(["one"]);
    for (const run of runs) await act(async () => run.resolve());
    expect(saved).toEqual(["one", "one two"]);
  });

  it("an edit of a named control that was undone is none", async () => {
    const d = deferred();
    const action = vi.fn(() => d.promise);
    render(<SaveForm action={action} />);
    const user = setupUser();
    await user.type(title(), "a{Enter}b{Backspace}{Enter}");
    expect(action).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve());
  });

  it("a useActionState dispatch queues it", async () => {
    const runs = sequencedDeferreds(2);
    const seen: unknown[] = [];
    const work = async (_: null, formData: FormData) => {
      seen.push(formData.get("title"));
      await runs.next();
      return null;
    };
    function App() {
      const [, dispatch] = useActionState(work, null);
      return <SaveForm action={dispatch} />;
    }
    render(<App />);
    const user = setupUser();
    await user.type(title(), "a{Enter}");
    await user.type(title(), "b{Enter}{Enter}");
    await act(async () => runs[0]!.resolve());
    await flushMicrotasks();
    expect(seen).toEqual(["a", "ab"]);
    await act(async () => runs[1]!.resolve());
    await flushMicrotasks();
    expect(seen).toEqual(["a", "ab"]);
    expectNotPending(form());
  });

  it("the older one's settle resets nothing; the newest one's does", async () => {
    const runs = sequencedDeferreds(2);
    const action = vi.fn(() => runs.next());
    render(<SaveForm action={action} />);
    const user = setupUser();
    await user.type(title(), "one{Enter}");
    await user.clear(title());
    await user.type(title(), "two{Enter}");
    await act(async () => runs[0]!.resolve());
    await flushTasks(2);
    expect(title()).toHaveValue("two");
    expectPending(form());
    expect(action).toHaveBeenCalledTimes(2);
    await user.click(save()); // still a duplicate of the newest
    expect(action).toHaveBeenCalledTimes(2);
    await act(async () => runs[1]!.resolve());
    await flushTasks(2);
    expect(title()).toHaveValue("");
  });

  it("the newest one fails: the form keeps its values, whichever settles last", async () => {
    const errors = errorProbe();
    const runs = sequencedDeferreds(2);
    render(
      <ErrorWatch probe={errors}>
        <SaveForm action={() => runs.next()} whilePending="run" />
      </ErrorWatch>,
    );
    const user = setupUser();
    await user.type(title(), "one{Enter}");
    await user.type(title(), " two{Enter}");
    const error = new Error("offline");
    await act(async () => runs[1]!.reject(error));
    await act(async () => runs[0]!.resolve());
    await flushTasks(2);
    expect(title()).toHaveValue("one two");
    expectReported(errors, error);
  });
});

describe("Form.Root: a form portalled out of it", () => {
  it.each([
    ["idle", false],
    ["with a submission pending", true],
  ] as const)("%s: the inner form's submit is its own", async (_label, pending) => {
    const d = deferred();
    const outer = vi.fn(() => d.promise);
    const inner = vi.fn();
    render(
      <SaveForm action={outer}>
        {createPortal(
          <form action={inner}>
            <Form.Submit>Search</Form.Submit>
          </form>,
          document.body,
        )}
        <Dialog.Root defaultOpen>
          <Dialog.Popup data-testid="popup" aria-label="Pick">
            <Dialog.Form>
              <button type="submit" value="ok">
                OK
              </button>
            </Dialog.Form>
          </Dialog.Popup>
        </Dialog.Root>
      </SaveForm>,
    );
    await flushTasks(2);
    if (pending) fireEvent.click(save());
    await act(async () => void fireEvent.click(button("Search")));
    expect(inner).toHaveBeenCalledTimes(1);
    const popup = screen.getByTestId("popup") as HTMLDialogElement;
    await act(async () => void fireEvent.click(button("OK")));
    await flushTasks(2);
    await act(async () => d.resolve());
    await flushTasks(2);
    expect(popup.open).toBe(false);
    expect(popup.returnValue).toBe("ok");
    expect(outer).toHaveBeenCalledTimes(pending ? 1 : 0);
  });
});

describe("Form.Root: what a submit that does not run leaves alone", () => {
  it("the submission in flight still resets the form when it settles", async () => {
    const d = deferred();
    render(<SaveForm action={() => d.promise} />);
    const user = setupUser();
    await user.type(title(), "one");
    await user.click(save());
    await user.click(save());
    await act(async () => d.resolve());
    await flushMicrotasks();
    expect(title()).toHaveValue("");
  });

  it('a submit the consumer vetoed does not end the one in flight (whilePending="run")', async () => {
    const d = deferred();
    const action = vi.fn(() => d.promise);
    let veto = false;
    render(
      <SaveForm
        action={action}
        whilePending="run"
        render={
          <form
            onSubmit={(event) => {
              if (veto) event.preventDefault();
            }}
          />
        }
      />,
    );
    const user = setupUser();
    await user.type(title(), "one");
    await user.click(save());
    veto = true;
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve());
    await flushMicrotasks();
    expect(title()).toHaveValue("");
  });
});

describe("Form.Root: every end of a submission lets the next one run", () => {
  it.each([
    ["rejects", new Error("offline"), true],
    ["is cancelled", new DOMException("aborted", "AbortError"), false],
  ] as const)("the action %s", async (_label, error, reported) => {
    const errors = errorProbe();
    const runs = sequencedDeferreds(2);
    const action = vi.fn(() => runs.next());
    render(
      <ErrorWatch probe={errors}>
        <SaveForm action={action} />
      </ErrorWatch>,
    );
    const user = setupUser();
    await user.click(save());
    await user.click(save());
    await act(async () => runs[0]!.reject(error));
    await flushMicrotasks();
    // An ignored submit is no submission: the failure is reported once.
    if (reported) expectReported(errors, error);
    else expectReported(errors);
    expect(save()).toHaveFocus();
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(2);
    await act(async () => runs[1]!.resolve());
  });

  it("the action throws synchronously", async () => {
    const errors = errorProbe();
    const error = new Error("sync");
    const action = vi.fn(() => {
      throw error;
    });
    render(
      <ErrorWatch probe={errors}>
        <SaveForm action={action} />
      </ErrorWatch>,
    );
    const user = setupUser();
    await user.click(save());
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(2);
    expectReported(errors, error, error);
  });

  it("a navigation of Next.js: the form its boundary renders again submits", async () => {
    silenceErrors();
    class Redirect extends Component<{ children: ReactNode }, { caught: boolean }> {
      override state = { caught: false };
      static getDerivedStateFromError() {
        return { caught: true };
      }
      override render() {
        return this.state.caught ? (
          <button type="button" onClick={() => this.setState({ caught: false })}>
            Back
          </button>
        ) : (
          this.props.children
        );
      }
    }
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;push;/done;307;",
    });
    const action = vi.fn(async () => {
      throw redirect;
    });
    const errors = errorProbe();
    render(
      <ErrorWatch probe={errors}>
        <Redirect>
          <SaveForm action={action} />
        </Redirect>
      </ErrorWatch>,
    );
    const user = setupUser();
    await user.click(save());
    await flushMicrotasks();
    await user.click(button("Back"));
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(2);
    expectReported(errors);
  });

  it.each([
    ["a promise", false],
    ["a useActionState dispatch", true],
  ] as const)("hidden by <Activity> while %s settles", async (_label, dispatches) => {
    const runs = sequencedDeferreds(2);
    const work = vi.fn(() => runs.next());
    function App({ mode }: { mode: "visible" | "hidden" }) {
      const [, dispatch] = useActionState(work, undefined);
      return (
        <Activity mode={mode}>
          <SaveForm action={dispatches ? dispatch : work} />
        </Activity>
      );
    }
    const { rerender } = render(<App mode="visible" />);
    const user = setupUser();
    await user.click(save());
    rerender(<App mode="hidden" />);
    await act(async () => runs[0]!.resolve());
    await flushTasks(2);
    rerender(<App mode="visible" />);
    await flushTasks(2);
    await user.click(save());
    expect(work).toHaveBeenCalledTimes(2);
    await act(async () => runs[1]!.resolve());
  });

  // Suspense hides the form for the whole submission, so its pending state never commits.
  it("begun and settled behind a Suspense fallback", async () => {
    const content = deferred();
    const runs = sequencedDeferreds(2);
    const work = vi.fn(() => runs.next());
    function Content({ promise }: { promise: Promise<void> | null }) {
      if (promise !== null) use(promise);
      return null;
    }
    function App() {
      const [, dispatch] = useActionState(work, undefined);
      const [promise, setPromise] = useState<Promise<void> | null>(null);
      return (
        <>
          <button type="button" onClick={() => setPromise(content.promise)}>
            Load
          </button>
          <Suspense fallback="Loading">
            <SaveForm action={dispatch} />
            <Content promise={promise} />
          </Suspense>
        </>
      );
    }
    render(<App />);
    const user = setupUser();
    await user.click(button("Load"));
    expect(screen.getByText("Loading")).toBeInTheDocument();
    act(() => form().requestSubmit());
    act(() => form().requestSubmit());
    expect(work).toHaveBeenCalledTimes(1);
    await act(async () => runs[0]!.resolve());
    await flushTasks(2);
    await act(async () => content.resolve());
    await flushTasks(2);
    // The second submit was ignored, not queued.
    expect(work).toHaveBeenCalledTimes(1);
    await user.click(save());
    expect(work).toHaveBeenCalledTimes(2);
    await act(async () => runs[1]!.resolve());
  });
});

describe("Form.Root: a submission before hydration", () => {
  it("React replays it without a submit event: a click meanwhile is ignored, a later one runs", async () => {
    const runs = sequencedDeferreds(2);
    const action = vi.fn<(formData: FormData) => Promise<void>>(() => runs.next());
    onTestFinished(() => {
      delete (document as Document & { $$reactFormReplay?: unknown[] }).$$reactFormReplay;
    });
    await hydrateFromServer(<SaveForm action={action} />, {
      flush: () => flushTasks(3),
      mutate: (container) => {
        // What the inline script of React's server renderer records for a submit event.
        const element = container.querySelector("form")!;
        const data = new FormData(element);
        (document as Document & { $$reactFormReplay?: unknown[] }).$$reactFormReplay = [
          element,
          element.querySelector("button"),
          data,
        ];
      },
    });
    expect(action).toHaveBeenCalledTimes(1);
    expectPending(form());
    // It counts as a pending action, like the Form's own (conventions 2.3.1).
    expect(isActionPending()).toBe(true);
    const user = setupUser();
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(1);
    await act(async () => runs[0]!.resolve());
    await flushTasks(2);
    expect(isActionPending()).toBe(false);
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(2);
    await act(async () => runs[1]!.resolve());
  });
});

describe.each([
  ["Dialog", Dialog],
  ["Drawer", Drawer],
  ["AlertDialog", AlertDialog],
] as const)("%s.Form", (_name, Overlay) => {
  type Save = (formData: FormData) => Promise<void>;

  function App({ action, jsFree = false }: { action: Save; jsFree?: boolean }) {
    return (
      <Overlay.Root {...(jsFree ? {} : { defaultOpen: false })}>
        <Overlay.Trigger>Open</Overlay.Trigger>
        <Overlay.Popup keepMounted data-testid="popup">
          <Overlay.Title>Rename</Overlay.Title>
          <Overlay.Form action={action} data-testid="form">
            <input aria-label="Title" name="title" />
            <Form.Submit value="save">Save</Form.Submit>
            <Form.Submit value="publish">Publish</Form.Submit>
          </Overlay.Form>
        </Overlay.Popup>
      </Overlay.Root>
    );
  }
  const popup = () => screen.getByTestId("popup") as HTMLDialogElement;

  it("a duplicate is ignored; the dialog closes once", async () => {
    const d = deferred();
    const action = vi.fn<Save>(() => d.promise);
    render(<App action={action} />);
    const user = setupUser();
    await user.click(button("Open"));
    await flushTasks(2);
    const close = vi.fn();
    popup().addEventListener("close", close);
    await user.click(save());
    await user.click(save());
    await user.type(title(), "{Enter}");
    expect(action).toHaveBeenCalledTimes(1);
    expect(popup().open).toBe(true);
    await act(async () => d.resolve());
    await flushTasks(3);
    expect(popup().open).toBe(false);
    expect(popup().returnValue).toBe("save");
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("an edit saved again closes only after the newest, with its submitter's value", async () => {
    const runs = sequencedDeferreds(2);
    const action = vi.fn<Save>(() => runs.next());
    render(<App action={action} />);
    const user = setupUser();
    await user.click(button("Open"));
    await flushTasks(2);
    await user.type(title(), "one");
    await user.click(save());
    await user.type(title(), " two");
    await user.click(button("Publish"));
    expect(action).toHaveBeenCalledTimes(1);
    await act(async () => runs[0]!.resolve());
    await flushTasks(3);
    expect(action).toHaveBeenCalledTimes(2);
    expect(popup().open).toBe(true);
    expect(title()).toHaveValue("one two");
    await act(async () => runs[1]!.resolve());
    await flushTasks(3);
    expect(popup().open).toBe(false);
    expect(popup().returnValue).toBe("publish");
  });

  it.each([
    ["the default", undefined, false],
    ['"run"', "run", false],
    ["a form element of its own", undefined, true],
  ] as const)(
    "a submit that onSubmit vetoes is not the dialog's (%s)",
    async (_label, whilePending, element) => {
      const d = deferred();
      const action = vi.fn<Save>(() => d.promise);
      const veto = (event: { nativeEvent: Event; preventDefault(): void }) => {
        const { submitter } = event.nativeEvent as SubmitEvent;
        if ((submitter as HTMLButtonElement | null)?.value === "publish") event.preventDefault();
      };
      render(
        <Overlay.Root defaultOpen>
          <Overlay.Popup data-testid="popup">
            <Overlay.Title>Rename</Overlay.Title>
            <Overlay.Form
              action={action}
              {...(element
                ? { render: <form onSubmit={veto} /> }
                : { onSubmit: veto, render: <Form.Root whilePending={whilePending} /> })}
            >
              <input aria-label="Title" name="title" />
              <Form.Submit value="save">Save</Form.Submit>
              <Form.Submit value="publish">Publish</Form.Submit>
            </Overlay.Form>
          </Overlay.Popup>
        </Overlay.Root>,
      );
      const user = setupUser();
      await flushTasks(2);
      await user.type(title(), "one");
      await user.click(save());
      await user.type(title(), " two");
      await user.click(button("Publish"));
      expect(action).toHaveBeenCalledTimes(1);
      const closed = popup();
      await act(async () => d.resolve());
      await flushTasks(3);
      expect(closed.open).toBe(false);
      expect(closed.returnValue).toBe("save");
    },
  );

  // JS-free: the form stays mounted and on screen, so the user can submit after a second open.
  it("closed and opened again meanwhile: a duplicate does not let the settle close it", async () => {
    const d = deferred();
    const action = vi.fn<Save>(() => d.promise);
    render(<App action={action} jsFree />);
    const user = setupUser();
    await user.click(button("Open"));
    await flushTasks(2);
    await user.click(save());
    await act(async () => popup().close());
    await flushTasks(2);
    await user.click(button("Open"));
    await flushTasks(2);
    expect(popup().open).toBe(true);
    fireEvent.click(save());
    expect(action).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve());
    await flushTasks(3);
    expect(popup().open).toBe(true);
  });

  // #329 step 4: the action is done, and the dialog waits for its own close.
  describe("while the close it asked for is awaited", () => {
    async function submitted(options: {
      readonly autoReset?: boolean;
      readonly whilePending?: "run";
      /** The close's outcome, once `closing` has settled. */
      readonly refuses?: boolean;
    }) {
      const closing = deferred();
      const errors = errorProbe();
      const action = vi.fn<(formData: FormData) => void>();
      const asked = vi.fn();
      function Scene() {
        const [open, setOpen] = useState(true);
        return (
          <Overlay.Root
            open={open}
            openChangeAction={async (next) => {
              asked(next);
              await closing.promise;
              if (!options.refuses) setOpen(next);
            }}
          >
            <Overlay.Popup data-testid="popup">
              <Overlay.Title>Rename</Overlay.Title>
              <Overlay.Form
                action={action}
                render={
                  <Form.Root
                    autoReset={options.autoReset ?? true}
                    whilePending={options.whilePending}
                  />
                }
              >
                <input aria-label="Title" name="title" />
                <Form.Submit value="save">Save</Form.Submit>
              </Overlay.Form>
            </Overlay.Popup>
          </Overlay.Root>
        );
      }
      render(
        <ErrorWatch probe={errors}>
          <Scene />
        </ErrorWatch>,
      );
      const user = setupUser();
      await flushTasks(2);
      await user.type(title(), "one");
      await user.click(save());
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(asked.mock.calls).toEqual([[false]]);
      expect(popup().open).toBe(true);
      return { user, action, asked, closing, errors };
    }

    it.each([
      ["reset", true],
      ["not reset", false],
    ] as const)("a repeat runs nothing (the form was %s)", async (_label, autoReset) => {
      const { user, action, asked, closing } = await submitted({ autoReset });
      expect(title()).toHaveValue(autoReset ? "" : "one");
      await user.click(save());
      await user.type(title(), "{Enter}");
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      const dialog = popup();
      await act(async () => closing.resolve());
      await flushTasks(3);
      expect(dialog.open).toBe(false);
      expect(asked).toHaveBeenCalledTimes(1);
    });

    it('other data still runs, and so does a repeat with whilePending="run"', async () => {
      const first = await submitted({});
      await first.user.clear(title());
      await first.user.type(title(), "two");
      await first.user.click(save());
      expect(first.action.mock.calls.map(([data]) => data.get("title"))).toEqual(["one", "two"]);
      await act(async () => first.closing.resolve());
      document.body.replaceChildren();
      const second = await submitted({ whilePending: "run", autoReset: false });
      await second.user.click(save());
      expect(second.action).toHaveBeenCalledTimes(2);
      await act(async () => second.closing.resolve());
    });

    it.each(["refused", "failed"] as const)(
      "a close that is %s lets the next one run",
      async (how) => {
        const { user, action, closing, errors } = await submitted({
          refuses: true,
          autoReset: false,
        });
        const error = new Error("still open");
        await act(async () => (how === "failed" ? closing.reject(error) : closing.resolve()));
        await flushTasks(2);
        expectReported(errors, ...(how === "failed" ? [error] : []));
        expect(popup().open).toBe(true);
        await user.click(save());
        expect(action).toHaveBeenCalledTimes(2);
        await flushTasks(2);
      },
    );
  });
});
