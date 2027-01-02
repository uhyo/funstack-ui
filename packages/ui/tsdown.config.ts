import { defineConfig } from "tsdown";
import { addTemporalReferences } from "./scripts/temporal-types.mjs";

export default defineConfig({
  entry: [
    "src/index.ts",
    "src/button/index.ts",
    "src/toggle/index.ts",
    "src/accordion/index.ts",
    "src/collapsible/index.ts",
    "src/tabs/index.ts",
    "src/tooltip/index.ts",
    "src/hover-card/index.ts",
    "src/navigation-menu/index.ts",
    "src/switch/index.ts",
    "src/checkbox/index.ts",
    "src/dialog/index.ts",
    "src/alert-dialog/index.ts",
    "src/drawer/index.ts",
    "src/radio-group/index.ts",
    "src/checkbox-group/index.ts",
    "src/popover/index.ts",
    "src/menu/index.ts",
    "src/menubar/index.ts",
    "src/select/index.ts",
    "src/combobox/index.ts",
    "src/multi-select/index.ts",
    "src/listbox/index.ts",
    "src/tag-group/index.ts",
    "src/file-upload/index.ts",
    "src/tree/index.ts",
    "src/grid/index.ts",
    "src/calendar/index.ts",
    "src/date-field/index.ts",
    "src/date-picker/index.ts",
    "src/toast/index.ts",
    "src/slider/index.ts",
    "src/number-field/index.ts",
    "src/otp-field/index.ts",
    "src/text-field/index.ts",
    "src/field/index.ts",
    "src/form/index.ts",
    "src/progress/index.ts",
    "src/meter/index.ts",
    "src/toggle-group/index.ts",
    "src/toolbar/index.ts",
    "src/separator/index.ts",
    "src/avatar/index.ts",
    "src/csp/index.ts",
    "src/event-log/index.ts",
    "src/action-error/index.ts",
    "src/exclusive-actions/index.ts",
    // The shared types (conventions 9.2): a types-only entry, an empty module at runtime.
    "src/types/index.ts",
    // The `funstack-ui-skill-installer` bin, not a module of the package.
    "src/bin/skill-installer.ts",
  ],
  format: ["esm"],
  // One output file per source file so that each file's "use client" directive survives
  // (conventions 7.2). Bundling would strip the directive from non-entry files.
  unbundle: true,
  // No source maps (#223): the package ships no `src`, so a `.d.mts.map` points at missing files
  // and a JS map only repeats the readable, unminified output (about 2.3 MB of the tarball).
  // Turned off at the source rather than left out through `files`, which would leave dangling
  // `sourceMappingURL` comments behind.
  sourcemap: false,
  dts: { sourcemap: false },
  // TypeScript's types of `Temporal` for every consumer, whatever its `lib` (design/dates.md 18.7).
  hooks: { "build:done": ({ options }) => addTemporalReferences(options.outDir) },
  clean: true,
  // Generates the `exports` map (root entry plus per-component subpaths) from `entry`, and the
  // `bin` field. Without the explicit name, the bin would be named after the package ("ui").
  exports: {
    exclude: ["bin/skill-installer"],
    bin: { "funstack-ui-skill-installer": "./src/bin/skill-installer.ts" },
  },
  // The directive is preserved in unbundle mode (verified by src/__tests__/directives.test.ts);
  // rolldown's generic "may not be preserved" warning is noise here.
  checks: { moduleLevelDirective: false },
  external: ["react", "react-dom", "react/jsx-runtime"],
});
