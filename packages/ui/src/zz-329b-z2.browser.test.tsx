// proto/329b: the writer's Z2. Two quick removals with the natural code, in a real root (no act).
import { startTransition, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { TagGroup } from "./tag-group/index.js";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function App({ wrap, calls }: { wrap: boolean; calls: string[] }) {
  const [tags, setTags] = useState(["a", "b", "c"]);
  return (
    <TagGroup.Root
      removeAction={async (id) => {
        calls.push(id);
        await sleep(id === "a" ? 150 : 50);
        // The natural code: a closure over `tags`.
        if (wrap) startTransition(() => setTags(tags.filter((t) => t !== id)));
        else setTags(tags.filter((t) => t !== id));
      }}
    >
      <TagGroup.List aria-label="Labels">
        {tags.map((t) => (
          <TagGroup.Tag key={t} value={t}>
            {t}
            <TagGroup.Remove aria-label={`Remove ${t}`} data-testid={`rm-${t}`}>
              x
            </TagGroup.Remove>
          </TagGroup.Tag>
        ))}
      </TagGroup.List>
    </TagGroup.Root>
  );
}

for (const wrap of [false, true]) {
  it(`329b Z2: two quick removals, ${wrap ? "set in startTransition" : "plain setState"}`, async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const calls: string[] = [];
    root.render(<App wrap={wrap} calls={calls} />);
    await sleep(100);
    (host.querySelector("[data-testid=rm-a]") as HTMLElement).click();
    await sleep(20);
    (host.querySelector("[data-testid=rm-b]") as HTMLElement).click();
    await sleep(700);
    const left = [...host.querySelectorAll("[data-testid^=rm-]")].map((e) =>
      e.getAttribute("data-testid"),
    );
    root.unmount();
    host.remove();
    expect({ calls, left }).toEqual({ calls: ["a", "b"], left: ["rm-c"] });
  });
}
