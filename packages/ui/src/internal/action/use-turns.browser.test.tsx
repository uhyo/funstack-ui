// Conventions 2.5, "One action at a time", with React's own schedule: a root made with
// `createRoot`, outside the act environment, and requests that take real time.
import { screen } from "@testing-library/react";
import { Suspense, startTransition, use, useState } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import {
  addStyle,
  leaveActEnvironment,
  onCleanup,
  sleep,
} from "../../__tests__/browser-helpers.js";
import { ErrorWatch, errorProbe } from "../../__tests__/helpers.js";
import { Form } from "../../form/index.js";
import { Popover } from "../../popover/index.js";
import { Slider } from "../../slider/index.js";
import { TagGroup } from "../../tag-group/index.js";
import { Tabs } from "../../tabs/index.js";
import { Toggle } from "../../toggle/index.js";
import { isActionPending } from "./pending-actions.js";
import { takeLateTurns } from "./use-turns.js";

async function mount(ui: ReactNode): Promise<void> {
  leaveActEnvironment();
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  onCleanup(() => {
    root.unmount();
    container.remove();
  });
  root.render(ui);
  await expect.poll(() => container.childNodes.length).toBeGreaterThan(0);
}
const idle = () => expect.poll(isActionPending, { timeout: 5_000 }).toBe(false);
const button = (name: string) => screen.getByRole("button", { name });
/** Separate clicks: React commits the optimistic value of each. */
async function press(name: string, times: number): Promise<void> {
  for (let i = 0; i < times; i++) {
    button(name).click();
    await sleep(0);
  }
}

describe("a natural controlled parent, the first save slower than the second", () => {
  it("Toggle: saved in order, and the last press is the value", async () => {
    const server: boolean[] = [];
    let running = 0;
    function App() {
      const [on, setOn] = useState(false);
      return (
        <Toggle
          pressed={on}
          pressedChangeAction={async (next) => {
            expect(++running).toBe(1);
            await sleep(next ? 200 : 20);
            server.push(next);
            running--;
            setOn(next);
          }}
        >
          Bold
        </Toggle>
      );
    }
    await mount(<App />);
    await press("Bold", 2);
    expect(button("Bold")).toHaveAttribute("aria-pressed", "false");
    await idle();
    expect(server).toEqual([true, false]);
    await expect.poll(() => button("Bold").hasAttribute("data-pending")).toBe(false);
    expect(button("Bold")).toHaveAttribute("aria-pressed", "false");
  });

  it("Tabs: three quick clicks call the action twice, and the tab never goes back", async () => {
    const calls: string[] = [];
    const seen: string[] = [];
    function App() {
      const [tab, setTab] = useState("a");
      return (
        <Tabs.Root
          value={tab}
          valueChangeAction={async (next) => {
            calls.push(next);
            await sleep(next === "b" ? 200 : 20);
            setTab(next);
          }}
        >
          <Tabs.List aria-label="T">
            {["a", "b", "c", "d"].map((v) => (
              <Tabs.Tab key={v} value={v}>
                {v}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.Root>
      );
    }
    await mount(<App />);
    const selected = () => screen.getByRole("tab", { selected: true }).textContent!;
    const observer = new MutationObserver(() => {
      if (seen.at(-1) !== selected()) seen.push(selected());
    });
    observer.observe(document.body, { attributes: true, subtree: true });
    onCleanup(() => observer.disconnect());
    for (const name of ["b", "c", "d"]) screen.getByRole("tab", { name }).click();
    await idle();
    await sleep(100);
    expect(calls).toEqual(["b", "d"]);
    expect(seen).toEqual(["d"]);
  });
});

describe("a popup closed while the action that opened it still runs", () => {
  it("is hidden at once, never shown again, and the close is told afterwards", async () => {
    const calls: boolean[] = [];
    const shows: string[] = [];
    function App() {
      const [open, setOpen] = useState(false);
      return (
        <Popover.Root
          open={open}
          openChangeAction={async (next) => {
            calls.push(next);
            await sleep(0);
            setOpen(next);
            await sleep(500);
          }}
        >
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Popup aria-label="P" data-testid="popup">
            <Popover.Close>Close</Popover.Close>
          </Popover.Popup>
        </Popover.Root>
      );
    }
    await mount(<App />);
    button("Open").click();
    const popup = () => screen.queryByTestId("popup");
    await expect.poll(() => popup()?.matches(":popover-open") ?? false).toBe(true);
    popup()!.addEventListener("beforetoggle", (e) => shows.push((e as ToggleEvent).newState));
    button("Close").click();
    await expect.poll(() => popup()?.matches(":popover-open") ?? false).toBe(false);
    expect(calls).toEqual([true]);
    await idle();
    await sleep(100);
    expect(calls).toEqual([true, false]);
    expect(shows).toEqual(["closed"]);
    expect(popup()?.matches(":popover-open") ?? false).toBe(false);
  });
});

describe("removals and steps", () => {
  it.each([
    // The documented limit (conventions 2.5 rule 4): React holds that update while a removal waits,
    // so the second closure does not have it. The updater form is right there.
    ["setTags(tags.filter(...)) after an await", false, "c"],
    ["the same in startTransition: the limit", true, "ac"],
  ])("two quick removals, %s", async (_, inTransition, end) => {
    const calls: string[] = [];
    function App() {
      const [tags, setTags] = useState(["a", "b", "c"]);
      return (
        <TagGroup.Root
          removeAction={async (value) => {
            calls.push(value);
            await sleep(value === "a" ? 150 : 20);
            const adopt = () => setTags(tags.filter((tag) => tag !== value));
            if (inTransition) startTransition(adopt);
            else adopt();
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
    await mount(<App />);
    await press("Remove a", 1);
    await press("Remove b", 1);
    expect(screen.getByTestId("tags").textContent).toBe("c");
    expect(calls).toEqual(["a"]);
    await idle();
    expect(calls).toEqual(["a", "b"]);
    await expect.poll(() => screen.getByTestId("tags").textContent).toBe(end);
  });

  it("a slow step action hears the first step and the newest; the thumb never waits", async () => {
    const calls: number[] = [];
    function App() {
      const [value, setValue] = useState(1);
      return (
        <Slider.Root
          value={value}
          max={9}
          valueChangeAction={async (next) => {
            calls.push(next);
            await sleep(150);
            setValue(next);
          }}
        >
          <Slider.Track>
            <Slider.Thumb aria-label="Level" />
          </Slider.Track>
        </Slider.Root>
      );
    }
    await mount(<App />);
    screen.getByRole("slider").focus();
    for (const shown of ["2", "3", "4", "5"]) {
      await userEvent.keyboard("{ArrowRight}");
      expect(screen.getByRole("slider")).toHaveValue(shown);
    }
    await idle();
    await sleep(100);
    expect(screen.getByRole("slider")).toHaveValue("5");
    expect(calls[0]).toBe(2);
    expect(calls.at(-1)).toBe(5);
    expect(calls).toEqual([...new Set(calls)].sort());
  });
});

describe("the turn (rule 4)", () => {
  /** A press whose save sets `effect`, then one that waits. */
  function Pressed({
    effect,
    calls,
    wait = 100,
  }: {
    effect: () => void;
    calls: boolean[];
    wait?: number;
  }) {
    return (
      <Toggle
        pressedChangeAction={async (next) => {
          calls.push(next);
          await sleep(wait);
          if (next) effect();
        }}
      >
        Bold
      </Toggle>
    );
  }

  it("an owner that a Suspense fallback hides gets its call, once", async () => {
    const calls: boolean[] = [];
    let load!: () => void;
    let loaded!: () => void;
    const data = new Promise<void>((resolve) => (loaded = resolve));
    const Data = () => (use(data), null);
    function App() {
      const [on, setOn] = useState(false);
      load = () => setOn(true);
      return (
        <Suspense fallback={<i data-testid="fallback" />}>
          <Pressed calls={calls} effect={() => {}} />
          {on && <Data />}
        </Suspense>
      );
    }
    await mount(<App />);
    await press("Bold", 2);
    load();
    await expect.poll(() => screen.queryByTestId("fallback")).not.toBeNull();
    await expect.poll(() => calls, { timeout: 3_000 }).toEqual([true, false]);
    await idle();
    loaded();
    await expect.poll(() => screen.queryByRole("button", { name: "Bold" })).not.toBeNull();
    expect(calls).toEqual([true, false]);
    expect(button("Bold")).toHaveAttribute("aria-pressed", "false");
  });

  it("a component that throws in the update after the settle: the act is called, then the boundary shows", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const calls: boolean[] = [];
    const probe = errorProbe();
    const Broken = ({ on }: { on: boolean }) => {
      if (on) throw new Error("render");
      return null;
    };
    function App() {
      const [broken, setBroken] = useState(false);
      const [count, setCount] = useState(0);
      return (
        <>
          <Pressed calls={calls} effect={() => setBroken(true)} />
          <ErrorWatch probe={probe}>
            <Broken on={broken} />
          </ErrorWatch>
          <button onClick={() => setCount(count + 1)}>{`Count ${count}`}</button>
        </>
      );
    }
    await mount(<App />);
    await press("Bold", 2);
    await expect.poll(() => probe.caught.mock.calls.length, { timeout: 5_000 }).toBe(1);
    expect(calls).toEqual([true, false]);
    expect(takeLateTurns()).toBe(1);
    button("Count 0").click();
    await expect.poll(() => screen.queryByRole("button", { name: "Count 1" })).not.toBeNull();
    await idle();
  });

  it("a view transition longer than the bound: the turn still has the closure of the commit", async () => {
    if (typeof document.startViewTransition !== "function") return;
    addStyle("::view-transition-group(*) { animation-duration: 1.6s; }");
    const seen: string[] = [];
    function App() {
      const [value, setValue] = useState("a");
      return (
        <Tabs.Root
          value={value}
          valueChangeAction={async (next) => {
            seen.push(`${value}>${next}`);
            await sleep(100);
            setValue(next);
          }}
        >
          <Tabs.List aria-label="T">
            {["a", "b", "c"].map((v) => (
              <Tabs.Tab key={v} value={v}>
                {v}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.Root>
      );
    }
    await mount(<App />);
    const transition = document.startViewTransition(() => {});
    await transition.ready;
    screen.getByRole("tab", { name: "b" }).click();
    screen.getByRole("tab", { name: "c" }).click();
    await expect.poll(() => seen, { timeout: 5_000 }).toEqual(["a>b", "b>c"]);
    await transition.finished;
    await idle();
    expect(seen).toEqual(["a>b", "b>c"]);
  });

  it("a redirect with an act waiting: the boundary gets it without waiting for the next call", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const probe = errorProbe();
    const calls: boolean[] = [];
    let settled = 0;
    let caught = 0;
    probe.caught.mockImplementation(() => void (caught = performance.now()));
    await mount(
      <ErrorWatch probe={probe}>
        <Pressed
          calls={calls}
          wait={600}
          effect={() => {
            settled = performance.now();
            throw Object.assign(new Error("NEXT_REDIRECT"), {
              digest: "NEXT_REDIRECT;push;/;307;",
            });
          }}
        />
      </ErrorWatch>,
    );
    await press("Bold", 2);
    await expect.poll(() => caught, { timeout: 5_000 }).toBeGreaterThan(0);
    // The call that follows takes 600 ms, and the late-commit bound is a second.
    expect(caught - settled).toBeLessThan(500);
    expect(isActionPending()).toBe(true);
    await idle();
    expect(calls).toEqual([true, false]);
  });
});

describe("submissions", () => {
  it("a quick second submit with other data is sent after the first, and its text stays until it has settled", async () => {
    const calls: string[] = [];
    let answer = () => {};
    onCleanup(() => answer());
    function App() {
      const [saved, setSaved] = useState<readonly string[]>([]);
      return (
        <Form.Root
          action={async (data) => {
            calls.push(`${String(data.get("title"))} after ${saved.length}`);
            await new Promise<void>((resolve) => (answer = resolve));
            setSaved([...saved, String(data.get("title"))]);
          }}
        >
          <input aria-label="Title" name="title" />
          <Form.Submit>Save</Form.Submit>
          <output data-testid="saved">{saved.join()}</output>
        </Form.Root>
      );
    }
    await mount(<App />);
    const title = screen.getByLabelText<HTMLInputElement>("Title");
    await userEvent.type(title, "a{Enter}{Enter}");
    await userEvent.type(title, "b{Enter}");
    expect(calls).toEqual(["a after 0"]);
    answer();
    await expect.poll(() => calls).toEqual(["a after 0", "ab after 1"]);
    await sleep(50);
    expect(title.value).toBe("ab");
    answer();
    await idle();
    await expect.poll(() => screen.getByTestId("saved").textContent).toBe("a,ab");
    await expect.poll(() => title.value).toBe("");
  });
});
