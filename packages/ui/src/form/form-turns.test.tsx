// Submissions take turns (#329, conventions 2.5 and 2.7, design/components/field-form.md 3.6): one
// call at a time, in the user's order, each with the data of its submit, none left out; the newest
// alone decides what happens to the form. First the cases a person would name, then random use
// against a model.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity, StrictMode, startTransition, useActionState, useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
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
  silenceErrors,
} from "../__tests__/helpers.js";
import type { Deferred } from "../__tests__/helpers.js";
import { ActionErrorProvider } from "../action-error/index.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { isActionPending } from "../internal/action/pending-actions.js";
import { Form } from "./index.js";
import type { FormRootProps } from "./index.js";

const form = () => screen.getByTestId("form") as HTMLFormElement;
const title = () => screen.getByLabelText("Title") as HTMLInputElement;
const type = (text: string) => fireEvent.input(title(), { target: { value: text } });
const submit = (name = "Save") =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name })));
/** Types `text` and submits. */
const send = (text: string, name?: string) => {
  type(text);
  return submit(name);
};
const titleOf = (data: FormData) => String(data.get("title"));

function SaveForm({ children, ...props }: FormRootProps & { children?: ReactNode }) {
  return (
    <Form.Root data-testid="form" {...props}>
      <input aria-label="Title" name="title" />
      <button>Save</button>
      {children}
    </Form.Root>
  );
}

/** Calls that settle when the test says; `calls`: what was called. */
function server(count = 3) {
  const runs = Array.from({ length: count }, () => deferred());
  const calls: string[] = [];
  return { runs, calls, begin: (call: string) => runs[calls.push(call) - 1]!.promise };
}

beforeEach(() => {
  vi.stubGlobal("reportError", vi.fn());
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("Form.Root: submissions with other data take turns", () => {
  it("each is sent once, in order, with the data of its submit; the newest resets the form", async () => {
    const { runs, calls, begin } = server();
    render(<SaveForm action={(data) => begin(titleOf(data))} />);
    for (const text of ["a", "b", "b", "a"]) await send(text);
    type("not submitted");
    expect(calls).toEqual(["a"]);
    await act(async () => runs[0]!.resolve());
    expect(calls).toEqual(["a", "b"]);
    // The first is over, and the last repeats it: still a duplicate of the newest, which waits.
    await send("a");
    type("newer text");
    await act(async () => runs[1]!.resolve());
    expect(calls).toEqual(["a", "b", "a"]);
    expect(title()).toHaveValue("newer text");
    expectPending(form());
    await act(async () => runs[2]!.resolve());
    await flushTasks(2);
    expect(title()).toHaveValue("");
    expectNotPending(form());
    expect(isActionPending()).toBe(false);
  });

  it("the action of the latest commit is called: it sees what the one before has set", async () => {
    const { runs, calls, begin } = server(2);
    function App() {
      const [version, setVersion] = useState(1);
      return (
        <SaveForm
          action={async (data) => {
            await begin(`${titleOf(data)} on ${version}`);
            setVersion(version + 1);
          }}
        />
      );
    }
    render(<App />);
    await send("a");
    await send("b");
    await act(async () => runs[0]!.resolve());
    expect(calls).toEqual(["a on 1", "b on 2"]);
    await act(async () => runs[1]!.resolve());
  });

  it("`action` is a URL at the turn: the function that was submitted to is called", async () => {
    const { runs, calls, begin } = server(2);
    const action = (data: FormData) => begin(titleOf(data));
    const { rerender } = render(<SaveForm action={action} />);
    await send("a");
    await send("b");
    rerender(<SaveForm action="/save" />);
    await act(async () => runs[0]!.resolve());
    expect(calls).toEqual(["a", "b"]);
    await act(async () => runs[1]!.resolve());
  });

  for (const how of ["rejects", "throws"] as const)
    it(`the first ${how} while the second waits: reported, and the second is sent and decides`, async () => {
      const reports = errorProbe();
      const { runs, calls, begin } = server(3);
      const error = new Error("offline");
      let work = deferred();
      render(
        <ErrorWatch probe={reports}>
          <SaveForm
            action={async (data) => {
              await begin(titleOf(data));
              await work.promise;
            }}
          />
        </ErrorWatch>,
      );
      await send("a");
      await send("b");
      if (how === "rejects") await act(async () => runs[0]!.reject(error));
      else {
        await act(async () => runs[0]!.resolve());
        await act(async () => work.reject(error));
      }
      expect(calls).toEqual(["a", "b"]);
      expectReported(reports, error);
      expect(title()).toHaveValue("b");
      expectPending(form());
      work = deferred();
      await act(async () => {
        runs[1]!.resolve();
        work.resolve();
      });
      await flushTasks(2);
      // The failure was not the newest submission's.
      expect(title()).toHaveValue("");
      expectNotPending(form());
    });

  it("the second fails: the form keeps its values, and a repeat is sent again", async () => {
    const reports = errorProbe();
    const { runs, calls, begin } = server(3);
    render(
      <ErrorWatch probe={reports}>
        <SaveForm action={(data) => begin(titleOf(data))} />
      </ErrorWatch>,
    );
    await send("a");
    await send("b");
    await act(async () => runs[0]!.resolve());
    const error = new Error("offline");
    await act(async () => runs[1]!.reject(error));
    await flushTasks(2);
    expectReported(reports, error);
    expect(title()).toHaveValue("b");
    expectNotPending(form());
    await submit();
    expect(calls).toEqual(["a", "b", "b"]);
    await act(async () => runs[2]!.resolve());
  });

  it("a synchronous throw at the turn is reported, and the next is sent", async () => {
    const reports = errorProbe();
    const first = deferred();
    const error = new Error("bad");
    const calls: string[] = [];
    render(
      <ErrorWatch probe={reports}>
        <SaveForm
          action={(data) => {
            calls.push(titleOf(data));
            if (calls.length === 1) return first.promise;
            if (calls.length === 2) throw error;
            return undefined;
          }}
        />
      </ErrorWatch>,
    );
    for (const text of ["a", "b", "c"]) await send(text);
    await act(async () => first.resolve());
    await flushTasks(2);
    expect(calls).toEqual(["a", "b", "c"]);
    expectReported(reports, error);
    expect(title()).toHaveValue("");
    expect(isActionPending()).toBe(false);
  });

  it("a `useActionState` dispatch is React's to queue: called at once, run in order", async () => {
    const { runs, calls, begin } = server(3);
    const dispatched: string[] = [];
    function App() {
      const [log, dispatch] = useActionState(async (log: string, data: FormData) => {
        await begin(titleOf(data));
        return log + titleOf(data);
      }, "");
      return (
        <SaveForm
          action={(data) => {
            dispatched.push(titleOf(data));
            dispatch(data);
          }}
        >
          <output data-testid="log">{log}</output>
        </SaveForm>
      );
    }
    render(<App />);
    for (const text of ["a", "b", "b", "c"]) await send(text);
    expect(dispatched).toEqual(["a", "b", "c"]);
    expect(calls).toEqual(["a"]);
    for (const run of runs) {
      expect(isActionPending()).toBe(true);
      await act(async () => run.resolve());
      await flushMicrotasks();
    }
    expect(calls).toEqual(["a", "b", "c"]);
    expect(screen.getByTestId("log")).toHaveTextContent("abc");
    expectNotPending(form());
    expect(isActionPending()).toBe(false);
  });

  it("a dispatch that waited for a plain function is called in a transition, and counts until it is done", async () => {
    const errors = vi.spyOn(console, "error");
    const first = deferred();
    const second = deferred();
    function App() {
      const [state, dispatch] = useActionState(async () => {
        await second.promise;
        return "saved";
      }, "");
      const [plain, setPlain] = useState(true);
      return (
        <SaveForm
          action={
            plain
              ? async () => {
                  await first.promise;
                  setPlain(false);
                }
              : dispatch
          }
        >
          <output data-testid="state">{state}</output>
        </SaveForm>
      );
    }
    render(<App />);
    await send("a");
    await send("b");
    await act(async () => first.resolve());
    expectPending(form());
    expect(isActionPending()).toBe(true);
    await act(async () => second.resolve());
    await flushMicrotasks();
    expect(screen.getByTestId("state")).toHaveTextContent("saved");
    expectNotPending(form());
    expect(isActionPending()).toBe(false);
    expect(errors).not.toHaveBeenCalled();
  });

  it("a submitter with its own `formAction` neither waits nor makes wait", async () => {
    const { runs, calls, begin } = server(3);
    const own = deferred();
    render(
      <SaveForm action={(data) => begin(titleOf(data))} autoReset={false}>
        <button
          formAction={(data) => {
            calls.push(`draft ${titleOf(data)}`);
            return own.promise;
          }}
        >
          Draft
        </button>
      </SaveForm>,
    );
    await send("a");
    await send("b");
    await submit("Draft");
    expect(calls).toEqual(["a", "draft b"]);
    runs.splice(1, 0, deferred());
    await act(async () => runs[0]!.resolve());
    // The draft has not settled.
    expect(calls).toEqual(["a", "draft b", "b"]);
    await act(async () => {
      own.resolve();
      runs.forEach((run) => run.resolve());
    });
  });

  it('a submission of `whilePending="run"` that settles later gives no turn', async () => {
    const { runs, calls, begin } = server(3);
    const ui = (whilePending: "run" | "ignore") => (
      <SaveForm action={(data) => begin(titleOf(data))} whilePending={whilePending} />
    );
    const { rerender } = render(ui("run"));
    await send("a");
    rerender(ui("ignore"));
    await send("b");
    await send("c");
    expect(calls).toEqual(["a", "b"]);
    await act(async () => runs[0]!.resolve());
    expect(calls).toEqual(["a", "b"]);
    await act(async () => runs[1]!.resolve());
    expect(calls).toEqual(["a", "b", "c"]);
    await act(async () => runs[2]!.resolve());
  });

  it.each(["unmounted", "hidden"])("%s with two waiting: both are sent", async (how) => {
    const { runs, calls, begin } = server();
    const ui = (gone: boolean) => (
      <Activity mode={gone && how === "hidden" ? "hidden" : "visible"}>
        {!(gone && how === "unmounted") && <SaveForm action={(data) => begin(titleOf(data))} />}
      </Activity>
    );
    const { rerender } = render(ui(false));
    for (const text of ["a", "b", "c"]) await send(text);
    rerender(ui(true));
    for (const [i, run] of runs.entries()) {
      expect(calls).toHaveLength(i + 1);
      expect(isActionPending()).toBe(true);
      await act(async () => run.resolve());
    }
    expect(calls).toEqual(["a", "b", "c"]);
    expect(isActionPending()).toBe(false);
  });

  it("unmounted, and an action that returns no promise at its turn: nothing stays counted", async () => {
    const first = deferred();
    const calls: string[] = [];
    const { unmount } = render(
      <SaveForm
        action={(data) => {
          calls.push(titleOf(data));
          return calls.length === 1 ? first.promise : undefined;
        }}
      />,
    );
    await send("a");
    await send("b");
    unmount();
    await act(async () => first.resolve());
    expect(calls).toEqual(["a", "b"]);
    expect(isActionPending()).toBe(false);
  });

  it.each(["an `onError` that throws", "a redirect"])(
    "%s by the first: the boundary does not wait for those that wait, and they are sent",
    async (what) => {
      silenceErrors();
      const { runs, calls, begin } = server();
      const probe = errorProbe();
      const redirect = Object.assign(new Error("NEXT_REDIRECT"), {
        digest: "NEXT_REDIRECT;push;/login;307;",
      });
      const app = <SaveForm action={(data) => begin(titleOf(data))} />;
      render(
        <ErrorWatch probe={probe}>
          {what === "a redirect" ? (
            app
          ) : (
            <ActionErrorProvider
              onError={(error) => {
                throw error;
              }}
            >
              {app}
            </ActionErrorProvider>
          )}
        </ErrorWatch>,
      );
      for (const text of ["a", "b", "c"]) await send(text);
      await act(async () => runs[0]!.reject(what === "a redirect" ? redirect : new Error("no")));
      expect(probe.caught).toHaveBeenCalledOnce();
      expect(calls).toEqual(["a", "b"]);
      await act(async () => runs[1]!.resolve());
      expect(calls).toEqual(["a", "b", "c"]);
      await act(async () => runs[2]!.resolve());
      expect(isActionPending()).toBe(false);
    },
  );

  // Its promise is React's: the Form does not see it settle before the form's status ends, and the
  // status would wait for the submission that waits.
  it("a submission that React replays at hydration makes nothing wait", async () => {
    const { runs, calls, begin } = server(2);
    type Replay = Document & { $$reactFormReplay?: unknown[] };
    onTestFinished(() => {
      delete (document as Replay).$$reactFormReplay;
    });
    await hydrateFromServer(<SaveForm action={(data) => begin(titleOf(data))} />, {
      flush: () => flushTasks(3),
      mutate: (container) => {
        const element = container.querySelector("form")!;
        (document as Replay).$$reactFormReplay = [
          element,
          element.querySelector("button"),
          new FormData(element),
        ];
      },
    });
    expect(calls).toEqual([""]);
    await send("later");
    expect(calls).toEqual(["", "later"]);
    await act(async () => runs.forEach((run) => run.resolve()));
    expectNotPending(form());
  });
});

describe("Form.Root: errors and the dialog follow the newest submission", () => {
  it("the errors the first one returns do not move focus; those of the newest do", async () => {
    const { runs, begin } = server(2);
    function App() {
      const [errors, setErrors] = useState<Record<string, string>>({});
      return (
        <Form.Root
          data-testid="form"
          errors={errors}
          action={async (data) => {
            await begin(titleOf(data));
            startTransition(() => setErrors({ title: `${titleOf(data)} is taken` }));
          }}
        >
          <Field.Root name="title">
            <Field.Label>Title</Field.Label>
            <Field.Control />
            <Field.Error data-testid="error" />
          </Field.Root>
          <button>Save</button>
          <button type="button">Other</button>
        </Form.Root>
      );
    }
    render(<App />);
    const other = screen.getByRole("button", { name: "Other" });
    await send("a");
    await send("b");
    other.focus();
    await act(async () => runs[0]!.resolve());
    await flushTasks(2);
    expect(other).toHaveFocus();
    expect(screen.queryByTestId("error")).toBeNull();
    await act(async () => runs[1]!.resolve());
    await flushTasks(2);
    expect(title()).toHaveFocus();
    expect(screen.getByTestId("error")).toHaveTextContent("b is taken");
    expect(title()).toHaveValue("b");
  });

  for (const outcome of ["resolves", "rejects"] as const)
    it(`Dialog.Form: the first ${outcome}, the dialog stays open until the second has settled`, async () => {
      const reports = errorProbe();
      const { runs, calls, begin } = server(2);
      render(
        <ErrorWatch probe={reports}>
          <Dialog.Root defaultOpen>
            <Dialog.Popup aria-label="Rename" data-testid="popup">
              <Dialog.Form action={(data) => begin(titleOf(data))}>
                <input aria-label="Title" name="title" />
                <button value="save">Save</button>
                <button value="publish">Publish</button>
              </Dialog.Form>
            </Dialog.Popup>
          </Dialog.Root>
        </ErrorWatch>,
      );
      await flushTasks(2);
      const popup = screen.getByTestId("popup") as HTMLDialogElement;
      await send("a");
      await send("b", "Publish");
      const error = new Error("offline");
      await act(async () => (outcome === "resolves" ? runs[0]!.resolve() : runs[0]!.reject(error)));
      await flushTasks(3);
      expect(calls).toEqual(["a", "b"]);
      expect(popup.open).toBe(true);
      expect(title()).toHaveValue("b");
      await act(async () => runs[1]!.resolve());
      await flushTasks(3);
      expect(popup.open).toBe(false);
      expect(popup.returnValue).toBe("publish");
      expectReported(reports, ...(outcome === "rejects" ? [error] : []));
    });

  it("Dialog.Form: dismissed with one waiting, it is sent and the dialog stays closed", async () => {
    const { runs, calls, begin } = server(2);
    render(
      <Dialog.Root defaultOpen>
        <Dialog.Popup aria-label="Rename" data-testid="popup">
          <Dialog.Form action={(data) => begin(titleOf(data))}>
            <input aria-label="Title" name="title" />
            <button value="save">Save</button>
            <Dialog.Close>Close</Dialog.Close>
          </Dialog.Form>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await flushTasks(2);
    await send("a");
    await send("b");
    await submit("Close");
    await flushTasks(3);
    expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(false);
    for (const run of runs) await act(async () => run.resolve());
    await flushTasks(2);
    expect(calls).toEqual(["a", "b"]);
    expect((screen.getByTestId("popup") as HTMLDialogElement).open).toBe(false);
    expect(isActionPending()).toBe(false);
  });
});

/** mulberry32: the same sequence on every run. */
function randomOf(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const APPS = ["plain", "strict", "during a save", "some synchronous"] as const;

async function run(app: (typeof APPS)[number], seed: number): Promise<void> {
  const random = randomOf(seed);
  const saving = deferred();
  const running: Deferred<void>[] = [];
  const sent: string[] = [];
  const wrong: string[] = [];
  const failures: unknown[] = [];
  // The model: what was submitted and not ignored, and how many of those are over.
  const submitted: string[] = [];
  let over = 0;
  let newestFailed = false;
  let version = 0;
  const describeData = (data: FormData) => [...data].map(([, value]) => value).join("/");

  function App(): ReactNode {
    const [saved, setSaved] = useState(0);
    return (
      <ActionErrorProvider onError={(error) => void failures.push(error)}>
        <Button action={() => saving.promise}>Other</Button>
        <SaveForm
          action={(data) => {
            if (running.length > 0) wrong.push("two calls at a time");
            // What a synchronous action sets is in the Form's transition, which the next one holds.
            if (app !== "some synchronous" && saved !== version) {
              wrong.push("the closure of an older render");
            }
            sent.push(describeData(data));
            const settle = () => {
              over += 1;
              newestFailed = false;
              setSaved(++version);
            };
            if (app === "some synchronous" && random() < 0.4) return settle();
            const work = deferred();
            running.push(work);
            return work.promise.then(settle, (error: unknown) => {
              over += 1;
              newestFailed = true;
              throw error;
            });
          }}
        >
          <button name="then" value="close">
            Close
          </button>
        </SaveForm>
      </ActionErrorProvider>
    );
  }
  const view = render(
    app === "strict" ? (
      <StrictMode>
        <App />
      </StrictMode>
    ) : (
      <App />
    ),
  );
  if (app === "during a save") await submit("Other");
  const check = (step: string): void => {
    expect(wrong, step).toEqual([]);
    // Called: those that are over, and the next one.
    expect(sent, step).toEqual(submitted.slice(0, over + 1));
    const pending = over < submitted.length;
    if (pending) expectPending(form());
    else if (app !== "during a save") expectNotPending(form());
  };
  const settleOne = async (fails: boolean): Promise<void> => {
    const work = running.shift()!;
    await act(async () => (fails ? work.reject(new Error("no")) : work.resolve()));
    await flushTasks(1);
  };
  for (let i = 0; i < 14; i++) {
    const draw = random();
    if (draw < 0.35) {
      if (running.length > 0) {
        const kept = title().value;
        const last = over === submitted.length - 1;
        await settleOne(random() < 0.3);
        // The form is reset by the newest submission alone, when it succeeds.
        if (app !== "during a save" && app !== "some synchronous") {
          expect(title().value, `${i}`).toBe(last && !newestFailed ? "" : kept);
        }
      }
    } else {
      if (draw < 0.7) type("ab"[Math.floor(random() * 2)]!);
      const name = random() < 0.7 ? "Save" : "Close";
      const data = name === "Save" ? title().value : `${title().value}/close`;
      if (over === submitted.length || submitted.at(-1) !== data) submitted.push(data);
      await submit(name);
    }
    check(`step ${i}`);
  }
  while (running.length > 0) {
    await settleOne(false);
    check("the end");
  }
  expect(sent).toEqual(submitted);
  await act(async () => saving.resolve());
  await flushTasks(2);
  expectNotPending(form());
  expect(isActionPending()).toBe(false);
  view.unmount();
}

describe("Form.Root: random submissions against a model", () => {
  it.each(APPS)("%s", async (app) => {
    for (let seed = 0; seed < 100; seed++) {
      try {
        await run(app, seed);
      } catch (error) {
        throw new Error(`seed ${seed}: ${(error as Error).message}`, { cause: error });
      }
    }
  });
});
