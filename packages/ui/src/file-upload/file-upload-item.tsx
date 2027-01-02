"use client";
import { use, useCallback, useLayoutEffect, useRef } from "react";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import { cancelKeyRepeat } from "../internal/key-repeat.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { BUTTON_NAME, useNameWarning } from "../internal/use-name-warning.js";
import {
  availability,
  disabledButton,
  rendersButton,
  useButtonRender,
  useRender,
} from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import {
  FileUploadItemContext,
  FileUploadListContext,
  useFileUploadContext,
  useFileUploadItem,
} from "./file-upload-context.js";
import type { FileUploadItem as Item } from "./file-upload-root.js";

const isDev = process.env.NODE_ENV !== "production";

/** State of `FileUpload.Item`: the item itself. */
export type FileUploadItemState = Item;

/**
 * Props of `FileUpload.Item`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export interface FileUploadItemProps extends Omit<
  ComponentPropsWithRef<"li">,
  "className" | "style" | "children"
> {
  /** The item of the List's function. */
  item: Item;
  /** Class name, or a function of the item that returns one. */
  className?: StateValue<string | undefined, FileUploadItemState>;
  /** Inline style, or a function of the item that returns one. */
  style?: StateValue<CSSProperties | undefined, FileUploadItemState>;
  /** The file's name, its progress and its buttons, or a function of the item. */
  children?: StateValue<ReactNode, FileUploadItemState>;
  /** Must render an `<li>` (element form), or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"li">, FileUploadItemState>;
}

/**
 * One file: an `<li>` (design/components/file-upload.md 1). Renders nothing while its `removeAction`
 * runs, and for a file that is not in the list any more. Must stay an `<li>` inside a
 * `FileUpload.List`.
 *
 * Owned keys (conventions 1.2): `data-status`, `data-pending`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export function FileUploadItem({ item: given, ...props }: FileUploadItemProps) {
  const { items } = useFileUploadContext("FileUpload.Item").state;
  useDevWarning(
    !use(FileUploadListContext),
    isDev &&
      "FileUpload.Item: rendered outside a FileUpload.List. Items are the <li> of the list's <ul>.",
  );
  const item = items.find(({ id }) => id === given.id);
  return item === undefined ? null : <ItemView item={item} {...props} />;
}

FileUploadItem.displayName = "FileUploadItem";

function ItemView({ item, className, style, children, render, ...rest }: FileUploadItemProps) {
  const { registerItem } = useFileUploadContext("FileUpload.Item");
  const { id, status, pending } = item;
  const elementRef = useRef<HTMLElement | null>(null);
  const checkElement = useElementCheck<HTMLElement>(
    isDev &&
      ((element) =>
        element.tagName === "LI"
          ? null
          : `FileUpload.Item: rendered a <${element.tagName.toLowerCase()}>. Render an <li>.`),
  );
  const ref = useMergedRefs<HTMLElement | null>(elementRef, checkElement);
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (element === null) return;
    return registerItem(id, { element, label: undefined, disabled: false, parent: null });
  }, [registerItem, id]);

  const libraryProps: ComponentPropsWithRef<"li"> & DataAttributes = {
    "data-status": status,
    "data-pending": dataAttr(pending),
  };
  const element = useRender<ComponentPropsWithRef<"li">, FileUploadItemState>({
    defaultElement: "li",
    render,
    state: item,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref,
  });
  return <FileUploadItemContext value={item}>{element}</FileUploadItemContext>;
}

/**
 * State of `FileUpload.Remove` and `FileUpload.Retry`, passed to the function forms of `className`,
 * `style`, `children` and `render`.
 */
export interface FileUploadRemoveState {
  /** Its own `disabled` prop, or the Root is disabled or read-only. */
  readonly disabled: boolean;
}

/** State of `FileUpload.Retry`. */
export type FileUploadRetryState = FileUploadRemoveState;

/**
 * Props of `FileUpload.Remove`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export interface FileUploadRemoveProps extends Omit<
  ComponentPropsWithRef<"button">,
  "type" | "onClick" | "disabled" | "className" | "style" | "children"
> {
  /**
   * The button is disabled (native `disabled`); so it is when the Root is disabled or read-only.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, FileUploadRemoveState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, FileUploadRemoveState>;
  /**
   * Content, or a function of the part's state. Name the button with the file
   * (`` aria-label={`Remove ${item.file.name}`} ``): the library ships no name.
   */
  children?: StateValue<ReactNode, FileUploadRemoveState>;
  /** Should render a `<button>`. */
  render?: RenderProp<ComponentPropsWithRef<"button">, FileUploadRemoveState>;
}

/**
 * Props of `FileUpload.Retry`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export interface FileUploadRetryProps extends FileUploadRemoveProps {}

/**
 * Removes the file of its `FileUpload.Item`, and cancels its upload if one runs: a
 * `<button type="button">` (design/components/file-upload.md 6 rule 8). The focus goes to the next
 * file's Remove, else to the one before, else to the Trigger's input. Needs an accessible name (a
 * development warning without one).
 *
 * Owned keys (conventions 1.2): `type` (on a `<button>`), `disabled`, `aria-disabled` (link or
 * component `render`), `onClick`, `onKeyDown`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export function FileUploadRemove(props: FileUploadRemoveProps): ReactNode {
  const { remove, registerRemove } = useFileUploadContext("FileUpload.Remove");
  const { id } = useFileUploadItem("FileUpload.Remove");
  const register = useCallback(
    (element: HTMLElement) => registerRemove(id, element),
    [registerRemove, id],
  );
  return <ItemButton part="FileUpload.Remove" act={remove} register={register} {...props} />;
}

FileUploadRemove.displayName = "FileUploadRemove";

/**
 * Uploads the file of its `FileUpload.Item` again: a `<button type="button">`, rendered only while
 * the item is `"failed"` (design/components/file-upload.md 6 rule 6). The focus goes to the item's
 * Remove. Needs an accessible name.
 *
 * Owned keys (conventions 1.2): as `FileUpload.Remove`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export function FileUploadRetry(props: FileUploadRetryProps): ReactNode {
  const { retry } = useFileUploadContext("FileUpload.Retry");
  const { status } = useFileUploadItem("FileUpload.Retry");
  if (status !== "failed") return null;
  return <ItemButton part="FileUpload.Retry" act={retry} {...props} />;
}

FileUploadRetry.displayName = "FileUploadRetry";

interface ItemButtonProps extends FileUploadRemoveProps {
  readonly part: string;
  readonly act: (id: string, event: Event) => void;
  readonly register?: (element: HTMLElement) => () => void;
}

function ItemButton({
  part,
  act,
  register,
  disabled: disabledProp = false,
  className,
  style,
  children,
  render,
  ...rest
}: ItemButtonProps) {
  const { state: root } = useFileUploadContext(part);
  const { id } = useFileUploadItem(part);
  const nameWarning = useNameWarning(
    isDev &&
      `${part}: the button has no accessible name. Give it a text or an \`aria-label\` with the ` +
        "file's name.",
    BUTTON_NAME,
  );
  const ref = useMergedRefs<HTMLElement>(register, nameWarning);
  const avail = availability(rest, render, {
    disabled: disabledProp || root.disabled || root.readOnly,
  });
  const { disabled } = avail;
  const libraryProps: ComponentPropsWithRef<"button"> & DataAttributes = {
    ...(rendersButton(render) && { type: "button" as const }),
    ...disabledButton(render, avail).props,
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      if (event.defaultPrevented) return;
      act(id, event.nativeEvent);
    },
    // The focus goes to another button: a held Enter would press that one too (3.9.20).
    onKeyDown: cancelKeyRepeat,
    "data-disabled": dataAttr(disabled),
  };
  return useButtonRender<ComponentPropsWithRef<"button">, FileUploadRemoveState>({
    defaultElement: "button",
    render,
    state: { disabled },
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref,
    unavailable: avail.unavailable,
  });
}
