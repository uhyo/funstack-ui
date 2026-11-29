// axe-core runs for the browser tests (`*.browser.test.tsx`): the violations of a context, reduced
// to rule ids and node selectors so a failure prints what broke.
import axe from "axe-core";

export interface AxeViolation {
  readonly id: string;
  readonly nodes: readonly string[];
}

/**
 * The axe violations under `context`. `region` (best practice: page content inside landmarks) is
 * off: it is about the test page, not the component.
 */
export async function axeViolations(context: Element): Promise<AxeViolation[]> {
  const result = await axe.run(context, {
    resultTypes: ["violations"],
    rules: { region: { enabled: false } },
  });
  return result.violations.map((v) => ({
    id: v.id,
    nodes: v.nodes.map((n) => n.target.join(" ")),
  }));
}
