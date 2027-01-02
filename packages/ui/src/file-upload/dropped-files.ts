// No directive: DOM helpers with no React (conventions 7.1). The files of a drop, folders read at
// any depth (design/components/file-upload.md 3).
import { reportDropped } from "../internal/action/report-dropped.js";
import type { Given, GivenFile } from "./file-rules.js";

/** What the systems put into folders by themselves. */
const SYSTEM_FILES = new Set([".ds_store", "thumbs.db", "desktop.ini"]);

/** A batch of a directory's entries; the browser gives about 100 at a time and ends with none. */
function readBatch(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject));
}

async function readEntry(entry: FileSystemEntry, into: GivenFile[]): Promise<void> {
  try {
    if (!entry.isDirectory) {
      if (SYSTEM_FILES.has(entry.name.toLowerCase())) return;
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject),
      );
      into.push({ file, path: entry.fullPath.replace(/^\//, "") });
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const batch = await readBatch(reader);
      if (batch.length === 0) return;
      for (const child of batch) await readEntry(child, into);
    }
  } catch (error) {
    // One that cannot be read (no permission, deleted meanwhile) does not keep the others out.
    reportDropped(error);
  }
}

/**
 * What a drop holds, in its order. To be called in the `drop` event: the data is gone after it. A
 * promise only when there is a folder to read. `folders: false`: a folder is not read, and comes back
 * as one.
 */
export function readDrop(
  transfer: DataTransfer,
  folders: boolean,
): readonly Given[] | Promise<readonly Given[]> {
  const parts: (Given | FileSystemEntry)[] = [];
  let reads = false;
  for (const item of transfer.items) {
    if (item.kind !== "file") continue;
    const entry = item.webkitGetAsEntry?.() ?? null;
    if (entry?.isDirectory === true) {
      if (folders) {
        parts.push(entry);
        reads = true;
      } else {
        parts.push({ folder: entry.name });
      }
      continue;
    }
    const file = item.getAsFile();
    if (file !== null) parts.push({ file, path: "" });
  }
  if (!reads) return parts as Given[];
  return (async () => {
    const given: Given[] = [];
    for (const part of parts) {
      if ("isDirectory" in part) {
        const files: GivenFile[] = [];
        await readEntry(part, files);
        given.push(...files);
      } else {
        given.push(part);
      }
    }
    return given;
  })();
}
