import { CodeBlock } from "../components/CodeBlock.js";
import { Term } from "../components/Concept.js";
import { Callout } from "../components/Callout.js";
import { DocPage } from "../components/DocPage.js";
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
        React <strong>19.3 or later</strong> is a peer dependency (<code>react</code> and{" "}
        <code>react-dom</code> <code>&gt;=19.3.0</code>). The library relies on React 19.3 features
        such as <code>&lt;ViewTransition&gt;</code> and <code>addTransitionType</code>. The package
        is ESM only and has no other runtime dependencies. A project template can still ask for an
        older React: TanStack's <code>@tanstack/cli create</code> writes{" "}
        <code>"react": "^19.2.0"</code>. A fresh install resolves that range to the latest 19.x, but
        a lockfile made earlier may hold 19.2, so raise the range to <code>^19.3.0</code>.
      </p>
      <p>
        With the Next.js App Router, which runs its own React canary, see{" "}
        <a href="/concepts/nextjs">Next.js App Router</a>. With React Router in framework mode,
        which has no Server Functions, see{" "}
        <a href="/concepts/react-router">React Router framework mode</a>. With TanStack Start under
        a Content Security Policy with nonces, the default server handler gives React the nonce in a
        form that leaves the library's <code>&lt;style&gt;</code> elements without it, so it needs a
        custom server entry (
        <a href="/concepts/content-security-policy#tanstack-start">Content Security Policy</a>).
      </p>

      <h3>Imports</h3>
      <p>
        Every component has its own subpath, which is the documented form. The root entry re-exports
        everything, and both resolve to the same files.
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
        <code>@funstack/ui/types</code> holds the types that several components share and none owns:{" "}
        <code>Action</code>, <code>ActionDetails</code>, <code>ChangeAction</code>,{" "}
        <code>ChangeReason</code>, <code>Rejectable</code>, <code>RenderProp</code>,{" "}
        <code>StateValue</code>, <code>UrgentChangeHandler</code>, <code>UrgentHandler</code> and{" "}
        <code>WhilePending</code>. It contains types only, so importing it costs nothing at runtime.
        A type that belongs to one component (<code>TabsValueChangeDetails</code>) comes from that
        component's subpath; the component subpaths do not re-export the shared types.
      </p>
      <p>
        Single-element components are plain components (<code>Toggle</code>). Compound components
        are a namespace of parts (<code>Tabs.Root</code>, <code>Tabs.Tab</code>, ...). The namespace
        itself is not a component.
      </p>
      <p>
        A <Term id="part">part</Term> is one piece of a component that you render yourself and that
        usually renders one element: <code>Tabs.Tab</code> is a part, and so is a whole{" "}
        <code>Toggle</code>. The <Term id="root">Root</Term> is the part of a compound component
        that holds its state (and its transition, when it has one) and provides them to the other
        parts through context; it is usually, not always, the outermost part. Other recurring words
        (trigger, content region, optimistic and committed value) are defined on{" "}
        <a href="/concepts/pending-and-optimistic#terms">Pending & optimistic state</a>.
      </p>

      <h4 id="vite-dev">With the Vite dev server</h4>
      <p>
        When the dev server starts, Vite scans your code (lazy <code>import()</code>s included) and
        pre-bundles each dependency it finds; every subpath counts as one. When the dev server meets
        a subpath for the first time after it has started (an import you added while it was
        running), it pre-bundles again, logs "optimized dependencies changed. reloading" and reloads
        the page. Until that reload the page can run two copies of React and fail with "Invalid hook
        call" ("Cannot read properties of null (reading 'useState')"). After the reload it works. To
        avoid it, list the subpaths you use in <code>optimizeDeps.include</code>, so they are
        pre-bundled when the server starts:
      </p>
      <CodeBlock>{`// vite.config.ts
export default defineConfig({
  optimizeDeps: {
    include: ["@funstack/ui/tabs", "@funstack/ui/drawer", "@funstack/ui/toast"],
  },
});`}</CodeBlock>
      <p>
        Excluding the package, <code>{'optimizeDeps: { exclude: ["@funstack/ui"] }'}</code>, avoids
        it too, and is the setting a React Server Components setup needs anyway (
        <a href="/concepts/server-components#vite-dev">With the Vite dev server</a>). Production
        builds are not affected.
      </p>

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
        <code>pressedChangeAction</code> is an <a href="/concepts/action-props#action">action</a>:
        it runs inside a transition. While the returned promise is pending, the button already shows
        the new pressed state (<a href="/concepts/pending-and-optimistic#optimistic">optimistic</a>)
        and carries <code>data-pending</code>. If it rejects, the pressed state rolls back and the
        error goes to the nearest Error Boundary. The{" "}
        <a href="/concepts/action-props">Action props</a> page explains the details.
      </p>

      <h3 id="styling">Styling: data attributes and CSS</h3>
      <p>
        Components render plain, accessible HTML and ship no styles. Library state appears as{" "}
        <code>data-*</code> attributes, emitted by presence (<code>data-pending=""</code> when true,
        absent when false). Enum-like states carry a value (<code>data-orientation="vertical"</code>
        ).
      </p>
      <CodeBlock language="css">{`.favorite[data-pressed] { background: gold; }
.favorite[data-pending] { cursor: progress; opacity: 0.8; }
.favorite[data-disabled] { opacity: 0.5; }

/* Interaction state comes from the platform, not from attributes. */
.favorite:hover { filter: brightness(1.05); }
.favorite:focus-visible { outline: 2px solid; }`}</CodeBlock>
      <p>
        Hover, focus and active state are deliberately not attributes: use <code>:hover</code>,{" "}
        <code>:focus-visible</code> and <code>:active</code>. Tailwind's <code>data-*</code>{" "}
        variants work as is: <code>data-pressed:bg-amber-300 data-pending:opacity-80</code>.
      </p>
      <p id="popup-display">
        A closed popup is hidden by the browser&apos;s own stylesheet, with{" "}
        <code>display: none</code> on a popover that is not <code>:popover-open</code> and on a{" "}
        <code>&lt;dialog&gt;</code> that is not open. A <code>display</code> in your stylesheet
        overrides it, whatever the selector, so a popup class with <code>display: grid</code> shows
        the popup while it is closed. Set <code>display</code> on the open state only:
      </p>
      <CodeBlock language="css">{`.card:popover-open { display: grid; } /* a popover */
.sheet:open { display: flex; }        /* a <dialog>: Dialog, AlertDialog, Drawer */`}</CodeBlock>
      <p>
        In development, a Popup that is closed but displayed logs a <code>console.error</code>{" "}
        naming the part and where its <code>display</code> comes from (the <code>style</code> prop
        or a stylesheet rule), once per part and cause. The check runs when the Popup mounts and
        after each close, once its exit transition has finished.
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
        To render a different element (your design system's button, a link), pass{" "}
        <code>render</code>; see{" "}
        <a href="/concepts/render">
          Replacing the element: <code>render</code>
        </a>
        .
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
            "On parts whose content is driven by library state: renders a `<ViewTransition>` around the part. A class animates only this instance's own changes (the ones the library dispatched for it) and its own mount and unmount (when the part is the top of what mounts or unmounts); a map from transition type to class follows React's rules. Without it the part renders no `<ViewTransition>`. See [The transition prop](/concepts/transitions#transition-prop).",
          ],
          [
            "`render`",
            "Replaces the rendered element (no `asChild`, no `as`). See [Replacing the element](/concepts/render).",
          ],
          ["`ref`", "An ordinary prop on every part that renders an element."],
          ["`experimental_*`", "Opt-in use of a platform feature that is not in every engine yet."],
        ]}
      />
      <p>
        One attribute is shared too, but it is not a prop: every component with an action renders{" "}
        <code>data-pending</code> while an action dispatched through it is in flight (see{" "}
        <a href="#styling">Styling</a> above).
      </p>
    </DocPage>
  );
}
