"use client";
import { useLayoutEffect, useRef, useState } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { useFileUploadContext } from "./file-upload-context.js";
import { registerDropTarget } from "./page-drag.js";

/**
 * State of `FileUpload.DropZone`, passed to the function forms of `className`, `style`, `children`
 * and `render`.
 */
export interface FileUploadDropZoneState {
  /** The user drags files over the page, and this zone takes them. */
  readonly dragging: boolean;
  /** The files are over this zone: a drop adds them. */
  readonly dropTarget: boolean;
  /** The Root's `disabled` (or the Field's): a drop and a paste add nothing. */
  readonly disabled: boolean;
  /** The Root's `readOnly` (or the Field's): a drop and a paste add nothing. */
  readonly readOnly: boolean;
}

/**
 * Props of `FileUpload.DropZone`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export interface FileUploadDropZoneProps extends Omit<
  ComponentPropsWithRef<"div">,
  "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, FileUploadDropZoneState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, FileUploadDropZoneState>;
  /** Content, usually with the `FileUpload.Trigger`, or a function of the part's state. */
  children?: StateValue<ReactNode, FileUploadDropZoneState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, FileUploadDropZoneState>;
}

const IDLE = { dragging: false, dropTarget: false };

/**
 * The area that takes a drop of files and folders, and a paste while the focus is inside it
 * (design/components/file-upload.md 3). No role and no Tab stop: the Trigger is the way without
 * dragging. While one is mounted, a file dropped beside it does not open in place of the page. A
 * handler of yours that calls `preventDefault()` for a `dragover`, `drop` or `paste` keeps the event.
 *
 * Owned keys (conventions 1.2): `data-dragging`, `data-droptarget`, `data-disabled`,
 * `data-readonly`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export function FileUploadDropZone({
  className,
  style,
  children,
  render,
  ...rest
}: FileUploadDropZoneProps) {
  const {
    state: root,
    takes,
    isOwnInput,
    dropped,
    pasted,
  } = useFileUploadContext("FileUpload.DropZone");
  const { disabled, readOnly } = root;
  const [drag, setDrag] = useState(IDLE);
  const ref = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const unregister = registerDropTarget({
      element,
      takes,
      isOwnInput,
      onDrag: (dragging, dropTarget) =>
        setDrag((prev) =>
          prev.dragging === dragging && prev.dropTarget === dropTarget
            ? prev
            : { dragging, dropTarget },
        ),
      onDrop: dropped,
      onPaste: pasted,
    });
    return () => {
      unregister();
      setDrag(IDLE);
    };
  }, [takes, isOwnInput, dropped, pasted]);

  const state: FileUploadDropZoneState = { ...drag, disabled, readOnly };
  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    "data-dragging": dataAttr(state.dragging),
    "data-droptarget": dataAttr(state.dropTarget),
    "data-disabled": dataAttr(disabled),
    "data-readonly": dataAttr(readOnly),
  };
  return useRender<ComponentPropsWithRef<"div">, FileUploadDropZoneState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref,
  });
}

FileUploadDropZone.displayName = "FileUploadDropZone";
