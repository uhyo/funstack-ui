"use client";
import { useLayoutEffect, useRef } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode, Ref } from "react";
import { dataAttr } from "../internal/data-attr.js";
import { watchSubmissions } from "../internal/form/submission-attempt.js";
import { VISUALLY_HIDDEN } from "../internal/inline-style-recipes.js";
import type { StyleRecipe } from "../internal/inline-style-recipes.js";
import { mergeTokenLists } from "../internal/merge-props.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { useInlineStyle } from "../internal/use-inline-style.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { TEXT_NAME, useNameWarning } from "../internal/use-name-warning.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { useFileUploadContext } from "./file-upload-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `FileUpload.Trigger`, passed to the function forms of `className`, `style`, `children`
 * and `render`.
 */
export interface FileUploadTriggerState {
  /** An upload or a removal is in flight. */
  readonly pending: boolean;
  /** The Root's `disabled` (or the Field's). */
  readonly disabled: boolean;
  /** The Root's `readOnly` (or the Field's). */
  readonly readOnly: boolean;
  /** Inside a `Field.Root`: an error is shown for the field. `false` outside. */
  readonly invalid: boolean;
}

/**
 * Props of `FileUpload.Trigger`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export interface FileUploadTriggerProps extends Omit<
  ComponentPropsWithRef<"label">,
  | "htmlFor"
  | "aria-label"
  | "aria-labelledby"
  | "aria-describedby"
  | "className"
  | "style"
  | "children"
> {
  /** Forwarded to the input: its name, if the Trigger has no text (an icon). */
  "aria-label"?: string;
  /** Forwarded to the input. */
  "aria-labelledby"?: string;
  /** Forwarded to the input. */
  "aria-describedby"?: string;
  /** The native `<input type="file">` inside the label. */
  inputRef?: Ref<HTMLInputElement>;
  /** Forwarded to the input. */
  autoFocus?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, FileUploadTriggerState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, FileUploadTriggerState>;
  /** What the user presses ("Choose files"), or a function of the part's state. Names the input. */
  children?: StateValue<ReactNode, FileUploadTriggerState>;
  /** Must render a `<label>` (element form), or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"label">, FileUploadTriggerState>;
}

const HIDDEN: readonly StyleRecipe[] = [VISUALLY_HIDDEN];

/**
 * The button that opens the browser's file picker: a `<label>` **containing** the visually hidden
 * native `<input type="file">`, which is the focusable, labelled form control and holds the files of
 * the list (design/components/file-upload.md 1, 3; conventions 1.1 exception). So it works before
 * hydration, by pointer and by keyboard. `ref` goes to the label, `inputRef` to the input. Style the
 * focus with `:focus-within` or `:has(:focus-visible)`. Required, one in each Root.
 *
 * Owned keys on the label: `data-pending`, `data-disabled`, `data-readonly`, `data-invalid`.
 * `aria-label`, `aria-labelledby`, `aria-describedby` and `autoFocus` go to the input.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export function FileUploadTrigger({
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  inputRef: consumerInputRef,
  autoFocus,
  className,
  style,
  children,
  render,
  ...rest
}: FileUploadTriggerProps) {
  const ctx = useFileUploadContext("FileUpload.Trigger");
  const { attachInput, input, picked, refused } = ctx;
  const { pending, disabled, readOnly, invalid } = ctx.state;

  const checkElement = useElementCheck<HTMLElement>(
    isDev &&
      ((element) =>
        element.tagName === "LABEL"
          ? null
          : `FileUpload.Trigger: rendered a <${element.tagName.toLowerCase()}>. Render a <label>: ` +
            "a click on it opens the file picker of the input inside."),
  );
  const checkName = useNameWarning(
    isDev &&
      !input.inField &&
      ariaLabel === undefined &&
      ariaLabelledBy === undefined &&
      "FileUpload.Trigger: the file input has no accessible name. Give the Trigger a text, or an " +
        "`aria-label`.",
    TEXT_NAME,
  );
  const ref = useMergedRefs<HTMLElement>(checkElement, checkName);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const mergedInputRef = useMergedRefs<HTMLInputElement | null>(
    inputRef,
    input.ref as Ref<HTMLInputElement | null> | undefined,
    consumerInputRef,
  );
  // Before the Field's own effect, whose listener for `invalid` asks the Root what is wrong.
  useLayoutEffect(() => {
    const element = inputRef.current;
    if (element === null) return;
    const detach = attachInput(element);
    const unwatch = watchSubmissions(element);
    const onInvalid = (): void => refused(element);
    element.addEventListener("invalid", onInvalid, true);
    return () => {
      element.removeEventListener("invalid", onInvalid, true);
      unwatch();
      detach();
    };
  }, [attachInput, refused]);

  const inputStyle = useInlineStyle(HIDDEN);
  const state: FileUploadTriggerState = { pending, disabled, readOnly, invalid };
  return useRender<ComponentPropsWithRef<"label">, FileUploadTriggerState>({
    defaultElement: "label",
    render,
    state,
    className,
    style,
    children: undefined,
    props: rest,
    libraryProps: {
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(disabled),
      "data-readonly": dataAttr(readOnly),
      "data-invalid": dataAttr(invalid),
      // Owned, so a `render` element's own children can never drop the input.
      children: (
        <>
          <input
            ref={mergedInputRef}
            type="file"
            id={input.id}
            name={input.name}
            form={input.form}
            multiple={input.multiple}
            accept={input.accept}
            capture={input.capture}
            required={input.required}
            disabled={input.disabled}
            autoFocus={autoFocus}
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            aria-describedby={mergeTokenLists(ariaDescribedBy, input.describedBy) || undefined}
            aria-invalid={input.ariaInvalid}
            {...inputStyle.props}
            onClick={(event) => {
              // No picker while read-only (conventions 3.6.1 rule 6).
              if (readOnly) event.preventDefault();
            }}
            onChange={(event) => picked(event.currentTarget, event.nativeEvent)}
          />
          {resolveStateValue(children, state)}
        </>
      ),
    } as Partial<ComponentPropsWithRef<"label">> & DataAttributes,
    ref,
  });
}

FileUploadTrigger.displayName = "FileUploadTrigger";
