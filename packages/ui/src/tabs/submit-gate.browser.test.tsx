// A submission waits for the hidden panels in its form (tabs.md 5.9). Real scheduling: React renders
// hidden content last, which `act` would hide.
import { render, screen } from "@testing-library/react";
import {
  StrictMode,
  Suspense,
  use,
  useActionState,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leaveActEnvironment, sleep } from "../__tests__/browser-helpers.js";
import { userEvent } from "vitest/browser";
import { user } from "../__tests__/browser-user.js";
import { deferred } from "../__tests__/helpers.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { HOLD_EVENT } from "../internal/form/submit-gate.js";
import { Popover } from "../popover/index.js";
import { Tabs } from "./index.js";
import type { TabsPanelProps } from "./index.js";

beforeEach(() => leaveActEnvironment());
// Closes the browser's validation bubble: Firefox keeps it when its control is gone, and it takes
// the clicks of the next rows.
afterEach(() => (document.activeElement as HTMLElement | null)?.blur());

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

/** The panel's field: `before`, and `after` for record "2" once `ready` is called. */
function late(before: string, after: string) {
  const wait = deferred<string>();
  const A = ({ id }: { id: string }) => (
    <input
      name="a"
      data-testid="a"
      required
      value={id === "1" ? before : use(wait.promise)}
      onChange={() => {}}
    />
  );
  return { field: (id: string) => <A id={id} />, ready: () => wait.resolve(after) };
}
const held = () => expect.poll(() => byId("root").hasAttribute("data-pending")).toBe(true);

describe("the old value blocks, the new one does not", () => {
  const field = (id: string) => (
    <>
      <input name="a" required value={id === "1" ? "" : "a2"} onChange={() => {}} />
      <Slow ms={150} />
    </>
  );
  it.each(kinds)("%s: a click on Save posts it, and the tab stays", async (kind) => {
    const { field, ready } = late("", "a2");
    render(<Record kind={kind} field={field} />);
    await loaded();
    show("2");
    await onScreen("2");
    const heard = vi.fn();
    document.addEventListener("invalid", heard, true);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await held();
    expect(posts).toEqual([]);
    ready();
    await posted();
    document.removeEventListener("invalid", heard, true);
    // Cancelled: Chromium logs an error for a control it cannot focus, and this Save works.
    expect(heard.mock.calls.map(([event]) => event.defaultPrevented)).toEqual([true]);
    expect(posts).toEqual([{ id: "2", a: "a2", b: "b" }]);
    expect(selected("B")).toBe(true);
    await expect.poll(() => document.querySelector("[data-pending]")).toBeNull();
  });

  it("with Enter in a field", async () => {
    const { field, ready } = late("", "a2");
    render(<Record field={field} />);
    await loaded();
    await user.click(byId("b"));
    show("2");
    await onScreen("2");
    await user.keyboard("{Enter}");
    await held();
    ready();
    await posted();
    expect(posts).toEqual([{ id: "2", a: "a2", b: "b" }]);
    expect(selected("B")).toBe(true);
  });

  it("the button that was pressed is the submitter", async () => {
    render(<Record field={field} b={<button name="how" value="draft" data-testid="draft" />} />);
    await loaded();
    show("2");
    await onScreen("2");
    byId("draft").click();
    byId("draft").click();
    await posted();
    await sleep(200);
    expect(posts).toEqual([{ id: "2", a: "a2", b: "b", how: "draft" }]);
  });

  it("`requestSubmit()` is refused once: the tab opens, and nothing is posted", async () => {
    render(<Record field={field} />);
    await loaded();
    show("2");
    await onScreen("2");
    document.querySelector("form")!.requestSubmit();
    await expect.poll(() => selected("A")).toBe(true);
    await sleep(200);
    expect(posts).toEqual([]);
  });

  // It looks like `requestSubmit()` once a Save was refused.
  it("a script's `checkValidity()` after a refused Save submits nothing", async () => {
    render(<Record field={field} />);
    await loaded();
    press();
    await expect.poll(() => selected("A")).toBe(true);
    await user.click(tab("B"));
    await expect.poll(() => selected("B")).toBe(true);
    await sleep(200);
    show("2");
    await onScreen("2");
    document.querySelector("form")!.checkValidity();
    await sleep(400);
    expect(posts).toEqual([]);
  });

  it.each(["checkValidity", "reportValidity"] as const)(
    "`%s()` in the button's own handler, which cancels the click, submits nothing",
    async (method) => {
      const { field, ready } = late("", "a2");
      const asked = vi.fn();
      const check = (
        <button
          data-testid="check"
          onClick={(event) => {
            event.preventDefault();
            asked(event.currentTarget.form![method](), byId("a").matches(":user-invalid"));
          }}
        />
      );
      render(<Record field={field} b={check} />);
      await loaded();
      // A refused Save first: the control looks like one of a submission attempt from then on.
      press();
      await expect.poll(() => selected("A")).toBe(true);
      await user.click(tab("B"));
      await expect.poll(() => selected("B")).toBe(true);
      await sleep(100);
      show("2");
      await onScreen("2");
      const hold = vi.fn();
      document.querySelector("form")!.addEventListener(HOLD_EVENT, hold);
      await user.click(byId("check"));
      expect(asked.mock.calls).toEqual([[false, true]]);
      expect(hold).not.toHaveBeenCalled();
      ready();
      await sleep(400);
      expect(posts).toEqual([]);
    },
  );
});

describe("the old value does not block, the new one does", () => {
  it.each(["a click", "Enter", "requestSubmit()"])(
    "%s: nothing is posted, its tab",
    async (how) => {
      const { field, ready } = late("a1", "");
      render(<Record field={field} />);
      await loaded();
      if (how === "Enter") await user.click(byId("b"));
      show("2");
      await onScreen("2");
      if (how === "a click") await user.click(screen.getByRole("button", { name: "Save" }));
      else if (how === "Enter") await user.keyboard("{Enter}");
      else document.querySelector("form")!.requestSubmit();
      await held();
      ready();
      await expect.poll(() => document.activeElement).toBe(byId("a"));
      expect(selected("A")).toBe(true);
      await sleep(200);
      expect(posts).toEqual([]);
    },
  );
});

describe("real presses are one submission", () => {
  // The panels catch up inside the dispatch of the event that is stopped, and `requestSubmit()`
  // does nothing there. A scripted click does not show it.
  it.each([true, "default", "until-found", false] as const)(
    "nothing is behind, `keepMounted` %s, no tab visited",
    async (keepMounted) => {
      const field = () => <input name="a" defaultValue="a" />;
      render(
        <InForm kind="<form onSubmit>">
          <Sections a={field()} keepMounted={keepMounted} />
          {save}
        </InForm>,
      );
      await sleep(100);
      await user.click(screen.getByRole("button", { name: "Save" }));
      await posted();
      await sleep(100);
      expect(posts).toHaveLength(1);
    },
  );

  it.each(["a double click", "Enter and a click"])("%s", async (how) => {
    // The panel is behind until both presses are done.
    const wait = deferred<string>();
    const Data = ({ id }: { id: string }) => (
      <input name="a" value={id === "1" ? "1" : use(wait.promise)} readOnly />
    );
    render(<Record field={(id) => <Data id={id} />} />);
    await loaded();
    await user.click(byId("b"));
    show("2");
    await onScreen("2");
    const button = screen.getByRole("button", { name: "Save" });
    const presses = vi.fn();
    button.addEventListener("click", presses);
    if (how === "Enter and a click") {
      await user.keyboard("{Enter}");
      await user.click(button);
    } else {
      await userEvent.dblClick(button);
    }
    expect(presses).toHaveBeenCalledTimes(2);
    expect(posts).toEqual([]);
    wait.resolve("2");
    // The second one is dropped, not made later.
    await posted();
    await sleep(400);
    expect(posts).toEqual([{ id: "2", a: "2", b: "b" }]);
  });
});

it("the panel is refused: the first error on screen has the focus, and nothing in the panel moves", async () => {
  const required = (name: string) => (
    <Field.Root name={name}>
      <Field.Control data-testid={name} required />
      <Field.Error data-testid={`${name}-error`} />
    </Field.Root>
  );
  render(
    <InForm kind="<form onSubmit>">
      <Tabs.Root
        defaultValue="B"
        valueChangeAction={async (_, details) => details.reject()}
        data-testid="root"
      >
        <Tabs.List aria-label="t">
          <Tabs.Tab value="A">A</Tabs.Tab>
          <Tabs.Tab value="B">B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="A" keepMounted>
          <Tabs.Root defaultValue="A1">
            <Tabs.List aria-label="inner">
              <Tabs.Tab value="A1" data-testid="A1">
                A1
              </Tabs.Tab>
              <Tabs.Tab value="A2">A2</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="A1">1</Tabs.Panel>
            <Tabs.Panel value="A2" keepMounted>
              {required("a")}
            </Tabs.Panel>
          </Tabs.Root>
        </Tabs.Panel>
        <Tabs.Panel value="B">{required("b")}</Tabs.Panel>
      </Tabs.Root>
      {save}
    </InForm>,
  );
  await expect.poll(() => byId("a")).not.toBeNull();
  await sleep(100);
  await user.click(screen.getByRole("button", { name: "Save" }));
  await expect.poll(() => document.activeElement).toBe(byId("b"));
  await sleep(200);
  expect(posts).toEqual([]);
  expect(document.activeElement).toBe(byId("b"));
  expect(byId("b-error").textContent).not.toBe("");
  expect(byId("A1").getAttribute("aria-selected")).toBe("true");
});

it("an invalid control in a hidden panel: its events are heard for the attempt that counts", async () => {
  const heard = vi.fn();
  render(
    <Record
      field={() => (
        <Field.Root name="a">
          <Field.Control data-testid="a" required onInvalid={heard} />
          <Field.Error data-testid="a-error" />
        </Field.Root>
      )}
    />,
  );
  await expect.poll(() => byId("a")).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "Save" }));
  await expect.poll(() => document.activeElement).toBe(byId("a"));
  expect(byId("a-error").textContent).not.toBe("");
  // The second attempt, and the report on screen.
  expect(heard).toHaveBeenCalledTimes(2);
  expect(posts).toEqual([]);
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

describe("a value from an external store", () => {
  let value: string;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  const set = (next: string) => {
    value = next;
    for (const listener of listeners) listener();
  };
  beforeEach(() => void (value = "old"));
  const effects: string[] = [];
  function Store({ required = false }) {
    useEffect(() => {
      effects.push("on");
      return () => void effects.push("off");
    }, []);
    const shown = useSyncExternalStore(subscribe, () => value);
    return <input name="a" value={shown} required={required} onChange={() => {}} />;
  }

  it.each(kinds)("%s: what the store has at the submission", async (kind) => {
    // Rendered by nothing above it when the store changes.
    const field = <Store />;
    render(<Record kind={kind} field={() => field} />);
    await loaded();
    set("new");
    effects.length = 0;
    await user.click(screen.getByRole("button", { name: "Save" }));
    await posted();
    expect(posts[0]!["a"]).toBe("new");
    await expect.poll(() => effects).toEqual(["on", "off"]);
    expect(document.querySelector("[data-fsui-concealed]")).toBeNull();
    // Hidden again, and brought up to date again.
    set("newer");
    document.querySelector<HTMLInputElement>("[name=b]")!.value = "2";
    await user.click(screen.getByRole("button", { name: "Save" }));
    await posted(2);
    expect(posts[1]!["a"]).toBe("newer");
  });

  it("also when the panel takes a while to show", async () => {
    // React then runs the passive effects, which read the store again, in a later task.
    function Effect() {
      useLayoutEffect(() => {
        const end = performance.now() + 40;
        while (performance.now() < end);
      }, []);
      return null;
    }
    const field = (
      <>
        <Store />
        <Effect />
      </>
    );
    render(<Record field={() => field} />);
    await loaded();
    set("new");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await posted();
    expect(posts[0]!["a"]).toBe("new");
  });

  it("the old one is refused by the browser", async () => {
    set("");
    const field = <Store required />;
    render(<Record field={() => field} />);
    await loaded();
    set("new");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await posted();
    expect(posts[0]!["a"]).toBe("new");
    expect(selected("B")).toBe(true);
  });

  it("a control that the store brings in, and its own Tabs", async () => {
    function More() {
      const shown = useSyncExternalStore(subscribe, () => value);
      return (
        <Tabs.Root defaultValue="x">
          <Tabs.Panel value="x">
            <input name="a" value={shown} readOnly />
          </Tabs.Panel>
          <Tabs.Panel value="y" keepMounted>
            {shown === "new" && <Store />}
          </Tabs.Panel>
        </Tabs.Root>
      );
    }
    const field = <More />;
    render(<Record field={() => field} />);
    await loaded();
    await sleep(100);
    set("new");
    press();
    await posted();
    expect(document.querySelectorAll("[name=a]")).toHaveLength(2);
    expect(posts[0]!["a"]).toBe("new");
  });

  // 5.9 "Not covered": shown content that suspends reaches the boundaries outside.
  it.each(["around the form", "nowhere"])(
    "the limit: the new value makes the panel load something, with a boundary %s",
    async (where) => {
      const data = deferred<string>();
      function Loads() {
        const shown = useSyncExternalStore(subscribe, () => value);
        return <input name="a" value={shown === "new" ? use(data.promise) : shown} readOnly />;
      }
      const field = <Loads />;
      const record = <Record field={() => field} />;
      render(
        where === "nowhere" ? (
          record
        ) : (
          <Suspense fallback={<p data-testid="fallback">loading</p>}>{record}</Suspense>
        ),
      );
      await loaded();
      await sleep(100);
      set("new");
      press();
      await sleep(400);
      expect(posts).toEqual([]);
      // The boundary's fallback instead of the page; with none, the page as it was.
      expect(byId("fallback") !== null).toBe(where !== "nowhere");
      expect(byId("b").checkVisibility()).toBe(where === "nowhere");
      data.resolve("loaded");
      await posted();
      expect(posts[0]!["a"]).toBe("loaded");
      await expect.poll(() => byId("b").checkVisibility()).toBe(true);
      await expect.poll(() => document.querySelector("[data-pending]")).toBeNull();
    },
  );

  it("the same with a boundary in the panel: what it showed before, as on screen (point 8)", async () => {
    const data = deferred<string>();
    function Loads() {
      const shown = useSyncExternalStore(subscribe, () => value);
      return <input name="a" value={shown === "new" ? use(data.promise) : shown} readOnly />;
    }
    const field = (
      <Suspense fallback="loading">
        <Loads />
      </Suspense>
    );
    render(
      <Suspense fallback={<p data-testid="fallback">loading</p>}>
        <Record field={() => field} />
      </Suspense>,
    );
    await loaded();
    await sleep(100);
    set("new");
    press();
    await posted();
    expect(posts[0]!["a"]).toBe("old");
    expect(byId("fallback")).toBeNull();
    data.resolve("loaded");
    await sleep(50);
  });

  it("the limit: text in a panel without controls stays old, and its effects do not run", async () => {
    function Text() {
      useEffect(() => void effects.push("on"), []);
      return <p data-testid="text">{useSyncExternalStore(subscribe, () => value)}</p>;
    }
    const field = <Text />;
    render(<Record field={() => field} />);
    await expect.poll(() => byId("text")).not.toBeNull();
    set("new");
    effects.length = 0;
    press();
    await posted();
    expect(byId("text").textContent).toBe("old");
    expect(effects).toEqual([]);
  });
});

describe("what the user sees meanwhile", () => {
  /** What is on screen in every frame, and at every change. */
  function watch(ids: string[]) {
    const seen = new Set<string>();
    let on = true;
    const look = () => seen.add(ids.filter((id) => byId(id)?.checkVisibility() === true).join(" "));
    const frame = () => {
      if (!on) return;
      look();
      requestAnimationFrame(frame);
    };
    frame();
    const observer = new MutationObserver(look);
    observer.observe(document.body, { attributes: true, childList: true, subtree: true });
    return () => {
      on = false;
      observer.disconnect();
      return [...seen];
    };
  }

  it.each(["block", "block !important"])(
    "nothing of the panel, with `display: %s`",
    async (css) => {
      render(
        <>
          <style>{`[role=tabpanel] { display: ${css}; }`}</style>
          <Record field={() => <input name="a" data-testid="a" autoFocus />} />
        </>,
      );
      await loaded();
      await user.click(tab("A"));
      await expect.poll(() => byId("a").checkVisibility()).toBe(true);
      await user.click(tab("B"));
      await expect.poll(() => byId("a").checkVisibility()).toBe(false);
      const stop = watch(["a"]);
      await user.click(screen.getByRole("button", { name: "Save" }));
      await posted();
      await sleep(100);
      expect(stop()).toEqual([""]);
      // And the panel's own style is as before.
      await user.click(tab("A"));
      await expect.poll(() => byId("a").checkVisibility()).toBe(true);
      expect(byId("a").closest<HTMLElement>("[role=tabpanel]")!.style.display).toBe("");
    },
  );

  it("an effect in the panel cannot take the focus, and the tabs do not change", async () => {
    function Focus() {
      const ref = useRef<HTMLInputElement>(null);
      const shown = useRef(false);
      useLayoutEffect(() => {
        if (shown.current) ref.current!.focus();
        shown.current = true;
      }, []);
      return <input name="a" data-testid="a" ref={ref} />;
    }
    render(
      <>
        <style>{`[role=tabpanel] { display: block; }`}</style>
        <Record field={() => <Focus />} />
      </>,
    );
    await loaded();
    // Shown twice: the next time, its effect takes the focus.
    await user.click(tab("A"));
    await user.click(tab("B"));
    await expect.poll(() => byId("a").checkVisibility()).toBe(false);
    await user.click(byId("b"));
    const focus = vi.fn();
    byId("a").addEventListener("focus", focus);
    const changes = vi.fn();
    const observer = new MutationObserver(changes);
    for (const name of ["A", "B"]) observer.observe(tab(name), { attributes: true });
    await user.keyboard("{Enter}");
    await posted();
    await sleep(100);
    expect(focus).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(byId("b"));
    observer.disconnect();
    expect(changes).not.toHaveBeenCalled();
  });

  it("its tab is selected during the hold: shown as usual, with its own style", async () => {
    const wait = deferred<string>();
    function Wait() {
      const [on, setOn] = useState(false);
      begin = () => setOn(true);
      return on ? use(wait.promise) : "";
    }
    let begin!: () => void;
    render(
      <InForm kind="<form onSubmit>">
        <Tabs.Root defaultValue="B">
          <Tabs.List aria-label="t">
            <Tabs.Tab value="A">A</Tabs.Tab>
            <Tabs.Tab value="B">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="A" keepMounted style={{ display: "flex" }} data-testid="panel">
            <input name="a" defaultValue="1" />
          </Tabs.Panel>
          <Tabs.Panel value="B">b</Tabs.Panel>
          <Tabs.Panel value="C" keepMounted>
            <Wait />
          </Tabs.Panel>
        </Tabs.Root>
        {save}
      </InForm>,
    );
    await sleep(50);
    begin();
    press();
    await sleep(100);
    await user.click(tab("A"));
    await expect.poll(() => byId("panel").checkVisibility()).toBe(true);
    expect(byId("panel").style.display).toBe("flex");
    expect(byId("panel").hidden).toBe(false);
    wait.resolve("");
    await posted();
    expect(byId("panel").style.display).toBe("flex");
  });

  it.each(["data", "an action"])(
    "%s that the hidden panel waits for: no fallback of the app over the page",
    async (what) => {
      const wait = deferred<string>();
      function Wait() {
        const [on, setOn] = useState(false);
        const [pending, start] = useTransition();
        begin = () => (what === "data" ? setOn(true) : start(() => wait.promise.then(() => {})));
        return (
          <>
            <input name="a" value={on ? use(wait.promise) : "old"} readOnly />
            <i data-testid="wait">{String(pending)}</i>
          </>
        );
      }
      let begin!: () => void;
      const field = <Wait />;
      render(
        <Suspense fallback={<p data-testid="fallback">loading</p>}>
          <Record field={() => field} b={<p data-testid="page">page</p>} />
        </Suspense>,
      );
      await loaded();
      await sleep(100);
      begin();
      // An action holds the panel from the commit of its pending state on.
      if (what === "an action") await expect.poll(() => byId("wait").textContent).toBe("true");
      const stop = watch(["page", "fallback"]);
      press();
      await sleep(300);
      expect(byId("root").hasAttribute("data-pending")).toBe(true);
      wait.resolve("new");
      await posted();
      expect(stop()).toEqual(["page"]);
    },
  );
});

describe("what is open in state in the hidden panel stays closed", () => {
  const inside = {
    "a Popover": (
      <Popover.Root defaultOpen>
        <Popover.Trigger>in</Popover.Trigger>
        <Popover.Popup data-testid="in">
          <Popover.Title>in</Popover.Title>
        </Popover.Popup>
      </Popover.Root>
    ),
    "a modal Dialog": dialog(true),
    "a non-modal Dialog": dialog(false),
  };
  function dialog(modal: boolean) {
    return (
      <Dialog.Root defaultOpen modal={modal}>
        <Dialog.Trigger>in</Dialog.Trigger>
        <Dialog.Popup data-testid="in">
          <Dialog.Title>in</Dialog.Title>
          <button type="button">ok</button>
        </Dialog.Popup>
      </Dialog.Root>
    );
  }
  const isOpen = (id: string) => byId(id).matches(":popover-open, dialog[open]");

  it.each(Object.keys(inside) as (keyof typeof inside)[])(
    "%s, with Save in a popover of the page",
    async (kind) => {
      render(
        <InForm kind="<form onSubmit>">
          <Tabs.Root defaultValue="A">
            <Tabs.List aria-label="t">
              <Tabs.Tab value="A">A</Tabs.Tab>
              <Tabs.Tab value="B">B</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="A">
              <input name="a" defaultValue="a" />
              {inside[kind]}
            </Tabs.Panel>
            <Tabs.Panel value="B">b</Tabs.Panel>
          </Tabs.Root>
          <Popover.Root>
            <Popover.Trigger data-testid="out-trigger">out</Popover.Trigger>
            <Popover.Popup data-testid="out">
              <Popover.Title>out</Popover.Title>
              {save}
            </Popover.Popup>
          </Popover.Root>
        </InForm>,
      );
      await expect.poll(() => isOpen("in")).toBe(true);
      // Scripted: a modal Dialog makes the tabs inert.
      tab("B").click();
      await expect.poll(() => selected("B")).toBe(true);
      await expect.poll(() => byId("in").checkVisibility()).toBe(false);
      await user.click(byId("out-trigger"));
      await expect.poll(() => isOpen("out")).toBe(true);
      const toggles = vi.fn();
      document.addEventListener("toggle", toggles, true);
      await sleep(50);
      toggles.mockClear();
      const button = screen.getByRole("button", { name: "Save" });
      await user.click(button);
      await posted();
      await sleep(200);
      document.removeEventListener("toggle", toggles, true);
      expect(toggles).not.toHaveBeenCalled();
      expect(isOpen("out")).toBe(true);
      expect(byId("out").contains(document.activeElement)).toBe(true);
      // And it is open again with its tab.
      await user.keyboard("{Escape}");
      await expect.poll(() => isOpen("out")).toBe(false);
      tab("A").click();
      await expect.poll(() => isOpen("in")).toBe(true);
    },
  );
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
