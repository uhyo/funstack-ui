// Form rows that need a real engine (design/components/field-form.md 13.2, "Submit plugin"):
// the `action` attribute rendered **and** the Form's `onSubmit` cancelling the submission, with
// real clicks, so react-dom's submit plugin takes the "defaultPrevented + transition requested"
// branch: the action runs once (the Form's call), `useFormStatus` is pending with `data` in a
// child and through a portal, and no automatic reset follows a result with errors.
import { act, render, screen } from "@testing-library/react";
import { Suspense, startTransition, useActionState, useState } from "react";
import type { ReactNode } from "react";
import { createPortal, useFormStatus } from "react-dom";
import { describe, expect, it, vi } from "vitest";
import { getAXNodes } from "../__tests__/ax-tree.js";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment, onCleanup, sleep } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { browserName, supportsAriaNotify } from "../__tests__/engine.js";
import {
  deferred,
  expectNotPending,
  expectPending,
  flushTasks,
  hydrateFromServer,
} from "../__tests__/helpers.js";
import type { Deferred } from "../__tests__/helpers.js";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Field } from "../field/index.js";
import { RadioGroup } from "../radio-group/index.js";
import { Switch } from "../switch/index.js";
import { Form } from "./index.js";
import type { FormErrors } from "./index.js";

interface Status {
  readonly where: string;
  readonly pending: boolean;
  readonly email: unknown;
}

function StatusProbe({ where, seen }: { where: string; seen: Status[] }) {
  const status = useFormStatus();
  seen.push({ where, pending: status.pending, email: status.data?.get("email") ?? null });
  return null;
}

function Fields({ seen }: { seen: Status[] }) {
  return (
    <>
      <Field.Root name="email" required data-testid="root">
        <Field.Label>Email</Field.Label>
        <Field.Control data-testid="email" />
        <Field.Error data-testid="error" />
      </Field.Root>
      <StatusProbe where="child" seen={seen} />
      {createPortal(<StatusProbe where="portal" seen={seen} />, document.body)}
      <Form.Submit>Save</Form.Submit>
    </>
  );
}

interface Result {
  readonly errors?: FormErrors;
}

function ActionStateForm({
  run,
  seen,
}: {
  run: (formData: FormData) => Promise<Result>;
  seen: Status[];
}) {
  const [state, formAction] = useActionState((_: Result, formData: FormData) => run(formData), {});
  return (
    <Form.Root action={formAction} errors={state.errors} data-testid="form">
      <Fields seen={seen} />
    </Form.Root>
  );
}

/**
 * A plain async action; a result with `errors` is put into state after the `await` (inside
 * `startTransition`, the post-await rule), so it lands in the settle commit.
 */
function PlainForm({
  action,
  seen,
  children,
}: {
  action: (formData: FormData) => unknown;
  seen: Status[];
  children?: ReactNode;
}) {
  const [errors, setErrors] = useState<FormErrors | undefined>(undefined);
  const run = async (formData: FormData) => {
    const result = (await action(formData)) as Result | undefined;
    startTransition(() => setErrors(result?.errors));
  };
  return (
    <Form.Root action={run} errors={errors} data-testid="form">
      <Fields seen={seen} />
      {children}
    </Form.Root>
  );
}

const email = () => screen.getByTestId("email") as HTMLInputElement;
const submit = () => screen.getByRole("button", { name: "Save" });

describe.each(["useActionState dispatch", "plain async function"] as const)(
  "Form: the submit plugin (%s)",
  (kind) => {
    function setup(): { calls: { formData: FormData; d: Deferred<Result> }[]; seen: Status[] } {
      const calls: { formData: FormData; d: Deferred<Result> }[] = [];
      const seen: Status[] = [];
      const run = (formData: FormData) => {
        const d = deferred<Result>();
        calls.push({ formData, d });
        return d.promise;
      };
      if (kind === "useActionState dispatch") render(<ActionStateForm run={run} seen={seen} />);
      else render(<PlainForm action={run} seen={seen} />);
      return { calls, seen };
    }

    it("runs the action once; useFormStatus is pending with data in a child and a portal", async () => {
      const { calls, seen } = setup();
      await user.type(email(), "a@b.c");
      await user.click(submit());
      await flushTasks();
      expect(calls).toHaveLength(1);
      expect(calls[0]!.formData.get("email")).toBe("a@b.c");
      expectPending(screen.getByTestId("form"));
      expectPending(submit());
      expectPending(screen.getByTestId("root"));
      const pending = seen.filter((s) => s.pending);
      expect(pending.map((s) => s.where)).toEqual(expect.arrayContaining(["child", "portal"]));
      expect(pending.every((s) => s.email === "a@b.c")).toBe(true);
      await act(async () => calls[0]!.d.resolve({}));
      await flushTasks();
      expect(calls).toHaveLength(1);
      expectNotPending(screen.getByTestId("form"));
    });

    it("no automatic reset after a result with errors (value and :user-invalid stay)", async () => {
      const { calls } = setup();
      await user.type(email(), "a@b.c");
      await user.click(submit());
      await act(async () => calls[0]!.d.resolve({ errors: { email: "Already registered" } }));
      await flushTasks();
      expect(email().value).toBe("a@b.c");
      expect(email().matches(":user-invalid")).toBe(true);
      expect(email().validationMessage).toBe("Already registered");
      expect(screen.getByTestId("error")).toHaveTextContent("Already registered");
      expect(document.activeElement).toBe(email());
    });

    it("with no errors and autoReset, the value is cleared", async () => {
      const { calls } = setup();
      await user.type(email(), "a@b.c");
      await user.click(submit());
      expect(email().value).toBe("a@b.c");
      await act(async () => calls[0]!.d.resolve({}));
      await flushTasks();
      expect(email().value).toBe("");
      expect(email().matches(":user-invalid")).toBe(false);
      expect(screen.queryByTestId("error")).toBeNull();
    });
  },
);

describe("Form: editing while the submission is in flight", () => {
  it("real typing during a pending useActionState action: no fallback, the stale error is suppressed", async () => {
    const calls: Deferred<Result>[] = [];
    const run = () => {
      const d = deferred<Result>();
      calls.push(d);
      return d.promise;
    };
    render(
      <Suspense fallback={<p data-testid="fallback" />}>
        <ActionStateForm run={run} seen={[]} />
      </Suspense>,
    );
    await user.type(email(), "a@b.c");
    await user.click(submit());
    await flushTasks();
    expectPending(screen.getByTestId("form"));
    await user.type(email(), "x");
    expect(screen.queryByTestId("fallback")).toBeNull();
    await act(async () => calls[0]!.resolve({ errors: { email: "Already registered" } }));
    await flushTasks();
    expectNotPending(screen.getByTestId("form"));
    expect(screen.queryByTestId("error")).toBeNull();
    expect(email().value).toBe("a@b.cx");
    expect(email().validationMessage).toBe("");
  });
});

describe("Form: a duplicate submission (field-form.md 3.6, #329)", () => {
  function SaveForm({ action }: { action: (formData: FormData) => Promise<void> }) {
    return (
      <Form.Root action={action} autoReset={false} data-testid="form">
        <input aria-label="Title" name="title" />
        <Form.Submit>Save</Form.Submit>
      </Form.Root>
    );
  }
  const save = () => screen.getByRole("button", { name: "Save" });

  it("clicked before hydration: React replays the submission, and a click meanwhile is ignored", async () => {
    const d = deferred();
    const action = vi.fn<(formData: FormData) => Promise<void>>(() => d.promise);
    onCleanup(() => {
      delete (document as Document & { $$reactFormReplay?: unknown }).$$reactFormReplay;
    });
    await hydrateFromServer(<SaveForm action={action} />, {
      flush: () => flushTasks(3),
      mutate: (container) => {
        // The inline script of React's server renderer; `innerHTML` does not run it.
        const inert = container.querySelector("script")!;
        const script = document.createElement("script");
        script.textContent = inert.textContent;
        inert.replaceWith(script);
        container.querySelector("button")!.click();
        script.replaceWith(inert);
      },
    });
    await expect.poll(() => action.mock.calls.length).toBe(1);
    await expect.poll(() => save().hasAttribute("data-pending")).toBe(true);
    await user.click(save());
    await flushTasks(3);
    expect(action).toHaveBeenCalledTimes(1);
    await act(async () => d.resolve());
    await expect.poll(() => save().hasAttribute("data-pending")).toBe(false);
    await user.click(save());
    expect(action).toHaveBeenCalledTimes(2);
  });
});

describe("Form: a form-level error (field-form.md 3.7, #208)", () => {
  function ErrorForm({ run }: { run: () => Promise<{ error?: string }> }) {
    const [state, formAction] = useActionState(run, {});
    return (
      <Form.Root action={formAction} error={state.error} data-testid="form">
        <Form.Error data-testid="form-error" />
        <Field.Root name="title">
          <Field.Label>Title</Field.Label>
          <Field.Control data-testid="title" />
        </Field.Root>
        <Form.Submit>Save</Form.Submit>
      </Form.Root>
    );
  }

  it("a real settle: the message is rendered and announced on the form, focus stays, a retry runs", async () => {
    const run = vi.fn(async () => ({ error: "Could not reach the server." }));
    render(<ErrorForm run={run} />);
    const form = screen.getByTestId("form") as HTMLFormElement;
    // Every supported engine has `ariaNotify` (announce.ts); a Playwright build may lag, and then
    // a stand-in on the form records the call the library makes (it checks for the method at the
    // call), so the assertions below run in every engine.
    const calls: { target: Element; message: string }[] = [];
    type Notifying = { ariaNotify(message: string, options?: object): void };
    if (supportsAriaNotify) {
      const proto = Element.prototype as unknown as Notifying;
      const real = proto.ariaNotify;
      vi.spyOn(proto, "ariaNotify").mockImplementation(function (this: Element, message: string) {
        calls.push({ target: this, message });
        real.call(this, message);
      });
    } else {
      Object.defineProperty(Element.prototype, "ariaNotify", {
        configurable: true,
        value(this: Element, message: string) {
          calls.push({ target: this, message });
        },
      });
      onCleanup(() => {
        delete (Element.prototype as { ariaNotify?: unknown }).ariaNotify;
      });
    }
    await user.type(screen.getByTestId("title"), "Groceries");
    await user.click(submit());
    await flushTasks();
    const part = screen.getByTestId("form-error");
    expect(part).toBeVisible();
    expect(part).toHaveTextContent("Could not reach the server.");
    expect(document.activeElement).toBe(submit());
    expect((screen.getByTestId("title") as HTMLInputElement).value).toBe("Groceries");
    expect(form.checkValidity()).toBe(true);
    expect(calls).toEqual([{ target: form, message: "Could not reach the server." }]);
    // The message is in the accessibility tree (Chromium's, through CDP; the others have no
    // protocol for it here).
    if (browserName === "chromium") {
      const nodes = await getAXNodes();
      const text = nodes.filter(
        (n) => n.ignored !== true && n.name?.value === "Could not reach the server.",
      );
      expect(text.length).toBeGreaterThan(0);
    }

    await user.click(submit());
    await flushTasks();
    expect(run).toHaveBeenCalledTimes(2);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toEqual({ target: form, message: "Could not reach the server." });
    expect(document.activeElement).toBe(submit());
  });
});

describe("Form: invalid submission", () => {
  it("an invalid form never reaches the action; the Field shows the error and focuses", async () => {
    const action = vi.fn();
    render(<PlainForm action={action} seen={[]} />);
    await user.click(submit());
    await flushTasks();
    expect(action).not.toHaveBeenCalled();
    expectNotPending(screen.getByTestId("form"));
    expect(screen.getByTestId("error")).toHaveTextContent(email().validationMessage);
    expect(document.activeElement).toBe(email());
  });
});

describe("Form: a server error blocks only the values it is about (field-form.md 3.4)", () => {
  it("an error blocks the values just sent, until a real edit", async () => {
    const run = vi.fn(async (_data: FormData): Promise<Result> => ({
      errors: { service: "Only Dr. Tanaka" },
    }));
    function App() {
      const [state, action] = useActionState((_: Result, data: FormData) => run(data), {});
      return (
        <Form.Root action={action} errors={state.errors}>
          {["doctor", "service"].map((name) => (
            <Field.Root key={name} name={name}>
              <Field.Label>{name}</Field.Label>
              <Field.Control data-testid={name} />
              <Field.Error data-testid={`${name}-error`} />
            </Field.Root>
          ))}
          <Form.Submit>Save</Form.Submit>
        </Form.Root>
      );
    }
    render(<App />);
    const service = () => screen.getByTestId<HTMLInputElement>("service");
    await user.click(screen.getByTestId("doctor"));
    for (const calls of [1, 2]) {
      // The focus on the error blurs the edited field, whose `change` comes only then.
      await user.keyboard("x{Enter}");
      await expect.poll(() => document.activeElement).toBe(service());
      expect(run).toHaveBeenCalledTimes(calls);
      expect(service().matches(":user-invalid")).toBe(true);
      await user.click(submit());
      await flushTasks();
      expect(run).toHaveBeenCalledTimes(calls);
      expect(document.activeElement).toBe(service());
      await user.click(screen.getByTestId("doctor"));
    }
    await user.keyboard("y");
    expect(service().validity.valid).toBe(true);
    expect(service()).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByTestId("service-error")).toHaveTextContent("Only Dr. Tanaka");
    await user.click(submit());
    await expect.poll(() => run.mock.calls.length).toBe(3);
  });
});

/** Each with a `<label>` "pick"; the box is unchecked. */
const TOGGLES: Record<string, (seen: (value: unknown) => void) => ReactNode> = {
  Checkbox: (seen) => (
    <>
      <Field.Label>pick</Field.Label>
      <Checkbox data-testid="box" checkedChangeAction={seen} />
    </>
  ),
  "Checkbox, controlled": (seen) => (
    <Controlled seen={seen}>
      {(checked, set) => (
        <>
          <Field.Label>pick</Field.Label>
          <Checkbox data-testid="box" checked={checked} checkedChangeAction={set} />
        </>
      )}
    </Controlled>
  ),
  Switch: (seen) => (
    <>
      <Field.Label>pick</Field.Label>
      <Switch data-testid="box" checkedChangeAction={seen} />
    </>
  ),
  CheckboxGroup: (seen) => (
    <CheckboxGroup.Root aria-label="group" valueChangeAction={seen}>
      <label>
        <CheckboxGroup.Item value="a" data-testid="box" /> pick
      </label>
      <CheckboxGroup.Item value="b" aria-label="b" />
    </CheckboxGroup.Root>
  ),
  RadioGroup: (seen) => (
    <RadioGroup.Root aria-label="group" defaultValue="b" valueChangeAction={seen}>
      <label>
        <RadioGroup.Item value="a" data-testid="box" /> pick
      </label>
      <RadioGroup.Item value="b" aria-label="b" />
    </RadioGroup.Root>
  ),
  "native checkbox, controlled": (seen) => (
    <Controlled seen={seen}>
      {(checked, set) => (
        <>
          <Field.Label>pick</Field.Label>
          <Field.Control
            type="checkbox"
            data-testid="box"
            checked={checked}
            onChange={(event) => set((event.currentTarget as HTMLInputElement).checked)}
          />
        </>
      )}
    </Controlled>
  ),
  "native radio, controlled": (seen) => (
    <Controlled seen={seen}>
      {(checked, set) => (
        <>
          <Field.Label>pick</Field.Label>
          <Field.Control
            type="radio"
            data-testid="box"
            checked={checked}
            onChange={(event) => set((event.currentTarget as HTMLInputElement).checked)}
          />
        </>
      )}
    </Controlled>
  ),
};

function Controlled({
  seen,
  children,
}: {
  seen: (value: unknown) => void;
  children: (checked: boolean, set: (next: boolean) => void) => ReactNode;
}) {
  const [checked, setChecked] = useState(false);
  return children(checked, (next) => {
    seen(next);
    setChecked(next);
  });
}

// Raw `userEvent`: the shared `user` runs in `act`, which holds back the render that would come
// between the native toggle and React's listener.
describe("Form: a click on a control with a server error", () => {
  const box = () => screen.getByTestId<HTMLInputElement>("box");
  const ways: Record<string, () => Promise<void>> = {
    "a click on it": () => userEvent.click(box()),
    "a click on its label": () => userEvent.click(screen.getByText("pick")),
    Space: async () => {
      box().focus();
      await userEvent.keyboard(" ");
    },
  };
  const rows = Object.keys(TOGGLES).flatMap((control) =>
    Object.keys(ways).flatMap((way) =>
      (["its own server error", "a `validate` that reads it"] as const).map(
        (error) => [control, way, error] as const,
      ),
    ),
  );

  it.each(rows)("%s, %s, %s: the first one counts", async (control, way, error) => {
    leaveActEnvironment();
    const seen = vi.fn();
    const own = error === "its own server error";
    render(
      <Form.Root action={() => {}} errors={own ? { box: "Refused" } : { other: "Refused" }}>
        <Field.Root name="box" validate={own ? undefined : (value) => `Not "${value}"`}>
          {TOGGLES[control]!(seen)}
          <Field.Error data-testid="box-error" />
        </Field.Root>
        <Field.Root name="other">
          <Field.Control aria-label="other" />
          <Field.Error />
        </Field.Root>
      </Form.Root>,
    );
    await sleep(30);
    await ways[way]!();
    await sleep(80);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(box().checked).toBe(true);
    if (own) expect(screen.queryByTestId("box-error")).toBeNull();
  });
});

describe("Form: Enter without a submit button", () => {
  it("submits after a change with no event, and keeps the text just typed", async () => {
    leaveActEnvironment();
    const run = vi.fn((_data: FormData) => {});
    function App() {
      const [doctor, setDoctor] = useState("Sato");
      const [note, setNote] = useState("");
      const [errors] = useState({ note: "Only Dr. Tanaka" });
      return (
        <>
          <button type="button" onClick={() => setDoctor("Tanaka")}>
            Any doctor
          </button>
          <Form.Root action={run} errors={errors} autoReset={false}>
            <input type="hidden" name="doctor" value={doctor} />
            <Field.Root name="note">
              <Field.Control
                data-testid="note"
                value={note}
                onChange={(event) => setNote((event.currentTarget as HTMLInputElement).value)}
              />
              <Field.Error />
            </Field.Root>
          </Form.Root>
        </>
      );
    }
    render(<App />);
    await sleep(30);
    const note = screen.getByTestId<HTMLInputElement>("note");
    await userEvent.click(note);
    await userEvent.keyboard("{Enter}");
    await sleep(50);
    expect(run).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Any doctor" }));
    await userEvent.click(note);
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => run.mock.calls.length).toBe(1);
    await userEvent.keyboard("abc{Enter}d{Enter}");
    await expect.poll(() => run.mock.lastCall![0].get("note")).toBe("abcd");
    expect(note.value).toBe("abcd");
  });
});
