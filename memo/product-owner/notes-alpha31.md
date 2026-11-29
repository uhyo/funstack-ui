## What's Changed

This release fixes what dogfooding run 2 found. In that run, a fresh agent built a support portal on FUNSTACK Static and FUNSTACK Router from the bundled skill alone (#218–#223).

### Behaviour changes

- **Typed drafts (#220).** An uncontrolled `TextField` or `NumberField` no longer saves a commit whose `details.valid` is `false`.
  - The action still runs.
  - The typed text stays in the field as a draft, with its error. Constraints that only apply to user edits, such as `minLength`, keep flagging it.
  - The last saved value stays the rollback target, so a later `details.reject()` returns to it, never to the invalid text.
  - On NumberField, a kept draft that ends by Escape, `disabled`/`readOnly` or a same-value reset sends one `"dismiss"` to `valueChangeAction`.
  - Controlled fields and every other control are unchanged.
- **References to unmounted parts (#218).** Popups and other parts now reference Title, Description, GroupLabel and Trigger ids only while those parts are mounted:
  - the Dialog, AlertDialog, Drawer and Popover Popups;
  - the Toast Root;
  - the Menu, Combobox and MultiSelect Groups;
  - the Menu Popup.

  This removes dangling `aria-labelledby` / `aria-describedby` ids, as #217 did for Field. It also removes a false "dialog has no accessible name" warning on a titled Drawer or AlertDialog.

### Improvements

- **Duplicate-copy warning (#219).** A development warning fires when two copies of the library are mounted at once, for example under Vite's RSC dev server. It comes with a docs section and the `optimizeDeps.exclude` workaround.
- **Popup-in-`<p>` warning (#221).** A development warning fires when a Popup is rendered inside a `<p>`, which breaks hydration. Docs: Tooltip takes `render={<span />}` in running text; a Popover never goes inside a `<p>`.
- **Smaller package (#223).** The package no longer ships source maps: 0.73 MB packed instead of 1.37 MB.
- **npm `latest` (#222).** Until 1.0, every prerelease now also moves npm's `latest` tag, so `npm i @funstack/ui` installs the newest release.
- **Docs.** The CSP page explains why server-rendered inline styles stay blocked. The Combobox tag example uses `autoHighlight`. There are new testing notes for pending labels and for context menus in Firefox and WebKit.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-alpha.30...0.1.0-alpha.31
