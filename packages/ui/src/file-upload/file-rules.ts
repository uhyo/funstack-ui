// No directive: pure functions (conventions 7.1). Which files are refused
// (design/components/file-upload.md 5), and the default English strings (11).

/** Why a file was not added (design/components/file-upload.md 5). */
export type FileUploadRefusalReason = "accept" | "maxSize" | "maxFiles" | "multiple" | "folder";

/** A file that was not added. */
export interface FileUploadRefusal {
  /** The file's name, or the folder's. */
  readonly name: string;
  /** In bytes; `0` for a folder. */
  readonly size: number;
  /** The MIME type, `""` if the browser does not know it. */
  readonly type: string;
  /**
   * `"accept"`: not one of the types in `accept`. `"maxSize"`: larger than `maxSize`. `"maxFiles"`:
   * there are `maxFiles` files already. `"multiple"`: several files where one is allowed.
   * `"folder"`: a folder where one file is allowed.
   */
  readonly reason: FileUploadRefusalReason;
}

/** What a pick, a drop or a paste gave: a file, or the name of a folder that was not read. */
export interface GivenFile {
  readonly file: File;
  readonly path: string;
}
export interface GivenFolder {
  readonly folder: string;
}
export type Given = GivenFile | GivenFolder;

export interface FileLimits {
  readonly accept: string | undefined;
  readonly maxSize: number | undefined;
  readonly maxFiles: number | undefined;
  readonly multiple: boolean;
}

/**
 * The `accept` attribute's own rule: an extension token is the end of the name, a MIME token the
 * type, without regard to case. Tokens that are neither are ignored, as browsers do.
 */
export function isAccepted(file: File, accept: string | undefined): boolean {
  const tokens = (accept ?? "")
    .toLowerCase()
    .split(",")
    .map((token) => token.trim())
    .filter((token) => token.startsWith(".") || token.includes("/"));
  if (tokens.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase().split(";")[0]!.trim();
  return tokens.some((token) => {
    if (token.startsWith(".")) return name.endsWith(token);
    if (token === "*/*") return true;
    return token.endsWith("/*") ? type.startsWith(token.slice(0, -1)) : type === token;
  });
}

/** Splits what was given into the files to add and the refusals. `count`: the files there are. */
export function judgeFiles(
  given: readonly Given[],
  limits: FileLimits,
  count: number,
): { readonly added: GivenFile[]; readonly refused: FileUploadRefusal[] } {
  const { accept, maxSize = Infinity, maxFiles = Infinity, multiple } = limits;
  const added: GivenFile[] = [];
  const refused: FileUploadRefusal[] = [];
  for (const one of given) {
    if ("folder" in one) {
      refused.push({ name: one.folder, size: 0, type: "", reason: "folder" });
      continue;
    }
    const { file } = one;
    const reason: FileUploadRefusalReason | null =
      !multiple && given.length > 1
        ? "multiple"
        : !isAccepted(file, accept)
          ? "accept"
          : file.size > maxSize
            ? "maxSize"
            : multiple && count + added.length >= maxFiles
              ? "maxFiles"
              : null;
    if (reason === null) added.push(one);
    else refused.push({ name: file.name, size: file.size, type: file.type, reason });
  }
  return { added, refused };
}

const UNITS = ["bytes", "kB", "MB", "GB", "TB"];

/** `10000000` as `"10 MB"`. */
function sizeText(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${Math.round(value * 10) / 10} ${UNITS[unit]}`;
}

/** What the component tells a screen reader (design/components/file-upload.md 11). */
export type FileUploadAnnouncement =
  /** Files were added. */
  | { readonly type: "added"; readonly files: readonly File[] }
  /** Files were refused. The same text is the field's error inside a `Field.Root`. */
  | { readonly type: "refused"; readonly refused: readonly FileUploadRefusal[] }
  /** The user removed a file. */
  | { readonly type: "removed"; readonly files: readonly File[] }
  /** The last running upload has ended. */
  | { readonly type: "uploaded"; readonly uploaded: number; readonly failed: number };

const files = (count: number): string => (count === 1 ? "1 file" : `${count} files`);

function reasonText(reason: FileUploadRefusalReason, limits: FileLimits): string {
  switch (reason) {
    case "accept":
      return "files of this type are not accepted";
    case "maxSize":
      return `larger than ${sizeText(limits.maxSize!)}`;
    case "maxFiles":
      return `no more than ${files(limits.maxFiles!)} can be added`;
    case "multiple":
      return "only one file can be added";
    case "folder":
      return "folders are not accepted";
  }
}

/** The default of `announce`: English (conventions 11). */
export function defaultAnnouncement(event: FileUploadAnnouncement, limits: FileLimits): string {
  switch (event.type) {
    case "added":
    case "removed": {
      const [first] = event.files;
      const what = event.files.length === 1 ? first!.name : files(event.files.length);
      return `${what} ${event.type}`;
    }
    case "refused": {
      const { refused } = event;
      if (refused.length > 1) return `${files(refused.length)} were not added`;
      const { name, reason } = refused[0]!;
      return `${name} was not added: ${reasonText(reason, limits)}`;
    }
    case "uploaded": {
      const { uploaded, failed } = event;
      if (failed === 0) return `${files(uploaded)} uploaded`;
      if (uploaded === 0) return `${files(failed)} not uploaded`;
      return `${files(uploaded)} uploaded, ${failed} not uploaded`;
    }
  }
}
