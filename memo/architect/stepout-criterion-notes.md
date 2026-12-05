# Step-out criterion audit (2026-12-05, `design/stepout`, on `dev/263`)

Rule: conventions 3.9.16 "Which popups come back". Record: CHANGELOG entry of 2026-12-05,
"#259 / #263: one test for which popups come back".

## Candidates

- (a) #259: the focus move of a hide is not the user leaving; everything steps out. Broke on
  F7 (menu back without focus).
- (c) the user's wording, "works without focus inside". Mispredicts the modal Dialog (needs
  focus, comes back) and the Combobox (focus is never inside the popup). Read by intent it
  closes Menu, Combobox, MultiSelect and keeps HoverCard and NavigationMenu.
- (b) chosen: "would it still be open if the user had only moved focus and the pointer away?"
  Read off each component's own fact closes (3.9.2). Also closes NavigationMenu, HoverCard,
  interest Popover; explains Tooltip and JS-free; the modal Dialog is not an exception.

Where (b) and (c) differ: NavigationMenu, HoverCard, interest Popover. Arguments for (b):
JS-free NavigationMenu already closes (mode parity); Tooltip already hides (parity with
HoverCard); a returned HoverCard has no interest and nothing closes it but Escape or a press.
Argument for (c) on NavigationMenu: a disclosure in a mobile Drawer could keep its section
open like an Accordion. Left to the user.

## Not probed

Nothing was run. Tooltip in WebKit and inside a state-closed container, `focusout` under a
boundary per engine, pending opens: see the entry's "To verify".
