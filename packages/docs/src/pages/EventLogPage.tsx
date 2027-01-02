import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { DocPage } from "../components/DocPage.js";
import { Example } from "../components/Example.js";
import { PropsTable, Table } from "../components/Tables.js";
import { EventLogForm } from "../examples/EventLogForm.js";
import { EventLogRows } from "../examples/EventLogRows.js";

export function EventLogPage() {
  return (
    <DocPage
      title="Event log"
      description="EventLogProvider: one app-level channel for logging and analytics. Every change that a component below it asks for or reports (a popup, a selected tab, a checked box, a committed field) arrives as a plain-data entry (kind, component, state, value, reason, scope), synchronously and without making any component wait for a pending action. Text that the user typed is withheld by default."
    >
      <p className="page-intro">
        <code>EventLogProvider</code> reports what the components below it do, for logging and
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

      <h3 id="privacy">What an entry says about the user</h3>
      <p>
        Entries usually leave the page, so check what they contain before you send them. By default,
        an entry has the values that your app offers, and it does not have text that the user typed.
      </p>
      <Table
        head={["Value", "Components", "In the entry"]}
        rows={[
          [
            "**Chosen**: the user picked a value that your code wrote",
            "Every component that is not in the rows below. For example, the value of a Tab, a Select option or a Grid row, a checked box, and the number of a Slider",
            "Yes",
          ],
          [
            "**Typed**: the user typed the value, or may have",
            "TextField, NumberField, DateField, every value of a DatePicker, also when the user picks the day, and every value of a Combobox with `allowCustomValue`, also when the user picks an option",
            "Only under a provider with `typedValues`",
          ],
          [
            "**Secret**: a password, a one-time code or a card number",
            'The value of a TextField, a NumberField, a DateField or a DatePicker whose input has `type="password"`, or has one of these tokens in `autocomplete`: `current-password`, `new-password`, `one-time-code`, or any token that starts with `cc-`',
            "Never",
          ],
        ]}
      />
      <p>
        A withheld entry still says that the user committed the field. It has no <code>value</code>{" "}
        key, no <code>added</code> and no <code>removed</code>, and it does not tell the length of
        the text.
      </p>

      <Example file="EventLogForm.tsx" css="event-log.css">
        <EventLogForm />
      </Example>

      <h4 id="filter">Chosen values can be personal too</h4>
      <p>
        The library cannot know what a value means. A radio button can name a diagnosis, and a
        Combobox option can have the id of a person as its value. Remove such entries, or their
        values, in <code>onEvent</code>. Use <code>scope</code> to decide:
      </p>
      <CodeBlock>{`function track(entry: EventLogEntry) {
  if (entry.scope.includes("medical")) return; // nothing from this part of the app
  if (entry.scope.includes("assignee")) {
    const { value, added, removed, ...rest } = entry; // only that it changed
    analytics.track(rest);
    return;
  }
  analytics.track(entry);
}

<EventLogProvider onEvent={track}>
  <EventLogProvider id="medical">
    <HealthForm />
  </EventLogProvider>
  …
</EventLogProvider>`}</CodeBlock>
      <p>
        <strong>Check the values that you build from text.</strong> An option's <code>value</code>{" "}
        is chosen, even if your code made it from something that a user typed. For example, a{" "}
        <a href="/components/combobox#create-option">"create new" option</a> with the value{" "}
        <code>{"`new:${query}`"}</code> puts the text in the log. So does a list whose items have a
        user's text as their value, such as tags.
      </p>

      <h4 id="typed-values">Logging typed text</h4>
      <p>
        To log the text of one field, put a provider with <code>typedValues</code> around that
        field:
      </p>
      <CodeBlock>{`<EventLogProvider onEvent={track}>
  <TextField name="email" /> {/* no value */}
  <EventLogProvider id="search" typedValues>
    <TextField name="q" /> {/* value: "blue shoes", scope: ["search"] */}
  </EventLogProvider>
</EventLogProvider>`}</CodeBlock>
      <ul>
        <li>
          <strong>Do not put it on the provider at the root.</strong> Every typed text in the app
          would then be in the log.
        </li>
        <li>
          <strong>Every provider below inherits it.</strong> <code>{"typedValues={false}"}</code>{" "}
          turns it off again for a part of the tree.
        </li>
        <li>
          <strong>It says where text may be logged, not who receives it.</strong> Every{" "}
          <code>onEvent</code> above the field gets the same entry, with the text.
        </li>
        <li>
          <strong>Keep it away from passwords.</strong> A password field with a "show" button is a
          text field while the password is shown. Give it its <code>autocomplete</code> token, which
          password managers need too. Without the token, the library does not recognize it, and{" "}
          <code>typedValues</code> logs the password.
        </li>
        <li>
          <strong>Never put it around a Combobox that takes a secret.</strong> The password rule
          does not protect a Combobox. <code>Combobox.Input</code> sets its own <code>type</code>{" "}
          and <code>autocomplete</code>, so the library cannot recognize a secret there.
        </li>
      </ul>

      <h3 id="why">Why not an action prop</h3>
      <p>
        An action prop is the wrong place for a log. It{" "}
        <a href="/concepts/action-props#await-only">puts the change in a transition</a>, and the
        component awaits what the action returns. For example, a menu whose{" "}
        <code>openChangeAction</code> sends a log request and returns its promise does not open
        until the request has finished.
      </p>
      <p>
        An <code>on*</code> handler makes nothing wait, but most components have none. The event log
        hears every <a href="#coverage">state in its tables</a>.
      </p>
      <p>
        An entry is a record, not a way to react to a change. To act when a popup opens, pass{" "}
        <code>openChangeAction</code>. It hears dismissals too.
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
          {
            name: "typedValues",
            type: "boolean",
            default: "the provider's above, `false` at the top",
            description:
              'The entries from below have the text that the user typed ([Logging typed text](#typed-values)). A TextField or NumberField that the library [recognizes as secret](#privacy) still has no value in its entries: its input has `type="password"`, or the `autocomplete` token of a password, a one-time code or a card. Never set it around a Combobox that takes a secret.',
          },
          { name: "children", type: "ReactNode", description: "The components to log." },
        ]}
      />
      <p>
        All props are optional. A provider with only an <code>id</code> adds a label, and one with
        only <code>onEvent</code> listens. It renders no element. Import it from{" "}
        <code>@funstack/ui/event-log</code> or from the root entry. The type{" "}
        <code>EventLogEntry</code> is also exported from <code>@funstack/ui/types</code>.
      </p>

      <h3 id="entry">The entry</h3>
      <CodeBlock language="typescript">{`interface EventLogEntry {
  /**
   * Asked (a change that the action can still refuse) or told (a dismissal, or what the browser
   * did in JS-free mode, an open included).
   */
  readonly kind: "request" | "fact";
  /** The component as imported: "Menu", "AlertDialog", "Checkbox". */
  readonly component: string;
  /** The state, named as its controlled prop: "open", "value", "checked", "sort". */
  readonly state: string;
  /**
   * The value asked for or reported, as the action receives it. Absent when it is withheld,
   * and for an Accordion in JS-free mode.
   */
  readonly value?: unknown;
  /** A state with several values: what this change added. */
  readonly added?: readonly string[];
  /** A state with several values: what this change removed. */
  readonly removed?: readonly string[];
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
            <code>component</code> and <code>state</code> together name one action prop.
          </strong>{" "}
          For example, <code>{'{ component: "Menu", state: "open" }'}</code> is the{" "}
          <code>openChangeAction</code> of a <code>Menu.Root</code>. The docs of that prop say when
          it is called and with which <code>reason</code>.
        </li>
        <li>
          <strong>
            <code>kind</code> says whether the action is asked or told.
          </strong>{" "}
          For a popup or a dialog, it is the same as <code>details.kind</code> of the call (
          <a href="/concepts/browser-owned-state#requests-and-facts">Requests and facts</a>).
        </li>
        <li>
          <strong>
            A selection of several items has <code>added</code> and <code>removed</code>.
          </strong>{" "}
          They name the items that the change is about, and <code>value</code> is the whole new
          list. If the list can be long, for example in a Grid with "select all", drop{" "}
          <code>value</code> and send the other two.
        </li>
        <li>
          <strong>A request is only an attempt.</strong> It is logged before the action is called,
          so it is also there if the action rejects or if you do not adopt the change. No entry
          tells you the outcome.
        </li>
        <li>
          <strong>Each call has one entry.</strong> A request that the component drops has none, for
          example a click on a disabled Trigger or on the tab that is already selected.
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
        The log covers every state that a component owns: each <code>openChangeAction</code>,{" "}
        <code>valueChangeAction</code> and so on. An entry belongs to the component, not to one of
        its parts. You do not need to pass the action, and it makes no difference whether the
        component is controlled.
      </p>

      <h4 id="values">Values, selections and toggles</h4>
      <p>
        Each entry in this table is a <code>{'"request"'}</code>. A change by the user has the
        reason <code>{'"activate"'}</code>. A form reset, and a change that the component finds when
        it hydrates, have <code>{'"platform"'}</code>.
      </p>
      <Table
        head={["component", "state", "value", "added, removed"]}
        rows={[
          ['`"Accordion"`', '`"value"`', "`string[]`. With `exclusive`: `string | null`", "yes"],
          ['`"Calendar"`', '`"value"`', "`string | null`, the day as an ISO string", ""],
          ['`"Checkbox"`, `"Switch"`', '`"checked"`', "`boolean`", ""],
          ['`"CheckboxGroup"`', '`"value"`', "`string[]`", "yes"],
          ['`"Collapsible"`', '`"open"`', "`boolean`", ""],
          [
            '`"DateField"`, `"DatePicker"`',
            '`"value"`',
            "`string | null`, the day as an ISO string, only under `typedValues`",
            "",
          ],
          [
            '`"Combobox"`',
            '`"value"`',
            '`string | null`. With `selectionMode="multiple"`: `string[]`. With `allowCustomValue`: only under `typedValues`',
            '`"multiple"` only',
          ],
          [
            '`"Grid"`, `"Listbox"`, `"Tree"`',
            '`"value"`',
            '`string | null`. With `selectionMode="multiple"`: `string[]`',
            '`"multiple"` only',
          ],
          ['`"Grid"`', '`"sort"`', "`{ column, direction }` or `null`", ""],
          ['`"Menu"` (CheckboxItem)', '`"checked"`', "`boolean`", ""],
          ['`"Menu"` (RadioGroup)', '`"value"`', "`string`", ""],
          ['`"MultiSelect"`', '`"value"`', "`string[]`", "yes"],
          ['`"NumberField"`', '`"value"`', "`number | null`, only under `typedValues`", ""],
          ['`"RadioGroup"`', '`"value"`', "`string | null`", ""],
          ['`"Select"`, `"Tabs"`', '`"value"`', "`string`", ""],
          ['`"Slider"`', '`"value"`', "`number`. With several thumbs: `number[]`", ""],
          ['`"TextField"`', '`"value"`', "`string`, only under `typedValues`", ""],
          ['`"Toggle"`', '`"pressed"`', "`boolean`", ""],
          ['`"ToggleGroup"`', '`"value"`', "`string[]`. With `exclusive`: `string | null`", "yes"],
          ['`"Tree"`', '`"open"`', "`string[]`, the open branches", "yes"],
        ]}
      />
      <ul>
        <li>
          <strong>
            Slider, NumberField, TextField and DateField log once per edit, where the action that
            saves is called.
          </strong>{" "}
          A drag, a held button or a typed text is one entry. The steps on the way have none. An
          invalid value is not saved, so it has no entry.
        </li>
        <li>
          <strong>Two states make two entries.</strong> For example, a pick in a Combobox logs its{" "}
          <code>value</code>, and then the request to close its popup.
        </li>
        <li>
          <strong>
            To count opened popups, check <code>state</code>, <code>value</code> and{" "}
            <code>component</code>.
          </strong>{" "}
          A checked box and a pressed Toggle also have the value <code>true</code>. A Collapsible
          also has the state <code>open</code>, but it is not a popup. The <code>open</code> of a
          Tree is a list, so it is never <code>true</code>.
        </li>
      </ul>

      <h4 id="overlays">Popups and dialogs</h4>
      <p>
        These entries have <code>{'state: "open"'}</code>. They come from Dialog, AlertDialog,
        Drawer, Popover, DatePicker, Menu, Combobox, MultiSelect, HoverCard and NavigationMenu. A
        context menu and a submenu are each a <code>Menu.Root</code>, and a NavigationMenu logs for
        each <code>Item</code>.
      </p>
      <p id="count-opens">To count how often popups are opened:</p>
      <CodeBlock>{`function onEvent(entry: EventLogEntry) {
  if (entry.state === "open" && entry.value === true && entry.component !== "Collapsible") {
    analytics.count("popup-opened", entry.component);
  }
}`}</CodeBlock>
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
            "Every close without a part: Escape, a click outside, focus leaving, a swipe or your own invoker. It is logged whether or not there is an `openChangeAction`.",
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
        a request and then a fact. Your action is called for the request, and for the fact only if
        the request fails.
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
        and reports nothing. This holds for opens and closes, and for the <code>value</code> of a
        controlled component. Log the change where you set the state. A dismissal of such an overlay
        is still logged, and so is a close that one of its parts asks for.
      </p>

      <h4 id="not-logged">What is not logged</h4>
      <ul>
        <li>
          <strong>
            The <code>action</code> of a pure trigger
          </strong>
          , such as a <code>Button</code> or a <code>Menu.Item</code>. Log in the action itself. The
          close of the menu that follows is logged. The <code>completeAction</code> of an OTPField
          and the <code>removeAction</code> of a TagGroup are the same case, and so are the uploads
          and removals of a FileUpload.
        </li>
        <li>
          <strong>Each keystroke.</strong> The code in an OTPField and the text in a Combobox have
          no entry, also under <code>typedValues</code>.
        </li>
        <li>
          <strong>A Tooltip or a Toast.</strong> For a toast, log in its <code>onClose</code>.
        </li>
        <li>
          <strong>Focus, hover and validity</strong>, and the steps of a drag.
        </li>
        <li>
          <strong>Anything on the server.</strong>
        </li>
      </ul>

      <h3 id="js-free">JS-free mode</h3>
      <p>
        A component is in <a href="/concepts/browser-owned-state#js-free-mode">JS-free mode</a> when
        its Root has none of <code>open</code>, <code>defaultOpen</code> and{" "}
        <code>openChangeAction</code>. For a NavigationMenu, this is decided on each{" "}
        <code>Item</code>. Popover, Dialog, AlertDialog, Drawer and NavigationMenu have this mode.
      </p>
      <p>
        A Collapsible is in JS-free mode when its Root has none of <code>open</code>,{" "}
        <code>defaultOpen</code> and <code>openChangeAction</code>. For an Accordion, the props are{" "}
        <code>value</code>, <code>defaultValue</code> and <code>valueChangeAction</code>. Their
        entries are <a href="#js-free-details">described below</a>.
      </p>
      <p>
        Under a provider, a popup in this mode logs what the browser did to it, once it has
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
          popup, so the library has no request to report. To count opens in both modes, use{" "}
          <a href="#count-opens">the same check</a>, and ignore <code>kind</code>.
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

      <h4 id="js-free-details">Accordion and Collapsible</h4>
      <p>
        In JS-free mode, an Accordion and a Collapsible also log what the browser did, as facts. A
        Collapsible has <code>value: true</code> or <code>false</code>. An Accordion has one entry
        for each item that opened or closed, in <code>added</code> or <code>removed</code>. It has
        no <code>value</code>, because React does not know the list of open items in this mode.
      </p>
      <CodeBlock>{`<EventLogProvider onEvent={track}>
  <Accordion.Root exclusive>…</Accordion.Root> {/* JS-free, and logged */}
</EventLogProvider>
// The user opens "b" while "a" is open:
// { kind: "fact", component: "Accordion", state: "value", added: ["b"], removed: [], reason: "activate", scope: [] }
// { kind: "fact", component: "Accordion", state: "value", added: [], removed: ["a"], reason: "platform", scope: [] }`}</CodeBlock>
      <ul>
        <li>
          <strong>
            <code>{'"activate"'}</code> means a press or a key on the item's own Trigger.
          </strong>{" "}
          Every other change is <code>{'"platform"'}</code>: find-in-page, a link into the panel, a
          script, or an item that the browser closed because another one opened.
        </li>
        <li>
          <strong>
            To handle an Accordion in both modes, read <code>added</code> and <code>removed</code>.
          </strong>{" "}
          In library mode, an <code>exclusive</code> Accordion logs one request with both.
        </li>
        <li>
          <strong>The listeners exist only under a provider.</strong> Without one, no JavaScript of
          the library runs when the browser opens an item.
        </li>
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
          <code>id</code> or <code>typedValues</code> does.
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
        <li>
          <strong>Items of one component need no provider</strong> where the entry names them. For
          example, the <code>value</code> of a Tabs or a RadioGroup is the item, and{" "}
          <code>added</code> and <code>removed</code> name the items of an Accordion. The exceptions
          are <code>Menu.CheckboxItem</code> and <code>NavigationMenu.Item</code>: put a provider
          with an <code>id</code> around each one.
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
