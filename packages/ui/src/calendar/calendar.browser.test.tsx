// Calendar in the three engines (design/components/calendar.md 3, 5, 9, 10, 13), for what jsdom
// cannot observe: no busy frame for a month whose data is there, no 300 ms hold of the loaded
// days, the first month streamed into a <tbody> and hydrated while it is still pending, real
// focus through all of it, the hidden rows, a real Dialog, view transitions with their types,
// the accessibility tree (Chromium) and axe.
import { screen } from "@testing-library/react";
import { Activity, Component, use, useState } from "react";
import type { ReactNode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, inject, it } from "vitest";
import { axNodeOf } from "../__tests__/ax-tree.js";
import { axeViolations } from "../__tests__/axe.js";
import {
  addStyle,
  leaveActEnvironment,
  onCleanup,
  sleep,
  spyViewTransitions,
  viewTransitionFinished,
} from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { browserName } from "../__tests__/engine.js";
import { nextFrame } from "../__tests__/stream-late.js";
import { Dialog } from "../dialog/index.js";
import { Popover } from "../popover/index.js";
import { Calendar } from "./index.js";
import type { CalendarMonthProps, CalendarRootSingleProps } from "./index.js";

/** Loads a month in `delay` ms, or when `open` is called (`null`). */
function monthData(delay: number | null) {
  const cache = new Map<string, Promise<ReadonlySet<string>>>();
  const waiting = new Map<string, () => void>();
  const loadedAt = new Map<string, number>();
  return {
    loadedAt,
    asked: () => [...cache.keys()],
    open: (month: string) => waiting.get(month)!(),
    get(month: string): Promise<ReadonlySet<string>> {
      let promise = cache.get(month);
      if (promise === undefined) {
        promise = new Promise((resolve) => {
          const load = () => {
            loadedAt.set(month, performance.now());
            resolve(new Set([`${month}-12`]));
          };
          if (delay === null) waiting.set(month, load);
          else setTimeout(load, delay);
        });
        cache.set(month, promise);
      }
      return promise;
    },
  };
}
type Chunk = ReadableStreamReadResult<Uint8Array>;
type MonthData = ReturnType<typeof monthData>;

function FreeDays({ month, data }: { month: Temporal.PlainYearMonth; data: MonthData }): ReactNode {
  const taken = use(data.get(month.toString()));
  return (
    <Calendar.Days>
      {(date) => <Calendar.Day date={date} disabled={taken.has(date.toString())} />}
    </Calendar.Days>
  );
}

function App({
  data,
  transition,
  ...props
}: Omit<CalendarRootSingleProps, "children"> & {
  data: MonthData;
  transition?: CalendarMonthProps["transition"];
}): ReactNode {
  return (
    <Calendar.Root defaultValue="2027-01-10" locale="en-US" today="2027-01-05" {...props}>
      <Calendar.Previous>Previous</Calendar.Previous>
      <Calendar.Heading data-testid="heading" />
      <Calendar.Next>Next</Calendar.Next>
      <Calendar.Grid>
        <Calendar.Weekdays />
        <Calendar.Month {...(transition !== undefined && { transition })}>
          {({ month }) => <FreeDays month={month} data={data} />}
        </Calendar.Month>
      </Calendar.Grid>
    </Calendar.Root>
  );
}

/** Mounted with the real scheduler, outside React's act environment. */
function mount(ui: ReactNode): HTMLElement {
  leaveActEnvironment();
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  root.render(ui);
  onCleanup(() => {
    root.unmount();
    container.remove();
  });
  return container;
}

/** `expect.poll` with time for a machine that runs other suites as well. */
const eventually = <T,>(read: () => T) => expect.poll(read, { timeout: 10_000 });

const grid = () => document.querySelector("table")!;
const isBusy = () => grid().hasAttribute("aria-busy");
const shownBodies = () =>
  [...document.querySelectorAll("tbody")].filter((body) => body.offsetHeight > 0);
const at = () =>
  document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.localName;
/** What a frame shows: the month, busy or not, and where focus is. */
const look = () => {
  const bodies = shownBodies();
  const first = bodies[0]?.querySelector("td[tabindex]");
  const month = first?.getAttribute("aria-label")?.split(" ")[1];
  const busy = first?.hasAttribute("data-busy") ? " busy" : "";
  return `${bodies.length} ${screen.getByTestId("heading").textContent} ${month}${busy} @ ${at()}`;
};

/**
 * Every distinct frame while `body` runs and until `until` holds. `body` gets the list, to wait for a frame
 * in it: a poll of `look()` can see a state that no frame has recorded yet.
 */
async function frames(
  body: (seen: readonly string[]) => Promise<void>,
  until: () => boolean,
): Promise<string[]> {
  const seen: string[] = [];
  let on = true;
  const tick = () => {
    if (!on) return;
    const now = look();
    if (seen.at(-1) !== now) seen.push(now);
    requestAnimationFrame(tick);
  };
  tick();
  await body(seen);
  await eventually(until).toBe(true);
  await nextFrame();
  await nextFrame();
  on = false;
  return seen;
}

const shows = (month: string) => () =>
  !isBusy() && screen.getByTestId("heading").textContent === month;

const JAN = "1 January 2027 January @ Sunday, January 10, 2027";
const FEB = "1 February 2027 February @ Wednesday, February 10, 2027";
const FEB_BUSY = "1 February 2027 February busy @ Wednesday, February 10, 2027";

async function started(ui: ReactNode): Promise<void> {
  mount(ui);
  await enterGrid();
}

/** Waits for the first month, then tabs into its days. */
async function enterGrid(): Promise<void> {
  await eventually(() => document.querySelector("table") !== null && !isBusy()).toBe(true);
  for (let i = 0; i < 3 && !grid().contains(document.activeElement); i++) await user.tab();
  expect(look()).toBe(JAN);
}

describe("Calendar in the browser", () => {
  it("a month whose data is there: no busy frame, one move of focus", async () => {
    await started(<App data={monthData(150)} />);
    await frames(() => user.keyboard("{PageDown}"), shows("February 2027"));
    for (const [key, before, after] of [
      ["{PageUp}", FEB, JAN],
      ["{PageDown}", JAN, FEB],
    ] as const) {
      const seen = await frames(
        () => user.keyboard(key),
        () => look() === after,
      );
      // The first frame can already be the new month.
      expect([before, after]).toEqual(expect.arrayContaining(seen));
      expect(seen.at(-1)).toBe(after);
    }
  });

  // React holds the reveal of a Suspense fallback for 300 ms after it showed: the busy days are
  // not one. Timed in CI only, where nothing else runs on the machine.
  it(
    "a month that loads: busy, then loaded as soon as its data is there",
    { retry: 2 },
    async () => {
      const data = monthData(null);
      mount(<App data={data} />);
      await eventually(() => data.asked().length).toBe(1);
      data.open("2027-01");
      await enterGrid();
      let took = Infinity;
      const seen = await frames(
        async (recorded) => {
          await user.keyboard("{PageDown}");
          await eventually(() => recorded.at(-1)).toBe(FEB_BUSY);
          data.open("2027-02");
          await eventually(look).toBe(FEB);
          took = performance.now() - data.loadedAt.get("2027-02")!;
        },
        () => look() === FEB,
      );
      expect(seen.filter((frame) => frame !== JAN)).toEqual([FEB_BUSY, FEB]);
      if (inject("strictInputTiming")) expect(took).toBeLessThan(250);
    },
  );

  it("the rows of the month on its way out are not reachable", async () => {
    const data = monthData(null);
    mount(
      <>
        <App data={data} />
        <button>After</button>
      </>,
    );
    await eventually(() => data.asked().length).toBe(1);
    data.open("2027-01");
    await eventually(isBusy).toBe(false);
    await user.tab();
    await user.tab();
    await user.tab();
    await user.keyboard("{PageDown}");
    await eventually(look).toBe(FEB_BUSY);
    const hidden = document.querySelector<HTMLElement>("tbody[hidden]")!;
    expect(hidden).toHaveTextContent("31");
    expect(getComputedStyle(hidden).display).toBe("none");
    // `until-found` would let find-in-page reveal it.
    expect(hidden.getAttribute("hidden")).toBe("");
    await user.tab();
    expect(screen.getByText("After")).toHaveFocus();
    await user.tab({ shift: true });
    expect(look()).toBe(FEB_BUSY);
    data.open("2027-02");
    await eventually(look).toBe(FEB);
  });

  describe("streaming (calendar.md 3.1, 10)", () => {
    /** The shell in the document and hydrated, its days still loading on the server. */
    async function streamed(client: MonthData) {
      leaveActEnvironment();
      const server = monthData(null);
      const reader = (await renderToReadableStream(<App data={server} />)).getReader();
      const decoder = new TextDecoder();
      let pending: Promise<Chunk> | undefined;
      // The shell: what comes before the server waits for the data.
      let shell = "";
      for (;;) {
        pending = reader.read() as Promise<Chunk>;
        const first = await Promise.race([pending, sleep(100)]);
        if (first === undefined) break;
        shell += decoder.decode(first.value, { stream: true });
      }
      const host = document.createElement("div");
      document.body.append(host);
      onCleanup(() => host.remove());
      const container = document.createElement("div");
      host.append(container);
      /** Writes HTML as the parser would: its scripts run. */
      const write = (html: string, to: HTMLElement) => {
        const template = document.createElement("template");
        template.innerHTML = html;
        const scripts = [...template.content.querySelectorAll("script")];
        for (const script of scripts) script.remove();
        to.append(template.content);
        for (const script of scripts) {
          const copy = document.createElement("script");
          copy.textContent = script.textContent;
          host.append(copy);
        }
      };
      write(shell, container);
      // React takes a pending boundary of a document that has loaded for one the server gave up.
      Object.defineProperty(document, "readyState", { configurable: true, value: "loading" });
      const loaded = () => Reflect.deleteProperty(document, "readyState");
      onCleanup(loaded);
      const errors: unknown[] = [];
      const root = hydrateRoot(container, <App data={client} />, {
        onRecoverableError: (error) => errors.push(error),
      });
      onCleanup(() => root.unmount());
      return {
        errors,
        async finish() {
          server.open("2027-01");
          let html = "";
          for (let next = await pending!; !next.done; next = (await reader.read()) as Chunk) {
            html += decoder.decode(next.value, { stream: true });
          }
          write(html, host);
          loaded();
        },
      };
    }

    it("the busy days first, then the loaded ones in their place, hydrated without an error", async () => {
      const client = monthData(0);
      const { errors, finish } = await streamed(client);
      const busy = document.querySelectorAll("td[data-busy]");
      expect(busy).toHaveLength(31);
      expect(shownBodies()).toHaveLength(1);
      await finish();
      await eventually(() => document.querySelectorAll("td[data-busy]").length).toBe(0);
      expect(document.querySelectorAll("tbody td[tabindex]")).toHaveLength(31);
      expect(document.querySelector('td[aria-label="Tuesday, January 12, 2027"]')).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      await eventually(isBusy).toBe(false);
      await user.tab();
      await user.tab();
      await user.tab();
      expect(look()).toBe(JAN);
      await user.keyboard("{PageDown}");
      await eventually(look).toBe(FEB);
      expect(errors).toEqual([]);
    });

    it("three PageDowns while the first month is still streaming", async () => {
      const client = monthData(200);
      const { errors, finish } = await streamed(client);
      await eventually(() => Object.keys(grid()).some((key) => key.startsWith("__react"))).toBe(
        true,
      );
      await nextFrame();
      await user.tab();
      await user.tab();
      await user.tab();
      const lost: string[] = [];
      const tick = () => {
        if (document.activeElement === document.body) lost.push("body");
        frame = requestAnimationFrame(tick);
      };
      let frame = requestAnimationFrame(tick);
      await user.keyboard("{PageDown}{PageDown}{PageDown}");
      await finish();
      await eventually(shows("April 2027")).toBe(true);
      cancelAnimationFrame(frame);
      expect(lost).toEqual([]);
      expect(look()).toBe("1 April 2027 April @ Saturday, April 10, 2027");
      await user.keyboard("{PageUp}");
      await eventually(shows("March 2027")).toBe(true);
      expect(at()).toBe("Wednesday, March 10, 2027");
      expect(errors).toEqual([]);
    });
  });

  describe("a Retry button in the Month (calendar.md 5)", () => {
    class Boundary extends Component<
      { children: ReactNode; retry: () => void },
      { failed: boolean }
    > {
      override state = { failed: false };
      static getDerivedStateFromError() {
        return { failed: true };
      }
      override render() {
        if (!this.state.failed) return this.props.children;
        const retry = () => {
          this.props.retry();
          this.setState({ failed: false });
        };
        return (
          <tr>
            <td colSpan={7}>
              <button type="button" onClick={retry}>
                Retry
              </button>
            </td>
          </tr>
        );
      }
    }

    it.each(["click", "{Enter}", " "])("%s: focus is never on the body", async (way) => {
      let data = monthData(0);
      const broken: MonthData = { ...data, get: () => failure };
      let fail!: () => void;
      const failure = new Promise<never>((_, reject) => {
        fail = () => reject(new Error("offline"));
      });
      let current = data;
      mount(
        <Calendar.Root defaultValue="2027-01-10" locale="en-US" today="2027-01-05">
          <Calendar.Heading data-testid="heading" />
          <Calendar.Grid>
            <Calendar.Month>
              {({ month }) => (
                <Boundary key={month.toString()} retry={() => (current = data)}>
                  <Days month={month} data={() => current} />
                </Boundary>
              )}
            </Calendar.Month>
          </Calendar.Grid>
        </Calendar.Root>,
      );
      await enterGrid();
      data = monthData(null);
      current = broken;
      await user.keyboard("{PageDown}");
      // The busy days have focus before the load fails.
      await eventually(look).toBe(FEB_BUSY);
      fail();
      await eventually(() => screen.queryByText("Retry")).not.toBeNull();
      expect(document.activeElement).toBe(grid());
      const button = screen.getByText("Retry");
      if (way !== "click") await user.tab();
      const seen = await frames(
        async (recorded) => {
          if (way === "click") await user.click(button);
          else await user.keyboard(way);
          await eventually(() => recorded.at(-1)).toBe(FEB_BUSY);
          data.open("2027-02");
        },
        () => look() === FEB,
      );
      expect(seen.filter((frame) => frame.endsWith("@ body"))).toEqual([]);
      await user.keyboard("{ArrowRight}");
      expect(at()).toBe("Thursday, February 11, 2027");
    });
    function Days({ month, data }: { month: Temporal.PlainYearMonth; data: () => MonthData }) {
      return <FreeDays month={month} data={data()} />;
    }
  });

  it("a controlled value: an older save that ends moves neither the month nor the focus", async () => {
    const saves: (() => void)[] = [];
    function Controlled(): ReactNode {
      const [due, setDue] = useState<Temporal.PlainDate | string | null>("2027-01-10");
      return (
        <>
          <output>{due?.toString()}</output>
          <App
            data={data}
            value={due}
            defaultValue={undefined}
            valueChangeAction={async (next) => {
              await new Promise<void>((resolve) => saves.push(resolve));
              setDue(next);
            }}
          />
        </>
      );
    }
    const data = monthData(0);
    await started(<Controlled />);
    await user.keyboard("{ArrowRight}{Enter}{PageDown}");
    const there = "1 February 2027 February @ Thursday, February 11, 2027";
    await eventually(look).toBe(there);
    await user.keyboard("{Enter}");
    for (const [index, due] of ["2027-01-11", "2027-02-11"].entries()) {
      await eventually(() => saves.length).toBe(index + 1);
      const seen = await frames(
        async () => saves[index]!(),
        () => document.querySelector("output")!.textContent === due,
      );
      expect(seen).toEqual([there]);
    }
  });

  it("in a modal Dialog: a pick, the month that loads, and Escape", async () => {
    mount(
      <Dialog.Root>
        <Dialog.Trigger>Choose</Dialog.Trigger>
        <Dialog.Popup aria-label="Due">
          <App data={monthData(150)} />
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await eventually(() => screen.queryByText("Choose")).not.toBeNull();
    await user.click(screen.getByText("Choose"));
    await eventually(() => document.querySelector("dialog")?.open).toBe(true);
    await eventually(isBusy).toBe(false);
    for (let i = 0; i < 4 && !grid().contains(document.activeElement); i++) await user.tab();
    await user.keyboard("{PageDown}");
    await eventually(look).toBe(FEB);
    await user.keyboard("{ArrowRight}{Enter}");
    await eventually(() => document.activeElement?.getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{Escape}");
    await eventually(() => document.querySelector("dialog")?.open ?? false).toBe(false);
    expect(screen.getByText("Choose")).toHaveFocus();
  });

  it("`transition`: the month change animates, with its direction's type", async () => {
    addStyle(`
      ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) {
        animation-duration: 30ms;
      }
    `);
    const data = monthData(0);
    await started(<App data={data} transition="slide" />);
    await viewTransitionFinished();
    const types: string[][] = [];
    spyViewTransitions((arg) => {
      if (typeof arg === "object" && arg !== null) {
        types.push([...(arg.types ?? [])].filter((type) => !type.startsWith("fsui-i-")));
      }
    });
    await user.keyboard("{PageDown}");
    await eventually(look).toBe(FEB);
    await viewTransitionFinished();
    await user.keyboard("{PageUp}");
    await eventually(look).toBe(JAN);
    await viewTransitionFinished();
    expect(types).toEqual([
      ["fsui-calendar", "fsui-calendar-next"],
      ["fsui-calendar", "fsui-calendar-prev"],
    ]);
  });

  it("`transition` on a month that loads: the busy days at once, the loaded ones animate in", async () => {
    const data = monthData(null);
    mount(<App data={data} transition="slide" />);
    await eventually(() => data.asked().length).toBe(1);
    data.open("2027-01");
    await enterGrid();
    await viewTransitionFinished();
    const calls: string[] = [];
    spyViewTransitions((arg) => {
      const types = typeof arg === "object" && arg !== null ? [...(arg.types ?? [])] : [];
      calls.push(`${look()} ${types.includes("fsui-calendar-next")}`);
    });
    await frames(async (recorded) => {
      await user.keyboard("{PageDown}");
      await eventually(() => recorded.at(-1)).toBe(FEB_BUSY);
      data.open("2027-02");
    }, shows("February 2027"));
    await viewTransitionFinished();
    expect(calls).toEqual([`${FEB_BUSY} true`]);
  });

  it("no axe violation, loaded and busy; the day is a gridcell", async () => {
    const data = monthData(null);
    const container = mount(<App data={data} />);
    await eventually(() => data.asked().length).toBe(1);
    expect(await axeViolations(container)).toEqual([]);
    data.open("2027-01");
    await eventually(isBusy).toBe(false);
    expect(await axeViolations(container)).toEqual([]);
    if (browserName === "chromium") {
      const node = await axNodeOf(document.querySelector('td[aria-selected="true"]')!);
      expect(node.role?.value).toBe("gridcell");
      expect(node.name?.value).toBe("Sunday, January 10, 2027");
    }
  });

  it("in a Popover, Tab from a day leaves the popup, and the Grid is one Tab stop", async () => {
    mount(
      <>
        <Popover.Root defaultOpen={false}>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Popup aria-label="Day" initialFocus='[role="grid"]'>
            <Calendar.Root locale="en-US" defaultValue="2027-01-10">
              <Calendar.Previous>p</Calendar.Previous>
              <Calendar.Grid aria-label="Days" data-testid="tab-grid" />
            </Calendar.Root>
          </Popover.Popup>
        </Popover.Root>
        <button data-testid="after-popover">After</button>
      </>,
    );
    await user.click(await screen.findByText("Open"));
    const grid = screen.getByTestId("tab-grid");
    await expect.poll(() => document.activeElement?.tagName).toBe("TD");
    expect(grid.querySelectorAll('td[tabindex="0"]')).toHaveLength(1);
    expect(grid).toHaveAttribute("tabindex", "-1");
    await user.keyboard("{ArrowRight}");
    expect(grid.querySelectorAll('td[tabindex="0"]')).toHaveLength(1);
    await user.keyboard("{Tab}");
    expect(document.activeElement).toBe(screen.getByTestId("after-popover"));
    expect(grid.querySelectorAll('td[tabindex="0"]')).toHaveLength(0);
    expect(grid).toHaveAttribute("tabindex", "0");
  });

  it("hidden by an Activity while a day has the focus: Tab reaches the days again", async () => {
    let setMode: (mode: "visible" | "hidden") => void = () => {};
    function App() {
      const [mode, set] = useState<"visible" | "hidden">("visible");
      setMode = set;
      return (
        <>
          <button data-testid="before-activity">Before</button>
          <Activity mode={mode}>
            <Calendar.Root locale="en-US" defaultValue="2027-01-10">
              <Calendar.Grid aria-label="Days" data-testid="kept-grid" />
            </Calendar.Root>
          </Activity>
        </>
      );
    }
    mount(<App />);
    const grid = await screen.findByTestId("kept-grid");
    grid.focus();
    await user.keyboard("{ArrowRight}");
    const label = "Monday, January 11, 2027";
    expect(document.activeElement).toHaveAttribute("aria-label", label);
    setMode("hidden");
    await expect.poll(() => grid.checkVisibility()).toBe(false);
    await sleep(50);
    setMode("visible");
    await expect.poll(() => grid.checkVisibility()).toBe(true);
    screen.getByTestId("before-activity").focus();
    expect(grid).toHaveAttribute("tabindex", "0");
    expect(grid.querySelectorAll('td[tabindex="0"]')).toHaveLength(0);
    await user.keyboard("{Tab}");
    expect(document.activeElement).toHaveAttribute("aria-label", label);
  });
});
