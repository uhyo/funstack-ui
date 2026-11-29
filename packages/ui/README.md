# @funstack/ui

> **Beta.** The API is believed complete but not yet used in production. Breaking changes can still
> ship, each with a migration note in the release notes. See
> [Stability](https://ui.funstack.work/roadmap#stability).

Headless UI library for React — the first **Async React-native** UI library. Part of the
[FUNSTACK](https://github.com/uhyo/funstack-ui) family.

- **Transition by default.** Interactions are _action props_ (`pressedChangeAction`,
  `valueChangeAction`, …), run inside a React transition. Actions can be async; components expose
  `data-pending` and show optimistic state while they run.
- **Server Functions pass directly.** `<Toggle pressedChangeAction={serverFn} />` works from a
  Server Component. Passed directly, the call is awaited and holds every other transition in the
  app until it settles; for a background save, wrap it in a Client Component
  (`(v) => { void serverFn(v); }`). See
  [Pending actions hold other transitions](https://ui.funstack.work/concepts/action-props#pending-actions-hold-transitions)
  and, for Next.js, the [Next.js App Router](https://ui.funstack.work/concepts/nextjs) guide. React
  Router framework mode has no Server Functions: see the
  [React Router framework mode](https://ui.funstack.work/concepts/react-router) guide.
- **Suspense-native.** Content that suspends keeps the previous UI visible instead of flashing a
  fallback.
- **`<ViewTransition>` built in** via a `transition` prop.
- **Modern HTML/CSS first.** Popover API, CSS Anchor Positioning, `<details>`, `hidden="until-found"`;
  bleeding-edge features behind `experimental_*` props.

Documentation: https://ui.funstack.work

## Installation

```sh
npm install @funstack/ui
```

React 19.3 or later is required (`react` and `react-dom` are peer dependencies).

```tsx
import { Toggle } from "@funstack/ui/toggle";

<Toggle pressedChangeAction={async (pressed) => await saveFavorite(pressed)}>Favorite</Toggle>;
```

Every component is imported from its own subpath (`@funstack/ui/dialog`, `@funstack/ui/tabs`, …).
The [documentation](https://ui.funstack.work/) lists every component.

## Using with AI agents

The package ships an agent skill, `funstack-ui-knowledge`, and the full documentation as Markdown
in `node_modules/@funstack/ui/dist/docs/` (start at `index.md`). Install the skill into your
project for Claude Code, Cursor, Copilot, Codex and other agents, from the package you installed:

```sh
npx funstack-ui-skill-installer
# or
pnpm exec funstack-ui-skill-installer
# or
yarn run funstack-ui-skill-installer
```

This installs the skill of the version in your `node_modules`, which matches the bundled docs.
Without the package installed, `pnpm dlx --package @funstack/ui funstack-ui-skill-installer` (or
`npx -p @funstack/ui …`, `yarn dlx -p @funstack/ui …`) downloads the latest release and installs
its skill, which may be a different version from the one in your lockfile.

Set `SKILL_INSTALL_PATH` (for example `.claude/skills`) to skip the interactive prompt.

The documentation site has the same Markdown at https://ui.funstack.work/llms.txt,
https://ui.funstack.work/llms-full.txt (every page in one file), and at every page URL with `.md`
appended (https://ui.funstack.work/components/dialog.md).

## Browser support

Latest stable version of each major engine. No fallbacks.

## License

MIT
