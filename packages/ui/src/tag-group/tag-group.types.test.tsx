import { describe, expectTypeOf, it } from "vitest";
import type { Rejectable } from "../internal/types.js";
import { TagGroup } from "./index.js";
import type { TagGroupRemoveDetails, TagGroupRootState, TagGroupTagState } from "./index.js";

/**
 * Value types (conventions 9.4.1; testing.md 10.1 "Value types (type)"). `expectTypeOf` is a
 * no-op at runtime; `pnpm typecheck` (`tsc` over the test files) makes these fail, including an
 * unused `@ts-expect-error`. Nothing here is rendered.
 */
type LabelId = "bug" | "docs";

describe("TagGroup value types", () => {
  it("V is inferred from removeAction's parameter; details are rejectable", () => {
    const annotated = (
      <TagGroup.Root
        removeAction={(value: LabelId, details) => {
          expectTypeOf(value).toEqualTypeOf<LabelId>();
          expectTypeOf(details).toEqualTypeOf<TagGroupRemoveDetails & Rejectable>();
        }}
      >
        {(state) => {
          expectTypeOf(state).toEqualTypeOf<TagGroupRootState>();
          return null;
        }}
      </TagGroup.Root>
    );
    void annotated;
  });

  it("without an annotation the value is a string", () => {
    const plain = (
      <TagGroup.Root
        removeAction={async (value) => {
          expectTypeOf(value).toEqualTypeOf<string>();
        }}
      />
    );
    void plain;
  });

  it("a Server-Function-like action of a union is accepted", () => {
    const remove = async (_value: LabelId): Promise<void> => {};
    const group = <TagGroup.Root removeAction={remove} />;
    void group;
  });

  it("Tag: V from `value` types its state", () => {
    const id = "bug" as LabelId;
    const tag = (
      <TagGroup.Tag
        value={id}
        className={(state) => {
          expectTypeOf(state).toEqualTypeOf<TagGroupTagState<LabelId>>();
          return undefined;
        }}
      />
    );
    void tag;
  });

  it("Tag needs a value; Remove takes no onClick or type", () => {
    // @ts-expect-error `value` is required
    const noValue = <TagGroup.Tag />;
    // @ts-expect-error the press is the library's
    const click = <TagGroup.Remove onClick={() => {}} />;
    // @ts-expect-error always type="button"
    const type = <TagGroup.Remove type="submit" />;
    void noValue;
    void click;
    void type;
  });
});
