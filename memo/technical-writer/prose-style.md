# Prose style for the docs site

From the user's review of the Action props page (#267). It applies to every sentence in
`packages/docs/src/pages`: paragraphs, list items, table cells, props descriptions and behaviour
summaries. `page-standards.md` covers the structure of component pages; this file covers the prose.

## 1. One paragraph, one point

- The first sentence states the point. The other sentences support it: a reason, a consequence, an
  example. A reader who reads only first sentences still gets the argument of the page.
- Keep the subject. If the paragraph starts about a component, it does not end about a content region.
  A new subject starts a new paragraph.
- Several cases of one rule are a list, introduced by a sentence that says what the items are.
- Check: write the point in the margin in one short sentence. If it needs "and", split the paragraph.

## 2. Put the scope first

- A sentence that holds only for some parts, modes or browsers names them at its start: "In JS-free
  mode, …", "If the new content of a content region suspends, …".
- Never rely on the subject of the previous sentence to carry the scope.

## 3. Introduce a term before using it

- Define a term at first use, or link to its definition.
- Not in our vocabulary: "parent" for the code that uses a controlled component. Write "a controlled
  component", "your state" or "you". ("Parent" is fine for a DOM or menu parent.)
- Words from the source or from `design/` stay there: lane, path, commit-side, owner (without
  "state"), hook names, section numbers.

## 4. Mark examples and exceptions

- "For example, …" or "such as …" for an instance. "The exception is …" or "… except …" for an
  exception. The reader must never have to guess which one a clause is.
- Put the rule first, then the example, then the exception.

## 5. Parentheses are expensive

- Use them for a short gloss that a reader can skip: an abbreviation, a unit, a key name.
- Do not use them for a condition, an exception, a reason or a whole sentence. Those are sentences.
- A code fragment is not a clause. "`Dialog.Close action`: run this, then close" is not English; "for
  example, the `action` of `Dialog.Close` runs before the dialog closes" is.
- At most one pair in a sentence. A cross-reference is a link on the words, not "(below)".

## 6. Examples show how to use the library

- A block labelled "Example" holds code the reader could write.
- What the library does inside is described in prose, as behaviour the reader can observe. If
  internal code is really needed, its label says that it is internal and not something to write.

## 7. A user's guide, not development notes

- No measurements from our test apps, spike results, issue numbers or history ("before", "no longer").
  Keep the advice that the measurement led to.
- Numbers that are part of the behaviour stay: a default delay, a threshold, a limit.
- Say how the library is built only when it changes what the reader does.

## 8. Table cells and props descriptions

- The first sentence says what the prop does or what the row means. Conditions, defaults and
  exceptions follow, each in its own sentence.
- A cell that needs more than about four sentences is a paragraph on the page, with a link from the
  cell.

## Limits

- Accuracy wins over smoothness. Check a rewritten claim against `design/` and `packages/ui/src`. If
  text and behaviour disagree, report it.
- Do not lose a fact the reader needs. Move it to where it belongs.
- Leave good passages alone.
