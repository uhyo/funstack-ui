import { createHash } from "node:crypto";
import { STYLE_SHA256 } from "@funstack/ui/csp";
import { expect, it } from "vitest";
import { INLINE_STYLES_TEXT } from "./csp-inline-styles.js";

it("the printed stand-in stylesheet is the one the library ships (its STYLE_SHA256 entry)", () => {
  const hash = createHash("sha256").update(INLINE_STYLES_TEXT, "utf8").digest("base64");
  expect(hash).toBe(STYLE_SHA256["@funstack/ui/inline-styles"]);
});
