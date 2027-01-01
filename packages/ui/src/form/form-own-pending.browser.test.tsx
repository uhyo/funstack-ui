// A form is pending for its own submission (#345, design/components/field-form.md 3.2): whose the
// result is decides when a submission is over, with another component's save pending or not.
import { render, screen } from "@testing-library/react";
import { startTransition, useActionState, useLayoutEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { leaveActEnvironment, onCleanup, quietPeriod } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { deferred } from "../__tests__/helpers.js";
import type { Deferred } from "../__tests__/helpers.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Field } from "../field/index.js";
import { Form } from "./index.js";
import type { FormErrors } from "./index.js";

beforeEach(() => void leaveActEnvironment());

/** How the app writes the result. The first two are the Form's own. */
const ways = ["returned", "no result", "urgent", "wrapped", "early", "useActionState"] as const;
type Way = (typeof ways)[number];
const isOwn = (way: Way) => way === "returned" || way === "no result";
/** Over when the action has settled. A success has a reset to do, and is over at React's commit. */
const endsAtSettle = (way: Way, answer: FormErrors | undefined) =>
  isOwn(way) && answer !== undefined;

const kinds = { "Form.Root": null, Dialog, Drawer, AlertDialog } as const;
type Kind = keyof typeof kinds;

const byId = (id: string) => screen.queryByTestId(id)!;
const pendingParts = () =>
  ["form", "submit", "field", "app"].filter((id) => byId(id)?.hasAttribute("data-pending"));

function AppStatus() {
  return <i data-testid="app" data-pending={useFormStatus().pending ? "" : undefined} />;
}

let request: Deferred<FormErrors | undefined>;
let otherSave: Deferred<void>;
let resets: number;

function App({ kind, way }: { kind: Kind; way: Way }) {
  const [errors, setErrors] = useState<FormErrors | undefined>();
  const [state, dispatch] = useActionState(
    () => request.promise,
    undefined as FormErrors | undefined,
  );
  const action = async () => {
    // What it sets before the `await` is the answer of a test that knows it already.
    if (way === "early") setErrors(early);
    const answer = await request.promise;
    if (way === "urgent") setErrors(answer);
    if (way === "wrapped") startTransition(() => setErrors(answer));
    return way === "returned" ? { errors: answer } : undefined;
  };
  const given = isOwn(way) ? {} : { errors: way === "useActionState" ? state : errors };
  const run = way === "useActionState" ? dispatch : action;
  const body = (
    <>
      <Field.Root name="a" data-testid="field">
        {/* With autocomplete, headless Firefox sometimes loses the next `pointerdown` (about 1 in 100). */}
        <Field.Control data-testid="a" autoComplete="off" />
        <Field.Error data-testid="error" />
      </Field.Root>
      <Form.Submit data-testid="submit">Save</Form.Submit>
      <AppStatus />
    </>
  );
  const other = (
    <Button data-testid="other" action={() => otherSave.promise}>
      Other
    </Button>
  );
  const Overlay = kinds[kind];
  const onReset = () => void resets++;
  if (Overlay === null) {
    return (
      <>
        {other}
        <Form.Root data-testid="form" action={run} onReset={onReset} {...given}>
          {body}
        </Form.Root>
      </>
    );
  }
  return (
    <Overlay.Root defaultOpen>
      <Overlay.Popup data-testid="popup" keepMounted aria-label="d">
        {other}
        <Overlay.Form
          data-testid="form"
          action={run}
          onReset={onReset}
          {...(!isOwn(way) && { render: <Form.Root {...given} /> })}
        >
          {body}
        </Overlay.Form>
      </Overlay.Popup>
    </Overlay.Root>
  );
}

it("a result returned with no promise: on screen in the commit that ends the pending", async () => {
  const commits: string[] = [];
  function Commit({ pending }: { pending: boolean }) {
    const error = byId("error") === null ? "no error" : "error";
    useLayoutEffect(() => {
      commits.push(`${pending}, ${byId("error") === null ? "no error" : "error"}`);
    }, [pending, error]);
    return null;
  }
  render(
    <Form.Root action={() => ({ errors: taken })}>
      {({ pending }) => (
        <>
          <Field.Root name="a">
            <Field.Control />
            <Field.Error data-testid="error" />
          </Field.Root>
          <Form.Submit data-testid="submit">Save</Form.Submit>
          <Commit pending={pending} />
        </>
      )}
    </Form.Root>,
  );
  await user.click(byId("submit"));
  await expect.poll(() => byId("error")).not.toBeNull();
  await quietPeriod(50, "more commits");
  expect(commits).not.toContain("true, error");
  expect(commits.at(-1)).toBe("false, error");
});

const taken: FormErrors = { a: "Taken" };
let early: FormErrors | undefined;

describe.each(Object.keys(kinds) as Kind[])("%s", (kind) => {
  const isOpen = () => kind === "Form.Root" || (byId("popup") as HTMLDialogElement).open;

  const cases = ways.flatMap((way) =>
    (way === "no result" ? [undefined] : [taken, undefined]).flatMap((answer) =>
      [false, true].map(
        (other) => [way, answer ? "errors" : "success", other ? "pending" : "none"] as const,
      ),
    ),
  );
  // All of it for the two forms; for the others what goes through the dialog's close.
  const short = kind === "Drawer" || kind === "AlertDialog";
  const rows = short
    ? cases.filter(([way, , save]) => save === "pending" && /ret|no|use/.test(way))
    : cases;
  it.each(rows)("%s, %s; the other save: %s", async (way, outcome, save) => {
    const answer = outcome === "errors" ? taken : undefined;
    request = deferred<FormErrors | undefined>();
    otherSave = deferred();
    onCleanup(() => {
      request.resolve(undefined);
      otherSave.resolve();
    });
    early = answer;
    resets = 0;
    render(<App kind={kind} way={way} />);
    await expect.poll(isOpen).toBe(true);
    if (save === "pending") await user.click(byId("other"));
    await user.type(byId("a"), "x");
    await user.click(byId("submit"));
    await expect.poll(pendingParts).toEqual(["form", "submit", "field", "app"]);
    // Every state the user can see: the parts, the error and the dialog end together.
    const seen = new Set<string>();
    const look = () => {
      const parts = pendingParts().filter((id) => id !== "app");
      seen.add(`${parts.length} pending, ${byId("error") === null ? "no error" : "error"}`);
    };
    const observer = new MutationObserver(look);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true });
    onCleanup(() => observer.disconnect());

    request.resolve(answer);
    if (save === "pending" && !endsAtSettle(way, answer)) {
      await quietPeriod(100, "React holds the result: the form is not over");
      expect(pendingParts()).toEqual(["form", "submit", "field", "app"]);
      expect(byId("error")).toBeNull();
      expect([resets, isOpen()]).toEqual([0, true]);
      otherSave.resolve();
    }
    await expect.poll(() => pendingParts().filter((id) => id !== "app")).toEqual([]);
    if (answer === undefined) {
      await expect.poll(() => resets).toBe(1);
      await expect.poll(isOpen).toBe(kind === "Form.Root");
      expect(byId("error")).toBeNull();
    } else {
      await expect.poll(() => document.activeElement).toBe(byId("a"));
      expect(byId("error").textContent).toBe("Taken");
      expect([resets, isOpen()]).toEqual([0, true]);
      expect((byId("a") as HTMLInputElement).value).toBe("x");
      expect([...seen]).not.toContain("3 pending, error");
      expect([...seen]).not.toContain("0 pending, no error");
    }
    // React's own status ends with the last pending action.
    if (save === "pending" && endsAtSettle(way, answer)) {
      expect(pendingParts()).toEqual(["app"]);
      otherSave.resolve();
    }
    await expect.poll(pendingParts).toEqual([]);
    if (answer !== undefined) expect(resets).toBe(0);
  });
});
