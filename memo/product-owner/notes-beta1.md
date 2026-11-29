## What's Changed

This release fixes what dogfooding run 3 found: a fresh agent built a document editor on **Next.js 16 App Router** from the bundled skill alone (#226–#230).

### Breaking Changes

| Component | Change | Migration |
| --- | --- | --- |
| Slider | With several thumbs, `next` in `valueChangeAction` / `valueCommitAction` is a fresh `number[]` (new type `SliderActionValue<T>`), not `readonly number[]`, matching MultiSelect and Combobox. Before this, the action received the array the Slider was displaying. | None for most code: actions typed `(next: readonly number[])` or `(next: number[])` both compile. Don't rely on `next` being the same array as `state.values`. |

### Fixes

- **`render` from a Server Component under `next dev` (#226).** A part passed as another part's element `render`, for example `<Tooltip.Trigger render={<ToggleGroup.Item />}>`, could reach the library as a lazy wrapper. The library then silently rendered its default element on the server, which caused an attribute hydration mismatch. Lazy elements are now resolved, and a development warning names an invalid `render`, such as a component passed without JSX.
- **View transitions (#227).** Popup placement no longer uses `flushSync`, so opening or closing a submenu no longer cancels a menu's view transition. The rule is now "the library never makes React skip a view transition", with one documented exception: Enter on a closed Combobox, because the form submission must see the committed value.
- **Slider paging (#228).** The docs now say PageUp / PageDown on a multi-thumb Slider move by 10 % of the range the thumb can reach between its neighbours, which is how it already behaved.

### Docs

- **New guide: [Next.js App Router](https://ui.funstack.work/concepts/nextjs) (#229).** It covers:
  - the React canary the App Router uses;
  - that Server Functions can't be called during the server render, and shouldn't be used as client data loaders;
  - that Next runs Server Functions one at a time, which makes pending actions hold other transitions longer, and when to pass one directly or wrap it;
  - that thrown errors are redacted in production;
  - a `toast.promise` + `Dialog.Form` example.
- **Recipes (#230):**
  - a Tooltip on a Toggle or ToggleGroup item;
  - keyboard shortcuts in menus;
  - showing the first state of a long Button action with `useOptimistic`;
  - installing the skill from the local package, so it matches the installed version.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.0...0.1.0-beta.1
