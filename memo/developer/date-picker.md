# DatePicker

- **Open, for arch-329 after #356**: a `hidePopover()` that an application calls inside an action of its own. In the prototype
  (an uncontrolled `Popover.Root` with `openChangeAction`) the popup closed, came back and stayed until the action
  ended, in Chromium, Firefox and WebKit. Does a plain Popover need a word about it in its docs, or a fix?
