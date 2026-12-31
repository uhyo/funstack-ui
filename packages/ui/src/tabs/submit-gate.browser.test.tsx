// A submission waits for the hidden panels in its form (tabs.md 5.9). Real scheduling: React renders
// hidden content last, which `act` would hide.
import { render, screen } from "@testing-library/react";
import {
  StrictMode,
  Suspense,
  use,
  useActionState,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaveActEnvironment, sleep } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { deferred } from "../__tests__/helpers.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { Tabs } from "./index.js";
import type { TabsPanelProps } from "./index.js";

beforeEach(() => leaveActEnvironment());

type Post = Record<string, string>;
let posts: Post[] = [];
beforeEach(() => void (posts = []));
const post = (data: FormData) => void posts.push(Object.fromEntries(data) as Post);

const byId = <E extends HTMLElement = HTMLInputElement>(id: string) =>
  document.querySelector<E>(`[data-testid="${id}"]`)!;
const tab = (name: string) => screen.getByRole("tab", { name });
const selected = (name: string) => tab(name).getAttribute("aria-selected") === "true";
const press = () => screen.getByRole("button", { name: "Save" }).click();
const posted = (count = 1) => expect.poll(() => posts.length, { timeout: 4000 }).toBe(count);

/** Content that takes `ms` to render, so that a hidden panel is behind for a while. */
function Slow({ ms = 60 }: { ms?: number }) {
  const end = performance.now() + ms;
  while (performance.now() < end);
  return null;
}
const save = <button type="submit">Save</button>;

/** `render` waits for the hidden content; this one does not. */
async function mount(ui: ReactNode) {
  let start!: () => void;
  function Later() {
    const [on, setOn] = useState(false);
    start = () => setOn(true);
    return on && ui;
  }
  const result = render(<Later />);
  // In the microtask after the commit, before React goes on with the hidden content.
  const committed = new Promise<void>((resolve) => {
    const observer = new MutationObserver(() => {
      observer.disconnect();
      resolve();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  start();
  await committed;
  return result;
}

/** Tab B is selected, tab A is kept. */
function Sections({
  a,
  b,
  keepMounted = true,
}: {
  a: ReactNode;
  b?: ReactNode;
  keepMounted?: TabsPanelProps["keepMounted"] | "default";
}) {
  const kept = keepMounted === "default" ? undefined : keepMounted;
  return (
    <Tabs.Root defaultValue="B" data-testid="root">
      <Tabs.List aria-label="t">
        <Tabs.Tab value="A">A</Tabs.Tab>
        <Tabs.Tab value="B">B</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="A" keepMounted={kept}>
        {a}
      </Tabs.Panel>
      <Tabs.Panel value="B" keepMounted={kept}>
        <input name="b" data-testid="b" defaultValue="b" />
        {b}
      </Tabs.Panel>
    </Tabs.Root>
  );
}
type FormKind = "<form onSubmit>" | "<form action>" | "Form.Root" | "useActionState";
function InForm({ kind, children }: { kind: FormKind; children: ReactNode }) {
  const [, action] = useActionState((_: null, data: FormData) => (post(data), null), null);
  if (kind === "Form.Root") {
    return (
      <Form.Root action={post} autoReset={false}>
        {children}
      </Form.Root>
    );
  }
  if (kind === "<form onSubmit>") {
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
  return <form action={kind === "useActionState" ? action : post}>{children}</form>;
}
const kinds: FormKind[] = ["<form onSubmit>", "<form action>", "Form.Root", "useActionState"];

/** The state above the Tabs: which record is edited. */
let show: (id: string) => void;
function Record({
  kind = "<form onSubmit>",
  field = (id: string): ReactNode => <input name="a" value={`a${id}`} readOnly />,
  ...rest
}: {
  kind?: FormKind;
  field?: (id: string) => ReactNode;
  b?: ReactNode;
  keepMounted?: TabsPanelProps["keepMounted"] | "default";
}) {
  const [id, setId] = useState("1");
  show = setId;
  return (
    <InForm kind={kind}>
      <input type="hidden" name="id" value={id} />
      <Sections
        a={
          <>
            {field(id)}
            <Slow />
          </>
        }
        {...rest}
      />
      {save}
    </InForm>
  );
}
const onScreen = (id: string) =>
  expect
    .poll(() => document.querySelector<HTMLInputElement>("[name=id]")!.value, { interval: 1 })
    .toBe(id);
const loaded = () => expect.poll(() => document.querySelector("[name=a]")).not.toBeNull();

describe.each(kinds)("%s", (kind) => {
  it("another record, saved at once: every field is of that record", async () => {
    render(<Record kind={kind} />);
    await loaded();
    show("2");
    await onScreen("2");
    press();
    await posted();
    expect(posts).toEqual([{ id: "2", a: "a2", b: "b" }]);
    await expect.poll(() => document.querySelector("[data-pending]")).toBeNull();
  });

  it("while the user goes on typing, which starts the hidden render again", async () => {
    let type!: (text: string) => void;
    function App() {
      const [text, setText] = useState("");
      type = setText;
      return (
        <InForm kind={kind}>
          <Sections
            a={
              <>
                <input name="a" value={`a${text}`} readOnly />
                <Slow ms={40} />
              </>
            }
            b={<input name="text" value={text} readOnly />}
          />
          {save}
        </InForm>
      );
    }
    render(<App />);
    await loaded();
    let text = "";
    const typing = setInterval(() => type((text += "x")), 50);
    await sleep(180);
    press();
    await sleep(150);
    clearInterval(typing);
    await posted();
    // Both are of one moment.
    expect(posts[0]!["a"]).toBe(`a${posts[0]!["text"]}`);
    expect(posts[0]!["text"]).not.toBe("");
  });

  it("fields of a `keepMounted` panel that is not in the DOM yet", async () => {
    await mount(<Record kind={kind} />);
    expect(document.querySelector("[name=a]")).toBeNull();
    press();
    await posted();
    expect(posts).toEqual([{ id: "1", a: "a1", b: "b" }]);
  });

  it("two presses are one submission", async () => {
    render(<Record kind={kind} />);
    await loaded();
    press();
    press();
    await posted();
    await sleep(200);
    expect(posts).toHaveLength(1);
    // The next one is not swallowed.
    byId("b").value = "c";
    press();
    await posted(2);
  });
});

describe("what blocks", () => {
  it("an empty `required` field in a panel that is not in the DOM yet: its tab, and the focus", async () => {
    await mount(
      <Record
        field={() => (
          <>
            <input name="a" data-testid="a" required />
            <Slow ms={200} />
          </>
        )}
      />,
    );
    expect(byId("a")).toBeNull();
    press();
    await expect.poll(() => (document.activeElement as HTMLElement).dataset["testid"]).toBe("a");
    expect(selected("A")).toBe(true);
    expect(posts).toEqual([]);
    expect(byId("root").hasAttribute("data-pending")).toBe(false);
  });

  it.each(["<form onSubmit>", "Form.Root"] as const)(
    "%s: `validate` sees the value that the held submission would post",
    async (kind) => {
      const field = (id: string) => (
        <Field.Root name="a" validate={refusesA2}>
          <Field.Control data-testid="a" value={`a${id}`} onChange={() => {}} />
          <Field.Error data-testid="a-error" />
        </Field.Root>
      );
      render(<Record kind={kind} field={field} />);
      await loaded();
      show("2");
      await onScreen("2");
      press();
      await expect.poll(() => selected("A")).toBe(true);
      await expect.poll(() => byId("a-error")?.textContent).toBe("Not this one");
      expect(posts).toEqual([]);
    },
  );
  it("`validate` of a Field that is not in the DOM yet", async () => {
    await mount(
      <Record
        field={() => (
          <>
            {/* It commits first, and tells the gate. */}
            <Tabs.Root defaultValue="x">
              <Tabs.Panel value="x">x</Tabs.Panel>
            </Tabs.Root>
            <Field.Root name="a" validate={(value) => (value === "" ? "Fill this in" : null)}>
              <Field.Control data-testid="a" />
              <Field.Error data-testid="a-error" />
            </Field.Root>
            <Slow ms={200} />
          </>
        )}
      />,
    );
    expect(byId("a")).toBeNull();
    press();
    await expect.poll(() => byId("a-error")?.textContent).toBe("Fill this in");
    expect(selected("A")).toBe(true);
    expect(posts).toEqual([]);
  });

  const refusesA2 = (value: string) => (value === "a2" ? "Not this one" : null);
});

// A field that the hidden panel shows too late blocks before there is a submission to hold. The user
// is brought to its tab, where it is right by then, and saves again. Nothing wrong is posted.
it("the limit: an invalid value of the previous record refuses the first Save", async () => {
  const field = (id: string) => (
    <>
      <input name="a" required value={id === "1" ? "" : "a2"} onChange={() => {}} />
      <Slow ms={200} />
    </>
  );
  render(<Record field={field} />);
  await loaded();
  show("2");
  await onScreen("2");
  press();
  await expect.poll(() => selected("A")).toBe(true);
  expect(posts).toEqual([]);
  const a = document.querySelector<HTMLInputElement>("[name=a]")!;
  await expect.poll(() => a.checkVisibility() && a.value).toBe("a2");
  press();
  await posted();
  expect(posts).toEqual([{ id: "2", a: "a2", b: "b" }]);
});

describe("after a reset and with another `key`", () => {
  it.each(["reset", "key"])("%s", async (how) => {
    let again!: () => void;
    function App() {
      const [key, setKey] = useState(0);
      again = () => setKey((k) => k + 1);
      return <Record key={key} field={() => <input name="a" defaultValue="default" />} />;
    }
    render(<App />);
    await loaded();
    document.querySelector<HTMLInputElement>("[name=a]")!.value = "typed";
    const before = document.querySelector("[name=a]");
    if (how === "reset") document.querySelector("form")!.reset();
    else again();
    await expect.poll(() => before!.isConnected, { interval: 1 }).toBe(false);
    press();
    await posted();
    expect(posts).toEqual([{ id: "1", a: "default", b: "b" }]);
  });
});

describe("which form", () => {
  it("nested Tabs: also the hidden panels of a Tabs in a hidden panel", async () => {
    render(
      <Record
        field={(id) => (
          <Tabs.Root defaultValue="x">
            <Tabs.List aria-label="inner">
              <Tabs.Tab value="x">x</Tabs.Tab>
              <Tabs.Tab value="y">y</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="x" keepMounted>
              <input name="a" value={id} readOnly />
            </Tabs.Panel>
            <Tabs.Panel value="y" keepMounted>
              <Slow />
              <input name="y" value={id} readOnly />
            </Tabs.Panel>
          </Tabs.Root>
        )}
      />,
    );
    press();
    await posted();
    show("2");
    await onScreen("2");
    press();
    await posted(2);
    expect(posts).toEqual([
      { id: "1", a: "1", y: "1", b: "b" },
      { id: "2", a: "2", y: "2", b: "b" },
    ]);
  });

  it("two Tabs side by side, one of them slow", async () => {
    render(
      <InForm kind="<form onSubmit>">
        <Sections a={<input name="fast" defaultValue="1" />} />
        <Tabs.Root defaultValue="x">
          <Tabs.Panel value="y" keepMounted>
            <Slow ms={150} />
            <input name="slow" defaultValue="2" />
          </Tabs.Panel>
        </Tabs.Root>
        {save}
      </InForm>,
    );
    press();
    await posted();
    expect(posts).toEqual([{ fast: "1", b: "b", slow: "2" }]);
  });

  it("a form with Tabs of its own inside a panel of another Tabs", async () => {
    render(
      <Tabs.Root defaultValue="1">
        <Tabs.Panel value="1">
          <Record />
        </Tabs.Panel>
        <Tabs.Panel value="2" keepMounted>
          <Slow ms={400} />
          outside
        </Tabs.Panel>
      </Tabs.Root>,
    );
    await loaded();
    show("2");
    await onScreen("2");
    press();
    await posted();
    expect(posts).toEqual([{ id: "2", a: "a2", b: "b" }]);
  });

  it("nested Tabs in the visible panel, the only one that hides something", async () => {
    render(
      <Record
        keepMounted="default"
        b={
          <Tabs.Root defaultValue="x">
            <Tabs.Panel value="y" keepMounted>
              <Late />
            </Tabs.Panel>
          </Tabs.Root>
        }
      />,
    );
    await expect.poll(() => document.querySelector("[name=late]")).not.toBeNull();
    setLate("new");
    press();
    await posted();
    expect(posts).toEqual([{ id: "1", b: "b", late: "new" }]);
  });
  let setLate!: (value: string) => void;
  function Late() {
    const [value, setValue] = useState("old");
    setLate = setValue;
    return (
      <>
        <input name="late" value={value} readOnly />
        <Slow ms={150} />
      </>
    );
  }

  it("not held: a form inside a panel, a form without Tabs, and Tabs that hide nothing", async () => {
    for (const ui of [
      <Tabs.Root key="1" defaultValue="1">
        <Tabs.Panel value="1">
          <InForm kind="<form onSubmit>">{save}</InForm>
        </Tabs.Panel>
        <Tabs.Panel value="2" keepMounted>
          2
        </Tabs.Panel>
      </Tabs.Root>,
      <InForm key="2" kind="<form onSubmit>">
        {save}
      </InForm>,
      <Record key="3" keepMounted={false} />,
      <Record key="4" keepMounted="default" />,
      <Record key="5" keepMounted="until-found" />,
    ]) {
      const { unmount } = render(ui);
      await sleep(100);
      const before = posts.length;
      press();
      // In the click.
      expect(posts).toHaveLength(before + 1);
      unmount();
    }
  });

  it("in a shadow tree", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    const container = host
      .attachShadow({ mode: "open" })
      .appendChild(document.createElement("div"));
    const { unmount } = render(<Record />, { container });
    const id = () => container.querySelector<HTMLInputElement>("[name=id]")!.value;
    show("2");
    await expect.poll(id, { interval: 1 }).toBe("2");
    container.querySelector<HTMLElement>("button[type=submit]")!.click();
    await posted();
    expect(posts).toEqual([{ id: "2", a: "a2", b: "b" }]);
    unmount();
    host.remove();
  });
});

describe("while it is held", () => {
  it("the Root, the Form, its submit button and its Fields are pending, once", async () => {
    render(
      <Form.Root action={post} autoReset={false} data-testid="form">
        <Field.Root name="f" data-testid="field">
          <Field.Control defaultValue="f" />
        </Field.Root>
        <Sections a={<Slow ms={150} />} />
        <Form.Submit data-testid="submit">Save</Form.Submit>
      </Form.Root>,
    );
    const parts = ["root", "form", "submit", "field"];
    const pending = () => parts.filter((id) => byId(id).hasAttribute("data-pending"));
    await sleep(400);
    expect(pending()).toEqual([]);
    const seen: string[] = [];
    const observer = new MutationObserver(() => seen.push(pending().join(" ")));
    observer.observe(byId("form"), { attributes: true, subtree: true });
    press();
    await expect.poll(pending).toEqual(parts);
    expect(posts).toEqual([]);
    await posted();
    await expect.poll(pending).toEqual([]);
    observer.disconnect();
    // The Form does not stop being pending between the hold and its submission.
    const form = seen.map((parts) => parts.includes("form"));
    expect(form.join().replaceAll(/(true|false)(,\1)+/g, "$1")).toBe("true,false");
  });

  it("a Dialog.Form", async () => {
    render(
      <Dialog.Root defaultOpen>
        <Dialog.Popup aria-label="d">
          <Dialog.Form action={post} closeOnSettle={false}>
            {({ pending }) => (
              <>
                <Sections a={<Slow ms={100} />} />
                <button type="submit">Save</button>
                <output>{String(pending)}</output>
              </>
            )}
          </Dialog.Form>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await sleep(300);
    press();
    await expect.poll(() => document.querySelector("output")!.textContent).toBe("true");
    expect(posts).toEqual([]);
    await posted();
    await expect.poll(() => document.querySelector("output")!.textContent).toBe("false");
  });

  it("the submitter is kept, and a second one is dropped", async () => {
    const two = (
      <>
        <button name="how" value="draft" data-testid="draft" />
        <button name="how" value="publish" data-testid="publish" />
      </>
    );
    render(<Record b={two} />);
    await loaded();
    byId("draft").click();
    byId("publish").click();
    await posted();
    await sleep(150);
    expect(posts).toEqual([{ id: "1", a: "a1", b: "b", how: "draft" }]);
  });

  it("the submitter has left the page: submitted without it", async () => {
    let remove!: () => void;
    function Once() {
      const [on, setOn] = useState(true);
      remove = () => setOn(false);
      return on && <button name="how" value="x" data-testid="once" />;
    }
    render(<Record b={<Once />} />);
    await loaded();
    byId("once").click();
    remove();
    await posted();
    expect(posts).toEqual([{ id: "1", a: "a1", b: "b" }]);
  });

  it("the form has left the page: nothing is submitted, and nothing is left behind", async () => {
    const { unmount } = render(<Record />);
    const form = document.querySelector("form")!;
    press();
    unmount();
    await sleep(200);
    expect(posts).toEqual([]);
    // A form of the app's own with the same element.
    document.body.append(form);
    const submit = vi.fn((event: Event) => event.preventDefault());
    form.addEventListener("submit", submit);
    form.requestSubmit();
    expect(submit).toHaveBeenCalledOnce();
    form.remove();
  });

  it("the Tabs has left the page: submitted without it", async () => {
    let remove!: () => void;
    function App() {
      const [on, setOn] = useState(true);
      remove = () => setOn(false);
      return (
        <InForm kind="<form onSubmit>">
          <input name="x" defaultValue="x" />
          {on && <Sections a={<Slow ms={150} />} />}
          {save}
        </InForm>
      );
    }
    render(<App />);
    press();
    remove();
    await posted();
    expect(posts).toEqual([{ x: "x" }]);
  });

  it("StrictMode", async () => {
    render(
      <StrictMode>
        <Record />
      </StrictMode>,
    );
    press();
    await posted();
    expect(posts).toEqual([{ id: "1", a: "a1", b: "b" }]);
  });
});

describe("content that is not ready", () => {
  let load: () => void;
  let data = deferred<string>();
  function Loading() {
    const [on, setOn] = useState(false);
    load = () => setOn(true);
    return <input name="a" value={on ? use(data.promise) : "old"} readOnly />;
  }
  beforeEach(() => void (data = deferred()));

  it("without a boundary: the submission waits for the data, pending", async () => {
    render(<Record field={() => <Loading />} />);
    await loaded();
    load();
    press();
    await sleep(400);
    expect(posts).toEqual([]);
    expect(byId("root").hasAttribute("data-pending")).toBe(true);
    data.resolve("new");
    await posted();
    expect(posts[0]!["a"]).toBe("new");
  });

  it("behind a boundary of its own: what it showed before", async () => {
    render(
      <Record
        field={() => (
          <Suspense fallback="loading">
            <Loading />
          </Suspense>
        )}
      />,
    );
    await loaded();
    load();
    press();
    await posted();
    expect(posts[0]!["a"]).toBe("old");
    data.resolve("new");
    await sleep(50);
  });

  // 5.9 point 7.
  it.each(["Button", "useTransition"])(
    "an action pending in it (%s): until it ends",
    async (how) => {
      const action = deferred();
      function Own() {
        const [pending, start] = useTransition();
        return (
          <button type="button" data-testid="go" onClick={() => start(() => action.promise)}>
            {String(pending)}
          </button>
        );
      }
      render(
        <InForm kind="<form onSubmit>">
          <Sections
            a={
              how === "Button" ? (
                <Button data-testid="go" action={() => action.promise}>
                  go
                </Button>
              ) : (
                <Own />
              )
            }
          />
          {save}
        </InForm>,
      );
      await user.click(tab("A"));
      await expect.poll(() => byId("go").checkVisibility()).toBe(true);
      byId("go").click();
      await sleep(30);
      await user.click(tab("B"));
      await expect.poll(() => byId("go").checkVisibility()).toBe(false);
      press();
      await sleep(300);
      expect(posts).toEqual([]);
      action.resolve();
      await posted();
    },
  );
});

// 5.9 "Not covered".
it("the limit: a value from an external store is as it was when the panel was hidden", async () => {
  let value = "old";
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  function Store() {
    return <input name="a" value={useSyncExternalStore(subscribe, () => value)} readOnly />;
  }
  // Rendered by nothing above it when the store changes.
  const field = <Store />;
  render(<Record field={() => field} />);
  await loaded();
  value = "new";
  for (const listener of listeners) listener();
  press();
  await posted();
  expect(posts[0]!["a"]).toBe("old");
});

it("a form portalled out of the Tabs' own form is another form", async () => {
  const target = document.body.appendChild(document.createElement("div"));
  render(
    <InForm kind="<form onSubmit>">
      <Sections
        a={<Slow ms={300} />}
        b={createPortal(
          <form
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              posts.push({ inner: "1" });
            }}
          >
            {save}
          </form>,
          target,
        )}
      />
    </InForm>,
  );
  press();
  expect(posts).toEqual([{ inner: "1" }]);
  target.remove();
});
