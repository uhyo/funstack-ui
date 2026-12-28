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
        FUNSTACK UI needs no setup for React Router in framework mode. This page covers how the
        library's <a href="/concepts/action-props">action props</a> work together with React Router.
        Framework mode has no <a href="/concepts/nextjs#server-functions">Server Functions</a>. The
        server code that changes data is a route action, which the browser calls through a form, a
        fetcher or <code>fetch</code>.
      </p>
      <p>
        The page describes React Router 8. Everything on it also works on React Router 7.15 and
        later, with small differences for middleware. The <a href="#csp-nonce">CSP nonce</a> section
        says what to change.
      </p>
      <p>These React Router terms are used on this page:</p>
      <ul>
        <li>
          A <Term id="loader">loader</Term> is the function that a route module exports to read its
          data on the server. The component reads the result as <code>loaderData</code>.
        </li>
        <li>
          A <Term id="route-action">route action</Term> is the function that a route module exports
          as <code>action</code>. It handles a request that changes data, such as a form post. It
          belongs to React Router and has nothing to do with the library's action props.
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
          A <Term id="resource-route">resource route</Term> is a route module without a component.
          Its loader or action answers a request with data, for <code>fetch</code>.
        </li>
      </ul>
      <p>
        The experimental RSC mode of React Router does have Server Functions. For that mode, read{" "}
        <a href="/concepts/server-components">Server Components</a> instead.
      </p>

      <h3 id="use-transitions">
        <code>useTransitions</code>: a trade-off
      </h3>
      <p>
        The <code>useTransitions</code> prop of React Router decides whether the router uses React
        transitions. The library works with all three settings. They differ in two ways: what a
        pending library action holds, and whether React Router's own hooks are up to date during
        that time.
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
        The three settings do the following. React Router describes them on its{" "}
        <a href="https://reactrouter.com/explanation/react-transitions">React Transitions page</a>.
        On React Router 7, the prop is stable from version 7.15.
      </p>
      <ul>
        <li>
          <strong>Left out (the default).</strong> The router applies every state change in{" "}
          <code>startTransition</code>, so a pending library action holds it. The new route renders,
          and <code>fetcher.state</code> and <code>useNavigation()</code> change, only when the
          action has settled. A navigation itself holds nothing while its loaders run.
        </li>
        <li>
          <strong>
            <code>true</code>.
          </strong>{" "}
          A pending action holds the new route here too, but the router's hooks, such as{" "}
          <code>useNavigation()</code> and <code>useFetcher()</code>, stay up to date. In addition,
          each <code>{"<Link>"}</code> and <code>{"<Form>"}</code> navigation is itself a transition
          that lasts until the navigation is complete.
        </li>
        <li>
          <strong>
            <code>false</code>.
          </strong>{" "}
          The router uses no transitions, so a pending action holds neither the new route nor the
          hooks. The cost is that a route that suspends while it renders{" "}
          <a href="https://react.dev/reference/react/Suspense#preventing-already-revealed-content-from-hiding">
            shows its Suspense fallback
          </a>{" "}
          instead of keeping the previous page on screen.
        </li>
      </ul>
      <p>
        In the first two settings, you cannot avoid the hold by starting the navigation outside the
        action, for example in a timer. The router's own <code>startTransition</code> holds the new
        route, wherever you call <code>navigate()</code>. The <code>flushSync</code> navigation
        option does not help either for a route with loaders.
      </p>
      <p>To choose, look at how your app navigates:</p>
      <ul>
        <li>
          <strong>
            Use <code>true</code>
          </strong>{" "}
          when you read <code>fetcher.state</code> or <code>useNavigation()</code> in components
          that library actions update, and your navigations are fast. With the prop left out, those
          hooks keep their old values until the action settles.
        </li>
        <li>
          <strong>Leave it out</strong> when slow navigations would hold the UI. With{" "}
          <code>true</code>, a <code>{"<Link>"}</code> navigation is pending for as long as its
          loaders run, so it{" "}
          <a href="/concepts/action-props#pending-actions-hold-transitions">
            holds other transitions
          </a>{" "}
          like a pending action. For example, a Tabs with a <code>valueChangeAction</code> does not
          switch its panel until the navigation has ended.
        </li>
        <li>
          <strong>
            Use <code>false</code>
          </strong>{" "}
          when a navigation must not wait for a pending save, as in a command palette that
          navigates, and your routes do not suspend.
        </li>
      </ul>
      <p>The library's own pending and optimistic state works the same in every setting.</p>

      <h3 id="navigate-actions">Return the navigation from an action</h3>
      <p>
        Return the promise of <code>navigate()</code> from an action prop, and the control stays
        pending until the next page has rendered. The trigger shows the new value at once with{" "}
        <code>data-pending</code>, and the content changes when the pending state ends. This fits
        filters and sort orders that are kept in the URL. In framework mode, the function from{" "}
        <a href="https://reactrouter.com/api/hooks/useNavigate">
          <code>useNavigate</code>
        </a>{" "}
        returns a promise that resolves when the navigation is complete.
      </p>
      <ConceptExample component="Switch" href="/components/switch">
        <p>
          This Switch is an "Unread only" filter. The loader reads <code>?unread=1</code>, and the
          loader data controls the Switch. The Switch flips at once and is pending until the
          filtered list appears.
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
        <code>replace: true</code> keeps each change out of the browser history, and{" "}
        <code>preventScrollReset</code> keeps the scroll position. If the UI should not wait for a
        navigation, <a href="/concepts/action-props#await-only">do not return its promise</a>.
      </p>

      <h3 id="fetcher-form">
        <code>Form.Root</code> with <code>useFetcher</code>
      </h3>
      <p>
        To post a <code>Form.Root</code> to a route action, give it an <code>action</code> function
        that awaits <code>fetcher.submit</code>. Pass <code>fetcher.data</code> back as{" "}
        <code>errors</code> and <code>error</code>. The form then behaves as with any other action:
        it is pending during the submission, shows the server's errors in the right fields, and
        focuses the first one. See{" "}
        <a href="/components/field#form-level-errors">Field and Form: form-level errors</a>.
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
        The form stays pending until every loader on the page has run again, not only until the
        route action has returned. After a route action, React Router{" "}
        <a href="https://reactrouter.com/start/framework/route-module#shouldrevalidate">
          revalidates the page
        </a>
        , and the promise of <code>fetcher.submit</code> resolves only after that. During all this
        time, the pending action{" "}
        <a href="/concepts/action-props#pending-actions-hold-transitions">
          holds other transitions
        </a>
        .
      </p>
      <p>You can shorten the wait in these ways:</p>
      <ul>
        <li>
          <strong>Return a failure with a 4xx or 5xx status</strong>, as the action above does with{" "}
          <code>{"data(…, { status: 400 })"}</code>. React Router{" "}
          <a href="https://reactrouter.com/how-to/form-validation">
            does not revalidate after such a status
          </a>{" "}
          by default.
        </li>
        <li>
          <strong>
            Pass <code>defaultShouldRevalidate: false</code> to <code>fetcher.submit</code>
          </strong>{" "}
          when the submission changes nothing that the page's loaders read. It replaces React
          Router's default for that call. A <code>shouldRevalidate</code> that a route exports still
          decides for that route. On React Router 7, this option is stable from version 7.15.
        </li>
        <li>
          <strong>
            Export <code>shouldRevalidate</code>
          </strong>{" "}
          from the routes whose data the action does not change. Their loaders are then not called
          again.
        </li>
        <li>
          <strong>
            Post to a resource route with <code>fetch</code>
          </strong>{" "}
          for a save that should not hold the UI, such as a Switch that saves on change. Revalidate{" "}
          <a href="#refetch">after the action has settled</a>.
        </li>
      </ul>

      <h4 id="toast-result">Toasting the result</h4>
      <p>
        Show the <a href="/components/toast">toast</a> from an effect on <code>fetcher.data</code>,
        once the fetcher is idle. You cannot show it from the action, because{" "}
        <code>fetcher.submit</code> resolves with nothing: the result arrives in{" "}
        <code>fetcher.data</code>.
      </p>
      <p>
        Compare each result with the last one that you showed. The effect can run again for the same
        data, and each result is a new object, so this gives one toast per result:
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
        A toast for field errors is usually not needed, because the form focuses the first field
        with an error.
      </p>

      <h3 id="refetch">Refetch timing and optimistic lists</h3>
      <p>
        After a save through <code>fetch</code>, start the revalidation yourself, and do it{" "}
        <a href="/concepts/action-props#refetch-after">after the action has settled</a>. A refetch
        inside the action would make every held transition wait for its data as well. Call{" "}
        <code>useRevalidator().revalidate()</code> in a <code>setTimeout</code>.
      </p>
      <p>
        A list that hides an item while its removal is saved then has a gap. The optimistic value
        ends when the action settles, but the loader data still has the item until the revalidation
        arrives. The item would reappear for that time. To avoid this, keep two layers over the
        loader data:
      </p>
      <ul>
        <li>
          A committed state that you write when a save succeeds. It covers the gap until the new
          loader data arrives.
        </li>
        <li>
          A <code>useOptimistic</code> layer over it for the save that is running. React drops it
          when the action settles.
        </li>
      </ul>
      <ConceptExample component="Menu" href="/components/menu">
        <p>
          The user archives a row from the row's own menu. While the save runs, the row is marked as
          busy and not removed, because removing it would unmount the open menu. The menu stays open
          until the save succeeds. On a failure,{" "}
          <a href="/concepts/action-props#reject">
            <code>details.reject()</code>
          </a>{" "}
          keeps it open, so the user can try again.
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
    addPatch([ids, { busy: true }]); // while it runs: shown busy, still listed
    const response = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent: "archive", ids }),
    });
    if (!response.ok) {
      toast({ title: "Not archived", type: "error" });
      details.reject(); // roll back; the toast is the message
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
        A committed entry can stay after the new loader data has arrived, because it then has
        nothing left to hide.
      </p>

      <h3 id="before-hydration">Before hydration and without JavaScript</h3>
      <p>
        A form with a client function as its <code>action</code> cannot be submitted before
        hydration or without JavaScript, because a function has no URL to post to. This includes the
        function that calls <code>fetcher.submit</code>. Only a Server Function would work there,
        and framework mode has none.
      </p>
      <p>
        For a form that must work without JavaScript, pass a string <code>action</code> and render
        React Router's <code>fetcher.Form</code> as its element. Before hydration, the browser posts
        it as a plain HTML form, and the result is in <code>useActionData()</code>. After hydration,
        the fetcher submits it, and the result is in <code>fetcher.data</code>. Pass whichever is
        set:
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
        With a string <code>action</code>, the library does not run the submission, so you lose the
        following:
      </p>
      <ul>
        <li>
          The pending state. <code>data-pending</code> and <code>state.pending</code> stay off on
          the form, the <code>Form.Submit</code> and the Fields. Read <code>fetcher.state</code>{" "}
          instead.
        </li>
        <li>
          What happens when a submission settles: focusing the first field with an error, announcing
          the form-level <code>error</code>, and <code>autoReset</code>.
        </li>
        <li>
          A second error for an edited field. When the user edits a field, its server error is
          hidden, and only a submission that the library runs shows errors for that field again.
        </li>
      </ul>
      <p>
        So choose for each form: a function <code>action</code> with the full behaviour after
        hydration, or a string <code>action</code> that also works without JavaScript.
      </p>
      <p>
        A control outside a form has the same limit, because an action prop runs only after
        hydration. Components in{" "}
        <a href="/concepts/browser-owned-state#js-free-mode">JS-free mode</a> work without
        JavaScript. For a navigation drawer that also closes when the user navigates, see{" "}
        <a href="/components/drawer#navigation-drawer">Drawer</a>.
      </p>

      <h3 id="csp-nonce">A CSP nonce from middleware</h3>
      <p>
        Create the nonce in React Router middleware, once per request, and keep it in a router
        context. React Router 8 always runs middleware. React Router 7 runs it only with{" "}
        <code>future.v8_middleware: true</code> in <code>react-router.config.ts</code>. Remove that
        flag when you upgrade to 8, which rejects it with a config error.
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
        <code>entry.server.tsx</code> reads the nonce from the load context and sends it in the
        header. It also passes the nonce to <code>{"<ServerRouter>"}</code> and to React. If your
        app has no <code>entry.server.tsx</code>, run{" "}
        <code>npx react-router reveal entry.server</code> to write the default one into{" "}
        <code>app/</code>. Only the lines to change are shown:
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
        On React Router 7, the default entry gives <code>loadContext</code> the type{" "}
        <code>AppLoadContext</code>. With the middleware flag on, change it to{" "}
        <code>RouterContextProvider</code>, as above.
      </p>
      <p>
        The root loader hands the same value to{" "}
        <a href="/concepts/content-security-policy">
          <code>CSPProvider</code>
        </a>
        . The policy above does not allow <code>style</code> attributes in the HTML, so the provider
        also gets{" "}
        <a href="/concepts/content-security-policy#inline-styles-after-hydration">
          <code>{'inlineStyles="after-hydration"'}</code>
        </a>
        .
      </p>
      <p>
        The nonce must stay the same for as long as the page is open, because the policy came with
        the document. The root loader runs again on every revalidation and would return a new nonce,
        which the page's policy does not allow. Opt the root route out of revalidation:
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
        Vite reads the <code>csp-nonce</code> meta, and you need it in production too.{" "}
        <a href="https://vite.dev/guide/features#content-security-policy-csp">
          Vite puts the nonce
        </a>{" "}
        on the <code>{"<style>"}</code> elements that its dev server adds, and on the{" "}
        <code>{"<link>"}</code> elements that a production build adds to preload a dynamic{" "}
        <code>import()</code>.
      </p>
    </DocPage>
  );
}
