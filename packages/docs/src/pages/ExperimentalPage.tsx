import { CodeBlock } from "../components/CodeBlock.js";
import { DocPage } from "../components/DocPage.js";
import { Table } from "../components/Tables.js";

export function ExperimentalPage() {
  return (
    <DocPage
      title="Experimental features"
      description="Platform features that are not in every engine yet are opt-in through experimental_* props on the part that uses them."
    >
      <p className="page-intro">
        FUNSTACK UI supports the latest stable Blink, WebKit and Gecko, with no fallbacks for older
        browsers. Features that have not shipped in all three yet are still used, but only when you
        ask for them.
      </p>

      <h3>
        <code>experimental_*</code> props
      </h3>
      <p>
        An <code>{"experimental_<feature>"}</code> prop turns on a platform feature inside an
        existing component. It sits on the part that uses the feature, and is off by default. When
        the feature reaches every engine, the prop is removed, and a type error shows you each place
        to update.
      </p>
      <p>
        The name after the prefix is camelCase, whatever the platform calls the feature. For
        example, the prop for the <code>focusgroup</code> attribute is{" "}
        <code>experimental_focusGroup</code>.
      </p>
      <p>These are the current props. The props table of each part describes what its prop does.</p>
      <Table
        head={["Prop", "Platform feature", "Native path today", "Documented on"]}
        rows={[
          [
            "`experimental_focusGroup`",
            "`focusgroup`",
            "Chromium 150+",
            "[Tabs.List](/components/tabs#props), [Toolbar.Root](/components/toolbar#props), [ToggleGroup.Root](/components/toggle-group#props), [Menu.Popup](/components/menu#props)",
          ],
          [
            "`experimental_interpolateSize`",
            "`interpolate-size`",
            "Chromium",
            "[Accordion.Root](/components/accordion#props), [Collapsible.Root](/components/collapsible#props)",
          ],
          [
            "`experimental_interestFor`",
            "`interestfor`",
            "Chromium",
            "[Tooltip.Trigger](/components/tooltip#props), [Tooltip skip-delay](/components/tooltip#skip-delay), [HoverCard.Trigger](/components/hover-card#props)",
          ],
          [
            "`experimental_hint`",
            '`popover="hint"`',
            "Chromium, Firefox (Safari 27.0 treats it as `manual`)",
            "[Tooltip.Popup](/components/tooltip#props), [HoverCard.Popup](/components/hover-card#props)",
          ],
          [
            "`experimental_closedBy`",
            "`closedby`",
            "Chromium, Firefox",
            "[Dialog.Popup](/components/dialog#props)",
          ],
        ]}
      />
      <CodeBlock>{`<Tabs.List experimental_focusGroup aria-label="Settings">...</Tabs.List>
<Accordion.Root experimental_interpolateSize>...</Accordion.Root>
<Tooltip.Trigger experimental_interestFor>Save</Tooltip.Trigger>
<Tooltip.Popup experimental_hint>Saves the document</Tooltip.Popup>
<Dialog.Popup lightDismiss experimental_closedBy>...</Dialog.Popup>`}</CodeBlock>

      <h3>
        <code>experimental_*</code> parts
      </h3>
      <p>
        A part that consists only of an experimental feature has the prefix in its own name. When
        the feature reaches every engine, the name loses the prefix, which again gives a type error
        at every use.
      </p>
      <Table
        head={["Part", "Platform feature", "Native path today", "Documented on"]}
        rows={[
          [
            "`Popover.experimental_InterestTrigger`",
            "`interestfor`",
            "Chromium (does nothing elsewhere: no JavaScript fallback)",
            "[Popover](/components/popover#other-openers)",
          ],
        ]}
      />
      <CodeBlock>{`<Popover.Root defaultOpen={false}>
  <Popover.experimental_InterestTrigger>Build #482</Popover.experimental_InterestTrigger>
  <Popover.Trigger>Details</Popover.Trigger> {/* every engine */}
  <Popover.Popup>...</Popover.Popup>
</Popover.Root>`}</CodeBlock>

      <h3>Rules</h3>
      <ul>
        <li>
          <strong>A flag never changes the markup between server and client.</strong> The library
          detects the feature after hydration, and only when the flag is on.
        </li>
        <li>
          <strong>The component keeps working without the feature.</strong> In an engine that lacks
          it, the JavaScript behaviour stays active. The exception is a part that is the feature
          itself, such as <code>Popover.experimental_InterestTrigger</code>. Its page says what to
          render next to it.
        </li>
        <li>
          <strong>There is no global switch.</strong> The decision about browser support belongs
          next to the markup that it affects.
        </li>
        <li>
          <strong>Each feature has its own prop</strong>, so that each can be removed on its own.
        </li>
      </ul>

      <h3 id="known-engine-bugs">Known engine bugs</h3>
      <p>
        A flag hands part of the behaviour to the engine, so the engine's bugs come with it. This
        table lists the bugs that the library cannot work around:
      </p>
      <Table
        head={["Prop", "Engine", "Bug", "Documented on"]}
        rows={[
          [
            "`experimental_interestFor`",
            "Chromium",
            "If the Root's `disabled` turns on and then off again while the link has interest, the link never opens the card again ([#273](https://github.com/uhyo/funstack-ui/issues/273)).",
            "[HoverCard Browser notes](/components/hover-card#browser-notes)",
          ],
          [
            "`experimental_interestFor`",
            "Chromium",
            "If the Root's `disabled` turns on and then off again while the trigger has interest, the trigger never shows the tooltip again ([#273](https://github.com/uhyo/funstack-ui/issues/273)).",
            "[Tooltip Browser notes](/components/tooltip#browser-notes)",
          ],
        ]}
      />

      <h3>
        <code>@funstack/ui/experimental</code>
      </h3>
      <p>
        A whole component that cannot exist without a flagged feature would ship from an{" "}
        <code>@funstack/ui/experimental</code> subpath. None does yet: every current component has a
        baseline that works in all engines.
      </p>
    </DocPage>
  );
}
