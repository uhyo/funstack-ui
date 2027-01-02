import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { DocPage } from "../components/DocPage.js";
import { Table } from "../components/Tables.js";

export function DirectionLocalesPage() {
  return (
    <DocPage
      title="Direction and locales"
      description="Right-to-left pages, and number and date formatting in FUNSTACK UI: dir is the only direction switch (no DirectionProvider), which keys mirror, the engine differences, OTPField's ltr default, the locale prop per Root (no LocaleProvider) with SSR recipes, and the list of texts to translate in a localised app."
    >
      <p className="page-intro">
        FUNSTACK UI needs no provider for text direction or for the locale. Direction comes from the{" "}
        <code>dir</code> attribute of the page, as it does for the browser. The locale is a prop on
        the Root of each component that formats numbers or dates.
      </p>

      <h3 id="direction">Direction</h3>
      <p>
        <strong>
          <code>dir</code> is the only switch.
        </strong>{" "}
        Set it on <code>{"<html>"}</code>, on a container, or on a part itself, as in{" "}
        <code>{'<Tabs.List dir="rtl">'}</code>. Each component reads the computed CSS{" "}
        <code>direction</code> when the user presses a key or starts a gesture. Rendering does not
        depend on it, so it works the same in Server Components.
      </p>
      <CodeBlock>{`// <html lang="ar" dir="rtl"> in your document, then no setup:
<Tabs.Root defaultValue="a">
  <Tabs.List>…</Tabs.List> {/* ArrowLeft moves to the next tab */}
</Tabs.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>A provider is not needed.</strong> <code>dir</code> already drives the browser's
          layout, so the keys and the layout cannot disagree. With a provider, you would have to
          keep two values in step.
        </li>
        <li>
          <strong>A part of the page can have another direction</strong>, such as an Arabic quote in
          an English page. Each component reads its own element, so nothing else is needed.
        </li>
        <li>
          <strong>Popups follow the direction.</strong> <code>{'side="inline-start"'}</code> and{" "}
          <code>{'side="inline-end"'}</code>, and <code>{'align="start"'}</code> and{" "}
          <code>{'align="end"'}</code>, resolve against the popup's direction in CSS. The{" "}
          <code>side</code> of a Drawer works the same way.
        </li>
        <li>
          <strong>A locale never sets the direction.</strong> For example,{" "}
          <code>{'locale="ar"'}</code> on a NumberField changes its digits and separators, not its
          layout.
        </li>
      </ul>

      <h4 id="what-mirrors">What mirrors</h4>
      <p>
        <strong>Only ArrowLeft and ArrowRight in a horizontal orientation swap.</strong> The other
        keys, and every vertical orientation, do the same as in a left-to-right page.{" "}
        <code>writing-mode</code> is not read.
      </p>
      <Table
        head={["Component", "What follows direction", "Read from"]}
        rows={[
          [
            "[Tabs](/components/tabs)",
            "ArrowLeft / ArrowRight between tabs (horizontal list)",
            "the List",
          ],
          [
            "[ToggleGroup](/components/toggle-group), [Toolbar](/components/toolbar)",
            "ArrowLeft / ArrowRight between items (horizontal)",
            "the Root",
          ],
          [
            "[Menubar](/components/menubar)",
            "ArrowLeft / ArrowRight between Triggers, and from an item of an open menu to the next or previous menu",
            "the Menubar",
          ],
          ["[Calendar](/components/calendar)", "ArrowLeft / ArrowRight between days", "the Grid"],
          [
            "[Slider](/components/slider)",
            "ArrowLeft / ArrowRight follow the mirrored track (Right decreases); the value under the pointer",
            "the thumb's input; the Track",
          ],
          [
            "[Menu](/components/menu)",
            "the arrow that opens and closes a submenu (the inline-end one); the open key of a Trigger in a vertical Toolbar; which edge of a menu opened at a point sits at the pointer; the wheel hand-off of a horizontal scroller",
            "the popup or its parent popup; the Trigger; the scroller",
          ],
          [
            "[Combobox](/components/combobox) in multiple mode",
            "the inline-start arrow from the input to the chips, and arrows between chips",
            "the input; the chip",
          ],
          [
            "[Drawer](/components/drawer)",
            "which way an `inline-start` / `inline-end` drawer swipes closed",
            "the dialog",
          ],
          [
            "Tooltip, Popover, DatePicker, HoverCard, Menu, Select, Combobox, MultiSelect",
            "logical sides and alignment; `data-side` / `data-align` report where the popup is",
            "CSS anchor positioning",
          ],
          [
            "[RadioGroup](/components/radio-group)",
            "arrows between radios (native; not in Safari, below)",
            "the browser",
          ],
          [
            "[OTPField](/components/otp-field)",
            "nothing: the Root is `ltr` by default (below)",
            "–",
          ],
          ["Accordion, NumberField", "nothing: vertical keys only", "–"],
        ]}
      />

      <h4 id="engine-differences">Engine differences</h4>
      <ul>
        <li>
          <strong>RadioGroup in Safari does not swap the arrow keys.</strong> The keys of a radio
          group are the browser's own. In Safari, ArrowRight and ArrowDown always go to the next
          radio in document order, and do not wrap at the end. This is how every native radio group
          behaves there, so the library does not change it. See{" "}
          <a href="/components/radio-group#keyboard-and-aria">RadioGroup</a>.
        </li>
        <li>
          <strong>Firefox misplaces popups when the direction differs from the page's.</strong> This
          happens to a popup in, for example, an RTL block in an LTR page. The popup lands away from
          its trigger. Chromium and Safari place it correctly. The library has no workaround: see{" "}
          <a href="https://github.com/uhyo/funstack-ui/issues/89">#89</a> and Mozilla bug 2019601.
        </li>
      </ul>

      <h4 id="otp-field">OTPField is left to right</h4>
      <p>
        A one-time code is read from left to right in every locale. <code>OTPField.Root</code>{" "}
        therefore renders <code>{'dir="ltr"'}</code> unless you pass <code>dir</code>. In an RTL
        page, the first box is still the leftmost one, and ArrowLeft moves to the previous
        character. The label and the messages outside the Root follow the page. See{" "}
        <a href="/components/otp-field#right-to-left-pages">OTPField</a>.
      </p>

      <h3 id="locale">Locales</h3>
      <p>
        Components that format or parse numbers or dates take a <code>locale</code> prop on their
        Root. These are <a href="/components/number-field">NumberField</a>,{" "}
        <a href="/components/calendar">Calendar</a>, <a href="/components/date-field">DateField</a>,{" "}
        <a href="/components/date-picker">DatePicker</a>,{" "}
        <a href="/components/progress">Progress</a> and <a href="/components/meter">Meter</a>. The
        prop accepts what the <code>Intl</code> constructors accept: a language tag, or a list of
        tags in order of preference.
      </p>
      <ul>
        <li>
          <strong>The default is the runtime's locale</strong>, on the server and in the browser.
          This suits an app that renders only in the browser.
        </li>
        <li>
          <strong>Pass it when the page is server-rendered.</strong> The server's locale and the
          browser's can differ, and the text would then not match at hydration. A NumberField, a
          Calendar, a DateField or a DatePicker without <code>locale</code> warns in development
          when <code>{"<html lang>"}</code> names another language.
        </li>
        <li>
          <strong>
            <code>lang</code> does not set it.
          </strong>{" "}
          The library reads neither <code>lang</code> nor <code>navigator.language</code> for
          formatting.
        </li>
      </ul>

      <h4 id="why-no-locale-provider">Why there is no LocaleProvider</h4>
      <p>
        A provider would not reach every component. The Roots of Progress and Meter can render on
        the server, where they cannot read a context, so a provider would silently not apply to
        them. An app that is localised also already has a source for the locale: its i18n library.
      </p>

      <h4 id="from-an-i18n-library">Recipe: the locale from your i18n library</h4>
      <p>
        Wrap the Root once in a client component that reads the locale from your i18n library, and
        use the wrapper everywhere:
      </p>
      <CodeBlock>{`"use client";
import { NumberField } from "@funstack/ui/number-field";
import type { ComponentProps } from "react";
import { useLocale } from "./i18n"; // your i18n library's hook

export function NumberFieldRoot(props: ComponentProps<typeof NumberField.Root>) {
  const locale = useLocale();
  return <NumberField.Root locale={locale} {...props} />;
}`}</CodeBlock>

      <h4 id="from-a-server-component">Recipe: from a Server Component</h4>
      <p>
        <code>locale</code> is plain data, so a Server Component can pass it directly. Progress and
        Meter then format on the server, so nothing can differ at hydration:
      </p>
      <CodeBlock>{`import { Progress } from "@funstack/ui/progress";
import { getLocale } from "./i18n/server"; // however your server knows the request's locale

export async function UploadStatus({ done }: { done: number }) {
  const locale = await getLocale(); // for example "ar-EG" or ["de-CH", "de"]
  return (
    <Progress.Root value={done} locale={locale} aria-label="Upload">
      <Progress.Value />
      <Progress.Track><Progress.Indicator /></Progress.Track>
    </Progress.Root>
  );
}`}</CodeBlock>

      <h3 id="translate">Translate the whole app</h3>
      <p>
        Most of the text on the page is yours. The texts that are not yours come in three languages:
        that of the <code>locale</code> prop, that of the browser, and English.
      </p>

      <h4 id="follows-locale">
        What follows <code>locale</code>
      </h4>
      <p>These texts need only the prop:</p>
      <Table
        head={["Component", "What follows the prop"]}
        rows={[
          [
            "[NumberField](/components/number-field)",
            "the text in the input, how a typed number is read, and the number that is announced after a step",
          ],
          [
            "[Calendar](/components/calendar)",
            "the Heading, the weekdays, the names of the days, the first day of the week, and the range that is announced after the second pick",
          ],
          [
            "[DateField](/components/date-field), [DatePicker](/components/date-picker)",
            "the text in the input, how a typed date is read, the Format, the Value and the date that is announced; in a DatePicker also its calendar",
          ],
          [
            "[Progress](/components/progress), [Meter](/components/meter)",
            "the Value, and the same text for a screen reader",
          ],
        ]}
      />

      <h4 id="browser-messages">What is in the language of the browser</h4>
      <p>
        The browser writes the messages of its own rules, such as <code>required</code>,{" "}
        <code>min</code> and <code>type</code>. They do not follow <code>locale</code>, and neither
        does a limit that they name. The message for a text that is not a date is one of them. To
        translate them all, write one error component, and use it in every{" "}
        <a href="/components/field">Field</a>:
      </p>
      <CodeBlock>{`"use client";
import { Field } from "@funstack/ui/field";
import { useMessages } from "./i18n"; // your i18n library's hook

export function FieldError() {
  const t = useMessages();
  return (
    <Field.Error>
      {({ validity, messages }) => {
        if (validity.valueMissing) return t.required;
        if (validity.badInput) return t.unreadable; // for example, not a date
        if (validity.rangeUnderflow || validity.rangeOverflow) return t.outOfRange;
        return messages.join(" "); // from validate, from the server, or from another rule
      }}
    </Field.Error>
  );
}`}</CodeBlock>
      <ul>
        <li>
          <strong>Add a line for every other rule that you use</strong>, such as{" "}
          <code>typeMismatch</code>, <code>patternMismatch</code>, <code>stepMismatch</code> or{" "}
          <code>tooShort</code>.
        </li>
        <li>
          <strong>In one case, a screen reader still hears the browser's message</strong>: the user
          presses Enter in an invalid field, and the focus stays there. A message that the{" "}
          <a href="/components/field#custom-rules">
            <code>validate</code>
          </a>{" "}
          of the Field returns takes the place of the browser's there too.
        </li>
      </ul>

      <h4 id="built-in-strings">What is in English</h4>
      <p>These are all the default texts in English. Each has its own override:</p>
      <Table
        head={["Component", "Default", "Override"]}
        rows={[
          [
            "[Calendar](/components/calendar#props)",
            '`"Previous month"`, `"Next month"`',
            "`aria-label` on `Previous` / `Next`, also in a DatePicker",
          ],
          [
            "[Calendar](/components/calendar#ranges) with a range",
            '`"Start: Sunday, January 10, 2027. Choose the end date."`, announced after the first pick',
            "`announce` on the Root, which then also writes the text after the second pick",
          ],
          [
            "[DatePicker](/components/date-picker#props)",
            '`"Choose date"`, the first words of the button\'s name (the label follows); in a range also the text of the Calendar after the first pick',
            "`aria-label` on `DatePicker.Trigger`; `announce` on `DatePicker.Calendar`",
          ],
          [
            "[NumberField](/components/number-field#props)",
            '`"Increase"` / `"Decrease"`, the first word of the buttons\' names (the label follows: "Increase Quantity")',
            "`aria-label` on `Increment` / `Decrement`",
          ],
          [
            "[Combobox](/components/combobox#props)",
            '`"No results"`, `"1 result"`, `"N results"`; `"Japan removed"` in multiple mode',
            "`announce`, `announceRemoved` on the Root",
          ],
          [
            "[FileUpload](/components/file-upload#announcements)",
            '`"report.pdf added"`, `"big.mov was not added: larger than 10 MB"`, `"2 files uploaded, 1 not uploaded"`',
            "`announce` on the Root",
          ],
          [
            "[FileUpload](/components/file-upload#waiting), errors of the field",
            '`"Remove the files that were not uploaded, or try again."`, `"Wait until the files are uploaded."`',
            "a function in the `Field.Error`",
          ],
          [
            "[TagGroup](/components/tag-group#props)",
            '`"bug removed"`',
            "`announceRemoved` on the Root",
          ],
          [
            "[Toast](/components/toast#props)",
            '`"Notifications (F8)"`, the Viewport\'s name',
            "`aria-label` on `Toast.Viewport`",
          ],
        ]}
      />
      <p>
        Put the overrides in a wrapper of your own, together with the <code>locale</code>, and use
        the wrapper everywhere:
      </p>
      <CodeBlock>{`export function RangeCalendar() { // the popup of a DatePicker with a range
  const t = useMessages();
  return (
    <DatePicker.Calendar announce={({ start }) => t.chooseEnd(start)}>
      <Calendar.Previous aria-label={t.previousMonth}>‹</Calendar.Previous>
      <Calendar.Heading />
      <Calendar.Next aria-label={t.nextMonth}>›</Calendar.Next>
      <Calendar.Grid />
    </DatePicker.Calendar>
  );
}`}</CodeBlock>
      <p>
        Other buttons with only an icon, such as <code>Toast.Close</code> or{" "}
        <code>TagGroup.Remove</code>, have no default name. You write it, and a warning in
        development tells you if it is missing.
      </p>
      <Callout title="Not formatted by the library">
        <p>
          Two things are yours to format or compare, with <code>Intl</code> in your own function:
          the <code>aria-valuetext</code> of a Slider and the filtering of a Combobox.
        </p>
      </Callout>
    </DocPage>
  );
}
