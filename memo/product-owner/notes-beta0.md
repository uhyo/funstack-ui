## FUNSTACK UI enters beta

`@funstack/ui` 0.1.0-beta.0 is the first beta. The API is now believed to be complete. Two agents that had never seen the library built full apps from the bundled skill and docs alone, and every finding from those runs has been fixed (alpha.30 and alpha.31).

```sh
npm install @funstack/ui
```

Until 1.0, `latest` follows each beta, so no tag is needed.

### What beta means

- **Breaking changes can still ship** in any beta release. Each one is listed in the release notes with a migration note.
- **There is no deprecation period,** so read the release notes before you upgrade.
- **Experimental features are opt-in.** Features not yet in every engine stay behind `experimental_*` props, and removing such a prop also counts as a breaking change.
- **Details:** https://ui.funstack.work/roadmap#stability

### Changes since 0.1.0-alpha.31

- The docs, both READMEs and the agent skill now describe the beta. Install commands use plain `@funstack/ui`, including the skill installer (`npx -p @funstack/ui funstack-ui-skill-installer`).
- There is no library code change since alpha.31.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-alpha.31...0.1.0-beta.0
