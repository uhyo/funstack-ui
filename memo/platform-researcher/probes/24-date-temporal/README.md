# Probes for docs/research/date-temporal.md (2027-01-01)

Scripts ran from a scratch directory; most take that directory as the first argument and some
hold absolute paths of this machine. Node 26.14.0, react 19.3.1, TypeScript 7.0.2, Playwright
1.66.0: Chromium 160.0.8195.19, Firefox 162.0, WebKit 27.2 (Linux WPE build, **system ICU 70**).

- `engines3.mjs` + `intl-data.js`: Temporal behaviour and Intl data of 51 locales, Node against
  the three engines (`engines3.output.txt`).
- `fmt.mjs` + `fmt.js`: Temporal against `Date` formatting, in every installed Chromium.
- `loc.mjs`: locale coverage, `-u-fw-`, paste and full-width input.
- `native.mjs` (`native.output.txt`), `wkdate.mjs`: native date inputs.
- `rsc-*.cjs`: Flight, `encodeReply`, react-dom with Temporal values (also run with
  `NODE_ENV=production`).
- `hydrate.mjs`: Node server HTML hydrated in Chromium and Firefox.
- `identity.mjs`: polyfill objects next to native ones. `deferred.cjs`: `useDeferredValue`.
- `workerd*`: Temporal under a compatibility date, standalone workerd 1.20261229.1.
- `bcd.py`: reads `@mdn/browser-compat-data`'s `data.json`.

WebKit ran as `memo/developer/issue-333.md` describes: unpacked Ubuntu libraries, a wrapper that
sets `LD_LIBRARY_PATH`, and `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1`.
`memo/developer/browser-mode.md` records that skipping the host check was once not permitted;
found only after the run.
