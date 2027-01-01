# NumberField: the form posts what the field shows (#362)

- Shared with DateField: `packages/ui/src/internal/form/draft-input.ts`. The rule: design/components/field-form.md 7.6.
- In a test, `fireEvent.input` without the focus is an autofill: it commits at once. The drivers focus first.
  `fireEvent.change` fires no native `input` event, so a form's `input` listener does not hear it.
- A "flaky" row that loses a kept draft can be real: hiding a focused input blurs it between the refusal and
  React's rollback commit, when the refused value is still the shown one.
- Rows that only look after `await` do not see a missing synchronous write of the hidden input: the layout
  effect repairs it. Read inside the event (`act` around `fireEvent` and the read).
