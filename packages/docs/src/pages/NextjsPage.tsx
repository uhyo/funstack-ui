import { CodeBlock } from "../components/CodeBlock.js";
import { ConceptExample, Term } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";

export function NextjsPage() {
  return (
    <DocPage
      title="Next.js App Router"
      description="Using FUNSTACK UI with the Next.js App Router: the React canary it runs, Server Functions as action props (not in the server render, not for reads, dispatched one at a time, errors redacted in production), a toast and form errors in a dialog, Cache Components, and its string CSP nonce."
    >
      <p className="page-intro">
        FUNSTACK UI needs no setup for the Next.js App Router: import the parts from their subpaths
        in Server and Client Components, as on{" "}
        <a href="/concepts/server-components">Server Components</a>. This page covers the places
        where Next.js behaviour changes how you use the library. The numbers and messages below were
        measured in a test app with Next.js 16.4.6 (Turbopack, <code>cacheComponents</code> on) and{" "}
        <code>@funstack/ui</code> 0.1.0-beta.0.
      </p>

      <h3 id="react-version">React version</h3>
      <p>
        The App Router does not run the <code>react</code> and <code>react-dom</code> packages you
        installed. It runs the React canary build that Next.js ships inside its own package (
        <code>next/dist/compiled/react</code>);{" "}
        <a href="https://nextjs.org/blog/next-16">the Next.js 16 release notes</a> say so. Next.js
        16.4.6 ships <code>19.3.0-canary-278794d7-20261002</code>.
      </p>
      <p>
        That works. By semver a <code>19.3.0-canary-…</code> prerelease sorts before{" "}
        <code>19.3.0</code>, so strictly it is outside the library's <code>&gt;=19.3.0</code> peer
        range, but it has every React 19.3 feature the library uses. Install <code>react</code> and{" "}
        <code>react-dom</code> 19.3 or later anyway (<code>create-next-app</code> does): the peer
        dependency is then satisfied, and tools that import React directly, such as a test runner,
        use them.
      </p>

      <h3 id="server-functions">Server Functions</h3>
      <p>
        A <Term id="server-function">Server Function</Term> is a function marked with{" "}
        <code>"use server"</code> (at the top of its file or of its body): it runs on the server,
        and the browser calls it over the network. Next.js calls one used for a mutation a Server
        Action. A Server Function can be passed directly to any{" "}
        <a href="/concepts/action-props#action">action</a> prop, from a Server Component too (see{" "}
        <a href="/concepts/server-components#actions-from-the-server">Actions from the server</a>
        ). In Next.js four things follow from how it calls them.
      </p>

      <h4 id="not-in-render">Not during the server render</h4>
      <p>
        Next.js refuses a Server Function call while it renders a page on the server. The call
        throws:
      </p>
      <CodeBlock language="bash">{`Error: Server Functions cannot be called during initial render. This would create a fetch waterfall. Try to use a Server Component to pass data to Client Components instead.`}</CodeBlock>
      <p>
        This matters for content that reads a promise with <code>use()</code> and is visible at
        first: the selected tab's panel, an item that starts open. It renders on the server, so it
        cannot start its read with a Server Function. Start that read in a Server Component and pass
        the promise down as a prop; content shown later loads on the client (next section).
      </p>
      <ConceptExample component="Tabs" href="/components/tabs">
        <p>
          The first panel's text comes from the Server Component as a promise. The other panels load
          theirs when their tab is chosen. The <code>&lt;Suspense&gt;</code> boundary is above the
          Tabs, so a switch to a panel that is still loading keeps the old panel on screen.
        </p>
        <CodeBlock>{`// app/versions/page.tsx: a Server Component
import { Suspense } from "react";
import { connection } from "next/server";
import { getVersionText } from "@/lib/versions";
import { VersionTabs } from "./VersionTabs";

export default function Page() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Versions />
    </Suspense>
  );
}

async function Versions() {
  await connection(); // request-time data (see Cache Components below)
  return <VersionTabs firstText={getVersionText("v3")} />; // a promise, not awaited
}`}</CodeBlock>
        <CodeBlock>{`// app/versions/VersionTabs.tsx
"use client";
import { use } from "react";
import { Tabs } from "@funstack/ui/tabs";
import { loadVersionText } from "@/lib/client-reads"; // fetch, see the next section

function VersionText({ id, initial }: { id: string; initial?: Promise<string> }) {
  return <p>{use(initial ?? loadVersionText(id))}</p>;
}

export function VersionTabs({ firstText }: { firstText: Promise<string> }) {
  return (
    <Tabs.Root defaultValue="v3">
      <Tabs.List aria-label="Versions">
        <Tabs.Tab value="v3">v3</Tabs.Tab>
        <Tabs.Tab value="v2">v2</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="v3"><VersionText id="v3" initial={firstText} /></Tabs.Panel>
      <Tabs.Panel value="v2"><VersionText id="v2" /></Tabs.Panel>
    </Tabs.Root>
  );
}`}</CodeBlock>
      </ConceptExample>

      <h4 id="reads">Reads: fetch a Route Handler</h4>
      <p>
        Do not use a Server Function to load data in a client render either (a promise for{" "}
        <code>use()</code> in a panel, a popup or a card). Next.js documents Server Functions for
        mutations, and calling one updates its router. In the test app this had two effects:
      </p>
      <ul>
        <li>
          React logged{" "}
          <code>Cannot update a component (Router) while rendering a different component</code> for
          each component that started the call.
        </li>
        <li>
          A Tabs switch whose panel started the call ran its view transition with no{" "}
          <a href="/concepts/transitions">transition types</a>. A Panel <code>transition</code> map
          keyed on <code>fsui-tabs-next</code> then fell through to its <code>default</code>, and
          the panels did not slide. With the read moved to a Route Handler, the same switch carried{" "}
          <code>fsui-tabs</code> and <code>fsui-tabs-next</code>.
        </li>
      </ul>
      <p>
        A <Term id="route-handler">Route Handler</Term> is a Next.js <code>route.ts</code> file that
        exports a function per HTTP method. Serve client reads from one, and read it with{" "}
        <code>fetch</code>. Keep one promise per key, so that a render that runs again reads the
        same promise:
      </p>
      <CodeBlock>{`// app/api/version/route.ts
import { connection } from "next/server";
import { getVersionText } from "@/lib/versions";

export async function GET(request: Request) {
  await connection(); // never prerendered (see Cache Components below)
  const id = new URL(request.url).searchParams.get("id") ?? "";
  return Response.json({ text: await getVersionText(id) });
}`}</CodeBlock>
      <CodeBlock>{`// lib/client-reads.ts
const texts = new Map<string, Promise<string>>();

export function loadVersionText(id: string): Promise<string> {
  let text = texts.get(id);
  if (text === undefined) {
    text = fetch(\`/api/version?id=\${encodeURIComponent(id)}\`)
      .then((response) => response.json())
      .then((data: { text: string }) => data.text);
    texts.set(id, text);
  }
  return text;
}`}</CodeBlock>

      <h4 id="one-at-a-time">Next.js runs them one at a time</h4>
      <p>
        <a href="https://nextjs.org/docs/app/guides/server-actions">
          Next.js dispatches Server Actions one at a time per client
        </a>
        : a call waits until the one before it has finished. React, for its part,{" "}
        <a href="/concepts/action-props#pending-actions-hold-transitions">
          holds every transition in the app while any action is pending
        </a>
        : every part with an action prop, every controlled part and your own navigations wait. A
        Server Function passed directly to an action prop returns a promise and is awaited, so its
        action is pending for as long as Next.js takes to run it, including the time it waits in the
        queue. An uncontrolled part with no action prop (a menu with no{" "}
        <code>openChangeAction</code>) is not held: it opens while the save runs. Measured in the
        test app (<code>next dev</code>, Chromium), before parts without an action stopped being
        held:
      </p>
      <ul>
        <li>
          A Toggle whose Server Function took 300 to 1000 ms, then a click on a menu's Trigger at
          once: the Trigger showed <code>data-open</code> immediately, and the menu appeared 1350 ms
          later, when the save settled. A menu with no <code>openChangeAction</code> now opens at
          once; one with an <code>openChangeAction</code> still waits.
        </li>
        <li>
          Five quick clicks on the Items of a ToggleGroup whose Server Function took about 700 ms:
          each Item showed its new state at once, and the group carried <code>data-pending</code>{" "}
          for 3.7 s, while Next.js ran the five saves one after another. Every part on the held side
          waited as long.
        </li>
      </ul>
      <p>Choose per control:</p>
      <ul>
        <li>
          <strong>Pass the Server Function directly when the UI should wait for it.</strong> The
          control shows <code>data-pending</code>, rolls back if the call fails, and a failure
          reaches an Error Boundary. Use it for a setting in a menu, a Dialog or AlertDialog action
          that must succeed before the dialog closes, a form submission.
        </li>
        <li>
          <strong>
            Wrap it as <code>{"(v) => { void fn(v); }"}</code> when the UI should not wait
          </strong>
          : toolbars, toggles the user presses quickly, anything that saves in the background. The
          action settles at once, so nothing is held; Next.js still runs the calls in order. You
          give up <code>data-pending</code>, rollback and the Error Boundary: catch the rejection
          yourself (see{" "}
          <a href="/concepts/action-props#await-only">
            Return the promise only when the UI must wait for it
          </a>
          ).
        </li>
      </ul>
      <p>
        A Server Component can only pass the Server Function itself, not a function that wraps it.
        Write the wrapper in a Client Component:
      </p>
      <CodeBlock>{`"use client";
import { ToggleGroup } from "@funstack/ui/toggle-group";
import { toast } from "@funstack/ui/toast";
import { saveTextStyles } from "./actions"; // "use server"

export function TextStyles({ initial }: { initial: string[] }) {
  return (
    <ToggleGroup.Root
      aria-label="Text style"
      defaultValue={initial}
      // Not awaited: the action settles at once and holds nothing.
      valueChangeAction={(next, details) => {
        void saveTextStyles(next, details).catch(() => {
          toast({ title: "Could not save the text style", type: "error" });
        });
      }}
    >
      <ToggleGroup.Item value="bold">Bold</ToggleGroup.Item>
      <ToggleGroup.Item value="italic">Italic</ToggleGroup.Item>
    </ToggleGroup.Root>
  );
}`}</CodeBlock>

      <h4 id="errors-in-production">Thrown errors are redacted in production</h4>
      <p>
        When a Server Function throws, the action rejects and the error reaches the nearest Error
        Boundary. Under <code>next dev</code> the boundary receives your message. In a production
        build the server leaves the message out, and the boundary receives the minified React error
        #441, whose full text is:
      </p>
      <CodeBlock language="bash">{`An error occurred in the Server Components render. The specific message is omitted in production builds to avoid leaking sensitive details. A digest property is included on this error instance which may provide additional details about the nature of the error.`}</CodeBlock>
      <p>
        A thrown error is still right for &quot;something went wrong&quot;. For a failure the user
        should read, return it as a result instead, and wrap the Server Function on the client: show
        the message, then call{" "}
        <a href="/concepts/action-props#reject-server">
          <code>details.reject()</code>
        </a>{" "}
        so that the control rolls back without an Error Boundary.
      </p>
      <CodeBlock>{`// app/actions.ts
"use server";
export async function setPinned(id: string, pinned: boolean) {
  if (!(await canPin(id))) return { ok: false, message: "Only owners can pin a note." } as const;
  await db.notes.update(id, { pinned });
  return { ok: true } as const;
}`}</CodeBlock>
      <CodeBlock>{`"use client";
<Toggle
  defaultPressed={note.pinned}
  pressedChangeAction={async (pressed, details) => {
    const result = await setPinned(note.id, pressed);
    if (!result.ok) {
      toast({ title: result.message, type: "error" });
      details.reject(); // roll back, no Error Boundary
    }
  }}
>
  Pin
</Toggle>`}</CodeBlock>

      <h3 id="dialog-toast">A dialog that saves and reports with a toast</h3>
      <p>
        A common shape: a dialog with a form whose Server Function saves, a toast that reports the
        result, and a dialog that stays open with the errors when the save fails. It combines{" "}
        <code>Dialog.Form</code> rendered as <code>Form.Root</code> (
        <a href="/components/field#dialog-form">Field and Form: in a Dialog</a>), a{" "}
        <code>useActionState</code> inside the Popup, and <code>toast.promise</code> (
        <a href="/components/toast">Toast</a>, with a <code>Toast.Viewport</code> rendered once in
        your layout). Two facts decide how they fit:
      </p>
      <ul>
        <li>
          The Server Function <strong>returns</strong> its failure (see{" "}
          <a href="#errors-in-production">above</a>), so the promise fulfils either way.{" "}
          <code>toast.promise</code> shows its <code>error</code> toast only for a rejection: turn a
          failed result into one.
        </li>
        <li>
          <code>toast.promise</code> with an <code>error</code> option <strong>resolves</strong>{" "}
          when its promise rejects (the toast is the handler). Its result cannot keep the dialog
          open. The form state does: a result with <code>errors</code> or <code>error</code> keeps
          the dialog open, focuses the first errored field or announces the form-level message, and
          one with neither closes it.
        </li>
      </ul>
      <CodeBlock>{`// app/actions.ts
"use server";
export type InviteResult =
  | { ok: true; count: number }
  | { ok: false; errors?: Record<string, string>; error?: string };

export async function invite(formData: FormData): Promise<InviteResult> {
  const emails = String(formData.get("emails") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (emails.length === 0) return { ok: false, errors: { emails: "Enter at least one address." } };
  if (!(await mailer.available())) return { ok: false, error: "Invites are unavailable. Try again." };
  await mailer.invite(emails);
  return { ok: true, count: emails.length };
}`}</CodeBlock>
      <CodeBlock>{`// app/InviteDialog.tsx
"use client";
import { useActionState } from "react";
import { Dialog } from "@funstack/ui/dialog";
import { Field } from "@funstack/ui/field";
import { Form } from "@funstack/ui/form";
import type { FieldErrorValue, FormErrors } from "@funstack/ui/form";
import { toast } from "@funstack/ui/toast";
import { invite } from "./actions";

type State = { errors?: FormErrors; error?: FieldErrorValue };

async function submit(_previous: State, formData: FormData): Promise<State> {
  // Until the result says otherwise: a Server Function that throws keeps the dialog open too.
  let state: State = { error: "The invites could not be sent. Try again." };
  await toast.promise(
    invite(formData).then((result) => {
      if (result.ok) {
        state = {};
        return result;
      }
      state = { errors: result.errors, error: result.error };
      throw new Error(result.error ?? "Check the highlighted field.");
    }),
    {
      pending: { title: "Sending invites…" },
      success: (result) => ({ title: \`Invited \${result.count}\`, type: "success" }),
      error: (reason) => ({
        title: "Could not send the invites",
        description: reason instanceof Error ? reason.message : undefined,
        type: "error",
      }),
    },
  );
  return state; // {} closes the dialog; errors or error keep it open
}

function InviteForm() {
  // Inside the Popup: each open starts without the last errors.
  const [state, formAction] = useActionState(submit, {});
  return (
    <Dialog.Form action={formAction} render={<Form.Root errors={state.errors} error={state.error} />}>
      <Form.Error />
      <Field.Root name="emails" required>
        <Field.Label>Email addresses</Field.Label>
        <Field.Control />
        <Field.Error />
      </Field.Root>
      <Dialog.Close value="cancel">Cancel</Dialog.Close>
      <Form.Submit value="invite">Invite</Form.Submit>
    </Dialog.Form>
  );
}

export function InviteDialog() {
  return (
    <Dialog.Root defaultOpen={false}>
      <Dialog.Trigger>Invite people</Dialog.Trigger>
      <Dialog.Popup>
        <Dialog.Title>Invite people</Dialog.Title>
        <InviteForm />
      </Dialog.Popup>
    </Dialog.Root>
  );
}`}</CodeBlock>
      <p>
        A field error (&quot;Enter at least one address&quot;) blocks resubmitting the same value
        until it is edited; a form-level <code>error</code> allows the retry (
        <a href="/components/field#form-level-errors">Form-level errors</a>). Here both also show an
        error toast.
      </p>

      <h3 id="cache-components">Cache Components</h3>
      <p>
        <code>create-next-app</code> turns on <code>cacheComponents</code>. The library needs no
        configuration for it; the rules you meet are Next.js rules:
      </p>
      <ul>
        <li>
          A Server Component that reads data at request time (cookies, or uncached data after{" "}
          <code>await connection()</code> from <code>next/server</code>) must render inside a{" "}
          <code>&lt;Suspense&gt;</code> boundary; Next.js reports an error otherwise.
        </li>
        <li>
          A <code>GET</code> Route Handler is prerendered at build time like a page. One that serves
          client reads must call <code>await connection()</code> before it reads the request, as in{" "}
          <a href="#reads">Reads</a>. In the test app, a handler that did not read the request kept
          answering with its build-time response until it awaited <code>connection()</code>.
        </li>
      </ul>

      <h3 id="csp">Content Security Policy</h3>
      <p>
        Next.js gives React the nonce as a string, which leaves the library's server-rendered{" "}
        <code>&lt;style&gt;</code> elements without it. Allow them by hash and render{" "}
        <code>CSPProvider</code> without <code>nonce</code>: see{" "}
        <a href="/concepts/content-security-policy#framework-nonce">
          What your framework passes to React
        </a>
        .
      </p>
    </DocPage>
  );
}
