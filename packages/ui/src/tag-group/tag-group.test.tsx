// TagGroup (design/components/tag-group.md): the rows of the jsdom test plan in
// design/CHANGELOG.md "2026-12-13, #319: TagGroup (design)": server HTML and hydration, removing
// (optimistic, pending, resolved, rejected, overlapping), disabled, focus after a removal, the
// announcement, Empty, memoized views, dev warnings. Transition types:
// tag-group-transition-types.test.tsx; types: tag-group.types.test.tsx; browser-only rows
// (`:focus-visible`, Tab order, axe, ViewTransition): tag-group.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Suspense, startTransition, use, useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ErrorCatcher,
  Gate,
  deferred,
  expectNotPending,
  expectPending,
  flushTasks,
  fulfilledPromise,
  hydrateFromServer,
  hydrationGate,
  setupUser,
  silenceErrors,
} from "../__tests__/helpers.js";
import type { Rejectable } from "../internal/types.js";
import { TagGroup } from "./index.js";
import type { TagGroupRemoveDetails, TagGroupRootState } from "./index.js";

const LABELS = ["bug", "docs", "ui"] as const;

type RemoveAction = (value: string, details: TagGroupRemoveDetails & Rejectable) => unknown;

interface TagsProps {
  readonly tags?: readonly string[];
  readonly removeAction?: RemoveAction;
  readonly disabled?: boolean;
  readonly disabledTags?: readonly string[];
  /** Tags rendered without a Remove. */
  readonly fixed?: readonly string[];
  readonly label?: boolean;
  readonly announceRemoved?: (labels: readonly string[], state: TagGroupRootState) => string | null;
  readonly children?: ReactNode;
  /** Rendered in the List after the Tags: the consumer's own items (tag-group.md 1). */
  readonly extra?: ReactNode;
}

function Tags({
  tags = LABELS,
  removeAction,
  disabled,
  disabledTags = [],
  fixed = [],
  label = true,
  announceRemoved,
  children,
  extra,
}: TagsProps): ReactNode {
  return (
    <TagGroup.Root
      removeAction={removeAction}
      disabled={disabled}
      announceRemoved={announceRemoved}
    >
      {label && <TagGroup.Label data-testid="label">Labels</TagGroup.Label>}
      <TagGroup.List data-testid="list">
        {tags.map((t) => (
          <TagGroup.Tag
            key={t}
            value={t}
            data-testid={`tag-${t}`}
            disabled={disabledTags.includes(t)}
          >
            {t}
            {!fixed.includes(t) && (
              <TagGroup.Remove aria-label={`Remove ${t}`} data-testid={`rm-${t}`}>
                ×
              </TagGroup.Remove>
            )}
          </TagGroup.Tag>
        ))}
        {extra}
      </TagGroup.List>
      <TagGroup.Empty data-testid="empty">No labels</TagGroup.Empty>
      {children}
    </TagGroup.Root>
  );
}

/** The app owns the tags; the action drops the value inside its transition when it resolves. */
function App({
  initial = LABELS,
  wait,
  ...rest
}: Omit<TagsProps, "tags" | "removeAction"> & {
  initial?: readonly string[];
  /** Awaited before the app updates its data; rejects to fail the removal. */
  wait: (value: string) => Promise<unknown>;
}): ReactNode {
  const [tags, setTags] = useState<readonly string[]>(initial);
  return (
    <Tags
      {...rest}
      tags={tags}
      removeAction={async (value) => {
        await wait(value);
        startTransition(() => setTags((prev) => prev.filter((t) => t !== value)));
      }}
    />
  );
}

const list = () => screen.getByTestId("list");
const tag = (v: string) => screen.queryByTestId(`tag-${v}`);
const rm = (v: string) => screen.getByTestId(`rm-${v}`);
const active = () => document.activeElement;
const shown = () =>
  [...list().querySelectorAll("li")].map((li) => li.dataset.testid?.slice(4) ?? "");

/** Focus a Remove, then press it with Enter (the button's own activation). */
async function pressWithKeyboard(user: ReturnType<typeof setupUser>, v: string): Promise<void> {
  act(() => rm(v).focus());
  await user.keyboard("{Enter}");
}

function stubAriaNotify() {
  const notify = vi.fn();
  Object.defineProperty(Element.prototype, "ariaNotify", {
    configurable: true,
    value: function (this: Element, message: string) {
      notify(this, message);
    },
  });
  return notify;
}

afterEach(() => {
  delete (Element.prototype as { ariaNotify?: unknown }).ariaNotify;
});

describe("TagGroup (jsdom)", () => {
  describe("server HTML and hydration (tag-group.md 7, collection.md 17.9)", () => {
    it("renders ul, li and button type=button; the List names the Label and has tabindex -1", () => {
      const host = document.createElement("div");
      host.innerHTML = renderToString(<Tags removeAction={() => {}} />);
      const ul = host.querySelector("ul")!;
      expect(ul.getAttribute("tabindex")).toBe("-1");
      expect(ul.hasAttribute("role")).toBe(false);
      const labelId = ul.getAttribute("aria-labelledby");
      expect(host.querySelector(`[id="${labelId}"]`)?.textContent).toBe("Labels");
      const items = [...ul.children];
      expect(items.map((li) => li.tagName)).toEqual(["LI", "LI", "LI"]);
      for (const li of items) {
        expect(li.hasAttribute("role")).toBe(false);
        expect(li.hasAttribute("tabindex")).toBe(false);
        const button = li.querySelector("button")!;
        expect(button.getAttribute("type")).toBe("button");
        expect(button.hasAttribute("tabindex")).toBe(false);
      }
      expect(ul.hasAttribute("data-empty")).toBe(false);
      expect(host.textContent).not.toContain("No labels");
    });

    it("no Label: no aria-labelledby after hydration (conventions 1.1.1); the consumer's aria-label stays", async () => {
      const ui = (
        <TagGroup.Root>
          <TagGroup.List aria-label="Labels" data-testid="list">
            <TagGroup.Tag value="bug">bug</TagGroup.Tag>
          </TagGroup.List>
        </TagGroup.Root>
      );
      const host = document.createElement("div");
      host.innerHTML = renderToString(ui);
      // The server cannot know whether a Label follows: it keeps the reference (1.1.1).
      expect(host.querySelector("ul")!.hasAttribute("aria-labelledby")).toBe(true);
      await hydrateFromServer(ui);
      expect(list()).not.toHaveAttribute("aria-labelledby");
      expect(list()).toHaveAttribute("aria-label", "Labels");
    });

    it("a consumer aria-labelledby is token-merged with the Label's id", () => {
      render(
        <TagGroup.Root>
          <TagGroup.Label>Labels</TagGroup.Label>
          <TagGroup.List aria-labelledby="extra" data-testid="list" />
        </TagGroup.Root>,
      );
      const tokens = list().getAttribute("aria-labelledby")!.split(" ");
      expect(tokens).toHaveLength(2);
      expect(tokens).toContain("extra");
    });

    it("hydrates without an error; a press after hydration removes", async () => {
      const errors = vi.spyOn(console, "error");
      const action = vi.fn<RemoveAction>();
      await hydrateFromServer(<Tags removeAction={action} />);
      expect(errors).not.toHaveBeenCalled();
      expect(list()).not.toHaveAttribute("data-empty");
      expect(screen.queryByTestId("empty")).toBeNull();
      await setupUser().click(rm("docs"));
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![0]).toBe("docs");
    });

    it("server HTML of a List with no tags: not empty until hydrated, then Empty shows", async () => {
      const ui = <Tags tags={[]} />;
      const host = document.createElement("div");
      host.innerHTML = renderToString(ui);
      expect(host.querySelector("ul")!.hasAttribute("data-empty")).toBe(false);
      expect(host.textContent).not.toContain("No labels");
      await hydrateFromServer(ui);
      expect(list()).toHaveAttribute("data-empty", "");
      expect(screen.getByTestId("empty")).toHaveTextContent("No labels");
    });

    it("tags in a Suspense boundary that hydrates later: never empty, no Empty in any commit", async () => {
      function Late({ gate }: { gate: Promise<void> }): ReactNode {
        return (
          <TagGroup.Root>
            <TagGroup.List aria-label="Labels" data-testid="list">
              <Suspense fallback={null}>
                <Gate promise={gate}>
                  {LABELS.map((t) => (
                    <TagGroup.Tag key={t} value={t} data-testid={`tag-${t}`}>
                      {t}
                    </TagGroup.Tag>
                  ))}
                </Gate>
              </Suspense>
            </TagGroup.List>
            <TagGroup.Empty data-testid="empty">No labels</TagGroup.Empty>
          </TagGroup.Root>
        );
      }
      const g = hydrationGate();
      const { container } = await hydrateFromServer(<Late gate={fulfilledPromise()} />, {
        client: <Late gate={g.promise} />,
        inAct: true,
      });
      const seen: string[] = [];
      const record = () => {
        const ul = container.querySelector("ul");
        if (ul === null) return;
        seen.push(
          `${ul.hasAttribute("data-empty") ? "empty" : "-"} ${container.textContent?.includes("No labels") ? "Empty" : "-"}`,
        );
      };
      const mo = new MutationObserver(record);
      mo.observe(container, { attributes: true, childList: true, subtree: true });
      await flushTasks(2);
      record();
      expect(list()).not.toHaveAttribute("data-empty");
      expect(screen.queryByTestId("empty")).toBeNull();
      await act(async () => g.open());
      await flushTasks(2);
      record();
      mo.takeRecords();
      mo.disconnect();
      expect(tag("bug")).toBeInTheDocument();
      expect(list()).not.toHaveAttribute("data-empty");
      expect(seen.filter((s) => s !== "- -")).toEqual([]);
    });

    const addItem = (
      <li key="add" data-testid="add">
        <button type="button">Add label</button>
      </li>
    );

    it("a non-Tag <li> in the List (client mount) does not hold Empty back", async () => {
      const d = deferred();
      render(<App initial={["only"]} wait={() => d.promise} extra={addItem} />);
      expect(list()).not.toHaveAttribute("data-empty");
      await setupUser().click(rm("only"));
      expect(list()).toHaveAttribute("data-empty", "");
      expect(screen.getByTestId("empty")).toBeInTheDocument();
      await act(async () => d.resolve());
      expect(tag("only")).toBeNull();
      expect(screen.getByTestId("add")).toBeInTheDocument();
      expect(list()).toHaveAttribute("data-empty", "");
      expect(screen.getByTestId("empty")).toBeInTheDocument();
    });

    it("a non-Tag <li> in the server HTML: settled at hydration; Empty when the last tag goes", async () => {
      const ui = <App initial={["only"]} wait={() => Promise.resolve()} extra={addItem} />;
      await hydrateFromServer(ui);
      expect(list()).not.toHaveAttribute("data-empty");
      await setupUser().click(rm("only"));
      await act(async () => {});
      expect(tag("only")).toBeNull();
      expect(list()).toHaveAttribute("data-empty", "");
      expect(screen.getByTestId("empty")).toBeInTheDocument();
    });

    it("a non-Tag <li> beside tags in a Suspense boundary: busy until the boundary hydrates, then settled", async () => {
      function Late({ gate, tags }: { gate: Promise<void>; tags: readonly string[] }): ReactNode {
        return (
          <TagGroup.Root>
            <TagGroup.List aria-label="Labels" data-testid="list">
              <li data-testid="add">Add</li>
              <Suspense fallback={null}>
                <Gate promise={gate}>
                  <li>More…</li>
                  {tags.map((t) => (
                    <TagGroup.Tag key={t} value={t} data-testid={`tag-${t}`}>
                      {t}
                    </TagGroup.Tag>
                  ))}
                </Gate>
              </Suspense>
            </TagGroup.List>
            <TagGroup.Empty data-testid="empty">No labels</TagGroup.Empty>
          </TagGroup.Root>
        );
      }
      const g = hydrationGate();
      const { rerender } = await hydrateFromServer(
        <Late gate={fulfilledPromise()} tags={LABELS} />,
        { client: <Late gate={g.promise} tags={LABELS} />, inAct: true },
      );
      await flushTasks(2);
      // The boundary's server tags have not registered: not empty.
      expect(list()).not.toHaveAttribute("data-empty");
      expect(screen.queryByTestId("empty")).toBeNull();
      await act(async () => g.open());
      await flushTasks(2);
      expect(tag("bug")).toBeInTheDocument();
      // Its "More…" item never registers: the hydrated boundary does not keep the List busy.
      rerender(<Late gate={g.promise} tags={[]} />);
      expect(list()).toHaveAttribute("data-empty", "");
      expect(screen.getByTestId("empty")).toBeInTheDocument();
    });
  });

  describe("removing (tag-group.md 3)", () => {
    it("the Tag is gone in the press's commit; removeAction(value, details) once; pending until it settles", async () => {
      const d = deferred();
      const action = vi.fn<RemoveAction>(() => d.promise);
      const states: TagGroupRootState[] = [];
      render(<Tags removeAction={action} />);
      // Read the Root state through a function child in a separate render.
      const { unmount } = render(
        <TagGroup.Root removeAction={action}>
          {(state) => {
            states.push(state);
            return (
              <TagGroup.List data-testid="list2">
                <TagGroup.Tag value="x" data-testid="tag-x">
                  x<TagGroup.Remove aria-label="Remove x" data-testid="rm-x" />
                </TagGroup.Tag>
              </TagGroup.List>
            );
          }}
        </TagGroup.Root>,
      );
      const user = setupUser();
      await user.click(rm("docs"));
      expect(tag("docs")).toBeNull();
      expect(shown()).toEqual(["bug", "ui"]);
      expect(action).toHaveBeenCalledTimes(1);
      const [value, details] = action.mock.calls[0]!;
      expect(value).toBe("docs");
      expect(details.event?.type).toBe("click");
      expect(Object.keys(details)).toEqual([]);
      expectPending(list());
      expectPending(screen.getByTestId("label"));
      await act(async () => d.resolve());
      expectNotPending(list());
      expectNotPending(screen.getByTestId("label"));
      // The app did not update its data: the tag shows again (the library holds no list).
      expect(shown()).toEqual(["bug", "docs", "ui"]);

      // state.removing and state.pending through the function form.
      const d2 = deferred();
      action.mockImplementation(() => d2.promise);
      await user.click(screen.getByTestId("rm-x"));
      expect(states.at(-1)).toEqual({ removing: ["x"], pending: true, disabled: false });
      expect(screen.queryByTestId("tag-x")).toBeNull();
      await act(async () => d2.resolve());
      expect(states.at(-1)).toEqual({ removing: [], pending: false, disabled: false });
      unmount();
    });

    it("resolved with the app's data updated: the tag never shows again", async () => {
      const d = deferred();
      render(<App wait={() => d.promise} />);
      const seen: string[][] = [];
      const mo = new MutationObserver(() => seen.push(shown()));
      mo.observe(list(), { childList: true, subtree: true });
      await setupUser().click(rm("docs"));
      await act(async () => d.resolve());
      mo.disconnect();
      expect(shown()).toEqual(["bug", "ui"]);
      expect(seen.every((tags) => !tags.includes("docs"))).toBe(true);
      expectNotPending(list());
    });

    it("rejected: the tag returns in its place, remounted; the error reaches the boundary", async () => {
      silenceErrors();
      const d = deferred();
      const onError = vi.fn();
      render(
        <ErrorCatcher onError={onError}>
          <App wait={() => d.promise} />
        </ErrorCatcher>,
      );
      await setupUser().click(rm("docs"));
      expect(shown()).toEqual(["bug", "ui"]);
      await act(async () => d.reject(new Error("offline")));
      expect(onError).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("error-catcher")).toHaveTextContent("offline");
    });

    it("details.reject(): the tag returns in its place; nothing reaches a boundary", async () => {
      const d = deferred<boolean>();
      const onError = vi.fn();
      render(
        <ErrorCatcher onError={onError}>
          <Tags
            removeAction={async (_value, details) => {
              if (!(await d.promise)) details.reject();
            }}
          />
        </ErrorCatcher>,
      );
      await setupUser().click(rm("docs"));
      expect(shown()).toEqual(["bug", "ui"]);
      await act(async () => d.resolve(false));
      expect(shown()).toEqual(["bug", "docs", "ui"]);
      expect(onError).not.toHaveBeenCalled();
      expectNotPending(list());
    });

    it("two removals overlap and one rejects: only its own tag returns", async () => {
      const waits = new Map([
        ["bug", deferred<boolean>()],
        ["docs", deferred<boolean>()],
      ]);
      function Overlap(): ReactNode {
        const [tags, setTags] = useState<readonly string[]>(LABELS);
        return (
          <Tags
            tags={tags}
            removeAction={async (value, details) => {
              if (!(await waits.get(value)!.promise)) {
                details.reject();
                return;
              }
              startTransition(() => setTags((prev) => prev.filter((t) => t !== value)));
            }}
          />
        );
      }
      render(<Overlap />);
      const user = setupUser();
      await user.click(rm("bug"));
      await user.click(rm("docs"));
      expect(shown()).toEqual(["ui"]);
      await act(async () => waits.get("docs")!.resolve(false));
      // React entangles the two async actions: the rejected one is rolled back with the burst,
      // when the other settles (as every set-valued owner, conventions 2.5).
      expect(shown()).toEqual(["ui"]);
      await act(async () => waits.get("bug")!.resolve(true));
      expect(shown()).toEqual(["docs", "ui"]);
      expectNotPending(list());
    });

    it("a thrown error of a superseded removal goes to reportError; the latest one's to the boundary", async () => {
      silenceErrors();
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const onError = vi.fn();
      const waits = new Map([
        ["bug", deferred()],
        ["docs", deferred()],
      ]);
      render(
        <ErrorCatcher onError={onError}>
          <Tags removeAction={(value) => waits.get(value)!.promise} />
        </ErrorCatcher>,
      );
      const user = setupUser();
      await user.click(rm("bug"));
      await user.click(rm("docs"));
      // "bug" is superseded by the later "docs" removal (conventions 2.4).
      await act(async () => waits.get("bug")!.reject(new Error("bug failed")));
      expect(reportError).toHaveBeenCalledTimes(1);
      expect((reportError.mock.calls[0]![0] as Error).message).toBe("bug failed");
      expect(onError).not.toHaveBeenCalled();
      await act(async () => waits.get("docs")!.reject(new Error("docs failed")));
      expect(onError).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("error-catcher")).toHaveTextContent("docs failed");
      expect(reportError).toHaveBeenCalledTimes(1);
    });

    it("the action refetches and the tags suspend in its transition: the old tags minus the hidden one stay, no fallback", async () => {
      const cache = new Map<number, Promise<readonly string[]>>();
      const first = deferred<readonly string[]>();
      first.resolve(LABELS);
      cache.set(0, first.promise);
      const refetch = deferred<readonly string[]>();
      cache.set(1, refetch.promise);
      const save = deferred();
      function Loaded({ version }: { version: number }): ReactNode {
        return <Tags tags={use(cache.get(version)!)} removeAction={action} />;
      }
      let setVersion: (v: number) => void = () => {};
      const action = async () => {
        await save.promise;
        startTransition(() => setVersion(1));
      };
      function Refetching(): ReactNode {
        const [version, set] = useState(0);
        setVersion = set;
        return (
          <Suspense fallback={<p data-testid="fallback">Loading</p>}>
            <Loaded version={version} />
          </Suspense>
        );
      }
      await act(async () => {
        render(<Refetching />);
      });
      const seen: string[] = [];
      const mo = new MutationObserver(() =>
        seen.push(screen.queryByTestId("fallback") ? "fallback" : shown().join(",")),
      );
      mo.observe(document.body, { childList: true, subtree: true });
      await setupUser().click(rm("docs"));
      expect(shown()).toEqual(["bug", "ui"]);
      await act(async () => save.resolve());
      // The refetch suspends inside the action's transition: the old list stays, docs hidden.
      expect(screen.queryByTestId("fallback")).toBeNull();
      expect(shown()).toEqual(["bug", "ui"]);
      expectPending(list());
      await act(async () => refetch.resolve(["bug", "ui"]));
      mo.disconnect();
      expect(shown()).toEqual(["bug", "ui"]);
      expectNotPending(list());
      expect(seen.filter((s) => s === "fallback" || s.includes("docs"))).toEqual([]);
    });

    it("a press while the tag's own removal is in flight is not possible; another tag's press stacks", async () => {
      const d = deferred();
      const action = vi.fn<RemoveAction>(() => d.promise);
      render(<Tags removeAction={action} />);
      const user = setupUser();
      await user.click(rm("bug"));
      await user.click(rm("ui"));
      expect(action.mock.calls.map(([v]) => v)).toEqual(["bug", "ui"]);
      expect(shown()).toEqual(["docs"]);
      await act(async () => d.resolve());
      expect(shown()).toEqual(["bug", "docs", "ui"]);
    });

    it("without removeAction a press does nothing", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      render(<Tags />);
      await setupUser().click(rm("docs"));
      expect(shown()).toEqual(["bug", "docs", "ui"]);
      expectNotPending(list());
    });

    it("an app-side removal dispatches nothing", () => {
      const action = vi.fn<RemoveAction>();
      const { rerender } = render(<Tags removeAction={action} />);
      rerender(<Tags removeAction={action} tags={["bug", "ui"]} />);
      expect(action).not.toHaveBeenCalled();
      expectNotPending(list());
    });
  });

  describe("disabled (tag-group.md 7)", () => {
    it("Root disabled: every Remove natively disabled, data-disabled on all parts, nothing dispatches", async () => {
      const action = vi.fn<RemoveAction>();
      render(<Tags removeAction={action} disabled />);
      for (const v of LABELS) {
        expect(rm(v)).toBeDisabled();
        expect(rm(v)).toHaveAttribute("data-disabled", "");
        expect(tag(v)).toHaveAttribute("data-disabled", "");
      }
      expect(list()).toHaveAttribute("data-disabled", "");
      expect(screen.getByTestId("label")).toHaveAttribute("data-disabled", "");
      fireEvent.click(rm("docs"));
      expect(action).not.toHaveBeenCalled();
      expect(shown()).toEqual(["bug", "docs", "ui"]);
    });

    it("Tag disabled: its Remove only; Remove's own disabled", async () => {
      const action = vi.fn<RemoveAction>();
      render(
        <TagGroup.Root removeAction={action}>
          <TagGroup.List data-testid="list">
            <TagGroup.Tag value="a" disabled data-testid="tag-a">
              a<TagGroup.Remove aria-label="Remove a" data-testid="rm-a" />
            </TagGroup.Tag>
            <TagGroup.Tag value="b" data-testid="tag-b">
              b<TagGroup.Remove aria-label="Remove b" data-testid="rm-b" disabled />
            </TagGroup.Tag>
            <TagGroup.Tag value="c" data-testid="tag-c">
              c<TagGroup.Remove aria-label="Remove c" data-testid="rm-c" />
            </TagGroup.Tag>
          </TagGroup.List>
        </TagGroup.Root>,
      );
      expect(rm("a")).toBeDisabled();
      expect(tag("a")).toHaveAttribute("data-disabled", "");
      expect(rm("b")).toBeDisabled();
      expect(tag("b")).not.toHaveAttribute("data-disabled");
      expect(rm("c")).toBeEnabled();
      expect(list()).not.toHaveAttribute("data-disabled");
      fireEvent.click(rm("a"));
      fireEvent.click(rm("b"));
      expect(action).not.toHaveBeenCalled();
    });

    it("the function forms receive the state", () => {
      render(
        <TagGroup.Root disabled>
          <TagGroup.List className={(s) => `list ${s.empty} ${s.disabled}`} data-testid="list">
            <TagGroup.Tag
              value="a"
              className={(s) => `tag ${s.value} ${s.disabled}`}
              data-testid="tag-a"
            >
              {(s) => (
                <>
                  {`text ${s.value}`}
                  <TagGroup.Remove
                    aria-label="Remove a"
                    className={(r) => `rm ${r.disabled}`}
                    data-testid="rm-a"
                  />
                </>
              )}
            </TagGroup.Tag>
          </TagGroup.List>
        </TagGroup.Root>,
      );
      expect(list()).toHaveClass("list", "false", "true");
      expect(tag("a")).toHaveClass("tag", "a", "true");
      expect(rm("a")).toHaveClass("rm", "true");
    });
  });

  describe("focus after a removal (tag-group.md 5, collection.md 17.5)", () => {
    function Five(props: Omit<TagsProps, "tags">): ReactNode {
      return <Tags tags={["a", "b", "c", "d", "e"]} {...props} />;
    }

    it("Enter on the middle tag: the next Remove; on the last: the previous; on the only one: the List", async () => {
      const d = deferred();
      const user = setupUser();
      render(<App initial={["a", "b", "c"]} wait={() => d.promise} />);
      await pressWithKeyboard(user, "b");
      expect(tag("b")).toBeNull();
      expect(active()).toBe(rm("c"));
      await pressWithKeyboard(user, "c");
      expect(active()).toBe(rm("a"));
      await pressWithKeyboard(user, "a");
      expect(active()).toBe(list());
      expect(screen.getByTestId("empty")).toBeInTheDocument();
      await act(async () => d.resolve());
      expect(shown()).toEqual([]);
      expect(active()).toBe(list());
    });

    it("a tag without a Remove and a disabled one are not destinations", async () => {
      const action = vi.fn<RemoveAction>(() => deferred().promise);
      const user = setupUser();
      render(<Five removeAction={action} fixed={["c"]} disabledTags={["d"]} />);
      await pressWithKeyboard(user, "b");
      expect(active()).toBe(rm("e"));
      await pressWithKeyboard(user, "e");
      expect(active()).toBe(rm("a"));
      await pressWithKeyboard(user, "a");
      expect(active()).toBe(list());
    });

    it("focus outside the removed tag: nothing moves", async () => {
      const action = vi.fn<RemoveAction>(() => deferred().promise);
      render(
        <>
          <button type="button" data-testid="outside">
            outside
          </button>
          <Five removeAction={action} />
        </>,
      );
      act(() => screen.getByTestId("outside").focus());
      // A pointer press that does not focus the button (WebKit).
      act(() => {
        fireEvent.click(rm("c"));
      });
      expect(tag("c")).toBeNull();
      expect(active()).toBe(screen.getByTestId("outside"));
    });

    it("focus on a link inside a tag the app removes: repaired, nothing dispatched or announced", () => {
      const notify = stubAriaNotify();
      const action = vi.fn<RemoveAction>();
      const ui = (tags: readonly string[]) => (
        <TagGroup.Root removeAction={action}>
          <TagGroup.List data-testid="list">
            {tags.map((t) => (
              <TagGroup.Tag key={t} value={t} data-testid={`tag-${t}`}>
                <a href={`#${t}`} data-testid={`link-${t}`}>
                  {t}
                </a>
                <TagGroup.Remove aria-label={`Remove ${t}`} data-testid={`rm-${t}`} />
              </TagGroup.Tag>
            ))}
          </TagGroup.List>
        </TagGroup.Root>
      );
      const { rerender } = render(ui(["a", "b", "c"]));
      act(() => screen.getByTestId("link-b").focus());
      rerender(ui(["a", "c"]));
      expect(active()).toBe(rm("c"));
      expect(action).not.toHaveBeenCalled();
      expect(notify).not.toHaveBeenCalled();
    });

    it("several tags removed in one commit: the nearest survivor", () => {
      const { rerender } = render(<Tags tags={["a", "b", "c", "d", "e"]} />);
      act(() => rm("b").focus());
      rerender(<Tags tags={["a", "e"]} />);
      expect(active()).toBe(rm("e"));
      rerender(<Tags tags={["a"]} />);
      expect(active()).toBe(rm("a"));
    });

    it("no focusout towards <body>: through the List, then to the destination", async () => {
      const action = vi.fn<RemoveAction>(() => deferred().promise);
      const user = setupUser();
      render(<Five removeAction={action} />);
      act(() => rm("c").focus());
      const outs: (EventTarget | null)[] = [];
      const onOut = (e: FocusEvent) => outs.push(e.relatedTarget);
      document.addEventListener("focusout", onOut);
      try {
        await user.keyboard("{Enter}");
      } finally {
        document.removeEventListener("focusout", onOut);
      }
      expect(outs).toEqual([list(), rm("d")]);
    });

    it("a tag that comes back (rejected) does not take focus", async () => {
      const d = deferred<boolean>();
      const user = setupUser();
      render(
        <Tags
          removeAction={async (_v, details) => {
            if (!(await d.promise)) details.reject();
          }}
        />,
      );
      await pressWithKeyboard(user, "docs");
      expect(active()).toBe(rm("ui"));
      await act(async () => d.resolve(false));
      expect(tag("docs")).toBeInTheDocument();
      expect(active()).toBe(rm("ui"));
    });

    it("the last tag returns after a rejection: focus stays on the List, Empty leaves", async () => {
      const d = deferred<boolean>();
      const user = setupUser();
      render(
        <Tags
          tags={["only"]}
          removeAction={async (_v, details) => {
            if (!(await d.promise)) details.reject();
          }}
        />,
      );
      await pressWithKeyboard(user, "only");
      expect(active()).toBe(list());
      expect(list()).toHaveAttribute("data-empty", "");
      expect(screen.getByTestId("empty")).toBeInTheDocument();
      await act(async () => d.resolve(false));
      expect(tag("only")).toBeInTheDocument();
      expect(list()).not.toHaveAttribute("data-empty");
      expect(screen.queryByTestId("empty")).toBeNull();
      expect(active()).toBe(list());
    });

    it("while Empty renders it describes the List, token-merged with the consumer's aria-describedby", async () => {
      const d = deferred<boolean>();
      render(
        <TagGroup.Root
          removeAction={async (_v, details) => {
            if (!(await d.promise)) details.reject();
          }}
        >
          <TagGroup.List data-testid="list" aria-describedby="hint">
            <TagGroup.Tag value="only">
              only
              <TagGroup.Remove aria-label="Remove only" data-testid="rm-only" />
            </TagGroup.Tag>
          </TagGroup.List>
          <TagGroup.Empty data-testid="empty">No labels</TagGroup.Empty>
        </TagGroup.Root>,
      );
      expect(list()).toHaveAttribute("aria-describedby", "hint");
      await pressWithKeyboard(setupUser(), "only");
      expect(active()).toBe(list());
      const empty = screen.getByTestId("empty");
      expect(empty.id).not.toBe("");
      expect(list().getAttribute("aria-describedby")!.split(" ").sort()).toEqual(
        ["hint", empty.id].sort(),
      );
      expect(list()).toHaveAccessibleDescription(expect.stringContaining("No labels"));
      await act(async () => d.resolve(false));
      expect(list()).toHaveAttribute("aria-describedby", "hint");
    });

    it("no Empty part: an empty List has no aria-describedby", async () => {
      render(
        <TagGroup.Root>
          <TagGroup.List data-testid="list" />
        </TagGroup.Root>,
      );
      expect(list()).toHaveAttribute("data-empty", "");
      expect(list()).not.toHaveAttribute("aria-describedby");
    });

    it("a changed label or disabled of the focused tag is not a removal", () => {
      const ui = (label: string) => (
        <TagGroup.Root>
          <TagGroup.List>
            <TagGroup.Tag value="a" label={label}>
              a<TagGroup.Remove aria-label="Remove a" data-testid="rm-a" />
            </TagGroup.Tag>
            <TagGroup.Tag value="b">
              b<TagGroup.Remove aria-label="Remove b" data-testid="rm-b" />
            </TagGroup.Tag>
          </TagGroup.List>
        </TagGroup.Root>
      );
      const { rerender } = render(ui("x"));
      act(() => rm("a").focus());
      rerender(ui("y"));
      expect(active()).toBe(rm("a"));
    });

    it("an unmounting TagGroup repairs nothing", () => {
      const { rerender } = render(
        <>
          <Five />
          <button type="button">after</button>
        </>,
      );
      act(() => rm("c").focus());
      rerender(<button type="button">after</button>);
      expect(active()).toBe(document.body);
    });
  });

  describe("announcement (tag-group.md 6)", () => {
    it("on the List with the default string, before the action settles; none on rollback", async () => {
      const notify = stubAriaNotify();
      const d = deferred<boolean>();
      render(
        <Tags
          removeAction={async (_v, details) => {
            if (!(await d.promise)) details.reject();
          }}
        />,
      );
      await setupUser().click(rm("docs"));
      expect(notify).toHaveBeenCalledTimes(1);
      expect(notify).toHaveBeenCalledWith(list(), "docs removed");
      await act(async () => d.resolve(false));
      expect(notify).toHaveBeenCalledTimes(1);
    });

    it("the label prop wins over the text; the text skips aria-hidden content and the Remove", async () => {
      const notify = stubAriaNotify();
      render(
        <TagGroup.Root removeAction={() => deferred().promise}>
          <TagGroup.List data-testid="list">
            <TagGroup.Tag value="a" label="Alpha">
              a<TagGroup.Remove aria-label="Remove a" data-testid="rm-a" />
            </TagGroup.Tag>
            <TagGroup.Tag value="b">
              <span aria-hidden="true">●</span> Bravo{"  "}
              <em>team</em>
              <TagGroup.Remove aria-label="Remove b" data-testid="rm-b">
                ×
              </TagGroup.Remove>
            </TagGroup.Tag>
            <TagGroup.Tag value="c">
              <TagGroup.Remove aria-label="Remove c" data-testid="rm-c" />
            </TagGroup.Tag>
          </TagGroup.List>
        </TagGroup.Root>,
      );
      const user = setupUser();
      await user.click(rm("a"));
      await user.click(rm("b"));
      await user.click(rm("c"));
      expect(notify.mock.calls.map(([, m]) => m)).toEqual([
        "Alpha removed",
        "Bravo team removed",
        // No text at all: the value.
        "c removed",
      ]);
    });

    it("announceRemoved overrides the string, gets the state, and null announces nothing", async () => {
      const notify = stubAriaNotify();
      const compose = vi.fn((labels: readonly string[], state: TagGroupRootState) =>
        labels[0] === "bug" ? null : `${labels.join("+")} gone (${state.removing.length})`,
      );
      render(<Tags removeAction={() => deferred().promise} announceRemoved={compose} />);
      const user = setupUser();
      await user.click(rm("bug"));
      await user.click(rm("docs"));
      expect(notify.mock.calls.map(([, m]) => m)).toEqual(["docs gone (1)"]);
      expect(compose).toHaveBeenCalledTimes(2);
    });

    it("nothing is announced where ariaNotify is missing, and the removal still runs", async () => {
      const compose = vi.fn(() => "x");
      const action = vi.fn<RemoveAction>();
      render(<Tags removeAction={action} announceRemoved={compose} />);
      await setupUser().click(rm("docs"));
      expect(compose).not.toHaveBeenCalled();
      expect(action).toHaveBeenCalledTimes(1);
    });
  });

  describe("views (collection.md 17.8)", () => {
    it("a removal renders no other tag's content and no other Remove", async () => {
      const renders: string[] = [];
      render(
        <TagGroup.Root removeAction={() => deferred().promise}>
          <TagGroup.List>
            {LABELS.map((t) => (
              <TagGroup.Tag key={t} value={t} data-testid={`tag-${t}`}>
                {() => {
                  renders.push(t);
                  return (
                    <>
                      {t}
                      <TagGroup.Remove
                        aria-label={`Remove ${t}`}
                        data-testid={`rm-${t}`}
                        className={() => {
                          renders.push(`rm-${t}`);
                          return undefined;
                        }}
                      />
                    </>
                  );
                }}
              </TagGroup.Tag>
            ))}
          </TagGroup.List>
        </TagGroup.Root>,
      );
      renders.length = 0;
      await setupUser().click(rm("docs"));
      expect(renders).toEqual([]);
    });
  });

  describe("dev warnings", () => {
    it("a Remove without an accessible name", async () => {
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      render(
        <TagGroup.Root removeAction={() => {}}>
          <TagGroup.List>
            <TagGroup.Tag value="a">
              a<TagGroup.Remove />
            </TagGroup.Tag>
          </TagGroup.List>
        </TagGroup.Root>,
      );
      await flushTasks();
      expect(errors.mock.calls.map(([m]) => String(m))).toEqual([
        expect.stringContaining("TagGroup.Remove: the button has no accessible name"),
      ]);
    });

    it("a Remove under a Root with no removeAction", async () => {
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      render(
        <TagGroup.Root>
          <TagGroup.List>
            <TagGroup.Tag value="a">
              a<TagGroup.Remove aria-label="Remove a" />
            </TagGroup.Tag>
          </TagGroup.List>
        </TagGroup.Root>,
      );
      await flushTasks();
      const messages = errors.mock.calls.map(([m]) => String(m));
      expect(messages).toEqual([expect.stringContaining("has no `removeAction`")]);
    });

    it("a Tag outside a List, an Empty inside it, a List or Tag rendered as another element", async () => {
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      render(
        <TagGroup.Root>
          <TagGroup.Tag value="x">x</TagGroup.Tag>
          <TagGroup.List render={<div />}>
            <TagGroup.Tag value="a" render={<span />}>
              a
            </TagGroup.Tag>
            <TagGroup.Empty>none</TagGroup.Empty>
          </TagGroup.List>
        </TagGroup.Root>,
      );
      await flushTasks();
      const messages = errors.mock.calls.map(([m]) => String(m));
      expect(messages).toContainEqual(
        expect.stringContaining("TagGroup.Tag: rendered outside a TagGroup.List"),
      );
      expect(messages).toContainEqual(expect.stringContaining("TagGroup.List: rendered a <div>"));
      expect(messages).toContainEqual(expect.stringContaining("TagGroup.Tag: rendered a <span>"));
      expect(messages).toContainEqual(
        expect.stringContaining("TagGroup.Empty: rendered inside the TagGroup.List"),
      );
    });

    it("two tags with the same value", () => {
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      render(
        <TagGroup.Root>
          <TagGroup.List>
            <TagGroup.Tag value="a">a</TagGroup.Tag>
            <TagGroup.Tag value="a">a again</TagGroup.Tag>
          </TagGroup.List>
        </TagGroup.Root>,
      );
      expect(errors.mock.calls.map(([m]) => String(m))).toContainEqual(
        expect.stringContaining('TagGroup.Tag: two tags have the value "a"'),
      );
    });

    it("no warning for a complete group; an <ol> List is fine", async () => {
      const errors = vi.spyOn(console, "error");
      render(
        <TagGroup.Root removeAction={() => {}}>
          <TagGroup.List render={<ol />}>
            <TagGroup.Tag value="a">
              a<TagGroup.Remove aria-label="Remove a" />
            </TagGroup.Tag>
          </TagGroup.List>
        </TagGroup.Root>,
      );
      await flushTasks();
      expect(errors).not.toHaveBeenCalled();
    });

    it("parts outside a Root throw", () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect(() => render(<TagGroup.List />)).toThrow(
        "TagGroup.List must be rendered inside a TagGroup.Root.",
      );
      expect(() => render(<TagGroup.Remove aria-label="x" />)).toThrow(
        "TagGroup.Remove must be rendered inside a TagGroup.Root.",
      );
    });

    it("a Remove outside a Tag throws", () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect(() =>
        render(
          <TagGroup.Root removeAction={() => {}}>
            <TagGroup.Remove aria-label="Remove" />
          </TagGroup.Root>,
        ),
      ).toThrow("TagGroup.Remove must be rendered inside a TagGroup.Tag.");
    });
  });
});
