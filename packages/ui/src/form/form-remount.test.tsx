// A Form.Root that is mounted again with the result of an earlier one (design/components/field-form.md
// 3.6.1, #329): the state is kept above the form (`useActionState` above a dialog), so the errors of
// the last submission are still in the props when a new, empty form mounts.
import { act, render, screen, waitFor } from "@testing-library/react";
import {
  Activity,
  startTransition,
  StrictMode,
  Suspense,
  use,
  useActionState,
  useState,
} from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { deferred, hydrateFromServer, setupUser, silenceErrors } from "../__tests__/helpers.js";
import { ActionErrorProvider } from "../action-error/index.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { Form } from "./index.js";
import type { FieldErrorValue, FormErrors } from "./index.js";

interface Result {
  readonly errors?: FormErrors;
  readonly error?: FieldErrorValue;
}

const input = () => screen.getByTestId<HTMLInputElement>("control");
const shown = () => [
  screen.queryByTestId("field-error")?.textContent ?? "",
  screen.queryByTestId("form-error")?.textContent ?? "",
];
const NONE = ["", ""];

function Parts({ children }: { children?: ReactNode }) {
  return (
    <>
      <Form.Error data-testid="form-error" />
      <Field.Root name="title">
        <Field.Label>Title</Field.Label>
        <Field.Control data-testid="control" />
        <Field.Error data-testid="field-error" />
      </Field.Root>
      <Form.Submit>Save</Form.Submit>
      {children}
    </>
  );
}

type Run = (formData: FormData) => Result | Promise<Result>;

/** The state is above the form, which `visible` and `formKey` mount and unmount. */
function Page({
  run,
  visible = true,
  formKey,
  initial = {},
  perButton = false,
}: {
  run: Run;
  visible?: boolean;
  formKey?: string;
  initial?: Result;
  perButton?: boolean;
}) {
  const [state, dispatch] = useActionState(
    async (_: Result, formData: FormData) => run(formData),
    initial,
  );
  if (!visible) return null;
  return (
    <Form.Root
      key={formKey}
      action={perButton ? () => {} : dispatch}
      errors={state.errors}
      error={state.error}
    >
      <Parts>{perButton && <Button formAction={dispatch}>Other</Button>}</Parts>
    </Form.Root>
  );
}

const submit = async (name = "Save") => {
  await setupUser().click(screen.getByRole("button", { name }));
};

const results = [
  ["errors of fields", () => ({ errors: { title: "Taken" } }), ["Taken", ""]],
  ["a form-level error", () => ({ error: "Server down" }), ["", "Server down"]],
  ["both", () => ({ errors: { title: "Taken" }, error: "Server down" }), ["Taken", "Server down"]],
  [
    "a form-level error with an empty errors object",
    () => ({ errors: {}, error: "Server down" }),
    ["", "Server down"],
  ],
] as const satisfies readonly (readonly [string, () => Result, readonly string[]])[];

describe("a Form mounted with the result an earlier Form was unmounted with", () => {
  it.each(results)("%s: ignored; the next result shows", async (_, make, texts) => {
    const run = vi.fn(make);
    const { rerender } = render(<Page run={run} />);
    await submit();
    expect(shown()).toEqual(texts);

    rerender(<Page run={run} visible={false} />);
    rerender(<Page run={run} />);
    expect(shown()).toEqual(NONE);
    // Not only hidden: nothing blocks the submission of the new form.
    expect(input()).toBeValid();
    expect(input()).not.toHaveAttribute("data-invalid");

    // Still ignored by a third one, though the second made no submission.
    rerender(<Page run={run} visible={false} />);
    rerender(<Page run={run} />);
    expect(shown()).toEqual(NONE);

    // The same failure again: for `error` it is the same string.
    await submit();
    expect(run).toHaveBeenCalledTimes(2);
    expect(shown()).toEqual(texts);
  });

  it("a result that is the same object as before shows after a submission of the new Form", async () => {
    const TAKEN: Result = { errors: { title: "Taken" } };
    const { rerender } = render(<Page run={() => TAKEN} />);
    await submit();
    rerender(<Page run={() => TAKEN} visible={false} />);
    rerender(<Page run={() => TAKEN} />);
    expect(shown()).toEqual(NONE);
    await submit();
    expect(shown()).toEqual(["Taken", ""]);
    expect(input()).toHaveFocus();
  });

  it("the old errors do not show while the submission of the new Form is pending", async () => {
    let work = deferred<Result>();
    const run = () => work.promise;
    const { rerender } = render(<Page run={run} />);
    await submit();
    await act(async () => work.resolve({ error: "Server down" }));
    expect(shown()).toEqual(["", "Server down"]);
    rerender(<Page run={run} visible={false} />);
    rerender(<Page run={run} />);
    work = deferred<Result>();
    await submit();
    expect(shown()).toEqual(NONE);
    await act(async () => work.resolve({}));
    expect(shown()).toEqual(NONE);
  });

  it("an async action that sets the state itself", async () => {
    let fail = false;
    let work = deferred();
    function Owner({ visible }: { visible: boolean }) {
      const [error, setError] = useState<string>();
      const [action] = useState(() => async () => {
        await work.promise;
        if (fail) throw new Error("offline");
        setError("Server down");
      });
      return (
        visible && (
          <Form.Root action={action} error={error}>
            <Parts />
          </Form.Root>
        )
      );
    }
    const onError = vi.fn();
    const ui = (visible: boolean) => (
      <ActionErrorProvider onError={onError}>
        <Owner visible={visible} />
      </ActionErrorProvider>
    );
    const { rerender } = render(ui(true));
    await submit();
    await act(async () => work.resolve());
    expect(shown()).toEqual(["", "Server down"]);
    rerender(ui(false));
    rerender(ui(true));
    expect(shown()).toEqual(NONE);
    expect(onError).not.toHaveBeenCalled();

    // A submission that throws has no result: the old one stays ignored.
    fail = true;
    work = deferred();
    await submit();
    await act(async () => work.resolve());
    expect(onError).toHaveBeenCalledTimes(1);
    expect(shown()).toEqual(NONE);

    // The same string, from a submission of this Form.
    fail = false;
    work = deferred();
    await submit();
    expect(shown()).toEqual(NONE);
    await act(async () => work.resolve());
    expect(shown()).toEqual(["", "Server down"]);
  });

  it("the old errors do not come back while the new result waits for its content", async () => {
    let next: { error: string } | null = { error: "Server down" };
    const content = deferred<string>();
    function Content({ text }: { text: Promise<string> }) {
      return <p>{use(text)}</p>;
    }
    function Owner({ visible }: { visible: boolean }) {
      const [error, setError] = useState<string>();
      const [text, setText] = useState<Promise<string> | null>(null);
      const [action] = useState(() => async () => {
        await Promise.resolve();
        startTransition(() => {
          setError(next?.error);
          if (next === null) setText(content.promise);
        });
      });
      return (
        <Suspense fallback="Loading">
          {visible && (
            <Form.Root action={action} error={error}>
              <Parts />
            </Form.Root>
          )}
          {text !== null && <Content text={text} />}
        </Suspense>
      );
    }
    const { rerender } = render(<Owner visible />);
    await submit();
    expect(shown()).toEqual(["", "Server down"]);
    rerender(<Owner visible={false} />);
    rerender(<Owner visible />);
    next = null;
    await submit();
    expect(screen.queryByText("Loading")).toBeNull();
    expect(shown()).toEqual(NONE);
    await act(async () => content.resolve("Saved"));
    expect(screen.getByText("Saved")).toBeInTheDocument();
    expect(shown()).toEqual(NONE);
  });

  it("is ignored from the first render, and `errors` rebuilt without an entry is no difference", async () => {
    const rendered = vi.fn();
    function Owner({ visible }: { visible: boolean }) {
      const [state, dispatch] = useActionState(
        async (): Promise<Result> => ({ error: "Server down" }),
        {},
      );
      return (
        visible && (
          <Form.Root action={dispatch} errors={state.errors ?? {}} error={state.error}>
            <Form.Error>
              {({ messages }) => {
                rendered();
                return <span data-testid="form-error">{messages}</span>;
              }}
            </Form.Error>
            <Form.Submit>Save</Form.Submit>
          </Form.Root>
        )
      );
    }
    const { rerender } = render(<Owner visible />);
    await submit();
    expect(shown()).toEqual(["", "Server down"]);
    rerender(<Owner visible={false} />);
    rendered.mockClear();
    rerender(<Owner visible />);
    rerender(<Owner visible />); // another `{}`
    expect(rendered).not.toHaveBeenCalled();
    await submit();
    expect(shown()).toEqual(["", "Server down"]);
  });

  it("the result was the same as the one the first Form mounted with", async () => {
    const run = () => ({ error: "Server down" });
    const initial: Result = { error: "Server down" };
    const { rerender } = render(<Page run={run} initial={initial} />);
    expect(shown()).toEqual(["", "Server down"]);
    await submit();
    expect(shown()).toEqual(["", "Server down"]);
    rerender(<Page run={run} initial={initial} visible={false} />);
    rerender(<Page run={run} initial={initial} />);
    expect(shown()).toEqual(NONE);
  });

  it("a submission by a button with its own formAction", async () => {
    const run = () => ({ error: "Server down" });
    const { rerender } = render(<Page run={run} perButton />);
    await submit("Other");
    expect(shown()).toEqual(["", "Server down"]);
    rerender(<Page run={run} perButton visible={false} />);
    rerender(<Page run={run} perButton />);
    // Without field errors the result is recognised by the Form's action, which is a new function
    // here (design 3.6.1).
    expect(shown()).toEqual(["", "Server down"]);
  });

  it("a submission by a button with its own formAction: errors of fields", async () => {
    const TAKEN: Result = { errors: { title: "Taken" } };
    const { rerender } = render(<Page run={() => TAKEN} perButton />);
    await submit("Other");
    expect(shown()).toEqual(["Taken", ""]);
    rerender(<Page run={() => TAKEN} perButton visible={false} />);
    rerender(<Page run={() => TAKEN} perButton />);
    expect(shown()).toEqual(NONE);
    await submit("Other");
    expect(shown()).toEqual(["Taken", ""]);
  });

  it("a new key: the Form that replaces another in the same commit", async () => {
    const run = () => ({ errors: { title: "Taken" } });
    const { rerender } = render(<Page run={run} formKey="a" />);
    await submit();
    expect(shown()).toEqual(["Taken", ""]);
    rerender(<Page run={run} formKey="b" />);
    expect(shown()).toEqual(NONE);
    expect(input()).toBeValid();
    await submit();
    expect(shown()).toEqual(["Taken", ""]);
  });

  it("StrictMode", async () => {
    const run = () => ({ errors: { title: "Taken" } });
    const ui = (visible: boolean) => (
      <StrictMode>
        <Page run={run} visible={visible} />
      </StrictMode>
    );
    const { rerender } = render(ui(true));
    await submit();
    expect(shown()).toEqual(["Taken", ""]);
    rerender(ui(false));
    rerender(ui(true));
    expect(shown()).toEqual(NONE);
    await submit();
    expect(shown()).toEqual(["Taken", ""]);
  });

  it("a Dialog.Form in a popup that is opened again", async () => {
    function Rename() {
      const [state, dispatch] = useActionState(
        async (): Promise<Result> => ({ errors: { title: "Taken" } }),
        {},
      );
      return (
        <Dialog.Root defaultOpen={false}>
          <Dialog.Trigger>Rename</Dialog.Trigger>
          <Dialog.Popup aria-label="Rename">
            <Dialog.Form action={dispatch} render={<Form.Root errors={state.errors} />}>
              <Parts />
            </Dialog.Form>
            <Dialog.Close>Cancel</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      );
    }
    render(<Rename />);
    await submit("Rename");
    await submit();
    expect(shown()).toEqual(["Taken", ""]);
    await submit("Cancel");
    // The popup is unmounted once its exit has ended, some tasks later.
    await waitFor(() => expect(screen.queryByTestId("control")).toBeNull());
    await submit("Rename");
    expect(shown()).toEqual(NONE);
    await submit();
    expect(shown()).toEqual(["Taken", ""]);
    expect(input()).toHaveFocus();
  });
});

describe("not affected", () => {
  it("errors that do not come from a submission show at every mount", () => {
    const errors = { title: "Taken" };
    const ui = (visible: boolean) =>
      visible && (
        <Form.Root action={() => {}} errors={errors} error="Server down">
          <Parts />
        </Form.Root>
      );
    const { rerender } = render(ui(true));
    expect(shown()).toEqual(["Taken", "Server down"]);
    rerender(ui(false));
    rerender(ui(true));
    expect(shown()).toEqual(["Taken", "Server down"]);
  });

  it("a result that arrives after the Form was unmounted: nobody has seen it", async () => {
    const work = deferred<Result>();
    const run = () => work.promise;
    const { rerender } = render(<Page run={run} />);
    await submit();
    rerender(<Page run={run} visible={false} />);
    await act(async () => work.resolve({ errors: { title: "Taken" } }));
    rerender(<Page run={run} />);
    expect(shown()).toEqual(["Taken", ""]);
  });

  it("errors loaded with the page, and a Form unmounted while its first submission is pending", async () => {
    const work = deferred<Result>();
    const run = () => work.promise;
    const initial: Result = { error: "Server down" };
    const { rerender } = render(<Page run={run} initial={initial} />);
    await submit();
    rerender(<Page run={run} initial={initial} visible={false} />);
    rerender(<Page run={run} initial={initial} />);
    expect(shown()).toEqual(["", "Server down"]);
    await act(async () => work.resolve({}));
    expect(shown()).toEqual(NONE);
  });

  it("a Form next to one that <Activity> hides, which is not unmounted", async () => {
    function Owner({ hidden }: { hidden: boolean }) {
      const [state, dispatch] = useActionState(
        async (): Promise<Result> => ({ errors: { title: "Taken" } }),
        {},
      );
      return (
        <>
          <Activity mode={hidden ? "hidden" : "visible"}>
            <Form.Root action={dispatch} errors={state.errors}>
              <Form.Submit>Save</Form.Submit>
            </Form.Root>
          </Activity>
          {hidden && (
            <Form.Root action={dispatch} errors={state.errors}>
              <Parts />
            </Form.Root>
          )}
        </>
      );
    }
    const { rerender } = render(<Owner hidden={false} />);
    await submit();
    rerender(<Owner hidden />);
    expect(shown()).toEqual(["Taken", ""]);
  });

  it("a Form that <Activity> hides keeps its errors", async () => {
    const run = () => ({ errors: { title: "Taken" } });
    const ui = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Page run={run} />
      </Activity>
    );
    const { rerender } = render(ui("visible"));
    await submit();
    rerender(ui("hidden"));
    rerender(ui("visible"));
    expect(shown()).toEqual(["Taken", ""]);
  });

  it("errors that a server render shows are shown at hydration", async () => {
    const console = silenceErrors();
    const initial: Result = { errors: { title: "Taken" }, error: "Server down" };
    let before: string[] = [];
    await hydrateFromServer(<Page run={() => ({})} initial={initial} />, {
      mutate: () => {
        before = shown();
      },
    });
    expect(before).toEqual(["Taken", "Server down"]);
    expect(shown()).toEqual(before);
    expect(console).not.toHaveBeenCalled();
  });
});
