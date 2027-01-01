// The value of a native `<input type="date">`. No directive: pure functions.

/**
 * `date` (an ISO string or `null`) as the value of an `<input type="date">`: a year beyond 9999 has
 * no sign and no leading zero there. `""` for no date, and for a year before 1, which the input
 * cannot hold.
 */
export function dateInputValue(date: string | null): string {
  if (date === null || date.startsWith("-") || date.startsWith("0000")) return "";
  return date.replace(/^\+0*/, "");
}
