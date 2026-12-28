/**
 * TextField: a text field that saves itself. One `<input type="text">` (or a `<textarea>` through
 * `render`) whose `value` is the saved text; the typed text is a draft, committed on blur or Enter
 * through `valueCommitAction` in the field's transition, with `data-pending` while the save runs. A
 * failed save keeps the text, marked `data-unsaved`; Escape with an edited draft puts it back.
 *
 * @see https://ui.funstack.work/components/text-field
 */
// Ships the platform typings with this subpath (conventions 7.4). Type-only: the built JS has no
// import of it.
import "../internal/platform-attributes.js";
export { TextField } from "./text-field.js";
export type { TextFieldProps, TextFieldState, TextFieldValueCommitDetails } from "./text-field.js";
