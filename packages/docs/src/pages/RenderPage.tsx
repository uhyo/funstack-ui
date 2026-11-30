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
        <code>render</code>. Use it when the default element is not the one you want: a button from
        your design system, a link instead of a button. You don't need it to style a part; for that,
        see <a href="/getting-started">Getting started</a>.
      </p>

      <h3>Two forms</h3>
      <p>
        The element form replaces the default element and merges the library's props into it. The
        function form hands you the props and the state, and you render the element yourself.
      </p>
      <CodeBlock>{`// Element form: a design-system button. It must accept \`ref\` and spread its props.
<Toggle render={<MyButton variant="ghost" />}>Bold</Toggle>

// Function form: full control.
<Toggle render={(props, state) => <button {...props}>{state.pressed ? "On" : "Off"}</button>} />`}</CodeBlock>
      <p>
        On every component page, each part's props table is followed by two fixed lines:{" "}
        <strong>State</strong>, the object the function props and <code>render</code> receive, and{" "}
        <strong>Owned</strong>, the props the part sets itself, which a <code>render</code> element
        cannot override. Everything not listed passes through to the element.
      </p>
      <p>
        An owned key that is not one of the part&apos;s own props is also left out of its props
        type, in every mode, so passing it is a type error: the <code>role</code>, the ARIA state
        the part computes, <code>type</code>, a roving <code>tabIndex</code>, the invoker attributes
        of a Trigger, and every event handler the part passes to its element (in any mode).
        TypeScript checks a hyphenated attribute such as <code>aria-selected</code> only in an
        object typed as the props, not as a JSX attribute; at runtime the part&apos;s value wins
        either way. Three kinds of owned key stay in the type: the ARIA id lists the part merges
        with yours (marked &quot;token-merged&quot;), a key the part only removes in one case and
        otherwise passes through, and a key owned only inside another component (a control&apos;s{" "}
        <code>id</code> inside a <code>Field.Root</code>). For the raw event of a handler the part
        installs, put your handler on the <code>render</code> element (it runs first) or use{" "}
        <code>ref</code> with <code>addEventListener</code>.
      </p>

      <h3>Merge rules for the element form</h3>
      <ul>
        <li>
          <code>className</code> values are concatenated; <code>style</code> objects are merged (the
          element wins). Event handlers the part installs run after the element's own, with one
          exception: the click of an <a href="#unavailable">unavailable part</a> runs none.
        </li>
        <li>
          Attributes the part computes (its <code>role</code>, ARIA state, ids, <code>data-*</code>{" "}
          state) always win. ARIA id lists (<code>aria-describedby</code>,{" "}
          <code>aria-labelledby</code>, <code>aria-controls</code>) are merged instead.
        </li>
        <li>
          Everything else, the element wins. <code>type="button"</code> is added when the rendered
          element is a <code>&lt;button&gt;</code> or a component (which may render one), and left
          out for another HTML element such as <code>&lt;a&gt;</code>.
        </li>
        <li>
          Refs are all attached: the part's own, your <code>ref</code> and the element&apos;s. A
          router link that merges refs the React 18 way works too (react-router&apos;s{" "}
          <code>Link</code> builds a new ref callback on every render and calls the old one with{" "}
          <code>null</code>): the part treats that as the same element staying attached, not as an
          unmount and a new mount.
        </li>
        <li>
          On a part with a <code>disabled</code> prop, <code>disabled</code> is owned: the element
          cannot re-enable a disabled part, and a <code>disabled</code> on the element disables the
          part, as if you had set it on the part.
        </li>
      </ul>

      <h3 id="unavailable">A disabled part runs no click handler</h3>
      <p>
        A part is unavailable while it is disabled (its own <code>disabled</code>, its Root&apos;s
        or Field&apos;s, or its <code>render</code> element&apos;s), and while a part with{" "}
        <code>{'whilePending="ignore"'}</code> ignores clicks because its action is pending. It then
        renders native <code>disabled</code> or <code>aria-disabled=&quot;true&quot;</code>, and a
        click on it does nothing for anyone, as on a natively disabled button:
      </p>
      <ul>
        <li>
          No <code>onClick</code> runs: not the <code>render</code> element&apos;s, not one passed
          to the part, not the part&apos;s own action, and not the handler of another part composed
          with it.
        </li>
        <li>
          The click is cancelled, so a disabled link does not navigate, a submit button does not
          submit and an invoker command does not run.
        </li>
        <li>
          Only the click. <code>onPointerDown</code>, <code>onKeyDown</code>, focus and hover
          handlers run as usual: a focusable disabled control must still take focus, arrow keys and
          a tooltip.
        </li>
      </ul>
      <CodeBlock>{`// \`open\` is not called while the item is disabled, for a pointer, Enter and Space alike.
<Menu.Item disabled={!canExport} render={<button onClick={open} />}>Export…</Menu.Item>

// The dialog does not open and \`track\` does not run while the Button is disabled.
<Dialog.Trigger render={<Button disabled focusableWhenDisabled render={<a onClick={track} />} />}>
  Edit
</Dialog.Trigger>`}</CodeBlock>
      <p>
        When one part renders another (<code>{"<Dialog.Trigger render={<Button />}>"}</code>), the
        element is unavailable when either part is: put <code>disabled</code> on whichever you like.
        To see the click of a disabled part anyway (analytics, a hint about why it is disabled), use{" "}
        <code>onClickCapture</code> on the <code>render</code> element, or <code>ref</code> with{" "}
        <code>addEventListener</code>. Not affected: the Trigger of a disabled Tooltip or HoverCard
        and a disabled <code>Menu.ContextTrigger</code>, whose <code>disabled</code> turns the
        overlay off and leaves the element yours.
      </p>
    </DocPage>
  );
}
