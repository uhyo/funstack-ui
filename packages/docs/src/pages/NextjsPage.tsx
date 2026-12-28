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
        FUNSTACK UI needs no setup for the Next.js App Router. Import the parts from their subpaths
        in Server and Client Components, as on{" "}
        <a href="/concepts/server-components">Server Components</a>. This page covers the places
        where Next.js changes how you use the library. It describes Next.js 16.4.
      </p>

      <h3 id="react-version">React version</h3>
      <p>
        The App Router does not run the <code>react</code> and <code>react-dom</code> packages that
        you installed. It runs a React canary build that Next.js ships inside its own package, as{" "}
        <a href="https://nextjs.org/blog/next-16">the Next.js 16 release notes</a> say. That build
        has every React 19.3 feature that the library uses.
      </p>
      <p>
        Install <code>react</code> and <code>react-dom</code> 19.3 or later anyway, as{" "}
        <code>create-next-app</code> does. This satisfies the library's peer dependency. Tools that
        import React directly, such as a test runner, also use these packages.
      </p>

      <h3 id="server-functions">Server Functions</h3>
      <p>
        A <Term id="server-function">Server Function</Term> is a function marked with{" "}
        <code>{'"use server"'}</code>. It runs on the server, and the browser calls it over the
        network. Next.js calls it a Server Action when it changes data.
      </p>
      <p>
        You can pass a Server Function directly to any{" "}
        <a href="/concepts/action-props#action">action</a> prop, also from a Server Component. See{" "}
        <a href="/concepts/server-components#actions-from-the-server">Actions from the server</a>.
        Next.js adds four rules of its own.
      </p>

      <h4 id="not-in-render">Not during the server render</h4>
      <p>
        Do not call a Server Function while a page renders on the server. Next.js refuses the call
        and throws:
      </p>
      <CodeBlock language="bash">{`Error: Server Functions cannot be called during initial render. This would create a fetch waterfall. Try to use a Server Component to pass data to Client Components instead.`}</CodeBlock>
      <p>
        This matters for content that is visible at first and reads a promise with{" "}
        <code>use()</code>, such as the panel of the selected tab. Start that read in a Server
        Component and pass the promise down as a prop. Content that is shown later loads in the
        browser, as the next section describes.
      </p>
      <ConceptExample component="Tabs" href="/components/tabs">
        <p>
          The text of the first panel comes from the Server Component as a promise. The other panels
          load theirs when the user selects their tab. The <code>{"<Suspense>"}</code> boundary is
          above the Tabs, so the old panel stays on screen while the new one loads.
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
        Do not load data with a Server Function in the browser either. Next.js intends Server
        Functions for changing data, and each call updates its router. If you call one while a panel
        renders, two things go wrong:
      </p>
      <ul>
        <li>
          React logs{" "}
          <code>Cannot update a component (Router) while rendering a different component</code>.
        </li>
        <li>
          The view transition of a Tabs switch loses its{" "}
          <a href="/concepts/transitions">transition types</a>. A <code>transition</code> map with{" "}
          <code>fsui-tabs-next</code> then uses its <code>default</code> entry, so the panels do not
          slide.
        </li>
      </ul>
      <p>
        Fetch from a <Term id="route-handler">Route Handler</Term> instead. This is a Next.js{" "}
        <code>route.ts</code> file that exports a function for each HTTP method. Keep one promise
        per key, so that a render that runs again reads the same promise:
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
          Next.js runs Server Actions one at a time per client
        </a>
        . Each call waits until the one before it has finished. If you pass a Server Function
        directly to an action prop, the action is pending for all of that time.
      </p>
      <p>
        This makes{" "}
        <a href="/concepts/action-props#pending-actions-hold-transitions">held transitions</a> wait
        longer, because React holds them while any action is pending. For example, a user clicks
        several Items of a ToggleGroup quickly. Each Item shows its new state at once, but the group
        is pending until Next.js has run all the saves in turn. A menu with an{" "}
        <code>openChangeAction</code> does not open until then. An uncontrolled menu without one
        opens at once.
      </p>

      <p>Choose for each control:</p>
      <ul>
        <li>
          <strong>Pass the Server Function directly when the UI should wait for it.</strong> The
          control shows <code>data-pending</code>, rolls back if the call fails, and passes the
          error to the <a href="/concepts/action-errors">ActionErrorProvider</a>. Use this, for
          example, for a dialog that closes only after its action succeeded.
        </li>
        <li>
          <strong>
            Wrap it as <code>{"(v) => { void fn(v); }"}</code> when the UI should not wait.
          </strong>{" "}
          Use this for toggles that the user presses quickly, and for anything that saves in the
          background. The action settles at once, so it holds nothing, and Next.js still runs the
          calls in order. You give up <code>data-pending</code>, the rollback and the error report,
          so <a href="/concepts/action-props#await-only">catch the rejection yourself</a>.
        </li>
      </ul>
      <p>
        Write the wrapper in a Client Component. A Server Component can pass only the Server
        Function itself:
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
        In a production build, the browser does not receive the message of an error that a Server
        Function threw, so the <a href="/concepts/action-errors">ActionErrorProvider</a> and an
        Error Boundary cannot show it. Under <code>next dev</code>, they can. In production, they
        get this text instead:
      </p>
      <CodeBlock language="bash">{`An error occurred in the Server Components render. The specific message is omitted in production builds to avoid leaking sensitive details. A digest property is included on this error instance which may provide additional details about the nature of the error.`}</CodeBlock>
      <p>
        A thrown error is still right for "something went wrong". For a failure that the user should
        read, return it as a result. Wrap the Server Function on the client, show the message, and
        call{" "}
        <a href="/concepts/action-props#reject-server">
          <code>details.reject()</code>
        </a>
        . The control then rolls back, and nothing else is reported.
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
      details.reject(); // roll back; the toast is the message
    }
  }}
>
  Pin
</Toggle>`}</CodeBlock>

      <h4 id="redirects">redirect() and notFound() in an action</h4>
      <p>
        <code>redirect()</code> and <code>notFound()</code> throw an error that Next.js catches in
        an Error Boundary of its own. If an action rejects with such an error, it goes to your{" "}
        <a href="/concepts/action-errors">ActionErrorProvider</a> first, which must{" "}
        <a href="/concepts/action-errors#redirects">throw it again</a>. Otherwise, the page does not
        change and the user sees an error message.
      </p>

      <h3 id="dialog-toast">A dialog that saves and reports with a toast</h3>
      <p>
        This recipe is a dialog with a form. A Server Function saves the form, and a toast reports
        the result. If the save fails, the dialog stays open and shows the errors. The recipe
        combines three things:
      </p>
      <ul>
        <li>
          <code>Dialog.Form</code> rendered as <code>Form.Root</code> (
          <a href="/components/field#dialog-form">Field and Form: in a Dialog</a>).
        </li>
        <li>
          <code>useActionState</code> inside the Popup.
        </li>
        <li>
          <code>toast.promise</code>, with a <code>Toast.Viewport</code> rendered once in your
          layout (<a href="/components/toast">Toast</a>).
        </li>
      </ul>
      <p>Two facts decide how they fit together:</p>
      <ul>
        <li>
          The Server Function{" "}
          <a href="#errors-in-production">
            <strong>returns</strong> its failure
          </a>
          , so its promise fulfils in both cases. <code>toast.promise</code> shows its{" "}
          <code>error</code> toast only for a rejection, so turn a failed result into one.
        </li>
        <li>
          With an <code>error</code> option, the promise that <code>toast.promise</code> returns{" "}
          <strong>resolves</strong> even when yours rejects. It cannot keep the dialog open, but the
          form state can. A result with <code>errors</code> or <code>error</code> keeps the dialog
          open, and a result with neither closes it.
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
        A field error blocks the user from submitting the same value again until they edit it. A
        form-level <code>error</code> allows a retry: see{" "}
        <a href="/components/field#form-level-errors">Form-level errors</a>. In this recipe, both
        also show an error toast.
      </p>

      <h3 id="cache-components">Cache Components</h3>
      <p>
        <code>create-next-app</code> turns on <code>cacheComponents</code>. The library needs no
        configuration for it, but two Next.js rules matter:
      </p>
      <ul>
        <li>
          A Server Component that reads data at request time must render inside a{" "}
          <code>{"<Suspense>"}</code> boundary. Examples are cookies, and uncached data after{" "}
          <code>await connection()</code> from <code>next/server</code>. Otherwise Next.js reports
          an error.
        </li>
        <li>
          A <code>GET</code> Route Handler is prerendered at build time, like a page. If it serves
          reads from the browser, call <code>await connection()</code> in it before you read the
          request, as in <a href="#reads">Reads</a>. Otherwise it can keep answering with its
          response from the build.
        </li>
      </ul>

      <h3 id="csp">Content Security Policy</h3>
      <p>
        Next.js gives React the nonce in a form that does not reach the library's{" "}
        <code>{"<style>"}</code> elements. Allow those elements by hash instead, and render{" "}
        <code>CSPProvider</code> without a <code>nonce</code>. See{" "}
        <a href="/concepts/content-security-policy#framework-nonce">
          What your framework passes to React
        </a>
        .
      </p>
    </DocPage>
  );
}
