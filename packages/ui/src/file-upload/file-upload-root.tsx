"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useDispatchCheck } from "../internal/action/use-dispatch-check.js";
import { useMounted } from "../internal/action/use-mounted.js";
import { announce as speak } from "../internal/announce.js";
import { useCollectionRegistry } from "../internal/collection/use-collection-registry.js";
import type { CollectionItem } from "../internal/collection/use-collection-registry.js";
import {
  focusElement,
  matchesFocusVisible,
  useFocusRepair,
} from "../internal/collection/use-focus-repair.js";
import { isAttempt, reportAttempt } from "../internal/form/submission-attempt.js";
import type { UploadControl } from "../internal/form/submission-wait.js";
import { registerUploadControl, waitsForUploads } from "../internal/form/submission-wait.js";
import { useFieldControl, useFieldValueChange } from "../internal/form/use-field-control.js";
import { useFormReset } from "../internal/form/use-form-reset.js";
import type {
  Action,
  ActionDetails,
  ChangeReason,
  DraftKeepable,
  Rejectable,
  StateValue,
} from "../internal/types.js";
import { useDevAdvice } from "../internal/use-dev-warning.js";
import { useHydratedMount } from "../internal/use-hydrated-mount.js";
import { useLatest } from "../internal/use-latest.js";
import { useMountFixed } from "../internal/use-mount-fixed.js";
import { resolveStateValue } from "../internal/use-render.js";
import { readDrop } from "./dropped-files.js";
import { defaultAnnouncement, judgeFiles } from "./file-rules.js";
import type { FileLimits, FileUploadAnnouncement, FileUploadRefusal, Given } from "./file-rules.js";
import { FileUploadContext } from "./file-upload-context.js";
import type { FileUploadContextValue, FileUploadInputProps } from "./file-upload-context.js";
import { useFileList } from "./use-file-list.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Where a file is. `"selected"`: it goes with the form (no `uploadAction`). `"waiting"`: other
 * uploads run. `"uploaded"`: the action resolved. `"failed"`: it did not, and the file is kept.
 */
export type FileUploadStatus = "selected" | "waiting" | "uploading" | "uploaded" | "failed";

/** A file of the list. */
export interface FileUploadItem {
  /** The library's key for this file. The same file chosen twice is two items. */
  readonly id: string;
  /** The browser's `File`: `name`, `size`, `type`. */
  readonly file: File;
  /** The path inside a dropped folder (`"photos/2026/a.jpg"`), else `""`. */
  readonly path: string;
  /** Without `uploadAction`: always `"selected"`. */
  readonly status: FileUploadStatus;
  /** `"waiting"` or `"uploading"`. */
  readonly pending: boolean;
  /** `0` to `1` while it uploads and the action has reported; else `null`. */
  readonly progress: number | null;
  /** The string that `uploadAction` returned, once `"uploaded"`: what the form submits. */
  readonly value: string | undefined;
  /** The message of `details.keepDraft(message)`, while `"failed"`. */
  readonly message: string | undefined;
}

/** Details passed as the second argument of `uploadAction`. */
export interface FileUploadUploadDetails extends ActionDetails {
  /**
   * `"activate"`: a pick, a drop, a paste or a retry. `"platform"`: a file that was in the input at
   * hydration.
   */
  readonly reason: ChangeReason;
}

/**
 * What the details of `uploadAction` have besides. Virtual, as `event`: a Server Function passed
 * directly gets neither.
 */
export interface FileUploadUploadControls {
  /**
   * Aborted when the user removes the file or puts another in its place, at a form reset, and when
   * the Root unmounts. Pass it to `fetch`.
   */
  readonly signal: AbortSignal;
  /** Reports the bytes sent, for `item.progress`. `total` defaults to `file.size`. */
  readonly reportProgress: (loaded: number, total?: number) => void;
}

/** Details passed as the second argument of `removeAction`. */
export interface FileUploadRemoveDetails extends ActionDetails {}

/** State of `FileUpload.Root`, passed to the function form of `children` and to `announce`. */
export interface FileUploadRootState {
  /** The files, oldest first, without the ones whose `removeAction` runs. */
  readonly items: readonly FileUploadItem[];
  /** The files that the last pick, drop or paste brought and that were not added. */
  readonly refused: readonly FileUploadRefusal[];
  /** An upload or a removal is in flight. */
  readonly pending: boolean;
  /** The `disabled` prop, or the Field's. */
  readonly disabled: boolean;
  /** The `readOnly` prop, or the Field's. */
  readonly readOnly: boolean;
  /** The `required` prop, or the Field's. */
  readonly required: boolean;
  /** Inside a `Field.Root`: an error is shown for the field. `false` outside. */
  readonly invalid: boolean;
}

/**
 * Props of `FileUpload.Root`.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export interface FileUploadRootProps {
  /**
   * Uploads one file, as soon as the user has chosen it. Without it the files go with the form.
   * Return a string (an id) and the form submits it in place of the file. Three run at once.
   *
   * Awaited, outside any transition: it holds nothing else of the app. A rejection keeps the file as
   * `"failed"`, is reported to the `ActionErrorProvider`, and `FileUpload.Retry` calls the action
   * again. `details.keepDraft(message)` does the same with your message and no report;
   * `details.reject()` removes the file. Pass `details.signal` to the request, and call
   * `details.reportProgress(loaded)` for a progress bar. May be a Server Function.
   */
  uploadAction?: Action<
    [
      file: File,
      details: FileUploadUploadDetails & FileUploadUploadControls & Rejectable & DraftKeepable,
    ]
  >;
  /**
   * Runs inside the Root's transition when the user removes a file that is uploaded: delete it on the
   * server here. The file is hidden at once; a rejection shows it again. Not called for a file that
   * another one replaces, nor at a form reset.
   */
  removeAction?: Action<[item: FileUploadItem, details: FileUploadRemoveDetails & Rejectable]>;
  /**
   * Form field name: of the files, or with `uploadAction` of the strings it returned, one entry each.
   *
   * @defaultValue the Field's `name`
   */
  name?: string;
  /** The `id` of the form the files belong to, if it is not the one around them. */
  form?: string;
  /**
   * Several files. Each pick, drop or paste adds to the list. Without it a new file replaces the one
   * there.
   *
   * @defaultValue `false`
   */
  multiple?: boolean;
  /**
   * The native `accept` syntax: `"image/*,.pdf"`. Checked for a drop and a paste too. The browser does
   * not know the type of every file (`.heic` on Windows, `.md`): list the extension as well.
   */
  accept?: string;
  /** The largest file, in bytes. */
  maxSize?: number;
  /** The largest number of files. Only with `multiple`. */
  maxFiles?: number;
  /** On a phone, open the camera at once. The native attribute. */
  capture?: "user" | "environment";
  /**
   * At least one file is needed to submit the form.
   *
   * @defaultValue `false`
   */
  required?: boolean;
  /**
   * Nothing can be added or removed, and nothing is submitted. Uploads that run go on.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * The files are shown and submitted; nothing can be added or removed.
   *
   * @defaultValue `false`
   */
  readOnly?: boolean;
  /**
   * What a screen reader is told when files are added, refused, removed or uploaded; the text for
   * `"refused"` is the field's error too. `state` is the one after the event. `null`: nothing.
   *
   * @defaultValue English: `"report.pdf added"`, `"2 files uploaded, 1 not uploaded"`
   */
  announce?: (event: FileUploadAnnouncement, state: FileUploadRootState) => string | null;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, FileUploadRootState>;
}

/** The control's own constraints (design 7): English fallbacks that `Field.Error` replaces. */
const FAILED_MESSAGE = "Remove the files that were not uploaded, or try again.";
const WAIT_MESSAGE = "Wait until the files are uploaded.";

const NONE_REFUSED: readonly FileUploadRefusal[] = [];

/** A button that can take the focus. */
function isUsable(button: HTMLElement | undefined): button is HTMLElement {
  return (
    button?.isConnected === true &&
    (button as HTMLButtonElement).disabled !== true &&
    button.getAttribute("aria-disabled") !== "true"
  );
}

/**
 * Owns the chosen files (design/components/file-upload.md): the list, the limits, the uploads, and
 * what the form gets. The native input of the Trigger always holds the files of the list, so the form
 * data, `required` and a reset are the platform's. Renders no DOM of its own but the hidden inputs of
 * the uploaded files.
 *
 * @see https://ui.funstack.work/components/file-upload
 */
export function FileUploadRoot(props: FileUploadRootProps) {
  const {
    uploadAction,
    removeAction,
    form,
    multiple = false,
    accept,
    maxSize,
    maxFiles,
    capture,
    children,
  } = props;
  const uploads = useMountFixed(
    uploadAction !== undefined,
    isDev &&
      "FileUpload.Root: `uploadAction` was added or removed after the mount. Files are either " +
        "uploaded at once or sent with the form, for as long as the Root is mounted.",
  );
  useDispatchCheck("FileUpload.Root", "uploadAction", uploadAction);
  useDevAdvice(
    maxFiles !== undefined && !multiple,
    isDev && "FileUpload.Root: `maxFiles` has no effect without `multiple`: one file is allowed.",
  );

  // --- The native input ----------------------------------------------------------------------

  /** Kept while an `<Activity>` hides the Trigger, whose input is still in the form. */
  const inputRef = useRef<HTMLInputElement | null>(null);
  /** What the input holds, if the library has written or adopted it. */
  const written = useRef<readonly File[] | null>(null);
  const writeFiles = useCallback((files: readonly File[]): void => {
    const input = inputRef.current;
    // jsdom has no `DataTransfer`.
    if (input === null || typeof DataTransfer === "undefined") return;
    const transfer = new DataTransfer();
    for (const file of files) {
      // A copy (of the handle, not of the bytes): picking a file whose path the input already has
      // fires no `change`, and a copy has no path.
      const { name, type, lastModified } = file;
      transfer.items.add(new File([file], name, { type, lastModified }));
    }
    input.files = transfer.files;
    written.current = [...transfer.files];
  }, []);

  // --- The Field -----------------------------------------------------------------------------

  const isUploading = (): boolean => list.current().some((item) => item.pending);
  const ownMessageNow = (): string => {
    if (!uploads) return "";
    if (list.current().some((item) => item.status === "failed")) return FAILED_MESSAGE;
    if (!isUploading()) return "";
    // A submission of a `Form.Root` waits itself (field-form.md 3.6.2), unless it could not.
    const waits = !wasRefused.current && waitsForUploads(inputRef.current?.form ?? null);
    return waits ? "" : WAIT_MESSAGE;
  };
  /** A submission was refused because of an upload that runs: the message shows from then on. */
  const wasRefused = useRef(false);
  const latestMessage = useLatest(ownMessageNow);
  const ownMessage = useCallback(() => latestMessage.current(), [latestMessage]);
  const isUnfinished = useCallback(
    () => !wasRefused.current && ownMessage() === WAIT_MESSAGE,
    [ownMessage],
  );
  const field = useFieldControl({
    labelable: true,
    name: props.name,
    disabled: props.disabled,
    required: props.required,
    readOnly: props.readOnly,
    component: "FileUpload.Root",
    ownMessage,
    isUnfinished,
  });
  const { name, disabled, required, readOnly, inField } = field;

  // --- The files -----------------------------------------------------------------------------

  const [refused, setRefused] = useState(NONE_REFUSED);
  const refusedRef = useRef(NONE_REFUSED);
  const list = useFileList({
    uploadAction,
    removeAction,
    onFiles: writeFiles,
    onUploaded: (uploaded, failed) => void say({ type: "uploaded", uploaded, failed }),
    failedMessage: FAILED_MESSAGE,
  });
  const { items } = list;
  const pending = list.removing || items.some((item) => item.pending);
  const invalid = field.state?.invalid ?? false;
  const state = useMemo<FileUploadRootState>(
    () => ({ items, refused, pending, disabled, readOnly, required, invalid }),
    [items, refused, pending, disabled, readOnly, required, invalid],
  );
  const limits: FileLimits = { accept, maxSize, maxFiles, multiple };

  /** Tells a screen reader, and returns the text. */
  const say = (event: FileUploadAnnouncement): string | null => {
    const now: FileUploadRootState = {
      ...state,
      items: list.current(),
      refused: refusedRef.current,
      pending: list.removing || isUploading(),
    };
    const text =
      props.announce === undefined
        ? defaultAnnouncement(event, limits)
        : props.announce(event, now);
    if (text !== null && inputRef.current !== null) speak(inputRef.current, text);
    return text;
  };

  const showRefused = (next: readonly FileUploadRefusal[]): void => {
    if (refusedRef.current.length === 0 && next.length === 0) return;
    refusedRef.current = next;
    setRefused(next);
  };

  /** The list has changed by the user, and no event of the input says so. */
  const edited = useRef(false);
  const addFiles = (given: readonly Given[], event: Event | undefined, reason: ChangeReason) => {
    if (given.length === 0) return;
    const { added, refused } = judgeFiles(given, limits, list.current().length);
    showRefused(refused);
    if (added.length > 0) {
      wasRefused.current = false;
      edited.current = event !== undefined;
      list.add(added, !multiple, event, reason);
      say({ type: "added", files: added.map(({ file }) => file) });
    } else {
      // A pick has replaced what the input held.
      writeFiles(list.current().map(({ file }) => file));
    }
    const text = refused.length === 0 ? null : say({ type: "refused", refused });
    field.reportRefusal(text ?? undefined);
    list.start();
  };

  // --- Focus (design 11, collection.md 17.5) --------------------------------------------------

  const registry = useCollectionRegistry("FileUpload.Item", "FileUpload.Root", "files");
  const [removes] = useState(() => new Map<string, HTMLElement>());
  const registerRemove = useCallback(
    (id: string, element: HTMLElement) => {
      removes.set(id, element);
      return () => {
        if (removes.get(id) === element) removes.delete(id);
      };
    },
    [removes],
  );
  const targetOf = useCallback(
    (item: CollectionItem): HTMLElement | null => {
      const button = removes.get(item.value);
      return isUsable(button) ? button : null;
    },
    [removes],
  );
  useFocusRepair({ registry, containerRef: inputRef, targetOf, handOverOnRegister: false });

  // --- What the parts call -------------------------------------------------------------------

  const mounted = useMounted();
  /** The number of resets: a folder that was being read is not added after one. */
  const resets = useRef(0);
  const takes = (): boolean => !disabled && !readOnly;
  /** The message on the input, outside a Field, where nobody else writes it. */
  const ownWritten = useRef("");
  /** Shows why the form is not sent, as the browser does after a submit that it refused. */
  const showRefusal = (): void => {
    const input = inputRef.current;
    if (input === null) return;
    // The commit that writes it may be to come.
    if (ownMessage() !== "") input.setCustomValidity((ownWritten.current = ownMessage()));
    reportAttempt(input);
  };
  /** The inputs of the uploads' strings, by the item's id. Kept while an `<Activity>` hides them. */
  const [hidden] = useState(() => new Map<string, HTMLInputElement>());
  const registerInput = useCallback(
    (input: HTMLInputElement | null) => {
      if (input !== null) hidden.set(input.dataset["item"]!, input);
    },
    [hidden],
  );
  const handlers = useLatest({
    isBusy: () => !disabled && isUploading(),
    wait: (onEnd: (isSent: boolean) => void) =>
      list.wait((result) => {
        if (result === "cleared") return onEnd(false);
        // Nobody can have changed it since the unmount, and nothing can show here.
        if (!mounted.current) return onEnd(result === "uploaded");
        // The user may have removed the only file of a `required` field.
        const isSent = result === "uploaded" && inputRef.current?.validity.valid !== false;
        onEnd(isSent);
        if (!isSent) handlers.current.showRefusal();
      }),
    refuse: () => {
      wasRefused.current = true;
      showRefusal();
    },
    showRefusal,
    submitted: (input: HTMLInputElement, event: SubmitEvent): void => {
      const { form } = input;
      if (!uploads || form === null || event.target !== form || !list.flush()) return;
      // The browser has judged the input without what was rendered just now.
      const isJudged =
        !form.noValidate && (event.submitter as HTMLButtonElement | null)?.formNoValidate !== true;
      if (!isJudged || input.disabled || readOnly || ownMessage() === "") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      wasRefused.current = true;
      showRefusal();
    },
    takes,
    attach: (input: HTMLInputElement): void => {
      if (inputRef.current === input) return;
      inputRef.current = input;
      if (uploads) registerUploadControl(input, control);
      const files = list.current().map(({ file }) => file);
      if (files.length > 0) {
        writeFiles(files);
      } else if (input.files !== null && input.files.length > 0) {
        // Chosen before hydration, or restored by the browser.
        written.current = [...input.files];
        addFiles(
          written.current.map((file) => ({ file, path: "" })),
          undefined,
          "platform",
        );
      }
    },
    picked: (input: HTMLInputElement, event: Event): void => {
      const files = [...(input.files ?? [])];
      const held = written.current;
      // React may replay, at hydration, the event of a pick that was adopted.
      if (held?.length === files.length && files.every((file, i) => file === held[i])) return;
      if (!takes() || files.length === 0) {
        writeFiles(list.current().map(({ file }) => file));
        return;
      }
      addFiles(
        files.map((file) => ({ file, path: "" })),
        event,
        "activate",
      );
    },
    refused: (input: HTMLInputElement): void => {
      // Not for a script's check, which can come at any time (field-form.md 2.5).
      if (inField && isUnfinished() && isAttempt(input)) wasRefused.current = true;
    },
    dropped: (transfer: DataTransfer, event: Event): void => {
      const given = readDrop(transfer, multiple);
      if (!("then" in given)) {
        addFiles(given, event, "activate");
        return;
      }
      const before = resets.current;
      void given.then((files) => {
        if (!mounted.current || resets.current !== before || !handlers.current.takes()) return;
        handlers.current.add(files, event);
      });
    },
    add: (given: readonly Given[], event: Event): void => addFiles(given, event, "activate"),
    remove: (id: string, event: Event): void => {
      if (!takes()) return;
      const item = list.current().find((other) => other.id === id);
      if (item === undefined) return;
      edited.current = true;
      showRefused(NONE_REFUSED);
      field.reportRefusal(undefined);
      list.remove(id, event);
      say({ type: "removed", files: [item.file] });
      list.start();
    },
    retry: (id: string, event: Event): void => {
      if (!takes()) return;
      // The Retry goes: the focus is moved before it takes the focus with it.
      const element = registry.items.get(id)?.element;
      const active = element?.ownerDocument.activeElement ?? null;
      if (element?.contains(active) === true) {
        const button = removes.get(id);
        const visible = matchesFocusVisible(active!);
        const target = isUsable(button) ? button : inputRef.current;
        if (target !== null) focusElement(target, { focusVisible: visible });
      }
      wasRefused.current = false;
      list.retry(id, event);
    },
  });
  const control = useMemo<UploadControl>(
    () => ({
      isBusy: () => handlers.current.isBusy(),
      inputs: () => {
        for (const [id, input] of hidden) if (!input.isConnected) hidden.delete(id);
        return hidden;
      },
      wait: (onEnd) => handlers.current.wait(onEnd),
      refuse: () => handlers.current.refuse(),
    }),
    [handlers, hidden],
  );
  const stable = useMemo(
    () => ({
      attachInput: (input: HTMLInputElement) => {
        handlers.current.attach(input);
        triggers.current += 1;
        // Before the listeners of the form, so that they read the files as they are now.
        const root = input.getRootNode();
        const onSubmit = (event: Event): void =>
          handlers.current.submitted(input, event as SubmitEvent);
        root.addEventListener("submit", onSubmit, true);
        return () => {
          root.removeEventListener("submit", onSubmit, true);
          triggers.current -= 1;
          if (!isDev) return;
          // Not when an `<Activity>` hides it, nor at the unmount of the Root.
          queueMicrotask(() => {
            if (triggers.current > 0 || !mounted.current || input.isConnected) return;
            console.error(
              "FileUpload.Root: its FileUpload.Trigger was removed. The file input in it holds the " +
                "files, so the form gets none of them. Keep the Trigger, and hide it with CSS.",
            );
          });
        };
      },
      picked: (input: HTMLInputElement, event: Event) => handlers.current.picked(input, event),
      refused: (input: HTMLInputElement) => handlers.current.refused(input),
      dropped: (transfer: DataTransfer, event: Event) => handlers.current.dropped(transfer, event),
      pasted: (files: readonly File[], event: Event) =>
        handlers.current.add(
          files.map((file) => ({ file, path: "" })),
          event,
        ),
      takes: () => handlers.current.takes(),
      isOwnInput: (node: EventTarget) => node === inputRef.current,
      remove: (id: string, event: Event) => handlers.current.remove(id, event),
      retry: (id: string, event: Event) => handlers.current.retry(id, event),
    }),
    [handlers, mounted],
  );

  /** The mounted Triggers. */
  const triggers = useRef(0);
  useEffect(() => {
    if (!isDev || triggers.current === 1) return;
    console.error(
      triggers.current === 0
        ? "FileUpload.Root: no FileUpload.Trigger inside. It has the file input that holds the " +
            "files, and is the way to choose files without dragging."
        : "FileUpload.Root: two FileUpload.Trigger parts inside. Render one: its file input holds " +
            "the files.",
    );
  }, []);

  // A reset empties the native input itself. Every file leaves; `removeAction` is not called.
  useFormReset(inputRef, () => {
    resets.current += 1;
    wasRefused.current = false;
    edited.current = false;
    list.clear();
    showRefused(NONE_REFUSED);
    field.reportRefusal(undefined);
  });

  // --- The form ------------------------------------------------------------------------------

  // What the form gets, and what blocks it, has changed: after the commit that wrote it.
  const signature = items
    .map(({ id, status, pending }) => `${id}:${pending ? "pending" : status}`)
    .join();
  const takeEdit = (): boolean => {
    const was = edited.current;
    edited.current = false;
    return was;
  };
  // The strings of the uploads are not there yet, so the form's data does not show the edit.
  useFieldValueChange(signature, takeEdit, { name: uploads ? undefined : name, attempts: true });
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (inField || input === null) return;
    const message = readOnly ? "" : ownMessage();
    if (message === ownWritten.current) return;
    ownWritten.current = message;
    input.setCustomValidity(message);
  }, [inField, readOnly, signature, ownMessage]);

  // Until hydration the input has the name, so that a form posted before it has the files (design 10).
  const hydrating = useHydratedMount();
  const { id, ref } = field;
  const describedBy = field.attributes["aria-describedby"];
  const ariaInvalid = field.attributes["aria-invalid"];
  const input = useMemo<FileUploadInputProps>(
    () => ({
      id,
      ref,
      describedBy,
      ariaInvalid,
      inField,
      name: uploads && !hydrating ? undefined : name,
      form,
      multiple,
      accept,
      capture,
      // A read-only control does not block a submission (conventions 3.6.1 rule 5).
      required: required && !readOnly,
      disabled,
    }),
    [
      id,
      ref,
      describedBy,
      ariaInvalid,
      inField,
      uploads,
      hydrating,
      name,
      form,
      multiple,
      accept,
      capture,
      required,
      readOnly,
      disabled,
    ],
  );

  const { urlOf } = list;
  const { registerItem } = registry;
  const context = useMemo<FileUploadContextValue>(
    () => ({ ...stable, state, input, urlOf, registerItem, registerRemove }),
    [stable, state, input, urlOf, registerItem, registerRemove],
  );

  return (
    <FileUploadContext value={context}>
      {uploads &&
        name !== undefined &&
        items.map(({ id, pending, value }) =>
          // One for an upload that runs, too: its place in the data of a submission that waits.
          value === undefined && !pending ? null : (
            <input
              key={id}
              ref={registerInput}
              data-item={id}
              type="hidden"
              name={name}
              form={form}
              value={value ?? ""}
              disabled={disabled || value === undefined}
            />
          ),
        )}
      {resolveStateValue(children, state)}
    </FileUploadContext>
  );
}

FileUploadRoot.displayName = "FileUploadRoot";
