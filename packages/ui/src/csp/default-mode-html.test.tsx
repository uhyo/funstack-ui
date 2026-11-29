// The default mode's server HTML is unchanged by #231 (design/CHANGELOG.md "2026-11-29, #231":
// "Not breaking"): the sweep of every style-bearing part, bare and inside `<CSPProvider nonce>`,
// renders byte for byte what the release before the switch rendered. The snapshots were written
// by this file run against that commit (330c299b); update them only for a deliberate change of
// the default mode's markup.
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { StrictStyleSweep } from "../__tests__/strict-style-sweep.js";
import { CSPProvider } from "./index.js";

function html(ui: React.ReactNode): string {
  // React's server warnings about the nonce (no render option) are not what this file checks.
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    return renderToString(ui).replaceAll("><", ">\n<");
  } finally {
    error.mockRestore();
  }
}

describe("the default mode's server HTML (#231: not breaking)", () => {
  it("the sweep, with no provider", async () => {
    await expect(html(<StrictStyleSweep />)).toMatchFileSnapshot(
      "./__snapshots__/default-mode-sweep.txt",
    );
  });

  it("the sweep inside <CSPProvider nonce>: the same useIds as without it", async () => {
    await expect(
      html(
        <CSPProvider nonce="n">
          <StrictStyleSweep />
        </CSPProvider>,
      ),
    ).toMatchFileSnapshot("./__snapshots__/default-mode-sweep-provider.txt");
  });
});
