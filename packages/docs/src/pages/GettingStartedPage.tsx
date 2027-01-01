import { CodeBlock } from "../components/CodeBlock.js";
import { Term } from "../components/Concept.js";
import { Callout } from "../components/Callout.js";
import { DocPage } from "../components/DocPage.js";
import { ExampleSource } from "../components/Example.js";
import { Table } from "../components/Tables.js";

export function GettingStartedPage() {
  return (
    <DocPage
      title="Getting started"
      description="Install @funstack/ui, import a component from its subpath (and pre-bundle the subpaths under the Vite dev server), and style it with data attributes and CSS."
    >
      <p className="page-intro">
        Install the package, import a component from its subpath, and style it with CSS. There is no
        provider, no theme and no stylesheet to import.
      </p>

      <h3>Install</h3>
      <CodeBlock language="bash">{`npm install @funstack/ui`}</CodeBlock>
      <Callout kind="warning" title="Beta">
        <p>
          <code>@funstack/ui</code> is in beta. Breaking changes can still ship in any release, each
          with a migration note in the release notes. <a href="/roadmap#stability">Stability</a> has
          the details.
        </p>
      </Callout>
      <p>
        React <strong>19.3 or later</strong> is a peer dependency, because the library uses React
        19.3 features such as <code>{"<ViewTransition>"}</code>. The package is ESM only and has no
        other runtime dependencies.
      </p>
      <p>
        Check the version if your project comes from a template. For example, TanStack's{" "}
        <code>@tanstack/cli create</code> writes <code>{'"react": "^19.2.0"'}</code>, and an old
        lockfile may still hold 19.2. Raise the range to <code>^19.3.0</code>.
      </p>
      <p>Some frameworks have a page or a section of their own:</p>
      <ul>
        <li>
          <a href="/concepts/nextjs">Next.js App Router</a>, which runs its own React canary.
        </li>
        <li>
          <a href="/concepts/react-router">React Router framework mode</a>, which has no Server
          Functions.
        </li>
        <li>
          <a href="/concepts/content-security-policy#tanstack-start">TanStack Start</a>, which needs
          a custom server entry if your Content Security Policy uses nonces.
        </li>
      </ul>

      <h3>Imports</h3>
      <p>
        Import each component from its own subpath. The root entry also exports everything, from the
        same files.
      </p>
      <CodeBlock>{`import { Toggle } from "@funstack/ui/toggle";
import { Tabs } from "@funstack/ui/tabs";
import { Accordion } from "@funstack/ui/accordion";
import { Tooltip } from "@funstack/ui/tooltip";

// Also works:
import { Tabs, Toggle } from "@funstack/ui";

// Shared types live in @funstack/ui/types (the root entry exports them too).
import type { ActionDetails, ChangeAction } from "@funstack/ui/types";`}</CodeBlock>
      <p>
        <code>@funstack/ui/types</code> holds the types that several components share:{" "}
        <code>Action</code>, <code>ActionDetails</code>, <code>ChangeAction</code>,{" "}
        <code>ChangeReason</code>, <code>DateLike</code>, <code>MonthLike</code>,{" "}
        <code>Rejectable</code>, <code>RenderProp</code>, <code>StateValue</code>,{" "}
        <code>UrgentChangeHandler</code>, <code>UrgentHandler</code> and <code>WhilePending</code>.
        It contains only types, so importing it costs nothing at runtime. A type that belongs to one
        component, such as <code>TabsValueChangeDetails</code>, comes from that component's subpath.
      </p>
      <p>
        A component with a single element, such as <code>Toggle</code>, is a plain React component.
        A component with several parts, called a compound component, is a namespace:{" "}
        <code>Tabs.Root</code>, <code>Tabs.Tab</code> and so on. The namespace itself is not a
        component.
      </p>
      <p>
        A <Term id="part">part</Term> is one piece of a component that you render yourself. It
        usually renders one element. For example, <code>Tabs.Tab</code> is a part, and so is a whole{" "}
        <code>Toggle</code>.
      </p>
      <p>
        The <Term id="root">Root</Term> is the part of a compound component that holds its state and
        shares it with the other parts. It is usually the outermost part.
      </p>
      <p>
        <a href="/concepts/pending-and-optimistic#terms">Pending &amp; optimistic state</a> defines
        the other terms that these docs use, such as trigger, content region, and optimistic and
        committed value.
      </p>

      <h4 id="vite-dev">With the Vite dev server</h4>
      <p>
        Vite's dev server may reload the page when you add an import of a new subpath. Vite
        pre-bundles each subpath that it finds when it starts. When it meets a new one later, it
        logs "optimized dependencies changed. reloading" and reloads the page. Until then, the page
        can fail with "Invalid hook call" or "Cannot read properties of null (reading 'useState')".
      </p>
      <p>
        To avoid this, list the subpaths that you use in <code>optimizeDeps.include</code>:
      </p>
      <CodeBlock>{`// vite.config.ts
export default defineConfig({
  optimizeDeps: {
    include: ["@funstack/ui/tabs", "@funstack/ui/drawer", "@funstack/ui/toast"],
  },
});`}</CodeBlock>
      <p>
        You can also exclude the package with{" "}
        <code>{'optimizeDeps: { exclude: ["@funstack/ui"] }'}</code>. A React Server Components
        setup <a href="/concepts/server-components#vite-dev">needs this setting anyway</a>.
        Production builds are not affected.
      </p>

      <h3 id="app-root">The root of your app</h3>
      <p>
        Render an <a href="/concepts/action-errors">ActionErrorProvider</a> and a{" "}
        <a href="/components/toast">Toast.Viewport</a> once, around your app. When an action fails,
        the component goes back to what it showed before, and the provider tells the user. Your
        components then need no code for errors. This is the root of this site, with{" "}
        <code>className</code>s of its own:
      </p>
      <ExampleSource file="AppRoot.tsx" />

      <h3>A first component</h3>
      <CodeBlock>{`"use client";
import { Toggle } from "@funstack/ui/toggle";
import { saveFavorite } from "./api";

export function FavoriteButton({ postId, initial }: { postId: string; initial: boolean }) {
  return (
    <Toggle
      className="favorite"
      defaultPressed={initial}
      pressedChangeAction={(pressed) => saveFavorite(postId, pressed)}
    >
      Favorite
    </Toggle>
  );
}`}</CodeBlock>
      <p>
        <code>pressedChangeAction</code> is an <a href="/concepts/action-props#action">action</a>.
        While its promise is pending, the button already shows the new state, which is the{" "}
        <a href="/concepts/pending-and-optimistic#optimistic">optimistic</a> value, and carries{" "}
        <code>data-pending</code>. If the promise rejects, the state rolls back, and the error goes
        to the provider at the root. See <a href="/concepts/action-props">Action props</a> for the
        details.
      </p>

      <h3 id="styling">Styling: data attributes and CSS</h3>
      <p>
        Components render plain, accessible HTML and ship no styles. Their state appears as{" "}
        <code>data-*</code> attributes. A true state is present with an empty value, such as{" "}
        <code>{'data-pending=""'}</code>, and a false one is absent. A state with several values
        carries the value, such as <code>{'data-orientation="vertical"'}</code>.
      </p>
      <CodeBlock language="css">{`.favorite[data-pressed] { background: gold; }
.favorite[data-pending] { cursor: progress; opacity: 0.8; }
.favorite[data-disabled] { opacity: 0.5; }

/* Interaction state comes from the platform, not from attributes. */
.favorite:hover { filter: brightness(1.05); }
.favorite:focus-visible { outline: 2px solid; }`}</CodeBlock>
      <p>
        Hover, focus and active state have no attributes. Use <code>:hover</code>,{" "}
        <code>:focus-visible</code> and <code>:active</code>. The <code>data-*</code> variants of
        Tailwind work as they are, for example{" "}
        <code>data-pressed:bg-amber-300 data-pending:opacity-80</code>.
      </p>
      <p id="popup-display">
        Set <code>display</code> on a popup only in its open state. The browser hides a closed popup
        with <code>display: none</code> in its own stylesheet, and any <code>display</code> of yours
        overrides that. For example, a popup class with <code>display: grid</code> shows the popup
        while it is closed.
      </p>
      <CodeBlock language="css">{`.card:popover-open { display: grid; } /* a popover */
.sheet:open { display: flex; }        /* a <dialog>: Dialog, AlertDialog, Drawer */`}</CodeBlock>
      <p>
        In development, a closed Popup that is displayed logs a <code>console.error</code>. The
        message names the part and says where its <code>display</code> comes from.
      </p>
      <p>
        When CSS is not enough, <code>className</code>, <code>style</code> and <code>children</code>{" "}
        also accept a function of the part's state:
      </p>
      <CodeBlock>{`<Toggle
  className={({ pressed, pending }) => (pending ? "fav busy" : pressed ? "fav on" : "fav")}
>
  {({ pressed, pending }) => (pending ? <Spinner /> : pressed ? <StarFilled /> : <StarOutline />)}
</Toggle>`}</CodeBlock>

      <p>
        Each component page lists the fields of a part's state object in the <strong>State</strong>{" "}
        line under the part's props table.
      </p>
      <p>
        To render a different element, such as a link or your design system's button, pass{" "}
        <code>render</code>. See{" "}
        <a href="/concepts/render">
          Replacing the element: <code>render</code>
        </a>
        .
      </p>

      <h3 id="development-messages">Development messages</h3>
      <p>
        In development, the library checks how you use it and logs messages. There are two levels:
      </p>
      <ul>
        <li>
          <code>console.error</code> means that something is broken for your users, such as a
          control without an accessible name or an invalid value. Fix these.
        </li>
        <li>
          <code>console.warn</code> is advice. The component still works. For example, you passed a
          prop that has no effect there.
        </li>
      </ul>
      <p>
        If your test suite fails on <code>console.error</code>, it can let the warnings through. In
        these docs, "a warning is logged" can mean either level.
      </p>

      <h3>What the components share</h3>
      <p>These props mean the same on every component that has them:</p>
      <Table
        head={["Prop", "Meaning"]}
        rows={[
          [
            "`x` / `defaultX` / `xChangeAction`",
            "Controlled value, initial uncontrolled value, and the action called on every change.",
          ],
          [
            "`transition`",
            "On a part whose content depends on the component's state. It renders a `<ViewTransition>` around the part, which animates the part's changes. See [The transition prop](/concepts/transitions#transition-prop).",
          ],
          [
            "`render`",
            "Replaces the rendered element. There is no `asChild` and no `as`. See [Replacing the element](/concepts/render).",
          ],
          ["`ref`", "An ordinary prop on every part that renders an element."],
          ["`experimental_*`", "Opt-in use of a platform feature that is not in every engine yet."],
        ]}
      />
      <p>
        Every component with an action also has the attribute <code>data-pending</code> while that
        action is pending.
      </p>
    </DocPage>
  );
}
