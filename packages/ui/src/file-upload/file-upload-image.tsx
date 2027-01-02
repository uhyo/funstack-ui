"use client";
import { useCallback, useLayoutEffect, useState } from "react";
import type { ComponentPropsWithRef, CSSProperties } from "react";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useRender } from "../internal/use-render.js";
import { useFileUploadContext, useFileUploadItem } from "./file-upload-context.js";
import type { FileUploadItem } from "./file-upload-root.js";

/** State of `FileUpload.Image`: the item. */
export type FileUploadImageState = FileUploadItem;

/**
 * Props of `FileUpload.Image`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export interface FileUploadImageProps extends Omit<
  ComponentPropsWithRef<"img">,
  "src" | "srcSet" | "alt" | "className" | "style" | "children"
> {
  /** Class name, or a function of the item that returns one. */
  className?: StateValue<string | undefined, FileUploadImageState>;
  /** Inline style, or a function of the item that returns one. */
  style?: StateValue<CSSProperties | undefined, FileUploadImageState>;
  /** Must render an `<img>` and pass the ref on. */
  render?: RenderProp<ComponentPropsWithRef<"img">, FileUploadImageState>;
}

/**
 * A preview of an image file: `<img alt="">` from a local `blob:` URL
 * (design/components/file-upload.md 9). Renders nothing for another type of file, and for a picture
 * that the browser cannot show (`.heic` in most of them). Decorative: the item says the file's name.
 *
 * Owned keys (conventions 1.2): `src`, `alt`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export function FileUploadImage(props: FileUploadImageProps) {
  const { urlOf } = useFileUploadContext("FileUpload.Image");
  const { id, file } = useFileUploadItem("FileUpload.Image");
  const isImage = file.type.startsWith("image/");
  const [url, setUrl] = useState<string | null>(null);
  // Before the first paint. The URL is the Root's, which revokes it when the file leaves.
  useLayoutEffect(() => {
    if (isImage) setUrl(urlOf(id));
  }, [isImage, urlOf, id]);
  const onFailed = useCallback(() => setUrl(null), []);
  if (!isImage || url === null) return null;
  return <ImageView {...props} url={url} onFailed={onFailed} />;
}

FileUploadImage.displayName = "FileUploadImage";

interface ImageViewProps extends FileUploadImageProps {
  readonly url: string;
  readonly onFailed: () => void;
}

function ImageView({ url, onFailed, className, style, render, ...rest }: ImageViewProps) {
  const item = useFileUploadItem("FileUpload.Image");
  const ref = useCallback(
    (element: HTMLElement) => {
      element.addEventListener("error", onFailed);
      return () => element.removeEventListener("error", onFailed);
    },
    [onFailed],
  );
  return useRender<ComponentPropsWithRef<"img">, FileUploadImageState>({
    defaultElement: "img",
    render,
    state: item,
    className,
    style,
    children: undefined,
    props: rest,
    libraryProps: { src: url, alt: "" },
    ref,
  });
}
