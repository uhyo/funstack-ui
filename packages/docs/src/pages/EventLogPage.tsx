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
        Logging and analytics observe the components through one provider above them, not through a
        prop on each part. <code>EventLogProvider</code> is called with one entry of plain data for
        each request a component makes and each fact it reports, exactly where its own callback is
        or would be called. It is synchronous, outside any transition and never awaited, so a
        component under it behaves exactly as it does without it: it never waits for a pending
        action because of the log.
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
        A component prop either decides (an{" "}
        <a href="/concepts/action-props">
          action like <code>openChangeAction</code>
        </a>
        ) or is told (a fact handler like <code>onOpenChange</code>). Neither is right for a log. An
        action prop added only to log puts the part on the transition path, and a transition waits
        for every pending action in the app: with a row save pending, opening another row&apos;s
        menu took 1082 ms with a logging-only <code>openChangeAction</code> and 273 ms without it. A
        fact handler hears facts only: the closes the browser performed, not opens and not the
        closes a part asks for. The event log hears both and changes nothing.
      </p>
      <p>
        It is not a way to react to a change: an entry is a record. To act on an open, pass{" "}
        <code>openChangeAction</code>; to act on a dismissal, pass <code>onOpenChange</code>.
      </p>

      <h3 id="provider">The provider</h3>
      <PropsTable
        rows={[
          {
            name: "onEvent",
            type: "(entry: EventLogEntry) => void",
            description:
              "Called with every entry from a component below this provider. Synchronous, outside any transition (a `setState` in it is urgent), not awaited, its return value not read. A throw or a rejected promise goes to `reportError` and the component goes on.",
          },
          {
            name: "id",
            type: "string",
            description:
              "A label: the entries from below carry it in `scope`, after the ids of the providers above. Key the provider with the instance it labels so the id never changes.",
          },
          { name: "children", type: "ReactNode", description: "The components to log." },
        ]}
      />
      <p>
        Both props are optional: a provider with only <code>id</code> labels, one with only{" "}
        <code>onEvent</code> listens. It renders no element. Import it from{" "}
        <code>@funstack/ui/event-log</code> or the root entry; <code>EventLogEntry</code> is also
        exported from <code>@funstack/ui/types</code>.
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
          <strong>Plain data.</strong> No DOM event, no element, no function: an entry can be
          stored, sent with <code>JSON.stringify</code> and passed to a Server Function as it is.
        </li>
        <li>
          <strong>
            <code>kind</code> + <code>component</code> + <code>state</code> name one prop.
          </strong>{" "}
          <code>{`{ kind: "request", component: "Menu", state: "open" }`}</code> is{" "}
          <code>Menu.Root</code>&apos;s <code>openChangeAction</code>;{" "}
          <code>{`{ kind: "fact", ... }`}</code> is its <code>onOpenChange</code>. That prop&apos;s
          docs say when it is called and with which <code>reason</code>.
        </li>
        <li>
          <strong>A request is an attempt.</strong> It is logged before the action is called, so a
          request the action rejects, that a controlled parent does not adopt, or that a later
          request or a dismissal overtakes was still logged. There are no outcome entries.
        </li>
        <li>
          <strong>One entry per call.</strong> A close the library asks for is a request, one the
          browser performed is a fact, and a part&apos;s close on a controlled Root without{" "}
          <code>openChangeAction</code> is one fact. Only a part&apos;s close that a dismissal
          overtakes is two entries, because two calls were made. A request the component drops (the
          popup is already opening, a disabled Trigger) has no entry.
        </li>
      </ul>
      <Callout title="Ignore what you do not know">
        <p>
          The entry may grow: new fields, new values of <code>kind</code>, more components. Skip an
          entry whose <code>kind</code> you do not know, and ignore fields you do not know.{" "}
          <code>component</code> and <code>state</code> are typed <code>string</code> so that a new
          component is not a type change.
        </p>
      </Callout>

      <h3 id="coverage">What is logged</h3>
      <p>
        The nine components with an <code>open</code> state owned by the library: Dialog,
        AlertDialog, Drawer, Popover, Menu (also a context menu and a submenu, each a{" "}
        <code>Menu.Root</code>), Combobox, MultiSelect, HoverCard and NavigationMenu (its{" "}
        <code>Item</code>s). All entries have <code>state: &quot;open&quot;</code>.
      </p>
      <Table
        head={["kind", "Logged for", "value"]}
        rows={[
          [
            '`"request"`',
            'Every open and every close a part asks for (Trigger, item, Close, Form, a key), with or without `openChangeAction`; a popup found open at hydration (`reason: "platform"`); a close the library holds (`"dismiss"`).',
            "`true` or `false`",
          ],
          [
            '`"fact"`',
            "Every close the browser or the user performed without a part: Escape, a click outside, focus leaving, a swipe, your own invoker; and a part's close on a controlled Root without `openChangeAction`. With or without `onOpenChange`.",
            "`false`",
          ],
          [
            '`"fact"`',
            "A component in JS-free mode, after hydration: every open and every close the browser performed (below).",
            "`true` or `false`",
          ],
        ]}
      />
      <p>
        A part&apos;s close that a dismissal overtakes is two entries, a request and then a fact:
        two calls were made.
      </p>
      <p>
        <strong>One gesture, several popups.</strong> When one gesture closes several popups (a
        click outside a Popover open inside a Dialog, Escape on popups shown at load), each logs its
        own fact: the popover-based ones (Popover, Menu, a submenu, the Combobox and MultiSelect
        listboxes, HoverCard, a NavigationMenu panel) innermost first, then the dialogs, in every
        browser. A Dialog inside a Popover is the exception: the Popover comes first, and in Firefox
        and Safari the Dialog&apos;s close is not logged when the Popover&apos;s content unmounts
        with it.
      </p>
      <p>
        An entry is written only where the library calls, or would call, the component&apos;s{" "}
        <code>openChangeAction</code> or <code>onOpenChange</code>, or, in JS-free mode, where the
        browser changed the popup (below). A change your app makes has no such call, so it has no
        entry, even though the component is in the list above:
      </p>
      <ul>
        <li>
          <strong>
            A change your app makes through <code>open</code>.
          </strong>{" "}
          When your code sets a controlled Root&apos;s <code>open</code> (from a menu item, a
          shortcut or a store), the library is told the new value; it asks nobody and reports
          nothing. This holds for opens and closes alike. A dismissal of that overlay, and a close
          one of its parts asks for, are still logged. So an overlay your app opens itself logs its
          closes but not its open: log the open where you set the state.
        </li>
      </ul>
      <h3 id="js-free">JS-free mode</h3>
      <p>
        Popover, Dialog, AlertDialog, Drawer and a NavigationMenu <code>Item</code> are in{" "}
        <a href="/concepts/browser-owned-state#js-free-mode">JS-free mode</a> when the Root (for
        NavigationMenu, the <code>Item</code>) has none of <code>open</code>,{" "}
        <code>defaultOpen</code>, <code>openChangeAction</code> and <code>onOpenChange</code>. Under
        a provider such a component logs what the browser did to its popup, once it has hydrated.
        Nothing else changes: it stays JS-free, and its content is still in the server HTML.
      </p>
      <CodeBlock>{`<EventLogProvider onEvent={track}>
  <AlertDialog.Root>…</AlertDialog.Root> {/* JS-free, and logged */}
</EventLogProvider>
// Trigger:          { kind: "fact", component: "AlertDialog", state: "open", value: true,  reason: "activate", scope: [] }
// Cancel or Action: { kind: "fact", component: "AlertDialog", state: "open", value: false, reason: "activate", scope: [] }
// Escape instead:   { kind: "fact", component: "AlertDialog", state: "open", value: false, reason: "dismiss",  scope: [] }`}</CodeBlock>
      <ul>
        <li>
          <strong>Facts only, opens included.</strong> The browser&apos;s invokers open and close
          the popup and the library holds nothing, so there is no request: an open is a fact with{" "}
          <code>value: true</code>. To count opens across both modes, read{" "}
          <code>value === true</code> whatever the <code>kind</code>.
        </li>
        <li>
          <strong>The same reasons as library mode.</strong>
        </li>
      </ul>
      <Table
        head={["Change", "reason"]}
        rows={[
          [
            "An open: the Trigger, another invoker, interest, a script's `showPopover()` / `showModal()`",
            '`"activate"`',
          ],
          ["The popup found open when it hydrates (opened before)", '`"platform"`'],
          [
            'A close by a button: the Trigger of a popover pressed again, a Close part (also one with `action`, once it settled), a followed NavigationMenu Link, your own `popovertarget` / `commandfor` button, a `method="dialog"` form',
            '`"activate"`',
          ],
          [
            "Every other close: Escape, a click outside, lost interest, focus leaving a navigation panel, another popover or a modal dialog hiding it, a script, the layer around it closing or a boundary hiding it (an `<Activity>`, a Suspense fallback)",
            '`"dismiss"`',
          ],
        ]}
      />
      <p>
        Nothing is logged for what happens before hydration (the page keeps the state, not its
        history). Each popup logs its own events once per change. A popover&apos;s close is logged
        when the hide starts (its closing <code>beforetoggle</code>), its open once it has happened;
        a dialog&apos;s close at its <code>close</code> event. So the order is library mode&apos;s
        (below).
      </p>
      <p>
        Not logged (yet): the value of Combobox, MultiSelect and the other form controls, Tabs,
        Accordion and the other state owners, Tooltip and Toast (a toast&apos;s <code>onClose</code>{" "}
        is where to log it), and pure triggers: a <code>Menu.Item</code>
        &apos;s, a <code>Button</code>&apos;s or a Close part&apos;s own <code>action</code> (log
        those in the action; the menu close that follows a <code>Menu.Item</code> is logged).
        Nothing is logged on the server.
      </p>

      <h3 id="scope">Which instance: scope</h3>
      <p>
        An entry names its instance through <code>scope</code> alone: the ids of the providers above
        the component, outermost first. Wrap each instance you want to tell apart in an{" "}
        <code>id</code>-only provider, keyed by the instance. Its props are serialisable, so a
        Server Component can render it.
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
          <strong>Cheap.</strong> A provider renders no element and re-renders nothing below it when
          it re-renders, even with a new <code>onEvent</code> function each time. Only a changed{" "}
          <code>id</code> re-renders the components below, which is why the key should be the
          instance. <code>scope</code> is one frozen array per provider, shared by its entries.
        </li>
        <li>
          <strong>A popup&apos;s content is in its Root&apos;s scope</strong>: context follows the
          React tree through the top layer. Two menus in one scope are told apart by one more
          provider.
        </li>
        <li>
          <strong>A submenu is the common case.</strong> A submenu is a <code>Menu.Root</code> in
          its parent&apos;s scope, so its entries equal the parent&apos;s. An <code>id</code>-only
          provider around the submenu&apos;s Root labels it (and the submenus inside it); the
          provider renders no element, so the submenu is still an item of its parent menu.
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
        Every provider above the component that has an <code>onEvent</code> is called, innermost
        first, with the same entry object. Nothing stops an entry on the way up, so a feature&apos;s
        own logger cannot hide entries from the app&apos;s analytics.
      </p>

      <h3 id="batching">Sending entries to a server</h3>
      <p>
        <code>onEvent</code> is called once per entry, often several times per interaction. Collect
        entries in a client function and send them in batches, for example when the page is hidden:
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
        A Server Function passed as <code>onEvent</code> works too, since an entry is plain data,
        and is not awaited. It costs one network call per entry, and a framework may run such calls
        one at a time, so batch in a client function as above once there are more than a few
        entries.
      </p>
    </DocPage>
  );
}
