import { render } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it } from "vitest";
import { silenceErrors, silenceWarnings } from "../__tests__/helpers.js";
import { adviseOnce, resetWarnOnce, warnOnce } from "./dev-warn.js";
import { useDevAdvice, useDevWarning } from "./use-dev-warning.js";

// Conventions 9.5: misuse that breaks behaviour or accessibility is a `console.error`, advice a
// `console.warn`.
describe("development message levels (conventions 9.5)", () => {
  function Probe({ error, advice }: { error: boolean; advice: boolean }) {
    useDevWarning(error, "Probe: broken");
    useDevAdvice(advice, "Probe: advice");
    return null;
  }

  it("useDevWarning logs an error and useDevAdvice a warning, once per instance", () => {
    const error = silenceErrors();
    const warn = silenceWarnings();
    const { rerender } = render(
      <StrictMode>
        <Probe error advice />
      </StrictMode>,
    );
    rerender(
      <StrictMode>
        <Probe error advice />
      </StrictMode>,
    );
    expect(error.mock.calls).toEqual([["Probe: broken"]]);
    expect(warn.mock.calls).toEqual([["Probe: advice"]]);
  });

  it("neither logs while its condition is false", () => {
    const error = silenceErrors();
    const warn = silenceWarnings();
    render(<Probe error={false} advice={false} />);
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("warnOnce logs an error and adviseOnce a warning, once per key", () => {
    resetWarnOnce();
    const error = silenceErrors();
    const warn = silenceWarnings();
    warnOnce("probe:error", "Probe: broken");
    warnOnce("probe:error", "Probe: broken");
    adviseOnce("probe:advice", "Probe: advice");
    adviseOnce("probe:advice", "Probe: advice");
    expect(error.mock.calls).toEqual([["Probe: broken"]]);
    expect(warn.mock.calls).toEqual([["Probe: advice"]]);
    resetWarnOnce();
  });
});
