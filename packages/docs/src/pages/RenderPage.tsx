import { CodeBlock } from "../components/CodeBlock.js";
import { DocPage } from "../components/DocPage.js";

export function RenderPage() {
  return (
    <DocPage
      title="Replacing the element: render"
      description="How the render prop replaces the element a FUNSTACK UI part renders: the element form, the function form, and how the part's props are merged into yours."
    >
      <p className="page-intro">
        Every <a href="/getting-started#part">part</a> that renders an element accepts{" "}
        <code>render</code>, which replaces that element. Use it when the default element is not the
        one you want, for example to use a button from your design system. You don't need it to
        style a part: see <a href="/getting-started">Getting started</a>.
      </p>

      <h3>Two forms</h3>
      <p>
        <code>render</code> has two forms. The element form replaces the default element and merges
        the library's props into yours. The function form hands you the props and the state, and you
        render the element yourself.
      </p>
      <CodeBlock>{`// Element form: a design-system button. It must accept \`ref\` and spread its props.
<Toggle render={<MyButton variant="ghost" />}>Bold</Toggle>

// Function form: full control.
<Toggle render={(props, state) => <button {...props}>{state.pressed ? "On" : "Off"}</button>} />`}</CodeBlock>
      <p>Two lines follow the props table of each part on the component pages:</p>
      <ul>
        <li>
          <strong>State</strong> is the object that function props and a <code>render</code>{" "}
          function receive.
        </li>
        <li>
          <strong>Owned</strong> lists the props that the part sets itself. A <code>render</code>{" "}
          element cannot override them.
        </li>
      </ul>
      <p>All other props pass through to the element.</p>
      <h4 id="owned-props">Owned props are not in the props type</h4>
      <p>
        A prop that the part owns is left out of its props type, so passing it is a type error.
        Examples are <code>role</code>, <code>type</code>, the ARIA state that the part computes,
        and the event handlers that the part installs. TypeScript does not check hyphenated JSX
        attributes such as <code>aria-selected</code>, but the part's value wins at runtime anyway.
      </p>
      <p>There are three exceptions, which stay in the type:</p>
      <ul>
        <li>An ARIA id list that the part merges with yours, marked "merged with yours".</li>
        <li>A prop that the part only removes in one case and otherwise passes through.</li>
        <li>
          A prop that is owned only inside another component, such as the <code>id</code> of a
          control inside a <code>Field.Root</code>.
        </li>
      </ul>
      <p>
        To handle an event that the part owns, put your handler on the <code>render</code> element,
        where it runs before the part's own. You can also use <code>ref</code> with{" "}
        <code>addEventListener</code>.
      </p>

      <h3>Merge rules for the element form</h3>
      <ul>
        <li>
          <strong>
            <code>className</code> and <code>style</code> are combined.
          </strong>{" "}
          Class names are concatenated. Styles are merged, and the element's win.
        </li>
        <li>
          <strong>Event handlers all run</strong>, the element's before the part's. The exception is
          the click of an <a href="#unavailable">unavailable part</a>, which runs none.
        </li>
        <li>
          <strong>Attributes that the part computes always win</strong>: its <code>role</code>, ARIA
          state, ids and <code>data-*</code> state. The ARIA id lists <code>aria-describedby</code>,{" "}
          <code>aria-labelledby</code> and <code>aria-controls</code> are merged instead.
        </li>
        <li>
          <strong>For everything else, the element wins.</strong> <code>{'type="button"'}</code> is
          added when the element is a <code>{"<button>"}</code> or a component. It is left out for
          another HTML element, such as <code>{"<a>"}</code>.
        </li>
        <li>
          <strong>All refs are attached</strong>: the part's own, your <code>ref</code> and the
          element's. A component that passes a new ref callback on every render, such as the{" "}
          <code>Link</code> of React Router, also works. The part does not treat that as an unmount.
        </li>
        <li>
          <strong>
            <code>disabled</code> works from both sides.
          </strong>{" "}
          On a part with a <code>disabled</code> prop, a <code>disabled</code> on the element
          disables the part too. The element cannot enable a disabled part.
        </li>
      </ul>

      <h3 id="unavailable">A disabled part runs no click handler</h3>
      <p>
        A click on an unavailable part does nothing, as on a natively disabled button. A part is
        unavailable in two cases:
      </p>
      <ul>
        <li>
          It is disabled: through its own <code>disabled</code>, that of its Root or Field, or that
          of its <code>render</code> element.
        </li>
        <li>
          It ignores clicks because the promise of its action has not settled (
          <a href="/concepts/pending-and-optimistic#second-click">A second click while pending</a>).
        </li>
      </ul>
      <p>
        An unavailable part has native <code>disabled</code> or{" "}
        <code>{'aria-disabled="true"'}</code>. A button that has focus when it is disabled gets
        native <code>disabled</code> only after focus leaves it, because the browser would otherwise
        drop the focus. Style <code>[data-disabled]</code>, which matches in every case. For a
        click, this means:
      </p>
      <ul>
        <li>
          No <code>onClick</code> runs. This covers the handler of the <code>render</code> element,
          one that you pass to the part, the part's own action, and the handler of another part that
          is rendered as this one.
        </li>
        <li>
          The click is cancelled. A disabled link does not navigate, a submit button does not submit
          and an invoker command does not run.
        </li>
        <li>
          Other events are not affected. <code>onPointerDown</code>, <code>onKeyDown</code>, focus
          and hover handlers run as usual, because a focusable disabled control must still take
          focus and show a tooltip.
        </li>
      </ul>
      <CodeBlock>{`// \`open\` is not called while the item is disabled, for a pointer, Enter and Space alike.
<Menu.Item disabled={!canExport} render={<button onClick={open} />}>Export…</Menu.Item>

// The dialog does not open and \`track\` does not run while the Button is disabled.
<Dialog.Trigger render={<Button disabled focusableWhenDisabled render={<a onClick={track} />} />}>
  Edit
</Dialog.Trigger>`}</CodeBlock>
      <p>
        When one part renders another, as in <code>{"<Dialog.Trigger render={<Button />}>"}</code>,
        the element is unavailable when either part is. Put <code>disabled</code> on whichever you
        like.
      </p>
      <p>
        To see the click of a disabled part anyway, for example for analytics, use{" "}
        <code>onClickCapture</code> on the <code>render</code> element, or <code>ref</code> with{" "}
        <code>addEventListener</code>.
      </p>
      <p>
        The exceptions are the Trigger of a Tooltip or a HoverCard and a{" "}
        <code>Menu.ContextTrigger</code>. Their <code>disabled</code> turns off the popup and does
        not disable the element.
      </p>
    </DocPage>
  );
}
