// What a form around a Tabs posts from its hidden panels (tabs.md 5.9): what the page showed at the
// press, in the task of the press. Real scheduling: `act` would hide a late render.
import { render, screen } from "@testing-library/react";
import { Component, useActionState, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaveActEnvironment, sleep } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { onCleanup } from "../__tests__/cleanups.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { Tabs } from "./index.js";

beforeEach(() => leaveActEnvironment());

type Post = Record<string, string>;
let posts: Post[] = [];
beforeEach(() => void (posts = []));
const post = (data: FormData) => void posts.push(Object.fromEntries(data) as Post);

const byId = <E extends HTMLElement = HTMLInputElement>(id: string) =>
  document.querySelector<E>(`[data-testid="${id}"]`)!;
const tab = (name: string) => screen.getByRole("tab", { name });
const selected = (name: string) => tab(name).getAttribute("aria-selected") === "true";
const form = () => document.querySelector("form")!;
const save = <button type="submit">Save</button>;
const pressSave = () => screen.getByRole("button", { name: "Save" }).click();

const block = (ms: number) => {
  const end = performance.now() + ms;
  while (performance.now() < end);
};
function Slow({ ms }: { ms: number }) {
  block(ms);
  return null;
}

function Sections({
  a,
  children,
}: {
  a: ReactNode;
  children?: ReactNode | ((pending: boolean) => ReactNode);
}) {
  return (
    <Tabs.Root defaultValue="B" data-testid="root">
      {({ pending }) => (
        <>
          <Tabs.List aria-label="t">
            <Tabs.Tab value="A">A</Tabs.Tab>
            <Tabs.Tab value="B">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="A">{a}</Tabs.Panel>
          <Tabs.Panel value="B">
            <input name="b" data-testid="b" defaultValue="b" />
            {typeof children === "function" ? children(pending) : children}
          </Tabs.Panel>
        </>
      )}
    </Tabs.Root>
  );
}
function Native({ children }: { children: ReactNode }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        post(new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter));
      }}
    >
      {children}
    </form>
  );
}
/** Tab A was visited, and tab B is on screen again. */
async function visit() {
  await user.click(tab("A"));
  await expect.poll(() => byId("a")?.checkVisibility()).toBe(true);
  await user.click(tab("B"));
  await expect.poll(() => byId("a").checkVisibility()).toBe(false);
  expect(selected("B")).toBe(true);
}
const a = <input name="a" data-testid="a" defaultValue="a" />;

describe("what `pending` disables is posted: the data is read before it is set", () => {
  // The action ends later, so that `pending` is seen.
  const action = async (data: FormData) => {
    post(data);
    await sleep(50);
  };
  const press = async (expected: Post) => {
    await visit();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await expect.poll(() => posts).toEqual([expected]);
  };

  it("a <fieldset disabled={pending}> in a Form.Root", async () => {
    render(
      <Form.Root action={action} autoReset={false}>
        {({ pending }) => (
          <fieldset disabled={pending}>
            <Sections a={a} />
            {save}
          </fieldset>
        )}
      </Form.Root>,
    );
    await press({ a: "a", b: "b" });
  });

  it("a named submit button", async () => {
    render(
      <Form.Root action={action} autoReset={false}>
        {({ pending }) => (
          <>
            <Sections a={a} />
            <button name="intent" value="publish" disabled={pending}>
              Save
            </button>
          </>
        )}
      </Form.Root>,
    );
    await press({ a: "a", b: "b", intent: "publish" });
  });

  it("a Field.Control in the hidden panel", async () => {
    render(
      <Form.Root action={action} autoReset={false}>
        {({ pending }) => (
          <>
            <Sections
              a={
                <Field.Root name="a">
                  <Field.Control data-testid="a" defaultValue="a" disabled={pending} />
                </Field.Root>
              }
            />
            {save}
          </>
        )}
      </Form.Root>,
    );
    await press({ a: "a", b: "b" });
  });

  it("the pending state of the Tabs, which a submission does not set", async () => {
    const seen = vi.fn();
    render(
      <Native>
        <Sections a={a}>
          {(pending) => {
            seen(pending);
            return (
              <fieldset disabled={pending}>
                <input name="c" defaultValue="c" />
                {save}
              </fieldset>
            );
          }}
        </Sections>
      </Native>,
    );
    await visit();
    seen.mockClear();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await expect.poll(() => posts).toEqual([{ a: "a", b: "b", c: "c" }]);
    expect(seen).not.toHaveBeenCalledWith(true);
  });

  it("the pending state of useActionState", async () => {
    function Own() {
      const [, formAction, pending] = useActionState(async (_: null, data: FormData) => {
        await action(data);
        return null;
      }, null);
      return (
        <form action={formAction}>
          <fieldset disabled={pending}>
            <Sections a={a} />
            {save}
          </fieldset>
        </form>
      );
    }
    render(<Own />);
    await press({ a: "a", b: "b" });
  });
});

/** A page for record `id`, with a hidden panel that takes `ms` to render. */
let setId: (id: number) => void;
let setOpen: (open: boolean) => void;
function Page({ ms = 0, next = false }: { ms?: number; next?: boolean }) {
  const [id, writeId] = useState(1);
  const [open, writeOpen] = useState(true);
  setId = writeId;
  setOpen = writeOpen;
  if (!open) return <p>closed</p>;
  return (
    <Native>
      <input name="id" value={id} readOnly />
      <Sections
        a={
          <>
            <input name="a" data-testid="a" value={`a${id}`} readOnly />
            <Slow ms={ms} />
          </>
        }
      />
      {save}
      {next && (
        <button type="button" onClick={() => setId(id + 1)}>
          Next
        </button>
      )}
    </Native>
  );
}
const record = (id: number) => ({ id: `${id}`, a: `a${id}`, b: "b" });

it("a page that updates all the time does not keep a Save from being sent", async () => {
  function Clock() {
    const [ticks, tick] = useState(0);
    useEffect(() => {
      const timer = setInterval(() => tick((n) => n + 1), 30);
      return () => clearInterval(timer);
    }, []);
    return <p>{ticks}</p>;
  }
  render(
    <>
      <Clock />
      <Page ms={40} />
    </>,
  );
  await visit();
  setId(2);
  await expect.poll(() => document.querySelector<HTMLInputElement>("[name=id]")!.value).toBe("2");
  pressSave();
  // In the press.
  expect(posts).toEqual([record(2)]);
});

describe("the page changes right after the submission: what it showed is posted, once", () => {
  it("it closes", async () => {
    render(<Page />);
    await visit();
    form().requestSubmit();
    setOpen(false);
    await expect.poll(() => document.querySelector("form")).toBeNull();
    await sleep(100);
    expect(posts).toEqual([record(1)]);
  });

  it("it shows another record", async () => {
    render(<Page />);
    await visit();
    form().requestSubmit();
    setId(2);
    await expect.poll(() => byId("a").value).toBe("a2");
    await sleep(100);
    expect(posts).toEqual([record(1)]);
  });

  it("Next is pressed, and Save again", async () => {
    render(<Page ms={40} next />);
    await visit();
    const next = screen.getByRole("button", { name: "Next" });
    pressSave();
    next.click();
    await expect.poll(() => document.querySelector<HTMLInputElement>("[name=id]")!.value).toBe("2");
    pressSave();
    next.click();
    await sleep(200);
    expect(posts).toEqual([record(1), record(2)]);
  });
});

describe("a hidden panel throws for the next record", () => {
  class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    override state = { failed: false };
    static getDerivedStateFromError = () => ({ failed: true });
    override render() {
      return this.state.failed ? <p data-testid="failed">failed</p> : this.props.children;
    }
  }
  function Throws({ id }: { id: number }) {
    if (id === 2) throw new Error("no such record");
    return a;
  }
  function Records({ inside }: { inside: boolean }) {
    const [id, writeId] = useState(1);
    setId = writeId;
    const content = <Throws id={id} />;
    return (
      <Native>
        <Sections a={inside ? <Boundary>{content}</Boundary> : content} />
        {save}
      </Native>
    );
  }
  beforeEach(() => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    onCleanup(() => error.mockRestore());
  });

  it("with a boundary in the panel: the rest is posted", async () => {
    render(<Records inside />);
    await visit();
    setId(2);
    await expect.poll(() => byId("failed")).not.toBeNull();
    expect(byId("failed").checkVisibility()).toBe(false);
    pressSave();
    expect(posts).toEqual([{ b: "b" }]);
  });

  it("with one around the page: that one shows, as for content on screen", async () => {
    render(
      <Boundary>
        <Records inside={false} />
      </Boundary>,
    );
    await visit();
    setId(2);
    await expect.poll(() => byId("failed")?.checkVisibility()).toBe(true);
    expect(document.querySelector("form")).toBeNull();
  });
});
