// proto dev/gaps: a form around Tabs. What a hidden panel's fields do, and the submit attempt.
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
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
  root.unmount();
  host.remove();
  expect({ customShown, hidden, attempt }).toEqual("see");
});
