# FUNSTACK UI

![FUNSTACK UI](https://raw.githubusercontent.com/uhyo/funstack-ui/master/docs/FUNSTACK_UI_Hero_small.png)

> **Beta.** The API is believed complete but not yet used in production. Breaking changes can still
> ship, each with a migration note in the release notes. See
> [Stability](https://ui.funstack.work/roadmap#stability).

Headless UI library for React — the first Async React-native UI library. Part of the FUNSTACK family.

Documentation: https://ui.funstack.work

See [docs/vision.md](./docs/vision.md) for the principles behind the project.

## Installation

```sh
npm install @funstack/ui
```

React 19.3 or later is required (`react` and `react-dom` are peer dependencies).

## Using with AI agents

`@funstack/ui` ships an agent skill and its documentation as Markdown. After installing the
package, install the skill with `npx funstack-ui-skill-installer` (or `pnpm exec
funstack-ui-skill-installer`), so that it matches the installed version. The site also serves
[llms.txt](https://ui.funstack.work/llms.txt), [llms-full.txt](https://ui.funstack.work/llms-full.txt)
and a `.md` version of every page.

## Packages

- `packages/ui` — the `@funstack/ui` library
- `packages/example` — a Vite playground that consumes the library
- `packages/docs` — the documentation site (`pnpm --filter docs dev`)

## Development

```sh
pnpm install
pnpm test:run
pnpm build
```

See [CLAUDE.md](./CLAUDE.md) for the full list of commands and conventions.

## License

MIT
