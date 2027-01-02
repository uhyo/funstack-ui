"use client";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { FileUploadListContext, useFileUploadContext } from "./file-upload-context.js";
import type { FileUploadItem } from "./file-upload-root.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `FileUpload.List`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface FileUploadListState {
  /** The files, oldest first, without the ones whose `removeAction` runs. */
  readonly items: readonly FileUploadItem[];
  /** There are none. */
  readonly empty: boolean;
  /** An upload or a removal is in flight. */
  readonly pending: boolean;
}

/**
 * Props of `FileUpload.List`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export interface FileUploadListProps extends Omit<
  ComponentPropsWithRef<"ul">,
  "className" | "style" | "children"
> {
  /**
   * A function of the list's state that returns the Items:
   * `({ items }) => items.map((item) => <FileUpload.Item key={item.id} item={item}>…)`.
   */
  children?: StateValue<ReactNode, FileUploadListState>;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, FileUploadListState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, FileUploadListState>;
  /** Must render a `<ul>` or an `<ol>` (element form), or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"ul">, FileUploadListState>;
}

/**
 * The list of the chosen files: a `<ul>` (design/components/file-upload.md 1). Must stay a `<ul>` or
 * an `<ol>` (a development check of the `render` element).
 *
 * Owned keys (conventions 1.2): `data-empty`, `data-pending`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export function FileUploadList({
  className,
  style,
  children,
  render,
  ...rest
}: FileUploadListProps) {
  const { items, pending } = useFileUploadContext("FileUpload.List").state;
  const ref = useElementCheck<HTMLElement>(
    isDev &&
      ((element) =>
        element.tagName === "UL" || element.tagName === "OL"
          ? null
          : `FileUpload.List: rendered a <${element.tagName.toLowerCase()}>. Render a <ul> or an ` +
            "<ol>: the Items are <li>."),
  );
  const state: FileUploadListState = { items, empty: items.length === 0, pending };
  const libraryProps: ComponentPropsWithRef<"ul"> & DataAttributes = {
    "data-empty": dataAttr(state.empty),
    "data-pending": dataAttr(pending),
  };
  return useRender<ComponentPropsWithRef<"ul">, FileUploadListState>({
    defaultElement: "ul",
    render,
    state,
    className,
    style,
    children: (
      <FileUploadListContext value={true}>
        {resolveStateValue(children, state)}
      </FileUploadListContext>
    ),
    props: rest,
    libraryProps,
    ref,
  });
}

FileUploadList.displayName = "FileUploadList";
