// Temporal's types are in TypeScript's `esnext.temporal` lib only. A declaration file that names
// them without this reference is an error for a consumer whose `lib` lacks it, or, with
// `skipLibCheck`, silently `any` (design/dates.md 18.7). tsdown drops the reference from the
// declarations it emits, so the build writes it (tsdown.config.ts) and `pack:check` checks it.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const REFERENCE = '/// <reference lib="esnext.temporal" />\n';

/** The declaration files under `dist` that name `Temporal` and do not start with the reference. */
export function withoutTemporalReference(dist) {
  return readdirSync(dist, { recursive: true })
    .filter((file) => file.endsWith(".d.mts"))
    .map((file) => join(dist, file))
    .filter((file) => {
      const text = readFileSync(file, "utf8");
      return /\bTemporal\./.test(text) && !text.startsWith(REFERENCE);
    });
}

export function addTemporalReferences(dist) {
  for (const file of withoutTemporalReference(dist)) {
    writeFileSync(file, REFERENCE + readFileSync(file, "utf8"));
  }
}
