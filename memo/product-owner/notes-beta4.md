## What's Changed

These are the fixes from the sixth dogfooding run, a Vite SPA admin console that used all 34 components with react-router 8.

### Breaking Changes

**A string `transition` animates only its own instance** (#242). `transition="fade"` used to be React's `default` class, and in React 19.3 a mounted boundary with a `default` class turns every transition on the page into a view transition. A closed command palette could make every Toggle click, Slider step and Combobox keystroke start a page-wide view transition of about 300 ms, and clicks and keystrokes made during it were lost.

Now a string `c` renders `<ViewTransition default={{ [this instance's type]: c, default: "none" }} enter={c} exit={c}>`. Type maps are forwarded unchanged and behave exactly as before.

With a string, the following no longer animate:

1. **An update you make in your own transition**, such as a controlled `open`, with or without `addTransitionType`. Use a map keyed on the public type and add it in your transition:
   ```tsx
   <Dialog.Popup transition={{ "fsui-dialog-open": "fade", "fsui-dialog-close": "fade", default: "none" }} />
   // in your startTransition:
   addTransitionType("fsui-dialog-open");
   ```
   A part that mounts, unmounts or is revealed by your change still animates. An example is a `Tabs.Panel` with the default `keepMounted`.
2. **Content that changes inside a shown part in a transition of its own.** This covers a Dialog or Popover content swap, a Suspense reveal, Combobox results, a `useDeferredValue` render, and a control inside a panel. Wrap the content in your own `<ViewTransition>`.
3. **Other parts of the same kind:**
   - Accordion siblings no longer slide when another item opens. The recipe on the Accordion page restores it: an `"auto"` map on the Items and the string on the Panel.
   - A parent `Menu.Popup` no longer animates when its submenu opens.
   - An outer Tabs or Accordion no longer animates around a nested one.
4. **A `Button` whose content changes** for any reason other than the end of its own `action`. A Button now adds the type `fsui-button`.
5. **A rollback or a controlled snap-back.**

The `fsui-*` transition types listed on each component page are now public API.

### Fixes

- **`render={<Link />}` with react-router (and other React-18-style ref mergers) no longer crashes** (#243). `NavigationMenu.Link`, `HoverCard.Trigger`, `Popover.Trigger`, Button and most other parts with `render` threw on the first re-render, because such a `Link` calls refs with `null` on every render. It also produced false "a second … Trigger mounted" warnings. The merged ref now gives each internal ref one clean attach and one clean detach.
- **Dev warnings about JS-free mode** now say how to select library mode, for example `defaultOpen={false}` (#244).

### Documentation

- **Transitions page.** The rewritten page covers:
  - what a string, `"none"` and a map animate;
  - the public types per part;
  - the controlled-parent recipe;
  - which parts a commit reaches;
  - what really happens to input during a view transition: an animating element takes no pointer input, and you should never put `view-transition-name` on a region with controls;
  - an "Upgrading" section (#242).
- **Action props page.** New guidance (#244):
  - Local state set from an action is held while another action is pending, such as a row selection that a bulk action reads. Use `useOptimistic`.
  - A progress step after an `await` must be a plain `setState`, not `startTransition`.
- **Other recipes** (#244):
  - reserve space for `Field.Error`;
  - any library trigger works as a Tooltip's `render`;
  - a Radix note on `closeOnActivate`;
  - a command-palette recipe (Dialog plus Combobox) that closes on one Escape.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.3...0.1.0-beta.4
