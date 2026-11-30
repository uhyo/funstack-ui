// The keyed part presence (#241): the Tabs Panels by `value`. What it drives (a Tab's
// `aria-controls`) is covered in tabs/tabs.test.tsx and __tests__/part-references.test.tsx.
import { render, screen } from "@testing-library/react";
import { StrictMode, useLayoutEffect, useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { useKeyedPartPresence } from "./use-part-presence.js";

function Part({ id, register }: { id: string; register: (key: string) => () => void }) {
  useLayoutEffect(() => register(id), [register, id]);
  return null;
}

const KEYS = ["a", "b", "c"] as const;
/** What `has` answered for every key, per render of the owner. */
let seen: string[] = [];

function Owner({ parts, probe = KEYS }: { parts: readonly string[]; probe?: readonly string[] }) {
  const { has, register } = useKeyedPartPresence();
  const [firstRegister] = useState(() => register);
  const answer = probe.filter((key) => has(key)).join(",");
  seen.push(answer);
  return (
    <>
      <output>{answer}</output>
      <span data-testid="stable">{String(firstRegister === register)}</span>
      {parts.map((key, i) => (
        <Part key={i} id={key} register={register} />
      ))}
    </>
  );
}

function reset(): void {
  seen = [];
}

const present = () => screen.getByRole("status").textContent;

describe("useKeyedPartPresence", () => {
  it("every key is present until the owner's first commit (the server render)", () => {
    reset();
    const html = renderToString(<Owner parts={[]} />);
    expect(html).toContain("<output>a,b,c</output>");
  });

  it("settles in the mount commit: only the registered keys, a key nothing registered is absent", () => {
    reset();
    render(<Owner parts={["b"]} />);
    expect(present()).toBe("b");
    // The assumed render, then the one settling render.
    expect(seen).toEqual(["a,b,c", "b"]);
  });

  it("follows mounts and unmounts; a swap in one commit settles in one render", () => {
    reset();
    const { rerender } = render(<Owner parts={["a"]} />);
    rerender(<Owner parts={["a", "c"]} />);
    expect(present()).toBe("a,c");
    seen = [];
    // A keyed swap: unregister "a" and register "b" in one commit.
    rerender(<Owner parts={["b", "c"]} />);
    expect(present()).toBe("b,c");
    expect(seen).toEqual(["a,c", "b,c"]);
    rerender(<Owner parts={[]} />);
    expect(present()).toBe("");
  });

  it("counts per key: two parts with one key keep it present until both unmount", () => {
    reset();
    const { rerender } = render(<Owner parts={["a", "a"]} />);
    expect(present()).toBe("a");
    rerender(<Owner parts={["a"]} />);
    expect(present()).toBe("a");
    rerender(<Owner parts={[]} />);
    expect(present()).toBe("");
  });

  it("schedules no render when the set of present keys does not change", () => {
    reset();
    const { rerender } = render(<Owner parts={["a"]} />);
    seen = [];
    // A second part with a present key: a registration, no change of the set. Only the
    // rerender's own render, no settling one.
    rerender(<Owner parts={["a", "a"]} />);
    expect(seen).toEqual(["a"]);
    rerender(<Owner parts={["a"]} />);
    expect(seen).toEqual(["a", "a"]);
  });

  it("StrictMode: the double effects leave the parts registered", () => {
    reset();
    render(
      <StrictMode>
        <Owner parts={["a", "c"]} />
      </StrictMode>,
    );
    expect(present()).toBe("a,c");
  });

  it("keeps register stable across renders", () => {
    reset();
    const { rerender } = render(<Owner parts={["a"]} />);
    rerender(<Owner parts={["b"]} />);
    expect(screen.getByTestId("stable")).toHaveTextContent("true");
  });

  it("has keeps its identity while the set does not change", () => {
    const seenHas: ((key: string) => boolean)[] = [];
    function Spy({ children }: { children?: ReactNode }) {
      const { has, register } = useKeyedPartPresence();
      seenHas.push(has);
      return (
        <>
          <Part id="a" register={register} />
          {children}
        </>
      );
    }
    const { rerender } = render(<Spy />);
    rerender(<Spy>x</Spy>);
    // Assumed render, settling render, the parent's re-render: the last two share one `has`.
    expect(seenHas.length).toBe(3);
    expect(seenHas[1]).toBe(seenHas[2]);
    expect(seenHas[0]).not.toBe(seenHas[1]);
  });

  it("a keyed remount of a part (unregister and register in one commit) keeps has", () => {
    const seenHas: ((key: string) => boolean)[] = [];
    function Remount({ k }: { k: number }) {
      const { has, register } = useKeyedPartPresence();
      seenHas.push(has);
      return <Part key={k} id="a" register={register} />;
    }
    const { rerender } = render(<Remount k={0} />);
    const settled = seenHas.at(-1);
    rerender(<Remount k={1} />);
    expect(seenHas.at(-1)).toBe(settled);
    expect(seenHas.at(-1)!("a")).toBe(true);
  });
});
