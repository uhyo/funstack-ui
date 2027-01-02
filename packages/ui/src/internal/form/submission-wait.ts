// Directive-free: what a `Form.Root` knows of the uploads in it (design/components/field-form.md
// 3.6.2). A `FileUpload` with an `uploadAction` registers here by its file input, so the Form finds the
// ones that are its own at the submit, and has none of their code.

import { elementsOf } from "./submission-attempt.js";

/** The uploads that a submission waits for. */
export interface UploadWait {
  /** What the form gets for a file that `entries` named, now; `undefined`: nothing. */
  readonly valueOf: (id: string) => string | undefined;
  /** The submission does not need them any more. */
  readonly leave: () => void;
}

export interface UploadControl {
  /** Uploads run, and the form gets their values (not while disabled). */
  readonly isBusy: () => boolean;
  /** The hidden inputs of the files by the file's id: also of the ones that have no value yet. */
  readonly inputs: () => Iterable<readonly [id: string, input: HTMLInputElement]>;
  /**
   * Waits for the uploads that run now. `onEnd` is called once, in the task in which the last one
   * ended. `false`: the submission must not be sent. The control has shown why, or was reset.
   */
  readonly wait: (onEnd: (isSent: boolean) => void) => UploadWait;
  /** A submission that cannot wait: shows that the user has to. */
  readonly refuse: () => void;
}

const controls = new WeakMap<Element, UploadControl>();

/** Registers a control by its file input. For good: uploads go on while an `<Activity>` hides it. */
export function registerUploadControl(input: HTMLInputElement, control: UploadControl): void {
  controls.set(input, control);
}

const waiting = new WeakSet<HTMLFormElement>();

/** Whether a submission of `form` waits for uploads (a `Form.Root` with a function action). */
export const waitsForUploads = (form: HTMLFormElement | null): boolean =>
  form !== null && waiting.has(form);

export function setWaitsForUploads(form: HTMLFormElement, waits: boolean): void {
  if (waits) waiting.add(form);
  else waiting.delete(form);
}

/** The controls of `form` whose uploads run. */
export function busyUploads(form: HTMLFormElement): UploadControl[] {
  const busy: UploadControl[] = [];
  for (const element of elementsOf(form)) {
    const control = controls.get(element);
    if (control?.isBusy() === true) busy.push(control);
  }
  return busy;
}

/** The data of a form at a submit, with a place for each file that has no value yet. */
export interface UnfinishedData {
  /** The data with the values that the files have now. */
  readonly fill: (valueOf: (control: UploadControl, id: string) => string | undefined) => FormData;
  /** Without the files of the controls. */
  readonly others: FormData;
  /** The files of the controls, by their places. */
  readonly places: ReadonlySet<string>;
}

let nextPlace = 0;
/** The place of a file: the same at every submit. */
const placeIds = new WeakMap<UploadControl, number>();

/**
 * Reads the data of `form` with every file of `busy` in its place among the other entries: an
 * app can have inputs of the same name (the files that a record has already), and a repeat is
 * compared entry by entry.
 */
export function readUnfinished(
  form: HTMLFormElement,
  submitter: HTMLElement | null,
  busy: readonly UploadControl[],
): UnfinishedData {
  const places = new Map<string, readonly [UploadControl, string]>();
  const restore: (() => void)[] = [];
  for (const control of busy) {
    let key = placeIds.get(control);
    if (key === undefined) placeIds.set(control, (key = ++nextPlace));
    for (const [id, input] of control.inputs()) {
      const place = `fsui-upload-${key}-${id}`;
      const { value, disabled } = input;
      places.set(place, [control, id]);
      input.value = place;
      input.disabled = false;
      restore.push(() => {
        input.value = value;
        input.disabled = disabled;
      });
    }
  }
  let data: FormData;
  try {
    data = new FormData(form, submitter);
  } finally {
    for (const undo of restore) undo();
  }
  const fill: UnfinishedData["fill"] = (valueOf) => {
    const filled = new FormData();
    for (const [name, entry] of data) {
      const place = typeof entry === "string" ? places.get(entry) : undefined;
      const value = place === undefined ? entry : valueOf(...place);
      if (value !== undefined) filled.append(name, value);
    }
    return filled;
  };
  return { fill, others: fill(() => undefined), places: new Set(places.keys()) };
}
