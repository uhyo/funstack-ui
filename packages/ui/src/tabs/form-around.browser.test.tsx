// A form around a Tabs: its hidden panels render with the page (tabs.md 5.4), so a submission posts
// what the page shows, in the press. Real scheduling: `act` would hide a late render.
import { render, screen } from "@testing-library/react";
import {
  Component,
  StrictMode,
  Suspense,
  startTransition,
  use,
  useActionState,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment, sleep } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { onCleanup } from "../__tests__/cleanups.js";
import { deferred } from "../__tests__/helpers.js";
import { Button } from "../button/index.js";
import { Checkbox } from "../checkbox/index.js";
import { Dialog } from "../dialog/index.js";
import { Field } from "../field/index.js";
import { Form } from "../form/index.js";
import { Listbox } from "../listbox/index.js";
import { Popover } from "../popover/index.js";
import { createToastManager, Toast } from "../toast/index.js";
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
  keepMounted,
  children,
}: {
  a: ReactNode;
  keepMounted?: TabsPanelProps["keepMounted"];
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
          <Tabs.Panel value="A" keepMounted={keepMounted} data-testid="panel-A">
            {a}
          </Tabs.Panel>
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

/** Renders in a task of its own, and returns in the microtask after the first commit. */
async function mount(ui: ReactNode) {
  let start!: () => void;
  function Later() {
    const [on, setOn] = useState(false);
    start = () => setOn(true);
    return on && ui;
  }
  const result = render(<Later />);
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

/** Record "1" or "2", with the fields of hidden panel A made from it. */
let show: (id: string) => void;
function Record({
  kind = "<form onSubmit>",
  field = (id: string): ReactNode => <input name="a" data-testid="a" value={`a${id}`} readOnly />,
  keepMounted = true,
  b,
}: {
  kind?: FormKind;
  field?: (id: string) => ReactNode;
  keepMounted?: TabsPanelProps["keepMounted"];
  b?: ReactNode;
}) {
  const [id, writeId] = useState("1");
  show = writeId;
  return (
    <InForm kind={kind}>
      <input type="hidden" name="id" value={id} />
      <Sections a={field(id)} keepMounted={keepMounted}>
        {b}
      </Sections>
      {save}
    </InForm>
  );
}
const onScreen = (id: string) =>
  expect
    .poll(() => document.querySelector<HTMLInputElement>("[name=id]")!.value, { interval: 1 })
    .toBe(id);
const posted = (...expected: Post[]) => expect.poll(() => posts).toEqual(expected);
const clickSave = () => user.click(screen.getByRole("button", { name: "Save" }));

describe.each(kinds)("%s", (kind) => {
  it("another record, saved at once: every field is of that record", async () => {
    render(<Record kind={kind} />);
    show("2");
    await onScreen("2");
    pressSave();
    await posted({ id: "2", a: "a2", b: "b" });
  });

  it("while the user goes on typing", async () => {
    let type!: (text: string) => void;
    function App() {
      const [text, setText] = useState("");
      type = setText;
      return (
        <InForm kind={kind}>
          <Sections
            keepMounted
            a={
              <>
                <input name="a" value={`a${text}`} readOnly />
                <Slow ms={40} />
              </>
            }
          >
            <input name="text" value={text} readOnly />
          </Sections>
          {save}
        </InForm>
      );
    }
    render(<App />);
    let text = "";
    const typing = setInterval(() => type((text += "x")), 50);
    onCleanup(() => clearInterval(typing));
    await sleep(180);
    pressSave();
    await expect.poll(() => posts.length).toBe(1);
    // Both are of one moment.
    expect(posts[0]!["text"]).not.toBe("");
    expect(posts[0]!["a"]).toBe(`a${posts[0]!["text"]}`);
  });

  it("the fields of a `keepMounted` panel are there with the first commit", async () => {
    await mount(<Record kind={kind} />);
    pressSave();
    await posted({ id: "1", a: "a1", b: "b" });
  });

  it("another `key`: the new fields, in the task of the commit", async () => {
    let again!: () => void;
    function App() {
      const [key, setKey] = useState(0);
      again = () => flushSync(() => setKey((k) => k + 1));
      return <Record key={key} kind={kind} field={() => <input name="a" defaultValue="new" />} />;
    }
    render(<App />);
    document.querySelector<HTMLInputElement>("[name=a]")!.value = "typed";
    again();
    pressSave();
    await posted({ id: "1", a: "new", b: "b" });
  });

  it("a value from an external store", async () => {
    let value = "old";
    const listeners = new Set<() => void>();
    const subscribe = (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    };
    function Store() {
      return (
        <input name="a" value={useSyncExternalStore(subscribe, () => value)} required readOnly />
      );
    }
    // Rendered by nothing above it when the store changes.
    const field = <Store />;
    render(<Record kind={kind} field={() => field} />);
    await sleep(50);
    value = "new";
    for (const listener of listeners) listener();
    await clickSave();
    await posted({ id: "1", a: "new", b: "b" });
  });
});

describe("what blocks", () => {
  const a = (id: string, before: string, after: string) => (
    <input
      name="a"
      data-testid="a"
      required
      value={id === "1" ? before : after}
      onChange={() => {}}
    />
  );
  const attempts: [string, () => unknown][] = [
    ["a click", clickSave],
    ["Enter", () => user.keyboard("{Enter}")],
    [
      "requestSubmit()",
      () => {
        // Not while the user edits a field (5.5 point 1).
        (document.activeElement as HTMLElement).blur();
        form().requestSubmit();
      },
    ],
  ];

  it.each(attempts)("%s: not the value of the previous record", async (_, attempt) => {
    render(<Record field={(id) => a(id, "", "a2")} />);
    await user.click(byId("b"));
    show("2");
    await onScreen("2");
    await attempt();
    await posted({ id: "2", a: "a2", b: "b" });
    expect(selected("B")).toBe(true);
  });

  it.each(attempts)("%s: the value of this one, and its tab opens", async (_, attempt) => {
    render(<Record field={(id) => a(id, "a1", "")} />);
    await user.click(byId("b"));
    show("2");
    await onScreen("2");
    await attempt();
    await expect.poll(() => document.activeElement).toBe(byId("a"));
    expect(selected("A")).toBe(true);
    expect(posts).toEqual([]);
  });

  it("an empty `required` field, pressed in the task of the first commit", async () => {
    await mount(<Record field={(id) => a(id, "", "")} />);
    pressSave();
    await expect.poll(() => document.activeElement).toBe(byId("a"));
    expect(selected("A")).toBe(true);
    expect(posts).toEqual([]);
  });

  // A rule with one identity is asked at the `submit` event (#349), and reports from there.
  const refusesA2 = (value: string) => (value === "a2" ? "Not this one" : null);
  it.each(
    (["<form onSubmit>", "Form.Root"] as const).flatMap((kind) =>
      ["inline", "one function"].flatMap((rule) =>
        attempts.map(([how, attempt]) => [kind, rule, how, attempt] as const),
      ),
    ),
  )("%s: `validate` (%s) for the value of this record, by %s", async (kind, rule, _, attempt) => {
    const field = (id: string) => (
      <Field.Root name="a" validate={rule === "inline" ? (value) => refusesA2(value) : refusesA2}>
        <Field.Control data-testid="a" value={`a${id}`} onChange={() => {}} />
        <Field.Error data-testid="a-error" />
      </Field.Root>
    );
    render(<Record kind={kind} field={field} />);
    await user.click(byId("b"));
    show("2");
    await onScreen("2");
    await attempt();
    await expect.poll(() => selected("A")).toBe(true);
    await expect.poll(() => byId("a-error")?.textContent).toBe("Not this one");
    await expect.poll(() => document.activeElement).toBe(byId("a"));
    expect(posts).toEqual([]);
  });

  it("`validate` of a panel that was never shown, pressed in the task of the first commit", async () => {
    await mount(
      <Record
        field={() => (
          <Field.Root name="a" validate={(value) => (value === "" ? "Fill this in" : null)}>
            <Field.Control data-testid="a" />
            <Field.Error data-testid="a-error" />
          </Field.Root>
        )}
      />,
    );
    pressSave();
    await expect.poll(() => byId("a-error")?.textContent).toBe("Fill this in");
    expect(selected("A")).toBe(true);
    expect(posts).toEqual([]);
  });

  it("the panel is refused: nothing is posted, and the first error on screen gets the focus", async () => {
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
                <Tabs.Tab value="A1">A1</Tabs.Tab>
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
    await clickSave();
    await expect.poll(() => byId("b-error").textContent).not.toBe("");
    await sleep(200);
    expect(posts).toEqual([]);
    // 5.5 point 5.
    expect(document.activeElement).toBe(byId("b"));
    // The Tabs inside answers for itself (5.5 point 4): its own tab is ready for the next time.
    expect(selected("B")).toBe(true);
    const inner = screen.getByRole("tab", { name: "A2", hidden: true });
    expect(inner.getAttribute("aria-selected")).toBe("true");
  });

  it.each(
    ["inline", "one function"].flatMap((rule) =>
      [false, true].map((onScreenToo) => [rule, onScreenToo] as const),
    ),
  )(
    "`validate` (%s) refuses what the app set, and the panel is refused (an error on screen: %s)",
    async (rule, onScreenToo) => {
      let refuse = true;
      const asked: string[] = [];
      let set!: (value: string) => void;
      function App() {
        const [value, setValue] = useState("a1");
        set = setValue;
        return (
          <Native>
            <Tabs.Root
              defaultValue="B"
              valueChangeAction={async (next, details) => {
                asked.push(next);
                if (refuse) details.reject();
              }}
            >
              <Tabs.List aria-label="t">
                <Tabs.Tab value="A">A</Tabs.Tab>
                <Tabs.Tab value="B">B</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="A" keepMounted>
                <Field.Root name="a" validate={rule === "inline" ? (v) => refusesA2(v) : refusesA2}>
                  <Field.Control data-testid="a" value={value} onChange={() => {}} />
                  <Field.Error data-testid="a-error" />
                </Field.Root>
              </Tabs.Panel>
              <Tabs.Panel value="B">
                <input name="b" data-testid="b" required={onScreenToo} />
              </Tabs.Panel>
            </Tabs.Root>
            {save}
          </Native>
        );
      }
      render(<App />);
      set("a2");
      await expect.poll(() => byId("a").value).toBe("a2");
      await clickSave();
      // The browser stops at the empty field: a rule with one identity is not asked yet (#349).
      const later = onScreenToo && rule === "one function";
      if (!later) await expect.poll(() => asked).toEqual(["A"]);
      await sleep(100);
      expect(asked).toEqual(later ? [] : ["A"]);
      expect(selected("B")).toBe(true);
      const button = screen.getByRole("button", { name: "Save" });
      // Safari does not focus a button that is clicked.
      if (onScreenToo) expect(document.activeElement).toBe(byId("b"));
      else expect([button, document.body]).toContain(document.activeElement);
      expect(posts).toEqual([]);
      // Accepted at the next attempt. Firefox's bubble at the field takes the next click.
      refuse = false;
      if (onScreenToo) await user.keyboard("filled");
      byId("b").blur();
      await clickSave();
      await expect.poll(() => selected("A")).toBe(true);
      await expect.poll(() => document.activeElement).toBe(byId("a"));
      expect(byId("a-error").textContent).toBe("Not this one");
      expect(posts).toEqual([]);
    },
  );

  it.each(["the focus stays", "the user moves it"])(
    "refused after a while, a control without a Field on screen: %s",
    async (what) => {
      const answer = deferred();
      onCleanup(() => answer.resolve());
      render(
        <Native>
          <Tabs.Root
            defaultValue="B"
            valueChangeAction={async (_, details) => {
              await answer.promise;
              details.reject();
            }}
            data-testid="root"
          >
            <Tabs.List aria-label="t">
              <Tabs.Tab value="A">A</Tabs.Tab>
              <Tabs.Tab value="B">B</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="A" keepMounted>
              <input name="a" required />
            </Tabs.Panel>
            <Tabs.Panel value="B">
              <input name="fine" data-testid="fine" />
              <input name="b" data-testid="b" required />
            </Tabs.Panel>
          </Tabs.Root>
          {save}
        </Native>,
      );
      await clickSave();
      await expect.poll(() => byId("root").hasAttribute("data-pending")).toBe(true);
      if (what === "the user moves it") await user.click(byId("fine"));
      answer.resolve();
      await expect.poll(() => byId("root").hasAttribute("data-pending")).toBe(false);
      await sleep(50);
      expect(document.activeElement).toBe(byId(what === "the user moves it" ? "fine" : "b"));
      expect(posts).toEqual([]);
    },
  );

  it("the `invalid` events: one for the attempt, one for the report on screen", async () => {
    const heard = vi.fn();
    render(
      <Record
        field={() => (
          <Field.Root name="a">
            <Field.Control data-testid="a" required onInvalid={heard} />
          </Field.Root>
        )}
      />,
    );
    await clickSave();
    await expect.poll(() => document.activeElement).toBe(byId("a"));
    await sleep(50);
    expect(heard).toHaveBeenCalledTimes(2);
  });
});

// 5.5 point 1: what the user types never lands in another field, and only a submission opens a tab.
describe("a check or a submission by a script", () => {
  const typing = "hello";
  function Checked({
    on,
    onKey,
    children,
    bare = false,
  }: {
    onKey?: (event: KeyboardEvent<HTMLFormElement>) => void;
    on: (form: HTMLFormElement, when: "input" | "keydown" | "button") => void;
    children?: ReactNode;
    /** No submit button. */
    bare?: boolean;
  }) {
    const [text, setText] = useState("");
    const ref = useRef<HTMLFormElement>(null);
    theForm = () => ref.current!;
    useLayoutEffect(() => {
      if (text !== "") inEffect(ref.current!);
    }, [text]);
    return (
      <form
        ref={ref}
        onSubmit={(event) => {
          event.preventDefault();
          posts.push(Object.fromEntries(new FormData(event.currentTarget)) as Post);
        }}
        onInput={(event) => {
          setText((event.target as HTMLInputElement).value || "x");
          on(event.currentTarget, "input");
        }}
        onKeyDown={(event) => {
          onKey?.(event);
          if (event.ctrlKey && event.key === "Enter") on(event.currentTarget, "keydown");
        }}
      >
        <Tabs.Root defaultValue="A">
          <Tabs.List aria-label="t">
            <Tabs.Tab value="A">A</Tabs.Tab>
            <Tabs.Tab value="B">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="A">
            <input name="a" data-testid="a" />
            <input type="checkbox" name="c" data-testid="c" />
            <Checkbox name="lc" aria-label="lc" />
            <select name="s" data-testid="s">
              <option>1</option>
              <option>2</option>
            </select>
            <button type="button" data-testid="other" onClick={() => on(ref.current!, "button")} />
          </Tabs.Panel>
          <Tabs.Panel value="B" keepMounted>
            <input name="b" data-testid="b" required />
          </Tabs.Panel>
        </Tabs.Root>
        {children}
        {!bare && save}
      </form>
    );
  }
  let theForm: () => HTMLFormElement;
  let inEffect: (form: HTMLFormElement) => void = () => {};
  beforeEach(() => void (inEffect = () => {}));
  /** Saves with `b` empty, and goes back to A. */
  async function refused() {
    await clickSave();
    await expect.poll(() => selected("B")).toBe(true);
    await expect.poll(() => document.activeElement).toBe(byId("b"));
    await user.click(tab("A"));
    await expect.poll(() => byId("a").checkVisibility()).toBe(true);
  }
  async function typesInA() {
    await user.click(byId("a"));
    await user.keyboard(typing);
    await sleep(80);
    expect(selected("A")).toBe(true);
    expect([byId("a").value, byId("b").value]).toEqual([typing, ""]);
    expect(document.activeElement).toBe(byId("a"));
  }
  async function saves() {
    await clickSave();
    await expect.poll(() => selected("B")).toBe(true);
    await expect.poll(() => document.activeElement).toBe(byId("b"));
    expect(posts).toEqual([]);
  }

  const later: Record<string, (act: (form: HTMLFormElement) => unknown) => ReactNode> = {
    "in the handler": (act) => <Checked on={(form, when) => when === "input" && act(form)} />,
    "in an effect": (act) => {
      inEffect = act;
      return <Checked on={() => {}} />;
    },
    "in a timer": (act) => (
      <Checked on={(form, when) => when === "input" && setTimeout(() => act(form), 20)} />
    ),
    "in a promise": (act) => (
      <Checked
        on={(form, when) => when === "input" && void Promise.resolve().then(() => act(form))}
      />
    ),
  };
  const acts = {
    "checkValidity()": (form: HTMLFormElement) => form.checkValidity(),
    "a control's checkValidity()": () => byId("b").checkValidity(),
    "requestSubmit()": (form: HTMLFormElement) => form.requestSubmit(),
  };
  const cases = Object.keys(later).flatMap((when) =>
    Object.keys(acts).map((what) => [what, when] as const),
  );

  it.each(cases)("%s %s: the user types on, and Save opens the tab", async (what, when) => {
    render(later[when]!(acts[what as keyof typeof acts]));
    await refused();
    await typesInA();
    await saves();
  });

  it.each(cases)("%s %s: after a checkbox and a select", async (what, when) => {
    render(later[when]!(acts[what as keyof typeof acts]));
    await refused();
    await user.click(byId("c"));
    await user.click(screen.getByRole("checkbox", { name: "lc" }));
    await userEvent.selectOptions(byId("s"), "2");
    await sleep(80);
    expect(selected("A")).toBe(true);
    await saves();
  });

  it.each(["a click", "a timer"])("checkValidity() after %s on something else", async (how) => {
    render(
      <Checked
        on={(form, when) => {
          if (when !== "button") return;
          if (how === "a click") form.checkValidity();
          else setTimeout(() => form.checkValidity(), 20);
        }}
      />,
    );
    await refused();
    await user.click(byId("other"));
    await sleep(80);
    expect(selected("A")).toBe(true);
  });

  it("a check of a field that the user has left invalid, before any submission", async () => {
    render(
      <Checked on={(form) => void form.checkValidity()}>
        <input data-testid="untouched" required />
      </Checked>,
    );
    await user.click(tab("B"));
    await user.type(byId("b"), "x{Backspace}");
    await user.click(tab("A"));
    await expect.poll(() => byId("a").checkVisibility()).toBe(true);
    await typesInA();
    await user.click(byId("other"));
    await sleep(50);
    expect(selected("A")).toBe(true);
    // Nothing is marked that the user has not touched.
    expect(byId("untouched").matches(":user-invalid")).toBe(false);
  });

  it.each([false, true])("in a shadow root, noValidate: %s", async (noValidate) => {
    const host = document.body.appendChild(document.createElement("div"));
    onCleanup(() => host.remove());
    const root = host.attachShadow({ mode: "open" });
    const container = root.appendChild(document.createElement("div"));
    const get = <E extends HTMLElement = HTMLInputElement>(selector: string) =>
      root.querySelector<E>(selector)!;
    const shown = (name: string) => get(`[data-tab=${name}]`).getAttribute("aria-selected");
    render(
      <form
        noValidate={noValidate}
        onSubmit={(event) => {
          event.preventDefault();
          if (noValidate) event.currentTarget.checkValidity();
        }}
        onInput={(event) => void event.currentTarget.checkValidity()}
      >
        <Tabs.Root defaultValue="A">
          <Tabs.List aria-label="t">
            {["A", "B"].map((name) => (
              <Tabs.Tab key={name} value={name} data-tab={name}>
                {name}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          <Tabs.Panel value="A">
            <input name="a" />
            <Checkbox name="c" aria-label="c" />
          </Tabs.Panel>
          <Tabs.Panel value="B" keepMounted>
            <input name="b" required />
          </Tabs.Panel>
        </Tabs.Root>
        {save}
        <button type="button" onClick={(event) => event.currentTarget.form!.checkValidity()} />
      </form>,
      { container },
    );
    await sleep(50);
    for (let round = 0; round < 2; round++) {
      await user.click(get("button[type=submit]"));
      await expect.poll(() => shown("B")).toBe("true");
      await expect.poll(() => root.activeElement).toBe(get("[name=b]"));
      await user.click(get("[data-tab=A]"));
      await expect.poll(() => get("[name=a]").checkVisibility()).toBe(true);
      await user.click(get("[name=a]"));
      await user.keyboard("hi");
      await user.click(get("button[type=button]:not([role])"));
      await sleep(50);
      expect(shown("A")).toBe("true");
      await user.click(get("[name=c]"));
      await sleep(50);
      expect(shown("A")).toBe("true");
    }
    expect([get("[name=a]").value, get("[name=b]").value]).toEqual(["hihi", ""]);
  });

  it("the page hears the `invalid` events of its own check only", async () => {
    render(<Checked on={() => {}} />);
    await refused();
    const heard = vi.fn();
    byId("b").addEventListener("invalid", heard);
    theForm().checkValidity();
    expect(heard).toHaveBeenCalledOnce();
    expect(selected("A")).toBe(true);
    expect(posts).toEqual([]);
  });

  it.each(["noValidate", "a control named requestSubmit"])("%s", async (what) => {
    render(
      <Checked on={(form, when) => when !== "keydown" && form.checkValidity()}>
        {what !== "noValidate" && <input name="requestSubmit" type="hidden" />}
      </Checked>,
    );
    await refused();
    if (what === "noValidate") theForm().noValidate = true;
    await typesInA();
    await user.click(byId("other"));
    await sleep(50);
    expect(selected("A")).toBe(true);
    expect(posts).toEqual([]);
    if (what !== "noValidate") await saves();
  });

  const submissions: Record<string, () => Promise<unknown>> = {
    "Enter in a field": () => user.keyboard("{Enter}"),
    "Ctrl+Enter that calls requestSubmit()": () => user.keyboard("{Control>}{Enter}{/Control}"),
    "a button that calls requestSubmit()": () => user.click(byId("other")),
  };
  it.each(
    Object.keys(submissions).flatMap((how) =>
      // Browsers submit with Enter and no button only a form with one text field: the next row.
      how === "Enter in a field"
        ? [[how, false]]
        : [
            [how, false],
            [how, true],
          ],
    ),
  )("%s, right after typing: its tab (no submit button: %s)", async (how, bare) => {
    render(
      <Checked
        bare={bare as boolean}
        on={(form, when) => when !== "input" && form.requestSubmit()}
      />,
    );
    await user.click(byId("a"));
    await user.keyboard(typing);
    await submissions[how as string]!();
    await expect.poll(() => selected("B")).toBe(true);
    await expect.poll(() => document.activeElement).toBe(byId("b"));
    expect(posts).toEqual([]);
  });

  it("requestSubmit() in a `keydown` of the user's typing, and of a shortcut", async () => {
    render(
      <Checked
        on={() => {}}
        onKey={(event) => {
          if (event.key === "Control") return;
          if (event.ctrlKey) event.preventDefault();
          event.currentTarget.requestSubmit();
        }}
      />,
    );
    await refused();
    await typesInA();
    await user.keyboard("{Control>}s{/Control}");
    await expect.poll(() => selected("B")).toBe(true);
    await expect.poll(() => document.activeElement).toBe(byId("b"));
    expect([byId("a").value, byId("b").value]).toEqual([typing, ""]);
    expect(posts).toEqual([]);
  });

  it("Enter right after typing, in a form with one text field and no button", async () => {
    render(
      <Native>
        <input name="top" data-testid="top" />
        <Tabs.Root defaultValue="A">
          <Tabs.List aria-label="t">
            <Tabs.Tab value="A">A</Tabs.Tab>
            <Tabs.Tab value="B">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="A">a</Tabs.Panel>
          <Tabs.Panel value="B" keepMounted>
            <input type="checkbox" name="b" data-testid="b" required />
          </Tabs.Panel>
        </Tabs.Root>
      </Native>,
    );
    await user.type(byId("top"), `${typing}{Enter}`);
    await expect.poll(() => selected("B")).toBe(true);
    await expect.poll(() => document.activeElement).toBe(byId("b"));
  });

  it("requestSubmit() some time after the click", async () => {
    render(
      <Checked
        on={(form, when) => when === "button" && setTimeout(() => form.requestSubmit(), 50)}
      />,
    );
    await user.click(byId("other"));
    await expect.poll(() => selected("B")).toBe(true);
  });

  it("typing that goes on while the tab is on its way stays in its field", async () => {
    const answer = deferred();
    onCleanup(() => answer.resolve());
    render(
      <Native>
        <input name="top" data-testid="top" />
        <Tabs.Root defaultValue="A" valueChangeAction={() => answer.promise} data-testid="root">
          <Tabs.List aria-label="t">
            <Tabs.Tab value="A">A</Tabs.Tab>
            <Tabs.Tab value="B">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="A">a</Tabs.Panel>
          <Tabs.Panel value="B" keepMounted>
            <input name="b" data-testid="b" required />
          </Tabs.Panel>
        </Tabs.Root>
        {save}
      </Native>,
    );
    await user.click(byId("top"));
    await user.keyboard("{Enter}");
    await expect.poll(() => byId("root").hasAttribute("data-pending")).toBe(true);
    await user.keyboard("hel");
    answer.resolve();
    await expect.poll(() => byId("b").checkVisibility()).toBe(true);
    await sleep(50);
    await user.keyboard("lo");
    expect([byId("top").value, byId("b").value]).toEqual([typing, ""]);
  });
});

describe("which Tabs", () => {
  const shown = (id: string) => byId(id).checkVisibility();
  /** Hidden by the `hidden` attribute; `false` for an `<Activity>`. */
  const plain = (id: string) => {
    expect(shown(id)).toBe(false);
    return byId(id).closest("[role=tabpanel][hidden]") !== null;
  };
  const input = (id: string) => <input name={id} data-testid={id} defaultValue={id} />;

  it("one without a form, one with a form in its panel, and the Tabs in that form", async () => {
    render(
      <Tabs.Root defaultValue="1">
        <Tabs.Panel value="1">
          <Native>
            <Sections a={input("inner")} keepMounted />
            {save}
          </Native>
        </Tabs.Panel>
        <Tabs.Panel value="2" keepMounted>
          {input("outer")}
        </Tabs.Panel>
      </Tabs.Root>,
    );
    await expect.poll(() => byId("outer")).not.toBeNull();
    expect(plain("outer")).toBe(false);
    expect(plain("inner")).toBe(true);
    pressSave();
    expect(posts).toEqual([{ inner: "inner", b: "b" }]);
  });

  it("Tabs in a hidden panel, and in the visible one", async () => {
    const inner = (id: string) => (
      <Tabs.Root defaultValue="x">
        <Tabs.Panel value="x">{input(`${id}1`)}</Tabs.Panel>
        <Tabs.Panel value="y" keepMounted>
          {input(`${id}2`)}
        </Tabs.Panel>
      </Tabs.Root>
    );
    render(
      <Native>
        <Sections a={inner("p")} keepMounted>
          {inner("q")}
        </Sections>
        {save}
      </Native>,
    );
    for (const id of ["p1", "p2", "q2"]) expect(plain(id)).toBe(true);
    pressSave();
    expect(posts).toEqual([{ p1: "p1", p2: "p2", b: "b", q1: "q1", q2: "q2" }]);
  });

  it.each(["<form>", "Form.Root"])("one in a portal out of a %s", async (kind) => {
    const target = document.body.appendChild(document.createElement("div"));
    onCleanup(() => target.remove());
    const children = (
      <>
        {createPortal(<Sections a={input("a")} keepMounted />, target)}
        <input name="in" defaultValue="in" />
        {save}
      </>
    );
    render(
      kind === "<form>" ? (
        <Native>{children}</Native>
      ) : (
        <Form.Root action={post} autoReset={false}>
          {children}
        </Form.Root>
      ),
    );
    await expect.poll(() => byId("a")).not.toBeNull();
    expect(plain("a")).toBe(false);
    pressSave();
    await posted({ in: "in" });
  });

  it("one in a Dialog.Form", async () => {
    render(
      <Dialog.Root defaultOpen>
        <Dialog.Popup aria-label="d">
          <Dialog.Form action={post} closeOnSettle={false}>
            <Sections a={input("a")} keepMounted />
            {save}
          </Dialog.Form>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await expect.poll(() => shown("b")).toBe(true);
    expect(plain("a")).toBe(true);
    pressSave();
    await posted({ a: "a", b: "b" });
  });

  it("one in a shadow tree, with a form in it", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    const container = host
      .attachShadow({ mode: "open" })
      .appendChild(document.createElement("div"));
    const { unmount } = render(<Record />, { container });
    onCleanup(() => host.remove());
    onCleanup(unmount);
    container.querySelector<HTMLElement>("button[type=submit]")!.click();
    expect(posts).toEqual([{ id: "1", a: "a1", b: "b" }]);
  });

  it.each([false, true])(
    "the form is found after the first render: nothing mounts twice (StrictMode: %s)",
    async (strict) => {
      const mounts: string[] = [];
      function Mount({ id }: { id: string }) {
        useState(() => void mounts.push(id));
        return null;
      }
      const ui = (
        <Native>
          <Sections a={<Mount id="a" />} keepMounted>
            <Mount id="b" />
          </Sections>
        </Native>
      );
      render(strict ? <StrictMode>{ui}</StrictMode> : ui);
      await sleep(50);
      expect(mounts.toSorted()).toEqual(strict ? ["a", "a", "b", "b"] : ["a", "b"]);
    },
  );
});

describe("what goes on in a hidden panel", () => {
  it.each([true, false])("effects, in a form: %s", async (inForm) => {
    const log: string[] = [];
    function Effects() {
      useEffect(() => {
        log.push("on");
        return () => void log.push("off");
      }, []);
      return a;
    }
    const tabs = <Sections a={<Effects />} />;
    render(inForm ? <Native>{tabs}</Native> : tabs);
    await visit();
    expect(log).toEqual(inForm ? ["on"] : ["on", "off"]);
  });

  it.each(["Button", "useTransition"])(
    "an action pending in it (%s) holds neither a submission nor the way back",
    async (how) => {
      const action = deferred();
      onCleanup(() => action.resolve());
      function Own() {
        const [pending, start] = useTransition();
        return (
          <button type="button" data-testid="go" onClick={() => start(() => action.promise)}>
            {String(pending)}
          </button>
        );
      }
      const button = (
        <Button data-testid="go" action={() => action.promise}>
          go
        </Button>
      );
      render(
        <Native>
          <Sections
            a={
              <>
                {a}
                {how === "Button" ? button : <Own />}
              </>
            }
          />
          {save}
        </Native>,
      );
      await visit();
      // While it is hidden, as by a timer.
      byId("go").click();
      await sleep(50);
      pressSave();
      expect(posts).toEqual([{ a: "a", b: "b" }]);
      tab("A").click();
      await expect.poll(() => byId("a").checkVisibility()).toBe(true);
    },
  );

  // The price (5.4): it is shown content for React.
  describe("it loads something", () => {
    function setup(where: "around the page" | "in the panel") {
      const data = deferred<string>();
      onCleanup(() => data.resolve("a2"));
      const Loads = ({ id }: { id: string }) => (
        <input name="a" data-testid="a" value={id === "1" ? "a1" : use(data.promise)} readOnly />
      );
      const field = (id: string) =>
        where === "in the panel" ? (
          <Suspense fallback={<p data-testid="inside">loading</p>}>
            <Loads id={id} />
          </Suspense>
        ) : (
          <Loads id={id} />
        );
      render(
        <Suspense fallback={<p data-testid="outside">loading</p>}>
          <Record field={field} />
        </Suspense>,
      );
      return data;
    }
    const page = () => byId("b").checkVisibility();

    it("in an ordinary update: the fallback around the page", async () => {
      const data = setup("around the page");
      show("2");
      await expect.poll(() => byId("outside")).not.toBeNull();
      expect(page()).toBe(false);
      data.resolve("a2");
      await expect.poll(page).toBe(true);
      pressSave();
      expect(posts).toEqual([{ id: "2", a: "a2", b: "b" }]);
    });

    it("in a transition: the page stays as it is, and so does what it posts", async () => {
      const data = setup("around the page");
      startTransition(() => show("2"));
      await sleep(100);
      expect(byId("outside")).toBeNull();
      expect(page()).toBe(true);
      pressSave();
      data.resolve("a2");
      await onScreen("2");
      pressSave();
      expect(posts).toEqual([
        { id: "1", a: "a1", b: "b" },
        { id: "2", a: "a2", b: "b" },
      ]);
    });

    it("with a boundary in the panel: the page goes on", async () => {
      const data = setup("in the panel");
      show("2");
      await onScreen("2");
      expect(byId("inside").checkVisibility()).toBe(false);
      expect(page()).toBe(true);
      data.resolve("a2");
      await expect.poll(() => byId("a").value).toBe("a2");
      pressSave();
      expect(posts).toEqual([{ id: "2", a: "a2", b: "b" }]);
    });
  });

  // The limit of 5.4 point 5: a Viewport belongs outside the Tabs.
  it("a toast in it runs out unseen", async () => {
    const manager = createToastManager();
    render(
      <Native>
        <Sections
          a={
            <>
              {a}
              <Toast.Viewport manager={manager}>
                {({ toasts }) =>
                  toasts.map((toast) => (
                    <Toast.Root key={toast.id} toast={toast} data-testid="toast">
                      <Toast.Title />
                    </Toast.Root>
                  ))
                }
              </Toast.Viewport>
            </>
          }
        />
      </Native>,
    );
    await visit();
    manager.add({ title: "Saved", duration: 200 });
    await expect.poll(() => byId("toast")).not.toBeNull();
    expect(byId("toast").checkVisibility()).toBe(false);
    await expect.poll(() => byId("toast")).toBeNull();
  });
});

describe("hidden for the user", () => {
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
    "with author CSS of `display: %s`, from the first commit on",
    async (css) => {
      const stop = watch(["a"]);
      render(
        <>
          <style>{`[role=tabpanel] { display: ${css}; }`}</style>
          <Record />
        </>,
      );
      show("2");
      await onScreen("2");
      await clickSave();
      await sleep(50);
      expect(stop()).toEqual([""]);
      // Its own style again.
      await user.click(tab("A"));
      await expect.poll(() => byId("a").checkVisibility()).toBe(true);
      expect(byId("panel-A").style.display).toBe("");
      const later = watch(["a"]);
      await user.click(tab("B"));
      await expect.poll(() => byId("a").checkVisibility()).toBe(false);
      await sleep(50);
      expect(later().at(-1)).toBe("");
      expect(later()).toHaveLength(2);
    },
  );

  it("the panel's own `style` comes back with it", async () => {
    render(
      <Native>
        <Tabs.Root defaultValue="B">
          <Tabs.List aria-label="t">
            <Tabs.Tab value="A">A</Tabs.Tab>
            <Tabs.Tab value="B">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="A" keepMounted style={{ display: "flex" }} data-testid="panel-A" />
          <Tabs.Panel value="B">b</Tabs.Panel>
        </Tabs.Root>
      </Native>,
    );
    for (let i = 0; i < 2; i++) {
      expect(byId("panel-A").checkVisibility()).toBe(false);
      expect(byId("panel-A").hidden).toBe(true);
      await user.click(tab("A"));
      await expect.poll(() => byId("panel-A").style.display).toBe("flex");
      expect(byId("panel-A").hidden).toBe(false);
      await user.click(tab("B"));
      await expect.poll(() => byId("panel-A").style.display).toBe("none");
    }
  });

  it("an effect in it cannot take the focus", async () => {
    function Focus() {
      const ref = useRef<HTMLInputElement>(null);
      useLayoutEffect(() => ref.current!.focus(), []);
      return <input name="a" ref={ref} />;
    }
    const focused = vi.fn();
    document.addEventListener("focusin", focused);
    onCleanup(() => document.removeEventListener("focusin", focused));
    render(
      <>
        <style>{`[role=tabpanel] { display: block; }`}</style>
        <Record field={() => <Focus />} />
      </>,
    );
    await sleep(50);
    expect(focused).not.toHaveBeenCalled();
  });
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
      await clickSave();
      await posted({ a: "a" });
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

// The page's own handler of the first `invalid` event mounts a control before the others hear theirs.
describe("a control that is mounted while the form is validated", () => {
  const first = {
    "onInvalidCapture of the form": "form",
    "onInvalid of a plain input": "input",
  } as const;
  const ways = {
    "a click": () => user.click(screen.getByRole("button", { name: "Save" })),
    Enter: async () => {
      byId("text").focus();
      await user.keyboard("{Enter}");
    },
    "requestSubmit()": () => user.click(byId("other")),
  };
  const cases = Object.keys(first).flatMap((who) => Object.keys(ways).map((way) => [who, way]));

  function Mounting({ who, children }: { readonly who: string; readonly children: ReactNode }) {
    const [mounted, setMounted] = useState(false);
    const mount = () => flushSync(() => setMounted(true));
    const by = first[who as keyof typeof first];
    return (
      <form
        onInvalidCapture={by === "form" ? mount : undefined}
        onInput={(event) => void event.currentTarget.checkValidity()}
        onSubmit={(event) => {
          event.preventDefault();
          posts.push({});
        }}
      >
        {mounted && <input name="new" data-testid="new" />}
        {by === "input" && (
          <input
            name="plain"
            required
            onInvalid={(event) => {
              event.preventDefault();
              mount();
            }}
          />
        )}
        <input name="text" data-testid="text" />
        {children}
        {save}
        <button
          type="button"
          data-testid="other"
          onClick={(event) => event.currentTarget.form!.requestSubmit()}
        />
      </form>
    );
  }

  it.each(cases)("%s, a Listbox, %s", async (who, way) => {
    render(
      <Mounting who={who!}>
        <Field.Root name="b" required>
          <Listbox.Root>
            <Listbox.List data-testid="list">
              <Listbox.Option value="1">One</Listbox.Option>
            </Listbox.List>
          </Listbox.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
      </Mounting>,
    );
    await sleep(50);
    await ways[way as keyof typeof ways]();
    await expect.poll(() => byId("list").contains(document.activeElement)).toBe(true);
    expect(byId("new")).not.toBeNull();
    expect(byId("error").textContent).not.toBe("");
    // The check in `onInput` right after it is a script's.
    await user.click(byId("text"));
    await user.keyboard("hello");
    await sleep(50);
    expect(byId("text").value).toBe("hello");
    expect(document.activeElement).toBe(byId("text"));
    expect(posts).toEqual([]);
  });

  it.each(Object.keys(ways))(
    "onInvalidCapture of the form, a Field in a hidden panel, %s",
    async (way) => {
      render(
        <Mounting who="onInvalidCapture of the form">
          <Tabs.Root defaultValue="A">
            <Tabs.List aria-label="t">
              <Tabs.Tab value="A">A</Tabs.Tab>
              <Tabs.Tab value="B">B</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="A">A</Tabs.Panel>
            <Tabs.Panel value="B" keepMounted>
              <Field.Root name="b" required>
                <Field.Control data-testid="b" />
                <Field.Error data-testid="error" />
              </Field.Root>
            </Tabs.Panel>
          </Tabs.Root>
        </Mounting>,
      );
      await sleep(50);
      await ways[way as keyof typeof ways]();
      await expect.poll(() => selected("B")).toBe(true);
      await expect.poll(() => document.activeElement).toBe(byId("b"));
      expect(byId("error").textContent).not.toBe("");
      expect(posts).toEqual([]);
    },
  );

  it("a check in the task of a refused submission is a script's", async () => {
    render(
      <Mounting who="onInvalidCapture of the form">
        <Field.Root name="b" required>
          <Field.Control data-testid="b" />
          <Field.Error />
        </Field.Root>
      </Mounting>,
    );
    await sleep(50);
    byId("text").focus();
    const results: boolean[] = [];
    const last = (event: Event) => void results.push(event.defaultPrevented);
    byId("b").addEventListener("invalid", last);
    form().requestSubmit();
    form().checkValidity();
    byId("b").removeEventListener("invalid", last);
    expect(results).toEqual([true, false]);
  });
});
