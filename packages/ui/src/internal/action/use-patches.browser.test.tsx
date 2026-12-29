// A render that is under way when an action settles (internal-hooks.md 3.4, "Patches"): React has
// dropped the optimistic update in it and does not have what the action wrote. Needs a scheduler
// that yields inside a render, so a browser.
import { screen } from "@testing-library/react";
import { startTransition, use, useState } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaveActEnvironment, onCleanup } from "../../__tests__/browser-helpers.js";
import { CheckboxGroup } from "../../checkbox-group/index.js";
import { TagGroup } from "../../tag-group/index.js";
import { Toggle } from "../../toggle/index.js";
import { isActionPending } from "./pending-actions.js";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  leaveActEnvironment();
});

async function mount(ui: ReactNode): Promise<void> {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  onCleanup(() => {
    root.unmount();
    container.remove();
  });
  root.render(ui);
  await expect.poll(() => container.querySelector("[data-testid=ready]")).not.toBeNull();
}

function Slow({ rev }: { rev: number }) {
  const end = performance.now() + 5;
  while (performance.now() < end);
  return <i>{rev}</i>;
}

/** The page's data by revision; the content after the first one takes about 100 ms to render. */
function pageData() {
  const loads = Array.from({ length: 20 }, () => Promise.withResolvers<void>());
  loads[0]!.resolve();
  function Page({ rev }: { rev: number }) {
    use(loads[rev]!.promise);
    return (
      <p data-testid="ready">
        {rev > 0 && Array.from({ length: 20 }, (_, i) => <Slow key={i} rev={rev} />)}
      </p>
    );
  }
  return { loads, Page };
}

/** Every text that `read` had, from now on. */
function watch(read: () => string): string[] {
  const seen = [read()];
  const observer = new MutationObserver(() => {
    if (seen.at(-1) !== read()) seen.push(read());
  });
  observer.observe(document.body, { subtree: true, childList: true, attributes: true });
  onCleanup(() => observer.disconnect());
  return seen;
}

const button = (name: string) => screen.getByRole("button", { name });
const PARENTS = ["uncontrolled", "controlled", "controlled, in a transition"] as const;
type Parent = (typeof PARENTS)[number];

/**
 * The first save starts a reload of the page. The second is under way when the data has loaded, and
 * ends while React renders it. `last`: after that save the page loads again, for a long time.
 */
async function overlap(
  first: () => void,
  second: () => void,
  App: (props: { save: () => Promise<void> }) => ReactNode,
  read: () => string,
): Promise<string[]> {
  const { loads, Page } = pageData();
  const saves = [0, 1, 2].map(() => Promise.withResolvers<void>());
  let calls = 0;
  function Root() {
    const [rev, setRev] = useState(0);
    const save = async () => {
      await saves[calls++]!.promise;
      startTransition(() => setRev((prev) => prev + 1));
    };
    return (
      <>
        <Page rev={rev} />
        <App save={save} />
      </>
    );
  }
  await mount(<Root />);
  const seen = watch(read);
  first();
  await sleep(20);
  saves[0]!.resolve();
  await sleep(50);
  second();
  await sleep(50);
  loads[1]!.resolve();
  await sleep(50);
  saves[1]!.resolve();
  await sleep(300);
  onCleanup(() => {
    for (const { resolve } of [...loads, ...saves]) resolve();
  });
  return seen;
}

describe("the action settles while React renders data that has just loaded", () => {
  it.each(PARENTS)("Toggle, %s: the old value does not come back", async (parent) => {
    function App({ save }: { save: () => Promise<void> }) {
      const [on, setOn] = useState(false);
      return (
        <Toggle
          {...(parent !== "uncontrolled" && { pressed: on })}
          pressedChangeAction={async (next) => {
            await save();
            if (parent.endsWith("transition")) startTransition(() => setOn(next));
            else setOn(next);
          }}
        >
          Bold
        </Toggle>
      );
    }
    const press = () => button("Bold").click();
    const read = () => {
      const { attributes } = button("Bold");
      return `${attributes.getNamedItem("aria-pressed")?.value} ${"data-pending" in attributes ? "pending" : ""}`;
    };
    const seen = await overlap(press, press, App, read);
    expect(seen).toEqual(["false ", "true pending", "false pending"]);
  });

  it.each(PARENTS)("CheckboxGroup, %s: the next change is made on it", async (parent) => {
    const nexts: string[] = [];
    function App({ save }: { save: () => Promise<void> }) {
      const [value, setValue] = useState<readonly string[]>(["a", "b", "c"]);
      return (
        <CheckboxGroup.Root
          aria-label="Tags"
          {...(parent === "uncontrolled" ? { defaultValue: value } : { value })}
          valueChangeAction={async (next) => {
            nexts.push(next.join(""));
            await save();
            if (parent.endsWith("transition")) startTransition(() => setValue(next));
            else setValue(next);
          }}
        >
          {["a", "b", "c"].map((v) => (
            <CheckboxGroup.Item key={v} value={v} aria-label={v} />
          ))}
        </CheckboxGroup.Root>
      );
    }
    const boxes = () => screen.getAllByRole<HTMLInputElement>("checkbox");
    const click = (name: string) => screen.getByRole("checkbox", { name }).click();
    await overlap(
      () => click("c"),
      () => click("b"),
      App,
      () => "",
    );
    expect(boxes().map((box) => box.checked)).toEqual([true, false, false]);
    click("a");
    await expect.poll(() => nexts).toEqual(["ab", "a", ""]);
  });

  it("TagGroup: a removed tag does not come back", async () => {
    function App({ save }: { save: () => Promise<void> }) {
      const [tags, setTags] = useState(["a", "b", "c"]);
      return (
        <TagGroup.Root
          removeAction={async (value) => {
            await save();
            startTransition(() => setTags((prev) => prev.filter((tag) => tag !== value)));
          }}
        >
          <TagGroup.List aria-label="Tags" data-testid="tags">
            {tags.map((tag) => (
              <TagGroup.Tag key={tag} value={tag}>
                {tag}
                <TagGroup.Remove aria-label={`Remove ${tag}`} />
              </TagGroup.Tag>
            ))}
          </TagGroup.List>
        </TagGroup.Root>
      );
    }
    const seen = await overlap(
      () => button("Remove a").click(),
      () => button("Remove b").click(),
      App,
      () => screen.getByTestId("tags").textContent!,
    );
    expect(seen).toEqual(["abc", "bc", "c"]);
  });
});

/** mulberry32: the same sequence on every run (the timing is the machine's). */
function randomOf(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

it.each(PARENTS)(
  "random saves and reloads, %s: the screen and every `next` are what the user did",
  async (parent: Parent) => {
    for (let seed = 1; seed <= 4; seed++) {
      const random = randomOf(seed);
      const { loads, Page } = pageData();
      const wrong: string[] = [];
      const all = ["a", "b", "c", "d"];
      let wanted = [...all];
      let server = all.join("");
      let running = 0;
      function App() {
        const [rev, setRev] = useState(0);
        const [value, setValue] = useState<readonly string[]>(all);
        return (
          <>
            <Page rev={rev} />
            <CheckboxGroup.Root
              aria-label={`Tags ${seed}`}
              {...(parent === "uncontrolled" ? { defaultValue: all } : { value })}
              valueChangeAction={async (next) => {
                if (++running > 1) wrong.push("two calls at a time");
                await sleep(random() * 150);
                running--;
                server = [...next].sort().join("");
                const adopt = () => setValue(next);
                if (parent.endsWith("transition")) startTransition(adopt);
                else if (parent === "controlled") adopt();
                startTransition(() =>
                  setRev((prev) => {
                    setTimeout(loads[prev + 1]!.resolve, random() * 150);
                    return prev + 1;
                  }),
                );
              }}
            >
              {({ value }) => (
                <>
                  <output data-testid={`shown-${seed}`}>{[...value].sort().join("")}</output>
                  {all.map((v) => (
                    <CheckboxGroup.Item key={v} value={v} aria-label={`${v}${seed}`} />
                  ))}
                </>
              )}
            </CheckboxGroup.Root>
          </>
        );
      }
      await mount(<App />);
      const shown = () => screen.getByTestId(`shown-${seed}`).textContent!;
      const observer = new MutationObserver(() => {
        if (shown() !== wanted.join("")) wrong.push(`${shown()}, not ${wanted.join("")}`);
      });
      observer.observe(document.body, { subtree: true, childList: true, characterData: true });
      for (let i = 0; i < 10; i++) {
        const v = all[Math.floor(random() * 4)]!;
        wanted = all.filter((w) => wanted.includes(w) !== (w === v));
        screen.getByRole("checkbox", { name: `${v}${seed}` }).click();
        await sleep(random() * 200);
      }
      await expect.poll(isActionPending, { timeout: 5_000 }).toBe(false);
      await sleep(300);
      observer.disconnect();
      expect(wrong, `seed ${seed}`).toEqual([]);
      expect([shown(), server], `seed ${seed}`).toEqual([wanted.join(""), wanted.join("")]);
    }
  },
  40_000,
);
