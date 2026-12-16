import { STYLE_SHA256 } from "@funstack/ui/csp";
import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { DocPage } from "../components/DocPage.js";
import { PropsTable, Table } from "../components/Tables.js";
import { INLINE_STYLES_TEXT } from "./csp-inline-styles.js";

const menuHash = `'sha256-${STYLE_SHA256["@funstack/ui/menu-point"]}'`;
const tooltipHash = `'sha256-${STYLE_SHA256["@funstack/ui/tooltip-warm"]}'`;
const inlineHash = `'sha256-${STYLE_SHA256["@funstack/ui/inline-styles"]}'`;

export function ContentSecurityPolicyPage() {
  return (
    <DocPage
      title="Content Security Policy"
      description='What a strict style-src needs for FUNSTACK UI: the SHA-256 of the shipped stylesheets (STYLE_SHA256) or a nonce through CSPProvider, and for server-rendered inline styles either style-src-attr or CSPProvider inlineStyles="after-hydration"; and the nonce form React Router, TanStack Start, Next.js and FUNSTACK Static give React.'
    >
      <p className="page-intro">
        FUNSTACK UI ships no visual CSS, but it does use inline styles for placement and a few tiny
        functional stylesheets. Under a <code>style-src</code> that lists nonces or hashes instead
        of <code>'unsafe-inline'</code>, here is what each needs. Everything is exported from{" "}
        <code>@funstack/ui/csp</code> (and the root entry).
      </p>

      <h3>What the library puts in the page</h3>
      <Table
        head={["Mechanism", "Example", "Under a strict style-src"]}
        rows={[
          [
            "Inline `style` set on the client",
            "the point of a context menu, `position-area` after an update",
            "Allowed: React writes the `style` prop through the CSSOM, which CSP does not govern.",
          ],
          [
            "Inline `style` in server-rendered HTML",
            "`position-area` of an anchored popup, Tooltip's `interest-delay-*`",
            "Blocked without `style-src-attr 'unsafe-inline'` (as for every library that renders inline styles), and in practice for good: see below. Or switch them off with `inlineStyles=\"after-hydration\"`.",
          ],
          [
            "Hoisted `<style>` elements",
            "the stylesheets below",
            "Blocked unless the text matches a `'sha256-…'` source or the element carries your nonce.",
          ],
        ]}
      />

      <h3 id="server-rendered-inline-styles">Inline styles in server-rendered HTML</h3>
      <p>
        A policy without <code>style-src-attr 'unsafe-inline'</code> blocks every <code>style</code>{" "}
        attribute in the HTML: the browser reports one violation per attribute and applies none of
        its declarations. What it leaves in the DOM differs by engine:
      </p>
      <Table
        head={["", "Chromium", "Firefox"]}
        rows={[
          [
            '`getAttribute("style")` of a blocked attribute',
            "the attribute's text",
            '`""` (the attribute is kept, emptied)',
          ],
          [
            "Computed style",
            "none of the declarations applied",
            "none of the declarations applied",
          ],
          [
            "Hydration (development)",
            "silent",
            "React reports an attribute mismatch (“A tree hydrated but some attributes … didn't match”) listing every style entry of every such element, and patches nothing",
          ],
          ["After hydration", "nothing applied, ever, unless a value changes", "the same"],
        ]}
      />
      <p>
        React writes a style property through the CSSOM only when its value changes between two
        renders, so a blocked property whose value never changes (a popup's{" "}
        <code>position-area</code> for a fixed <code>side</code>, a hidden control's styles) is
        never applied, and one that does change (a slider's value) is applied from its first change
        on; only that property, not the rest of the attribute. Parts that first render on the client
        are not affected.
      </p>
      <p>
        When you count violations: WebKit also reports one <code>style-src-attr</code> violation for
        every <code>&lt;select&gt;</code> in such a page, one with no <code>style</code> attribute
        included. That one is the engine's, with or without FUNSTACK UI, and neither way below
        removes it.
      </p>
      <p>Two ways out:</p>
      <ul>
        <li>
          allow <code>style-src-attr 'unsafe-inline'</code> (inline styles cannot load anything; a
          common choice next to a nonce for <code>&lt;style&gt;</code> elements), or
        </li>
        <li>
          keep the attribute strict and render{" "}
          <a href="#inline-styles-after-hydration">
            <code>{'<CSPProvider inlineStyles="after-hydration">'}</code>
          </a>
          , which keeps every library <code>style</code> out of the server HTML.
        </li>
      </ul>
      <p>
        Without either, these parts lose their inline <code>style</code> wherever they are in your
        server-rendered HTML. A <code>style</code> prop of your own does not help: it ends up in the
        same blocked attribute.
      </p>
      <Table
        head={["Part", "Inline style", "Blocked"]}
        rows={[
          [
            "`Tooltip.Popup`, `HoverCard.Popup`, `Popover.Popup`, `Menu.Popup`, `NavigationMenu.Popup`, unless `side={null}`",
            "`position-area`, `position-try-fallbacks`",
            "The popup is not placed next to its trigger. With `side={null}` the part renders none, and the placement is your stylesheet's.",
          ],
          [
            "`Combobox.Popup`, `MultiSelect.Popup`",
            "`position-area`, `position-try-fallbacks`, `min-width: anchor-size(width)`",
            "The listbox is not placed under the input or trigger, nor as wide as it.",
          ],
          [
            "`Tooltip.Trigger`, `HoverCard.Trigger` with `experimental_interestFor`",
            "`interest-delay-start`, `interest-delay-end`",
            "A custom `delay` or `closeDelay` falls back to the browser's delays.",
          ],
          [
            "`Menu.ContextTrigger`",
            "`-webkit-touch-callout: none`",
            "On iOS a long-press on a link or image in the region shows the system's preview next to the menu.",
          ],
          [
            "`Tabs.Tab`, `Tabs.Indicator`",
            "`anchor-name`, `position-anchor`",
            "The Indicator is not anchored to the selected Tab.",
          ],
          [
            "`Slider.Root`, `Slider.Thumb`, `Slider.Track`",
            "`--slider-start`, `--slider-end`, `--slider-value-<i>`, `--slider-value`; `touch-action` (Thumb, Track)",
            "The range and thumbs use your CSS fallbacks until the value changes, and a touch drag may pan the page.",
          ],
          [
            "The native range input inside `Slider.Thumb`",
            "absolutely positioned over the Thumb, `opacity: 0`",
            "The native slider shows inside your Thumb.",
          ],
          [
            "`Progress.Root`, `Meter.Root`",
            "`--progress-value`; `--meter-value`, `--meter-low`, `--meter-high`, `--meter-optimum`",
            "The Indicator uses your CSS fallback until the value changes.",
          ],
          [
            "`OTPField.Root`, `OTPField.Input`, `OTPField.Slot`",
            "`position: relative` (Root); the Input over the Root with transparent text and caret; `pointer-events: none` (Slot)",
            "The Input shows as a plain text box next to the slots.",
          ],
          [
            "`NumberField.Input`'s hidden `<input type=\"number\">`, `MultiSelect.Trigger`'s validity `<select>` (with `required`)",
            "visually hidden (1 px, `opacity: 0`)",
            "The hidden control is visible.",
          ],
          [
            "`Drawer.Popup` with `swipeDismiss`",
            "`touch-action`",
            "A touch swipe along the drawer's axis may pan the page instead of dragging the drawer.",
          ],
          [
            "`Accordion.Root`, `Collapsible.Root` with `experimental_interpolateSize`",
            "`interpolate-size: allow-keywords`",
            "A panel's height no longer animates to and from `auto`.",
          ],
        ]}
      />

      <h3 id="inline-styles-after-hydration">
        No inline styles in the HTML: inlineStyles="after-hydration"
      </h3>
      <p>
        For a policy without <code>style-src-attr 'unsafe-inline'</code>, turn on one switch:
      </p>
      <CodeBlock>{`<CSPProvider nonce={nonce} inlineStyles="after-hydration">
  <App />
</CSPProvider>`}</CodeBlock>
      <p>
        <strong>
          No library part then renders a <code>style</code> attribute in server-rendered HTML, nor
          in the render that hydrates it.
        </strong>{" "}
        Right after a part has hydrated it renders once more and React applies its{" "}
        <code>style</code> through the CSSOM, which no policy governs. From then on the page is the
        default mode's page: nothing to block, nothing for Firefox to empty, nothing to mismatch,
        and no CSS of yours required.
      </p>
      <ul>
        <li>
          <strong>Per part.</strong> A part inside a Suspense boundary that hydrates late waits for
          its own hydration; a part that first renders on the client (a popup's content, a toast, a{" "}
          <code>createRoot</code> app) applies its style in its first commit.
        </li>
        <li>
          <strong>Your own style is withheld too</strong>: the <code>style</code> prop of a part and
          the <code>style</code> of a <code>render</code> element. The policy would block them in
          the HTML anyway; withheld, they arrive at hydration and keep winning over the library's
          entries. A function-form <code>render</code> receives <code>props.style</code> as{" "}
          <code>undefined</code> until then.
        </li>
        <li>
          <strong>Opt-in.</strong> A nonce alone does not turn it on: with{" "}
          <code>style-src-attr 'unsafe-inline'</code> there is nothing to gain, and the switch costs
          a second render per styled part and your own <code>style</code> before hydration.
        </li>
        <li>
          <strong>Fixed at mount.</strong> The provider keeps the <code>inlineStyles</code> of its
          first render; a later change is ignored with a development error. To switch, render a new
          provider (a different <code>key</code>), which remounts the tree below it. The nonce may
          change.
        </li>
        <li>
          <code>side={"{null}"}</code> keeps its meaning in both modes (your stylesheet owns
          placement). No part has an opt-out of its own: the switch is the only one.
        </li>
        <li>
          <code>Separator</code>, <code>NavigationMenu.Root</code> and{" "}
          <code>NavigationMenu.List</code> have no library style and read no context: a{" "}
          <code>style</code> you pass them is rendered as given.
        </li>
      </ul>

      <h4>Before hydration: the stand-in stylesheet</h4>
      <p>
        Between the first paint and hydration a hidden control would show, a JS-free popup could be
        opened unplaced, and an OTP field would show its input. So while a part withholds its style
        it names its constant styles in a <code>data-fsui-style</code> attribute, and the provider
        renders one stylesheet, <code>@funstack/ui/inline-styles</code>, that applies them:
      </p>
      <CodeBlock language="html">{`<!-- default mode -->
<input type="number" aria-hidden="true" tabindex="-1" style="position:absolute;width:1px;…">
<dialog popover="auto" style="position-area:bottom;position-try-fallbacks:flip-block, …">

<!-- inlineStyles="after-hydration": server HTML -->
<input type="number" aria-hidden="true" tabindex="-1" data-fsui-style="visually-hidden">
<dialog popover="auto" data-fsui-style="area-bottom flip">`}</CodeBlock>
      <ul>
        <li>
          The attribute is there exactly while the style is withheld; the render that applies the
          style removes it. The default mode never renders it.
        </li>
        <li>
          Every declaration is <code>!important</code>: it stands in for an inline style, which
          beats your stylesheet too. Your <code>style</code> override of the same property takes
          effect at hydration.
        </li>
        <li>
          The stylesheet's text is constant: its hash is the{" "}
          <code>"@funstack/ui/inline-styles"</code> entry of <code>STYLE_SHA256</code>, and with a
          nonce the provider puts the nonce on it. It is rendered whether or not the page uses a
          part with a recipe (about 3.5 kB in <code>&lt;head&gt;</code>), so the hash does not
          depend on the page. Blocked, it costs only the window before hydration.
        </li>
      </ul>
      <Table
        head={["Token", "Declarations", "Named by"]}
        rows={[
          [
            "`visually-hidden`",
            "`position: absolute`, a 1 px box, `margin: -1px`, `opacity: 0`, `overflow: hidden`, `clip-path: inset(50%)`, `pointer-events: none`, no padding or border",
            "NumberField's hidden `<input type=\"number\">`, `MultiSelect.Trigger`'s validity `<select>`",
          ],
          [
            "`cover`, `cover-vertical`",
            "over the Thumb, `opacity: 0`, `pointer-events: none`; vertical adds `writing-mode: vertical-lr; direction: rtl`",
            "the range input inside `Slider.Thumb`",
          ],
          [
            "`otp-root`, `otp-input`, `otp-slot`",
            "`position: relative`; the Input over the Root with transparent text and caret; `pointer-events: none`",
            "the OTPField parts",
          ],
          ["`no-callout`", "`-webkit-touch-callout: none`", "`Menu.ContextTrigger`"],
          ["`pan-x`, `pan-y`", "`touch-action`", "`Slider.Track`, `Slider.Thumb`"],
          [
            "`pan-x-zoom`, `pan-y-zoom`",
            "`touch-action: pan-x pinch-zoom` / `pan-y pinch-zoom`",
            "`Drawer.Popup` with `swipeDismiss`",
          ],
          [
            "`interpolate-size`",
            "`interpolate-size: allow-keywords`",
            "`Accordion.Root`, `Collapsible.Root` with `experimental_interpolateSize`",
          ],
          [
            "`area-<side>`, `area-<side>-start`, `area-<side>-end`",
            "the `position-area` of a `side` and `align`",
            "`Popover.Popup`, `Tooltip.Popup`, `HoverCard.Popup`, `Menu.Popup`, `NavigationMenu.Popup`",
          ],
          [
            "`flip`, `flip-inline`",
            "`position-try-fallbacks` (a submenu's: `flip-inline`)",
            "the same Popups",
          ],
          [
            "`listbox`",
            "`position-area: self-block-end span-self-inline-end`, `position-try-fallbacks: flip-block`, `min-width: anchor-size(width)`",
            "`Combobox.Popup`, `MultiSelect.Popup`",
          ],
        ]}
      />
      <details>
        <summary>The stand-in stylesheet</summary>
        <CodeBlock language="css">{INLINE_STYLES_TEXT}</CodeBlock>
      </details>

      <h4 id="values-before-hydration">Values: a rule per part, with a nonce</h4>
      <p>
        A value (a slider's percentage, a tab's anchor name) is in no constant stylesheet. With a{" "}
        <code>nonce</code> on the provider, a part that withholds values renders them as one rule of
        its own, keyed by an id it adds to <code>data-fsui-style</code>, in a nonce'd hoisted{" "}
        <code>&lt;style&gt;</code>:
      </p>
      <CodeBlock language="html">{`<head>
  <style nonce="…" data-precedence="fsui-values" data-href="fsui-v-_R_6_ fsui-v-_R_a_">
    [data-fsui-style~="_R_6_"]{--slider-start:0%!important;--slider-end:30%!important;--slider-value-0:30%!important}
    [data-fsui-style~="_R_a_"]{--progress-value:60%!important}
  </style>
</head>
<div class="slider" data-fsui-style="_R_6_">…</div>`}</CodeBlock>
      <ul>
        <li>
          The values are in the first paint, also inside a Suspense boundary that streams after the
          shell (React writes its rule next to the boundary and moves it into{" "}
          <code>&lt;head&gt;</code> before revealing it). Nothing suspends on it.
        </li>
        <li>
          React never removes a hoisted style, so the rules stay for the life of the document, one
          per server-rendered instance. They match nothing after hydration, because the part's id
          token is gone: a value that changes or disappears later is the inline style's alone.
        </li>
        <li>
          Only what the library builds goes into the rule (property names it spells, values it
          formats); your own <code>style</code> never does, it waits for hydration.
        </li>
        <li>
          Without a nonce there are no value rules: their text differs per page, so no hash could
          allow it. Under a hash-based policy (a static site) the values arrive at hydration.
        </li>
        <li>
          The client's <code>CSPProvider</code> needs the same nonce as the server's: without it (an
          empty or missing nonce in the browser) every value part logs a hydration attribute
          mismatch for its <code>data-fsui-style</code>. Hand the nonce to the client as{" "}
          <a href="/concepts/react-router#csp-nonce">A CSP nonce from middleware</a> does.
        </li>
      </ul>
      <Table
        head={["Part", "Values", "Before hydration, with a nonce", "Without one"]}
        rows={[
          [
            "`Slider.Root`, `Slider.Thumb`",
            "`--slider-start`, `--slider-end`, `--slider-value-<i>`, `--slider-value`",
            "applied",
            "your `var()` fallbacks",
          ],
          [
            "`Progress.Root`, `Meter.Root`",
            "`--progress-value`; `--meter-value`, `--meter-low`, `--meter-high`, `--meter-optimum`",
            "applied",
            "your `var()` fallbacks",
          ],
          [
            "`Tabs.Tab`, `Tabs.Indicator`",
            "`anchor-name`, `position-anchor`",
            "applied",
            "the Indicator is not anchored",
          ],
          [
            "`Tooltip.Trigger`, `HoverCard.Trigger` with `experimental_interestFor`",
            "`interest-delay-start`, `interest-delay-end`",
            "applied",
            "the browser's delays",
          ],
          ["any part", "your own `style`", "not applied", "not applied"],
        ]}
      />

      <h4 id="browser-only-parts">Under a hash-based policy: a browser-only boundary</h4>
      <p>
        If a value part must not be seen with its <code>var()</code> fallbacks on a page that has no
        nonce, render it only in the browser. React 19.3's <code>browser()</code>, read with{" "}
        <code>use()</code> in a client component, makes the server render the nearest Suspense
        boundary's fallback and leaves the content to the browser, which renders it with its inline
        style in its first commit:
      </p>
      <CodeBlock>{`"use client";
import { Suspense, use } from "react";
import { browser } from "react-dom";
import { Progress } from "@funstack/ui/progress";

function InBrowser({ children }: { children: React.ReactNode }) {
  use(browser("inline values under a hash-based CSP"));
  return children;
}

export function Upload({ value }: { value: number }) {
  return (
    <Suspense fallback={<div className="progress-placeholder" />}>
      <InBrowser>
        <Progress.Root value={value} aria-label="Upload" />
      </InBrowser>
    </Suspense>
  );
}`}</CodeBlock>
      <p>The costs, which is why the library does not do this itself:</p>
      <ul>
        <li>
          It needs a Suspense boundary: without one the server render fails. The boundary also
          catches anything else that suspends inside it.
        </li>
        <li>
          The part's markup leaves the server HTML: its label, its form value and any interaction
          that works before hydration. The server calls <code>onBrowserBailout</code>, not{" "}
          <code>onError</code>.
        </li>
        <li>
          The boundary is client-rendered, not hydrated: the fallback is swapped for the content.
        </li>
      </ul>

      <h3 id="shipped-stylesheets">The shipped stylesheets and their hashes</h3>
      <p>
        Each is a constant string rendered as a React hoisted <code>&lt;style&gt;</code> (one per
        page, deduplicated by its <code>href</code>), only by the part that needs it. Their base64
        SHA-256 is exported as <code>STYLE_SHA256</code>, keyed by <code>href</code>; a test
        recomputes it from the CSS, so it cannot drift from what the parts render.
      </p>
      <Table
        head={["href", "Rendered by", "When", "style-src source"]}
        rows={[
          [
            "`@funstack/ui/menu-point`",
            "`Menu.Popup`",
            "On the client, the first time a menu opens at a point (`Menu.ContextTrigger`) without `side={null}`",
            `\`${menuHash}\``,
          ],
          [
            "`@funstack/ui/tooltip-warm`",
            "`Tooltip.Trigger`",
            "With `experimental_interestFor` only, during server rendering too",
            `\`${tooltipHash}\``,
          ],
          [
            "`@funstack/ui/inline-styles`",
            '`CSPProvider` with `inlineStyles="after-hydration"`',
            "Always in that mode, during server rendering too",
            `\`${inlineHash}\``,
          ],
        ]}
      />
      <CodeBlock language="bash">{`# Inline styles allowed:
Content-Security-Policy: style-src 'self' ${menuHash} ${tooltipHash}; style-src-attr 'unsafe-inline'

# With <CSPProvider inlineStyles="after-hydration"> (no style attribute in the HTML):
Content-Security-Policy: style-src 'self' ${menuHash} ${tooltipHash} ${inlineHash}`}</CodeBlock>
      <CodeBlock>{`import { STYLE_SHA256 } from "@funstack/ui/csp";

const styleSources = Object.values(STYLE_SHA256).map((hash) => \`'sha256-\${hash}'\`);`}</CodeBlock>
      <p>
        Hashes need no code and suit static sites (FUNSTACK Static's output, a CDN): the values only
        change with a library release, so compute the header from <code>STYLE_SHA256</code> at build
        time rather than copying them.
      </p>

      <h3>Nonces: CSPProvider</h3>
      <p>
        With a per-response nonce, render <code>{"<CSPProvider nonce>"}</code> once around the app.
        Every part that renders a hoisted <code>&lt;style&gt;</code> puts the nonce on it. It is the
        library's only provider, and its prop is serialisable, so a Server Component layout that
        knows the nonce renders it directly.
      </p>
      <CodeBlock>{`import { CSPProvider } from "@funstack/ui/csp";

export function Layout({ nonce, children }: { nonce: string; children: React.ReactNode }) {
  return <CSPProvider nonce={nonce}>{children}</CSPProvider>;
}

// Server: pass the same value as React's style nonce.
renderToReadableStream(<App nonce={nonce} />, { nonce: { script: nonce, style: nonce } });`}</CodeBlock>
      <Callout kind="warning" title="Pass the same value as React's nonce.style">
        <p>
          During server rendering React (19.3) checks a hoisted <code>&lt;style&gt;</code> against
          the <code>nonce: {"{ style }"}</code> render option:
        </p>
        <ul>
          <li>Same value on the element and the option: written with the nonce.</li>
          <li>
            <strong>
              If you pass <code>nonce.style</code>, render <code>{"<CSPProvider>"}</code> with the
              same value; without it React drops the rule
            </strong>{" "}
            (the element has no nonce), and so does a different value.
          </li>
          <li>
            No <code>nonce</code> option, or the string form <code>nonce: "…"</code> (scripts only):
            the rule is written <strong>without</strong> a nonce, so a nonce policy blocks it in the
            browser.
          </li>
        </ul>
        <p>
          This matters for the stylesheets that render on the server (the tooltip rule, the stand-in
          and the value rules of <code>inlineStyles="after-hydration"</code>); the menu stylesheet
          is only ever inserted on the client.
        </p>
      </Callout>
      <PropsTable
        rows={[
          {
            name: "nonce",
            type: "string",
            description:
              'The nonce of your `style-src`, forwarded as the `nonce` of every library `<style>`. Use the value you pass as React\'s `nonce.style`. Under `inlineStyles="after-hydration"` it also enables the value rules.',
          },
          {
            name: "inlineStyles",
            type: '"always" | "after-hydration"',
            default: '"always"',
            description: (
              <>
                When library parts render their <code>style</code>. <code>"always"</code>: in every
                render, the server's included (a <code>style</code> attribute in the HTML).{" "}
                <code>"after-hydration"</code>: never in server-rendered HTML; React applies it
                through the CSSOM once the part has hydrated, and the provider renders the stand-in
                stylesheet meanwhile (<a href="#inline-styles-after-hydration">above</a>). For a
                policy without <code>style-src-attr 'unsafe-inline'</code>. Fixed at mount: a later
                change is ignored with a development error.
              </>
            ),
          },
          {
            name: "children",
            type: "ReactNode",
            description: "Your app.",
          },
        ]}
      />
      <p>
        The library does not read a <code>&lt;meta property="csp-nonce"&gt;</code> on its own: the
        server render needs the value in props anyway. <strong>Vite does read it</strong>: with Vite
        and a per-response nonce (React Router framework mode), render{" "}
        <code>{'<meta property="csp-nonce" nonce={nonce} />'}</code> in your{" "}
        <code>&lt;head&gt;</code> (TanStack Start renders a meta of its own:{" "}
        <a href="#tanstack-start">see below</a>). Vite puts that nonce on the{" "}
        <code>&lt;style&gt;</code> elements its development server injects and, in a production
        build, on the <code>&lt;link&gt;</code> elements it inserts to preload a dynamic{" "}
        <code>import()</code>, so it is needed in builds too.
      </p>
      <p>
        Vite reads the meta's <code>nonce</code> attribute, never its <code>content</code> (Vite
        8.4): its development client reads the element's <code>nonce</code> property once, when it
        loads, and the preload helper reads the property, then <code>getAttribute("nonce")</code>,
        on every dynamic <code>import()</code> that preloads. Both take the first{" "}
        <code>meta[property=csp-nonce]</code> in the document.
      </p>
      <p>
        <strong>The nonce must stay the document's for its whole life.</strong> The policy that
        allows it came with the document's response; a new nonce that reaches{" "}
        <code>CSPProvider</code> later (a loader that returns it and runs again on revalidation)
        puts on every new library <code>&lt;style&gt;</code> a nonce the page does not allow.
        Produce it once per document and do not revalidate the loader that returns it:{" "}
        <a href="/concepts/react-router#csp-nonce">A CSP nonce from middleware</a> shows the React
        Router setup.
      </p>

      <h4 id="framework-nonce">What your framework passes to React</h4>
      <p>
        The library's server-rendered <code>&lt;style&gt;</code> elements get a nonce only if React
        receives the object form, <code>{"nonce: { script, style }"}</code>. Your framework calls
        React's server renderer, so it decides which form React gets. Check it before you rely on
        the value rules or the stand-in stylesheet. Two signs that it passes a string or nothing:
      </p>
      <ul>
        <li>
          In the page source, a <code>{'<style data-precedence="fsui-…">'}</code> without a{" "}
          <code>nonce</code> attribute.
        </li>
        <li>
          On the server, React's development build logs "React encountered a style tag with{" "}
          <code>precedence</code> … it will only include a nonce attributes if you also provide the
          same style nonce value as a render option."
        </li>
      </ul>
      <Table
        head={["Framework", "What it passes as React's nonce", "What to do"]}
        rows={[
          [
            "React Router framework mode (7.18, 8.5)",
            "Nothing: the default `entry.server.tsx` of `@react-router/dev` passes no `nonce`.",
            "Reveal the entry (`npx react-router reveal entry.server`) and pass `nonce: { script: nonce, style: nonce }`: [A CSP nonce from middleware](/concepts/react-router#csp-nonce).",
          ],
          [
            "TanStack Start (1.170)",
            "A string: `renderRouterToStream` passes `router.options.ssr.nonce` as `nonce`, which React uses for scripts only.",
            "A custom server entry that renders with the object form ([below](#tanstack-start)).",
          ],
          [
            "Next.js App Router (16.4)",
            "A string: the nonce it reads from the request's `Content-Security-Policy` header (`script-src`, else `default-src`). There is no server entry to replace.",
            "Allow the stylesheets by hash: every `STYLE_SHA256` entry in `style-src`. Render `CSPProvider` without `nonce`: there are no value rules then, and the values arrive at hydration. With a `nonce`, the value rules would be written without it and blocked.",
          ],
          [
            "FUNSTACK Static (1.3)",
            "Nothing: the build pre-renders static HTML, and its dev server passes no nonce either.",
            "Hashes ([above](#shipped-stylesheets)). A static page has no per-response nonce.",
          ],
          [
            "Your own `renderToReadableStream` / `renderToPipeableStream`",
            "What you pass.",
            "`nonce: { script: nonce, style: nonce }`, as above.",
          ],
        ]}
      />

      <h4 id="tanstack-start">Worked example: TanStack Start</h4>
      <p>
        TanStack Start's default stream handler passes the string, so the library's{" "}
        <code>&lt;style&gt;</code> elements lose the nonce. Replace the handler in{" "}
        <code>src/server.ts</code>, the file Start uses as its server entry when it exists. The
        handler below is the default one with the object form, including its cleanup when the render
        fails (<code>router.serverSsr?.cleanup()</code>). Among other things, it leaves out:
      </p>
      <ul>
        <li>waiting for the whole page when the request comes from a bot;</li>
        <li>
          the <code>renderToPipeableStream</code> fallback for runtimes without web streams;
        </li>
        <li>tearing the renderer down when the request is aborted;</li>
        <li>
          the <code>onError</code> filter that ignores errors after an abort (React's default{" "}
          <code>onError</code> logs them instead).
        </li>
      </ul>
      <p>
        Compare it with <code>renderRouterToStream</code> in{" "}
        <code>@tanstack/react-router/ssr/server</code> before you use it in production.
      </p>
      <CodeBlock>{`// src/server.ts
import {
  createServerEntry,
  createStartHandler,
  defineHandlerCallback,
  StartServer,
} from "@tanstack/react-start/server";
import {
  createSsrStreamResponse,
  getSsrStatus,
  transformReadableStreamWithRouter,
} from "@tanstack/react-router/ssr/server";
import { renderToReadableStream } from "react-dom/server";
import { createElement } from "react";
import { buildCsp } from "./lib/csp"; // your policy, built around the nonce

const handler = defineHandlerCallback(async ({ request, router, responseHeaders }) => {
  const nonce = router.options.ssr?.nonce;
  if (nonce) responseHeaders.set("Content-Security-Policy", buildCsp(nonce));
  try {
    const stream = await renderToReadableStream(createElement(StartServer, { router }), {
      signal: request.signal,
      nonce: nonce ? { script: nonce, style: nonce } : undefined,
      progressiveChunkSize: Number.POSITIVE_INFINITY,
    });
    const body = transformReadableStreamWithRouter(router, stream, {
      rendererSafePoint: "script-close",
      signal: request.signal,
    });
    return createSsrStreamResponse(
      router,
      new Response(body, { status: getSsrStatus(router), headers: responseHeaders }),
    );
  } catch (error) {
    router.serverSsr?.cleanup();
    throw error;
  }
});

export default createServerEntry({ fetch: createStartHandler(handler) });`}</CodeBlock>
      <p>
        The nonce itself is the router's <code>ssr.nonce</code>. Create it on the server, once per
        request, where the router is created; the browser needs no code for it. When{" "}
        <code>ssr.nonce</code> is set, TanStack's <code>HeadContent</code> renders{" "}
        <code>{'<meta property="csp-nonce" content={nonce}>'}</code>, and Start's hydration sets the
        browser router's <code>options.ssr</code> from that meta's <code>content</code>. So{" "}
        <code>useRouter().options.ssr?.nonce</code> is the same value on both sides, and the
        client's <code>CSPProvider</code> gets the server's nonce:
      </p>
      <CodeBlock>{`// src/router.tsx
export function getRouter() {
  return createRouter({
    routeTree,
    // Server only (a fresh random value per request); hydration restores it in the browser.
    ssr: { nonce: typeof document === "undefined" ? createNonce() : undefined },
  });
}

// src/routes/__root.tsx, in the shell component
const nonce = useRouter().options.ssr?.nonce ?? "";
<CSPProvider nonce={nonce} inlineStyles="after-hydration">{children}</CSPProvider>`}</CodeBlock>
      <p>
        That meta is TanStack's, not the one Vite reads. Vite reads <code>nonce</code>, and this
        meta has only <code>content</code>, so the <code>&lt;style&gt;</code> and{" "}
        <code>&lt;link&gt;</code> elements Vite inserts carry no nonce. A second meta of your own,{" "}
        <code>{'<meta property="csp-nonce" nonce={nonce} />'}</code> before <code>HeadContent</code>
        , does not reliably help: Vite takes the first one, and in TanStack Start 1.170 yours is
        first in the server HTML but TanStack's is first after hydration. So let the policy allow
        what Vite inserts without the nonce. Link your stylesheets (
        <code>import css from "./styles.css?url"</code> in a route's <code>links</code>) and allow
        them with <code>style-src 'self'</code>. The JavaScript modules Vite preloads are admitted
        by <code>'strict-dynamic'</code> in <code>script-src</code>. This page's TanStack setup was
        checked with{" "}
        <code>{"script-src 'nonce-…' 'strict-dynamic'; style-src 'self' 'nonce-…'"}</code>, the{" "}
        <code>STYLE_SHA256</code> hashes and <code>style-src-attr 'none'</code>: no violation in
        Chromium or Firefox, in development or in a production build.
      </p>

      <h3>If a stylesheet is blocked</h3>
      <ul>
        <li>
          <strong>Menu point rules</strong>: a context menu still opens at the pointer, but it never
          flips at the viewport edges.
        </li>
        <li>
          <strong>Tooltip skip-delay rule</strong>: on Chromium's native path (
          <code>experimental_interestFor</code>) the next tooltip waits its <code>delay</code>{" "}
          instead of opening at once (the Trigger's <code>var(--fsui-tooltip-warm, 0)</code> falls
          back to <code>0</code>, not to the browser's own delay). The JS path does not use the
          stylesheet.
        </li>
        <li>
          <strong>Inline-style stand-in</strong> (<code>inlineStyles="after-hydration"</code>):
          until a part hydrates, its constant styles are missing (a hidden control shows, a JS-free
          popup opens unplaced); from hydration on nothing differs.
        </li>
      </ul>
    </DocPage>
  );
}
