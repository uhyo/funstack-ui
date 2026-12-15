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
        A text input with a listbox of suggestions (the WAI-ARIA "editable combobox with list
        autocomplete"). Focus stays in the input; the active option moves with{" "}
        <code>aria-activedescendant</code>. The listbox is a <code>popover="auto"</code> anchored to
        the input with CSS, so the platform provides the top layer, light dismiss, Escape and
        nesting inside dialogs. The library filters nothing: you render the options for a query,
        synchronously or with <code>use()</code> under your own <code>&lt;Suspense&gt;</code>.
      </p>
      <p>
        Typing makes no option active, so by default Enter right after typing picks nothing: the
        user moves to an option with ArrowDown first (the APG default, "manual selection"). Pass{" "}
        <code>autoHighlight</code> to make the first match active when the results settle, so that
        typing then Enter picks it (APG "automatic selection").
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
          <strong>Two states.</strong> <code>value</code> (<code>string | null</code>) is what is
          chosen; <code>inputValue</code> is what is typed. The library writes the text itself only
          at defined moments: typing, an accepted option (its <code>label</code>, else its text), a
          revert, Clear, a form reset, and text typed before hydration. It never derives the text
          from <code>value</code>, so a preselected value needs its text too:{" "}
          <code>
            {"<Combobox.Root defaultValue={user.country} defaultInputValue={user.countryName}>"}
          </code>{" "}
          (development warns otherwise).
        </li>
        <li>
          <strong>Popup and List are separate</strong> because a listbox may contain only options
          and groups: <code>Empty</code> and a hint <code>Status</code> go in the Popup, outside the
          List. A <code>Status</code> inside the List (the Suspense fallback above) marks the
          results as loading: it renders with <code>role="none"</code> (no live region inside the
          listbox), the List gets <code>aria-busy="true"</code>, <code>Empty</code> stays hidden and
          nothing is announced until the results arrive.
        </li>
        <li>
          <strong>No portal, no positioner.</strong> The Popup is shown with{" "}
          <code>{"showPopover({ source: input })"}</code>: the input is its implicit anchor, and a
          press on the input keeps the listbox open (the Input captures the pointer to the Popup; in
          Firefox a drag-to-select in the field does not extend while the listbox is open). Known
          hole: in Chromium, a touch tap on the field inside a same-origin iframe (a Storybook or
          sandbox preview) still closes it (#124, upstream). Render the Popup next to the Input.
        </li>
        <li>
          The listbox is always anchored to the input and opened by the library. The server HTML
          gives the Trigger no <code>popovertarget</code>; after hydration a{" "}
          <code>{"<button>"}</code> Trigger becomes the listbox's{" "}
          <a href="/concepts/browser-owned-state#popup-triggers">invoker</a> (with every click
          cancelled), so pressing it while the listbox is open is not a light dismiss, and the
          browser exposes the listbox's state on it. The Input renders <code>aria-expanded</code>{" "}
          itself. Before hydration the input is a plain text field; text typed then is kept and
          adopted at mount, and nothing opens until the next keystroke.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Typing is urgent; everything it causes is not</h4>
      <p>
        React requires a controlled text input to update urgently, in the same event as the
        keystroke: by the time the library hears of it, the text is already in the DOM. So the text
        is <strong>urgent state</strong>, a <a href="/concepts/action-props#fact">fact</a> rather
        than a request. It keeps the usual pair, <code>inputValue</code> /{" "}
        <code>defaultInputValue</code>, but its callback is a handler, not an action:{" "}
        <code>onInputValueChange</code> (an{" "}
        <a href="/concepts/action-props#on-handler">
          <code>on*</code> handler
        </a>
        ) is called synchronously, outside any transition, and never awaited. A controlled parent
        simply sets its state in the body:
      </p>
      <CodeBlock>{`const [text, setText] = useState("");
<Combobox.Root inputValue={text} onInputValueChange={(next) => setText(next)}>`}</CodeBlock>
      <p>Everything downstream of the text is a transition again:</p>
      <ul>
        <li>
          <strong>The results</strong> render from <code>query</code>, a deferred copy of the text (
          <code>useDeferredValue</code>). A slow search never blocks a keystroke; the previous
          results stay on screen (no fallback flash) with <code>data-stale</code> and{" "}
          <code>aria-busy="true"</code> until the new ones are ready; and only the latest query is
          ever rendered, so a slow response for "ja" cannot overwrite the results for "jap". While
          the input shows the selection's own label and the user has not edited it,{" "}
          <code>query</code> is <code>""</code> (<a href="#query">below</a>).
        </li>
        <li>
          <strong>Opening</strong> is a request (<code>openChangeAction</code>): a transition when
          the Root is controlled or has an <code>openChangeAction</code>; otherwise an urgent write,
          with the listbox shown in a deferred render (
          <a href="/concepts/action-props#no-action">no action prop</a>). A dismissal (Escape, a
          click outside, focus leaving) is a fact, reported to <code>onOpenChange</code>.
        </li>
        <li>
          <strong>Choosing</strong> an option asks the listbox to close in the same event; with no{" "}
          <code>openChangeAction</code> it closes at once. The value is a transition (
          <code>valueChangeAction</code>) with an optimistic selection, exactly as every other value
          in the library, pending on the Input.
        </li>
      </ul>
      <Callout title="Do not fetch in onInputValueChange">
        <p>
          <code>{"onInputValueChange={async (q) => setResults(await search(q))}"}</code> brings back
          every problem the deferred query solves: responses land in completion order, nothing marks
          the results stale, and the urgent handler is not awaited anyway. Read a query-keyed cache
          with <code>use()</code> inside the List instead. (Returning a promise is allowed, for work
          the UI does not wait for such as logging: like every <code>on*</code> handler, its
          rejection goes to <code>reportError</code>.)
        </p>
      </Callout>
      <p>
        While any async action is pending in the app (this combobox's own slow save included), React
        holds every transition. Typing is unaffected (urgent), and so are the results: a deferred
        render is not held by a pending action (verified in Chromium and Firefox). Opening the
        listbox is not held either while the Root is uncontrolled with no{" "}
        <code>openChangeAction</code>: in a test app with a 1.5 s save pending, the listbox showed
        within 50 ms of the keystroke. A controlled <code>open</code>, or an{" "}
        <code>openChangeAction</code>, makes the open a transition that waits for the save: the
        input shows <code>data-open</code> and <code>data-pending</code> meanwhile, and its{" "}
        <code>aria-expanded</code> turns <code>"true"</code> when the listbox is shown. An accepted
        option shows its text in the input at once and closes the listbox (with no{" "}
        <code>openChangeAction</code>; <a href="#accepting">below</a>); with no{" "}
        <code>valueChangeAction</code> on an uncontrolled Root its value is committed at once too,
        and nothing is pending. With a <code>valueChangeAction</code> (or a controlled{" "}
        <code>value</code>) the value waits for the save, with <code>data-pending</code> on the
        Input.
      </p>

      <h4 id="accepting">Accepting an option</h4>
      <p>
        Enter on the active option, or a click: the input text becomes the option's label at once,
        the listbox is asked to close in the same event, and <code>valueChangeAction</code> runs in
        the Root's transition. With <code>open</code> uncontrolled and no{" "}
        <code>openChangeAction</code> (the usual Combobox) it closes at once. Until it has settled
        the Input carries <code>data-pending</code>; if the listbox is opened again meanwhile, the
        picked option shows <code>data-selected</code> and <code>data-pending</code>. A rejection (a
        throw, or <code>details.reject()</code>) rolls the text and the selection back; the listbox
        stays closed, and a throw reaches the nearest Error Boundary. Re-choosing the selected
        option dispatches nothing and closes. Typing after a pick opens the listbox again, also
        while the save runs; nothing of the value&apos;s closes it afterwards.
      </p>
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
        Why the listbox does not wait for the save, as a menu waits for an item&apos;s action: the
        Input is where the value lives, outside the popup, and it already shows the new text and the
        pending state. A menu item&apos;s action has no such place, so a menu stays open.
      </p>
      <p>
        <strong>
          With an <code>openChangeAction</code>, even a synchronous one
        </strong>{" "}
        (a load-on-open handler, a controlled <code>open</code> with{" "}
        <code>{"openChangeAction={setOpen}"}</code>), the close is a request: it is a transition,
        and it waits for the save, as every transition does while an action is pending. The listbox
        then stays open, with the picked option pending, until the save has settled. That is also
        the way to keep it open on purpose: control <code>open</code> with an{" "}
        <code>openChangeAction</code>, which is asked for <code>false</code> at the pick, and adopt
        it when you want. A controlled <code>open</code> with <code>onOpenChange</code> alone closes
        at once (the close is a fact, <a href="/concepts/action-props#urgent-open">nothing waits</a>
        ). Load the options in the List under <code>&lt;Suspense&gt;</code> (
        <a href="#how-it-works">How it works</a>), not in an <code>openChangeAction</code>: a
        load-on-open action brings this wait back to every pick.
      </p>
      <p>
        A controlled "update on success" parent (
        <code>{"startTransition(() => setValue(next))"}</code> after its <code>await</code>) works
        as everywhere. A parent that refuses a value gets the text and the selection reverted, with
        the listbox closed, as after a rejection. A parent that answers with a different value and
        sets <code>inputValue</code> in the same update keeps its text: that is how a{" "}
        <a href="#create-option">"create new" option</a> works. A different value set alone gets the
        last text shown for that value, or an empty field when none was shown yet: the picked text
        might name another record.
      </p>

      <h4 id="query">The selection's label is not a search</h4>
      <p>
        After a pick the input holds "Japan" because Japan is selected, not because the user is
        looking for it. So while the text is the selection&apos;s label and the user has not edited
        it, <code>query</code> is <code>""</code>: the Trigger, ArrowDown and{" "}
        <code>openOnClick</code> all open the full list, and a filter needs no special case. The
        label counts when the library put it there (a pick, a rollback, the revert when focus leaves
        or on Escape, the committed free text of <code>allowCustomValue</code>) or you gave it with
        a value (<code>defaultInputValue</code> with <code>defaultValue</code>, a form reset, a
        controlled parent changing <code>value</code> and <code>inputValue</code> together, that is
        in one render; a <code>value</code> set in a transition and a text set urgently land in two
        renders, and the text alone ends the rule). Any edit ends it, also retyping the same text;
        so does a controlled parent changing <code>inputValue</code> alone. That includes an{" "}
        <code>onInputValueChange</code> that transforms the text it is given (
        <code>{"setText(next.trim())"}</code>, a case change): after a pick the text is then not the
        label the library wrote, and <code>query</code> is the text. The raw text is{" "}
        <code>state.inputValue</code>. In multiple mode the text is always the search.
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
        With <code>allowCustomValue</code> the typed text is a value: Enter with no active option,
        or focus leaving, dispatches it with <code>details.custom: true</code> (an emptied text
        dispatches <code>null</code>). Enter on a closed listbox is not prevented, so a form still
        submits, and the hidden input already holds the new text. Without{" "}
        <code>allowCustomValue</code>, text that is not the selection's label reverts when focus
        leaves (<code>reason: "dismiss"</code>), so the field never shows a value it does not have.
      </p>

      <h4 id="multiple">Multiple selection</h4>
      <Callout title="Renamed: multiple is now selectionMode">
        <p>
          <code>{"<Combobox.Root multiple>"}</code> is now{" "}
          <code>{'<Combobox.Root selectionMode="multiple">'}</code>, the prop every component that
          holds a selection uses. <code>multiple</code> still works in this beta and logs a
          development warning; it is marked deprecated in the types and is removed before 1.0.
        </p>
      </Callout>
      <Example file="ComboboxTags.tsx" css="combobox.css">
        <ComboboxTags />
      </Example>
      <p>
        <code>selectionMode="multiple"</code> on the Root turns the selection into a list of values
        (<code>string[]</code>, in pick order) shown as chips. The text is then only a search:
      </p>
      <ul>
        <li>
          <strong>A pick toggles</strong> the option (a selected option is removed), clears the text
          and leaves the listbox open for the next pick. The listbox is{" "}
          <code>aria-multiselectable</code> and every option keeps its <code>aria-selected</code>. A
          rejection rolls back that one change (the chip and <code>data-selected</code>), never the
          text.
        </li>
        <li>
          <strong>With an async search, the commit waits for the results for &quot;&quot;.</strong>{" "}
          The cleared text is a new search, so the List renders for <code>""</code> while it stays
          open, showing the old results with <code>data-stale</code> until those for <code>""</code>{" "}
          load. React renders that update together with the pick&apos;s transition, so until then
          the Input keeps <code>data-pending</code> and a controlled <code>value</code> lags, also
          with no action. The chip and <code>data-selected</code> show at once (they are
          optimistic), so the user sees the pick. It costs one load of the full list, after which{" "}
          <code>""</code> is cached; preload it (start the search for <code>""</code> when the page
          renders) if the lag matters, for example a value-derived UI next to the field.
        </li>
        <li>
          <strong>The value follows the set rules</strong> of CheckboxGroup: each dispatch is one
          change, with <code>details.added</code> and <code>details.removed</code>; picks made while
          an earlier save runs stack, and only the changes whose action resolved are kept. Persist
          the diff, not <code>next</code>, which may contain a change that fails later.
        </li>
        <li>
          <strong>
            <code>Combobox.Chips</code>
          </strong>{" "}
          is a list of the optimistic values (a removed chip disappears at once and comes back if
          its save fails); you map them to <code>Combobox.Chip</code>s. A chip's <code>label</code>{" "}
          state is the text of the option the library last saw for its value. The library keeps no
          item list, so it has no text for a value whose option has not been rendered yet: a{" "}
          <code>defaultValue</code>, or a value your app sets from outside before the listbox showed
          that option. Its <code>label</code> is <code>undefined</code> until then, and the default
          content shows the raw value: <code>ts</code>, not TypeScript. If values are ids, render
          the chip text from your own names, as the example above and the code below do. It is the
          list of chips only, not the field box: put the Input next to it in your own element.
        </li>
        <li>
          <strong>Keys:</strong> Backspace in the empty input removes the last chip; the
          inline-start arrow (Left, Right in RTL) at the caret's start moves focus into the chips,
          where the arrows, Home and End move, Backspace or Delete remove, Escape goes back and a
          letter types into the input. The combobox keeps one Tab stop. Chips removed outside the
          listbox are announced (<code>"Japan removed"</code>, <code>announceRemoved</code> to
          localise).
        </li>
        <li>
          <strong>Forms:</strong> one hidden input per value (<code>formData.getAll(name)</code>
          ), nothing for an empty selection. <code>required</code> on the Input means "at least
          one": native <code>required</code> is rendered only while nothing is selected, and{" "}
          <code>aria-required</code> always. Unmatched text is cleared when focus leaves and by
          Enter in a closed listbox, so it never satisfies <code>required</code>. With{" "}
          <code>allowCustomValue</code>, Enter (prevented, the form does not submit) and focus
          leaving add the text as a value instead.
        </li>
        <li>
          <strong>
            A tag picker with <code>allowCustomValue</code> needs <code>autoHighlight</code>.
          </strong>{" "}
          Typing makes no option active, and Enter with no active option adds the typed text. So
          without <code>autoHighlight</code>, typing "ja" then Enter adds a "ja" tag instead of
          picking Java, and users create typo tags. The example above passes it: Enter picks the
          first match, and text that matches nothing is still added. To add text that does match an
          option as it is, press End (or Escape, which closes the listbox) before Enter: End clears
          the active option and nothing highlights it again until the next edit.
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
        The library never derives the text from <code>value</code>: it keeps the last text shown for
        each value (an option's label, a pick, or the text you passed), and without{" "}
        <code>allowCustomValue</code> focus leaving reverts edited text to it. With a controlled{" "}
        <code>inputValue</code>, rewriting the text on the switch is enough. A text that changes
        when the library did not just write it (no keystroke, pick, revert, Clear or form reset
        since the previous render) is read as the selection's new name, so the next blur keeps it:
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
        For the same reason, transform typed text in <code>onInputValueChange</code> (
        <code>{`(t) => setText(t.toUpperCase())`}</code>), not in an effect: a change made in a
        later render is taken as the selection's name. An empty text is never taken as a name. Set{" "}
        <code>value</code> and <code>inputValue</code> in the same update (both urgent, or both in
        one transition): a text that commits before its value, as with{" "}
        <code>{`startTransition(() => setValue("cai")); setText("Cairo")`}</code>, renames the old
        selection. The same holds for any text you write from outside: filling the input with "par"
        while Dubai is selected makes "par" Dubai's name, and the next blur keeps it. Set{" "}
        <code>value</code> to <code>null</code> with it when the text is a search.
      </p>
      <p>
        Remount the Root with a <code>key</code> on the locale where the old name is not yours to
        rewrite: <code>defaultInputValue</code> (read once, at mount), the default content of the
        chips in multiple mode (their <code>label</code> is the last text an option showed, the old
        language until the listbox shows that option again), and the default content of{" "}
        <code>MultiSelect.Value</code> for the same reason. Chips and <code>MultiSelect.Value</code>{" "}
        that render your own names need no <code>key</code>.
      </p>
      <CodeBlock>{`<Combobox.Root
  key={locale}
  defaultValue={trip.city}
  defaultInputValue={cityName(trip.city, locale)}
  valueChangeAction={saveCity}
>`}</CodeBlock>
      <p>
        A remount also resets the uncontrolled value to <code>defaultValue</code>, so pass the saved
        selection there. Options that show the new names refresh the stored text as they mount (or
        when an option's <code>label</code> changes): the old text left in the input is then not
        taken as typed, and focus leaving replaces it with the new label, also with{" "}
        <code>allowCustomValue</code>.
      </p>

      <h4 id="surroundings-hide">When what is around it hides</h4>
      <p>
        Focus in the input holds the listbox open, so it does not come back with its surroundings.
        When the Dialog, Drawer or Popover it is in closes (<code>keepMounted</code> or not), an
        Accordion or Collapsible panel around it closes, a tab switches away, a{" "}
        <code>&lt;Suspense&gt;</code> fallback is shown again over it or an{" "}
        <code>&lt;Activity&gt;</code> hides it, an open listbox closes: its Root gets{" "}
        <code>onOpenChange(false, {'{ reason: "dismiss" }'})</code> once, and the listbox is still
        closed when they come back. A controlled Root whose parent keeps <code>open</code> refuses
        the close and is shown again with them, without moving focus. The typed text is left alone:
        it reverts or commits only on a real <code>focusout</code>. See{" "}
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
              '`"multiple"`: the selection is a list of values shown as chips ([Multiple selection](#multiple)); `value`, `defaultValue`, `valueChangeAction`, `announce` and `children` take the multiple types below. Fixed at mount (development warns on a change). Renamed: this was the boolean `multiple`, which still works in this beta as a deprecated alias (`multiple` means `selectionMode="multiple"`; `selectionMode` wins when both are given) and logs a development warning; it is removed before 1.0.',
          },
          {
            name: "value",
            type: "V | null; readonly V[] in multiple mode",
            description:
              "Controlled selection. `null`: nothing selected. `undefined` means uncontrolled. In multiple mode: `V[]`, `[]` for nothing; the order is the chip order, duplicates are ignored. `V` is the item value type: a declared union you pass is kept, a literal is `string` ([Typed values](/concepts/action-props#typed-values)). With `allowCustomValue`, `V` must be `string`.",
          },
          {
            name: "defaultValue",
            type: "V | null; readonly V[] in multiple mode",
            default: "null",
            description:
              "Initial selection when uncontrolled; what a form reset returns to. In multiple mode: `V[]`, default `[]`.",
          },
          {
            name: "valueChangeAction",
            type: "ChangeAction<V | null, ComboboxValueChangeDetails>; in multiple mode ChangeAction<V[], ComboboxMultipleValueChangeDetails<V>>",
            description:
              "Runs in the Root's transition when the user accepts an option, commits free text, presses Clear, or the form resets. Awaited, with `data-pending` on the Input; the listbox is asked to close in the pick's own event, and with no `openChangeAction` it closes at once; with one (even a synchronous one) the close is a transition and waits for this action ([Accepting an option](#accepting)). A rejection, or a controlled parent that does not adopt the value, rolls the text and the selection back. Without it (uncontrolled), the value is written at once and nothing is pending. May be a Server Function. A `setState` after your own `await` needs `startTransition`. In multiple mode: `ChangeAction<V[], ComboboxMultipleValueChangeDetails<V>>`, called for every change (a pick, a removed chip, Clear, free text, a reset); the listbox does not close; a rejection undoes that change only. " +
              ACTION_WAITS,
          },
          {
            name: "inputValue",
            type: "string",
            description:
              'Controlled text. `undefined` means uncontrolled. Single selection: a change you make on your own (not in answer to `onInputValueChange`, and not to `""`) renames the selection, so focus leaving keeps it. Set `value` in the same update as the text: a text committed before its value renames the old selection ([Switching the language](#locale-switch)).',
          },
          {
            name: "defaultInputValue",
            type: "string",
            default: '""',
            description:
              "Initial text when uncontrolled, and the visible input's form-reset target. Single selection: pass the selected option's label together with `defaultValue`. In multiple mode the text is only a search (usually left empty).",
          },
          {
            name: "onInputValueChange",
            type: "UrgentChangeHandler<string, ComboboxInputValueChangeDetails>",
            description:
              "A [handler](/concepts/action-props#on-handler), not an action: called synchronously, outside any transition, on every change of the text (typing, and the library's own writes). Not awaited, never pending. Set your state in the body. May return a promise; a rejection or a throw goes to `reportError` ([the rule of every on* handler](/concepts/action-props#handlers)).",
          },
          {
            name: "open",
            type: "boolean",
            description:
              "Controlled open state. `undefined` means uncontrolled. Pass `onOpenChange` too (development warns).",
          },
          {
            name: "defaultOpen",
            type: "boolean",
            default: "false",
            description: "Initial open state; opens after hydration.",
          },
          {
            name: "openChangeAction",
            type: "ChangeAction<boolean, ComboboxOpenChangeDetails>",
            description:
              'Requests only: awaited for opens and for the closes a part asks for (an accepted option, the Trigger, Alt+ArrowUp; in multiple mode, a chip taking focus while an open is still on its way cancels it). Never called for a dismissal (`onOpenChange`). Runs in the Root\'s transition; may be a Server Function. `details.reason`: `"activate"` (typing, ArrowDown / ArrowUp / Alt+ArrowDown, the Trigger, a click on the input with `openOnClick`, an accepted option, Alt+ArrowUp, the cancel by a focused chip, a foreign `showPopover()`) or `"platform"` (found open on mount, which only script can cause; `event` is `undefined`). ' +
              ACTION_WAITS,
          },
          {
            name: "onOpenChange",
            type: "UrgentChangeHandler<boolean, ComboboxOpenChangeDetails>",
            description:
              'Facts only: the listbox was closed without the library closing it on request. Always `false`. `details.reason`: `"dismiss"` (Escape, focus leaving the input, a click outside, a Clear click while open, another popover or a dialog opening, script) or `"activate"` (a [foreign invoker](/concepts/browser-owned-state#foreign-invoker), whose press does not move focus out of the input, so the text is left as typed). A Trigger rendered as another element, pressed while open, is a light dismiss: `"dismiss"`. Called synchronously in the browser\'s closing `beforetoggle` event, while the listbox is still shown, outside any transition, and not awaited: nothing is pending and no view transition runs; do not call `flushSync` in it. In controlled mode set state directly here (`onOpenChange={setOpen}`), never in `startTransition` or after an `await`; a parent that keeps `open` gets the listbox shown again at once, with focus left where the dismissal put it. May return a promise (a Server Function); a rejection or a throw goes to `reportError`. On a controlled Root with no `openChangeAction`, also a part\'s close (a pick, the Trigger while open): the library performs it at once and calls this with `"activate"` ([nothing waits](/concepts/action-props#urgent-open)). Also when what is around it hides ([When what is around it hides](#surroundings-hide)): for a container the library closes, that call runs inside React\'s commit, where a `flushSync` makes React warn.',
          },
          {
            name: "allowCustomValue",
            type: "boolean",
            default: "false",
            description:
              "Free text is a value (Enter with no active option, focus leaving), dispatched with `details.custom: true`. Otherwise unmatched text reverts when focus leaves. In multiple mode: Enter (prevented, open or closed) and focus leaving add the text as a value (`added: [text]`) and clear it; without it unmatched text is cleared.",
          },
          {
            name: "autoHighlight",
            type: "boolean",
            default: "false",
            description:
              "Make the first enabled option active when the results for an open or an edit settle (APG automatic selection): typing then Enter picks the first match. Stale results are never highlighted, so an Enter before they settle commits the typed text (`allowCustomValue`) or does nothing.",
          },
          {
            name: "openOnClick",
            type: "boolean",
            default: "false",
            description: "Open on a click in the input (never on focus alone).",
          },
          {
            name: "loop",
            type: "boolean",
            default: "false",
            description: "ArrowDown / ArrowUp wrap from the last option to the first and back.",
          },
          {
            name: "announce",
            type: "(count: number, state: ComboboxRootState) => string | null; ComboboxMultipleRootState in multiple mode",
            default: '"No results" / "1 result" / "N results"',
            description:
              "The message `ariaNotify()` announces on the List when the results settle. Override for localisation; return `null` to announce nothing. Ignored where `ariaNotify` is missing.",
          },
          {
            name: "announceRemoved",
            type: "(labels: readonly string[], state: ComboboxMultipleRootState) => string | null",
            default: '"Japan removed" (the labels joined with ", ")',
            description:
              "Multiple mode only. The message `ariaNotify()` announces on the Input when chips are removed outside the listbox (Backspace, Delete, `ChipRemove`, Clear). A label is the Chip's `label`, else the option text the library saw, else the chip's text. Return `null` to announce nothing.",
          },
          {
            name: "name",
            type: "string",
            description:
              'Renders `<input type="hidden" name>` holding the optimistic value (`""` for `null`), the Root\'s only element. In multiple mode: one hidden input per value, in value order; none named while the selection is empty.',
          },
          {
            name: "form",
            type: "string",
            description: "The hidden input's `form` attribute.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Disables the Input, Trigger and Clear (and every `ChipRemove`); nothing dispatches for user interaction. A disabled Combobox (this prop or the Field's) is not submitted: the hidden input(s) are `disabled` too. A form reset still reaches it. A click on a disabled control runs no `onClick`, a `render` element's included ([unavailable parts](/concepts/render#unavailable)).",
          },
          {
            name: "readOnly",
            type: "boolean",
            default: "false",
            description:
              'The selection is shown, focusable and submitted, and cannot be changed, or the enclosing `Field.Root`\'s: the Input renders native `readonly` (its text stays selectable; no `aria-readonly` next to it), the popup never opens (the arrows, Alt+ArrowDown, a click on the Input and the Trigger request nothing; `aria-expanded` stays `"false"`), the Trigger, Clear and every `ChipRemove` are disabled, and nothing dispatches (`allowCustomValue` commits nothing). In multiple mode the chip keys still move focus and Backspace / Delete remove nothing. The hidden inputs are not disabled. When it turns on, an open listbox gets a close request (a controlled `open` parent decides) and edited text goes back to the text of the committed value (in multiple mode the search is cleared), reported to `onInputValueChange` with `"dismiss"`. Escape and Alt+ArrowUp still close a listbox a parent keeps open.',
          },
          {
            name: "children",
            type: "ReactNode | ((state: ComboboxRootState) => ReactNode); ComboboxMultipleRootState in multiple mode",
            description:
              "The parts, or a function of the Root's state (`ComboboxMultipleRootState` in multiple mode).",
          },
        ]}
      />
      <PartFacts
        state={
          '`ComboboxRootState` is `{ value, inputValue, query, stale, activeValue, open, pending, disabled, readOnly }`; `value` and `open` are optimistic; `inputValue` is the raw text; `query` is the deferred search, `""` while the text is the selection\'s unedited label ([below](#query)); `stale`: the results shown are for an older search; `pending` covers the value and the open transitions. `ComboboxMultipleRootState` is the same with `value: readonly string[]` (pick order).'
        }
        owned={
          "none: the Root renders no element (no `ref`, `className` or `style`), only the hidden input(s) when `name` is given."
        }
        note={
          "The props type is `ComboboxRootProps = ComboboxRootSingleProps | ComboboxRootMultipleProps`, discriminated on `selectionMode`; the props both share are `ComboboxRootBaseProps`. `Partial<ComboboxRootProps>` is not assignable to either member, so a wrapper that spreads one into `Combobox.Root` types it as `Partial<ComboboxRootSingleProps>` (or the multiple one) instead."
        }
      />
      <p>
        <code>ComboboxValueChangeDetails</code>: <code>{"{ reason, custom, valid, event }"}</code>.{" "}
        <code>valid</code> (see <a href="/components/field#details-valid">details.valid</a>): the
        Input's <code>required</code> for the next selection (a committed value always has text, a
        cleared one has none) and the Field's <code>validate</code>; other constraints on the Input
        (<code>pattern</code>, <code>minLength</code>) describe the typed text and are not part of
        it, and neither is an Option whose label is empty text. <code>reason</code> is{" "}
        <code>"activate"</code> (an accepted option: the <code>keydown</code> or <code>click</code>;
        free text: the <code>keydown</code> or <code>focusout</code>; Clear: the <code>click</code>)
        or <code>"platform"</code> (a form reset: the <code>reset</code> event).{" "}
        <code>ComboboxInputValueChangeDetails</code>: <code>{"{ reason, event }"}</code>, with{" "}
        <code>"activate"</code> for typing (the <code>input</code> event), an accepted label and
        Clear, <code>"dismiss"</code> for a revert (focus leaving with unmatched text, a rolled-back
        selection, Escape on edited text with the listbox closed: the <code>keydown</code>),{" "}
        <code>"platform"</code> for a reset or text found at mount (no event).{" "}
        <code>ComboboxOpenChangeDetails</code>: <code>{"{ reason, event }"}</code>; the reasons are
        listed with <code>openChangeAction</code> and <code>onOpenChange</code> above.
      </p>
      <p>
        <code>ComboboxMultipleValueChangeDetails</code> (in multiple mode):{" "}
        <code>{"{ reason, added, removed, custom, valid, event }"}</code> (<code>valid</code>:{" "}
        <code>required</code> means at least one value). <code>added</code> lists the values this
        dispatch added, in the order they join; <code>removed</code> the values it removed, in value
        order; <code>custom</code> is <code>true</code> for free text. <code>reason</code> is{" "}
        <code>"activate"</code> (a toggled option: the <code>keydown</code> or <code>click</code>; a
        removed chip: the <code>keydown</code> of Backspace or Delete, the <code>click</code> of{" "}
        <code>ChipRemove</code>; Clear; free text: the <code>keydown</code> or <code>focusout</code>
        ) or <code>"platform"</code> (a form reset, dispatched whole with the diff). In multiple
        mode the library writes the text on typing, a pick (<code>""</code>, <code>"activate"</code>
        ), Clear, focus leaving and Escape with the listbox closed (<code>""</code>,{" "}
        <code>"dismiss"</code>), a reset and at mount.
      </p>

      <h4>
        <code>Combobox.Label</code>
      </h4>
      <PropsTable
        rows={[...functionProps("ComboboxLabelState"), renderProp("label", "ComboboxLabelState")]}
      />
      <PartFacts
        state={
          "`ComboboxLabelState` is `{ disabled, readOnly, pending }`, the Root's; the Label renders them as `data-disabled`, `data-readonly` and `data-pending`."
        }
        owned={"`id`, `htmlFor`."}
        note={
          "A `<label for>` of the Input; its id also names the List (`aria-labelledby`), only while a Label is mounted. Inside a `Field.Root`, `Field.Label` takes that role instead."
        }
      />

      <h4>
        <code>Combobox.Input</code>
      </h4>
      <p>
        One per Root: the Input is the listbox's anchor, so a second <code>Combobox.Input</code> in
        the same Root is not supported (development warns). Use a Root per input.
      </p>
      <PropsTable
        rows={[
          {
            name: "required",
            type: "boolean",
            description:
              "Native: an empty text is `valueMissing`, with the browser's message. In multiple mode it means at least one value: native `required` only while nothing is selected (optimistic), `aria-required` always.",
          },
          ...stylingProps("ComboboxInputState"),
          renderProp("input", "ComboboxInputState"),
        ]}
      />
      <PartFacts
        state={
          "`ComboboxInputState` is `{ value, values, inputValue, open, pending, stale, empty, disabled, readOnly, invalid, required }`. `values` is the optimistic selection as a list (`[value]` or `[]` in single mode); in multiple mode, `value` is always `null`. `empty`: nothing is selected (`data-empty`). `invalid` is `true` while the enclosing `Field.Root` shows an error (`data-invalid`), `false` outside a Field; `required` is the Input's own or the Field's."
        }
        owned={
          '`id`, `type` (`"text"`, or `"search"` when a `render` element says so), `role`, `value`, `autoComplete` (`"off"`), `aria-autocomplete`, `aria-expanded`, `aria-controls` (token-merged; the List id only while the List is rendered), `aria-activedescendant`, `disabled`, `readOnly` (from the Root), `onChange`, `onKeyDown`, `onFocus`, `onBlur`, `onClick`, `onPointerDown`, `data-open`, `data-pending`, `data-empty`, `data-stale`, `data-disabled`, `data-readonly`. Inside a `Field.Root` also `required`, `aria-invalid`, `aria-describedby` (token-merged) and `data-invalid`. In multiple mode also `required` and `aria-required`.'
        }
        note={
          "`placeholder`, `name` (a second field with the raw text), `aria-describedby`, `onFocusCapture` (to react to focus) and other input props pass through. During a primary mouse or pen press while the listbox is open, the Input's `onPointerUp`, `onMouseUp` and `onDoubleClick` go to the Popup instead (the press is captured to it), and the Input gets pointer and mouse leave (then enter) events. A `render` element must stay an `<input>` of type text or search. `readOnly` is not accepted (a type error): it is the Root's, which also keeps the popup shut and disables the Trigger, Clear and `ChipRemove`."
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
              "Native `disabled`; the Root's `disabled` applies too. With a link or component `render`, `aria-disabled=\"true\"` instead. A click runs no `onClick`, a `render` element's included, and is cancelled; a `render` element's `disabled` disables the part too ([unavailable parts](/concepts/render#unavailable)).",
          },
          ...functionProps(
            "ComboboxTriggerState | ComboboxClearState",
            "Content, usually an icon; give the button an `aria-label` (development warns without a name).",
          ),
          renderProp("button", "ComboboxTriggerState | ComboboxClearState"),
        ]}
      />
      <PartFacts
        state={
          "`ComboboxTriggerState` is `{ open, pending, disabled, readOnly }`; `ComboboxClearState` is `{ value, values, inputValue, disabled, readOnly }` (`values` as on the Input). `disabled` includes the Root's `readOnly`: neither button has a job while the value cannot change."
        }
        owned={
          "`type` (on a `<button>`), `tabIndex` (`-1`: the input is the one Tab stop), `disabled`, `aria-disabled` (link or component `render`), `onClick`, `onPointerDown`, `onMouseDown`, `data-disabled`, `data-readonly`; the Trigger also `aria-expanded` (only when it is no invoker: a non-button `render`, or while `aria-disabled`), `aria-controls` (token-merged; the List id only while the List is rendered), `popovertarget` (written as an attribute after hydration, only on a `<button>`, while enabled or natively disabled; not while `aria-disabled`), `data-open`, `data-pending`. Owned and never written: `popoverTarget`, `popoverTargetAction`, `commandfor`, `command` (on the Trigger)."
        }
        note={
          "Both keep focus in the input when pressed and focus it when clicked. The Trigger toggles the listbox; on a `<button>` Trigger a click while it is open keeps it shown until `openChangeAction(false)` settles (a controlled parent that keeps `open` sees no flicker). A Trigger rendered as another element is light-dismissed before its click and warns in development ([Triggers of a popup](/concepts/browser-owned-state#popup-triggers)). Clear empties the text and dispatches `null` unless nothing is selected (in multiple mode: one change removing every value, announced); it is always rendered, so hide it with CSS (`:has(input:placeholder-shown)`) or its state. A click on Clear while the listbox is open closes it (light dismiss: the button is outside the popup)."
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
              "`false`: the children render only while open. `true`: they stay mounted in a hidden `<Activity>`; an action inside that rejects while it is hidden goes to `reportError`, not to an Error Boundary.",
          },
          {
            name: "transition",
            type: "ViewTransitionClass",
            description:
              "The class of the `<ViewTransition>` around the popup element; without it no boundary is rendered. A string animates this combobox's own opens and closes that the library dispatched and its own mount and unmount ([only as the top of what is inserted or removed](/concepts/transitions#mount-unmount)), in all engines; nothing else (not another combobox, not an unrelated transition, not content that changes inside). Results that change inside the open popup, value dispatches and keystrokes start no view transition with a string. A map with a class on `default` would cross-fade every results render, and typed characters can be lost then; never key a map on `fsui-combobox`, which every value dispatch carries. A controlled `open` you change in your own transition needs a map keyed on `fsui-combobox-open` / `fsui-combobox-close` plus `addTransitionType` ([recipe](/concepts/transitions#controlled)). A type map is React's: it names every combobox that has it and that a commit with its types reaches, and each plays the class; end it with `default: \"none\"` ([Type maps](/concepts/transitions#type-maps)). Dismissals animate with CSS only. Keep it static. A closed Popup renders its element one commit after its mount, before paint, so placing it starts no view transition and its `ref` is still empty in the mount effects of the component that renders it ([two-step mount](/concepts/transitions#closed-popups)).",
          },
          ...functionProps("ComboboxPopupState"),
          renderProp("div", "ComboboxPopupState"),
        ]}
      />
      <PartFacts
        state={"`ComboboxPopupState` is `{ open, stale, query }`; `open` is committed."}
        owned={
          '`id`, `popover` (`"auto"`), `tabIndex` (`-1`: never a Tab stop, even when it scrolls), `onPointerDown` and `onMouseDown` (a press anywhere in it keeps focus in the input), `data-stale`; no role.'
        }
        note={
          "Inline style `position-area: self-block-end span-self-inline-end; position-try-fallbacks: flip-block; min-width: anchor-size(width)` places it below the input (above when it does not fit), at least as wide; your `style` wins per property. A `render` element must stay a `<div>`."
        }
      />

      <h4>
        <code>Combobox.List</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "ComboboxListState",
            "Usually a function of `{ query }` returning the Options for it, under your own `<Suspense>` for an async search.",
          ),
          renderProp("div", "ComboboxListState"),
        ]}
      />
      <PartFacts
        state={"`ComboboxListState` is `{ query, stale, empty }`."}
        owned={
          '`id`, `role` (`"listbox"`), `tabIndex` (`-1`: never a Tab stop, even when it scrolls), `aria-labelledby` (token-merged with yours; only while a `Combobox.Label` is rendered, else the enclosing `Field.Label` while one is mounted), `aria-busy`, `data-stale`, `data-empty`; in multiple mode, `aria-multiselectable` (`"true"`).'
        }
        note={
          'Without a Label give the List an `aria-label` (development warns otherwise). `aria-busy="true"` is set while the results are stale or loading (a `Status` fallback inside it); `data-empty` when settled with no options.'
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
              "Required and unique within the Combobox; the option's id is derived from it, so it keeps its id across result sets. `V` is `string` unless you pass a type argument, which checks the value ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "label",
            type: "string",
            description:
              "The text written into the input when the option is accepted. Default: the option's trimmed text at that moment. Also the selection's stored name: a mounted option given a new `label` refreshes it (pass `label` when the text can change under a mounted option). Not used for matching.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "`aria-disabled`: shown, skipped by the arrow keys, never accepted. A click runs no `onClick`, a `render` element's included, and is cancelled; a `render` element's `disabled` disables the part too ([unavailable parts](/concepts/render#unavailable)).",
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
          "`ComboboxOptionState` is `{ value, selected, active, pending, disabled }`; `selected` is optimistic, `active` is virtual focus, `pending` is true on the option being saved (in multiple mode: being added or removed)."
        }
        owned={
          "`id` (derived from `value`), `role`, `aria-selected`, `aria-disabled`, `onClick`, `onPointerDown`, `onMouseDown`, `onPointerMove`, `data-selected`, `data-active`, `data-pending`, `data-disabled`."
        }
        note={"Never focused, no `tabindex`; hovering makes it active."}
      />

      <h4>
        <code>Combobox.Group</code>, <code>Combobox.GroupLabel</code>, <code>Combobox.Empty</code>,{" "}
        <code>Combobox.Status</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "{} (Empty: ComboboxListState)",
            "Content. Empty renders only when the List has no options, the results are not stale and none are loading.",
          ),
          {
            name: "render",
            type: "ReactElement | ((props, state) => ReactNode)",
            description:
              "Replace the default <div> (element form) or take over rendering (function form).",
          },
        ]}
      />
      <PartFacts
        state={"none (Empty: `ComboboxListState`)."}
        owned={
          'Group: `role` (`"group"`), `aria-labelledby` (while a GroupLabel is mounted); GroupLabel: `id`; Status: `role` (`"none"` inside the List, `"status"` in the Popup).'
        }
        note={
          '`Group` is named by the `GroupLabel` inside it. `Status` inside the List (as a Suspense fallback) marks the results as loading (the List is `aria-busy`); in the Popup it is a plain hint. `Empty` is a plain `<div>` that renders nothing unless the results are settled and empty, so "No results" never flashes during a search.'
        }
      />

      <h4>
        <code>Combobox.Chips</code> (in multiple mode)
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "ComboboxChipsState",
            "Usually a function of `{ value }` rendering one `Combobox.Chip` per value, keyed by the value; must not suspend.",
          ),
          renderProp("div", "ComboboxChipsState"),
        ]}
      />
      <PartFacts
        state={
          "`ComboboxChipsState` is `{ value, pending, empty, disabled, readOnly }`; `value` is the optimistic selection in pick order, `pending` the value action in flight, `empty` no chips (`data-empty`)."
        }
        owned={
          '`role` (`"list"`, absent while empty), `aria-labelledby` (the Label, token-merged; absent while empty), `onKeyDown` (the chip keys), `onPointerDown`, `onMouseDown`, `onClick` (a press keeps focus where it is; a click focuses the Input), `onFocus`, `onBlur` (a chip is inside the combobox: focus on it closes the listbox and keeps the text), `data-empty`, `data-pending`, `data-disabled`, `data-readonly`.'
        }
        note={
          "The list of chips, not the field box: render the Input next to it, in your own element. Under a Root not in multiple mode it warns in development and renders empty."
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
              "Required: a value of the selection (development warns otherwise). `V` is `string` unless you pass a type argument, which checks the value ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "label",
            type: "string",
            description:
              "The chip's text for the removal announcement. Default: the state's `label`, else the chip's trimmed text.",
          },
          ...functionProps(
            "ComboboxChipState",
            "Content, or a function of the chip's state; default `label ?? value`, so a value whose option has not been rendered yet shows as the raw value ([Multiple selection](#multiple)). Must not suspend.",
          ),
          renderProp("div", "ComboboxChipState"),
        ]}
      />
      <PartFacts
        state={
          "`ComboboxChipState` is `{ value, label, pending, disabled, readOnly }`. `label` is the text of the option with this value as the library last saw it (written at the pick), `undefined` if no option for it was ever rendered (a preselected value before the listbox first opens). `pending`: its addition is not committed yet."
        }
        owned={
          '`role` (`"listitem"`), `tabIndex` (`-1`), `data-pending`, `data-disabled`, `data-readonly`.'
        }
        note={
          'Focused by keys only, never a Tab stop. On a focused chip: the previous / next arrow (in the inline direction) moves, the next arrow past the last chip returns to the Input, Home / End go to the first / last chip, Backspace and Delete remove it (focus moves first to the next chip, else the previous, else the Input), Escape returns to the Input, a printable key types into the Input; Enter and Space do nothing. `aria-description` passes through for a hint such as "Press Backspace to remove".'
        }
      />

      <h4>
        <code>Combobox.ChipRemove</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps(
            "ComboboxChipRemoveState",
            "Content, usually an icon in an `aria-hidden` element (never read as part of the chip's text in the removal announcement, nor is any `aria-hidden` content); give the button an `aria-label` (development warns without a name).",
          ),
          renderProp("button", "ComboboxChipRemoveState"),
        ]}
      />
      <PartFacts
        state={
          "`ComboboxChipRemoveState` is `{ value, pending, disabled, readOnly }` (the Chip's value and pending; `disabled` includes the Root's `readOnly`)."
        }
        owned={
          "`type` (on a `<button>`), `tabIndex` (`-1`), `disabled` (the Root's `disabled` or `readOnly`), `aria-disabled` (link or component `render`), `onClick`, `onPointerDown`, `onMouseDown`, `data-pending`, `data-disabled`, `data-readonly`."
        }
        note={
          "Inside a `Combobox.Chip` (outside one it throws). A press keeps focus in the Input; the click removes the chip's value, announces it and focuses the Input. A press while the listbox is open closes it (light dismiss), as Clear's does."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-open`",
            "Input, Trigger",
            "Optimistic open state. The Input's `aria-expanded` follows the shown listbox instead; a `<button>` Trigger has no `aria-expanded` (the browser exposes its state).",
          ],
          [
            "`data-pending`",
            "Input",
            "A selection or an open is in flight (the Root's `pending`).",
          ],
          ["`data-pending`", "Trigger", "The open (or close) is in flight."],
          [
            "`data-pending`",
            "Option",
            "The option the in-flight selection is choosing (in multiple mode: being added or removed).",
          ],
          [
            "`data-pending`",
            "Chip, ChipRemove",
            "In multiple mode: the chip's addition is not committed yet (a removed chip is gone at once).",
          ],
          ["`data-pending`", "Chips", "In multiple mode: a value action is in flight."],
          [
            "`data-empty`",
            "Input",
            "Nothing is selected (optimistic `null`; in multiple mode, no values). A value is selected: `:not([data-empty])`.",
          ],
          ["`data-selected`", "Option", "This option is the optimistic selection."],
          ["`data-active`", "Option", "`aria-activedescendant` points here (keyboard or hover)."],
          [
            "`data-stale`",
            "Input, Popup, List",
            "The results shown are for an older text; the List also has `aria-busy`.",
          ],
          ["`data-empty`", "List", "Settled with no options."],
          ["`data-empty`", "Chips", "In multiple mode: nothing is selected."],
          ["`data-pending`", "Label", "The Root's `pending`."],
          [
            "`data-disabled`",
            "Label, Input, Trigger, Clear, Option, Chips, Chip, ChipRemove",
            "Disabled (the Trigger, Clear and ChipRemove also while read-only).",
          ],
          [
            "`data-readonly`",
            "Label, Input, Trigger, Clear, Chips, Chip, ChipRemove",
            "The Root's `readOnly` (or the Field's). On the Input `:read-only` matches too.",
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
            "Changes the text (urgent), clears the active option and opens the listbox.",
          ],
          [
            "ArrowDown / ArrowUp",
            "listbox closed",
            "Opens with the first / last enabled option active.",
          ],
          [
            "ArrowDown / ArrowUp",
            "listbox open",
            "Next / previous enabled option; stops at the ends (wraps with `loop`).",
          ],
          ["Alt+ArrowDown", "listbox closed", "Opens with no option active."],
          ["Alt+ArrowUp", "listbox open", "Accepts the active option, or closes."],
          [
            "Enter",
            "listbox open",
            "Accepts the active option; with none, commits free text (`allowCustomValue`) or does nothing.",
          ],
          [
            "Enter",
            "listbox closed",
            "Not handled (a form submits); commits changed free text first with `allowCustomValue`.",
          ],
          ["Escape", "listbox open", "The platform closes the listbox; focus and text stay."],
          [
            "Escape",
            "listbox opening (requested, not shown yet)",
            'As if it were shown: the coming open is cancelled (`openChangeAction(false)`, `"activate"`), the text stays, and the key is consumed, so an enclosing Dialog or Popover stays open.',
          ],
          [
            "Escape",
            "listbox closed, text edited",
            'Reverts the text to the committed value\'s text (the selection\'s label, the committed custom value with `allowCustomValue`, `""` with no selection; in multiple mode the search text is cleared and the chips stay), through `onInputValueChange` with `reason: "dismiss"`; no value is dispatched. The key is consumed: an enclosing Dialog or Popover stays open.',
          ],
          [
            "Escape",
            "listbox closed, text unchanged",
            "Not handled: reaches an enclosing Dialog or Popover.",
          ],
          [
            "Tab / Shift+Tab",
            "anywhere",
            "Focus moves on and the listbox closes; the text reverts or, with `allowCustomValue`, commits. Tab never accepts the active option.",
          ],
          [
            "Home / End / ArrowLeft / ArrowRight",
            "anywhere",
            "The input's caret; the active option is cleared (focus is back on the text).",
          ],
          [
            "Read-only",
            "anywhere",
            "Only Tab, the caret keys, (in multiple mode) the move into the chips, Escape and Alt+ArrowUp (which close a listbox a parent keeps open) work: nothing opens, commits or removes. Every other key is left to the browser (Enter submits a form).",
          ],
        ]}
      />
      <p>
        Disabled options are skipped. Keys during an IME composition belong to the composition. Ctrl
        and Meta combinations are left alone.
      </p>
      <p>
        In multiple mode, in the Input (the chip keys are with <a href="#props">Combobox.Chip</a>):
      </p>
      <Table
        head={["Key", "Where", "Behaviour"]}
        rows={[
          ["Enter", "listbox open, an option active", "Toggles it; the listbox stays open."],
          [
            "Enter",
            "listbox open, no option active",
            "Adds the text as a value with `allowCustomValue`; otherwise nothing.",
          ],
          [
            "Enter",
            "listbox opening (requested, not shown yet), text typed",
            "Nothing: prevented, the text is kept (you are about to pick). Right after Escape the closed rule below applies.",
          ],
          [
            "Enter",
            "listbox closed, text typed",
            "`allowCustomValue`: adds the text (prevented, the form does not submit). Otherwise clears the text, then a form submits.",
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
            "Moves focus to the last chip; the listbox closes, the text stays.",
          ],
        ]}
      />
      <p>
        Screen readers hear a toggled option through its <code>aria-selected</code> under{" "}
        <code>aria-activedescendant</code>; a chip removed outside the listbox is announced with{" "}
        <code>ariaNotify()</code> on the Input (<code>"Japan removed"</code>). The label is the
        Chip's <code>label</code>, else the option text the library saw, else the chip's text
        without its <code>ChipRemove</code> and without <code>aria-hidden</code> content. The
        announcement is optimistic: if the removal's save fails the chip comes back without a second
        announcement. Localise it with:
      </p>
      <CodeBlock>{`<Combobox.Root selectionMode="multiple" announceRemoved={(labels) => \`\${labels.join("、")}を削除しました\`}>`}</CodeBlock>

      <h4>Accessibility and announcements</h4>
      <ul>
        <li>
          The Input is <code>role="combobox"</code> with <code>aria-autocomplete="list"</code>,{" "}
          <code>aria-expanded</code>, <code>aria-controls</code> (the List, while it is rendered: a
          closed Combobox renders no List, so the Input and the Trigger carry no{" "}
          <code>aria-controls</code> then) and <code>aria-activedescendant</code> (the active
          option, never a stale id; removed while you edit the text). Name it with{" "}
          <code>Combobox.Label</code>, which names the listbox too.
        </li>
        <li>
          When results settle, the library announces their count with <code>ariaNotify()</code> on
          the List: by default the English <code>"No results"</code>, <code>"1 result"</code>,{" "}
          <code>"N results"</code>. Nothing is announced while results are stale or loading (a{" "}
          <code>Status</code> fallback showing in the List), or for an unchanged result set.
          Localise with one function:
        </li>
      </ul>
      <CodeBlock>{`<Combobox.Root announce={(n) => (n === 0 ? "該当なし" : \`\${n}件\`)}>`}</CodeBlock>

      <BehaviourSection
        id="transition-types"
        summary={
          'Every value dispatch: `fsui-combobox` and `fsui-combobox-select` (in multiple mode: `-select` when something is added, `fsui-combobox-deselect` when something is removed). Opens and closes: `fsui-combobox` plus `fsui-combobox-open` or `fsui-combobox-close`. A deferred results render carries no type: a string `transition` ignores it, and a map must end with `default: "none"`. These types are public API: key a `transition` map on them, and add them with `addTransitionType` for a controlled change ([Transitions](/concepts/transitions#controlled)). A string `transition` is keyed on an internal per-instance type instead, which this component\'s own dispatch adds.'
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "The selected value and the open state are optimistic (`data-empty` on the Input, `data-selected` on the Option). `data-pending` is on the Input while a selection or an open is in flight, on the Trigger while an open or close is, and on the Option being chosen. In multiple mode the chips render from the optimistic value: a removed chip disappears at once and returns if its save fails, an added chip has `data-pending` until it is committed. The typed text is urgent, not optimistic (a [fact](/concepts/action-props#fact), reported to `onInputValueChange`)."
        }
      >
        <h4 id="slow-open-change-action">
          A slow <code>openChangeAction</code>
        </h4>
        <p>
          Here every <code>openChangeAction</code> call takes 2 seconds, like a server call, and{" "}
          <code>onOpenChange</code> logs the dismissals. The Input's <code>aria-expanded</code>, and
          the state the browser exposes on the Trigger, follow the shown listbox:
        </p>
        <Example file="ComboboxSlowOpen.tsx" css="combobox.css">
          <ComboboxSlowOpen />
        </Example>
        <ul>
          <li>
            Open (type, ArrowDown or the Trigger): the Input and the Trigger get{" "}
            <code>data-open</code> and <code>data-pending</code> at once and stay collapsed; the
            listbox is shown and both are expanded when the action settles.
          </li>
          <li>
            Accept an option, or press the Trigger again: the listbox stays shown and both stay
            expanded until the close's action settles.
          </li>
          <li>
            Escape or a click outside: a fact. The listbox hides and both are collapsed at once;
            nothing is pending and the slow action is not called; <code>onOpenChange</code> is.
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
          "Results render from a deferred copy of the text (`useDeferredValue`), so an async search is `use(search(query))` inside a boundary in the List. The first load shows your fallback; after that every keystroke keeps the previous results on screen, marked `data-stale` and `aria-busy`, until the new ones are ready. Only the latest query is ever rendered. Option content must not suspend."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          'The listbox is a popover: a dismissal (Escape, a click outside, another popover or a dialog opening) is the browser\'s. Focus leaving the input is closed by the library at once, which it cannot hold either. Either way it is a fact: `onOpenChange(false)` with `reason: "dismiss"`, nothing pending.'
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          'A plain text field: typing works and the form posts the default selection (and the raw text, if the Input has a `name`). The listbox never opens before hydration. Text typed then is kept and reported once, with `reason: "platform"`.'
        }
      />

      <h3 id="forms">Forms</h3>
      <ul>
        <li>
          <code>name</code> on the Root posts the value through a hidden input (<code>""</code> for{" "}
          <code>null</code>); a <code>name</code> on the Input posts the raw text as well.{" "}
          <code>required</code> on the Input is native.
        </li>
        <li>
          In multiple mode: one hidden input per value, so the form posts what same-named checkboxes
          would (<code>formData.getAll(name)</code>, nothing for an empty selection).{" "}
          <code>required</code> means at least one value (see{" "}
          <a href="#multiple">Multiple selection</a>). A form reset replaces the whole selection
          with the reset target, even while saves are still running. Inside a{" "}
          <code>Field.Root</code>, <code>validate</code> gets the first value; read the others from{" "}
          <code>formData.getAll(name)</code>.
        </li>
        <li>
          A form reset (the Reset button, <code>form.reset()</code>, or React's automatic reset
          after a form action) dispatches <code>valueChangeAction</code> with{" "}
          <code>reason: "platform"</code> and writes the text: uncontrolled, back to the latest{" "}
          <code>defaultValue</code> / <code>defaultInputValue</code>; controlled, to the mount-time
          values.
        </li>
        <li>
          Text typed before hydration (and Firefox's form restoration) is kept and reported once
          through <code>onInputValueChange</code> with <code>reason: "platform"</code>.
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
        Put the scroll on the List (<code>[role="listbox"]</code>) or on the Popup. Both are{" "}
        <code>tabindex="-1"</code>: Tab from the input goes on to the next field and closes the
        listbox, though Chromium and Firefox make a scrolling element with no focusable content a
        Tab stop, and axe reports no <code>scrollable-region-focusable</code> for either. A
        scrolling element of your own inside the Popup (a wrapper around the List) is yours: give it{" "}
        <code>tabIndex={"{-1}"}</code> too, or Tab stops on it first (the listbox closes when focus
        then leaves it). The active option is scrolled into view either way.
      </p>
      <p>
        <code>transition</code> on the Popup animates the library's own opens and closes with a view
        transition in every engine (including the close of an accepted option, in the pick's own
        event). A string animates nothing else: a results change (a deferred render), a value
        dispatch and a keystroke start no view transition, so no typed character is lost to one (
        <a href="/concepts/transitions#input">Input during a view transition</a>).
      </p>
      <CodeBlock>{`<Combobox.Popup transition="pop">`}</CodeBlock>
      <p>
        A hand-written map must end with <code>default: "none"</code>, or every results render
        cross-fades, and must not be keyed on <code>fsui-combobox</code>, which every value dispatch
        carries.
      </p>
      <p>
        Types: every value dispatch adds <code>fsui-combobox</code> and{" "}
        <code>fsui-combobox-select</code>; opens and closes add <code>fsui-combobox-open</code> /{" "}
        <code>fsui-combobox-close</code>. In multiple mode, a value dispatch adds{" "}
        <code>fsui-combobox-select</code> when it adds a value and{" "}
        <code>fsui-combobox-deselect</code> when it removes one. Chips have no{" "}
        <code>transition</code> prop: to animate them, wrap each in your own{" "}
        <code>{"<ViewTransition>"}</code> and key on these types.
      </p>
      <p>
        Keep the CSS exit above next to <code>transition</code>: it animates the dismissals (focus
        leaving, Escape, a click outside). The library turns the popup&apos;s CSS transitions off
        for the moment of its own show and hide while a view transition runs, so you need no extra
        rule (
        <a href="/concepts/transitions#css-exit">A popup with a CSS exit and a view transition</a>).
      </p>

      <h3 id="recipes">Recipes</h3>
      <h4 id="command-palette">A command palette</h4>
      <p>
        A command palette is a Combobox inside a modal <a href="/components/dialog">Dialog</a>. Open
        the Dialog from your shortcut with a plain <code>setOpen(true)</code> (
        <a href="/concepts/action-props#urgent-open">Open your own controlled overlay urgently</a>
        ), and run the command from <code>valueChangeAction</code>.
      </p>
      <p>
        Leave the Combobox&apos;s own <code>open</code> uncontrolled, with no{" "}
        <code>openChangeAction</code>: the listbox then opens with the first keystroke even while a
        save elsewhere in the app is pending (
        <a href="/concepts/action-props#pending-actions-hold-transitions">
          Pending actions hold other transitions
        </a>
        ). A controlled <code>open</code>, or one with an <code>openChangeAction</code>, waits for
        that save.
      </p>
      <p>
        Picking a command closes the listbox at once, but what you do in{" "}
        <code>valueChangeAction</code> waits: a <code>setOpen(false)</code> in its synchronous part
        is a transition update, so the palette stays open until every action pending in the app has
        settled. In a test app with a 1.5 s save pending, Enter took about 1.3 s to close the
        palette.
      </p>
      <p>
        To close the palette at once, queue the close and the command with{" "}
        <code>queueMicrotask</code>. The microtask runs after the action&apos;s synchronous part has
        returned, outside its transition, so <code>setOpen(false)</code> there is an{" "}
        <a href="/concepts/action-props#urgent-update">urgent update</a>. In the same test app the
        palette closed within 20 ms (Chromium and Firefox). <code>toast()</code> leaves an
        action&apos;s transition the same way (<a href="/components/toast#how-it-works">Toast</a>).
        A <code>setTimeout</code> works too; the microtask runs before the next paint. What still
        waits:
      </p>
      <ul>
        <li>
          The Combobox&apos;s own commit, since it has a <code>valueChangeAction</code>: its value
          and <code>data-pending</code>. Nobody sees it, because the closed Dialog unmounts its
          content (unless its Popup has <code>keepMounted</code>).
        </li>
        <li>
          Every transition the command starts. A navigation is one in most routers: React Router 8
          hands the new route to React in <code>startTransition</code> unless the router has{" "}
          <code>{"useTransitions={false}"}</code>, wherever <code>navigate()</code> is called (
          <a href="/concepts/react-router#use-transitions">React Router</a>). The palette closes at
          once, but the new route renders only when the save has settled. Passing{" "}
          <code>{"useTransitions={false}"}</code> is the only way around it. It applies to every
          navigation in the app, and route content that suspends then shows its Suspense fallback.
        </li>
      </ul>
      <p>
        Nothing awaits the command, so it shows no pending state, and a rejection reaches no Error
        Boundary: catch it yourself. When the palette must show the result before it closes (an
        error message inside it), await the command in the action and close after it with{" "}
        <code>{"startTransition(() => setOpen(false))"}</code>. The palette then also waits for
        every other pending action.
      </p>
      <p>
        A click handler on an Option&apos;s <code>render</code> element is no substitute: Enter
        accepts the active option from the input&apos;s keydown, with no click on the option. A
        handler on the input would have to repeat the Combobox&apos;s rules for when Enter accepts.{" "}
        <code>valueChangeAction</code> is called for every accepted option, however it was picked.
      </p>
      <p>
        By default, leaving the palette with the keyboard takes up to three Escapes, because{" "}
        <a href="/concepts/browser-owned-state#one-escape">one Escape closes one layer</a> and the
        Combobox has two:
      </p>
      <ol>
        <li>With the listbox open, the browser closes the listbox. The text stays.</li>
        <li>
          With the listbox closed and the text edited, the Combobox puts the committed text back
          (the APG combobox pattern allows clearing it) and takes the key, so the Dialog stays open.
        </li>
        <li>With the text unchanged, the Escape reaches the Dialog, which closes.</li>
      </ol>
      <p>
        There is no prop to skip these steps. A palette that closes on the first Escape handles the
        key itself. <code>onKeyDown</code> is not in <code>Combobox.Input</code>&apos;s props type
        (the part installs its own), so put yours on the <code>render</code> element, where it runs
        before the library&apos;s. Call <code>preventDefault()</code>: the listbox, the text revert
        and the Dialog then all leave the key alone. Then close the controlled Dialog with an{" "}
        <a href="/concepts/action-props#urgent-update">urgent</a> <code>setOpen(false)</code>.
      </p>
      <p>
        This is a deliberate exception to one Escape per layer. It uses the documented{" "}
        <code>preventDefault()</code> contract (
        <a href="/concepts/browser-owned-state#one-escape">One Escape closes one layer</a>), and it
        fits a Dialog whose only content is the palette. The Combobox&apos;s own steps stay as the
        APG pattern describes them.
      </p>
      <CodeBlock>{`const [open, setOpen] = useState(false);

<Dialog.Root open={open} openChangeAction={setOpen} onOpenChange={setOpen}>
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
        The <code>isComposing</code> and <code>keyCode</code> checks leave an Escape that cancels an
        IME composition to the input method: in WebKit that Escape has <code>isComposing</code>{" "}
        false and <code>keyCode</code> 229. Without the handler the palette keeps the three steps
        above.
      </p>

      <h4 id="create-option">A "create new" option</h4>
      <p>
        Offer a last option that creates a record from the typed text, with a value of its own that
        no record has (<code>new:Zed</code>) and a text that differs from the name (
        <code>Create “Zed”</code>). In <code>valueChangeAction</code>, create the record, then set{" "}
        <code>value</code> to its id and <code>inputValue</code> to its name{" "}
        <strong>in the same update</strong>: both in one <code>startTransition</code> (or both
        urgent). The text you set is then the label of the new value: the Combobox does not roll it
        back although the value is not the one picked, it reverts to it when focus leaves after an
        edit, and <code>query</code> is <code>""</code> for it, so ArrowDown shows the full list.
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
        While the create runs, the input shows the option&apos;s text (&quot;Create “Zed”&quot;)
        with <code>data-pending</code>. Set the text with the value: a text set before the value
        commits (the value in a transition, the text urgently) names the old selection, and a new
        value set alone ends with an empty field, since the Combobox knows no text for it.{" "}
        <strong>The option&apos;s text must differ from the name.</strong> The Combobox sees your
        text only as a change of <code>inputValue</code>: with <code>label={"{query}"}</code> the
        pick already writes &quot;Zed&quot;, your <code>setText(&quot;Zed&quot;)</code> changes
        nothing, and the new value counts as set alone, so the field is emptied. Make sure the new
        record is in the results your List renders (<code>agents</code> above), so its Option
        carries the same name. In multiple mode, replace the picked <code>new:</code> value with the
        id in the array you set; the text is the search and was already cleared by the pick, and the
        chip takes the new Option&apos;s label once it renders (give <code>Combobox.Chip</code> a
        name from your data for a record no Option shows).
      </p>

      <h3 id="browser-notes">Browser notes</h3>
      <ul>
        <li>
          <strong>Right-to-left:</strong> the listbox lines up with the input's inline-start edge
          (the right edge in RTL) under a <code>dir="rtl"</code> page or container. The{" "}
          <code>self-*</code> <code>position-area</code> keywords follow the popup's own inherited
          direction, with no JavaScript; plain logical keywords would follow the root's only,
          because the listbox is in the top layer. Firefox misplaces a popover inside a direction
          island (<a href="https://github.com/uhyo/funstack-ui/issues/89">#89</a>; see{" "}
          <a href="/components/tooltip#browser-notes">Tooltip</a>). The Popup emits no{" "}
          <code>data-side</code>.
        </li>
        <li>
          Inside a Dialog or a Popover the listbox nests in the top layer: the first Escape closes
          the listbox, the next reverts edited text, the next the outer overlay; an outside click
          closes the stack. Inside a <code>Menu.Popup</code> a combobox is not supported (the menu's
          typeahead and focus handling compete with the input).
        </li>
        <li>
          Safari: a WebKit bug (302008) can hang a page that opens a popover with position fallbacks
          inside another popover. If a Combobox inside a Popover or Dialog misbehaves in Safari,
          turn the flip off: <code>{'style={{ positionTryFallbacks: "none" }}'}</code> on{" "}
          <code>Combobox.Popup</code>.
        </li>
        <li>
          Want the listbox as wide as an input-plus-buttons group? Give the group an{" "}
          <code>anchor-name</code> and make it the Popup&apos;s default anchor in your stylesheet (
          <code>.group .popup {"{ position-anchor: --group; }"}</code>), as the first example does.
          The inline <code>position-area</code> and <code>min-width: anchor-size(width)</code>{" "}
          follow the default anchor, so the listbox is placed under the group and is at least as
          wide. Give each group on a page its own name: with a shared one, every listbox anchors to
          the last group.
        </li>
      </ul>
    </DocPage>
  );
}
