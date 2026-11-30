import { CodeBlock } from "../components/CodeBlock.js";
import { ConceptExample, Term } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";

export function ReactRouterPage() {
  return (
    <DocPage
      title="React Router framework mode"
      description="Using FUNSTACK UI with React Router 8 (and 7) in framework mode (no Server Functions): useTransitions, actions that return a navigate() promise, Form.Root through useFetcher (its submission includes the revalidation), toasting a fetcher result, refetch timing and optimistic lists, what works before hydration, and a CSP nonce from middleware."
    >
      <p className="page-intro">
        FUNSTACK UI needs no setup for React Router in framework mode. Framework mode without React
        Server Components has no <a href="/concepts/nextjs#server-functions">Server Functions</a>:
        the server code that changes data is a route action, which the browser reaches through a
        form, a fetcher or <code>fetch</code>. This page covers how that meets the library&apos;s{" "}
        <a href="/concepts/action-props">action props</a>. The numbers below were measured in a test
        app with React Router 8.5.3 (framework mode, <code>ssr: true</code>), React 19.3.1 and{" "}
        <code>@funstack/ui</code> 0.1.0-beta.2, where every loader and action took 300 to 700 ms.
      </p>
      <p>
        The page is written for React Router 8. Everything on it also works on React Router 7.15 and
        later (it was first measured on 7.18.7, with the same behaviour). The differences are in
        middleware: React Router 7 runs it only behind a future flag, and its default{" "}
        <code>entry.server.tsx</code> gives <code>loadContext</code> a different type. The{" "}
        <a href="#csp-nonce">CSP nonce</a> section says what to change.
      </p>
      <p>React Router terms used on this page:</p>
      <ul>
        <li>
          A <Term id="loader">loader</Term> is the function a route module exports to read its data
          on the server; the component reads the result as <code>loaderData</code>.
        </li>
        <li>
          A <Term id="route-action">route action</Term> is the function a route module exports as{" "}
          <code>action</code> to handle a non-GET request (a form post). It is React Router&apos;s,
          and unrelated to the library&apos;s action props.
        </li>
        <li>
          <Term id="revalidation">Revalidation</Term> is React Router calling the loaders of the
          page again so that it shows fresh data.
        </li>
        <li>
          A <Term id="fetcher">fetcher</Term> (<code>useFetcher()</code>) calls a route action or a
          loader without navigating, and keeps the result in <code>fetcher.data</code>.
        </li>
        <li>
          A <Term id="resource-route">resource route</Term> is a route module with no component: its
          loader or action answers a request with data, for <code>fetch</code>.
        </li>
      </ul>
      <p>
        React Router&apos;s experimental RSC mode does have Server Functions; for it, read{" "}
        <a href="/concepts/server-components">Server Components</a> instead of this page.
      </p>

      <h3 id="use-transitions">
        <code>useTransitions</code>: a trade-off
      </h3>
      <p>
        React Router&apos;s <code>useTransitions</code> prop decides whether the router uses React
        transitions, and it has three settings. The library works with each of them. They differ in
        what a pending library action holds, and in whether React Router&apos;s own hooks read
        correctly while one is pending.
      </p>
      <CodeBlock>{`// app/entry.client.tsx
import { startTransition, StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter useTransitions />   {/* or useTransitions={false}, or leave it out */}
    </StrictMode>,
  );
});`}</CodeBlock>
      <p>
        What each setting does, from the React Router 8.5.3 source and its{" "}
        <a href="https://reactrouter.com/explanation/react-transitions">React Transitions page</a>{" "}
        (on React Router 7 the prop is stable from 7.15, <code>unstable_useTransitions</code> from
        7.10):
      </p>
      <ul>
        <li>
          <strong>Left out (the default):</strong> the router hands every state change (a
          navigation&apos;s new route, a fetcher&apos;s state) to React inside{" "}
          <code>startTransition</code>. A pending library action holds them: the new route renders,
          and <code>fetcher.state</code> and <code>useNavigation()</code> change, only when the
          action has settled. The navigation itself is not one long transition, so it holds nothing
          else while its loaders run.
        </li>
        <li>
          <strong>
            <code>true</code>:
          </strong>{" "}
          the same, and in addition each <code>&lt;Link&gt;</code> and <code>&lt;Form&gt;</code>{" "}
          navigation runs in a transition that lasts until the navigation is complete, and the
          router state is passed through <code>useOptimistic</code>, so <code>useNavigation()</code>
          , <code>useFetcher()</code>, <code>useRevalidator()</code> and{" "}
          <code>useActionData()</code> report the navigation in progress while an action is pending.
        </li>
        <li>
          <strong>
            <code>false</code>:
          </strong>{" "}
          no transitions: the router sets its state with a plain <code>setState</code>. A pending
          library action holds neither the new route nor the router&apos;s hooks. The cost is that
          React&apos;s transition behaviour is gone for navigations: a route that suspends while it
          renders shows its nearest Suspense fallback instead of keeping the previous page on screen
          (
          <a href="https://react.dev/reference/react/Suspense#preventing-already-revealed-content-from-hiding">
            Suspense
          </a>
          ).
        </li>
      </ul>
      <p>
        In every setting the address bar changes when the route&apos;s loaders have finished, before
        the new route renders, and a navigation started outside an action (a timer, a microtask, a
        handler) is still held in the first two settings: what holds it is the router&apos;s own{" "}
        <code>startTransition</code>, not where <code>navigate()</code> was called. The{" "}
        <code>flushSync</code> navigation option does not change this: for a route with loaders, it
        flushes only the &quot;loading&quot; state, not the new route.
      </p>
      <p>Weigh the settings against each other:</p>
      <ul>
        <li>
          <strong>
            For <code>true</code>:
          </strong>{" "}
          a library action always runs inside a transition, so <code>fetcher.state</code> and{" "}
          <code>useNavigation()</code> read correctly while it is pending; left out, they stay at
          their old values until the action settles. The library&apos;s own pending and optimistic
          state do not depend on the setting: in the test app, an action that returned{" "}
          <code>navigate()</code> (next section) behaved the same with <code>true</code> and with
          the prop left out.
        </li>
        <li>
          <strong>
            Against <code>true</code>:
          </strong>{" "}
          React holds every transition until the pending async ones have settled (
          <a href="/concepts/action-props#pending-actions-hold-transitions">
            Pending actions hold other transitions
          </a>
          ). With <code>true</code>, a slow <code>&lt;Link&gt;</code> or <code>&lt;Form&gt;</code>{" "}
          navigation is one of them for as long as its loaders run, so every part with an action
          prop or controlled state that the user opens meanwhile waits for it (an uncontrolled part
          with no action prop does not). In the test app, a tab clicked 40 ms into a 700 ms{" "}
          <code>&lt;Link&gt;</code> navigation switched its panel at 799 ms with <code>true</code>,
          when the navigation ended, and at 133 ms with the prop left out.
        </li>
        <li>
          <strong>
            For <code>false</code>:
          </strong>{" "}
          the only setting in which a pending save holds no navigation and no router hook.{" "}
          <strong>Against:</strong> route content that suspends shows a fallback, as above.
        </li>
      </ul>
      <p>
        Use <code>true</code> when you read <code>fetcher.state</code> or{" "}
        <code>useNavigation()</code> inside components that library actions update and your
        navigations are fast. Leave it out when slow navigations would hold the UI. Use{" "}
        <code>false</code> when a navigation must not wait for a pending save (a command palette
        that navigates) and your routes do not suspend.
      </p>

      <h3 id="navigate-actions">Return the navigation from an action</h3>
      <p>
        In framework mode, the function from <code>useNavigate()</code> returns a promise that
        resolves when the navigation is complete (
        <a href="https://reactrouter.com/api/hooks/useNavigate">useNavigate</a>). Return it from an
        action prop, and the control stays pending until the next page has rendered: the trigger
        shows the new value at once with <code>data-pending</code>, and the content changes in the
        same commit as the end of the pending state. This fits filters and sort orders kept in the
        URL.
      </p>
      <ConceptExample component="Switch" href="/components/switch">
        <p>
          An &quot;Unread only&quot; filter. The loader reads <code>?unread=1</code>, and the Switch
          is controlled by the loader data. In the test app the Switch flipped at once, carried{" "}
          <code>data-pending</code> from 44 ms to 760 ms, and the filtered list appeared at 760 ms,
          with no intermediate state. A Combobox <code>valueChangeAction</code> that navigates to{" "}
          <code>?from=…</code> behaved the same (measured on React Router 7.18.7).
        </p>
        <CodeBlock>{`import { useNavigate, useSearchParams } from "react-router";
import { Switch } from "@funstack/ui/switch";

function UnreadFilter({ unreadOnly }: { unreadOnly: boolean }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  return (
    <label>
      <Switch
        checked={unreadOnly} // from loaderData
        checkedChangeAction={(next) => {
          const search = new URLSearchParams(params);
          if (next) search.set("unread", "1");
          else search.delete("unread");
          // Returned: pending until the filtered page has rendered.
          return navigate({ search: search.toString() }, { replace: true, preventScrollReset: true });
        }}
      />
      Unread only
    </label>
  );
}`}</CodeBlock>
      </ConceptExample>
      <p>
        <code>replace: true</code> keeps each toggle out of the history, and{" "}
        <code>preventScrollReset</code> keeps the scroll position. A navigation that the UI should
        not wait for is not returned (
        <a href="/concepts/action-props#await-only">
          Return the promise only when the UI must wait for it
        </a>
        ).
      </p>

      <h3 id="fetcher-form">
        <code>Form.Root</code> with <code>useFetcher</code>
      </h3>
      <p>
        To post a <code>Form.Root</code> to a route action and keep the library&apos;s form
        behaviour, give it a function <code>action</code> that calls <code>fetcher.submit</code> and
        awaits it, and feed <code>fetcher.data</code> back as <code>errors</code> and{" "}
        <code>error</code> (
        <a href="/components/field#form-level-errors">Field and Form: form-level errors</a>). In the
        test app, server field errors reached the right <code>Field.Error</code>, the first errored
        field was focused, <code>Form.Error</code> showed the form-level message, and{" "}
        <code>data-pending</code> was on the form, <code>Form.Submit</code> and the Fields for the
        whole submission.
      </p>
      <CodeBlock>{`// app/routes/settings.tsx
import { data, useFetcher } from "react-router";
import { Field } from "@funstack/ui/field";
import { Form } from "@funstack/ui/form";
import type { FieldErrorValue, FormErrors } from "@funstack/ui/form";
import type { Route } from "./+types/settings";

type SettingsResult = { errors?: FormErrors; error?: FieldErrorValue; saved?: number };

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const displayName = String(form.get("displayName") ?? "").trim();
  // A rule only the server can check. A 4xx status skips the revalidation (see below).
  if (await db.isNameTaken(displayName)) {
    return data<SettingsResult>({ errors: { displayName: "That name is taken." } }, { status: 400 });
  }
  if (!(await db.available())) {
    return data<SettingsResult>({ error: "Could not save your settings. Try again." }, { status: 503 });
  }
  await db.saveSettings({ displayName });
  return data<SettingsResult>({ saved: Date.now() });
}

function GeneralForm({ displayName }: { displayName: string }) {
  const fetcher = useFetcher<typeof action>();
  return (
    <Form.Root
      autoReset={false} // a settings form keeps its values
      errors={fetcher.data?.errors}
      error={fetcher.data?.error}
      action={async (formData) => {
        await fetcher.submit(formData, { method: "post" }); // awaited: pending until it settles
      }}
    >
      <Form.Error />
      <Field.Root name="displayName" required>
        <Field.Label>Display name</Field.Label>
        <Field.Control defaultValue={displayName} />
        <Field.Error />
      </Field.Root>
      <Form.Submit>{({ pending }) => (pending ? "Saving…" : "Save")}</Form.Submit>
    </Form.Root>
  );
}`}</CodeBlock>

      <h4 id="submission-includes-revalidation">The submission includes the revalidation</h4>
      <p>
        After a route action, React Router revalidates: in framework mode with SSR,{" "}
        <a href="https://reactrouter.com/start/framework/route-module#shouldrevalidate">
          loaders are revalidated after every navigation and form submission
        </a>
        . The promise of <code>fetcher.submit</code> resolves only when that revalidation has
        finished too. So the action above is pending for the route action plus every loader on the
        page, and while it is pending React holds every transition in the app (
        <a href="/concepts/action-props#pending-actions-hold-transitions">
          Pending actions hold other transitions
        </a>
        ). In the test app the settings form was pending from 57 ms to 984 ms: the route action
        returned at 672 ms, and the revalidation took the rest. React holds every part with an
        action prop or controlled state opened in that time as long. How long such a hold is,
        measured in the same app on a Switch whose autosave took 700 ms: a tab clicked 40 ms into
        the save switched its panel at 727 ms, when the save ended.
      </p>
      <p>To shorten the wait:</p>
      <ul>
        <li>
          Return a failure with a 4xx or 5xx status, as the action above does with{" "}
          <code>data(…, {"{ status: 400 }"})</code>. After an action with a status of 400 or more,
          React Router does not revalidate by default (
          <a href="https://reactrouter.com/how-to/form-validation">Form Validation</a>), so a
          rejected submission holds the UI for the action alone. In the test app a taken name sent
          no revalidation request, and the form was pending from 42 ms to 363 ms.
        </li>
        <li>
          Pass <code>defaultShouldRevalidate: false</code> to <code>fetcher.submit</code> when one
          submission changes nothing the page&apos;s loaders read (on React Router 7, stable from
          7.15). It replaces the default for that call, including the 4xx rule above; a route&apos;s
          own <code>shouldRevalidate</code> receives it and still decides. In the test app a
          successful save with it sent no revalidation request and was pending from 44 ms to 660 ms.
        </li>
        <li>
          Export <code>shouldRevalidate</code> from the routes whose data the action does not
          change, so that their loaders are not called again.
        </li>
        <li>
          For a save that should not hold the UI (an autosave Switch, a menu item), post to a
          resource route with <code>fetch</code> and revalidate after the action has settled (
          <a href="#refetch">Refetch timing</a>).
        </li>
      </ul>

      <h4 id="toast-result">Toasting the result</h4>
      <p>
        <code>Form.Root</code> never reads what its <code>action</code> returns, and{" "}
        <code>fetcher.submit</code> resolves with nothing: the result is <code>fetcher.data</code>,
        which a component reads in the render that commits it. Show a{" "}
        <a href="/components/toast">toast</a> from an effect on <code>fetcher.data</code>, once the
        fetcher is idle: React Router sets <code>fetcher.data</code> when the route action returns,
        before the revalidation, and with <code>useTransitions</code> a component sees it then,
        while the form still shows its pending state. Each result is a new object, so comparing it
        with the last one shown gives one toast per result, even when the effect runs again for the
        same data:
      </p>
      <CodeBlock>{`import { useEffect, useRef } from "react";
import { toast } from "@funstack/ui/toast";

function GeneralForm({ displayName }: { displayName: string }) {
  const fetcher = useFetcher<typeof action>();
  const data = fetcher.state === "idle" ? fetcher.data : undefined; // settled results only
  const shown = useRef<typeof data>(undefined);
  useEffect(() => {
    if (data === undefined || shown.current === data) return;
    shown.current = data;
    if (data.saved) toast({ title: "Settings saved", type: "success" });
    else if (data.error) {
      // FieldErrorValue: one message or several
      const description = [data.error].flat().filter(Boolean).join(" ");
      toast({ title: "Not saved", description, type: "error" });
    }
  }, [data]);
  // … the Form.Root above
}`}</CodeBlock>
      <p>
        A toast for field errors is usually not needed: the Form focuses the first errored field.
      </p>

      <h3 id="refetch">Refetch timing and optimistic lists</h3>
      <p>
        A control that saves through <code>fetch</code> to a resource route is not followed by a
        revalidation: start one yourself, after the action has settled. A refetch started inside the
        action would make every held transition wait for its data as well (
        <a href="/concepts/action-props#refetch-after">Start refetches after the action</a>).{" "}
        <code>useRevalidator().revalidate()</code> in a <code>setTimeout</code> does that.
      </p>
      <p>
        A list that hides an item while its removal is saved then has a gap: the optimistic value
        ends when the action settles, but the loader data still has the item until the revalidation
        arrives, so the item would reappear for that time. Keep two layers over the loader data:
      </p>
      <ul>
        <li>
          a committed state, written when a save succeeds, that covers the gap until the new loader
          data arrives;
        </li>
        <li>
          a <code>useOptimistic</code> layer over it for the save in flight, which React drops when
          the action settles.
        </li>
      </ul>
      <ConceptExample component="Menu" href="/components/menu">
        <p>
          Archive from a row&apos;s menu. While the save runs, the row is marked busy rather than
          removed: the open Menu whose item is running lives in that row, and removing the row would
          unmount it. Kept, the Menu stays open while the save runs, and on a failure{" "}
          <code>details.reject()</code> keeps it open on the same row, so the user can try again (
          <a href="/concepts/action-props#reject">Handling a failed save</a>).
        </p>
        <CodeBlock>{`import { startTransition, useOptimistic, useState } from "react";
import { useRevalidator } from "react-router";
import { Menu } from "@funstack/ui/menu";
import { toast } from "@funstack/ui/toast";
import type { Rejectable } from "@funstack/ui/types";

type Patch = { readonly removed?: boolean; readonly busy?: boolean };
type Patches = Readonly<Record<string, Patch>>;

function applyPatch(patches: Patches, ids: readonly string[], patch: Patch): Patches {
  const next = { ...patches };
  for (const id of ids) next[id] = { ...next[id], ...patch };
  return next;
}

// Render it with key={folder}, so that a new folder starts with no patches.
function MessageList({ messages }: { messages: readonly Message[] }) {
  const revalidator = useRevalidator();
  const [committed, setCommitted] = useState<Patches>({});
  const [patches, addPatch] = useOptimistic(
    committed,
    (current: Patches, [ids, patch]: [readonly string[], Patch]) => applyPatch(current, ids, patch),
  );

  async function archive(ids: readonly string[], details: Rejectable) {
    addPatch([ids, { busy: true }]); // in flight: shown busy, still listed
    const response = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "archive", ids }),
    });
    if (!response.ok) {
      toast({ title: "Not archived", type: "error" });
      details.reject(); // roll back, no Error Boundary
      return;
    }
    // After the await: wrapped, so it commits together with the end of the action.
    startTransition(() => setCommitted((current) => applyPatch(current, ids, { removed: true })));
    setTimeout(() => void revalidator.revalidate()); // after the action has settled
  }

  const rows = messages.filter((m) => !patches[m.id]?.removed);
  return (
    <ul>
      {rows.map((m) => (
        <li key={m.id} data-busy={patches[m.id]?.busy ? "" : undefined}>
          {m.subject}
          <Menu.Root>
            <Menu.Trigger aria-label={\`Actions for \${m.subject}\`}>⋯</Menu.Trigger>
            <Menu.Popup>
              <Menu.Item action={(details) => archive([m.id], details)}>
                {({ pending }) => (pending ? "Archiving…" : "Archive")}
              </Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </li>
      ))}
    </ul>
  );
}`}</CodeBlock>
      </ConceptExample>
      <p>
        When the revalidated data arrives without the item, its committed patch has nothing left to
        hide, so it can stay.
      </p>

      <h3 id="before-hydration">Before hydration and without JavaScript</h3>
      <p>
        A function <code>action</code> on <code>Form.Root</code> is only progressive enhancement
        when it is a Server Function. A client function, such as the one that calls{" "}
        <code>fetcher.submit</code>, has no URL to post to: React renders it as{" "}
        <code>{`action="javascript:throw new Error('React form unexpectedly submitted.')"`}</code>,
        so the form cannot be submitted before hydration or without JavaScript.
      </p>
      <p>
        A form that must work without JavaScript takes a string <code>action</code> and React
        Router&apos;s <code>fetcher.Form</code> as its element. Before hydration it is a plain HTML
        form: the browser posts it, the route action runs, and the page renders again with the
        result in <code>useActionData()</code>. After hydration the fetcher submits it, and the
        result is in <code>fetcher.data</code>. Pass whichever is set:
      </p>
      <CodeBlock>{`import { useActionData, useFetcher } from "react-router";

function GeneralForm({ displayName }: { displayName: string }) {
  const fetcher = useFetcher<typeof action>();
  const postBack = useActionData<typeof action>(); // the result of a post made before hydration
  const result = fetcher.data ?? postBack;
  return (
    <Form.Root
      action="/settings"
      method="post"
      render={<fetcher.Form />}
      errors={result?.errors}
      error={result?.error}
    >
      {/* … the Fields; show your own pending state from fetcher.state */}
      <Form.Submit>{fetcher.state === "idle" ? "Save" : "Saving…"}</Form.Submit>
    </Form.Root>
  );
}`}</CodeBlock>
      <p>
        With a string <code>action</code>, <code>Form.Root</code> is a navigating form: it does not
        run the submission, and the fetcher&apos;s submit is not a React form action, so{" "}
        <code>useFormStatus</code> sees nothing. What you lose:
      </p>
      <ul>
        <li>
          <code>data-pending</code> and <code>state.pending</code> on the form,{" "}
          <code>Form.Submit</code> and the Fields. Read <code>fetcher.state</code> instead.
        </li>
        <li>
          Everything that happens when a submission settles: focusing the first errored field,
          announcing the form-level <code>error</code>, and <code>autoReset</code>.
        </li>
        <li>
          Showing errors again. <code>errors</code> are shown, and the user&apos;s edit hides a
          field&apos;s error, but only a settled submission shows that field&apos;s errors again, so
          a later error for an edited field stays hidden.
        </li>
      </ul>
      <p>
        So choose per form: a function <code>action</code> with the full form behaviour after
        hydration, or a string <code>action</code> that also works without JavaScript.
      </p>
      <p>
        Controls outside a form have the same limit: an action prop runs only after hydration. The
        components that work without JavaScript are the ones in{" "}
        <a href="/concepts/browser-owned-state#js-free-mode">JS-free mode</a> (for a navigation
        drawer that also closes on client navigation, see{" "}
        <a href="/components/drawer#navigation-drawer">Drawer</a>).
      </p>

      <h3 id="csp-nonce">A CSP nonce from middleware</h3>
      <p>
        For a policy with a per-request nonce, create the nonce in React Router middleware and keep
        it in a router context. React Router 8 always runs middleware. React Router 7 runs it only
        with <code>future.v8_middleware: true</code> in <code>react-router.config.ts</code>. When
        you upgrade to 8, remove the flag: React Router 8 rejects it with a config error.
      </p>
      <CodeBlock>{`// app/lib/nonce.server.ts
import { randomBytes } from "node:crypto";
import { createContext } from "react-router";
import type { MiddlewareFunction } from "react-router";

export const nonceContext = createContext<string>("");

export const nonceMiddleware: MiddlewareFunction<Response> = async ({ context }, next) => {
  context.set(nonceContext, randomBytes(16).toString("base64"));
  return next();
};`}</CodeBlock>
      <p>
        <code>entry.server.tsx</code> reads it from the load context, sends it in the header, and
        passes it to <code>&lt;ServerRouter&gt;</code> and to React for its scripts and hoisted
        styles. If the app has no <code>entry.server.tsx</code>,{" "}
        <code>npx react-router reveal entry.server</code> writes React Router&apos;s default entry
        into <code>app/</code>. Only the lines that change in it are shown:
      </p>
      <CodeBlock>{`// app/entry.server.tsx
import type { EntryContext, RouterContextProvider } from "react-router";
import { nonceContext } from "./lib/nonce.server";

export default function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
  loadContext: RouterContextProvider,
) {
  const nonce = loadContext.get(nonceContext);
  responseHeaders.set(
    "Content-Security-Policy",
    \`script-src 'self' 'nonce-\${nonce}'; style-src 'self' 'nonce-\${nonce}'\`,
  );
  // … the default entry's HEAD response
  return new Promise((resolve, reject) => {
    // … the default entry's readyOption and timeout
    const { pipe, abort } = renderToPipeableStream(
      <ServerRouter context={routerContext} url={request.url} nonce={nonce} />,
      {
        // The same value for scripts and styles; CSPProvider gets it too.
        nonce: { script: nonce, style: nonce },
        // … [readyOption](), onShellError and onError, unchanged
      },
    );
  });
}`}</CodeBlock>
      <p>
        On React Router 7 the default entry types <code>loadContext</code> as{" "}
        <code>AppLoadContext</code>; with the middleware flag on, change it to{" "}
        <code>RouterContextProvider</code> as above. React Router 8&apos;s default entry already has
        it.
      </p>
      <p>
        The root loader hands the same value to <code>CSPProvider</code> (
        <a href="/concepts/content-security-policy">Content Security Policy</a>). The policy above
        has no <code>style-src-attr 'unsafe-inline'</code>, so the provider also gets{" "}
        <code>inlineStyles="after-hydration"</code>: no library part renders a <code>style</code>{" "}
        attribute into the HTML (
        <a href="/concepts/content-security-policy#inline-styles-after-hydration">
          No inline styles in the HTML
        </a>
        ).
      </p>
      <p>
        The nonce must stay the document&apos;s for the page&apos;s whole life. The header that
        allows it came with the document, but the root loader runs again on every revalidation, and
        the middleware would give it a new nonce, which would reach <code>CSPProvider</code> while
        the page&apos;s policy still allows only the first. Opt the root route out of revalidation:
      </p>
      <CodeBlock>{`// app/root.tsx
import { Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteLoaderData } from "react-router";
import { CSPProvider } from "@funstack/ui/csp";
import type { Route } from "./+types/root";
import { nonceContext, nonceMiddleware } from "./lib/nonce.server";

export const middleware: Route.MiddlewareFunction[] = [nonceMiddleware];

export function loader({ context }: Route.LoaderArgs) {
  return { nonce: context.get(nonceContext) };
}

// The nonce belongs to the document's CSP header: never load a new one.
export function shouldRevalidate() {
  return false;
}

export function Layout({ children }: { children: React.ReactNode }) {
  const nonce = useRouteLoaderData<typeof loader>("root")?.nonce ?? "";
  return (
    <html lang="en">
      <head>
        {/* Vite's: the nonce for the styles and preloads Vite inserts, in development and in the build. */}
        <meta property="csp-nonce" nonce={nonce} />
        <Meta />
        <Links nonce={nonce} />
      </head>
      <body>
        <CSPProvider nonce={nonce} inlineStyles="after-hydration">
          {children}
        </CSPProvider>
        <ScrollRestoration nonce={nonce} />
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}`}</CodeBlock>
      <p>
        In the test app, the revalidation after a settings save asked only for the settings
        route&apos;s data (<code>?_routes=routes/settings</code>), the page kept its first nonce,
        and the browser reported no CSP violation.
      </p>
      <p>
        The <code>csp-nonce</code> meta is Vite&apos;s, not the library&apos;s, and it is needed in
        production too.{" "}
        <a href="https://vite.dev/guide/features#content-security-policy-csp">
          Vite uses its nonce
        </a>{" "}
        &quot;during both dev and after build&quot;: for the <code>&lt;style&gt;</code> elements its
        development server injects, and for the <code>&lt;link&gt;</code> elements a production
        build inserts to preload the CSS and modules of a dynamic <code>import()</code>.
      </p>
    </DocPage>
  );
}
