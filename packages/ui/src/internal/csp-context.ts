"use client";
import { createContext } from "react";

/** When library parts render their `style` (placement.md 12.1). */
export type InlineStylesMode = "always" | "after-hydration";

/** What `<CSPProvider>` gives the parts (conventions 12, placement.md 12.1). */
export interface CSPContextValue {
  /** Forwarded as the `nonce` of every library `<style>`. */
  readonly nonce: string | undefined;
  /** `"after-hydration"`: no part renders `style` in a server render nor its hydration render. */
  readonly inlineStyles: InlineStylesMode;
}

export const CSPContext = createContext<CSPContextValue | null>(null);
