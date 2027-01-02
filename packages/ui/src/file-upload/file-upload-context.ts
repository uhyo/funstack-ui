"use client";
import { createContext, use } from "react";
import type { RefCallback } from "react";
import type { CollectionItemEntry } from "../internal/collection/use-collection-registry.js";
import type { FileUploadItem, FileUploadRootState } from "./file-upload-root.js";

/** What the Trigger's native input takes from the Root. */
export interface FileUploadInputProps {
  /** Inside a `Field.Root`: the id its Label names, the registration and the ARIA wiring. */
  readonly id: string | undefined;
  readonly ref: RefCallback<HTMLElement> | undefined;
  readonly describedBy: string | undefined;
  readonly ariaInvalid: "true" | "false" | undefined;
  readonly inField: boolean;
  readonly name: string | undefined;
  readonly form: string | undefined;
  readonly multiple: boolean;
  readonly accept: string | undefined;
  readonly capture: "user" | "environment" | undefined;
  readonly required: boolean;
  readonly disabled: boolean;
}

/** One FileUpload: what its Root provides to the parts (design/components/file-upload.md 1). */
export interface FileUploadContextValue {
  readonly state: FileUploadRootState;
  readonly input: FileUploadInputProps;
  /** Stable. The native input is mounted: takes over the files it holds, or gives it the list's. */
  readonly attachInput: (input: HTMLInputElement) => () => void;
  /** Stable. The user has picked files in the native input. */
  readonly picked: (input: HTMLInputElement, event: Event) => void;
  /** Stable. The `invalid` event of the native input. */
  readonly refused: (input: HTMLInputElement) => void;
  /** Stable. Files of a drop. */
  readonly dropped: (transfer: DataTransfer, event: Event) => void;
  /** Stable. Files of a paste. */
  readonly pasted: (files: readonly File[], event: Event) => void;
  /** Stable. */
  readonly takes: () => boolean;
  /** Stable. The node is the Trigger's input. */
  readonly isOwnInput: (node: EventTarget) => boolean;
  readonly remove: (id: string, event: Event) => void;
  readonly retry: (id: string, event: Event) => void;
  readonly urlOf: (id: string) => string | null;
  /** Stable. Registers a mounted Item (collection.md 17.3); returns the unregistration. */
  readonly registerItem: (id: string, entry: CollectionItemEntry) => () => void;
  /** Stable. Registers the Remove of an item, which takes the focus (design 11). */
  readonly registerRemove: (id: string, element: HTMLElement) => () => void;
}

export const FileUploadContext = createContext<FileUploadContextValue | null>(null);

export function useFileUploadContext(part: string): FileUploadContextValue {
  const context = use(FileUploadContext);
  if (context === null) {
    throw new Error(`${part} must be rendered inside a FileUpload.Root.`);
  }
  return context;
}

/** Provided by `FileUpload.Item`: the item as the list has it now. */
export const FileUploadItemContext = createContext<FileUploadItem | null>(null);

export function useFileUploadItem(part: string): FileUploadItem {
  const item = use(FileUploadItemContext);
  if (item === null) throw new Error(`${part} must be rendered inside a FileUpload.Item.`);
  return item;
}

/** Provided by `FileUpload.List` (an Item outside a List warns). */
export const FileUploadListContext = createContext(false);
