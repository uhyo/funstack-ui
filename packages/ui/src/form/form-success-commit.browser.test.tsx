// A success that still has a reset or a dialog's close to do is over at React's commit, and both are
// decided there (#345, design/components/field-form.md 3.2): with what the submission brought on
// screen, also while another action is pending.
import { render, screen } from "@testing-library/react";
import { startTransition, useActionState, useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { leaveActEnvironment, onCleanup, quietPeriod } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { sequencedDeferreds } from "../__tests__/helpers.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { Slider } from "../slider/index.js";
import { Form } from "./index.js";
import type { FormErrors, FormRootProps } from "./index.js";

beforeEach(() => void leaveActEnvironment());

const byId = (id: string) => screen.queryByTestId(id)!;
const input = () => byId("a") as HTMLInputElement;
const pending = () => byId("form").hasAttribute("data-pending");

/** What the user sees in each frame, without repeats. */
function watchFrames(read: () => string): string[] {
  const frames: string[] = [];
  let id = 0;
  const look = () => {
    const now = read();
    if (frames.at(-1) !== now) frames.push(now);
    id = requestAnimationFrame(look);
  };
  look();
  onCleanup(() => cancelAnimationFrame(id));
  return frames;
}

/** What is announced: for an error, only if its field has the focus already. */
function spyOnNotify(): string[] {
  const spoken: string[] = [];
  const proto = Element.prototype as { ariaNotify?: (text: string) => void };
  const original = Object.getOwnPropertyDescriptor(proto, "ariaNotify");
  Object.defineProperty(proto, "ariaNotify", {
    configurable: true,
    value: (text: string) => void spoken.push(text),
  });
  onCleanup(() => {
    if (original === undefined) delete proto.ariaNotify;
    else Object.defineProperty(proto, "ariaNotify", original);
  });
  return spoken;
}

function TitleForm({ defaultValue, ...props }: FormRootProps & { defaultValue?: string }) {
  return (
    <Form.Root data-testid="form" {...props}>
      <Field.Root name="a">
        <Field.Control data-testid="a" autoComplete="off" defaultValue={defaultValue} />
        <Field.Error data-testid="error" />
      </Field.Root>
      <Form.Submit data-testid="submit">Save</Form.Submit>
    </Form.Root>
  );
}

describe.each(["none", "pending"])("another save: %s", (save) => {
  let sent: string[];
  let requests: ReturnType<typeof sequencedDeferreds<void>>;
  let other: ReturnType<typeof sequencedDeferreds<void>>;
  beforeEach(() => {
    sent = [];
    requests = sequencedDeferreds<void>(3);
    other = sequencedDeferreds<void>(1);
  });
  const send = (data: FormData): Promise<unknown> => {
    sent.push(String(data.get("a")));
    return requests.next();
  };

  async function show(ui: ReactNode): Promise<void> {
    render(
      <>
        <Button data-testid="other" action={() => other.next()}>
          Other
        </Button>
        {ui}
      </>,
    );
    onCleanup(() => {
      for (const run of [...requests, ...other]) run.resolve();
    });
    if (save === "pending") (byId("other") as HTMLButtonElement).click();
  }
  const submit = async (text: string) => {
    await user.clear(input());
    await user.type(input(), text);
    await user.click(byId("submit"));
    await expect.poll(() => sent.length).toBe(1);
  };
  /** The action has settled. While the other save is pending, a second Save does nothing. */
  const settle = async () => {
    requests[0]!.resolve();
    if (save === "none") return;
    await quietPeriod(80, "React holds the commit");
    expect(pending()).toBe(true);
    await user.click(byId("submit"));
    expect(sent).toHaveLength(1);
    other[0]!.resolve();
  };

  it("a settings form resets to the saved value, and never shows the old one", async () => {
    function App() {
      const [saved, setSaved] = useState("old");
      return (
        <TitleForm
          defaultValue={saved}
          action={async (data) => {
            await send(data);
            startTransition(() => setSaved(String(data.get("a"))));
          }}
        />
      );
    }
    await show(<App />);
    await submit("new");
    const frames = watchFrames(() => input().value);
    await settle();
    await expect.poll(pending).toBe(false);
    await quietPeriod(50, "more frames");
    expect(frames).toEqual(["new"]);
    byId("form").querySelector("input")!.form!.reset();
    expect(input().value).toBe("new");
  });

  it("a composer is empty when its message is on screen, and sends it once", async () => {
    function App() {
      const [messages, setMessages] = useState<string[]>([]);
      return (
        <>
          <p data-testid="log">{messages.join()}</p>
          <TitleForm
            action={async (data) => {
              await send(data);
              startTransition(() => setMessages((prev) => [...prev, String(data.get("a"))]));
            }}
          />
        </>
      );
    }
    await show(<App />);
    await submit("hello");
    const frames = watchFrames(
      () => `${byId("log").textContent}|${input().value}|${pending() ? "pending" : "live"}`,
    );
    await settle();
    await expect.poll(() => input().value).toBe("");
    await quietPeriod(50, "more frames");
    // The reset is in an effect of that commit: a frame can come between the two.
    expect(frames.filter((frame) => frame !== "hello|hello|live")).toEqual([
      "|hello|pending",
      "hello||live",
    ]);
    expect(sent).toEqual(["hello"]);
  });

  it("text typed while the message is sent stays, and the next Send sends it (#363)", async () => {
    await show(<TitleForm action={send} />);
    await submit("hello");
    await user.type(input(), " world");
    const frames = watchFrames(() => input().value);
    requests[0]!.resolve();
    if (save === "pending") other[0]!.resolve();
    await expect.poll(pending).toBe(false);
    await quietPeriod(50, "a reset");
    expect(frames).toEqual(["hello world"]);
    await user.click(byId("submit"));
    requests[1]!.resolve();
    await expect.poll(() => input().value).toBe("");
    expect(sent).toEqual(["hello", "hello world"]);
  });

  it.each([true, false])(
    "a submit in the milliseconds after the pending ends; edited: %s (#369)",
    async (edits) => {
      await show(
        <TitleForm
          action={async (data) => {
            await send(data);
            return sent.length > 1 ? { errors: { a: "Taken" } } : undefined;
          }}
        />,
      );
      await submit("hello");
      if (edits) await user.type(input(), "!");
      const form = byId("form") as HTMLFormElement;
      const observer = new MutationObserver(() => {
        if (pending()) return;
        observer.disconnect();
        // Where React has run the effects already, the form is reset: no gap.
        if (input().value !== "") form.requestSubmit();
      });
      observer.observe(form, { attributeFilter: ["data-pending"] });
      onCleanup(() => observer.disconnect());
      requests[0]!.resolve();
      if (save === "pending") other[0]!.resolve();
      if (edits) {
        await expect.poll(() => sent).toEqual(["hello", "hello!"]);
        requests[1]!.resolve();
        await expect.poll(() => byId("error").textContent).toBe("Taken");
        expect(input().value).toBe("hello!");
      } else {
        await expect.poll(() => input().value).toBe("");
        await quietPeriod(50, "a second submission");
        expect(sent).toEqual(["hello"]);
      }
    },
  );

  it("a Slider dragged while the form is saved keeps its value, with and without a name", async () => {
    for (const name of ["volume", undefined]) {
      requests = sequencedDeferreds<void>(3);
      let resets = 0;
      const view = render(
        <Form.Root data-testid="form" onReset={() => resets++} action={() => requests.next()}>
          <Slider.Root defaultValue={0} {...(name && { name })}>
            <Slider.Track data-testid="track" style={{ width: 200, height: 20 }}>
              <Slider.Thumb aria-label="Volume" />
            </Slider.Track>
          </Slider.Root>
          <Form.Submit data-testid="submit">Save</Form.Submit>
        </Form.Root>,
      );
      await user.click(byId("submit"));
      await expect.poll(pending).toBe(true);
      await user.click(byId("track"));
      const volume = () => screen.getByLabelText<HTMLInputElement>("Volume").value;
      await expect.poll(volume).not.toBe("0");
      requests[0]!.resolve();
      await expect.poll(pending).toBe(false);
      await quietPeriod(50, "a reset");
      expect([resets, volume() === "0"]).toEqual([0, false]);
      view.unmount();
    }
  });

  it("a create dialog closes once, with the new row on screen", async () => {
    function App() {
      const [rows, setRows] = useState<string[]>([]);
      return (
        <>
          <p data-testid="log">{rows.join()}</p>
          <Dialog.Root defaultOpen>
            <Dialog.Popup data-testid="popup" keepMounted aria-label="New">
              <Dialog.Form
                data-testid="form"
                action={async (data) => {
                  await send(data);
                  startTransition(() => setRows((prev) => [...prev, String(data.get("a"))]));
                }}
              >
                <input data-testid="a" name="a" autoComplete="off" />
                <Form.Submit data-testid="submit">Create</Form.Submit>
              </Dialog.Form>
            </Dialog.Popup>
          </Dialog.Root>
        </>
      );
    }
    await show(<App />);
    const isOpen = () => (byId("popup") as HTMLDialogElement).open;
    await expect.poll(isOpen).toBe(true);
    await submit("row");
    const frames = watchFrames(() => `${byId("log").textContent}|${isOpen() ? "open" : "closed"}`);
    await settle();
    await expect.poll(isOpen).toBe(false);
    await quietPeriod(50, "more frames");
    expect(frames.filter((frame) => frame !== "row|open")).toEqual(["|open", "row|closed"]);
    expect([sent, input().value]).toEqual([["row"], ""]);
  });

  it("a kept-mounted dialog, edited and closed by Escape meanwhile, opens empty (#363)", async () => {
    await show(
      <Dialog.Root defaultOpen>
        <Dialog.Trigger data-testid="open">New</Dialog.Trigger>
        <Dialog.Popup data-testid="popup" keepMounted aria-label="New">
          <Dialog.Form data-testid="form" action={send}>
            <input data-testid="a" name="a" autoComplete="off" />
            <Form.Submit data-testid="submit">Create</Form.Submit>
          </Dialog.Form>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    const isOpen = () => (byId("popup") as HTMLDialogElement).open;
    await expect.poll(isOpen).toBe(true);
    await submit("helo");
    await user.type(input(), "!");
    await user.keyboard("{Escape}");
    await expect.poll(isOpen).toBe(false);
    requests[0]!.resolve();
    if (save === "pending") other[0]!.resolve();
    await expect.poll(pending).toBe(false); // opened before, it would show the edited form
    await user.click(byId("open"));
    await expect.poll(isOpen).toBe(true);
    await expect.poll(() => input().value).toBe("");
    expect(pending()).toBe(false);
  });

  // With `transition` the content is hidden in the commit that closes, before the `close` event.
  it.each([undefined, "none"])(
    "the same if the app closes it; transition: %s (#363)",
    async (transition) => {
      let setOpen!: (open: boolean) => void;
      function App() {
        const [open, set] = useState(true);
        setOpen = set;
        return (
          <Dialog.Root open={open} openChangeAction={() => {}}>
            <Dialog.Popup data-testid="popup" transition={transition} keepMounted aria-label="New">
              <Dialog.Form data-testid="form" action={send} closeOnSettle={false}>
                <input data-testid="a" name="a" autoComplete="off" />
                <Form.Submit data-testid="submit">Create</Form.Submit>
              </Dialog.Form>
            </Dialog.Popup>
          </Dialog.Root>
        );
      }
      await show(<App />);
      const isOpen = () => (byId("popup") as HTMLDialogElement).open;
      await expect.poll(isOpen).toBe(true);
      await submit("helo");
      await user.type(input(), "!");
      setOpen(false);
      await expect.poll(isOpen).toBe(false);
      requests[0]!.resolve();
      if (save === "pending") other[0]!.resolve();
      await expect.poll(pending).toBe(false); // opened before, it would show the edited form
      setOpen(true);
      await expect.poll(isOpen).toBe(true);
      await expect.poll(() => input().value).toBe("");
    },
  );

  it("a dialog's form with autoReset={false}: pending until it closes", async () => {
    await show(
      <Dialog.Root defaultOpen>
        <Dialog.Popup data-testid="popup" keepMounted aria-label="New">
          <Dialog.Form data-testid="form" action={send} render={<Form.Root autoReset={false} />}>
            <input data-testid="a" name="a" autoComplete="off" />
            <Form.Submit data-testid="submit">Create</Form.Submit>
          </Dialog.Form>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    const isOpen = () => (byId("popup") as HTMLDialogElement).open;
    await expect.poll(isOpen).toBe(true);
    await submit("row");
    await settle();
    await expect.poll(isOpen).toBe(false);
    expect([sent, input().value]).toEqual([["row"], "row"]);
  });

  it("a composer that resets itself is empty as soon as its action has settled", async () => {
    await show(
      <TitleForm
        autoReset={false}
        action={async (data) => {
          await send(data);
          (byId("form") as HTMLFormElement).reset();
        }}
      />,
    );
    await submit("hello");
    requests[0]!.resolve();
    await expect.poll(() => [pending(), input().value]).toEqual([false, ""]);
  });

  it.runIf(save === "pending")(
    "while a success waits, the errors of the next submission show, and its commit keeps them",
    async () => {
      let errors: FormErrors | undefined;
      await show(
        <TitleForm
          action={async (data) => {
            await send(data);
            return { errors };
          }}
        />,
      );
      await submit("x");
      requests[0]!.resolve();
      await quietPeriod(50, "React holds the commit");
      errors = { a: "Taken" };
      await user.type(input(), "y");
      await user.click(byId("submit"));
      await expect.poll(() => sent).toEqual(["x", "xy"]);
      requests[1]!.resolve();
      await expect.poll(pending).toBe(false);
      await expect.poll(() => document.activeElement).toBe(input());
      const frames = watchFrames(() => `${byId("error")?.textContent}|${input().value}`);
      other[0]!.resolve();
      await quietPeriod(80, "the commit of the success");
      expect(frames).toEqual(["Taken|xy"]);
    },
  );

  // `errors` is there only when there are some, so at the settle the form does not know of them.
  const spread = (errors: FormErrors | undefined) => (errors === undefined ? {} : { errors });
  it.each([true, false])("errors passed only once there are some; autoReset: %s", async (reset) => {
    function App() {
      const [errors, setErrors] = useState<FormErrors>();
      return (
        <TitleForm
          autoReset={reset}
          action={async (data) => {
            await send(data);
            startTransition(() => setErrors({ a: "Taken" }));
          }}
          {...spread(errors)}
        />
      );
    }
    await show(<App />);
    await submit("one");
    const focused: string[] = [];
    const spoken = spyOnNotify();
    input().addEventListener("focus", () => focused.push("a"));
    const frames = watchFrames(() => input().value);
    if (reset) await settle();
    else {
      requests[0]!.resolve();
      await expect.poll(pending).toBe(false);
      if (save === "pending") {
        expect(byId("error")).toBeNull();
        other[0]!.resolve();
      }
    }
    await expect.poll(() => byId("error")?.textContent).toBe("Taken");
    await expect.poll(() => document.activeElement).toBe(input());
    await quietPeriod(50, "more frames");
    expect([pending(), frames, focused]).toEqual([false, ["one"], ["a"]]);
    expect(spoken).toEqual([]); // the focus reads it
  });

  // The app's check fires `invalid` while the settle moves the focus (#353).
  it.each(["returned", "by props at the commit"])(
    "a form that is checked in onBlur, errors %s: one focus, and nothing is spoken",
    async (way) => {
      function App() {
        const [errors, setErrors] = useState<FormErrors>();
        return (
          <TitleForm
            autoReset={false}
            onBlur={(event) => void event.currentTarget.checkValidity()}
            action={async (data) => {
              await send(data);
              if (way === "returned") return { errors: { a: "Taken" } };
              startTransition(() => setErrors({ a: "Taken" }));
              return undefined;
            }}
            {...spread(errors)}
          />
        );
      }
      await show(<App />);
      await submit("one");
      const focused: string[] = [];
      input().addEventListener("focus", () => focused.push("a"));
      const spoken = spyOnNotify();
      const invalid: string[] = [];
      input().addEventListener("invalid", () => invalid.push("a"));
      requests[0]!.resolve();
      if (way !== "returned") other[0]!.resolve();
      await expect.poll(() => byId("error")?.textContent).toBe("Taken");
      await quietPeriod(100, "the message is spoken");
      expect(invalid).toEqual(["a"]);
      expect([focused, spoken, document.activeElement]).toEqual([["a"], [], input()]);
    },
  );

  it("an async action that only calls a dispatch of `useActionState`", async () => {
    function App() {
      const [errors, dispatch] = useActionState(
        async (_: FormErrors | undefined, data: FormData): Promise<FormErrors | undefined> => {
          await send(data);
          return { a: "Taken" };
        },
        undefined,
      );
      return <TitleForm action={async (data) => dispatch(data)} {...spread(errors)} />;
    }
    await show(<App />);
    await submit("one");
    const frames = watchFrames(() => input().value);
    await quietPeriod(50, "the dispatch is not over");
    expect(pending()).toBe(true);
    await settle();
    await expect.poll(() => byId("error")?.textContent).toBe("Taken");
    expect([pending(), frames, document.activeElement]).toEqual([false, ["one"], input()]);
  });

  it("autoReset={false} outside a dialog: over at the settle", async () => {
    await show(<TitleForm autoReset={false} action={send} />);
    await submit("one");
    requests[0]!.resolve();
    await expect.poll(pending).toBe(false);
    await user.click(byId("submit"));
    await expect.poll(() => sent).toEqual(["one", "one"]);
    expect(input().value).toBe("one");
  });
});
