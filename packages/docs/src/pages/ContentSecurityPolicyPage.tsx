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
        FUNSTACK UI ships no visual CSS, but it uses inline styles to place popups, and a few small
        stylesheets. A Content Security Policy with nonces or hashes instead of{" "}
        <code>'unsafe-inline'</code> can block both. This page shows what to allow. Everything on it
        is exported from <code>@funstack/ui/csp</code> and from the root entry.
      </p>

      <h3>What the library puts in the page</h3>
      <Table
        head={["Mechanism", "Example", "Under a strict style-src"]}
        rows={[
          [
            "Inline `style` set on the client",
            "the point of a context menu, `position-area` after an update",
            "Allowed. CSP does not apply to styles that a script sets.",
          ],
          [
            "Inline `style` in server-rendered HTML",
            "`position-area` of an anchored popup, Tooltip's `interest-delay-*`",
            "Blocked without `style-src-attr 'unsafe-inline'`, also after hydration (see below). You can switch these styles off with `inlineStyles=\"after-hydration\"`.",
          ],
          [
            "Hoisted `<style>` elements",
            "the stylesheets below",
            "Blocked, unless your policy has the hash of the stylesheet or the element has your nonce.",
          ],
        ]}
      />

      <h3 id="server-rendered-inline-styles">Inline styles in server-rendered HTML</h3>
      <p>
        A policy without <code>style-src-attr 'unsafe-inline'</code> blocks every <code>style</code>{" "}
        attribute in the HTML. The browser reports one violation for each attribute, and applies
        none of its declarations. The attribute itself differs between browsers:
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
            "React reports a mismatch (“A tree hydrated but some attributes … didn't match”), and changes nothing",
          ],
          ["After hydration", "nothing applied, ever, unless a value changes", "the same"],
        ]}
      />
      <p>
        Hydration does not repair this. React sets a style property only when its value changes
        between two renders. A property whose value never changes, such as the{" "}
        <code>position-area</code> of a popup, is therefore never applied. One that changes, such as
        the value of a slider, is applied from its first change on. A part that first renders on the
        client is not affected.
      </p>
      <p>
        If you count violations: WebKit also reports one for every <code>{"<select>"}</code> in such
        a page. This is not caused by FUNSTACK UI, and neither solution below removes it.
      </p>
      <p>There are two solutions:</p>
      <ul>
        <li>
          Allow <code>style-src-attr 'unsafe-inline'</code>. Inline styles cannot load anything, so
          many sites combine this with a nonce for <code>{"<style>"}</code> elements.
        </li>
        <li>
          Keep the attribute blocked, and render{" "}
          <a href="#inline-styles-after-hydration">
            <code>{'<CSPProvider inlineStyles="after-hydration">'}</code>
          </a>
          . No <code>style</code> of the library is then in the server HTML.
        </li>
      </ul>
      <p>
        Without either, these parts lose their inline <code>style</code> in server-rendered HTML.
        Your own <code>style</code> prop does not help, because it is in the same attribute.
      </p>
      <Table
        head={["Part", "Inline style", "Blocked"]}
        rows={[
          [
            "`Tooltip.Popup`, `HoverCard.Popup`, `Popover.Popup`, `Menu.Popup`, `NavigationMenu.Popup`, unless `side={null}`",
            "`position-area`, `position-try-fallbacks`",
            "The popup is not placed next to its trigger. With `side={null}`, your own CSS places it, so nothing is lost.",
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
          No part of the library then renders a <code>style</code> attribute in the server HTML.
        </strong>{" "}
        Right after a part has hydrated, it renders once more and sets its style, which no policy
        blocks. From then on, the page is the same as without the switch, and you need no CSS for
        this.
      </p>
      <ul>
        <li>
          <strong>Each part does this on its own.</strong> A part in a Suspense boundary that
          hydrates late waits for that. A part that first renders on the client has its style at
          once.
        </li>
        <li>
          <strong>
            Your own <code>style</code> waits too
          </strong>
          , on a part and on a <code>render</code> element. The policy would block it in the HTML
          anyway. A <code>render</code> function receives <code>props.style</code> as{" "}
          <code>undefined</code> until then.
        </li>
        <li>
          <strong>A nonce alone does not turn it on.</strong> The switch has a cost: a second render
          for each part with a style, and no <code>style</code> of yours before hydration. With{" "}
          <code>style-src-attr 'unsafe-inline'</code>, you do not need it.
        </li>
        <li>
          <strong>It is fixed at mount.</strong> A later change of <code>inlineStyles</code> is
          ignored, and logs an error in development. To switch, give the provider another{" "}
          <code>key</code>. The nonce may change.
        </li>
        <li>
          <strong>It applies to every part.</strong> You cannot turn it off for one.{" "}
          <code>{"side={null}"}</code> means the same as before.
        </li>
        <li>
          <strong>Three parts have no style of the library</strong>: <code>Separator</code>,{" "}
          <code>NavigationMenu.Root</code> and <code>NavigationMenu.List</code>. Your own{" "}
          <code>style</code> on them is rendered as usual.
        </li>
      </ul>

      <h4>Before hydration: the stand-in stylesheet</h4>
      <p>
        Without any style, a hidden control would be visible until hydration, and a popup would open
        in the wrong place. The provider therefore renders one stylesheet,{" "}
        <code>@funstack/ui/inline-styles</code>, that applies the constant styles until then. It
        matches a <code>data-fsui-style</code> attribute on the parts:
      </p>
      <CodeBlock language="html">{`<!-- default mode -->
<input type="number" aria-hidden="true" tabindex="-1" style="position:absolute;width:1px;…">
<dialog popover="auto" style="position-area:bottom;position-try-fallbacks:flip-block, …">

<!-- inlineStyles="after-hydration": server HTML -->
<input type="number" aria-hidden="true" tabindex="-1" data-fsui-style="visually-hidden">
<dialog popover="auto" data-fsui-style="area-bottom flip">`}</CodeBlock>
      <ul>
        <li>
          <strong>The attribute goes away</strong> when the part applies its own style.
        </li>
        <li>
          <strong>
            Every declaration is <code>!important</code>
          </strong>
          , because it replaces an inline style. Your own <code>style</code> for the same property
          takes effect at hydration.
        </li>
        <li>
          <strong>You must allow this stylesheet too</strong>, by its hash (
          <code>{'"@funstack/ui/inline-styles"'}</code> in <code>STYLE_SHA256</code>) or by the
          nonce of the provider. It is about 3.5 kB, and is the same on every page. If it is
          blocked, only the time before hydration is affected.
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
        A value, such as the percentage of a slider, differs from page to page, so it cannot be in
        that stylesheet. If the provider has a <code>nonce</code>, each part with such a value
        renders it in a small <code>{"<style>"}</code> of its own, with that nonce:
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
          <strong>The first paint has the values</strong>, also inside a Suspense boundary that
          streams later.
        </li>
        <li>
          <strong>The rules stay in the document</strong>, one for each part, because React never
          removes such a style. They match nothing after hydration.
        </li>
        <li>
          <strong>
            Your own <code>style</code> is not in these rules.
          </strong>{" "}
          It waits for hydration.
        </li>
        <li>
          <strong>Without a nonce, there are no such rules.</strong> Their text differs from page to
          page, so a hash cannot allow them. With a policy based on hashes, as on a static site, the
          values are applied at hydration.
        </li>
        <li>
          <strong>The browser needs the same nonce as the server.</strong> Otherwise React logs a
          hydration mismatch for <code>data-fsui-style</code>.{" "}
          <a href="/concepts/react-router#csp-nonce">A CSP nonce from middleware</a> shows how to
          pass the nonce to the client.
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
        On a page without a nonce, a slider or a progress bar shows your <code>var()</code>{" "}
        fallbacks until hydration. If this is not acceptable, render the part only in the browser.
        Read React 19.3's <code>browser()</code> with <code>use()</code> in a Client Component. The
        server then renders the fallback of the nearest Suspense boundary, and the browser renders
        the part with its style:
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
      <p>This has a cost, so the library does not do it for you:</p>
      <ul>
        <li>
          <strong>It needs a Suspense boundary.</strong> Without one, the server render fails. The
          boundary also catches anything else that suspends in it.
        </li>
        <li>
          <strong>The part is not in the server HTML</strong>, including its label and its form
          value. It does nothing before hydration. The server calls <code>onBrowserBailout</code>,
          not <code>onError</code>.
        </li>
        <li>
          <strong>The user sees the fallback first</strong>, and then the content.
        </li>
      </ul>

      <h3 id="shipped-stylesheets">The shipped stylesheets and their hashes</h3>
      <p>
        Each stylesheet is a constant string that React puts in <code>{"<head>"}</code> once per
        page, and only if a part needs it. <code>STYLE_SHA256</code> has the hash of each, by its{" "}
        <code>href</code>.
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
        Hashes suit static sites, because they need no code on the server. They change only with a
        release of the library. Build the header from <code>STYLE_SHA256</code> instead of copying
        the values.
      </p>

      <h3>Nonces: CSPProvider</h3>
      <p>
        With a nonce for each response, render <code>{"<CSPProvider nonce>"}</code> once around the
        app. Every stylesheet of the library then gets the nonce. A layout that is a Server
        Component can render the provider directly.
      </p>
      <CodeBlock>{`import { CSPProvider } from "@funstack/ui/csp";

export function Layout({ nonce, children }: { nonce: string; children: React.ReactNode }) {
  return <CSPProvider nonce={nonce}>{children}</CSPProvider>;
}

// Server: pass the same value as React's style nonce.
renderToReadableStream(<App nonce={nonce} />, { nonce: { script: nonce, style: nonce } });`}</CodeBlock>
      <Callout kind="warning" title="Pass the same value as React's nonce.style">
        <p>
          During server rendering, React checks the nonce of each such <code>{"<style>"}</code>{" "}
          against its <code>{"nonce: { style }"}</code> option:
        </p>
        <ul>
          <li>
            <strong>The same value in both places:</strong> React writes the stylesheet with the
            nonce.
          </li>
          <li>
            <strong>
              Only <code>nonce.style</code>, or a different value in the provider:
            </strong>{" "}
            React drops the stylesheet. So if you pass <code>nonce.style</code>, always render{" "}
            <code>{"<CSPProvider>"}</code> with the same value.
          </li>
          <li>
            <strong>
              No <code>nonce</code> option, or a string <code>{'nonce: "…"'}</code>, which is for
              scripts only:
            </strong>{" "}
            React writes the stylesheet <strong>without</strong> a nonce, so your policy blocks it.
          </li>
        </ul>
        <p>
          This concerns the stylesheets that render on the server: the tooltip rule, and the two of{" "}
          <code>{'inlineStyles="after-hydration"'}</code>. The menu stylesheet is only inserted on
          the client.
        </p>
      </Callout>
      <PropsTable
        rows={[
          {
            name: "nonce",
            type: "string",
            description:
              'The nonce of your `style-src`, for every `<style>` of the library. Use the value that you pass as React\'s `nonce.style`. With `inlineStyles="after-hydration"`, it also allows [the values](#values-before-hydration) before hydration.',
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
        The library does not read a <code>{'<meta property="csp-nonce">'}</code>, but{" "}
        <strong>Vite does</strong>. If you use Vite with a nonce for each response, render{" "}
        <code>{'<meta property="csp-nonce" nonce={nonce} />'}</code> in your <code>{"<head>"}</code>
        . Vite then puts the nonce on the <code>{"<style>"}</code> elements of its development
        server, and on the <code>{"<link>"}</code> elements that preload a dynamic{" "}
        <code>import()</code> in a build. (TanStack Start renders a meta of its own:{" "}
        <a href="#tanstack-start">see below</a>.)
      </p>
      <p>
        Vite reads the <code>nonce</code> attribute of that element, not its <code>content</code>{" "}
        (Vite 8.4). It uses the first <code>meta[property=csp-nonce]</code> in the document.
      </p>
      <p>
        <strong>Keep the same nonce for the whole life of the document</strong>, because the policy
        came with the document's response. If a loader returns a new nonce when it runs again, the
        browser blocks every stylesheet that is added after that.{" "}
        <a href="/concepts/react-router#csp-nonce">A CSP nonce from middleware</a> shows how to
        avoid this in React Router.
      </p>

      <h4 id="framework-nonce">What your framework passes to React</h4>
      <p>
        The stylesheets get a nonce during server rendering only if React receives the object form,{" "}
        <code>{"nonce: { script, style }"}</code>. Your framework calls React's server renderer, so
        it decides this. Two signs show that it passes a string or nothing:
      </p>
      <ul>
        <li>
          In the page source, a <code>{'<style data-precedence="fsui-…">'}</code> has no{" "}
          <code>nonce</code> attribute.
        </li>
        <li>
          On the server, the development build of React logs "React encountered a style tag with{" "}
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
            "A string: the nonce from the request's `Content-Security-Policy` header (`script-src`, or else `default-src`). You cannot replace the server entry.",
            "Allow the stylesheets by hash: every `STYLE_SHA256` entry in `style-src`. Render `CSPProvider` without a `nonce`. The values are then applied at hydration.",
          ],
          [
            "FUNSTACK Static (1.3)",
            "Nothing. The build renders static HTML.",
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
        The default stream handler of TanStack Start passes a string, so the stylesheets of the
        library lose the nonce. Replace the handler in <code>src/server.ts</code>, which Start uses
        as its server entry if it exists. The handler below is the default one with the object form.
        Among other things, it leaves out:
      </p>
      <ul>
        <li>waiting for the whole page when the request comes from a bot</li>
        <li>
          the <code>renderToPipeableStream</code> fallback for runtimes without web streams
        </li>
        <li>stopping the renderer when the request is aborted</li>
        <li>the filter that ignores errors after an abort</li>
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
        The nonce itself is the router's <code>ssr.nonce</code>. Create it on the server, once for
        each request, where you create the router. TanStack renders it into the page and restores it
        in the browser. So <code>useRouter().options.ssr?.nonce</code> is the same on both sides,
        and you can pass it to <code>CSPProvider</code>:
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
        TanStack's own <code>{'<meta property="csp-nonce">'}</code> has a <code>content</code> but
        no <code>nonce</code> attribute, so Vite finds no nonce in it. A second meta of your own
        does not reliably help, because Vite uses the first one, and the order changes at hydration
        (TanStack Start 1.170).
      </p>
      <p>
        Therefore, let the policy allow what Vite inserts without the nonce. Link your stylesheets (
        <code>{'import css from "./styles.css?url"'}</code> in a route's <code>links</code>) and
        allow them with <code>style-src 'self'</code>. Allow the modules that Vite preloads with{" "}
        <code>'strict-dynamic'</code> in <code>script-src</code>. A complete policy is{" "}
        <code>script-src 'nonce-…' 'strict-dynamic'; style-src 'self' 'nonce-…'</code> with the{" "}
        <code>STYLE_SHA256</code> hashes and <code>style-src-attr 'none'</code>.
      </p>

      <h3>If a stylesheet is blocked</h3>
      <ul>
        <li>
          <strong>Menu</strong>: a context menu still opens at the pointer, but it never flips at
          the edges of the window.
        </li>
        <li>
          <strong>Tooltip</strong>: with <code>experimental_interestFor</code> in Chromium, the next
          tooltip waits for its <code>delay</code> instead of opening at once.
        </li>
        <li>
          <strong>
            <code>{'inlineStyles="after-hydration"'}</code>
          </strong>
          : until a part hydrates, a hidden control is visible, and a popup opens in the wrong
          place. After that, nothing differs.
        </li>
      </ul>
    </DocPage>
  );
}
