// TagGroup in the three engines (design/components/tag-group.md 12, the browser rows of the
// TagGroup test plan in design/CHANGELOG.md): the focus repair before paint with no `focusout`
// towards `<body>` and the ring after Enter but not after a click, nothing moved by a press that
// focuses no button, the Tab order through the Remove buttons and on from the List, a keyed
// reorder of the tag that holds focus, axe on a full and an empty group, and the view
// transitions a removal and a rollback start (tag-group.md 8).
import { act, render, screen } from "@testing-library/react";
import { ViewTransition, startTransition, useState } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { axeViolations } from "../__tests__/axe.js";
import {
  imageGenerated,
  leaveActEnvironment,
  settle,
  spyViewTransitions,
  viewTransitionFinished,
} from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { supportsFocusVisibleOption } from "../__tests__/engine.js";
import { deferred } from "../__tests__/helpers.js";
import { ActionErrorProvider } from "../action-error/index.js";
import { TagGroup } from "./index.js";

const byId = (id: string) => screen.getByTestId(id);
const rm = (v: string) => byId(`rm-${v}`);
const tag = (v: string) => screen.queryByTestId(`tag-${v}`);
const list = () => byId("list");
const active = () => document.activeElement;
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

function Tags({
  tags,
  removeAction,
}: {
  tags: readonly string[];
  removeAction?: (value: string) => unknown;
}): ReactNode {
  return (
    <div data-testid="wrapper" style={{ padding: 20 }}>
      <button type="button" data-testid="before">
        Before
      </button>
      <TagGroup.Root removeAction={removeAction}>
        <TagGroup.Label>Labels</TagGroup.Label>
        <TagGroup.List data-testid="list" style={{ display: "flex", gap: 8, listStyle: "none" }}>
          {tags.map((t) => (
            <TagGroup.Tag key={t} value={t} data-testid={`tag-${t}`}>
              {t}
              <TagGroup.Remove aria-label={`Remove ${t}`} data-testid={`rm-${t}`}>
                ×
              </TagGroup.Remove>
            </TagGroup.Tag>
          ))}
        </TagGroup.List>
        <TagGroup.Empty>No labels</TagGroup.Empty>
      </TagGroup.Root>
      <button type="button" data-testid="after">
        After
      </button>
    </div>
  );
}

const LABELS = ["bug", "docs", "ui"];

describe("TagGroup (browser)", () => {
  describe("focus after a removal (tag-group.md 5)", () => {
    it("Enter: the next Remove has focus before paint and shows the ring; no focusout towards <body>", async () => {
      const d = deferred();
      render(<Tags tags={LABELS} removeAction={() => d.promise} />);
      const outs: (EventTarget | null)[] = [];
      byId("wrapper").addEventListener("focusout", (e) => outs.push(e.relatedTarget));
      await user.click(byId("before"));
      await user.tab();
      await user.tab();
      expect(active()).toBe(rm("docs"));
      outs.length = 0;
      await user.keyboard("{Enter}");
      expect(tag("docs")).toBeNull();
      expect(active()).toBe(rm("ui"));
      expect(rm("ui").matches(":focus-visible")).toBe(true);
      await nextFrame();
      expect(active()).toBe(rm("ui"));
      expect(outs).toEqual([list(), rm("ui")]);
      await act(async () => d.resolve());
    });

    it("a click: the next Remove without the ring where the press focused the button, else nothing moves", async () => {
      const d = deferred();
      render(<Tags tags={LABELS} removeAction={() => d.promise} />);
      let pressFocused = false;
      rm("docs").addEventListener("focus", () => {
        pressFocused = true;
      });
      await user.click(rm("docs"));
      expect(tag("docs")).toBeNull();
      if (pressFocused) {
        expect(active()).toBe(rm("ui"));
        if (supportsFocusVisibleOption) expect(rm("ui").matches(":focus-visible")).toBe(false);
      } else {
        // A press that focuses no button (WebKit on macOS): focus was elsewhere, nothing moves.
        expect(active()).toBe(document.body);
      }
      await act(async () => d.resolve());
    });

    it("the last tag removed: focus waits on the List; Tab goes on after it, Shift+Tab before", async () => {
      const d = deferred();
      render(<Tags tags={["only"]} removeAction={() => d.promise} />);
      await user.click(byId("before"));
      await user.tab();
      expect(active()).toBe(rm("only"));
      await user.keyboard("{Enter}");
      expect(active()).toBe(list());
      expect(screen.getByText("No labels")).toBeVisible();
      await user.tab();
      expect(active()).toBe(byId("after"));
      act(() => list().focus());
      await user.tab({ shift: true });
      expect(active()).toBe(byId("before"));
      await act(async () => d.resolve());
    });
  });

  describe("Tab order (tag-group.md 4)", () => {
    it("every Remove is a Tab stop; the List is not", async () => {
      render(<Tags tags={LABELS} />);
      await user.click(byId("before"));
      const order: (Element | null)[] = [];
      for (let i = 0; i < 4; i++) {
        await user.tab();
        order.push(active());
      }
      expect(order).toEqual([rm("bug"), rm("docs"), rm("ui"), byId("after")]);
      await user.tab({ shift: true });
      expect(active()).toBe(rm("ui"));
    });
  });

  describe("a keyed reorder of the tag that holds focus (collection.md 17.4 rule 7)", () => {
    it("keeps focus on its Remove", async () => {
      function Reorder(): ReactNode {
        const [items, setItems] = useState(LABELS);
        return (
          <>
            <button
              type="button"
              data-testid="reverse"
              onClick={() => setItems([...items].reverse())}
            >
              Reverse
            </button>
            <Tags tags={items} />
          </>
        );
      }
      render(<Reorder />);
      act(() => rm("bug").focus());
      act(() => byId("reverse").click());
      await settle(() => {
        expect(list().lastElementChild).toBe(tag("bug"));
      });
      expect(active()).toBe(rm("bug"));
    });
  });

  describe("axe", () => {
    it("no violation for a group with tags", async () => {
      render(<Tags tags={LABELS} />);
      expect(await axeViolations(byId("wrapper"))).toEqual([]);
    });

    it("no violation for an empty group (an empty <ul> with aria-labelledby and tabindex=-1)", async () => {
      render(<Tags tags={[]} />);
      expect(screen.getByText("No labels")).toBeVisible();
      expect(await axeViolations(byId("wrapper"))).toEqual([]);
    });
  });

  // No part has a `transition` prop (tag-group.md 8): the consumer's own keyed `<ViewTransition>`
  // around each Tag stays mounted while the Tag renders nothing, and animates the tag when it
  // comes back and when the app drops it in a transition. The optimistic removal itself is
  // rendered by React in the sync lane, which starts no view transition: that row pins React's
  // behaviour, so a change is noticed.
  describe("ViewTransition (tag-group.md 8)", () => {
    afterEach(async () => {
      await viewTransitionFinished();
    });

    function Animated({
      tags = LABELS,
      action,
    }: {
      tags?: readonly string[];
      action?: (value: string) => Promise<boolean>;
    }): ReactNode {
      return (
        <TagGroup.Root
          removeAction={
            action &&
            (async (value, details) => {
              if (!(await action(value))) details.reject();
            })
          }
        >
          <TagGroup.List data-testid="list">
            {tags.map((t) => (
              <ViewTransition key={t} enter="tag" exit="tag" default="tag">
                <TagGroup.Tag value={t} data-testid={`tag-${t}`}>
                  {t}
                  <TagGroup.Remove aria-label={`Remove ${t}`} data-testid={`rm-${t}`} />
                </TagGroup.Tag>
              </ViewTransition>
            ))}
          </TagGroup.List>
        </TagGroup.Root>
      );
    }

    type Deferred = ReturnType<typeof deferred<boolean>>;

    /** Records the `view-transition-name` React gives the `<li>` of `value` (cleared after the start). */
    function recordName(value: string): { readonly names: Set<string>; stop(): void } {
      const names = new Set<string>();
      const mo = new MutationObserver((records) => {
        for (const record of records) {
          const el = record.target as HTMLElement;
          if (el.dataset.testid === `tag-${value}` && el.style.viewTransitionName !== "") {
            names.add(el.style.viewTransitionName);
          }
        }
      });
      mo.observe(list(), { attributes: true, attributeFilter: ["style"], subtree: true });
      return { names, stop: () => mo.disconnect() };
    }

    it("the optimistic removal starts no view transition (React renders it in the sync lane)", async () => {
      const vt = spyViewTransitions();
      const d = deferred<boolean>();
      render(<Animated action={() => d.promise} />);
      leaveActEnvironment();
      rm("docs").click();
      await expect.poll(() => tag("docs")).toBeNull();
      await nextFrame();
      await nextFrame();
      expect(vt.calls()).toBe(0);
      d.resolve(true);
      await viewTransitionFinished();
      vt.restore();
    });

    it.each([
      ["rejected", (d: Deferred) => d.resolve(false)],
      ["failed", (d: Deferred) => d.reject(new Error("offline"))],
    ])(
      "a %s removal: the consumer's boundary brings the tag back with a new image",
      async (_how, end) => {
        const d = deferred<boolean>();
        render(
          <ActionErrorProvider onError={() => {}}>
            <Animated action={() => d.promise} />
          </ActionErrorProvider>,
        );
        leaveActEnvironment();
        rm("docs").click();
        await expect.poll(() => tag("docs")).toBeNull();
        const recorded = recordName("docs");
        // The tag is not back yet when the transition starts: it returns in the transition's commit.
        const backAtStart: boolean[] = [];
        const vt = spyViewTransitions(() => backAtStart.push(tag("docs") !== null));
        end(d);
        await expect.poll(() => tag("docs")).not.toBeNull();
        await expect.poll(() => vt.calls()).toBe(1);
        expect(backAtStart).toEqual([false]);
        const transition = vt.transitions[0]!;
        await transition.ready.catch(() => {});
        recorded.stop();
        expect(recorded.names.size).toBe(1);
        const newImage = imageGenerated(`::view-transition-new(${[...recorded.names][0]})`);
        await transition.finished.catch(() => {});
        vt.restore();
        expect(newImage).toBe(true);
      },
    );

    it("an app-side removal in a transition: the consumer's boundary plays the exit", async () => {
      function Dropping(): ReactNode {
        const [tags, setTags] = useState(LABELS);
        return (
          <>
            <button
              type="button"
              data-testid="drop"
              onClick={() => startTransition(() => setTags((t) => t.filter((x) => x !== "ui")))}
            >
              Drop
            </button>
            <Animated tags={tags} />
          </>
        );
      }
      render(<Dropping />);
      leaveActEnvironment();
      let oldName = "";
      const vt = spyViewTransitions(() => {
        oldName = tag("ui")?.style.viewTransitionName ?? "";
      });
      byId("drop").click();
      await expect.poll(() => vt.calls()).toBe(1);
      await vt.transitions[0]!.ready.catch(() => {});
      const exit = oldName !== "" && imageGenerated(`::view-transition-old(${oldName})`);
      await vt.transitions[0]!.finished.catch(() => {});
      vt.restore();
      expect(exit).toBe(true);
    });
  });
});
