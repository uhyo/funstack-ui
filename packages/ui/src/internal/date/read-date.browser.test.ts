// The parser against each engine's own locale data (design/components/date-field.md 10); Node's is
// read-date.test.ts.
import { expect, it } from "vitest";
import { roundTripFailures, SERVER_TEXTS, textsIn } from "./read-date-round-trip.js";

it("reads every text it shows", () => {
  expect(roundTripFailures()).toEqual([]);
});

it.each(SERVER_TEXTS)("the texts of a DateField in %s are the ones of Node", (...texts) => {
  expect(textsIn(texts[0])).toEqual(texts);
});
