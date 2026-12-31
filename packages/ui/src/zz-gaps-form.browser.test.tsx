// proto dev/gaps: a form around Tabs. What a hidden panel's fields do, and the submit attempt.
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Checkbox } from "./checkbox/index.js";
import { Field } from "./field/index.js";
import { Tabs } from "./tabs/index.js";
import { TextField } from "./text-field/index.js";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function App({ submitted }: { submitted: (d: FormData) => void }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submitted(new FormData(e.currentTarget));
      }}
    >
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="t">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a">
          <Field.Root name="code" validate={(v) => (v === "bad" ? "Not this one" : null)}>
            <Field.Label>code</Field.Label>
            <Field.Control data-testid="code" />
            <Field.Error data-testid="code-error" />
          </Field.Root>
          <Field.Root name="req">
            <Field.Label>req</Field.Label>
            <Field.Control data-testid="req" required />
            <Field.Error data-testid="req-error" />
          </Field.Root>
          <Checkbox name="agree" aria-label="agree" data-testid="agree" />
          <TextField
            aria-label="title"
            data-testid="title"
            defaultValue="saved"
            valueCommitAction={async (_n, d) => {
              await sleep(300);
              d.keepDraft("refused");
            }}
          />
        </Tabs.Panel>
        <Tabs.Panel value="b">
          <input name="inb" defaultValue="b" />
          <button type="reset">Reset</button>
          <button type="submit">Save</button>
        </Tabs.Panel>
      </Tabs.Root>
    </form>
  );
}

it("gaps: a form around Tabs, fields of a hidden panel", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let data: FormData | null = null;
  root.render(<App submitted={(d) => (data = d)} />);
  await sleep(100);
  const q = (s: string) => host.querySelector(s) as HTMLInputElement;
  const tab = (i: number) => host.querySelectorAll("[role=tab]")[i] as HTMLElement;
  // 1. A `validate` error, and a TextField left by the click on the other tab, refused later.
  await userEvent.fill(q("[data-testid=code]"), "bad");
  await userEvent.fill(q("[data-testid=title]"), "typed");
  const customShown = q("[data-testid=code]").validity.customError;
  await userEvent.click(tab(1));
  await sleep(500);
  const hidden = {
    custom: q("[data-testid=code]").validity.customError,
    required: q("[data-testid=req]").validity.valueMissing,
  };
  // 2. The submit attempt from tab B.
  await userEvent.click(host.querySelector("button[type=submit]") as HTMLElement);
  await sleep(300);
  const attempt = {
    submitted: data !== null,
    selected: tab(0).getAttribute("aria-selected"),
    focus: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName,
    reqError: host.querySelector("[data-testid=req-error]")?.textContent ?? null,
    codeError: host.querySelector("[data-testid=code-error]")?.textContent ?? null,
    customBack: q("[data-testid=code]").validity.customError,
    title: q("[data-testid=title]").value,
    titleUnsaved: q("[data-testid=title]").hasAttribute("data-unsaved"),
  };
  // 3. Reset from tab B: a library control and a native one in the hidden panel.
  await userEvent.fill(q("[data-testid=req]"), "x");
  await userEvent.click(q("[data-testid=agree]"));
  await userEvent.click(tab(1));
  await sleep(500);
  await userEvent.click(host.querySelector("button[type=reset]") as HTMLElement);
  await sleep(200);
  const whileHidden = {
    title: q("[data-testid=title]").value,
    check: [...new FormData(host.querySelector("form")!).keys()].join(","),
  };
  await userEvent.click(tab(0));
  await sleep(200);
  const reset = {
    code: q("[data-testid=code]").value,
    req: q("[data-testid=req]").value,
    title: q("[data-testid=title]").value,
    titleUnsaved: q("[data-testid=title]").hasAttribute("data-unsaved"),
    codeError: host.querySelector("[data-testid=code-error]")?.textContent ?? null,
    custom: q("[data-testid=code]").validity.customError,
  };
  root.unmount();
  host.remove();
  expect({ customShown, hidden, attempt, reset, whileHidden }).toEqual({
    customShown: true,
    // Hidden: the `validate` error and the native one both still block.
    hidden: { custom: true, required: true },
    attempt: {
      submitted: false,
      selected: "true",
      focus: "code",
      reqError: "Please fill out this field.",
      codeError: "Not this one",
      customBack: true,
      // Refused 300 ms after the panel was hidden: kept.
      title: "typed",
      titleUnsaved: true,
    },
    // A reset while hidden reaches a library control when its panel shows again.
    whileHidden: { check: "code,req,inb", title: "typed" },
    reset: {
      code: "",
      req: "",
      title: "saved",
      titleUnsaved: false,
      codeError: null,
      custom: false,
    },
  });
});

it("gaps: nested Tabs and several invalid panels: the first invalid control in DOM order is shown", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let submitted = false;
  root.render(
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submitted = true;
      }}
    >
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="outer">
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b">B</Tabs.Tab>
          <Tabs.Tab value="c">C</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a">
          <Tabs.Root defaultValue="a1">
            <Tabs.List aria-label="inner">
              <Tabs.Tab value="a1">A1</Tabs.Tab>
              <Tabs.Tab value="a2">A2</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="a1">
              <input data-testid="a1" />
            </Tabs.Panel>
            <Tabs.Panel value="a2">
              <input data-testid="a2" required />
            </Tabs.Panel>
          </Tabs.Root>
        </Tabs.Panel>
        <Tabs.Panel value="b">
          <input data-testid="b" required />
        </Tabs.Panel>
        <Tabs.Panel value="c">
          <button type="submit">Save</button>
        </Tabs.Panel>
      </Tabs.Root>
    </form>,
  );
  await sleep(100);
  const tabs = () => [...host.querySelectorAll("[role=tab]")] as HTMLElement[];
  const byName = (n: string) => tabs().find((t) => t.textContent === n)!;
  // Visit everything once: A2, back to A1, B, then C.
  for (const n of ["A2", "A1", "B", "C"]) {
    await userEvent.click(byName(n));
    await sleep(150);
  }
  await userEvent.click(host.querySelector("button[type=submit]") as HTMLElement);
  await sleep(400);
  const first = {
    submitted,
    outer: byName("A").getAttribute("aria-selected"),
    inner: byName("A2")?.getAttribute("aria-selected"),
    focus: document.activeElement?.getAttribute("data-testid"),
  };
  root.unmount();
  host.remove();
  expect(first).toEqual({ submitted: false, outer: "true", inner: "true", focus: "a2" });
});
