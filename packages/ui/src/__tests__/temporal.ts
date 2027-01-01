/** Date tests are skipped where the runtime has no `Temporal` (Node 24, design/dates.md 18.1). */
export const hasTemporal = "Temporal" in globalThis;
