import { Callout } from "../components/Callout.js";
import { CodeBlock } from "../components/CodeBlock.js";
import { Example } from "../components/Example.js";
import { DocPage } from "../components/DocPage.js";
import { Table } from "../components/Tables.js";
import { ScrollAreaNotes } from "../examples/ScrollAreaNotes.js";

export function ScrollAreaPage() {
  return (
    <DocPage
      title="Scroll areas"
      description="There is no ScrollArea part: a native scroller with scrollbar-width, scrollbar-color and scrollbar-gutter, edge fades from a scroll-driven animation, and a Tab stop for content with nothing focusable. A recipe, run in Chromium, Firefox and WebKit."
    >
      <p className="page-intro">
        FUNSTACK UI has no ScrollArea part. Other libraries hide the native scrollbar and draw their
        own, because styling a scrollbar once needed a different hack in each browser. Today,
        standard CSS properties do this in every browser.
      </p>
      <p>
        This page shows how to style a native scroll container, add fades at its edges, and make it
        work with the keyboard. It needs only CSS and HTML.
      </p>

      <Example file="ScrollAreaNotes.tsx" css="scroll-area.css">
        <ScrollAreaNotes />
      </Example>
      <p>
        This example is a Server Component without any library code. Scroll either list. A fade
        appears at an edge when there is more content beyond it.
      </p>

      <h3 id="scrollbar">The scrollbar</h3>
      <CodeBlock language="css">{`.scroll-area {
  overflow: auto;
  scrollbar-width: thin;                      /* auto | thin | none */
  scrollbar-color: var(--thumb) transparent;  /* thumb, then track */
  scrollbar-gutter: stable;                   /* space for the bar before the content overflows */
  overscroll-behavior: contain;               /* reaching an end does not scroll the page */
}
.scroll-area:hover,
.scroll-area:focus-visible { scrollbar-color: var(--thumb-strong) transparent; }`}</CodeBlock>
      <Table
        head={["Property", "Chrome", "Firefox", "Safari"]}
        rows={[
          ["`scrollbar-width`", "121", "64", "18.2"],
          ["`scrollbar-color`", "121", "64", "26.2"],
          ["`scrollbar-gutter`", "94", "97", "18.2"],
        ]}
      />
      <ul>
        <li>
          <strong>
            <code>scrollbar-gutter: stable</code>
          </strong>{" "}
          reserves the space of the scrollbar, so the content does not shift when it starts to
          overflow. It has no effect where scrollbars lie over the content, as on macOS by default
          and on phones.
        </li>
        <li>
          <strong>The settings of the user keep working</strong>, such as "always show scroll bars",
          the size of the scrollbar and forced colours.
        </li>
        <li>
          <strong>
            <code>thin</code> is the only size.
          </strong>{" "}
          The browser decides about the exact width and the shape of the thumb.
        </li>
      </ul>

      <h4 id="webkit-scrollbar">A rounded thumb in Chromium and desktop Safari</h4>
      <p>
        <code>::-webkit-scrollbar</code> gives the thumb rounded corners and an inset, in Chromium
        and in Safari on the desktop. Firefox does not have it. Chromium ignores it if{" "}
        <code>scrollbar-width</code> or <code>scrollbar-color</code> is set, so use one or the other
        in each browser:
      </p>
      <CodeBlock language="css">{`.scroll-area::-webkit-scrollbar { inline-size: 10px; block-size: 10px; }
.scroll-area::-webkit-scrollbar-thumb { border: 3px solid transparent; border-radius: 5px; background: var(--thumb) padding-box; }

/* Firefox, and any engine without the pseudo-elements. */
@supports not selector(::-webkit-scrollbar) {
  .scroll-area { scrollbar-width: thin; scrollbar-color: var(--thumb) transparent; }
}`}</CodeBlock>
      <p>
        This has two disadvantages. Forced colours and the user's scrollbar settings do not apply to
        such a thumb. On iOS, neither the thumb nor the standard properties have an effect, so the
        scrollbar keeps the look of the system. If you want <code>scrollbar-color</code> on iOS, use
        the standard properties everywhere.
      </p>

      <h3 id="edge-fades">Edge fades</h3>
      <p>
        A scroll-driven animation draws the fades, without a script. Each fade grows over the first
        or the last <code>2rem</code> of scrolling. If nothing overflows, there is no fade.
      </p>
      <CodeBlock language="css">{`@property --scroll-fade-start { syntax: "<length>"; inherits: false; initial-value: 0px; }
@property --scroll-fade-end   { syntax: "<length>"; inherits: false; initial-value: 0px; }

@supports (animation-timeline: scroll()) {
  .scroll-fade {
    mask-image: linear-gradient(to bottom,
      transparent, #000 var(--scroll-fade-start),
      #000 calc(100% - var(--scroll-fade-end)), transparent);
    /* The shorthand resets the timeline: the timeline and the ranges come after it. */
    animation: scroll-fade-start linear both, scroll-fade-end linear both;
    animation-timeline: scroll(self), scroll(self);
    animation-range: 0 2rem, calc(100% - 2rem) 100%;
  }
}
@keyframes scroll-fade-start { from { --scroll-fade-start: 0px; } to { --scroll-fade-start: 2rem; } }
@keyframes scroll-fade-end   { from { --scroll-fade-end: 2rem; } to { --scroll-fade-end: 0px; } }`}</CodeBlock>
      <Table
        head={["Feature", "Chrome", "Firefox", "Safari"]}
        rows={[
          ["Scroll-driven animations (`animation-timeline: scroll()`)", "115", "159", "26"],
          ["`@property`", "85", "128", "16.4"],
          ["`mask-image` (unprefixed)", "120", "53", "15.4"],
        ]}
      />
      <ul>
        <li>
          <strong>
            Keep the <code>@supports</code>.
          </strong>{" "}
          Without it, a browser that has no scroll-driven animations shows a permanent fade over the
          top of the content.
        </li>
        <li>
          <strong>The fades also cover the ends of a scrollbar</strong> that takes space. If this
          matters, wrap the scroll container, and draw the fades as overlays in the wrapper's
          background colour. Drive them with a named timeline: <code>scroll-timeline</code> on the
          scroll container and <code>timeline-scope</code> on the wrapper (Chrome 116, Firefox 159,
          Safari 26). We have not tested this variant.
        </li>
        <li>
          <strong>You need no rule for reduced motion</strong>, because a fade does not move.
        </li>
      </ul>

      <h3 id="keyboard">Keyboard access</h3>
      <p>
        A keyboard user scrolls a container by focusing something inside it. If it contains only
        text or images, Chrome and Firefox make the container itself a Tab stop.{" "}
        <strong>Safari does not</strong> (WebKit bug 277290), so the user cannot reach the content
        there. Make such a container focusable, and give it a role and a name:
      </p>
      <CodeBlock language="html">{`<!-- Only when the content has nothing focusable. -->
<div class="scroll-area" tabindex="0" role="region" aria-label="Release notes">…</div>`}</CodeBlock>
      <ul>
        <li>
          When it has the focus, the arrow keys, Page Up and Page Down scroll it in every browser.
        </li>
        <li>
          Do not put a focus ring <strong>on the container itself</strong> if it has the edge fades,
          because they also cover its outline. Draw the ring on a frame around it instead:
          <CodeBlock language="css">{`.scroll-area:focus-visible { outline: none; }
.scroll-frame:has(> .scroll-area:focus-visible) { outline: 2px solid var(--focus); outline-offset: 2px; }`}</CodeBlock>
        </li>
        <li>
          Do not do this if the content has links, buttons or fields. The browser scrolls to each of
          them when the user presses Tab, so the extra Tab stop is only in the way.
        </li>
        <li>
          <code>{'role="region"'}</code> with a name makes the container a landmark. For a minor
          part of the page, use <code>{'role="group"'}</code> instead.
        </li>
      </ul>

      <h3 id="why-no-part">Why there is no part</h3>
      <p>A native scrollbar cannot do two things:</p>
      <ul>
        <li>
          The shape of the thumb (corners, inset, exact width) cannot be styled in Firefox and on
          iOS.
        </li>
        <li>
          On a system whose scrollbars take space, they cannot lie over the content or hide until
          the user hovers.
        </li>
      </ul>
      <p>A scrollbar that a library draws has other disadvantages:</p>
      <ul>
        <li>
          The settings of the user no longer apply: "always show scroll bars", the size, and forced
          colours.
        </li>
        <li>
          The pointer target is small, and clicks and drags on it never work quite like the native
          ones.
        </li>
        <li>A script must run on every scroll and resize.</li>
        <li>Assistive technology gains nothing. Libraries hide the drawn scrollbar from it.</li>
      </ul>
      <p>
        There is also nothing asynchronous in a scrollbar, so this library has nothing to add. If
        you need a drawn scrollbar, use a library that is made for it.
      </p>

      <Callout title="Checked in three engines">
        <p>
          The stylesheet of the example above is tested in Chromium, Firefox and WebKit. The{" "}
          <code>::-webkit-scrollbar</code> variant and the overlay variant are not.
        </p>
      </Callout>
    </DocPage>
  );
}
