// Type rows of `details.keepDraft()` (#300, conventions 2.4.2 item 1): it is on the commit action
// of TextField and NumberField, and the change action of DateField, and `uploadAction`, only. Checked by `pnpm typecheck`; the `it` bodies only make the
// rows show up in the test report.
import { describe, expectTypeOf, it } from "vitest";
import { Calendar, DateField, NumberField, Slider, Switch, TextField } from "../index.js";

describe("details.keepDraft exists on the draft controls' commit action only", () => {
  it("TextField and NumberField: valueCommitAction has it", () => {
    void (
      <TextField
        aria-label="t"
        valueCommitAction={(_next, details) => {
          expectTypeOf(details.keepDraft).toEqualTypeOf<(message?: string) => void>();
        }}
      />
    );
    void (
      <NumberField.Root
        valueCommitAction={(_next, details) => {
          expectTypeOf(details.keepDraft).toEqualTypeOf<(message?: string) => void>();
        }}
      />
    );
  });

  it("DateField: valueChangeAction has it", () => {
    void (
      <DateField.Root
        valueChangeAction={(_next, details) => {
          expectTypeOf(details.keepDraft).toEqualTypeOf<(message?: string) => void>();
        }}
      />
    );
    void (
      <Calendar.Root
        valueChangeAction={(_next, details) => {
          // @ts-expect-error -- a pick has no draft
          details.keepDraft();
        }}
      />
    );
  });

  it("Switch, Slider's commit and NumberField's step: no keepDraft", () => {
    void (
      <Switch
        checkedChangeAction={(_next, details) => {
          // @ts-expect-error -- no draft stage: reject() only
          details.keepDraft();
        }}
      />
    );
    void (
      <Slider.Root
        valueCommitAction={(_next, details) => {
          // @ts-expect-error -- a Slider has no draft (conventions 2.4.2 item 1)
          details.keepDraft();
        }}
      />
    );
    void (
      <NumberField.Root
        valueChangeAction={(_next, details) => {
          // @ts-expect-error -- a step writes no state
          details.keepDraft();
        }}
      />
    );
  });
});
