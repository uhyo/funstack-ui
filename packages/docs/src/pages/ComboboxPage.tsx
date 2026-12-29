import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { ComboboxCountry } from "../examples/ComboboxCountry.js";
import { ComboboxDrink } from "../examples/ComboboxDrink.js";
import { ComboboxSlowOpen } from "../examples/ComboboxSlowOpen.js";
import { ComboboxTags } from "../examples/ComboboxTags.js";
import { ACTION_WAITS, functionProps, renderProp, stylingProps } from "./shared-props.js";

export function ComboboxPage() {
  return (
    <DocPage
      title="Combobox"
      description="An editable combobox with list autocomplete: urgent typing, results from a deferred query inside Suspense, aria-activedescendant, an async valueChangeAction with the Input pending and the listbox closed at once, free text, multiple selection with chips, forms and ariaNotify."
    >
      <p className="page-intro">
        A Combobox is a text field with a list of suggestions, and follows the WAI-ARIA "editable
        combobox with list autocomplete" pattern. The focus stays in the field while the arrow keys
        move through the list.
      </p>
      <p>
        The library does not filter anything. You render the options for the text that the user
        typed, from data that you have or with <code>use()</code> inside a{" "}
        <code>{"<Suspense>"}</code>.
      </p>
      <p>
        By default, Enter right after typing picks nothing. The user first moves to an option with
        ArrowDown. With <code>autoHighlight</code>, the first match is active when the results are
        ready, so Enter picks it.
      </p>

      <Example file="ComboboxCountry.tsx" css="combobox.css">
        <ComboboxCountry />
      </Example>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Combobox } from "@funstack/ui/combobox";

<Combobox.Root name="country" valueChangeAction={saveCountry}>   {/* no DOM; a hidden input with name */}
  <Combobox.Label>Country</Combobox.Label>                          {/* label[for] */}
  <Combobox.Input placeholder="Type to search" required />          {/* input[role=combobox] */}
  <Combobox.Clear aria-label="Clear" />                             {/* button, optional */}
  <Combobox.Trigger aria-label="Show all countries" />              {/* button, optional */}
  <Combobox.Popup className="listbox">                              {/* div[popover=auto] */}
    <Combobox.List>                                                 {/* div[role=listbox] */}
      {({ query }) => (
        <Suspense fallback={<Combobox.Status>Searching…</Combobox.Status>}>
          <CountryOptions query={query} />                          {/* Combobox.Option… */}
        </Suspense>
      )}
    </Combobox.List>
    <Combobox.Empty>No country matches.</Combobox.Empty>            {/* only when settled and empty */}
  </Combobox.Popup>
</Combobox.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>A Combobox has two states.</strong> <code>value</code> is what the user has
          chosen, and <code>inputValue</code> is the text in the field. The library does not derive
          the text from the value. If you preselect a value, pass its text too:{" "}
          <code>
            {"<Combobox.Root defaultValue={user.country} defaultInputValue={user.countryName}>"}
          </code>
          . Without it, a warning is logged in development.
        </li>
        <li>
          <strong>Popup and List are separate</strong>, because a listbox may contain only options
          and groups. Put <code>Empty</code> and a hint in a <code>Status</code> in the Popup,
          outside the List. A <code>Status</code> inside the List is the Suspense fallback. While it
          shows, the List is <code>aria-busy</code> and <code>Empty</code> stays hidden.
        </li>
        <li>
          <strong>There is no portal and no positioner.</strong> Render the Popup next to the Input,
          which is its anchor. A press on the Input keeps the listbox open. One case does not work:
          in Chromium, a tap on the field inside an iframe of the same origin, such as a sandbox
          preview, closes the listbox (#124).
        </li>
        <li>
          <strong>The library opens the listbox</strong>, so nothing opens before hydration. The
          text field works, and the text that the user types then is kept.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Typing is urgent, and everything that follows can wait</h4>
      <p>
        The text changes at once with every key, even while an action is pending. It is a{" "}
        <a href="/concepts/action-props#fact">fact</a>, not a request. Its callback is therefore a
        handler and not an action: <code>onInputValueChange</code> is called synchronously, outside
        any transition, and is not awaited (
        <a href="/concepts/action-props#on-handler">on* handlers</a>). To control the text, set your
        state in it:
      </p>
      <CodeBlock>{`const [text, setText] = useState("");
<Combobox.Root inputValue={text} onInputValueChange={(next) => setText(next)}>`}</CodeBlock>
      <p>What follows from the text can wait:</p>
      <ul>
        <li>
          <strong>The results</strong> use <code>query</code>, a deferred copy of the text. A slow
          search never blocks typing. The old results stay on screen, marked with{" "}
          <code>data-stale</code>, until the new ones are ready. A slow response for "ja" never
          replaces the results for "jap".
        </li>
        <li>
          <strong>Opening</strong> is a request (<code>openChangeAction</code>). It is a transition
          if the Root is controlled or has an <code>openChangeAction</code>. Otherwise the listbox
          opens at once (<a href="/concepts/action-props#no-action">no action prop</a>). Escape, a
          click outside and leaving the field are facts, which <code>onOpenChange</code> reports.
        </li>
        <li>
          <strong>Choosing</strong> an option closes the listbox and dispatches the value, in a
          transition with an optimistic selection (<code>valueChangeAction</code>). The Input shows
          the pending state.
        </li>
      </ul>
      <Callout title="Do not fetch in onInputValueChange">
        <p>
          Do not write{" "}
          <code>{"onInputValueChange={async (q) => setResults(await search(q))}"}</code>. Responses
          can arrive in the wrong order, nothing marks the old results, and the handler is not
          awaited. Instead, read a cache for the <code>query</code> with <code>use()</code> inside
          the List.
        </p>
        <p>
          The handler may return a promise for work that the UI does not wait for, such as logging.
          If it rejects, the error goes to <code>reportError</code>.
        </p>
      </Callout>
      <p>
        While an async action is pending in the app, React holds every transition (
        <a href="/concepts/action-props#pending-actions-hold-transitions">
          Pending actions hold other transitions
        </a>
        ). In a Combobox, this affects only the parts that have an action or are controlled:
      </p>
      <ul>
        <li>
          <strong>Typing and the results</strong> never wait.
        </li>
        <li>
          <strong>Opening</strong> waits only for a promise that your <code>openChangeAction</code>{" "}
          returns. The Input has <code>data-open</code> and <code>data-pending</code> meanwhile.
        </li>
        <li>
          <strong>The value</strong> waits only for a promise that your{" "}
          <code>valueChangeAction</code> returns. The Input has <code>data-pending</code> meanwhile.
          The text in the Input changes at once in either case.
        </li>
      </ul>

      <h4 id="accepting">Accepting an option</h4>
      <p>
        When the user presses Enter on an option or clicks it, three things happen at once. The text
        becomes the label of the option, the listbox closes, and <code>valueChangeAction</code>{" "}
        runs. The Input has <code>data-pending</code> until the action has settled.
      </p>
      <p>
        If the action rejects or calls <code>details.reject()</code>, the text and the selection go
        back to the old value. The listbox stays closed. A click on the option that is already
        selected only closes the listbox.
      </p>
      <p>The user can type again while the save runs, which opens the listbox again.</p>
      <CodeBlock>{`// Autosave on pick: the listbox closes with the click, the input shows "Grace Hopper"
// and data-pending while the save runs, and goes back to the previous author if it fails.
<Combobox.Root
  defaultValue={article.authorId}
  defaultInputValue={article.authorName}
  valueChangeAction={async (id, details) => {
    try { await saveAuthor(article.id, id); }
    catch { toast({ title: "Could not change the author" }); details.reject(); }
  }}
>`}</CodeBlock>
      <CodeBlock language="css">{`.author-input[data-pending] { background-image: var(--spinner); }`}</CodeBlock>
      <p>
        A menu stays open while an item's action runs, because the item is the only place that can
        show the pending state. A Combobox closes at once, because the Input shows it.
      </p>
      <p>
        <strong>
          With an <code>openChangeAction</code> that returns a promise, the listbox stays open until
          that promise and the save have settled.{" "}
        </strong>{" "}
        A synchronous one, such as <code>{"openChangeAction={setOpen}"}</code>, closes the listbox
        at once.
      </p>
      <p>
        Use this only if you want the listbox to stay open. To load the options, do not use an{" "}
        <code>openChangeAction</code>, but put them under a <code>{"<Suspense>"}</code> in the List.
        A controlled <code>open</code> with only an <code>onOpenChange</code> closes at once (
        <a href="/concepts/action-props#urgent-open">nothing waits</a>).
      </p>
      <p>In controlled mode, you can answer a pick in three ways:</p>
      <ul>
        <li>
          <strong>Adopt the value</strong>, also after the <code>await</code> with{" "}
          <code>{"startTransition(() => setValue(next))"}</code>.
        </li>
        <li>
          <strong>Keep the old value.</strong> The text and the selection go back, as after a
          rejection.
        </li>
        <li>
          <strong>Set a different value.</strong> Set its <code>inputValue</code> in the same
          update. This is how a <a href="#create-option">"create new" option</a> works. Without the
          text, the field shows the last known text for that value, or is empty.
        </li>
      </ul>

      <h4 id="query">The selection's label is not a search</h4>
      <p>
        After a pick, the field contains "Japan" because Japan is selected, not because the user
        searches for it. While the text is the label of the selection and the user has not edited
        it, <code>query</code> is <code>{'""'}</code>. The Trigger, ArrowDown and{" "}
        <code>openOnClick</code> then open the full list, without a special case in your filter.
      </p>
      <p>
        The text counts as the label in two cases: the library wrote it, for example on a pick, or
        you set it together with the value. Any edit ends this, also typing the same text again.
        Changing only a controlled <code>inputValue</code> ends it too. For example, if your{" "}
        <code>onInputValueChange</code> calls <code>setText(next.trim())</code>, the text can differ
        from the label, and <code>query</code> is then the text.
      </p>
      <p>
        <code>state.inputValue</code> always has the text itself. With{" "}
        <code>{'selectionMode="multiple"'}</code>, the text is always a search.
      </p>
      <CodeBlock>{`<Combobox.List>
  {({ query }) => countries
    .filter((c) => c.name.toLowerCase().includes(query.toLowerCase()))
    .map((c) => <Combobox.Option key={c.code} value={c.code}>{c.name}</Combobox.Option>)}
</Combobox.List>`}</CodeBlock>

      <h4>Free text</h4>
      <Example file="ComboboxDrink.tsx" css="combobox.css">
        <ComboboxDrink />
      </Example>
      <p>
        With <code>allowCustomValue</code>, the user can enter a value that is not in the list.
        Enter without an active option, or leaving the field, dispatches the text with{" "}
        <code>details.custom: true</code>. An empty text dispatches <code>null</code>. If the
        listbox is closed, Enter also submits the form, with the new text.
      </p>
      <p>
        Such a value can be anything that the user typed, so the{" "}
        <a href="/concepts/event-log#privacy">event log</a> does not include the values of this
        Combobox by default.
      </p>
      <p>
        Without <code>allowCustomValue</code>, a text that is not the label of the selection goes
        back to the label when the user leaves the field.
      </p>

      <h4 id="multiple">Multiple selection</h4>
      <Callout title="Renamed: multiple is now selectionMode">
        <p>
          <code>{"<Combobox.Root multiple>"}</code> is now{" "}
          <code>{'<Combobox.Root selectionMode="multiple">'}</code>. <code>multiple</code> still
          works in this beta, but is deprecated and logs a warning in development. It will be
          removed before 1.0.
        </p>
      </Callout>
      <Example file="ComboboxTags.tsx" css="combobox.css">
        <ComboboxTags />
      </Example>
      <p>
        With <code>{'selectionMode="multiple"'}</code>, the selection is a list of values, in the
        order in which the user picked them, and you show it as chips. The text is only a search:
      </p>
      <ul>
        <li>
          <strong>A pick toggles the option</strong>, clears the text and leaves the listbox open
          for the next pick. If the action rejects, only that change is undone, and the text does
          not come back.
        </li>
        <li>
          <strong>With an async search, a pick loads the results for an empty text</strong>, because
          the text is cleared. Until they are ready, the Input keeps <code>data-pending</code>, and
          a controlled <code>value</code> does not change yet. The chip shows at once. To avoid the
          wait, load the results for <code>{'""'}</code> when the page renders.
        </li>
        <li>
          <strong>Each dispatch is one change</strong>, as for a CheckboxGroup, with{" "}
          <code>details.added</code> and <code>details.removed</code>. The user can pick while an
          earlier save runs, and only the changes whose action resolved are kept. Save the
          difference, not <code>next</code>, which may contain a change that fails later.
        </li>
        <li>
          <strong>
            <code>Combobox.Chips</code> shows the optimistic selection.
          </strong>{" "}
          You render a <code>Combobox.Chip</code> for each value. A chip knows the text of its
          option only when that option has been rendered once. For a preselected value, the default
          content is therefore the raw value: <code>ts</code>, not TypeScript. If your values are
          ids, render the text of the chip from your own data, as in the example above and the code
          below. Put the Input next to the Chips, in an element of your own.
        </li>
        <li>
          <strong>The keys for chips.</strong> Backspace in the empty field removes the last chip.
          ArrowLeft at the start of the text moves to the chips (ArrowRight in RTL). There,
          Backspace or Delete removes a chip, and Escape goes back to the field. A screen reader
          hears "Japan removed", which you can translate with <code>announceRemoved</code>.
        </li>
        <li>
          <strong>Forms.</strong> There is one hidden input for each value, so read them with{" "}
          <code>formData.getAll(name)</code>. <code>required</code> on the Input means "at least one
          value". A text that matches nothing is cleared when the user leaves the field, unless you
          use <code>allowCustomValue</code>, which adds it as a value.
        </li>
        <li>
          <strong>
            A tag picker with <code>allowCustomValue</code> needs <code>autoHighlight</code>.
          </strong>{" "}
          Without it, typing "ja" and Enter adds a "ja" tag instead of picking Java. With it, Enter
          picks the first match, and a text that matches nothing is still added. To add a text that
          does match an option, the user presses End or Escape before Enter.
        </li>
      </ul>
      <CodeBlock>{`// Your app's names: "jp" is preselected, so no option has shown it yet.
const countryNames: Record<string, string> = { jp: "Japan", fr: "France" /* … */ };

<Combobox.Root selectionMode="multiple" name="countries" defaultValue={["jp"]} valueChangeAction={saveCountries}>
  <Combobox.Label>Countries</Combobox.Label>
  <div className="field">                                {/* your box around chips and input */}
    <Combobox.Chips>                                     {/* div[role=list] */}
      {({ value }) => value.map((code) => (
        <Combobox.Chip key={code} value={code}>          {/* div[role=listitem][tabindex=-1] */}
          {countryNames[code]}
          <Combobox.ChipRemove aria-label={\`Remove \${countryNames[code]}\`} />  {/* button */}
        </Combobox.Chip>
      ))}
    </Combobox.Chips>
    <Combobox.Input placeholder="Add a country" required />
  </div>
  <Combobox.Popup>…</Combobox.Popup>
</Combobox.Root>`}</CodeBlock>

      <h4 id="locale-switch">Switching the language</h4>
      <p>
        When the user switches the language of your app, the text in the field must change too. The
        library does not do this, because it does not know your names. If you control{" "}
        <code>inputValue</code>, set the new text on the switch. The library then takes it as the
        new name of the selection, so it stays when the user leaves the field:
      </p>
      <CodeBlock>{`const [text, setText] = useState(cityName(city, locale));
const [shownLocale, setShownLocale] = useState(locale);
if (shownLocale !== locale) {
  setShownLocale(locale);
  setText(city === null ? "" : cityName(city, locale));
}

<Combobox.Root
  value={city}
  valueChangeAction={saveCity}
  inputValue={text}
  onInputValueChange={setText}
>`}</CodeBlock>
      <p>
        This rule has three consequences if you control <code>inputValue</code> with a single
        selection:
      </p>
      <ul>
        <li>
          <strong>
            Transform typed text in <code>onInputValueChange</code>
          </strong>
          , as in <code>{"(t) => setText(t.toUpperCase())"}</code>, not in an effect. The library
          would take a later change as a new name.
        </li>
        <li>
          <strong>
            Set <code>value</code> and <code>inputValue</code> in the same update.
          </strong>{" "}
          If the text changes before the value, the old selection gets the new text as its name.{" "}
          <code>{'startTransition(() => setValue("cai")); setText("Cairo")'}</code> does this.
        </li>
        <li>
          <strong>
            If you fill the field with a search, set <code>value</code> to <code>null</code> with
            it.
          </strong>{" "}
          Otherwise the search becomes the name of the selection. An empty text is never taken as a
          name.
        </li>
      </ul>
      <p>
        In other cases, give the Root a <code>key</code> with the locale, which mounts it again. You
        need this for an uncontrolled text (<code>defaultInputValue</code>), and for the default
        content of the chips and of <code>MultiSelect.Value</code>. If you render your own names
        there, you need no <code>key</code>.
      </p>
      <CodeBlock>{`<Combobox.Root
  key={locale}
  defaultValue={trip.city}
  defaultInputValue={cityName(trip.city, locale)}
  valueChangeAction={saveCity}
>`}</CodeBlock>
      <p>
        The new Root starts with its <code>defaultValue</code>, so pass the saved selection there.
        When the options have the new names, the text in the field changes to the new name the next
        time the user leaves the field.
      </p>

      <h4 id="surroundings-hide">When what is around it hides</h4>
      <p>
        An open listbox closes when something around it hides, because the focus in the field holds
        it open. Examples are a Dialog that closes, an Accordion panel, a tab, and a{" "}
        <code>{"<Suspense>"}</code> that shows its fallback again.
      </p>
      <p>
        The Root calls <code>{'onOpenChange(false, { reason: "dismiss" })'}</code> once, and the
        listbox is still closed when its surroundings come back. The typed text does not change. If
        you keep the <code>open</code> of a controlled Root, it is shown again with them, without
        moving the focus. See{" "}
        <a href="/components/popover#which-come-back">Which popups come back</a>.
      </p>

      <h3 id="props">Props</h3>
      <h4>
        <code>Combobox.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "selectionMode",
            type: '"single" | "multiple"',
            default: '"single"',
            description:
              'With `"multiple"`, the selection is a list of values, shown as chips ([Multiple selection](#multiple)). `value`, `defaultValue`, `valueChangeAction`, `announce` and `children` then have other types. Fixed at mount: a later change logs a warning in development. The deprecated boolean `multiple` means the same as `selectionMode="multiple"`.',
          },
          {
            name: "value",
            type: "V | null; readonly V[] in multiple mode",
            description:
              'Controlled selection. `null` selects nothing, and `undefined` means uncontrolled. With `selectionMode="multiple"`, an array in the order of the chips, `[]` for nothing ([Several values](/concepts/action-props#multiple-values)). `V` is the type of the value: see [Typed values](/concepts/action-props#typed-values). With `allowCustomValue`, it must be `string`.',
          },
          {
            name: "defaultValue",
            type: "V | null; readonly V[] in multiple mode",
            default: "null",
            description:
              'Initial selection in uncontrolled mode. A form reset returns to the latest value of this prop. With `selectionMode="multiple"`, an array.',
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<V | null, ComboboxValueChangeDetails>; in multiple mode ChangeAction<V[], ComboboxMultipleValueChangeDetails<V>>",
            description:
              'Called when the user picks an option, enters a custom value or presses Clear, and for a form reset. Runs in the Root\'s transition, with `data-pending` on the Input. If it rejects, or if you do not [adopt](/concepts/action-props#adopt) the value in controlled mode, the text and the selection go back. The listbox closes at once, unless there is an `openChangeAction` ([Accepting an option](#accepting)). After an `await`, set your state inside `startTransition`. With `selectionMode="multiple"`, it is called for every change, and a rejection undoes only that change. Its type is then `ChangeAction<V[], ComboboxMultipleValueChangeDetails<V>>`. May be a Server Function. ' +
              ACTION_WAITS,
          },
          {
            name: "inputValue",
            type: "string",
            description:
              "Controlled text. `undefined` means uncontrolled. If you change it yourself, set `value` in the same update. Otherwise the text becomes the name of the old selection ([Switching the language](#locale-switch)).",
          },
          {
            name: "defaultInputValue",
            type: "string",
            default: '""',
            description:
              'Initial text in uncontrolled mode. A form reset returns to it. For a single selection, pass the label of the option together with `defaultValue`. With `selectionMode="multiple"`, the text is only a search, so usually leave it empty.',
          },
          {
            name: "onInputValueChange",
            type: "UrgentChangeHandler<string, ComboboxInputValueChangeDetails>",
            description:
              "A [handler](/concepts/action-props#on-handler), not an action. Called synchronously, outside any transition, on every change of the text by the user or the library. Not awaited. To control the text, set your state in it. It may return a promise. A rejection goes to `reportError` ([on* handlers](/concepts/action-props#handlers)).",
          },
          {
            name: "open",
            type: "boolean",
            description:
              "Controlled open state. `undefined` means uncontrolled. Pass `openChangeAction={setOpen}` or `onOpenChange={setOpen}` with it. One of them is enough to hear every open and close. Without both, a warning is logged in development, because the browser closes the listbox without asking.",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            default: "false",
            description: "Initial open state. The listbox opens after hydration.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, ComboboxOpenChangeDetails>",
            description:
              'Called with `true` when the listbox is asked to open, for example by typing. Called with `false` when a part closes it: a picked option, the Trigger or Alt+ArrowUp. Runs in the Root\'s transition. Without an `onOpenChange`, it is also told about a dismissal, when the listbox has already closed. Nothing is pending for that call. In controlled mode, `details.reject()` in it shows the popup again ([one callback](/concepts/browser-owned-state#controlled-open)). `details.reason` is `"activate"`, or `"platform"` for a listbox that a script opens with `showPopover()`, before or after hydration. May be a Server Function. ' +
              ACTION_WAITS,
          },
          {
            name: "onOpenChange",
            type: "UrgentChangeHandler<boolean, ComboboxOpenChangeDetails>",
            description:
              'Called with `false` when the listbox has closed without a request. `details.reason` is `"dismiss"` for Escape, a click outside, leaving the field, another popup or a script. It is `"activate"` for your own button that closes it ([foreign invoker](/concepts/browser-owned-state#foreign-invoker)). Called synchronously and not awaited. In controlled mode, set your state in it (`onOpenChange={setOpen}`), without `flushSync`. If it returns a promise, the listbox stays closed until the promise settles. If you keep `open`, the listbox is shown again. It may return a promise. A rejection goes to `reportError`. On a controlled Root without an `openChangeAction`, it also hears each open, and the closes by a pick or the Trigger, with `"activate"` ([nothing waits](/concepts/action-props#urgent-open)).',
          },
          {
            name: "allowCustomValue",
            type: "boolean",
            default: "false",
            description:
              'The user may enter a value that is not in the list. Enter without an active option, and leaving the field, dispatch the text with `details.custom: true`. With `selectionMode="multiple"`, they add it to the selection. Without this prop, such a text is undone, or cleared with `selectionMode="multiple"`.',
          },
          {
            name: "autoHighlight",
            type: "boolean",
            default: "false",
            description:
              "Makes the first enabled option active when the results are ready, so that Enter picks it. Old results are never highlighted.",
          },
          {
            name: "openOnClick",
            type: "boolean",
            default: "false",
            description: "Opens the listbox on a click in the field. Focus alone never opens it.",
          },
          {
            name: "loop",
            type: "boolean",
            default: "false",
            description:
              "ArrowDown on the last option moves to the first, and ArrowUp on the first option to the last.",
          },
          {
            name: "announce",
            type: "(count: number, state: ComboboxRootState) => string | null; ComboboxMultipleRootState in multiple mode",
            default: '"No results" / "1 result" / "N results"',
            description:
              "Returns the text that a screen reader hears when the results are ready. Use it for translations. `null` announces nothing.",
          },
          {
            name: "announceRemoved",
            type: "(labels: readonly string[], state: ComboboxMultipleRootState) => string | null",
            default: '"Japan removed" (the labels joined with ", ")',
            description:
              'With `selectionMode="multiple"`, returns the text that a screen reader hears when the user removes chips. `null` announces nothing.',
          },
          {
            name: "name",
            type: "string",
            description:
              'Submits the value through a hidden input, with `""` for `null`. With `selectionMode="multiple"`, one hidden input for each value, and nothing for an empty selection.',
          },
          {
            name: "form",
            type: "string",
            description: "The `id` of the form that the hidden input belongs to.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Disables the Input, the Trigger, the Clear and every `ChipRemove`. The value is not submitted. A form reset still works. The `disabled` of the enclosing `Field.Root` has the same effect.",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              "The user cannot change the selection, but can focus the Input and copy its text, and the value is submitted. The listbox never opens. The Trigger, the Clear and every `ChipRemove` are disabled. The `readOnly` of the enclosing `Field.Root` has the same effect. If you turn it on while the listbox is open, the listbox closes and an edited text is undone. If you control `open`, your code decides whether the listbox closes.",
          },
          {
            name: "children",
            type: "ReactNode | ((state: ComboboxRootState) => ReactNode); ComboboxMultipleRootState in multiple mode",
            description:
              'The parts, or a function of the Root\'s state. With `selectionMode="multiple"`, that is `ComboboxMultipleRootState`.',
          },
        ]}
      />
      <PartFacts
        state={
          "`ComboboxRootState` is `{ value, inputValue, query, stale, activeValue, open, pending, disabled, readOnly }`. `value` and `open` are optimistic. `inputValue` is the text itself, and `query` the deferred search ([above](#query)). `stale` means that the results are for an older text. `pending` is `true` while the value or the open state is pending. In `ComboboxMultipleRootState`, `value` is an array."
        }
        owned={
          "none: the Root renders no element (no `ref`, `className` or `style`), only the hidden inputs."
        }
        note={
          "`ComboboxRootProps` is a union of `ComboboxRootSingleProps` and `ComboboxRootMultipleProps`, which share `ComboboxRootBaseProps`. In a component that wraps the Root, use `Partial<ComboboxRootSingleProps>`, or the multiple one. TypeScript does not accept `Partial<ComboboxRootProps>` there."
        }
      />
      <p>The details of the callbacks, for a single selection:</p>
      <ul>
        <li>
          <strong>
            <code>ComboboxValueChangeDetails</code>
          </strong>{" "}
          is <code>{"{ reason, custom, valid, event }"}</code>. <code>reason</code> is{" "}
          <code>{'"activate"'}</code> for a pick, a free text or Clear, and{" "}
          <code>{'"platform"'}</code> for a form reset. <code>valid</code> checks the Input's{" "}
          <code>required</code> and the Field's <code>validate</code> for the next selection, but
          not <code>pattern</code> or <code>minLength</code>, which concern the typed text (
          <a href="/components/field#details-valid">details.valid</a>).
        </li>
        <li>
          <strong>
            <code>ComboboxInputValueChangeDetails</code>
          </strong>{" "}
          is <code>{"{ reason, event }"}</code>. <code>reason</code> is <code>{'"activate"'}</code>{" "}
          for typing, a pick and Clear. It is <code>{'"dismiss"'}</code> when the library puts an
          old text back, and <code>{'"platform"'}</code> for a form reset or a text typed before
          hydration.
        </li>
        <li>
          <strong>
            <code>ComboboxOpenChangeDetails</code>
          </strong>{" "}
          is <code>{"{ reason, event }"}</code>. See <code>openChangeAction</code> and{" "}
          <code>onOpenChange</code> above.
        </li>
      </ul>
      <p>
        With <code>{'selectionMode="multiple"'}</code>,{" "}
        <strong>
          <code>ComboboxMultipleValueChangeDetails</code>
        </strong>{" "}
        is <code>{"{ reason, added, removed, custom, valid, event }"}</code>. <code>added</code> and{" "}
        <code>removed</code> say what changed. <code>custom</code> is <code>true</code> for a free
        text. <code>reason</code> is <code>{'"activate"'}</code>, or <code>{'"platform"'}</code> for
        a form reset. <code>valid</code> with <code>required</code> means that there is at least one
        value. When the library clears the text, <code>onInputValueChange</code> is called with{" "}
        <code>{'""'}</code>.
      </p>

      <h4>
        <code>Combobox.Label</code>
      </h4>
      <PropsTable
        rows={[...functionProps("ComboboxLabelState"), renderProp("label", "ComboboxLabelState")]}
      />
      <PartFacts
        state={"`ComboboxLabelState` is `{ disabled, readOnly, pending }`, the Root's."}
        owned={"`id`, `htmlFor`."}
        note={
          "A `<label>` for the Input, which also names the List. Inside a `Field.Root`, use `Field.Label` instead."
        }
      />

      <h4>
        <code>Combobox.Input</code>
      </h4>
      <p>A Root has one Input. A second one is not supported, and logs a warning in development.</p>
      <PropsTable
        rows={[
          {
            name: "required",
            type: "boolean",
            description:
              'The native attribute, with the browser\'s own message: the text must not be empty. With `selectionMode="multiple"`, there must be at least one value.',
          },
          ...stylingProps("ComboboxInputState"),
          renderProp("input", "ComboboxInputState"),
        ]}
      />
      <PartFacts
        state={
          '`ComboboxInputState` is `{ value, values, inputValue, open, pending, stale, empty, disabled, readOnly, invalid, required }`. `values` is the optimistic selection as an array. With `selectionMode="multiple"`, `value` is always `null`. `empty` means that nothing is selected. `invalid` is `true` while the enclosing `Field.Root` shows an error, and always `false` outside a Field. `required` is the prop or the Field\'s.'
        }
        owned={
          '`id`, `type`, `role`, `value`, `autoComplete`, `aria-autocomplete`, `aria-expanded`, `aria-controls` and `aria-describedby` (both merged with yours), `aria-activedescendant`, `disabled`, `readOnly`, `onChange`, `onKeyDown`, `onFocus`, `onBlur`, `onClick`, `onPointerDown`, and the data attributes below. Inside a Field also `required` and `aria-invalid`. With `selectionMode="multiple"` also `required` and `aria-required`.'
        }
        note={
          "Other input props pass through, such as `placeholder` and `onFocusCapture`. A `name` here submits the text as a second field. `readOnly` is a prop of the Root. A `render` element must be an `<input>` of type `text` or `search`. While the listbox is open, a mouse press on the Input sends its `onPointerUp`, `onMouseUp` and `onDoubleClick` to the Popup instead."
        }
      />

      <h4>
        <code>Combobox.Trigger</code>, <code>Combobox.Clear</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              'Native `disabled`. The Root\'s `disabled` applies too. A link or a component `render` gets `aria-disabled="true"` instead. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).',
          },
          ...functionProps(
            "ComboboxTriggerState | ComboboxClearState",
            "Content, usually an icon. Give the button an `aria-label`. Without a name, a warning is logged in development.",
          ),
          renderProp("button", "ComboboxTriggerState | ComboboxClearState"),
        ]}
      />
      <PartFacts
        state={
          "`ComboboxTriggerState` is `{ open, pending, disabled, readOnly }`. `ComboboxClearState` is `{ value, values, inputValue, disabled, readOnly }`. `disabled` is also `true` while the Root is `readOnly`."
        }
        owned={
          "`type`, `tabIndex`, `disabled`, `aria-disabled`, `onClick`, `onPointerDown`, `onMouseDown`, `data-disabled`, `data-readonly`. On the Trigger also `aria-expanded`, `aria-controls`, `popoverTarget`, `popoverTargetAction`, `commandfor`, `command`, `data-open`, `data-pending`."
        }
        note={
          "Both leave the focus in the Input, and neither is a Tab stop.\n\nThe Trigger opens and closes the listbox. Keep it a `<button>`. Another element logs a warning in development ([Triggers of a popup](/concepts/browser-owned-state#popup-triggers)).\n\nClear empties the text and the selection. It is always rendered, so hide it with CSS (`:has(input:placeholder-shown)`) or through its state while there is nothing to clear."
        }
      />

      <h4>
        <code>Combobox.Popup</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "keepMounted",
            type: "boolean",
            default: "false",
            description:
              "With `false`, the children are mounted only while the listbox is open. With `true`, they stay mounted in a hidden `<Activity>`.",
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "The class of the `<ViewTransition>` around the popup. A string animates this Combobox's own opens and closes and its own [mount and unmount](/concepts/transitions#mount-unmount). New results, a pick and typing start no view transition. Dismissals animate with CSS only. To animate a controlled `open` that you change in your own transition, use a map with `fsui-combobox-open` and `fsui-combobox-close` ([recipe](/concepts/transitions#controlled)). End every map with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Otherwise every change of the results would animate. Keep the value static, because changing it remounts the popup. The popup's CSS transitions are off while its own view transition runs ([details](/concepts/transitions#css-exit)).",
          },
          ...functionProps("ComboboxPopupState"),
          renderProp("div", "ComboboxPopupState"),
        ]}
      />
      <PartFacts
        state={"`ComboboxPopupState` is `{ open, stale, query }`. `open` is the committed state."}
        owned={"`id`, `popover`, `tabIndex`, `onPointerDown`, `onMouseDown`, `data-stale`."}
        note={
          "The library places it below the Input, or above if it does not fit, and at least as wide as the Input. Your `style` wins. A `render` element must be a `<div>`. A closed Popup renders its element one commit after its mount, so a `ref` to it is still empty in your mount effects ([two-step mount](/concepts/transitions#closed-popups))."
        }
      />

      <h4>
        <code>Combobox.List</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "ComboboxListState",
            "Usually a function of `{ query }` that returns the Options, under your own `<Suspense>` for an async search.",
          ),
          renderProp("div", "ComboboxListState"),
        ]}
      />
      <PartFacts
        state={"`ComboboxListState` is `{ query, stale, empty }`."}
        owned={
          "`id`, `role`, `tabIndex`, `aria-labelledby` (the Label's id, merged with yours), `aria-busy`, `aria-multiselectable`, `data-stale`, `data-empty`."
        }
        note={
          "Without a Label, give the List an `aria-label`. Otherwise, a warning is logged in development. The List is `aria-busy` while its results are old or loading."
        }
      />

      <h4>
        <code>Combobox.Option</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required. Unique within the Combobox. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "label",
            type: "string",
            description:
              "The text that a pick writes into the Input. The default is the text of the option. If this text can change while the option is mounted, pass the `label`. Not used for matching.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "The option is shown, but the arrow keys skip it, and it cannot be picked. Renders `aria-disabled`. A click does nothing and runs no `onClick`. A `disabled` on the `render` element works too ([unavailable parts](/concepts/render#unavailable)).",
          },
          ...functionProps(
            "ComboboxOptionState",
            "Content, or a function of the option's state; must not suspend.",
          ),
          renderProp("div", "ComboboxOptionState"),
        ]}
      />
      <PartFacts
        state={
          "`ComboboxOptionState` is `{ value, selected, active, pending, disabled }`. `selected` is optimistic. `active` is `true` for the option that the arrow keys or the pointer have reached. `pending` is `true` on an option that is being saved."
        }
        owned={
          "`id`, `role`, `aria-selected`, `aria-disabled`, `onClick`, `onPointerDown`, `onMouseDown`, `onPointerMove`, `data-selected`, `data-active`, `data-pending`, `data-disabled`."
        }
        note={
          "An option never takes the focus, which stays in the Input. The pointer makes it active."
        }
      />

      <h4>
        <code>Combobox.Group</code>, <code>Combobox.GroupLabel</code>, <code>Combobox.Empty</code>,{" "}
        <code>Combobox.Status</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "{} (Empty: ComboboxListState)",
            "Content. Empty renders only when the results are ready and there are none.",
          ),
          {
            name: "render",
            type: "ReactElement | ((props, state) => ReactNode)",
            description:
              "Replaces the default <div> (element form), or takes over the rendering (function form).",
          },
        ]}
      />
      <PartFacts
        state={"none (Empty: `ComboboxListState`)."}
        owned={"Group: `role`, `aria-labelledby`. GroupLabel: `id`. Status: `role`."}
        note={
          'The `GroupLabel` names its `Group`. A `Status` inside the List is the Suspense fallback, and marks the results as loading. In the Popup, it is only a hint. `Empty` never shows during a search, so "No results" does not flash.'
        }
      />

      <h4>
        <code>Combobox.Chips</code> (in multiple mode)
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "ComboboxChipsState",
            "Usually a function of `{ value }` that renders one `Combobox.Chip` for each value, with the value as the `key`. Must not suspend.",
          ),
          renderProp("div", "ComboboxChipsState"),
        ]}
      />
      <PartFacts
        state={
          "`ComboboxChipsState` is `{ value, pending, empty, disabled, readOnly }`. `value` is the optimistic selection. `pending` is `true` while a `valueChangeAction` runs. `empty` means that there are no chips."
        }
        owned={
          "`role`, `aria-labelledby` (the Label's id, merged with yours), `onKeyDown`, `onPointerDown`, `onMouseDown`, `onClick`, `onFocus`, `onBlur`, `data-empty`, `data-pending`, `data-disabled`, `data-readonly`."
        }
        note={
          'Render the Input next to it, in an element of your own. Without `selectionMode="multiple"`, it renders an empty element and logs a warning in development.'
        }
      />

      <h4>
        <code>Combobox.Chip</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required. A value of the selection. Otherwise, a warning is logged in development. Any string is accepted unless you pass a type argument ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "label",
            type: "string",
            description:
              "The text that is announced when this chip is removed. The default is the text of its option, or else of the chip.",
          },
          ...functionProps(
            "ComboboxChipState",
            "Content, or a function of the state. The default is `label ?? value`, so a value whose option has not been rendered yet shows as the raw value ([Multiple selection](#multiple)). Must not suspend.",
          ),
          renderProp("div", "ComboboxChipState"),
        ]}
      />
      <PartFacts
        state={
          "`ComboboxChipState` is `{ value, label, pending, disabled, readOnly }`. `label` is the text of the option, or `undefined` if that option has never been rendered. `pending` is `true` until the added value is committed."
        }
        owned={"`role`, `tabIndex`, `data-pending`, `data-disabled`, `data-readonly`."}
        note={
          'A chip is not a Tab stop. The arrow keys, Home and End move between the chips, and the arrow key past the last one returns to the Input. Backspace and Delete remove the chip. Escape returns to the Input, and a character is typed into it. To tell screen reader users about this, pass an `aria-description`, such as "Press Backspace to remove".'
        }
      />

      <h4>
        <code>Combobox.ChipRemove</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "ComboboxChipRemoveState",
            "Content, usually an icon in an `aria-hidden` element. Give the button an `aria-label`. Without a name, a warning is logged in development.",
          ),
          renderProp("button", "ComboboxChipRemoveState"),
        ]}
      />
      <PartFacts
        state={
          "`ComboboxChipRemoveState` is `{ value, pending, disabled, readOnly }`. `disabled` is also `true` while the Root is `readOnly`."
        }
        owned={
          "`type`, `tabIndex`, `disabled`, `aria-disabled`, `onClick`, `onPointerDown`, `onMouseDown`, `data-pending`, `data-disabled`, `data-readonly`."
        }
        note={
          "Throws outside a `Combobox.Chip`. A click removes the chip, announces it, and focuses the Input. If the listbox is open, it closes."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          ["`data-open`", "Input, Trigger", "The optimistic open state."],
          ["`data-pending`", "Input", "A change of the selection or of the open state is pending."],
          ["`data-pending`", "Trigger", "An open or a close is pending."],
          ["`data-pending`", "Option", "The option that is being saved."],
          [
            "`data-pending`",
            "Chip, ChipRemove",
            'With `selectionMode="multiple"`, the added value is not committed yet.',
          ],
          [
            "`data-pending`",
            "Chips",
            'With `selectionMode="multiple"`: a `valueChangeAction` is running.',
          ],
          [
            "`data-empty`",
            "Input",
            "Nothing is selected (optimistic). To select a Combobox with a value, use `:not([data-empty])`.",
          ],
          ["`data-selected`", "Option", "This option is the optimistic selection."],
          ["`data-active`", "Option", "`aria-activedescendant` points here (keyboard or hover)."],
          ["`data-stale`", "Input, Popup, List", "The results are for an older text."],
          ["`data-empty`", "List", "Settled with no options."],
          ["`data-empty`", "Chips", "In multiple mode: nothing is selected."],
          ["`data-pending`", "Label", "The Root's `pending`."],
          [
            "`data-disabled`",
            "Label, Input, Trigger, Clear, Option, Chips, Chip, ChipRemove",
            "Disabled. The Trigger, the Clear and the ChipRemove also while the Root is read-only.",
          ],
          [
            "`data-readonly`",
            "Label, Input, Trigger, Clear, Chips, Chip, ChipRemove",
            "The Root's `readOnly` (or the Field's). `:read-only` matches the Input too.",
          ],
          ["`:popover-open`", "Popup", "The listbox is shown (browser-owned, no attribute)."],
        ]}
      />

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          [
            "A printable character / Backspace / Paste",
            "anywhere",
            "Changes the text and opens the listbox. No option is active.",
          ],
          [
            "ArrowDown / ArrowUp",
            "listbox closed",
            "Opens with the first / last enabled option active.",
          ],
          [
            "ArrowDown / ArrowUp",
            "listbox open",
            "Next or previous enabled option. Wraps with `loop`.",
          ],
          ["Alt+ArrowDown", "listbox closed", "Opens with no option active."],
          ["Alt+ArrowUp", "listbox open", "Accepts the active option, or closes."],
          [
            "Enter",
            "listbox open",
            "Picks the active option. Without one, adds the text with `allowCustomValue`, or does nothing.",
          ],
          [
            "Enter",
            "listbox closed",
            "Submits the form, as in any text field. With `allowCustomValue`, first commits the text.",
          ],
          ["Escape", "listbox open", "The platform closes the listbox; focus and text stay."],
          [
            "Escape",
            "listbox opening (requested, not shown yet)",
            "Cancels the open. The text stays, and a Dialog or Popover around the Combobox stays open.",
          ],
          [
            "Escape",
            "listbox closed, text edited",
            'Puts the text of the selection back. With `selectionMode="multiple"`, clears the search. A Dialog or Popover around the Combobox stays open.',
          ],
          [
            "Escape",
            "listbox closed, text unchanged",
            "Not handled: reaches an enclosing Dialog or Popover.",
          ],
          [
            "Tab / Shift+Tab",
            "anywhere",
            "Moves on, and closes the listbox. A text that is not the label of the selection is undone, or committed with `allowCustomValue`. Tab never picks the active option.",
          ],
          [
            "Home / End / ArrowLeft / ArrowRight",
            "anywhere",
            "Moves the caret in the text. No option is active any more.",
          ],
          [
            "Read-only",
            "anywhere",
            "Nothing opens or changes. Tab, the caret keys and Enter work as in a read-only text field.",
          ],
        ]}
      />
      <p>
        The arrow keys skip disabled options. Keys that an input method (IME) uses are left alone,
        and so are combinations with Ctrl or Meta.
      </p>
      <p>
        With <code>{'selectionMode="multiple"'}</code>, these keys differ in the Input. The keys on
        a chip are described at <a href="#props">Combobox.Chip</a>.
      </p>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          ["Enter", "listbox open, an option active", "Toggles it; the listbox stays open."],
          [
            "Enter",
            "listbox open, no option active",
            "With `allowCustomValue`, adds the text as a value. Otherwise does nothing.",
          ],
          [
            "Enter",
            "listbox opening (requested, not shown yet), text typed",
            "Does nothing, and keeps the text.",
          ],
          [
            "Enter",
            "listbox closed, text typed",
            "With `allowCustomValue`, adds the text, and does not submit the form. Otherwise clears the text and submits the form.",
          ],
          ["Alt+ArrowUp", "listbox open", "Closes; the active option is not toggled."],
          [
            "Backspace",
            "empty text",
            "Removes the last chip and announces it (not on key repeat).",
          ],
          [
            "ArrowLeft (ArrowRight under `direction: rtl`)",
            "caret at the start",
            "Moves the focus to the last chip and closes the listbox. The text stays.",
          ],
        ]}
      />
      <p>
        When the user removes a chip, a screen reader hears its label, as in "Japan removed". This
        happens at once. If the save then fails, the chip comes back without an announcement. To
        translate the text:
      </p>
      <CodeBlock>{`<Combobox.Root selectionMode="multiple" announceRemoved={(labels) => \`\${labels.join("、")}を削除しました\`}>`}</CodeBlock>

      <h4>Accessibility and announcements</h4>
      <ul>
        <li>
          The Input is a <code>{'role="combobox"'}</code>, and points to the active option with{" "}
          <code>aria-activedescendant</code>. Name it with <code>Combobox.Label</code>, which also
          names the listbox.
        </li>
        <li>
          When the results are ready, a screen reader hears how many there are. The default texts
          are in English: <code>{'"No results"'}</code>, <code>{'"1 result"'}</code>,{" "}
          <code>{'"N results"'}</code>. Nothing is announced while the results are loading, or if
          they have not changed. To translate the texts:
        </li>
      </ul>
      <CodeBlock>{`<Combobox.Root announce={(n) => (n === 0 ? "該当なし" : \`\${n}件\`)}>`}</CodeBlock>

      <BehaviourSection
        id="transition-types"
        summary={
          'A change of the value has `fsui-combobox` with `fsui-combobox-select`. With `selectionMode="multiple"`, it has `fsui-combobox-deselect` if a value was removed. An open or a close has `fsui-combobox` with `fsui-combobox-open` or `fsui-combobox-close`. New results have no type. Use these types in a `transition` map, and add them with `addTransitionType` for a [controlled change](/concepts/transitions#controlled).'
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          'The value and the open state are optimistic. The Input has `data-pending` while either is pending, the Trigger while the open state is, and an Option while it is being saved.\n\nWith `selectionMode="multiple"`, a removed chip disappears at once, and comes back if the save fails. An added chip has `data-pending` until it is saved.\n\nThe text is not optimistic. It is a [fact](/concepts/action-props#fact) that `onInputValueChange` reports.'
        }
      >
        <h4 id="slow-open-change-action">
          A slow <code>openChangeAction</code>
        </h4>
        <p>
          Here every <code>openChangeAction</code> call takes 2 seconds, like a call to a server,
          and <code>onOpenChange</code> logs the dismissals:
        </p>
        <Example file="ComboboxSlowOpen.tsx" css="combobox.css">
          <ComboboxSlowOpen />
        </Example>
        <ul>
          <li>
            <strong>Open</strong>, by typing, with ArrowDown or with the Trigger. The Input and the
            Trigger get <code>data-open</code> and <code>data-pending</code> at once. When the
            action has settled, the listbox is shown, and assistive technology hears "expanded".
          </li>
          <li>
            <strong>Pick an option, or press the Trigger again.</strong> The listbox stays until the
            action has settled.
          </li>
          <li>
            <strong>Press Escape or click outside.</strong> The listbox hides at once. Nothing is
            pending. <code>onOpenChange</code> is called, and the slow action is not.
          </li>
        </ul>
        <p>
          The readout under the example is plain text, not a live region, so it does not interrupt a
          screen reader.
        </p>
      </BehaviourSection>

      <BehaviourSection
        id="suspense"
        summary={
          "For an async search, call `use(search(query))` under a `<Suspense>` inside the List. The first load shows your fallback. After that, the old results stay on screen, with `data-stale`, until the new ones are ready. The content of an option must not suspend."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'Escape, a click outside, another popup and leaving the field close the listbox at once. Each is a fact, which `onOpenChange` reports with `reason: "dismiss"`.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'The Input is an ordinary text field. The form submits the default selection, and also the text if the Input has a `name`. The listbox does not open. If the user typed something, `onInputValueChange` is called once at hydration, with `reason: "platform"`.'
        }
      />

      <h3 id="forms">Forms</h3>
      <ul>
        <li>
          <strong>
            <code>name</code> on the Root
          </strong>{" "}
          submits the value.{" "}
          <strong>
            <code>name</code> on the Input
          </strong>{" "}
          submits the text as well. <code>required</code> belongs to the Input.
        </li>
        <li>
          <strong>
            With <code>{'selectionMode="multiple"'}</code>
          </strong>
          , there is one hidden input for each value, so read them with{" "}
          <code>formData.getAll(name)</code>. Inside a <code>Field.Root</code>,{" "}
          <code>validate</code> receives the first value. Read the others from the{" "}
          <code>FormData</code> too.
        </li>
        <li>
          <strong>A form reset</strong> calls <code>valueChangeAction</code> with{" "}
          <code>{'reason: "platform"'}</code>, and puts the text back. An uncontrolled Combobox
          returns to the latest <code>defaultValue</code> and <code>defaultInputValue</code>. For a
          controlled one, the callbacks receive the values that it had when it mounted. The reset
          also replaces changes that are still being saved.
        </li>
        <li>
          <strong>Text typed before hydration</strong>, or restored by Firefox, is kept.{" "}
          <code>onInputValueChange</code> is called once with it, with{" "}
          <code>{'reason: "platform"'}</code>.
        </li>
      </ul>

      <h3 id="styling">Styling</h3>
      <CodeBlock language="css">{`.listbox { margin: 0; inset: auto; }                            /* the Popup */
.listbox [role="listbox"] { max-block-size: 20rem; overflow: auto; }  /* the List scrolls */
.listbox [role="listbox"][data-stale] { opacity: .6; }          /* old results while searching */
.listbox [role="option"][data-active] { background: var(--accent-weak); }
.listbox [role="option"][data-selected]::after { content: "✓" / ""; }
.listbox [role="option"][data-pending] { cursor: progress; }
.combobox-input:user-invalid { border-color: var(--danger); }

/* Enter / exit for dismissals too (Escape, a click outside). */
.listbox { opacity: 0; transition: opacity 120ms, display 120ms allow-discrete, overlay 120ms allow-discrete; }
.listbox:popover-open { opacity: 1; }
@starting-style { .listbox:popover-open { opacity: 0; } }`}</CodeBlock>
      <p>
        Make the List or the Popup scroll. Tab in the Input then still moves on to the next field.
        If you put a scroll container of your own inside the Popup, give it{" "}
        <code>{"tabIndex={-1}"}</code>. Otherwise it becomes a Tab stop in Chromium and Firefox. The
        active option is scrolled into view in every case.
      </p>
      <p>
        A <code>transition</code> string on the Popup animates the opens and closes by the library,
        also after a pick. New results and typing start no view transition, so no typed character is
        lost (<a href="/concepts/transitions#input">Input during a view transition</a>).
      </p>
      <CodeBlock>{`<Combobox.Popup transition="pop">`}</CodeBlock>
      <p>
        If you write a map instead, end it with <code>{'default: "none"'}</code>. Otherwise every
        change of the results fades. Do not use <code>fsui-combobox</code> as a key, because every
        change of the value has it.
      </p>
      <p>
        Chips have no <code>transition</code> prop. To animate them, wrap each in your own{" "}
        <code>{"<ViewTransition>"}</code>, with a map on <code>fsui-combobox-select</code> and{" "}
        <code>fsui-combobox-deselect</code>.
      </p>
      <p>
        Keep the CSS exit above next to <code>transition</code>, because it animates the dismissals.
        The two do not collide (
        <a href="/concepts/transitions#css-exit">A popup with a CSS exit and a view transition</a>).
      </p>

      <h3 id="recipes">Recipes</h3>
      <h4 id="command-palette">A command palette</h4>
      <p>
        A command palette is a Combobox inside a modal <a href="/components/dialog">Dialog</a>. Open
        the Dialog from your keyboard shortcut with a plain <code>setOpen(true)</code> (
        <a href="/concepts/action-props#urgent-open">Open your own controlled overlay urgently</a>),
        and run the command in <code>valueChangeAction</code>.
      </p>
      <p>
        Do not control the <code>open</code> of the Combobox, and give it no{" "}
        <code>openChangeAction</code>. The listbox then opens with the first key, even while a save
        is pending elsewhere in the app (
        <a href="/concepts/action-props#pending-actions-hold-transitions">
          Pending actions hold other transitions
        </a>
        ).
      </p>
      <p>
        A <code>setOpen(false)</code> in a <code>valueChangeAction</code> that also awaits the
        command is a transition update. The palette would therefore stay open until the command has
        finished.
      </p>
      <p>
        To close it at once, call <code>setOpen(false)</code> and run the command in a{" "}
        <code>queueMicrotask</code>. The callback runs outside the transition of the action, so the
        update there is an <a href="/concepts/action-props#urgent-update">urgent update</a>. Two
        things can still wait for a pending save:
      </p>
      <ul>
        <li>
          <strong>The value of the Combobox itself.</strong> Nobody sees this, because the closed
          Dialog removes its content.
        </li>
        <li>
          <strong>A transition that the command starts</strong>, such as a navigation in most
          routers. The palette closes at once, but the new page appears only when the save has
          settled. In React Router 8, only <code>{"useTransitions={false}"}</code> on the router
          avoids this. It applies to every navigation in the app, and a page that suspends then
          shows its fallback (<a href="/concepts/react-router#use-transitions">React Router</a>).
        </li>
      </ul>
      <p>
        Nothing awaits the command. It shows no pending state, and an error is not reported, so
        catch it yourself. If the palette must show the result, await the command in the action and
        close with <code>{"startTransition(() => setOpen(false))"}</code> after it. The palette then
        waits for every other pending action too.
      </p>
      <p>
        Do not use a click handler on the option instead. Enter picks an option without a click, but{" "}
        <code>valueChangeAction</code> is called for every pick.
      </p>
      <p>
        By default, a user may need three Escapes to leave the palette, because{" "}
        <a href="/concepts/browser-owned-state#one-escape">one Escape closes one layer</a>:
      </p>
      <ol>
        <li>If the listbox is open, Escape closes the listbox. The text stays.</li>
        <li>If the listbox is closed and the text is edited, Escape puts the old text back.</li>
        <li>Otherwise, Escape closes the Dialog.</li>
      </ol>
      <p>
        To close the palette on the first Escape, handle the key yourself. Put an{" "}
        <code>onKeyDown</code> on the <code>render</code> element of the <code>Combobox.Input</code>
        , because the Input does not accept one. In it, call <code>preventDefault()</code>, and then
        close the Dialog with an <a href="/concepts/action-props#urgent-update">urgent</a>{" "}
        <code>setOpen(false)</code>.
      </p>
      <p>
        Do this only in a Dialog that has no content besides the palette. Elsewhere, users expect
        one Escape for each layer.
      </p>
      <CodeBlock>{`const [open, setOpen] = useState(false);

<Dialog.Root open={open} openChangeAction={setOpen}>
  <Dialog.Popup className="palette" aria-label="Command palette">
    <Combobox.Root
      autoHighlight
      valueChangeAction={(command) => {
        if (command === null) return;
        // Out of the action's transition: urgent, not held by a save pending elsewhere.
        queueMicrotask(() => {
          setOpen(false);
          // A synchronous command's throw becomes a rejection too.
          Promise.resolve().then(() => runCommand(command)).catch(showError);
        });
      }}
    >
      <Combobox.Label>Command</Combobox.Label>
      <Combobox.Input
        render={
          <input
            onKeyDown={(event) => {
              // One Escape closes the palette, also while the listbox is open or the text edited.
              // Not an Escape that cancels an IME composition (WebKit reports it as keyCode 229).
              const key = event.nativeEvent;
              if (key.key === "Escape" && !key.isComposing && key.keyCode !== 229) {
                event.preventDefault();
                setOpen(false);
              }
            }}
          />
        }
      />
      <Combobox.Popup className="listbox">
        <Combobox.List>{({ query }) => <Commands query={query} />}</Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  </Dialog.Popup>
</Dialog.Root>`}</CodeBlock>
      <p>
        The <code>isComposing</code> and <code>keyCode</code> checks ignore an Escape that cancels
        the input of an IME. Safari reports that key with <code>keyCode</code> 229 and without{" "}
        <code>isComposing</code>.
      </p>

      <h4 id="create-option">A "create new" option</h4>
      <p>
        You can offer a last option that creates a record from the text. Give the option a value of
        its own, such as <code>new:Zed</code>, and a text that differs from the name, such as{" "}
        <code>Create “Zed”</code>.
      </p>
      <p>
        In <code>valueChangeAction</code>, create the record. Then set <code>value</code> to its id
        and <code>inputValue</code> to its name <strong>in the same update</strong>, for example in
        one <code>startTransition</code>. The text is then the label of the new value:
      </p>
      <CodeBlock>{`const NEW = "new:";
const [value, setValue] = useState<string | null>(null);
const [text, setText] = useState("");

<Combobox.Root
  value={value}
  inputValue={text}
  onInputValueChange={setText}
  valueChangeAction={async (next) => {
    if (next?.startsWith(NEW)) {
      const name = next.slice(NEW.length);
      const agent = await createAgent(name); // a throw rolls the text and the selection back
      startTransition(() => {
        setValue(agent.id);
        setText(name); // with the value: the text is its label
      });
      return;
    }
    startTransition(() => setValue(next));
  }}
>
  <Combobox.Label>Assignee</Combobox.Label>
  <Combobox.Input />
  <Combobox.Popup>
    <Combobox.List>
      {({ query }) => {
        const found = agents.filter((a) => a.name.toLowerCase().includes(query.toLowerCase()));
        return (
          <>
            {found.map((a) => (
              <Combobox.Option key={a.id} value={a.id}>{a.name}</Combobox.Option>
            ))}
            {query !== "" && !found.some((a) => a.name === query) && (
              <Combobox.Option value={NEW + query}>Create “{query}”</Combobox.Option>
            )}
          </>
        );
      }}
    </Combobox.List>
  </Combobox.Popup>
</Combobox.Root>`}</CodeBlock>
      <p>
        While the record is being created, the Input shows <code>Create “Zed”</code> with{" "}
        <code>data-pending</code>. Four things are important:
      </p>
      <ul>
        <li>
          <strong>Set the text together with the value.</strong> A text that changes earlier becomes
          the name of the old selection. A value without a text leaves the field empty.
        </li>
        <li>
          <strong>The text of the option must differ from the name.</strong> With{" "}
          <code>{"label={query}"}</code>, the pick already writes "Zed". Your{" "}
          <code>{'setText("Zed")'}</code> then changes nothing, and the library does not see that
          you set a text.
        </li>
        <li>
          <strong>Add the new record to the data that your List renders</strong> (
          <code>agents</code> above).
        </li>
        <li>
          <strong>
            The <code>new:</code> value contains the text.
          </strong>{" "}
          Under an <code>EventLogProvider</code>, a pick of this option logs it, like the value of
          any other option. If the text must not be logged,{" "}
          <a href="/concepts/event-log#filter">
            remove the value in <code>onEvent</code>
          </a>
          . Do not use one constant value for every new record instead: a second record that the
          user creates while the first is still being saved is then the same value, and is lost.
        </li>
      </ul>
      <p>
        With <code>{'selectionMode="multiple"'}</code>, replace the <code>new:</code> value with the
        id in the array that you set. Give the <code>Combobox.Chip</code> a name from your data.
      </p>

      <h3 id="browser-notes">Browser notes</h3>
      <ul>
        <li>
          <strong>Right-to-left.</strong> In an RTL page or container, the listbox lines up with the
          right edge of the Input. Firefox misplaces a popover in a container whose direction
          differs from the page (<a href="https://github.com/uhyo/funstack-ui/issues/89">#89</a>;
          see <a href="/components/tooltip#browser-notes">Tooltip</a>).
        </li>
        <li>
          <strong>Inside other popups.</strong> A Combobox works inside a Dialog or a Popover. The
          first Escape closes the listbox, the next one undoes an edited text, and the next one
          closes the outer popup. A Combobox inside a <code>Menu.Popup</code> is not supported.
        </li>
        <li>
          <strong>Safari.</strong> A WebKit bug (302008) can hang a page that opens a popover with
          position fallbacks inside another popover. If a Combobox inside a Popover or a Dialog has
          this problem, pass <code>{'style={{ positionTryFallbacks: "none" }}'}</code> to{" "}
          <code>Combobox.Popup</code>.
        </li>
        <li>
          <strong>A listbox as wide as a group.</strong> If the Input and some buttons form a group,
          give the group an <code>anchor-name</code> and make it the anchor of the Popup in your CSS
          (<code>{".group .popup { position-anchor: --group; }"}</code>), as the first example does.
          Every group on the page needs a name of its own.
        </li>
      </ul>
    </DocPage>
  );
}
