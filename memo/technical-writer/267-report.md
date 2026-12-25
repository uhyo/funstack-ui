# #267: findings of the prose rewrite

## Text and behaviour mismatches

Fixed in the docs:

- Action props said there is no `onValueChange`, but `OTPField.Root` has one.
- Home and Transitions said that every state change is a transition. A component without an action
  prop and without a controlled value updates urgently.
- Action props said that a `Menu.Item` with an action closes in a transition. It closes only when
  the action has resolved.

Decided:

- About 79 lines of the docs say "a warning is logged in development", also where the library uses
  `console.error`. The wording stays. Getting started has a section that explains the two levels
  (conventions 9.5).
- `"activate"` on the open state of a popup does not promise a user event (conventions 2.2). The
  docs promise it for changes of a value only.

## `SKILL.md`

Fixed in its own commit: the long items are split into sub-items, "adopt", "veto", "request" and
"fact" are defined, "state owner", "controlled parent", "label rule" and "gesture" are gone, item 1
names the `onValueChange` of OTPField, and `Combobox multiple` is now `selectionMode="multiple"`.
