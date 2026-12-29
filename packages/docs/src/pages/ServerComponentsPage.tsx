import { Callout } from "../components/Callout.js";
import { CodeBlock } from "../components/CodeBlock.js";
import { ConceptExample, Term } from "../components/Concept.js";
import { Example } from "../components/Example.js";
import { DocPage } from "../components/DocPage.js";
import { AccordionFaq } from "../examples/AccordionFaq.js";

export function ServerComponentsPage() {
  return (
    <DocPage
      title="Server Components"
      description="FUNSTACK UI parts are client modules that Server Components can render directly. Some behaviour works before hydration."
    >
      <p className="page-intro">
        A Server Component can render every FUNSTACK UI <a href="/getting-started#part">part</a>{" "}
        directly. How much a part does before hydration depends on how much of its behaviour the
        browser provides.
      </p>
      <p>
        <Term id="hydration">Hydration</Term> is the moment when React attaches to server-rendered
        HTML in the browser. Before it, the page is plain HTML that only the browser drives. After
        it, React's event handlers and state work.
      </p>

      <h3>
        Per-file <code>"use client"</code>
      </h3>
      <p>
        Each file of the package that needs the browser has its own <code>{'"use client"'}</code>{" "}
        directive. The component namespaces, such as <code>Tabs</code>, are plain objects, so you
        can use them in a Server Component:
      </p>
      <CodeBlock>{`// app/settings.tsx: a Server Component, no "use client"
import { Tabs } from "@funstack/ui/tabs";

export function Settings() {
  return (
    <Tabs.Root defaultValue="general">
      <Tabs.List aria-label="Settings">
        <Tabs.Tab value="general">General</Tabs.Tab>
        <Tabs.Tab value="billing">Billing</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="general"><GeneralSettings /></Tabs.Panel>
      <Tabs.Panel value="billing"><BillingSettings /></Tabs.Panel>
    </Tabs.Root>
  );
}`}</CodeBlock>
      <p>
        Most parts are client modules, because they find their Root through context, which a Server
        Component cannot read. Three components run on the server when a Server Component renders
        them, so you can pass them function props there:
      </p>
      <ul>
        <li>
          The Roots of <a href="/components/progress">Progress</a> and{" "}
          <a href="/components/meter">Meter</a>. Their other parts still go to the browser.
        </li>
        <li>
          <a href="/components/separator">Separator</a>, which sends no code to the browser at all.
        </li>
      </ul>
      <p>
        If a framework renders several server payloads into one page, give each its own{" "}
        <code>identifierPrefix</code>. Otherwise ids from different payloads can collide.
      </p>

      <h3 id="vite-dev">With the Vite dev server</h3>
      <Callout kind="warning" title='Add optimizeDeps: { exclude: ["@funstack/ui"] }'>
        <p>
          This applies to <code>vite dev</code> with <code>@vitejs/plugin-rsc</code>, which FUNSTACK
          Static and other frameworks use. Production builds do not need it.
        </p>
      </Callout>
      <CodeBlock>{`// vite.config.ts
export default defineConfig({
  optimizeDeps: { exclude: ["@funstack/ui"] },
  plugins: [/* funstackStatic(...) or rsc(...), react() */],
});`}</CodeBlock>
      <p>
        Without this setting, the dev server loads the library twice: once for the parts that a
        Server Component renders, and once for the imports in your client components. A part from
        one copy does not see a Root from the other. For example, a <code>NavigationMenu.Link</code>{" "}
        in a client component does not close a Popup that a Server Component rendered.
      </p>
      <p>
        In development, the library logs an error when parts of two copies are on one page. You can
        ignore it if the page contains two separately bundled apps, such as an embedded widget.
      </p>
      <p>
        In client components, import from the subpaths, such as <code>@funstack/ui/tabs</code>.
        FUNSTACK Static pre-bundles the root entry <code>@funstack/ui</code> even when it is
        excluded, so an import from the root entry still loads a second copy.
      </p>
      <p>
        With this setting, the dev server of FUNSTACK Static still prints a warning for each library
        file that a Server Component renders:{" "}
        <code>
          (rsc) warning: client component dependency is inconsistently optimized. It's recommended
          to add the dependency to 'optimizeDeps.exclude'.
        </code>
      </p>
      <p>
        You can ignore this warning unless the library also logs its "parts from two copies" error.
        FUNSTACK Static always tells Vite to pre-bundle the root entry, which causes the warning,
        but the browser loads that bundle only when a client component imports from the root entry.
        Adding the package to <code>environments.client.optimizeDeps.exclude</code> does not remove
        the warning.
      </p>

      <h3 id="js-free">What "JS-free" means</h3>
      <p>
        "JS-free" on this site means that an interaction works without JavaScript. The browser does
        the interaction, so the server HTML works before hydration, and also if JavaScript never
        runs. For example, a component in{" "}
        <a href="/concepts/browser-owned-state#js-free-mode">JS-free mode</a> is JS-free.
      </p>
      <p>
        It does <strong>not</strong> mean that the browser downloads no code. The parts are client
        modules, so in a Server Components app they are loaded and hydrated like any client
        component.
      </p>
      <p>
        The size of the parts is small next to the framework. A page without any client component
        still loads React, react-dom and the RSC client. Each component adds a few KB to that.
      </p>
      <p>
        On a page that never hydrates, such as one rendered with <code>renderToString</code>, the
        HTML of the parts works as <a href="#before-hydration">Before hydration</a> describes. The
        library has no separate variant of the parts for such pages.
      </p>
      <p>
        For a single form control, plain HTML may be enough. The component's page then has a{" "}
        <strong>Plain HTML</strong> section with the HTML to render and what it gives up. See, for
        example, <a href="/components/switch">Switch</a>.
      </p>

      <h3 id="actions-from-the-server">Actions from the server</h3>
      <p>
        A Server Component cannot pass a plain function as an action, because it can pass only props
        that React can send to the browser. It can pass a Server Function:
      </p>
      <CodeBlock>{`import { Accordion } from "@funstack/ui/accordion";
import { saveOpenSections } from "./actions"; // "use server"

<Accordion.Root defaultValue={user.openSections} valueChangeAction={saveOpenSections}>
  ...
</Accordion.Root>`}</CodeBlock>
      <p>
        The component awaits a Server Function that you pass directly. The part shows pending state
        and rolls back on failure. Pass it directly when the UI should wait for the save. A
        navigation by your router also waits, because{" "}
        <a href="/concepts/action-props#pending-actions-hold-transitions">
          React holds its transition
        </a>
        .
      </p>
      <p>
        To save in the background, wrap the call in a Client Component:{" "}
        <code>{"(v) => { void serverFn(v); }"}</code>. A Server Component cannot pass that function.
        Next.js also runs Server Functions one at a time: see{" "}
        <a href="/concepts/nextjs#one-at-a-time">Next.js App Router</a>.
      </p>
      <p>
        On the server, <code>details</code> has no <code>event</code> and no <code>reject</code>,
        because neither can be sent. A Server Function refuses a change by throwing, and the error
        goes to the <a href="/concepts/action-errors">ActionErrorProvider</a>. In a production
        build, it cannot show the message, because{" "}
        <a href="/concepts/nextjs#errors-in-production">React does not send it to the browser</a>.
      </p>
      <p>
        To show your own message and roll back,{" "}
        <a href="/concepts/action-errors#reject-server">wrap the Server Function on the client</a>{" "}
        and call <code>details.reject()</code> there.
      </p>
      <p>
        You can also pass a Server Function to an{" "}
        <a href="/concepts/action-details#on-handler">
          <code>on*</code> handler
        </a>
        . The library calls it without awaiting it, so nothing shows pending. If it rejects, the
        error goes to <code>reportError</code>.
      </p>
      <ConceptExample component="Dialog" href="/components/dialog">
        <p>
          This dialog remembers that the user closed it. Without an <code>onOpenChange</code>,{" "}
          <code>openChangeAction</code> hears both the Close button and Escape. The Server Function
          receives <code>(open, details)</code>. The dialog has no Trigger, so <code>open</code> is
          always <code>false</code>.
        </p>
        <CodeBlock>{`<Dialog.Root
  defaultOpen={!user.sawWelcome}
  openChangeAction={rememberClosed}
>`}</CodeBlock>
      </ConceptExample>

      <h3 id="before-hydration">Before hydration</h3>
      <p>
        The server HTML of every part carries its markup, its ARIA attributes and its data
        attributes. It is therefore accessible and styled from the first paint. What the user can{" "}
        <em>do</em> before hydration depends on who performs the interaction:
      </p>
      <ul>
        <li>
          <strong>What the browser performs works before hydration</strong>, and without JavaScript.
          Examples are a <code>{"<details>"}</code> that opens, a native input that posts with its
          form, and a dialog that an invoker opens. The components use such elements wherever the
          platform offers them. See <a href="/concepts/browser-owned-state">Browser-owned state</a>.
        </li>
        <li>
          <strong>What the library performs starts at hydration.</strong> Examples are an action, a
          transition, and arrow keys where the browser has none. Until then, the part shows its
          server state, and does only what its native element does.
        </li>
        <li>
          <strong>Changes that the browser made before hydration are not lost.</strong> For example,
          the user checked a box or typed text. The component finds the change when it mounts, and
          dispatches it with <code>{'details.reason === "platform"'}</code>. See{" "}
          <a href="/concepts/action-details#reason">
            <code>details.reason</code>
          </a>
          .
        </li>
        <li>
          <strong>A Server Function on a form submits before hydration.</strong> This is React's
          progressive enhancement, for the <code>action</code> of a form or a{" "}
          <code>formAction</code>.
        </li>
      </ul>
      <p>
        The <strong>Before hydration</strong> section of each component page says exactly what
        works.
      </p>
      <ConceptExample component="Accordion" href="/components/accordion">
        <p>
          In JS-free mode, an Accordion works before hydration: opening and closing, the{" "}
          <code>exclusive</code> group and find-in-page. Hydration adds arrow keys and{" "}
          <code>disabled</code>.
        </p>
        <p>
          In library mode, items also open before hydration. When the Accordion hydrates, it
          dispatches one <code>valueChangeAction</code> for the items that the user opened.
        </p>
        <p>
          A Server Component renders this FAQ in JS-free mode, so it opens and closes before the
          page has hydrated:
        </p>
        <Example file="AccordionFaq.tsx">
          <AccordionFaq />
        </Example>
      </ConceptExample>

      <h3 id="late-hydration">Boundaries that hydrate late</h3>
      <p>
        With streaming, a <code>{"<Suspense>"}</code> boundary whose content is still loading keeps
        its server HTML until it hydrates. In a Listbox, a Tree, a Grid or a TagGroup, the user can
        already pick, open or remove items meanwhile. The action itself ends only when the boundary
        has hydrated, so <code>data-pending</code> stays until then.
      </p>
      <p>
        React replaces the server HTML of such a boundary with its fallback if an update outside a
        transition reaches it. To avoid this, change a context or a controlled <code>value</code>{" "}
        above the boundary in an action or in <code>startTransition</code>, and do not create the
        boundary in the function <code>children</code> of the Root.
      </p>
    </DocPage>
  );
}
