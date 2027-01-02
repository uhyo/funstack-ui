// A pretend backend for the live examples. Nothing leaves the browser.

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Resolves after `ms`; rejects instead when `fail` is set. */
export async function fakeSave(
  what: string | null,
  { ms = 800, fail = false } = {},
): Promise<void> {
  await sleep(ms);
  if (fail) throw new Error(`The server rejected ${what}.`);
}

export interface UploadProgress {
  readonly sent: number;
  readonly total: number;
}

/**
 * A pretend upload: the size is known after 600 ms, then 12 chunks arrive 180 ms apart. Yields
 * the bytes sent so far.
 */
export async function* fakeUpload(_name: string): AsyncGenerator<UploadProgress> {
  await sleep(600);
  const total = 8_400_000;
  for (let chunk = 0; chunk <= 12; chunk++) {
    yield { sent: (total * chunk) / 12, total };
    if (chunk < 12) await sleep(180);
  }
}

/**
 * A pretend upload of one file, with the two functions that an `uploadAction` gets. Takes two to four
 * seconds, and resolves with the id that the server gives the file.
 */
export async function fakeUploadFile(
  file: File,
  {
    signal,
    reportProgress,
    fail = false,
  }: {
    readonly signal: AbortSignal;
    readonly reportProgress: (loaded: number, total?: number) => void;
    readonly fail?: boolean;
  },
): Promise<string> {
  const chunks = 12 + Math.floor(Math.random() * 12);
  for (let chunk = 1; chunk <= chunks; chunk++) {
    await sleep(160);
    signal.throwIfAborted();
    if (fail && chunk === 8) throw new Error(`The connection was lost while sending ${file.name}.`);
    reportProgress((file.size * chunk) / chunks);
  }
  return `upload-${crypto.randomUUID().slice(0, 8)}`;
}
