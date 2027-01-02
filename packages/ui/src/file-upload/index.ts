// Ships the platform attribute typings with this subpath (conventions 7.4). Type-only: the built
// JS has no import of it.
import "../internal/platform-attributes.js";
import { FileUploadDropZone } from "./file-upload-drop-zone.js";
import { FileUploadImage } from "./file-upload-image.js";
import { FileUploadItem, FileUploadRemove, FileUploadRetry } from "./file-upload-item.js";
import { FileUploadList } from "./file-upload-list.js";
import { FileUploadRoot } from "./file-upload-root.js";
import { FileUploadTrigger } from "./file-upload-trigger.js";

/**
 * Files that the user chooses, drops or pastes: `Root` (no DOM) > `Trigger` (a `<label>` with the
 * native file input), `DropZone` (optional), `List` (`<ul>`) > `Item` (`<li>`) > `Image`, `Retry`,
 * `Remove`. Without `uploadAction` the files go with the form; with it each is uploaded at once, and
 * the form submits what the uploads returned.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export const FileUpload = {
  Root: FileUploadRoot,
  Trigger: FileUploadTrigger,
  DropZone: FileUploadDropZone,
  List: FileUploadList,
  Item: FileUploadItem,
  Image: FileUploadImage,
  Retry: FileUploadRetry,
  Remove: FileUploadRemove,
} as const;

export type {
  FileUploadItem,
  FileUploadRemoveDetails,
  FileUploadRootProps,
  FileUploadRootState,
  FileUploadStatus,
  FileUploadUploadControls,
  FileUploadUploadDetails,
} from "./file-upload-root.js";
export type {
  FileUploadAnnouncement,
  FileUploadRefusal,
  FileUploadRefusalReason,
} from "./file-rules.js";
export type { FileUploadTriggerProps, FileUploadTriggerState } from "./file-upload-trigger.js";
export type { FileUploadDropZoneProps, FileUploadDropZoneState } from "./file-upload-drop-zone.js";
export type { FileUploadListProps, FileUploadListState } from "./file-upload-list.js";
export type {
  FileUploadItemProps,
  FileUploadItemState,
  FileUploadRemoveProps,
  FileUploadRemoveState,
  FileUploadRetryProps,
  FileUploadRetryState,
} from "./file-upload-item.js";
export type { FileUploadImageProps, FileUploadImageState } from "./file-upload-image.js";
