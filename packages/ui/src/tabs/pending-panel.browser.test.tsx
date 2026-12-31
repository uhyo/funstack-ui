// Coming back to a kept panel while an action in it is pending (tabs.md 5.7). React does not reveal
// a hidden `<Activity>` whose content waits for an action, unless something visible waits for it too.
import { render, screen } from "@testing-library/react";
import { startTransition, useActionState, useOptimistic, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { leaveActEnvironment, sleep } from "../__tests__/browser-helpers.js";
import { deferred } from "../__tests__/helpers.js";
import type { Deferred } from "../__tests__/helpers.js";
import { Button } from "../button/index.js";
import { Form } from "../form/index.js";
import { Switch } from "../switch/index.js";
import { TextField } from "../text-field/index.js";
import { Tabs } from "./index.js";
import type { TabsPanelProps } from "./index.js";

let save: Deferred<void>;
beforeEach(() => {
  leaveActEnvironment();
  save = deferred();
});
afterEach(async () => {
  save.resolve();
  await sleep(30);
});

const go = () => document.querySelector<HTMLElement>("[data-testid=go]")!.click();
const kinds: Record<string, () => ReactNode> = {
  useTransition: function Kind() {
    const [pending, start] = useTransition();
    return (
      <button data-testid="go" onClick={() => start(() => save.promise)}>
        {String(pending)}
      </button>
    );
  },
  useOptimistic: function Kind() {
    const [n, setN] = useState(0);
    const [shown, show] = useOptimistic(n);
    const click = () =>
      startTransition(async () => {
        show(n + 1);
        await save.promise;
        startTransition(() => setN(n + 1));
      });
    return (
      <button data-testid="go" onClick={click}>
        {shown}
      </button>
    );
  },
  useActionState: function Kind() {
    const [n, act] = useActionState(async (p: number) => {
      await save.promise;
      return p + 1;
    }, 0);
    return (
      <button data-testid="go" onClick={() => startTransition(() => act())}>
        {n}
      </button>
    );
  },
  "<form action>": () => (
    <form action={() => save.promise}>
      <button data-testid="go">save</button>
    </form>
  ),
  "an app's startTransition": () => (
    <button data-testid="go" onClick={() => startTransition(() => save.promise)}>
      save
    </button>
  ),
  Button: () => (
    <Button data-testid="go" action={() => save.promise}>
      save
    </Button>
  ),
  Switch: () => <Switch data-testid="go" aria-label="s" checkedChangeAction={() => save.promise} />,
  "Form.Root": () => (
    <Form.Root action={() => save.promise}>
      <Form.Submit data-testid="go">save</Form.Submit>
    </Form.Root>
  ),
};

function App({
  keepMounted,
  children,
}: {
  keepMounted?: TabsPanelProps["keepMounted"];
  children: ReactNode;
}) {
  return (
    <Tabs.Root defaultValue="a">
      <Tabs.List aria-label="t">
        <Tabs.Tab value="a">A</Tabs.Tab>
        <Tabs.Tab value="b">B</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="a" data-testid="panel-a" keepMounted={keepMounted}>
        {children}
      </Tabs.Panel>
      <Tabs.Panel value="b" data-testid="panel-b" keepMounted={keepMounted}>
        b
      </Tabs.Panel>
    </Tabs.Root>
  );
}
const shown = (value: string) =>
  document.querySelector(`[data-testid=panel-${value}]`)?.checkVisibility() ?? false;
const switchTo = async (value: string) => {
  screen.getByRole("tab", { name: value.toUpperCase() }).click();
  await expect.poll(() => shown(value), { timeout: 1000 }).toBe(true);
};

describe.each([undefined, true] as const)(
  "keepMounted %s: back during the action",
  (keepMounted) => {
    it.each(Object.keys(kinds))("started in the visible panel: %s", async (kind) => {
      const Kind = kinds[kind]!;
      render(
        <App keepMounted={keepMounted}>
          <Kind />
        </App>,
      );
      await sleep(50);
      go();
      await sleep(50);
      await switchTo("b");
      await sleep(200);
      await switchTo("a");
      // And again, with the action still pending.
      await switchTo("b");
      await sleep(100);
      await switchTo("a");
    });

    // React throws at the end of the action if the content waited for it in the hidden `<Activity>`
    // (#331). Here it does not wait there (rule 1, and rule 2 for the library's own actions).
    it.each([
      ...Object.keys(kinds).map((kind) => [kind, "shown"] as const),
      ...["Button", "Switch", "Form.Root"].map((kind) => [kind, "hidden"] as const),
    ])("the page is left before the action ends: %s, started while %s", async (kind, when) => {
      const errors: unknown[] = [];
      const onError = (event: PromiseRejectionEvent | ErrorEvent) =>
        errors.push("reason" in event ? event.reason : event.error);
      window.addEventListener("unhandledrejection", onError);
      window.addEventListener("error", onError);
      try {
        const Kind = kinds[kind]!;
        const { unmount } = render(
          <App keepMounted={keepMounted}>
            <Kind />
          </App>,
        );
        await sleep(50);
        if (when === "shown") go();
        await sleep(50);
        await switchTo("b");
        await sleep(50);
        if (when === "hidden") go();
        await sleep(150);
        unmount();
        save.resolve();
        await sleep(50);
        expect(errors).toEqual([]);
      } finally {
        window.removeEventListener("unhandledrejection", onError);
        window.removeEventListener("error", onError);
      }
    });

    it.each(["Button", "Switch", "Form.Root"])(
      "started while the panel is hidden: %s",
      async (kind) => {
        const Kind = kinds[kind]!;
        render(
          <App keepMounted={keepMounted}>
            <Kind />
          </App>,
        );
        await sleep(50);
        await switchTo("b");
        await sleep(50);
        go();
        await sleep(200);
        await switchTo("a");
      },
    );
  },
);

it("started while hidden in Tabs inside the hidden panel", async () => {
  render(
    <App>
      <Tabs.Root defaultValue="x">
        <Tabs.List aria-label="inner">
          <Tabs.Tab value="x">X</Tabs.Tab>
          <Tabs.Tab value="y">Y</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="x" data-testid="panel-x">
          {kinds["Button"]!()}
        </Tabs.Panel>
        <Tabs.Panel value="y" data-testid="panel-y">
          y
        </Tabs.Panel>
      </Tabs.Root>
    </App>,
  );
  await switchTo("y");
  await switchTo("b");
  await sleep(50);
  go();
  await sleep(200);
  await switchTo("a");
  await switchTo("x");
});

// The limit of tabs.md 5.7: nothing tells the Tabs about it.
it("an app's own transition started while the panel is hidden: the other panel stays until it ends", async () => {
  const Kind = kinds["an app's startTransition"]!;
  const kept = render(
    <App>
      <Kind />
    </App>,
  );
  await switchTo("b");
  await sleep(50);
  go();
  await sleep(50);
  screen.getByRole("tab", { name: "A" }).click();
  // On one of the two panels at every moment, and on A at the end.
  for (let i = 0; i < 10; i++) {
    await sleep(20);
    expect(shown("a") || shown("b")).toBe(true);
  }
  save.resolve();
  await expect.poll(() => shown("a")).toBe(true);
  kept.unmount();

  // The way out.
  save = deferred();
  render(
    <App keepMounted={false}>
      <Kind />
    </App>,
  );
  const button = document.querySelector<HTMLElement>("[data-testid=go]")!;
  await switchTo("b");
  startTransition(() => save.promise);
  expect(button.isConnected).toBe(false);
  await sleep(50);
  await switchTo("a");
});

it("an act that waits for its turn is called while the panel is hidden", async () => {
  const calls: string[] = [];
  const first = deferred();
  const action = (next: string) => {
    calls.push(next);
    return calls.length === 1 ? first.promise : save.promise;
  };
  render(
    <App>
      <TextField aria-label="t" data-testid="t" valueCommitAction={action} />
    </App>,
  );
  const input = document.querySelector<HTMLInputElement>("[data-testid=t]")!;
  const commit = (text: string) => {
    input.focus();
    input.select();
    document.execCommand("insertText", false, text);
    input.blur();
  };
  commit("one");
  await sleep(30);
  commit("two");
  await switchTo("b");
  await sleep(100);
  expect(calls).toEqual(["one"]);
  first.resolve();
  await expect.poll(() => calls).toEqual(["one", "two"]);
  await sleep(100);
  await switchTo("a");
  expect(input.value).toBe("two");
});
