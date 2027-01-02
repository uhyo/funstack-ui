// No directive: one set of window listeners with no React (conventions 7.1). A drag with files over
// the page, its drop, and a paste, for every mounted `FileUpload.DropZone`
// (design/components/file-upload.md 3). On the window, so that a handler of the app, which runs
// before, can take the event for itself (`preventDefault()`), and a drop that misses is cancelled.

export interface DropTarget {
  readonly element: Element;
  /** It takes files now: not disabled, not read-only. */
  readonly takes: () => boolean;
  /** The Trigger's input: a drop on it is the zone's (a folder is read), not the browser's. */
  readonly isOwnInput: (node: EventTarget) => boolean;
  /** A drag with files is over the page (`dragging`), and over this target (`over`). */
  readonly onDrag: (dragging: boolean, over: boolean) => void;
  readonly onDrop: (transfer: DataTransfer, event: DragEvent) => void;
  readonly onPaste: (files: readonly File[], event: ClipboardEvent) => void;
}

interface Watch {
  readonly targets: Set<DropTarget>;
  readonly stop: () => void;
}

const watches = new Map<Window, Watch>();

/** The innermost target that the event happened in. */
function targetOf(event: Event, targets: ReadonlySet<DropTarget>): DropTarget | null {
  return innermost(event.composedPath(), targets);
}

function innermost(
  path: Iterable<EventTarget>,
  targets: ReadonlySet<DropTarget>,
): DropTarget | null {
  for (const node of path) {
    for (const target of targets) if (target.element === node) return target;
  }
  return null;
}

/** The focused element and what contains it, out of shadow roots too. */
function* focusPath(doc: Document): Generator<Node> {
  let node: Node | null = doc.activeElement;
  for (;;) {
    const inner: Element | null = (node as Element | null)?.shadowRoot?.activeElement ?? null;
    if (inner === null) break;
    node = inner;
  }
  for (; node !== null; node = node instanceof ShadowRoot ? node.host : node.parentNode) yield node;
}

/** A file input of the page that takes the drop itself. */
function isFileInput(event: Event, targets: ReadonlySet<DropTarget>): boolean {
  const node = event.composedPath()[0] as HTMLInputElement | undefined;
  if (node?.localName !== "input" || node.type !== "file" || node.disabled) return false;
  return targetOf(event, targets)?.isOwnInput(node) !== true;
}

/** The text is only the names of `files`: what a file manager puts beside the files it copies. */
function isNames(text: string, files: readonly File[]): boolean {
  const names = new Set(files.map((file) => file.name));
  return text.split(/[\r\n]+/).every((line) => line === "" || names.has(line));
}

function watch(view: Window): Watch {
  const targets = new Set<DropTarget>();
  /** The element that the drag entered last: when it leaves that one, it has left the page. */
  let entered: EventTarget | undefined;
  /**
   * A drag that began on this page: a picture of it "has files" too, and is not one the user chose.
   * `event` tells whether a listener cancelled it: then there is no drag, and no `dragend`.
   */
  let own: { readonly event: Event; readonly source: Node } | null = null;

  const show = (dragging: boolean, over: DropTarget | null): void => {
    for (const target of targets) target.onDrag(dragging && target.takes(), target === over);
  };
  const hasFiles = (event: DragEvent): boolean =>
    own?.event.defaultPrevented !== false && event.dataTransfer?.types.includes("Files") === true;

  const onStart = (event: Event): void => {
    own = { event, source: event.composedPath()[0] as Node };
  };
  const onOwnEnd = (): void => {
    own = null;
  };
  // A source that left the page fires no `dragend`, but the pointer moves again after the drag.
  const onMove = (): void => {
    if (own?.source.isConnected === false) own = null;
  };
  const onOver = (event: DragEvent): void => {
    if (!hasFiles(event)) return;
    if (event.type === "dragenter") entered = event.composedPath()[0];
    const taken = event.defaultPrevented || isFileInput(event, targets);
    const target = taken ? null : targetOf(event, targets);
    const over = target?.takes() === true ? target : null;
    if (!taken) {
      event.preventDefault();
      event.dataTransfer!.dropEffect = over === null ? "none" : "copy";
    }
    show(true, over);
  };
  const onLeave = (event: DragEvent): void => {
    // `dragenter` of the next element comes first.
    if (event.composedPath()[0] === entered) show(false, null);
  };
  const onDrop = (event: DragEvent): void => {
    show(false, null);
    if (!hasFiles(event) || event.defaultPrevented || isFileInput(event, targets)) return;
    event.preventDefault();
    const target = targetOf(event, targets);
    if (target?.takes() === true) target.onDrop(event.dataTransfer!, event);
  };
  const onPaste = (event: ClipboardEvent): void => {
    const data = event.clipboardData;
    // Firefox fires it where the caret is, which a focused button does not move.
    const target = targetOf(event, targets) ?? innermost(focusPath(view.document), targets);
    if (target === null || data === null || event.defaultPrevented || !target.takes()) return;
    const files = [...data.files];
    // Text of a spreadsheet comes with a picture of it, and stays text.
    if (files.length === 0) return;
    if (data.types.includes("text/plain") && !isNames(data.getData("text/plain"), files)) return;
    event.preventDefault();
    target.onPaste(files, event);
  };

  view.addEventListener("dragstart", onStart, true);
  view.addEventListener("dragend", onOwnEnd, true);
  view.addEventListener("pointerdown", onOwnEnd, true);
  view.addEventListener("pointermove", onMove, true);
  view.addEventListener("dragenter", onOver);
  view.addEventListener("dragover", onOver);
  view.addEventListener("dragleave", onLeave);
  view.addEventListener("drop", onDrop);
  view.addEventListener("paste", onPaste);
  return {
    targets,
    stop: () => {
      view.removeEventListener("dragstart", onStart, true);
      view.removeEventListener("dragend", onOwnEnd, true);
      view.removeEventListener("pointerdown", onOwnEnd, true);
      view.removeEventListener("pointermove", onMove, true);
      view.removeEventListener("dragenter", onOver);
      view.removeEventListener("dragover", onOver);
      view.removeEventListener("dragleave", onLeave);
      view.removeEventListener("drop", onDrop);
      view.removeEventListener("paste", onPaste);
    },
  };
}

/** Registers a mounted zone; returns the unregistration. One set of listeners for each window. */
export function registerDropTarget(target: DropTarget): () => void {
  const view = target.element.ownerDocument.defaultView;
  if (view === null) return () => {};
  let current = watches.get(view);
  if (current === undefined) watches.set(view, (current = watch(view)));
  const { targets, stop } = current;
  targets.add(target);
  return () => {
    targets.delete(target);
    if (targets.size > 0) return;
    stop();
    watches.delete(view);
  };
}
