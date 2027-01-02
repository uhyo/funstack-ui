"use client";
import {
  addTransitionType,
  useCallback,
  useInsertionEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { createActionDetails } from "../internal/action/action-details.js";
import { isCancellation, useActionErrorReport } from "../internal/action/action-error.js";
import { commitWithAction } from "../internal/action/action-scope.js";
import { callAction, failureOf, isKeptDraft } from "../internal/action/call-action.js";
import type { KeepDraftRecord } from "../internal/action/call-action.js";
import { isThenable } from "../internal/action/is-thenable.js";
import { useActionTrigger } from "../internal/action/use-action-trigger.js";
import { useConnected } from "../internal/action/use-connected.js";
import { useMounted } from "../internal/action/use-mounted.js";
import { useTurns } from "../internal/action/use-turns.js";
import { transitionTypes } from "../internal/transition-types.js";
import type { UploadWait } from "../internal/form/submission-wait.js";
import type { ActionDetails, ChangeReason } from "../internal/types.js";
import { useLatest } from "../internal/use-latest.js";
import type { GivenFile } from "./file-rules.js";
import type {
  FileUploadItem,
  FileUploadRootProps,
  FileUploadUploadControls,
  FileUploadUploadDetails,
} from "./file-upload-root.js";

/** Uploads that run at once (design/components/file-upload.md 6 rule 1). */
const AT_ONCE = 3;

const REMOVE_TYPES = transitionTypes("file-upload", "remove");

/** A file of the list. */
interface Entry {
  readonly item: FileUploadItem;
  /** Its `removeAction` runs: it is in no list until that is rejected. */
  readonly hidden: boolean;
}

type UploadAction = NonNullable<FileUploadRootProps["uploadAction"]>;

/** An upload that waits or runs. The action is the one of the act that asked for it. */
interface Job {
  readonly action: UploadAction;
  readonly details: FileUploadUploadDetails;
  readonly controller: AbortController;
  running: boolean;
}

/** A submission that waits for the uploads that ran at the submit (field-form.md 3.6.2). */
interface Wait {
  readonly uploads: readonly string[];
  readonly onEnd: (result: "uploaded" | "failed" | "cleared") => void;
}

export interface FileListOptions {
  readonly uploadAction: UploadAction | undefined;
  readonly removeAction: FileUploadRootProps["removeAction"];
  /** The files of the list have changed, in the task of the change (the native input follows). */
  readonly onFiles: (files: readonly File[]) => void;
  /** The last running upload has ended. */
  readonly onUploaded: (uploaded: number, failed: number) => void;
  /** What an upload says that failed without an error and that no list can show. */
  readonly failedMessage: string;
}

export interface FileList {
  /** The files shown, without the ones whose removal runs. */
  readonly items: readonly FileUploadItem[];
  /** The same, as of now (handlers only). */
  readonly current: () => readonly FileUploadItem[];
  /** A `removeAction` runs. */
  readonly removing: boolean;
  /** Stable. Puts the files at the end, or, with `replace`, in place of all there are. */
  readonly add: (
    given: readonly GivenFile[],
    replace: boolean,
    event: Event | undefined,
    reason: ChangeReason,
  ) => void;
  /** Stable. Starts the uploads that may start: after `add` and `remove`, and what follows them. */
  readonly start: () => void;
  /** Stable. The user removes a file. */
  readonly remove: (id: string, event: Event) => void;
  /** Stable. Uploads a failed file again. */
  readonly retry: (id: string, event: Event) => void;
  /** Stable. Every file leaves (a form reset). */
  readonly clear: () => void;
  /**
   * Stable. Waits for the uploads that run now: `onEnd` is called once, in the task in which the last
   * one has ended or one has failed. They go on after the unmount, until `leave`.
   */
  readonly wait: (onEnd: Wait["onEnd"]) => UploadWait;
  /**
   * Stable. Renders the list as of now, for a submission that reads the form in this task; whether
   * something had not been rendered.
   */
  readonly flush: () => boolean;
  /** Stable. The object URL of an item's file, until the item leaves. */
  readonly urlOf: (id: string) => string | null;
}

const NO_ENTRIES: readonly Entry[] = [];

function shownOf(entries: readonly Entry[]): readonly FileUploadItem[] {
  return entries.filter((entry) => !entry.hidden).map((entry) => entry.item);
}

/**
 * The files of a `FileUpload.Root` and their uploads (design/components/file-upload.md 3, 6, 8).
 *
 * The list is urgent state, as the Toast queue: an upload can take minutes, and a React transition
 * would hold every other one of the app for so long. `entriesRef` is the list as of now; every write
 * is a whole list, so that a transition update among them (a file that comes back) cannot put an
 * older one on top.
 */
export function useFileList(options: FileListOptions): FileList {
  const latest = useLatest(options);
  const [entries, setEntries] = useState(NO_ENTRIES);
  const entriesRef = useRef(NO_ENTRIES);
  const [jobs] = useState(() => new Map<string, Job>());
  const [urls] = useState(() => new Map<string, string>());
  const nextId = useRef(0);
  const ended = useRef({ uploaded: 0, failed: 0 });
  const report = useActionErrorReport("FileUpload.Root", useConnected());
  const turns = useTurns("FileUpload.Root", "removeAction");
  const trigger = useActionTrigger({
    part: "FileUpload.Root",
    turns: { of: turns, keep: "all" },
    consumer: { prop: "removeAction", action: options.removeAction },
  });
  const { pending: removing } = trigger;
  const latestTrigger = useLatest(trigger);

  /** The reports of the actions, applied once per frame. */
  const progress = useRef({ frame: 0, values: new Map<string, number>() });

  const [queue] = useState(() => {
    const write = (next: readonly Entry[]): void => {
      entriesRef.current = next;
      setEntries(next);
    };
    /** Changes an item, if it is still in the list. */
    const change = (id: string, patch: Partial<FileUploadItem>): void => {
      write(
        entriesRef.current.map((entry) =>
          entry.item.id === id ? { ...entry, item: { ...entry.item, ...patch } } : entry,
        ),
      );
    };
    const drop = (id: string): void => {
      cancel(id);
      const url = urls.get(id);
      if (url !== undefined) URL.revokeObjectURL(url);
      urls.delete(id);
      write(entriesRef.current.filter((entry) => entry.item.id !== id));
    };
    const waits = new Set<Wait>();
    /** Tells the submissions whose uploads have ended. */
    const endWaits = (): void => {
      for (const wait of [...waits]) {
        const hasFailed = entriesRef.current.some(
          ({ item }) => item.status === "failed" && wait.uploads.includes(item.id),
        );
        if (!hasFailed && wait.uploads.some((id) => jobs.has(id))) continue;
        // Another one may have been told of a reset meanwhile.
        if (waits.delete(wait)) wait.onEnd(hasFailed ? "failed" : "uploaded");
      }
    };
    /** After the unmount: the uploads that nobody waits for end. */
    const cancelUnwanted = (): void => {
      const wanted = new Set([...waits].flatMap((wait) => wait.uploads));
      for (const id of [...jobs.keys()]) if (!wanted.has(id)) cancel(id);
    };
    let isDisposed = false;
    /** Ends the upload of a file that is not wanted any more: its result is dropped. */
    const cancel = (id: string): void => {
      const job = jobs.get(id);
      if (job === undefined) return;
      jobs.delete(id);
      progress.current.values.delete(id);
      job.controller.abort();
    };

    const writeProgress = (): void => {
      const { values } = progress.current;
      progress.current = { frame: 0, values: new Map() };
      write(
        entriesRef.current.map((entry) => {
          const value = values.get(entry.item.id);
          if (value === undefined || value === entry.item.progress) return entry;
          return { ...entry, item: { ...entry.item, progress: value } };
        }),
      );
    };
    const reportProgress = (id: string, loaded: number, total: number): void => {
      const ratio = total > 0 ? loaded / total : 1;
      // Not for a job that has ended or was cancelled.
      if (Number.isNaN(ratio) || jobs.get(id)?.running !== true) return;
      const { current } = progress;
      current.values.set(id, Math.min(Math.max(ratio, 0), 1));
      if (current.frame === 0) current.frame = requestAnimationFrame(writeProgress);
    };

    const start = (id: string, file: File, job: Job): void => {
      job.running = true;
      const kept: KeepDraftRecord = { message: undefined, uncounted: true };
      let value: unknown;
      /** The call is over; `null`: the file was removed meanwhile, and nobody waits for the result. */
      const end = (patch: Partial<FileUploadItem> | null): void => {
        if (jobs.get(id) !== job) return;
        jobs.delete(id);
        progress.current.values.delete(id);
        if (patch === null) {
          drop(id);
        } else {
          ended.current[patch.status === "uploaded" ? "uploaded" : "failed"] += 1;
          change(id, { ...patch, pending: false, progress: null });
        }
        pump();
      };
      const succeeded = (): void => {
        end({ status: "uploaded", value: typeof value === "string" ? value : undefined });
      };
      const refused = (error: unknown): void => {
        // A cancelled upload fails as its client likes, and that is not the user's business.
        if (jobs.get(id) !== job) return;
        const failure = failureOf(error);
        // `details.reject()`: the action has dealt with the file.
        const keeps = isKeptDraft(error);
        // A submission waited for it, and there is no list to show the failure in.
        const isUnseen = isDisposed && keeps && (failure === null || isCancellation(failure.error));
        end(keeps ? { status: "failed", message: kept.message } : null);
        if (isUnseen) report(new Error(kept.message ?? latest.current.failedMessage));
        else if (failure !== null) report(failure.error);
      };
      let called: Promise<void> | undefined;
      try {
        called = callAction(
          "FileUpload.Root",
          job.details,
          (details) => {
            const result = job.action(file, details as Parameters<UploadAction>[1]);
            if (!isThenable(result)) {
              value = result;
              return undefined;
            }
            return Promise.resolve(result).then((resolved) => {
              value = resolved;
            });
          },
          kept,
        );
      } catch (error) {
        refused(error);
        return;
      }
      if (called === undefined) succeeded();
      else void called.then(succeeded, refused);
    };

    /** Every upload that could start has started. Then what follows the ones that ended. */
    const pump = (): void => {
      if (pumping) return;
      startUploads();
      if (jobs.size === 0) {
        const { uploaded, failed } = ended.current;
        ended.current = { uploaded: 0, failed: 0 };
        if (uploaded + failed > 0) latest.current.onUploaded(uploaded, failed);
      }
      endWaits();
    };
    // An action that returns no promise ends, and asks again, inside the loop below.
    let pumping = false;
    /** Starts what may start, in the order of the list. */
    const startUploads = (): void => {
      pumping = true;
      try {
        for (;;) {
          let running = 0;
          for (const job of jobs.values()) if (job.running) running += 1;
          if (running >= AT_ONCE) return;
          const next = entriesRef.current.find(({ item }) => jobs.get(item.id)?.running === false);
          if (next === undefined) return;
          const { id, file } = next.item;
          change(id, { status: "uploading" });
          start(id, file, jobs.get(id)!);
        }
      } finally {
        pumping = false;
      }
    };

    const enqueue = (
      { id, file }: FileUploadItem,
      event: Event | undefined,
      reason: ChangeReason,
    ): void => {
      const action = latest.current.uploadAction;
      if (action === undefined) return;
      const controller = new AbortController();
      const controls: FileUploadUploadControls = {
        signal: controller.signal,
        reportProgress: (loaded, total = file.size) => reportProgress(id, loaded, total),
      };
      const details: FileUploadUploadDetails = createActionDetails(event, { reason }, controls);
      jobs.set(id, { action, details, controller, running: false });
    };

    const filesChanged = (): void => {
      latest.current.onFiles(shownOf(entriesRef.current).map((item) => item.file));
    };

    const clear = (): void => {
      for (const { item } of entriesRef.current) drop(item.id);
      ended.current = { uploaded: 0, failed: 0 };
      filesChanged();
      for (const wait of [...waits]) if (waits.delete(wait)) wait.onEnd("cleared");
    };

    return {
      add: (
        given: readonly GivenFile[],
        replace: boolean,
        event: Event | undefined,
        reason: ChangeReason,
      ): void => {
        if (given.length === 0) return;
        if (replace) for (const { item } of entriesRef.current) drop(item.id);
        const uploads = latest.current.uploadAction !== undefined;
        const items = given.map(({ file, path }): FileUploadItem => {
          nextId.current += 1;
          return {
            id: String(nextId.current),
            file,
            path,
            status: uploads ? "waiting" : "selected",
            pending: uploads,
            progress: null,
            value: undefined,
            message: undefined,
          };
        });
        write([...entriesRef.current, ...items.map((item) => ({ item, hidden: false }))]);
        for (const item of items) enqueue(item, event, reason);
        filesChanged();
      },
      start: pump,
      retry: (id: string, event: Event): void => {
        const entry = entriesRef.current.find(({ item }) => item.id === id);
        if (entry?.item.status !== "failed") return;
        enqueue(entry.item, event, "activate");
        if (!jobs.has(id)) return;
        change(id, { status: "waiting", pending: true, message: undefined });
        pump();
      },
      remove: (id: string, event: Event): void => {
        const entry = entriesRef.current.find(({ item }) => item.id === id);
        if (entry === undefined || entry.hidden) return;
        const { removeAction } = latest.current;
        if (entry.item.status !== "uploaded" || removeAction === undefined) {
          drop(id);
          filesChanged();
          return;
        }
        const show = (hidden: boolean): void => {
          // A reset or another file in its place: it does not come back.
          if (!entriesRef.current.some(({ item }) => item.id === id)) return;
          write(
            entriesRef.current.map((other) =>
              other.item.id === id ? { ...other, hidden } : other,
            ),
          );
          filesChanged();
        };
        show(true);
        const details: ActionDetails = createActionDetails(event, {});
        latestTrigger.current.run(
          () => {
            // In the commit that ends the action, as a tag that comes back (tag-group.md 3).
            const failed = (): void => commitWithAction(() => show(false));
            let result: unknown;
            try {
              result = callAction("FileUpload.Root", details, (d) => removeAction(entry.item, d));
            } catch (error) {
              failed();
              throw error;
            }
            if (isThenable(result)) result.then(() => drop(id), failed);
            else drop(id);
            return result;
          },
          undefined,
          () => {
            for (const type of REMOVE_TYPES) addTransitionType(type);
          },
        );
      },
      clear,
      wait: (onEnd: Wait["onEnd"]): UploadWait => {
        const wait: Wait = { uploads: [...jobs.keys()], onEnd };
        waits.add(wait);
        return {
          valueOf: (id) => shownOf(entriesRef.current).find((item) => item.id === id)?.value,
          leave: () => {
            waits.delete(wait);
            if (isDisposed) cancelUnwanted();
          },
        };
      },
      /** At the unmount: nobody can see a result any more, and only a submission can send one. */
      dispose: (): void => {
        isDisposed = true;
        cancelAnimationFrame(progress.current.frame);
        cancelUnwanted();
        for (const url of urls.values()) URL.revokeObjectURL(url);
        urls.clear();
      },
      urlOf: (id: string): string | null => {
        const entry = entriesRef.current.find(({ item }) => item.id === id);
        // jsdom has no object URLs.
        if (entry === undefined || typeof URL.createObjectURL !== "function") return null;
        let url = urls.get(id);
        if (url === undefined) urls.set(id, (url = URL.createObjectURL(entry.item.file)));
        return url;
      },
    };
  });

  // The cleanup of an insertion effect: not when an `<Activity>` hides the Root, as uploads go on
  // there, and also at the unmount of a hidden one (design 8). A microtask, because an `abort`
  // listener of the app may set state, which React does not allow in the cleanup.
  const mounted = useMounted();
  useInsertionEffect(
    () => () =>
      queueMicrotask(() => {
        if (!mounted.current) queue.dispose();
      }),
    [mounted, queue],
  );

  const items = useMemo(() => shownOf(entries), [entries]);
  const current = useCallback(() => shownOf(entriesRef.current), []);
  const rendered = useLatest(entries);
  const flush = useCallback((): boolean => {
    if (rendered.current === entriesRef.current) return false;
    // A plain one: the form is read in this task (conventions 5.5).
    flushSync(() => setEntries(entriesRef.current));
    return true;
  }, [rendered]);
  const { add, start, remove, retry, clear, wait, urlOf } = queue;
  return { items, current, removing, add, start, remove, retry, clear, wait, flush, urlOf };
}
