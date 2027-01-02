"use client";
import { useState } from "react";
import type { UploadControl, UploadWait } from "../internal/form/submission-wait.js";

/** A submission that is not called yet: its uploads run, or one before it waits for its own. */
export interface WaitingSubmission {
  /** The controls whose uploads run; empty: it waits for its turn only. */
  readonly busy: readonly UploadControl[];
  /** After the ones before it (`whilePending="ignore"`). */
  readonly inOrder: boolean;
  /** Its uploads have ended: what the form gets for their files. Before `send`. */
  readonly onUploaded: (
    valueOf: (control: UploadControl, id: string) => string | undefined,
  ) => void;
  /** Its turn. */
  readonly send: () => void;
  /** An upload failed, or the form was reset: it is not sent. */
  readonly onDrop: () => void;
}

export interface WaitingSubmissions {
  /** A submission made now waits behind another one. */
  readonly isOrdered: () => boolean;
  readonly add: (submission: WaitingSubmission) => void;
  /** The user emptied the form. One that only waits for its turn has all its data, and is sent. */
  readonly withdraw: () => void;
}

interface Entry {
  readonly submission: WaitingSubmission;
  readonly waits: Map<UploadControl, UploadWait>;
  uploaded: boolean;
}

function createWaitingSubmissions(onCount: (count: number) => void): WaitingSubmissions {
  const queue = new Set<Entry>();
  const leave = ({ waits }: Entry): void => {
    for (const wait of waits.values()) wait.leave();
    waits.clear();
  };
  const advance = (): void => {
    let isBlocked = false;
    for (const entry of [...queue]) {
      const { inOrder, send } = entry.submission;
      if (entry.uploaded && !(inOrder && isBlocked)) {
        queue.delete(entry);
        send();
      } else if (inOrder) {
        isBlocked = true;
      }
    }
    onCount(queue.size);
  };
  const drop = (entry: Entry): void => {
    queue.delete(entry);
    leave(entry);
    entry.submission.onDrop();
    advance();
  };
  return {
    isOrdered: () => [...queue].some(({ submission }) => submission.inOrder),
    add: (submission) => {
      const { busy, onUploaded } = submission;
      const waits = new Map<UploadControl, UploadWait>();
      const entry: Entry = { submission, waits, uploaded: busy.length === 0 };
      let left = busy.length;
      queue.add(entry);
      for (const control of busy) {
        const onEnd = (isSent: boolean): void => {
          if (!queue.has(entry)) return;
          if (!isSent) return drop(entry);
          left -= 1;
          if (left > 0) return;
          entry.uploaded = true;
          onUploaded((owner, id) => waits.get(owner)?.valueOf(id));
          leave(entry);
          advance();
        };
        waits.set(control, control.wait(onEnd));
      }
      onCount(queue.size);
    },
    withdraw: () => {
      for (const entry of [...queue]) if (!entry.uploaded) drop(entry);
    },
  };
}

/**
 * The submissions of a `Form.Root` that wait for uploads (design/components/field-form.md 3.6.2), and
 * whether there is one. Outside any transition: an upload can take minutes, and would hold every
 * transition of the app. They go on after the form's unmount.
 */
export function useWaitingSubmissions(): readonly [boolean, WaitingSubmissions] {
  const [count, setCount] = useState(0);
  const [submissions] = useState(() => createWaitingSubmissions(setCount));
  return [count > 0, submissions];
}
