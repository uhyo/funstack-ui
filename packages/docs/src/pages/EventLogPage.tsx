import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { DocPage } from "../components/DocPage.js";
import { Example } from "../components/Example.js";
import { PropsTable, Table } from "../components/Tables.js";
import { EventLogRows } from "../examples/EventLogRows.js";

export function EventLogPage() {
  return (
    <DocPage
      title="Event log"
      description="EventLogProvider: one app-level channel for logging and analytics. Every open request and every close fact of the overlays below it (and, in JS-free mode, every open and close the browser performed) arrives as a plain-data entry (kind, component, state, value, reason, scope), synchronously and without making any component wait for a pending action."
    >
      <p className="page-intro">
        <code>EventLogProvider</code> reports what the overlays below it do, for logging and
        analytics. You put one provider above your app, and not a prop on each component. It calls
        your function with one entry of plain data for each request and each fact.
      </p>
      <p>
        A provider does not change how the components behave. Your function is called synchronously
        and outside any transition, and nothing waits for it.
      </p>

      <CodeBlock>{`import { EventLogProvider } from "@funstack/ui/event-log";

<EventLogProvider onEvent={(entry) => analytics.track(entry)}>
  <App />
</EventLogProvider>`}</CodeBlock>

      <Example file="EventLogRows.tsx" css="event-log.css">
        <EventLogRows />
      </Example>

      <h3 id="why">Why not an action prop</h3>
      <p>
        An action prop is the wrong place for a log. It{" "}
        <a href="/concepts/action-props#no-action">puts the change in a transition</a>, and a
        transition waits for every pending action in the app. For example, a menu with an{" "}
        <code>openChangeAction</code> that only logs does not open until a pending save has
        finished.
      </p>
      <p>
        An <code>on*</code> handler such as <code>onOpenChange</code> makes nothing wait, but it
        hears only the closes that the browser performed. The event log hears opens and closes
        alike.
      </p>
      <p>
        An entry is a record, not a way to react to a change. To act when a popup opens, pass{" "}
        <code>openChangeAction</code>. To act on a dismissal, pass <code>onOpenChange</code>.
      </p>

      <h3 id="provider">The provider</h3>
      <PropsTable
        rows={[
          {
            name: "onEvent",
            type: "(entry: EventLogEntry) => void",
            description:
              "Called with every entry from a component below this provider. It is synchronous, outside any transition and not awaited. If it throws or its promise rejects, the error goes to `reportError` and the component goes on.",
          },
          {
            name: "id",
            type: "string",
            description:
              "A label. The entries from below carry it in `scope`, after the ids of the providers above. Set the provider's `key` to the instance that it labels, so that the id never changes.",
          },
          { name: "children", type: "ReactNode", description: "The components to log." },
        ]}
      />
      <p>
        Both props are optional. A provider with only an <code>id</code> adds a label, and one with
        only <code>onEvent</code> listens. It renders no element. Import it from{" "}
        <code>@funstack/ui/event-log</code> or from the root entry. The type{" "}
        <code>EventLogEntry</code> is also exported from <code>@funstack/ui/types</code>.
      </p>

      <h3 id="entry">The entry</h3>
      <CodeBlock language="typescript">{`interface EventLogEntry {
  /**
   * Asked (where the action is or would be called) or told (where the fact handler is, or
   * what the browser did to a JS-free popup, an open included).
   */
  readonly kind: "request" | "fact";
  /** The component as imported: "Menu", "AlertDialog", "NavigationMenu". */
  readonly component: string;
  /** The state, named as its controlled prop: "open". */
  readonly state: string;
  /** The value asked for or reported: true / false for open. */
  readonly value?: unknown;
  /** Why: "activate" | "dismiss" | "platform" | "timeout". */
  readonly reason: ChangeReason;
  /** The ids of the providers above the component, outermost first. */
  readonly scope: readonly string[];
}`}</CodeBlock>
      <ul>
        <li>
          <strong>An entry is plain data.</strong> It contains no DOM event, element or function, so
          you can store it, pass it to <code>JSON.stringify</code> or send it to a Server Function.
        </li>
        <li>
          <strong>
            <code>kind</code>, <code>component</code> and <code>state</code> together name one prop.
          </strong>{" "}
          For example, <code>{'{ kind: "request", component: "Menu", state: "open" }'}</code> is the{" "}
          <code>openChangeAction</code> of a <code>Menu.Root</code>, and{" "}
          <code>{'{ kind: "fact", ... }'}</code> is its <code>onOpenChange</code>. The docs of that
          prop say when it is called and with which <code>reason</code>.
        </li>
        <li>
          <strong>A request is only an attempt.</strong> It is logged before the action is called,
          so it is also there if the action rejects or if you do not adopt the change. No entry
          tells you the outcome.
        </li>
        <li>
          <strong>Each call has one entry.</strong> A request that the component drops has none, for
          example a click on a disabled Trigger.
        </li>
      </ul>
      <Callout title="Ignore what you do not know">
        <p>
          Entries may get new fields, new values of <code>kind</code> and new components. Skip an
          entry whose <code>kind</code> you do not know, and ignore fields that you do not know. To
          allow this, <code>component</code> and <code>state</code> have the type{" "}
          <code>string</code>.
        </p>
      </Callout>

      <h3 id="coverage">What is logged</h3>
      <p>
        The log covers nine components: Dialog, AlertDialog, Drawer, Popover, Menu, Combobox,
        MultiSelect, HoverCard and NavigationMenu. A context menu and a submenu are each a{" "}
        <code>Menu.Root</code>, and a NavigationMenu logs for each <code>Item</code>. All entries
        have <code>{'state: "open"'}</code>.
      </p>
      <Table
        head={["kind", "Logged for", "value"]}
        rows={[
          [
            '`"request"`',
            'Every open, and every close that a part asks for, whether or not there is an `openChangeAction`. Also a popup that a script opens or that is found open at hydration, with `reason: "platform"`, and a dismissal that the library itself holds, with `reason: "dismiss"`.',
            "`true` or `false`",
          ],
          [
            '`"fact"`',
            "Every close without a part: Escape, a click outside, focus leaving, a swipe or your own invoker. It is logged whether or not there is an `onOpenChange`. Also a part's close on a controlled Root without `openChangeAction`.",
            "`false`",
          ],
          [
            '`"fact"`',
            "In JS-free mode, every open and every close, once the component has hydrated. See [JS-free mode](#js-free).",
            "`true` or `false`",
          ],
        ]}
      />
      <p>
        If the user dismisses a popup while a part's close is still pending, there are two entries:
        a request and then a fact.
      </p>
      <p>
        <strong>One gesture can close several popups</strong>, and each logs its own fact. For
        example, a click outside closes both a Dialog and a Popover inside it. The popovers come
        first, the innermost one first, and then the dialogs. The exception is a Dialog inside a
        Popover: the Popover comes first. In Firefox and Safari, that Dialog's close is not logged
        if the Popover's content unmounts with it.
      </p>
      <p>
        <strong>A change that your app makes has no entry.</strong> When your code sets the{" "}
        <code>open</code> of a controlled Root, for example from a shortcut, the library asks nobody
        and reports nothing. This holds for opens and closes. Log the change where you set the
        state. A dismissal of such an overlay is still logged, and so is a close that one of its
        parts asks for.
      </p>

      <h3 id="js-free">JS-free mode</h3>
      <p>
        A component is in <a href="/concepts/browser-owned-state#js-free-mode">JS-free mode</a> when
        its Root has none of <code>open</code>, <code>defaultOpen</code>,{" "}
        <code>openChangeAction</code> and <code>onOpenChange</code>. For a NavigationMenu, this is
        decided on each <code>Item</code>. Popover, Dialog, AlertDialog, Drawer and NavigationMenu
        have this mode.
      </p>
      <p>
        Under a provider, such a component logs what the browser did to its popup, once it has
        hydrated. Nothing else changes. It stays JS-free, and its content is still in the server
        HTML.
      </p>
      <CodeBlock>{`<EventLogProvider onEvent={track}>
  <AlertDialog.Root>…</AlertDialog.Root> {/* JS-free, and logged */}
</EventLogProvider>
// Trigger:          { kind: "fact", component: "AlertDialog", state: "open", value: true,  reason: "activate", scope: [] }
// Cancel or Action: { kind: "fact", component: "AlertDialog", state: "open", value: false, reason: "activate", scope: [] }
// Escape instead:   { kind: "fact", component: "AlertDialog", state: "open", value: false, reason: "dismiss",  scope: [] }`}</CodeBlock>
      <ul>
        <li>
          <strong>Every entry is a fact, also for an open.</strong> The browser opens and closes the
          popup, so the library has no request to report. To count opens in both modes, check{" "}
          <code>value === true</code> and ignore <code>kind</code>.
        </li>
        <li>
          <strong>The reasons are the same as in library mode:</strong>
        </li>
      </ul>
      <Table
        head={["Change", "reason"]}
        rows={[
          ["An open by the Trigger, by your own invoker, or by interest", '`"activate"`'],
          ["An open by a script: `showPopover()`, `showModal()` or `show()`", '`"platform"`'],
          ["The popup found open when it hydrates (opened before)", '`"platform"`'],
          [
            'A close by a button: the Trigger, a Close part, a NavigationMenu Link that the user followed, your own invoker, or a `method="dialog"` form',
            '`"activate"`',
          ],
          [
            "Every other close: Escape, a click outside, lost interest, focus leaving, another popup hiding it, a script, or an `<Activity>` or a Suspense boundary hiding it",
            '`"dismiss"`',
          ],
        ]}
      />
      <p>
        What happens before hydration is not logged. If the user opened a popup before hydration,
        one entry with <code>{'reason: "platform"'}</code> says that it is open.
      </p>
      <p>These are not logged:</p>
      <ul>
        <li>The value of a form control, a Toggle, a ToggleGroup or a Tabs.</li>
        <li>The selection in a Listbox, a Tree or a Grid.</li>
        <li>What opens in an Accordion, a Collapsible or a Tree.</li>
        <li>
          A Tooltip or a Toast. For a toast, log in its <code>onClose</code>.
        </li>
        <li>
          The <code>action</code> of a pure trigger, such as a <code>Button</code> or a{" "}
          <code>Menu.Item</code>. Log in the action itself. The close of the menu that follows is
          logged.
        </li>
        <li>Anything on the server.</li>
      </ul>

      <h3 id="scope">Which instance: scope</h3>
      <p>
        An entry names its instance only through <code>scope</code>: the ids of the providers above
        the component, from the outermost to the innermost. To tell instances apart, wrap each one
        in a provider that has only an <code>id</code>. A Server Component can render it.
      </p>
      <CodeBlock>{`<EventLogProvider onEvent={track}>
  <EventLogProvider id="orders">
    {rows.map((row) => (
      <EventLogProvider key={row.id} id={\`row:\${row.id}\`}>
        <RowMenu row={row} />
      </EventLogProvider>
    ))}
  </EventLogProvider>
</EventLogProvider>
// A row's menu:
// { kind: "request", component: "Menu", state: "open", value: true,
//   reason: "activate", scope: ["orders", "row:42"] }`}</CodeBlock>
      <ul>
        <li>
          <strong>A provider is cheap.</strong> It renders no element, and a new{" "}
          <code>onEvent</code> function does not re-render what is below it. Only a changed{" "}
          <code>id</code> does.
        </li>
        <li>
          <strong>The content of a popup is in the scope of its Root</strong>, because React context
          reaches into the popup.
        </li>
        <li>
          <strong>A submenu has the same scope as its parent menu</strong>, so their entries look
          the same. To tell them apart, put a provider with an <code>id</code> around the submenu's
          Root. The submenu is still an item of its parent menu.
        </li>
      </ul>
      <CodeBlock>{`<Menu.Popup>
  <Menu.Item action={rename}>Rename</Menu.Item>
  <EventLogProvider id="report">
    <Menu.Root>
      <Menu.SubmenuTrigger>Report an issue</Menu.SubmenuTrigger>
      <Menu.Popup>…</Menu.Popup>
    </Menu.Root>
  </EventLogProvider>
</Menu.Popup>
// The row's menu: scope ["orders", "row:42"]; its submenu: ["orders", "row:42", "report"]`}</CodeBlock>

      <h3 id="nested">Nested providers</h3>
      <p>
        Every provider above the component that has an <code>onEvent</code> is called with the same
        entry, the innermost first. Nothing can stop an entry on its way up, so the logger of one
        feature cannot hide entries from the app's analytics.
      </p>

      <h3 id="batching">Sending entries to a server</h3>
      <p>
        <code>onEvent</code> is called once per entry, often several times in one interaction.
        Collect the entries in a client function and send them together, for example when the page
        is hidden:
      </p>
      <CodeBlock>{`"use client";
import { EventLogProvider } from "@funstack/ui/event-log";
import type { EventLogEntry } from "@funstack/ui/event-log";

const queue: EventLogEntry[] = [];

function flush() {
  if (queue.length === 0) return;
  navigator.sendBeacon("/api/ui-log", JSON.stringify(queue.splice(0)));
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  setInterval(flush, 10_000);
}

export function UiLog({ children }: { children: React.ReactNode }) {
  return <EventLogProvider onEvent={(entry) => queue.push(entry)}>{children}</EventLogProvider>;
}`}</CodeBlock>
      <p>
        You can also pass a Server Function as <code>onEvent</code>. It makes one network call per
        entry, and a framework may run those calls one at a time, so use it only for a few entries.
      </p>
    </DocPage>
  );
}
