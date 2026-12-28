// A form runs one submission at a time by default (#329 step 2; conventions 2.5.1 and 2.7,
// design/components/field-form.md 3.6): every way to submit, every kind of action, every way a
// submission ends, and the dialog forms. `whilePending="run"` is in form.test.tsx (overlap).
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity, Component, startTransition, Suspense, use, useActionState } from "react";
import { useState, useTransition } from "react";
import type { ReactNode } from "react";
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
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Field } from "../field/index.js";
import { Form } from "./index.js";
import type { FormErrors, FormRootProps } from "./index.js";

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

describe("Form.Root: a submit while a submission is pending", () => {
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
      // The ignored press: the button keeps focus and says that it is unavailable.
      expect(save()).toHaveFocus();
      expect(save()).toHaveAttribute("aria-disabled", "true");
      expect(save()).not.toBeDisabled();
      expect(save()).not.toHaveAttribute("data-disabled");
      await user.type(title(), " two{Enter}");
      act(() => form().requestSubmit());
      expect(submits).toEqual([false, true, true, true]);
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0].get("title")).toBe("one");
      expectPending(form());

      await act(async () => runs[0]!.resolve());
      await flushMicrotasks();
      expectNotPending(form());
      expect(save()).not.toHaveAttribute("aria-disabled");
      await user.click(save());
      expect(action).toHaveBeenCalledTimes(2);
      expect(action.mock.calls[1]![0].get("title")).toBe("one two");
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

  it("a second submitter with another name and value is ignored too; the first one's data is sent", async () => {
    const d = deferred();
    const action = vi.fn<(formData: FormData) => Promise<void>>(() => d.promise);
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
    expect(button("Save and close")).toHaveAttribute("aria-disabled", "true");
    await user.click(button("Save and close"));
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.calls[0]![0].getAll("then")).toEqual(["stay"]);
    await act(async () => d.resolve());
    await user.click(button("Save and close"));
    expect(action).toHaveBeenCalledTimes(2);
    expect(action.mock.calls[1]![0].getAll("then")).toEqual(["close"]);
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
    expect(save()).toHaveAttribute("aria-disabled", "true");
    await act(async () => runs[0]!.resolve());
    await flushMicrotasks();
    // Nothing was queued behind it either.
    expect(work).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("count")).toHaveTextContent("1");
    expectNotPending(form());
    expect(save()).not.toHaveAttribute("aria-disabled");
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
    expect(save()).not.toHaveAttribute("aria-disabled");
  });

  it("the promise is what holds it: a commit held by an unrelated action does not", async () => {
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
    expect(save()).not.toHaveAttribute("aria-disabled");
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(2);
    await act(async () => {
      runs[1]!.resolve();
      other.resolve();
    });
    expectNotPending(form());
  });

  it("a change of the prop applies to the next submit and to the button at once", async () => {
    const runs = sequencedDeferreds(2);
    const action = vi.fn(() => runs.next());
    const { rerender } = render(<SaveForm action={action} whilePending="run" />);
    const user = setupUser();
    await user.click(save());
    expect(save()).not.toHaveAttribute("aria-disabled");
    rerender(<SaveForm action={action} whilePending="ignore" />);
    expect(save()).toHaveAttribute("aria-disabled", "true");
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(1);
    rerender(<SaveForm action={action} whilePending="run" />);
    expect(save()).not.toHaveAttribute("aria-disabled");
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
    expect(save()).not.toHaveAttribute("aria-disabled");
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(1);
    expect(save()).toHaveAttribute("aria-disabled", "true");
    expect(button("Draft too")).not.toHaveAttribute("aria-disabled");
    await user.click(button("Draft too"));
    expect(draft).toHaveBeenCalledTimes(2);
    await act(async () => {
      own.resolve();
      drafts.resolve();
    });
  });

  it("Form.Submit: native disabled wins over the pending aria-disabled", async () => {
    const d = deferred();
    const ui = (disabled: boolean) => (
      <Form.Root action={() => d.promise}>
        <Form.Submit disabled={disabled}>Save</Form.Submit>
      </Form.Root>
    );
    const { rerender } = render(ui(false));
    await setupUser().click(save());
    rerender(ui(true));
    expect(save()).toBeDisabled();
    expect(save()).not.toHaveAttribute("aria-disabled");
    await act(async () => d.resolve());
  });
});

describe("Form.Root: what an ignored submit leaves alone", () => {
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

  it("an error about a value the user replaced meanwhile stays hidden", async () => {
    const d = deferred<{ errors: FormErrors }>();
    function App() {
      const [errors, setErrors] = useState<FormErrors>({});
      return (
        <Form.Root
          errors={errors}
          action={async () => {
            const result = await d.promise;
            startTransition(() => setErrors(result.errors));
          }}
        >
          <Field.Root name="email">
            <Field.Label>Email</Field.Label>
            <Field.Control />
            <Field.Error data-testid="error" />
          </Field.Root>
          <Form.Submit>Save</Form.Submit>
        </Form.Root>
      );
    }
    render(<App />);
    const user = setupUser();
    await user.type(screen.getByLabelText("Email"), "a@b.c");
    await user.click(save());
    await user.type(screen.getByLabelText("Email"), "x");
    // Nothing was sent, so the error to come is still about the old value.
    await user.click(save());
    await act(async () => d.resolve({ errors: { email: "Taken" } }));
    await flushMicrotasks();
    expect(screen.queryByTestId("error")).toBeNull();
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
    expect(save()).not.toHaveAttribute("aria-disabled");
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
    expect(save()).not.toHaveAttribute("aria-disabled");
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
    expect(save()).not.toHaveAttribute("aria-disabled");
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
    expect(save()).toHaveAttribute("aria-disabled", "true");
    const user = setupUser();
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(1);
    await act(async () => runs[0]!.resolve());
    await flushTasks(2);
    expect(save()).not.toHaveAttribute("aria-disabled");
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

  it("a second submit is ignored; the dialog closes once, with the first submitter's value", async () => {
    const d = deferred();
    const action = vi.fn<Save>(() => d.promise);
    render(<App action={action} />);
    const user = setupUser();
    await user.click(button("Open"));
    await flushTasks(2);
    const close = vi.fn();
    popup().addEventListener("close", close);
    await user.click(save());
    expect(button("Publish")).toHaveAttribute("aria-disabled", "true");
    await user.click(button("Publish"));
    await user.type(title(), "{Enter}");
    expect(action).toHaveBeenCalledTimes(1);
    expect(popup().open).toBe(true);
    await act(async () => d.resolve());
    await flushTasks(3);
    expect(popup().open).toBe(false);
    expect(popup().returnValue).toBe("save");
    expect(close).toHaveBeenCalledTimes(1);
  });

  // JS-free: the form stays mounted and on screen, so the user can submit after a second open.
  it("closed and opened again meanwhile: an ignored submit does not let the settle close it", async () => {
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
});
