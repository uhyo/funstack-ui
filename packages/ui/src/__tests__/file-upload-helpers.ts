// Files for the FileUpload tests. jsdom has no `DataTransfer` and no object URLs, so there the native
// input is given its files by hand, and the library does not write into it.
import { act } from "@testing-library/react";
import { vi } from "vitest";
import { onCleanup } from "./cleanups.js";

/** A file of `size` bytes. */
export function textFile(name: string, size = 3, type = "text/plain"): File {
  return new File(["x".repeat(size)], name, { type, lastModified: 1 });
}

/** The page's file input. */
export function fileInput(): HTMLInputElement {
  return document.querySelector<HTMLInputElement>("input[type=file]")!;
}

/** Puts `files` into the input, as the browser does at a pick and before hydration. */
export function setFiles(input: HTMLInputElement, files: readonly File[]): void {
  if (typeof DataTransfer === "undefined") {
    Object.defineProperty(input, "files", { configurable: true, value: [...files] });
    return;
  }
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  input.files = transfer.files;
}

/** The user picks `files` in the browser's dialog. */
export async function pick(files: readonly File[], input = fileInput()): Promise<void> {
  await act(async () => {
    setFiles(input, files);
    input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

/** An entry of a dropped folder: a file, or a folder with its entries. */
export type FakeEntry = File | { readonly name: string; readonly entries: readonly FakeEntry[] };

function fakeEntry(entry: FakeEntry, parent: string): object {
  const fullPath = `${parent}/${entry.name}`;
  if (entry instanceof File) {
    return {
      isDirectory: false,
      name: entry.name,
      fullPath,
      file: (resolve: (file: File) => void) => resolve(entry),
    };
  }
  return {
    isDirectory: true,
    name: entry.name,
    fullPath,
    createReader: () => {
      // One at a time, and an empty batch at the end.
      const left = entry.entries.map((child) => fakeEntry(child, fullPath));
      return { readEntries: (resolve: (batch: object[]) => void) => resolve(left.splice(0, 1)) };
    },
  };
}

export interface FakeTransfer {
  readonly types: readonly string[];
  readonly files: readonly File[];
  readonly items: readonly object[];
  dropEffect: string;
  readonly getData: (type: string) => string;
}

/** What a drag or a paste of `entries` carries. */
export function fakeTransfer(
  entries: readonly FakeEntry[],
  types: readonly string[] = ["Files"],
  text = "",
): FakeTransfer {
  return {
    getData: () => text,
    types,
    dropEffect: "none",
    files: entries.filter((entry) => entry instanceof File),
    items: entries.map((entry) => ({
      kind: "file",
      getAsFile: () => (entry instanceof File ? entry : new File([], entry.name)),
      webkitGetAsEntry: () => fakeEntry(entry, ""),
    })),
  };
}

/** Dispatches a drag event or a `paste` with `transfer`; returns it (`defaultPrevented`). */
export async function transferEvent(
  target: Element,
  type: "dragenter" | "dragover" | "dragleave" | "drop" | "paste" | "dragstart" | "dragend",
  transfer: FakeTransfer,
): Promise<Event> {
  const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
  Object.defineProperty(event, type === "paste" ? "clipboardData" : "dataTransfer", {
    value: transfer,
  });
  await act(async () => {
    target.dispatchEvent(event);
  });
  return event;
}

/** Object URLs for jsdom: `blob:1`, `blob:2`; `revoked` lists the ones taken back. */
export function stubObjectUrls(): { readonly revoked: string[] } {
  const revoked: string[] = [];
  let count = 0;
  const { createObjectURL, revokeObjectURL } = URL;
  URL.createObjectURL = vi.fn(() => `blob:${++count}`);
  URL.revokeObjectURL = vi.fn((url: string) => void revoked.push(url));
  onCleanup(() => Object.assign(URL, { createObjectURL, revokeObjectURL }));
  return { revoked };
}
