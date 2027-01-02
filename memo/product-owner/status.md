# Product owner status log

## 2026-10-15 — project kickoff
- Vision gathered from user → docs/vision.md (committed bc23920).
- Team defined in .claude/agents: platform-researcher, architect, developer, reviewer.
- Backlog seeded: issues #1–#14 (labels: infra, research, design, component, docs, a11y).
- Wave 1 (running in parallel): #1 scaffold (developer), #2 popover/anchor research, #3 React async APIs research, #4 platform survey.
- Next: when research lands → commit docs/research, then architect for #5 conventions, then #6 Toggle design → #10 implement → reviewer.
- Note: GitHub MCP server fails auth in this session; use `gh` CLI for issues.
- User request: push to GitHub regularly. Policy: push after every commit (PO and developer agents).
- Wave 1 complete: #1 scaffold, #2 popover/anchor, #3 React async APIs, #4 platform survey — all committed & pushed, issues closed.
  - Key outcomes: zero-JS tooltip is Chromium-only (interestfor); positioning/animation JS-free everywhere. Action errors need useTransition (not bare startTransition). Overlapping transitions → last-commit-wins. <details> for Accordion. hidden=until-found needs React workaround (#16).
- Architect running #5 conventions. Next: component designs #6–#9 (can run in parallel once conventions land), then implement Toggle (#10) → review.
- #5 conventions accepted (5b3ecfd + follow-up). User confirmed: <state>ChangeAction triple, on* pass-through, experimental_ props.
  Load-bearing rule: trigger parts render optimistic state, content regions render committed state.
- Dependabot PR #15 merged (user approved). PR merges need user approval in this environment.
- Wave 2 running: #6 toggle, #7 tabs, #8 accordion, #9 tooltip designs (4 architects in parallel); research-react re-verifying transition entanglement.
- Next: review designs → implement Toggle (#10) first as proving ground → reviewer → then Tabs/Accordion/Tooltip.
- All four designs done (#6–#9). User agreed v0 does not target fully-no-JS (#19 deferred).
- User is away (going to bed, 2026-10-15 evening JST). HOLD QUESTIONS until they return; decide autonomously, log decisions here, batch questions for next check-in.
- Plan while away: Toggle impl (#10) → reviewer → fix; then Tabs (#11), Accordion (#12) impls (parallel, separate dirs); #18 browser mode infra; then Tooltip (#13); #17 result → conventions update; docs site (#14) once ≥2 components exist.
- Questions batched for user: (none yet)
- #17 resolved: details.event served via Proxy (virtual, non-own) so Server Functions can be passed directly. Decided autonomously.
- Questions batched for user: (1) confirm the Proxy-based details.event design (alternative: no event in details at all, React-action style; or plain {event} that only works accidentally via temporaryReferences).
- Toggle (#10) implemented & pushed (ed6a1e2..589150b), 50 tests. CI was red on format (design/*.md) → fixed ignore globs (f67f405), gitignored .claude/worktrees.
- Running: review-toggle (reviewer), impl-accordion (#12, worktree), infra-browser-mode (#18, worktree).
- Lesson: never run `pnpm format` at root while agent worktrees exist under .claude/worktrees (it reformatted the worktree's docs; reverted).
- Toggle review: acceptable w/ minor fixes. Notable: (a) Action return type must be `unknown`; (b) React swallows a superseded overlapping action's rejection → PO decision: hook stores & rethrows from render; (c) merge-props had element/pass-through precedence backwards. Fixes dispatched to impl-toggle; doc fixes to architect.
- 2026-10-16: usage limit hit overnight. User: only decision-making agents stay Fable → developer, reviewer, platform-researcher switched to opus. architect + product-owner remain fable.
- 2026-10-16 morning: #18 browser mode merged (c8f848a) and closed; doc corrections from Toggle review committed. Running (opus): toggle-fixes (master), accordion-impl (worktree agent-aa1eb49fd5259ba32). Tabs (#11) starts after toggle-fixes lands to avoid shared-internal churn.
- Accordion (#12) merged c66167e (161 tests total); review-accordion running (opus). tabs-impl running (opus, worktree). Next: Tooltip (#13) after Tabs; docs site (#14).
- Tabs (#11) merged (284 tests total). Accordion review fixes landed (owned keys in mergeProps; latestInFlight() on hook). Next: review Tabs (opus) → fixes; then Tooltip (#13); docs site (#14).
- Decision: reason vocabulary unified — "activate" (user) / "platform" (browser-initiated: find-in-page, pre-hydration). Tabs' "find" → "platform".
- Tabs review: acceptable w/ minor fixes. Decisions: until-found stays revealed while pending; List becomes tab stop when controlled value matches no tab (+dev warning); focus-driven dispatch only when relatedTarget is inside the List; type="button" only on real buttons (Toggle too). tabs-fixes (opus) running on master; tooltip-impl (opus) in worktree; architect patching docs.
- Manual check needed by user (batched): real find-in-page (Ctrl+F) on the Tabs demo's until-found panel and on Accordion — headless Chromium can't exercise it.
- Tabs fixes landed (305 tests). docs-site (#14, opus, worktree) started; tooltip-impl (opus, worktree) running. After Tooltip: review → fixes → merge docs → consider first release prep (version 0.0.x, release-funstack skill like siblings) — ask user.
- Batched for user: (2) release plan / npm publish of @funstack/ui 0.0.1? (3) docs deployment target (Cloudflare like siblings?).
- 2026-10-16 ~10:20 JST MILESTONE: v0 scope complete — Toggle, Tabs, Accordion, Tooltip implemented + reviewed + review-fixed; docs site merged (#14). 409 tests (jsdom + Chromium). Open: #16 upstream, #19/#20/#21 deferred, #23 cross-engine.
- Started #23 (opus, worktree). Batched for user: Proxy details.event confirm; release plan; docs deployment; manual find-in-page check; #16 upstream filing.
- 2026-10-16 user decisions: (1) Proxy-served details.event CONFIRMED — Server Functions passed directly is an important feature. (2) release-funstack skill OK. (3) docs deploy to ui.funstack.work (Cloudflare). (4) Upstream issues (#16) are a HUMAN task — never file autonomously.
- release-setup (opus) running: publish.yml, deploy-docs.yml, wrangler, skill, package metadata.
- #23 merged; CI green on chromium/firefox/webkit (run 38835425057). Release/deploy setup done (user must add secrets, npm trusted publisher, CF custom domain). v0 backlog empty except deferred #19/#20/#21 and human #16.
- Next: propose roadmap for the next component wave to user.
- WAVE 2 approved by user: Dialog + Switch + Checkbox/Radio, fully autonomous pipeline. Issues #24–#32. Research first (opus), then designs (fable architect), impl/review (opus).
- Wave 2 designs accepted: switch.md, checkbox.md, radio-group.md; conventions 3.8 shared native-input machinery (useFormReset / useNativeChecked / useNativeGroupReconciliation). #27/#28 closed; #33 CheckboxGroup deferred.
- switch-checkbox-impl (#30, opus, worktree) running — builds the shared hooks. RadioGroup impl (#31) starts after it merges (hook dependency). design-dialog (fable) running.
- 2026-10-16 ~11:30 JST: USAGE LIMIT reached again. State at stop:
  - Switch/Checkbox (#30) MERGED 62c17da (679 tests), NOT yet reviewed. Dialog design (#26) committed & accepted.
  - No agents running (all finished). Remaining wave 2: review Switch/Checkbox → fixes; implement RadioGroup (#31, hooks ready); implement Dialog (#29); docs pages (#32).
  - Doc follow-ups for architect: conventions 2.2 add reason "dismiss" + details.returnValue (Dialog); 4.2 caveat (Chromium doesn't match :checked when indeterminate); 3.8 rule 3 group clarification (no re-apply in mount commit); switch.md §10 (augmentation lacks `switch`).
  - Human tasks: jsdom checkbox canceled-activation bug (report upstream); find-in-page manual check; release/deploy secrets.
- 2026-10-16 resumed. Running: review-switch-checkbox (opus), radio-group-impl (#31, opus, worktree), dialog-impl (#29, opus, worktree), architect doc follow-ups (dismiss reason etc.). User away; proceed autonomously.
- Dialog (#29) merged aed025c (846 tests). Switch/Checkbox fixes landed (onItemMounted API). Running: review-dialog, radio-group-impl merging master, accordion-flake fix, research-vt-mount (#35), architect doc updates.
- RadioGroup (#31) merged 07f8cc9 (959 tests). All wave-2 components on master. Running: review-dialog, review-radio-group, accordion-flake, research-vt-mount (#35), docs-wave2 (#32, worktree), architect doc updates.
- 2026-10-16 ~17:00 JST: USAGE LIMIT reached. #35 conditional ViewTransition branch merged to master (pushed). In-flight (will stall): dialog-fixes (master, review fixes H1/M1-M3/L1-L4), radio-group-fixes (master, uncommitted hook edits in tree), docs-wave2 (#32, worktree agent-a8f5c68aadcab75ea), architect doc batch (Dialog review corrections; uncommitted design/ edits in tree).
  - Next session: commit/collect those; verify full suite on master; close #35; merge docs; fix Tabs intermittent test ("value matching no tab" — #36 scope); close #32.
- 2026-10-16 ~17:10 JST: USAGE LIMIT (2nd). Committed architect's RadioGroup+Dialog review doc corrections; merged final #35 test commit (a7140ae). Uncommitted in tree: radio-group-fixes' in-progress edits (use-native-checked, use-native-group-reconciliation, radio-group/*). dialog-fixes also in progress on master. docs-wave2 in worktree agent-a8f5c68aadcab75ea. Next: collect those, full suite, close #35, merge docs, #36 Tabs flake.
- 2026-10-16 ~17:20 JST: USAGE LIMIT (3rd). RadioGroup fixes landed (d416152). Docs wave 2 merged (#32 closed). #35 closed. dialog-fixes STILL in progress on master (uncommitted edits in dialog/*, dialog-shim, browser-user). Next: collect dialog fixes, full suite, close #36 Tabs flake, update switch/checkbox/radio-group design status + owned-key text (disabled, form), then consider first release.
- 2026-10-17 resumed. Dialog fixes landed (0ce1e8f..86bfa2c). User: (1) CI keeps failing → fix; (2) after current wave finishes, USER will publish first version as ALPHA and deploy docs to Cloudflare.
  - CI root cause: only `browser (webkit)` fails since RadioGroup merge — 2 radio-group native-keyboard tests expect arrow wrap; WebKit native radios don't wrap at ends. Developer (opus) fixing + #36. Architect (opus... agent def) folding Dialog deviations / wave-2 status into design/.
  - Alpha release plan: when CI green + docs folded, report wave 2 complete; suggest version 0.1.0-alpha.0 (publish.yml → dist-tag "alpha"). Remind one-time setup (npm trusted publisher — package must exist first, so first publish may be manual; CF secrets; custom domain).
- 2026-10-17: CI GREEN on all 4 jobs. WebKit radio fix 4451fe0 (native no-wrap/no-RTL-mirror asserted; docs note). #36 closed b9f92a9 (shared act-wrapped setupUser; browser suites on browser-user.ts; Tabs flake not reproduced — reopen if seen). Design folds fa11e39, 710027b (+ tabs/accordion type alias pending).
- Docs deploy: user set up Cloudflare Workers Builds themselves; deploy-docs.yml removed (b5ea82c). Site live at ui.funstack.work.
- Version bumped to 0.1.0-alpha.0 (6cbe7c1), LICENSE shipped in package (8cf21ac). USER publishes first version by hand (npm trusted publisher can only be set after package exists). After that: optional GitHub release (publish.yml will fail harmlessly as version exists).
- WAVE 2 COMPLETE. Next: propose wave 3 to user. Open: #33 CheckboxGroup, #19/#20/#21 Tooltip deferred, #16/#34 human upstream.
- WAVE 3 approved by user: Popover + Menu (+ CheckboxGroup #33 side item). Issues: #37 research, #38 design Popover, #39 design Menu, #40 impl Popover, #41 impl Menu, #42 roadmap page. Running: research #37 (opus), architect CheckboxGroup design #33, developer roadmap #42. Next: Popover design after research.
- 2026-10-17: USER PUBLISHED @funstack/ui 0.1.0-alpha.0 by hand (dist-tags: latest+alpha → 0.1.0-alpha.0; also an old 0.0.0-stage exists). No GitHub release yet (offered). Trusted publisher setup is the user's next one-time step.
- GitHub release 0.1.0-alpha.0 created (prerelease, target 8cf21ac). Publish run skipped (version exists) → success; OIDC untested until next release. User set up trusted publisher.
- #37 research done (4d39f7c): popover=auto + commandfor/toggle-popover + implicit anchor + <dialog popover aria-modal=false> baseline; focusgroup=menu experimental; interestfor submenus / native menu elements not yet. Filed #43 (focusgroup check bug — dev fixing), #44 (human upstream: Chromium dialog-popover AX modal, WebKit 302008/317926), #45 (context menu deferred).
- CheckboxGroup design accepted (03b595f, 2c2cd02; PO accepted all 8 recommendations). Impl running in worktree. Popover design (#38) running (architect); PO answers: Q6 context menu out; Q4 VT wraps top-layer element (Dialog close-animation = follow-up); Q1/2/3/5 architect decides.
- #43 fixed 253650f (native focusgroup path needed nomemory/focusgroupstart/no tabindex). CheckboxGroup merged (db8299d..f08773f), 1197 tests, CI green incl. webkit; review running.
- Popover design 9f4d928: PO accepted all 8 recommendations; #46 filed (Dialog VT exit for library-driven close). Popover impl (#40) running in worktree; architect accepting popover.md then designing Menu (#39).
- CheckboxGroup review (bb71ce8): H1 Firefox form-restore of Parent → autocomplete=off; M1 uncontrolled reset; M2 PO DECISION: Parent ignores disabled Items (toggle + derived state over enabled Items). Fixes running on master (developer). Design corrections to architect after Menu design.
- Menu design 50d4cee: PO accepted all 11 recommendations (close after action settles; checkable items stay open; always library mode; hover timers; etc.). #47 useActionTrigger follow-up. Menu impl (#41) waits for Popover merge. Architect: accept menu.md, then fold CheckboxGroup review into design.
- CheckboxGroup fixes landed (a58143a, 0cfc3e8, 1bd9430), CI green; design folded f6ac453. Incident: git mv in shared index swept into architect commit → CI red on 50d4cee/d48a743/24c7917; rule added to CLAUDE.md + developer.md (git commit <paths>).
- #33 closed. Popover (#40) merged (670db7b..c9c82db), 1424 tests; CI 39006036945 watching (first WebKit). Running: Popover review; Menu impl (#41+#47) in worktree on top of popover hooks.
- Popover CI green incl. WebKit (dialog popover focus works there). Review af064d8: H1 focus→body on lib close w/ transition (shared hook), M1 double VT on dismissal, M2 superseded rejection (→ #47 Menu dev), L1 dead focus fallback, L3 PO DECISION: stale Close action must not close a re-opened popover (open generation). Fixes running on master; Menu dev briefed. Design corrections → architect after fixes.
- Popover fixes landed 35e57e1..1cb5854 (CI green). Hook API: wrapContent, openGeneration. #38/#39/#40 closed. Menu dev briefed; architect folding popover review into design.
- 14:58 USAGE LIMIT. Menu (#41) + useActionTrigger (#47) MERGED & pushed (1599 tests chromium/firefox; first WebKit CI run pending — watch submenu/H1/div-popover autofocus rows). Next: check CI, review Menu, fixes, architect fold (menu deviations 1-6; dialog.md ~1594 superseded-rejection gap now closed), close #41/#47, then wave 3 done → propose next (e.g. #46 Dialog VT close, 0.1.0-alpha.1 release via skill — first OIDC publish test).

## 2026-10-17 (resumed after usage refill)
- Menu merge CI green on all 3 engines (incl. first WebKit run).
- Reviewer launched on Menu + useActionTrigger (#41/#47), writing memo/reviewer/menu.md, with verdicts on developer deviations 1-6.
- Next: fixes → architect fold → close #41/#47 → wave 3 done → propose next (#46, alpha.1 = first OIDC publish).
- Menu review: H1 (WebKit focus ring after pointer open, CI red) + M1-M3 + L1-L6 fixed (02f2f42, fa4908c, d4deae8). CI green all 3 engines at d4deae8. Architect fold 1783f7f, plus a small follow-up fold in progress (pointer-open quiet focus exception, Q6 settled: WebKit 302008 no hang).
- Closed #41, #47. Filed #48 (stable root hook values), #49 (test leftovers). WAVE 3 DONE.
- Next: ask the user, alpha.1 release (first OIDC publish) vs next wave.
- Flaky Dialog JS-free re-open row was a real race (toggle queued) → count at beforetoggle (03ab818); design 774d1be.
- RELEASED 0.1.0-alpha.1 (98bac72, prerelease). First OIDC publish WORKED (provenance signed). npm: alpha=0.1.0-alpha.1, latest still 0.1.0-alpha.0 (manual first publish set latest). Ask the user whether to move latest or deprecate 0.0.0-stage (human npm action).
- Wave 4 started: #50 Select/Combobox; platform-researcher writing docs/research/select-combobox.md.
- Select: researched (e620cd2), designed + accepted (230086e, 50228e4; PO: no warning without value/defaultValue), implemented + merged (1114850..ba1f6e5), CI green all 3. Review 5a2acad: H1 adopt overwrites a pick, M1 reset target with "" placeholder; fix pass running on master; architect folding the review into select.md.
- Combobox: designed + accepted (c000b43, 7349e2d). USER decided: English default announce string, overridable (first built-in string; conventions §11). Developer implementing in a worktree.
- Issues: #51 (upstream React/Chromium + iOS check), #52 (Chromium selectedcontent reset bug, upstream).
- Select COMPLETE: review fixes e4aab3b..2c8871c (CI green all 3), design fold 79b7393. Combobox implementation still running (worktree).

## 2026-10-17 — Wave 4 COMPLETE (#50 closed)
- Combobox review fixes 5d92f41..bb8db8f; CI green on all 3 engines. Design nits folded in 49687f8 (aria-labelledby types; autoHighlight side effect accepted).
- User went to bed; working decision-free items autonomously: #48 (stable root hooks), #49 (test leftovers) in developer worktrees.
- Pending user decisions: 0.1.0-alpha.2 release (Select + Combobox); next wave (#46 Dialog VT exit, Tooltip #19-21, #45 context menu, #53); human screen-reader pass for Combobox.

## 2026-10-17 — alpha.2 released; wave 5 started
- User: "When Wave 4 is completed, please release a new alpha. For the next wave, new components if possible, otherwise polish."
- 0.1.0-alpha.2 released (69aeb80); the publish workflow succeeded.
- Wave 5 (#54): Toast, Slider, Field/Form. Research #55 is in progress with the platform-researcher.
- In flight: #48 and #49 (developers in worktrees), #46 Dialog VT exit design (architect).

## 2026-10-18 — wave 5 progress
- #48 merged and reviewed (a53bf23); follow-ups merged in 22607ac (the Accordion ItemContext deviation was accepted and folded in 705c40e). #49 and #56 closed. #57 is the Tooltip roving-tabindex false-positive warning.
- #46: the Dialog design amendment (1251efa) was accepted in 1b98656 with all 3 recommendations. A developer is implementing it, together with #48 review items 4 and 5.
- Research #55 is closed. #58 holds the upstream reports, a human task.
- Toast design 3cf4192, accepted in ff840c3 with all 9 recommendations. Amendment: a server-side toast() is a no-op and never buffered. The architect is applying the conventions amendments next.
- The Slider design is in progress with a second architect, who must not edit conventions.md.

## 2026-10-18 — usage limit reached mid-wave
- Done: #46 implemented (97effd1), review fixes 56e1ea8..bcdb7e1 (CI green). Toast merged (03404ef). The Slider design was accepted (d009da0, 40f3511); I made decisions 1, 2 and 8 autonomously and still need to report them to the user.
- In flight when the limit hit:
  - the Slider developer (worktree);
  - the Field/Form architect;
  - the #46 design-fold architect;
  - the Toast reviewer.
  Check their outputs and branches on resume.
- Toast browser row "animates the enter; holds ... data-ending" flaked once under load. The reviewer was asked to assess it.

## 2026-10-18 (after the reset)
- User complaint: CI failures flood GitHub notifications. Policy from now on:
  - Merges must pass the gate in a clean temp worktree before pushing (done for Slider, Field).
  - WebKit-sensitive fixes go to a work branch first: push the branch, `gh workflow run ci.yml --ref <branch>` (workflow_dispatch added in 441eb87), and fast-forward master only when all four jobs are green.
  - Batch doc/memo commits; tell agents to make a single commit per task.
- Docs deploy now matches FUNSTACK repos (2f91ea1): wrangler.toml prod via deploy-docs.yml on release; wrangler-dev.toml for Workers Builds. User must add CLOUDFLARE_API_TOKEN/ACCOUNT_ID secrets and repoint Workers Builds to the dev worker.
- Wave 5 state: Toast (fixes + fallback ada1cba, design folded), Slider (merged, fixes 3b96bcb/8fffbca/330ba8c, WebKit rollback row red -> fix on branch), Field/Form merged e172925 (review running). Issues: #59 Dialog.Form errors, #60 Slider-Field, #62 flakes (Firefox serial fix), #63 Toast leftovers, #64 useExitAnimation baseline.

## 2026-10-18 — alpha.3 released; wave 6 started
- 0.1.0-alpha.3 released: publish run and Deploy Docs succeeded; npm alpha=0.1.0-alpha.3. #54 closed.
- User: "Let's proceed with Wave 6." Tracker #69. Components: ToggleGroup/Toolbar (#66), NumberField (#67), Progress/Meter (#68); research #65.
- Polish in parallel: #57 + #64 (one developer), #63 (one developer). #59 goes to the architect once Field/Form design questions are in hand.
- Every code change goes to a work branch with branch CI green before master (see the CI policy above).
- #59 design accepted (6d13aa2: closeOnSettle error-aware under Form.Root, dev warning); impl running (worktree).
- Research #65 done (497920a). PO answers: (a) aria-pressed for single ToggleGroup; (b) NumberField w/o spinbutton role accepted, roledescription architect's call; (c) Toolbar wrap + Menu.Trigger in toolbar: architect's call; (d) Progress/Meter on divs, not native. Upstream human-task #70.
- Designs running in parallel: toggle-group.md (owns conventions.md), number-field.md, progress.md.
- Polish done: #59 (32611fd, 8cbde22, fold 6f648e6), #63 (94fbcd4, fa2f399; L6/L8 left by decision), #57 (5fc2d4d), #64 (0228d8d). Master CI green.
- Filed an issue for load-sensitive timing flakes (transition-boundary in Firefox, Menu exit in Chromium).

## 2026-10-18 — usage limit hit mid-wave 6, resumed

impl-toolbar, impl-progress, design-toolbar (conventions from Progress) and design-numberfield were interrupted by the session limit; all four resumed via SendMessage after the reset.

## 2026-10-18 — wave 6 done, 0.1.0-alpha.4 released

- Shipped: ToggleGroup/Toolbar (#66), NumberField (#67) and Progress/Meter (#68). Each went through design, implement, review, fixes and design fold.
- Fixed flakes: the Dialog.Form settle test (b2fc473) and the NumberField Firefox wheel test (509c87f).
- Release: 0.1.0-alpha.4 (00cc075). publish.yml and deploy-docs.yml are both green.
- Open follow-ups:
  - #71: browser timing flakes
  - #72: docs build should fail on RSC errors
  - #73: human checks (Next.js, screen readers)
  - #74: Toolbar native radios; direction accepted; probe native Tab from a radio first; next wave
  - #75: Tooltip role=group check
  - #77: NumberField browser rows and announce.ts migration
- Open question: should NumberField validity follow the draft? The Firefox bubble and :user-invalid persist while the user types a fix. The architect says leave it; it was raised with the user.
- Wave 7 candidates: #74, #72 and #77; new components are still to be chosen.

## 2026-10-18 — wave 7 (#78) in progress; usage limit hit

- Done:
  - #72 docs RSC guard (0f12348). The upstream report text is linked from #70.
  - #77 NumberField browser rows (cc0451f). The announce.ts migration was skipped: the directive rule forbids the import, and it would change behaviour.
  - #74/#75 design finalized and accepted (0473012).
- Running at the limit; resume both with SendMessage:
  - impl-toolbar: implementing #74/#75 on branch wave7/toolbar-radios.
  - impl-flakes: #71 on branch wave7/flakes. The Popover exit row was added to its scope.
- Left: finish both, close #78, release 0.1.0-alpha.5.

## 2026-10-18 — wave 7 done, 0.1.0-alpha.5 released
- After the limit reset, both agents were resumed with SendMessage.
  - Fold 0780386.
  - #71 fixed with test-only commits 99a5713 and 9e8a629. Root causes:
    - The wall-clock "not delayed" rows now assert `document.__reactViewTransition` / `activeViewTransition`.
    - The exit-animation rows now hold a 60 s CSS exit and call `finish()` on it.
- Closed: #71, #78. Release 0.1.0-alpha.5 (bump 2669c42); publish and deploy green. The npm dist-tag view lagged right after publishing.
- User suggestion: a Button with an action and pending state → #79 (filed). PO view: yes; reuse internal/use-action-trigger; never disabled while pending (like Form.Submit); type="button". Planned as wave 8 unless the user wants it sooner.
- Next: wave 8 = Button (#79). It needs research (aria-busy, re-entry), an architect design, then the usual pipeline.
- The user asked to file the FUNSTACK Static issue → uhyo/funstack-static#194 (build exits 0 on RSC/prerender errors). Noted on #70. Other upstream items stay human tasks; the FUNSTACK family repos are OK to file in when the user asks.

## 2026-10-18 — wave 8 (#80) Button
- Research af1993f. The architect's draft (design/components/button.md plus conventions edits) is uncommitted in the main checkout; the architect hit the Fable limit.
- User: wait for the Fable reset (don't switch models); remove Toolbar.Button now; include focusableWhenDisabled.
- PO: staged re-entry rollout (follow-up issue for Dialog.Close, Popover.Close, Menu.Item), no opt-out prop.
- On reset: SendMessage design-button with these decisions → commit → implement → review.

## 2026-10-22 — wave 8 done, 0.1.0-alpha.6 released
- Button (#79): design 6cdfc85 and fold aff64f3; implementation d8136b4..0201cec; review c8e09d1 (minor fixes); fixes a6c971f, 3bf3e0b, 6e50a26.
- Decisions:
  - The guard counts only the Button's own in-flight run (formAction uses formPending).
  - rendersButton is true for component renders, library-wide (breaking change, in the notes).
  - isHostButton drives the disabled branch.
- #82 NumberField touch-hold flake fixed (05aeb98). It had turned master red once.
- Follow-ups filed: #81 (pure triggers' re-entry guard), #83 (link-render disabled on the other parts).
- Release 0.1.0-alpha.6 (be703ce).

## 2026-10-22 — wave 9 done, 0.1.0-alpha.7 released
- #81: every pure trigger is guarded (the hook default flipped; Slider and NumberField opt out). Commit 27e64f4.
- #83: link and component renders use aria-disabled. Commit f827869.
- Review a29e3ad, then fixes 5fc05d5:
  - must-fix: disabled component renders kept command/commandfor, so they acted before hydration;
  - menu docs corrected;
  - W8: data-disabled in every mode.
- Design folds 2240658, 091d100, 4b3c427.
- PO decision: a disabled link ToggleGroup.Item stays arrow-reachable (APG toolbar); the user was told the one-line alternative.
- Release 0.1.0-alpha.7 (f714102); #81 flagged as breaking.
- Candidates next: #45 context menu, #20/#21 Tooltip arrow and skip-delay, #53 RTL, #19 zero-JS variants.

## 2026-10-22 — wave 10 done, 0.1.0-alpha.8 released
- Context menu (#45) as Menu.ContextTrigger.
  - Research 7455084; design 14a8aba and e8377ba; implementation 27c6c11..1cbabf4.
  - Review a8d09c7: H1 the long-press click swallow; M1 the nested menu's long-press. Fixes c6cb71f and 83a97fa; fold b5febfa.
- User decision: positioning-only shipped CSS is allowed (conventions 12).
- PO decisions: editable targets get the native menu by default; press-drag-release is deferred; one Root with two triggers for shared items.
- #87: the CI Playwright install hung on the apt mirror. Fixed with split steps, timeouts and a cache (4ca589a). apt-get update can still stall; it now fails at 15 min.
- Release 0.1.0-alpha.8 (4c5bdcd). Publish green; the deploy-docs runner was queued for a long time.
- Deferred context-menu follow-ups (design): press-drag-release, touch offset, close-on-scroll, RTL placement, a CSP nonce for the style.
- Candidates next: #20/#21 Tooltip, #53 RTL, #19 zero-JS, context-menu follow-ups.

## 2026-10-22 — wave 11 started (#20, #21, #53, #88)
- User picked everything: Tooltip arrow (#20), skip-delay (#21), RTL popups (#53), context-menu follow-ups (filed as #88, checklist).
- Research running in parallel: research-positioning (#20, #53, RTL point placement → docs/research/positioning-wave11.md), research-interaction (#21, #88 → docs/research/interaction-wave11.md).
- Next: architect design(s) → PO acceptance → developer(s) in worktrees → review → fixes → alpha.9.
- Research landed: cef96d3 (positioning), 94b5303 (interaction). Architect design-wave11 running Part A (positioning) then Part B (skip-delay + #88).
- #89 filed (user asked): Firefox Mozilla 2019601 human task. Researcher had been denied filing it; surfaced to user first.
- Static 1.3.3 + router 1.6.0 landed (e59b524, 85a3f27, 60c7019); #72 build guard removed. Stale worktrees cleaned.
- Design Part A 1559cba accepted (all 7 recs; user OK'd shipping Tooltip.Arrow). Part B 25fbe92 accepted; USER DECISION: skip-delay shipped CSS allowed (shipped CSS = placement + interaction timing, never visuals). CSPProvider + STYLE_SHA256; touch press-drag-release ships.
- impl-wave11a (Part A) running in worktree wave11/positioning. Part B impl follows on top after merge.
- Filed #89 (Firefox 2019601; rewritten after user asked what our reduction adds), #90 (device check), #91 (upstream: React style nonce, Static style nonce, Firefox overscroll).
- Wave 11 code complete on master: Part A d3d0359..faa3dbb + fixes 0cb9d23..d0a48a3; Part B e357d85..1da713c + fixes a02e316..aaa49e2. Reviews: memo/reviewer/wave11-positioning.md, wave11-interaction.md.
- Filed #92 (Chromium top-layer re-choose on scroll; Popover row unexplained), #93 (tooltip warm-open state). Added pen to #90.
- USAGE LIMIT hit 2026-10-23. Left: master CI for aaa49e2 (was in progress); architect design-wave11 final alignment (L4/L6/M3 → #93); then release 0.1.0-alpha.9 and close #20 #21 #53 #88.

## 2026-10-23 — wave 11 done, 0.1.0-alpha.9 released
- Release dceec9a; publish + deploy-docs succeeded. Closed #20 #21 #53 #88. Architect final alignment 4499ff4.
- Open follow-ups: #89 #91 #92 (upstream human tasks), #90 (device check incl. pen), #93 (tooltip warm-open state), #19 zero-JS, #73 human checks.
- User: OK to file issues in other FUNSTACK repos ourselves.

## 2026-10-23 — wave 12 started (#93 tooltip warm-open state)
- npm alpha dist-tag confirmed 0.1.0-alpha.9.
- User picked #93. Architect design-93 running (no separate research; architect checks native-path timing). Then developer worktree wave12/tooltip-instant → review → fixes → alpha.10.
- Design 63898db (+ acceptance 0289de6, fold 5c7d1cc). Impl 8b2666f..25629c8 (fixes in 25629c8). Review 04ea4b8: no must-fix.
- Released 0.1.0-alpha.10 (version bump after 25629c8, master CI green). Closed #93.
- Remaining: #19 zero-JS variants; human/upstream tasks #89 #90 #91 #92 #73 etc.
- alpha.10 publish + deploy-docs green.

## 2026-10-23 — wave 13 started (#19 zero-JS variants)
- User picked #19; after it, the user will do a human review of everything built so far.
- research-19 running → docs/research/zero-js-variants.md (cost of "use client" parts, RSC capabilities, packaging, per-component candidates, recommendation). Expect a user decision on "second anatomy" trade-off before design.
- Research 3a3341e. USER DECISION: option A (no new components; reword JS-free = no behaviour JS / works without hydration; native-HTML recipes on form-control pages; option B native Accordion recorded as ready plan).
- Filed #94 (Progress/Meter server useId collision in Static defer()) and upstream uhyo/funstack-static#198 (allowed: FUNSTACK family).
- Running: architect (design-93) records decision in design/; developer impl-19 docs on wave13/zero-js-docs. Then review → merge → alpha.11? (docs-only; deploy-docs needs a release or workflow_dispatch). Then user does a human review.
- Docs d83c4ba..5908286 (review fd875e4 incl. Select recipe, roadmap). Closed #19. No library change → no npm release; docs deployed via deploy-docs workflow_dispatch.
- WAVE 13 DONE. Next: user's human review of everything built. Open: #94 (waits on funstack-static#198) + human/upstream tasks #16 #34 #44 #51 #52 #58 #70 #73 #89 #90 #91 #92.

## WAVE 14 (from human review #95, docs-focused) — IN PROGRESS
- #96 rename Combobox `inputValueChangeAction` → `onInputValueChange`, `UrgentChangeAction` → `UrgentChangeHandler` (user chose; rule: `*Action` always = transition-wrapped, `on*` only for sync urgent callbacks). Architect amending vision §3 + conventions 2.6; developer implements after.
- #97 concept pages conceptual: one example per concept, define terms (panel…), component specifics moved to reference pages, useActionState in Overlapping actions. Developer on branch wave14-docs (worktree ../funstack-ui-wave14-docs).
- Then: reviewer pass, merge, release alpha.11 (breaking rename → call out in notes).
- User: "review other pages for similar problems; maybe hire a technical writer" → added .claude/agents/technical-writer.md (loads after session restart; meanwhile run as general-purpose following the file). Writer auditing non-concept pages → memo/technical-writer/wave14-docs-audit.md; fixes to follow after wave14-docs merges (likely issue #98).
- @funstack/static 1.3.4 released by user (fixes funstack-static#198). Researcher verifying; then bump packages/docs dep, update/remove defer() id note (#94) — fold into the docs branch to avoid ServerComponentsPage conflicts.
- #94: researcher verified fix (4d5a5a5). Bump + note removal sent to wave14-docs developer. Close #94 after merge.
- #96 design accepted (74b47a4; vision §2/§3, conventions 2.1/2.6/10.1, RQ39, type-level guard test action-naming.test.ts). Developer implementing on wave14-rename (ui + example now; docs prose after wave14-docs merges — merge order: wave14-docs first, then rebase wave14-rename).
- Writer audit done (3dd8498) → #98 (template, terminology, stale Home/Getting started/Checkbox facts, sidebar regroup accepted). Docs developer told to use the template's section names for the sections it adds. Merge order: wave14-docs → wave14-rename (+its docs part) → writer on #98 (branch wave14-writer) → review → alpha.11.
- wave14-docs merged (05eb52a #94, a290d4a #97); #94 and #97 closed. Reviews: memo/technical-writer/wave14-docs-review.md (8db4253), memo/reviewer/wave14-docs-review.md (83fe775; M1 Tabs before-hydration claim wrong, already on master before) → all in #98.
- Writer implementing #98 on wave14-writer. Architect TODO at #96 fold: conventions 7.3 still calls #94 a known gap.
- #96 merged (b81c4f9..692cd73), master CI green, closed. Guard = type-level test action-naming.test.ts. User asked about custom lint rules instead; explained (syntactic lint can't see resolved/inherited types; oxlint JS plugins alpha) → user: skip the lint rule.
- Remaining for wave 14: writer's #98 on wave14-writer → review → merge → release 0.1.0-alpha.11 (Breaking: onInputValueChange).
- #98 merged (4a8de65..3d76c0e), master CI green, closed. Follow-ups #99 (props-table State/Owned lines, shared rows, Action props example boxing). Reviews: memo/reviewer/wave14-writer-review.md (e5b580f).
- 0.1.0-alpha.11 released (Breaking: onInputValueChange). WAVE 14 DONE. Technical writer agent now part of the team (docs IA owner; use for docs audits/edits, reviewer still checks facts).

## WAVE 15 (#99 docs polish) — IN PROGRESS
- User refined concept rule: several components on a concept page are fine; naming components that don't help understand the concept is bad. Updated technical-writer.md rule 1, commented on #99.
- Writer implementing #99 on wave15-docs (worktree ../funstack-ui-wave15-docs): M4 State/Owned lines + shared rows, multi-part tables, Action props example convention, concept-page sweep under refined rule. Then reviewer → merge → docs deploy (docs-only: workflow_dispatch deploy-docs, no release needed).
- #99 merged (..bc02380), closed. Reviews memo/reviewer/wave15-docs-review.md (0592334). PO allowed writer a one-off comment-only edit in packages/ui. Docs deploy via workflow_dispatch after master CI. WAVE 15 DONE.

## WAVE 16 (#100 refactoring) — STARTED 2026-10-24
- User: "big refactoring session, focus on tidying up code and tests". Library ~30k src + ~57k tests (ui), docs 22k, example 7.5k.
- PO ground rules: behaviour-preserving (no public API / DOM / data-attr / timing change), no weakened assertions, branch per refactor, branch CI before master for WebKit-sensitive.
- Running 3 read-only audits (reviewer): overlays, controls, tests → memo/reviewer/refactor-audit-*.md. Then sub-issues → developers in worktrees → reviewer per refactor.
- User: delete merged remote branches (done: 7 deleted; ci/playwright-install unmerged kept). Scope extended to docs site + example CODE (not prose). 4th audit running → memo/reviewer/refactor-audit-docs-example.md.
- Overlay audit done (O1–O19), controls audit done (C1–C17). PO DECISION C14: keep public reason types narrow (no breaking change in a refactor wave); express as Extract<ChangeReason, ...>; architect amends conventions 2.2/9.4 to allow documented subsets. Waiting on tests + docs/example audits.
- Docs/example audit done (D1–D11, E1–E6). PO: D3 sidebar group class is a real bug → fix by applying class. D2 unused template CSS → delete (user may override). Waiting on tests audit.
- USER: breaking changes are fine (alpha). → C14 REVERSED: Tabs/Accordion reason → ChangeReason (conventions as written, no amendment). Ground rule relaxed: public API changes allowed when they make the API more consistent/simpler; every breaking change recorded on #100 for the release notes. Behaviour-preserving remains the default for internal refactors.
- USER POLICY (standing): during alpha, breaking changes are allowed freely; PO decides when to allow them. PO practice: allow when the change makes the API more consistent/simpler/correct; always log under "Breaking" for release notes; avoid churn for its own sake.
- Tests audit done (T1–T20; jsdom 25s/2865 tests, chromium 20.7s/412). Plan → sub-issues:
  #101 P1 test infra (tests only) | #102 P1 source mechanical (+C14 BREAKING) | #103 P1 docs/example code (D3 bug fix)
  #104 P2 overlay structural | #105 P2 controls structural (C1 last) — start after #101+#102 merge
  #106 P3 shared test suites (after P2) | #107 P4 jsdom --no-isolate
- P1 running: 3 developers in agent worktrees, branches wave16/test-infra, wave16/source-cleanup, wave16/docs-example. Branch CI before master; PO merges after reviewer pass. Release alpha.12 at wave end (Breaking: C14).
- #103 MERGED 005e5c9 (docs −657, example −329 net; D3 sidebar bug fixed; server-only guard). Closed. #101/#102 still running.
- #102 done on wave16/source-cleanup (CI 40061449481 green, −153 src lines; C14 BREAKING: TabsValueChangeDetails/AccordionValueChangeDetails.reason → ChangeReason). Reviewer running. Deferred to P2: O18 double cast (with O1), long comment blocks, C3 item-order hook.
- Lesson: scratchpad dir is shared between agents → brief agents to use a private subdirectory.
- #102 review (wave16-source-review.md): M1 dev strings shipped in prod (+3.8KB) → fixing + prod-bundle guard + pre-existing useDevWarning; L1 transition JSDoc restore; L2 menu doc. ARCHITECT TODO (batch at P2 fold): design docs rename useMergedRef→useMergedRefs (field-form.md, slider.md, toggle-group.md, conventions ~1158), context-menu.md ~1120 MENU_POINT_* location.
- #102 MERGED (prod bundle −9.7KB min vs before; guard test). Closed. Waiting on #101 → then P2 (#104/#105).
- #101 done on wave16/test-infra (CI 40063483588 green; no rows removed; 3 order-deps fixed; settle() retry conversions ×84 under review). Reviewer running.
- P2 STARTED early (source-only; rebase after #101): p2-overlays (#104, wave16/overlays; owns use-popover-*, overlay dirs, O6+C12 disabled helper) and p2-controls (#105, wave16/controls; owns use-controllable-action/use-action-trigger, control dirs; C1 last).
- Deferred into P3 (#106): T16 dialog section regroup + long titles, hydrateFromServer, sequencedDeferreds, jsdom top-layer cleanup loops.
- #101 review: no weakening (mutation-verified); 4 minor fixes sent back. NOTE for #107: Select once-per-file warning warm-up breaks under no-isolate.
- #101 MERGED. PHASE 1 COMPLETE. P2 devs told to rebase.
- #104 done on wave16/overlays (CI 40066188972 green) but src +154 lines (dedup −95, O10 splits +271). Reviewer asked to judge both behaviour AND whether abstractions/splits pay off; expect simplification round. p2-controls told to adopt disabledButton in NumberField after #104 merges.
- #105 done on wave16/controls (CI 40066333198 green) +347 lines; C1 on wave16/controls-c1 (+83, Slider superseded-rejection timing change) → reviewer to advise (PO leaning: drop). P2 total ≈ +500 lines → expect simplification round on both branches.
- #104 review: acceptable w/ minor fixes, no regressions (25 mutations). Sent back: M1/M2 test gaps (mutations survived), B1 single useOverlayRoot, B2 fold combobox-keyboard, L1–L6, O19 use client. Skipped: Tooltip prefix etc.
- #105 review: acceptable, no behaviour change. PO DECISION: C1 DROPPED (+83 lines, only moves a timing delay). Found pre-existing BUG: superseded rejection delayed until other channel settles (Slider step-vs-commit, NumberField commit-vs-step) → fix with external capture + tests (behaviour change, approved). Test gaps + simplifications sent back.
- #104 MERGED (net +74 src lines; new tests for M1/M2/L5). #105 fixes done (superseded cross-channel BUG FIX with tests: Slider case A, NumberField case B; C1 branch deleted); p2-controls rebasing on overlays + disabledButton in NumberField + deferred ownership items. ARCHITECT TODO add: design docs note shared superseded capture for Slider/NumberField; useOverlayRoot/use-overlay-root.ts rename; disabledButton.
- #105 MERGED (C1 dropped; superseded cross-channel bug fix; NumberField disabledButton; registerItem; use-step-button). PHASE 2 COMPLETE.
- Wave-so-far vs 1208aa2: ui src 26830→27342 (+512: code +297, comments +157, blank +58), ui tests 59633→60335 (+702, new gap tests), docs+example 29209→28266 (−943). Prod bundle −9.7KB min. Honest: P2 splits grew src; reduction must come from P3.
- P3 running: p3-suites (wave16/suites: hydrateFromServer, sequencedDeferreds, T2 value-action suite, T3 native-group suite, T13) and p3-overlay-suite (wave16/overlay-suite: T8 Dialog/Popover(/Menu) open-state suite, dialog.test split + renames, T7). architect-w16 folding design docs (master, design/ only).
- Design fold 127497a (architect). Escalations: CheckboxGroup controlled-value identity → #108 (decision: adopt JSON-key rule + memoised context; after P3). L2 already fixed; docs tables already ChangeReason; sync-presence already directive-free; conventions 'future CheckboxGroup' fixed.
- 2026-10-24 USAGE LIMIT. State:
  - wave16/overlay-suite (P3 overlays, #106 part): DONE by developer, CI 40071250292 green (+78 tests, net +32 lines, Menu now on suite, dialog.test split ×4). Review was running → check memo/reviewer/wave16-overlay-suite-review.md (may be PARTIAL); then fixes → merge.
  - wave16/suites (P3 value suites, #106 part): developer told to push WIP + memo memo/developer/wave16-suites-phase3.md and stop. Resume from that memo (hydrateFromServer, sequencedDeferreds, T2 per component, T3, T13); then review → merge. Remaining T7 rows for toggle-group/checkbox-group/select (checkbox-group asserts >0 for none vs suite's exactly 1).
  - Then: #107 (no-isolate; Select warm-up note), #108 CheckboxGroup value-identity, release 0.1.0-alpha.12 (Breaking: Tabs/Accordion reason → ChangeReason; bug fix: superseded rejection across Slider/NumberField channels).
  - Worktrees left: .claude/worktrees/agent-a2f732b205ae47ddd (overlay-suite), p3-suites worktree.
- wave16/suites: 5/7 components migrated (Toggle, Tabs, ToggleGroup, Accordion, RadioGroup) + hydrateFromServer + sequencedDeferreds, pushed; full gate/CI NOT run yet. Left: CheckboxGroup, Select, T3, T13, dialog/popover hydrate() dedup (after overlay-suite merges), T7 rows. Resume from memo/developer/wave16-suites-phase3.md.
- Overlay-suite review: NO memo written (reviewer stopped/interrupted); scratch worktree at scratchpad/reviewer-overlay-suite/wt may remain → restart the review next session. p3-suites stopped before CheckboxGroup (no partial edits; branch 505ac9d).
- P3 COMPLETE (#106 closed): overlay-suite merged 3f65d32 (review fixes L1–L5, N1, shared popoverLikeDriver); suites merged 0981216 + follow-ups a2e1a0f (CheckboxGroup, Select, T3 native-group platform suite, T7, T13, hydrate dedup, review-id titles gone repo-wide; new reset-while-pending test closes a pre-existing gap). jsdom 3055→3177. Filed #109 (shared browser overlay suite + disabled-render suite), #110 (WebKit async menu close timing, needs architect).
- #108 merged a6a9ab8 (CheckboxGroup JSON-key value + memoised context) — awaiting dev report.
- P4 #107 running: p4-no-isolate on wave16/no-isolate (stop if <25% speedup or flaky).
- Next: after #107 → final line count, release 0.1.0-alpha.12 (Breaking: Tabs/Accordion reason → ChangeReason; fixes: superseded cross-channel Slider/NumberField, CheckboxGroup value-by-content #108, docs sidebar group class).
- #108 merged + design doc 5.1 fixed. #107 merged ad3b232 (jsdom −38%: 30s→18.5s; jsdom-isolated project for vi.mock(react)/stream-render files + guard test; shared pointer-capture shim; test-only resets in announce/use-popover-popup). Firefox toggle-ordering fragility noted on #109.
- WAVE 16 DONE, #100 closed. Released 0.1.0-alpha.12 (Publish + Deploy Docs running at release time). Final vs 1208aa2: src +562, tests −693 (tests 2865→3182), docs+example −943, bundle −9.7KB min.
- Open follow-ups: #109 shared browser overlay suite, #110 WebKit async menu close (architect).

## STANDING USER POLICY (2026-10-24)
- User: "For small follow-ups you can autonomously do without my approval. My overall goal is to always make this library better."
  → PO picks up small follow-ups (test/infra cleanups, bug fixes, doc fixes, design decisions within existing principles) without asking. Still ask the user for: new components / scope changes, vision changes, anything contradicting docs/vision.md, human-only tasks (upstream reports, device checks).

## WAVE 17 (small follow-ups) — STARTED 2026-10-24
- #110 architect: decide intended Menu close behaviour with async openChangeAction(false) across engines → then developer.
- #109 developer: shared browser overlay suite + disabled-render suite; Firefox toggle-order fragility.
- #110 MERGED 34933fd (Menu.Trigger prevents primary mousedown while open; Chromium hid at mousedown, Firefox reported dismiss + RE-OPENED). Release notes: behaviour change (menu stays shown during async close on all engines), type-breaking MenuTriggerProps drops onMouseDown.
- Wave 17 audit (memo/reviewer/wave17-improvement-audit.md) → #111 Combobox label press (dev-111), #112 Combobox Trigger light dismiss (arch-112), #113 small items (dev-113 code; arch-112 API1/A2), #114 human VoiceOver check. #110 review → #115 non-button Trigger light dismiss, #116 Dialog closedBy Trigger (both arch-112).
- #109 on test/109-overlay-browser-suite, CI green, review-109 running. T1 "click X while open" browser sweep: AFTER #112/#115/#116 land.
- Wave 17 merged: #109 (shared overlay browser + disabled-render suites), #110, #111 (Combobox label press), #112 (Combobox Trigger = invoker, library-owned close), #113 (toast arrows, drop announcer fallback, 2nd-Trigger dev warning, item state value), #115/#116 (non-button Trigger warning + no invoker attrs on non-buttons; Dialog Trigger click = dismiss on all paths incl. JS-free), #118 (aria-expanded = shown mirror from toggle), #120 (focus-first-invalid batch race, real lib bug).
- Human tasks: #114 VoiceOver NumberField, #119 upstream invoker expanded reports, #122 screen-reader pass for #118.
- Open: #117 click-while-open browser rows (dev-117 running), #121 popovertarget Triggers evaluation (option E; bigger — evaluate, ask user if redesign).
- RELEASE NOTES for next alpha (collect from memo/developer/issue-110/112/113/115-116/118.md):
  Breaking (types): MenuTriggerProps drops onMouseDown; ComboboxTriggerProps drops commandfor/command (onPointerCancel allowed again).
  Behaviour: Menu/Combobox Trigger click while open = awaited library close on all engines; non-modal lightDismiss Dialog Trigger click = dismiss on all paths; Trigger aria-expanded = shown state (SSR defaultOpen renders "false"); non-button Triggers get no commandfor/command + dev warning; announcer fallback live region removed.
  Features: ToggleGroupItemState/MenuRadioItemState.value; dev warning for 2nd Trigger per Root.
  Fixes: Combobox label press keeps text (#111); Toast arrows in text fields (#113 A3); focus-first-invalid repeated submit (#120).
- #117 merged (real-press browser rows across overlays) → found #123 (Combobox input press light-dismissed; `source` gives no exemption) → fixed with pointer capture; Chromium touch-in-iframe hole #124 (upstream, human). #120 flaky = real focus-first-invalid race, fixed.
- RELEASED 0.1.0-alpha.13 (Publish + Deploy Docs green).
- Next: #121 evaluation (popovertarget Triggers, no aria-expanded) — architect evaluation; ask user before any large redesign.
- Human tasks open: #114 (+ macOS Ctrl+click Combobox), #119, #122, #124, older upstream issues.

## 2026-10-25: wave 17 tail
- #121 adopted (user: "Adopt now"): popovertarget Triggers, no aria-expanded on button Triggers, data-open styling; owned commandfor/command/popoverTarget/popoverTargetAction.
- #125 foreign popovertarget close = "activate" (ToggleEvent.source + popoverTargetElement check). #126 foreign invoker press prevents mousedown while Menu/Combobox open (HTML invoker relationship: no disabled, no form-owned submit; input button/reset included; own Trigger during pending close = no flicker, PO decision). #127 lost interest hides an interest-opened library Popover by proxy one task later, no focus fallback; regained interest cancels (PO decision). Accepted: controlled refusal of a pending close keeps popup open after interest lost (review F6).
- Reviews -> fixes -> merged by PO (devs went idle after green CI without reporting; check `gh run list` rather than waiting).
- RELEASED 0.1.0-alpha.14 (notes: scratchpad notes-alpha14.md).
- Human tasks open: #114, #119, #122, #124, older upstream issues. No open dev issues.

## Wave 18: tidy-up pass (user: "A new tidy-up pass sounds great")
- Running 3 read-only audits: audit18-src (reviewer, source; overlay accretion from wave 17) → memo/reviewer/wave18-audit-source.md; audit18-tests (reviewer) → memo/reviewer/wave18-audit-tests.md; audit18-docs (technical-writer, docs + example) → memo/technical-writer/wave18-docs-audit.md.
- Then: pick findings by value/risk → issues → developers in worktrees → review per change → release.
- Audits done (S1-S15, T1-T13, D1-D16). Issues: #128 docs (audit18-docs writer, branch docs/128-wave18), #129 source (dev-129, refactor/129-source), #130 tests phase 1 (dev-130, refactor/130-tests; phase 2 T3/T4/T5/T7 after), #131 T2 commit-action suite + S8 useValueSet (dev-131, refactor/131-controls), #132 design S10 + D3 (arch-132). Later: S6/S7 file splits after #129. Merge order planned: #128, #131, #129, #130 (each rebases; review each).
- Note: 8 jsdom failures in directives.test.ts when dist/ is stale (filter test:jsdom skips build) — not a defect.
- #132 decided (arch): Combobox.Input omits onFocus (types-only break), CSS exit recipe applies to Menu/Combobox, disabled focusable Combobox.Trigger is no invoker (small behaviour fix).
- MERGED: #131 (useValueSet, commit-action suite), #129 (source tidy-up + #132 library; review F1 whileShown reinstall-at-attach regression caught & fixed; resetInvalidBatch test flake fix), #128 (docs consolidation, Transitions #css-exit, roadmap).
- Running: #130 tests phase 1 (dev-130), #133 S6/S7 splits (dev-131). Then #130 phase 2, then release alpha.15 (notes: Breaking types Combobox.Input onFocus; Fix disabled aria Combobox.Trigger no invoker; whileShown listeners installed for a pre-hydration-open popup). Check Roadmap lists wave 18 changes before release.
- MERGED #133 (S6/S7 splits), #130 phase 1+2 (titles, shared teardown, helpers, T3/T4/T5/T7 suites, #133 gap rows, teardown guard rows). Roadmap updated for #132.
- RELEASED 0.1.0-alpha.15 (Publish + Deploy Docs green). WAVE 18 DONE. No open dev issues; human-task issues unchanged (#114, #119, #122, #124, older upstream).
- Lessons: developers sometimes go idle without seeing late messages — resend once; reviewer caught a real refactor regression (whileShown reattach) → keep reviewing pure refactors.

## Wave 19: AI + human optimization (user request 2026-10-25)
- User: skill like other FUNSTACK libs + anything else for AI efficiency; plus a "Human Summary" page (humans glance, AIs read full docs).
- Issues: #134 Markdown edition of docs (per-page .md, llms.txt, llms-full.txt; from rendered HTML) — dev-134 on feat/134-ai-docs, then #135 infra (skill installer bin `funstack-ui-skill-installer`, skill `funstack-ui-knowledge`, dist/docs bundled in npm). #136 Why page (/why) + home glanceability + SKILL.md content + "Using with AI agents" guide — writer-136 on docs/136-why. #137 JSDoc coverage of public API — dev-137 on docs/137-jsdoc.
- Then: review each, merge, release alpha.16 (Features: agent skill + installer, bundled docs).
- MERGED #137 (JSDoc 100%; reviewer's pull --rebase linearised it onto master — fine), #134+#135+#136 together (e2175bf; SKILL.md conflict resolved to writer's version).
- RELEASED 0.1.0-alpha.16 (Publish + Deploy Docs green). Verified: `npx -p @funstack/ui@0.1.0-alpha.16 funstack-ui-skill-installer` installs the skill; https://ui.funstack.work/llms.txt live; .md served as text/markdown. WAVE 19 DONE.
- Lesson: merge in a private worktree and push from there — agents share the main checkout and its master.

## Wave 20: #143 human feedback (2026-11-23)
- #122 got slow openChangeAction examples (241440e); all human-task issues have "Where to test" links. #121 likely closed the Firefox stale-expanded gap; Firefox NVDA check still asked.
- #143 split into: #144 docs wording (technical-writer, worktree branch docs/144-wording), #145 superseded rejections (align with React), #146 pure-trigger guard opt-in, #147 popup CSS exit vs VT, #148 dismissal-notification abstraction (user wants discussion), #149 Server Components accordion close not animating (developer, worktree branch fix/149-accordion-close).
- Architect evaluating #145-#148 → memo/architect/143-design-questions.md. No design changes until the user decides; then docs for those sections follow.
- Merge #144 and #149 myself in a private worktree after review.
- #144 merged (a8a8292). #149 closed not-a-bug (user: leave it; memo/developer/issue-149.md).
- Architect memo 5450f98. User decisions: #145 option B (reportError) + fix #150 together → developer on feat/145-superseded-report-error. #148 two channels (action = request deciding outcome; dismissals → sync urgent on* notification); sub-decisions pending (name onOpenChange vs onDismiss, controlled keep-open, Toast closeAction, platform dispatches). #147 waits on #148. #146 user wants discussion.
- Order: #145/#150 → #146 → #148 → #147 (shared hooks). Architect folds conventions after each.
- MERGED #145/#150 (46abe8a, CI green incl. WebKit); reviewer found 2 regressions in first cut (exclusive modes, reset mid-burst), fixed. Design folded 075019c.
- New: #151 reset leftover, #152 latest rejection after unmount dropped (predates #145) → developer on fix/151-152. #153 tidy (explicit whole-value marker; Accordion exclusive at mount) — later.
- User decision needed: set-valued `next` includes still-pending changes (B gets [A,B], group commits [B]); controlled parents adopting `next` whole keep a rejected change. Accept + document (done) or pass `next` without pending changes?
- Still waiting on user: #146 guard discussion; #148 sub-decisions.
- 2026-11-24: #151/#152 merged. #146 fully decided (Button incl. function formAction "run"; Close parts "ignore"; Menu.Item/Toast.Action follow close option; WhilePending = "run" | "ignore") → developer on feat/146-while-pending. Hidden-owner rejection report-only confirmed.
- #148 decided: onOpenChange name; controlled keep-open RE-OPENS (prop/DOM consistency); platform dispatches stay actions; dev warning when onOpenChange seems ignored. Open: Toast closeAction (decide from concrete design). Architect writes #148 design after #146 merges. #147 after #148.
- 2026-11-24: #146 MERGED (whilePending). Review F1 PO decision: run-mode closing parts close only when last run settles and latest resolved. #154 filed (two-submitter formAction pending, predates).
- Next: architect writes #148 design (prop tables per overlay, Toast options, dev warning for ignored onOpenChange). Then #147. Consider releasing alpha.17 (breaking: Button whilePending default; #145 reportError) — ask user.
- #148 design 2855add decided: hydration open = request; W1 warning only; universal on* rule (sync, not awaited, may return promise → rejection/throw to reportError, no warning; applies to onInputValueChange too); Toast closeAction → onClose. User: consistency & simplicity are top priority. No alpha.17 until #148 lands (user not in a hurry).
- #148 MERGED cc2b491 (code review: merge; docs review applied by writer 4867c2c; test fixes 8620ec7; CI green 3 engines). #155 filed: controlled Menu w/o onOpenChange = keyboard trap; PO recommends no initial focus on refused-fact re-open; awaiting user.
- #147 re-evaluation (architect) running → memo/architect/147-reevaluation.md. Then alpha.17 release (user: wait for #148 — done; ask before releasing).
- MERGED #147 (6fec240, option B CSS cut; review H1 strict-CSP restore bug fixed via CSSOM) and #155 (7bf4fb2). #156 filed (dialog popover refocus, design decision, low). All #143 work done; ready for alpha.17 — ask user.
- RELEASED 0.1.0-alpha.17 (71c007d; Publish + Deploy Docs green; npm "being processed" at publish time). Notes: memo/product-owner/notes-alpha17.md. WAVE 20 (#143 feedback) DONE. Open dev issues: #153, #154, #156. Human tasks unchanged (#122 now has slow-open examples live on production).

## Wave 21: dev backlog #153 #154 #156 (user request 2026-11-24)
- #153 MERGED b3919f6 (internal `whole` dispatch option + NativeGroupPath; Accordion exclusive fixed at mount with dev warning). Review 9a129d3.
- #154 MERGED 0c73fb5. Architect a99cd5a: React doesn't serialize form actions; useFormStatus is one value per form; pending ends when all overlapping submissions settle. Fix = latch: a function-formAction Button stays pending from its own submission until form status idle (gated on formAction being a function, review F1). Closes whilePending="ignore" hole. No user decision (bug fix; public wording changed).
- #156 user chose (d): popup `inert` during refused re-show → "a refused re-open never moves focus". PO extended to every popup element (consumer autofocus in <div>) and non-modal Dialog show() (reviewer found same symptom); modal Dialog unchanged. MERGED 7e7e770. Reviews in memo/reviewer/review-156.md. WebKit only checked in CI; fallback if it fails = assert old behaviour on WebKit (not .focus()).
- Optional test gaps left (review-156 follow-up): Dialog "adopted dismissal then open gets initial focus" not pinned; no Dialog browser row for non-modal re-show.
- RELEASED 0.1.0-alpha.18 (b53c883; Publish + Deploy Docs green; npm alpha = 0.1.0-alpha.18). Notes: memo/product-owner/notes-alpha18.md. WAVE 21 DONE; dev backlog empty, only human/upstream tasks open.

## Wave 22: refactoring (user request 2026-11-24, #157)
- User: subtle behaviours have grown; look for refactoring opportunities. Plan agreed: (1) read-only audit — architect rule map + candidates (memo/architect/refactor-audit.md), reviewer test safety + mutation checks (memo/reviewer/refactor-test-safety.md); (2) present ranked list A internal / B behaviour-aligning / C API to user; (3) small reviewed steps; (4) slim conventions.md, history to changelog. No API/behaviour change without user OK.
- Audit done (bd895c7 architect, c658d0e reviewer: 134 mutations, 115 killed in jsdom; thin: css-transition-cut, useFieldValueChange). User decisions (comment on #157): align all 3 B items (Accordion doc order, Toast/Form.Submit disabled incl. public `disabled` state field, Form.Root rejections → reportError); overlays = safe steps then reassess full merge with user; spec = current rules only, history → design/CHANGELOG.md, drop impl notes/test plans.
- Phase 1 running in parallel: developer test/157-safety-net (tests only; real bugs reported not fixed), developer feat/157-align (B items), architect docs/157-spec-slim (accordion/toast/form docs last, after feat/157-align merges).
- Phase 2: overlay safe steps (#1 show wrapper+flags, #9 split dialog dismiss) after safety net merges. Phase 3: other A items (#4 usePureTrigger, #7 helpers, #10 dev warnings, #3 useStepCommit, #11, #12).
- MERGED: feat/157-align bda96ce (B items), docs/157-spec-slim e6fdc18 (rules 35.1k→25.3k lines; CHANGELOG.md; check-design-refs in lint; conventions.md still 3,161 — second pass later), test/157-safety-net 7ec703e (CI green 3 engines). CLAUDE.md updated c4e300b.
- #158 filed + decided (user: apply; native disabled for browser-owned effects on possible buttons; whilePending ignore unchanged; disabled wins over pending).
- Phase 2/3 running: refactor/157-overlay-shared (#1 + #9, with #6 assessment for user), refactor/157-step-commit (#3; accidental differences to user), refactor/157-pure-trigger (#158 + #4).
- Remaining A items after: #7 small helpers, #10 dev warnings, #11 overlay hook interfaces, #12 combobox/toast-viewport splits, internal/ reorg last; conventions.md second pass; L7 section-citation check.
- MERGED refactor/157-step-commit fa39367 (use-step-commit.ts), refactor/157-overlay-shared eab50e5 (overlay-show.ts flags + showWithFocus; dialog-dismiss.ts). CHANGELOG "# Entries" conflict resolved by keeping both.
- #6 decided (user): share only the apply-open effect (3-member driver); handlers stay separate → developer on refactor/157-apply-open (+ review nits + M3 test). Dialog listeners → callback ref is a separate optional step (not started).
- refactor/157-pure-trigger (#158 + usePureTrigger) in review. Deviations: <a> JS-free command parts get aria-disabled; commandfor/popoverTarget Buttons count as browser-run.
- MERGED refactor/157-pure-trigger c9e106e (#158 closed, incl. L2 user decision: action Buttons too; L4 input type), refactor/157-apply-open bce647a (use-apply-open-state.ts). #159 filed (Dialog remount mid-close stuck awaitingClose; Popover may share; M3 rows depend on it).
- Running: refactor/157-split-combobox-toast (#12), refactor/157-helpers (#7 + #10; skips combobox-root/toast-viewport until split merges).
- Left: #11 overlay hook interfaces (after split), internal/ reorg (last), conventions.md second pass, section-citation check (L7), #159, Dialog listeners → callback ref (optional), helpers in combobox/toast after split.
- MERGED split d313c54, #160 4ba75d0 (PO self-review; small), helpers f0a7fac (8/10 helpers; focusable selector not unified — reviewer: not worth asking user, comment instead). #161 filed (Select dev text in prod bundle).
- Running: refactor/157-helpers-followup (skipped sites, StrictMode counts, 7.2 message rule, nits, Menu open-cause jsdom test, #161), refactor/157-overlay-interfaces (#11).
- Then: #159 (after #11), internal/ reorg, conventions.md second pass, section-citation check. Consider release after this batch.
- MERGED helpers-followup dfd46b5 (#161 closed; Toast.Viewport false-warning regression fixed before merge), overlay-interfaces 92fe01d (usePopoverRoot; OverlayRootValue grouped 20→17).
- Running: fix/159-remount-mid-close (incl. Popover check + M3 rows decision), docs/157-spec-slim-2 (conventions second pass + section-citation check L7).
- Last: internal/ reorg (after #159). Then propose alpha.19 release (behaviour changes: B items, #158, dev warning texts).
- Lesson: CHANGELOG is append-only — never ask agents to edit old entries.
- MERGED docs/157-spec-slim-2 3e95868 (conventions 3,192→2,444 lines; split into internal-hooks.md, placement.md, testing.md; section-citation check in lint; CLAUDE.md updated). 3.9 → design/overlay-open-state.md still TODO after #159 merges.
- IN FLIGHT at usage limit: fix/159-remount-mid-close (developer adding: report a lost dismissal from `attach`, wording fixes). Needs re-review of the new commit, then merge, then move 3.9.
- Remaining: #159 merge, 3.9 move, internal/ reorg, then propose alpha.19 release.
- MERGED #159 94be7f1 (attach + replay of lost facts, Suspense-safe), 3.9 → overlay-open-state.md c4b3b6e (conventions.md 2,140 lines), internal/ light reorg d097fb0 (action/ form/ overlay/; bundles byte-identical; check-internal-layers in lint). CLAUDE.md updated.
- #157 refactoring wave essentially complete. Next: wait CI, propose alpha.19 to user.
- RELEASED 0.1.0-alpha.19 (f3add5d; Publish + Deploy Docs green; npm alpha = 0.1.0-alpha.19). Notes: memo/product-owner/notes-alpha19.md. WAVE 22 (#157 refactoring) DONE. Open: human/upstream tasks only.

## Wave 23+: #162 component gaps (user request 2026-11-26)
- Sub-issues: #163 Collapsible, #164 Combobox multiple, #165 Select multiple (research first), #166 HoverCard, #167 AlertDialog, #168 Drawer, #169 Separator/Fieldset/Input, #170 Menubar/NavigationMenu, #171 Avatar/ScrollArea/OTP, #172 direction/locale decision. Wave plan commented on #162.
- Wave 23 started: architect designs #163 and #164 (worktrees), platform-researcher on #166 + #165. Designs go to the user for decisions before implementation.
- #163 design a7ebb08c (branch design/163-collapsible); user took all 4 recommendations (defaultOpen → library mode; openChangeAction only; <details> only; Accordion.Item standalone kept, docs point to Collapsible). → developer feat/163-collapsible.
- #164 design c23291f1 (branch design/164-combobox-multiple; conventions 1.1 exception for hidden inputs); user took all 6 recommendations. → developer feat/164-combobox-multiple.
- Research merged c3242830. #165 user: build JS listbox now (option C); architect proposes API home (Select.Root multiple vs input-less Combobox). #166 → architect design (manual popover default, hint flag, interestfor flag, Tab into card).
- #163 MERGED 129fa622 (review fixes 2b4381cb). #175 filed (details echo rule gap, Accordion+Collapsible; needs architect).
- #164 impl 43919d24 reviewed (review/164): merge after fixes (M1 aria-hidden label, M2 lost focus, m1 PO decision: multiple-mode Enter during pending open prevented + text kept). Developer fixing.
- #166 HoverCard design c97c91e6: user took all 7 recommendations → developer feat/166-hovercard.
- #165 MultiSelect design 8cbb1892: user took all 8 recommendations (dedicated MultiSelect, Value part, hidden validity select, pick order, full open API, no extras, multiple only). Implement after #164 merges.
- To report upstream (human): MDN BCD ::interest-button listed as Chrome 149 but not shipped; Chromium rich interest card lacks aria-expanded/tooltip role (re-check after M160).
- #164 MERGED cac4be52 (99c2f8f4 + reviews). Human check issue filed for SR/IME. Next: MultiSelect #165 developer.
- #166 MERGED e551630c (cf276113 + review). Follow-ups #177 (Dialog Escape vs inner manual popover), #178 (Chromium 160 re-probe). Remaining wave 23: #165 MultiSelect (developer running).
- #179 flake fixed + merged (test race, poll). #165 impl c23b3ce9 in review (review/165). User accepted required fallback (no bubble; message only via Field.Error).
- #165 MERGED 308d3965 (7ad563c2 + review). WAVE 23 (P1) DONE: Collapsible, Combobox multiple, HoverCard, MultiSelect. Open follow-ups: #175, #177, #178; human #176. Next: wave 24 (#167 AlertDialog, #169 small parts) — confirm with user / consider alpha.20.

## Wave 24 (#167 AlertDialog, #169 small parts), 2026-11-26
- Designs: 167 2f9ec4a0 (design/167-alert-dialog), 169 d8853cba (design/169-small-parts). User took all recommendations (see issue comments). Fieldset: not built (PO, per recommendation).
- New issues: https://github.com/uhyo/funstack-ui/issues/180 Slider fieldset-disabled (in wave 24 small-parts dev), https://github.com/uhyo/funstack-ui/issues/181 commit-action text field research (later), https://github.com/uhyo/funstack-ui/issues/182 Dialog/Popover.Close pre-hydration command (user decision later).
- Asked user about alpha.20 release; no answer yet.
- USAGE LIMIT hit 2026-11-26. In flight: #167 AlertDialog impl ee08bd92 (feat/167-alert-dialog, CI green) under review (review/167; ask about Cancel-held-while-Action-pending, walkthrough 4); #169 small parts + #180 developer on feat/169-small-parts (may be incomplete). On resume: check those branches, review/merge, then wave 25 (#168, #171). Pending user answers: alpha.20 release, #182.
- #169+#180 impl c47d414e (feat/169-small-parts, CI green; NumberField step buttons also fixed) → reviewer on review/169. Second usage limit; resume: merge #167 and #169 after reviews.
- Usage reset. User: release when I like; #182 yes (align) → done on feat/167-alert-dialog. Plan: merge #167+#182 and #169 after fixes, then release alpha.20.
- #169/#180 MERGED 4883dc52.
- #167 + #182 MERGED 7c10d4d6. WAVE 24 DONE. Next: release alpha.20 (user OK: 'release when you like'), then wave 25.
- RELEASED 0.1.0-alpha.20 (caaae383; notes memo/product-owner/notes-alpha20.md). Waves 23+24 shipped. Next: wave 25 (#168 Drawer, #171 Avatar/ScrollArea/OTP), wave 26 (#170), #172 decision.

## Wave 25 (#168 Drawer, #171 Avatar/ScrollArea/OTP), 2026-11-26
- User: go. Architects designing both (design/168-drawer, design/171-avatar-scrollarea-otp).
- Wave 25 decisions: all recommendations (see #168, #171 comments). ScrollArea = docs recipe. → developers: feat/168-drawer, feat/171-avatar (+ScrollArea recipe), feat/171-otp-field.
- Avatar + Scroll areas recipe MERGED d5d8db29 (9ca33984). OTPField fix 4852e40f in re-review. #185 Combobox real reset bug, #186 OTP human checks filed. Drawer dev running.
- OTPField MERGED 109b67e1 (4852e40f + review + dup-comment fix). #171 closed. Remaining wave 25: Drawer (#168, dev running).
- Drawer MERGED b8c215fd (5695efc4; subagent report lost but work pushed + CI green). WAVE 25 DONE. #187 Drawer touch checks (human). CLAUDE.md: strictInputTiming note. Next: wave 26 (#170 Menubar/NavigationMenu), #172 decision.
- 2026-11-27 alpha.21 RELEASED (Drawer, Avatar, OTPField, Scroll areas recipe). Wave 26 start: arch-170 (Menubar/NavigationMenu), arch-172 (direction/locale proposal) running.
- 2026-11-27 #172 DECIDED (all rec.; fb84f6c4) → impl #188 (dev-188, feat/188-direction-locale). #170 ACCEPTED (all rec.; de1ccd4d) → dev-menubar (feat/170-menubar), dev-navmenu (feat/170-navigation-menu). Then reviewers, merge, alpha.22.
- 2026-11-27 #188 MERGED bbafa38c (review fixes dacafdcd; 4.4 amended b152f88e). #172/#188 closed. Menubar + NavMenu devs still running.
- 2026-11-27 NavigationMenu MERGED 2b24cda4 (fixes c540d893). #189 router report (human). Menubar fixes in progress (+ disabled-trigger hold, arch c2253d3f).
- 2026-11-27 Menubar MERGED 3b399181; menubar.md warning amended 989e860d. #170 closed. alpha.22 RELEASED (npm alpha=0.1.0-alpha.22, docs deployed). WAVE 26 DONE. Note: gh run list has no --commit flag (watcher hung). Open: dependabot dev-deps PR CI failing (run 45923835911); #189 router report (human).
- 2026-11-27 WAVE 27 (follow-ups) start: dev-185 (#185 form reset + #184 fieldset, feat/185-form-reset), dev-177 (fix/177-dialog-escape), dev-deps (PRs 173/174 → chore/deps-update), arch-fu (#175, #183 design). Deferred: #178 (Chromium 160, 2027-01-05), #181 research (later).
- 2026-11-27 wave 27: deps MERGED 360c47af (playwright held, #190); #177 MERGED 4888b11f; #175/#183 MERGED faf4664d. Filed #189(router, human) #190(chromium crash, human) #191 #192. Remaining: #185 (afterDispatch reset fix, dev-185).
- 2026-11-27 #185/#184 MERGED 56247a58. WAVE 27 DONE. alpha.23 RELEASED. Filed #193 (Combobox-in-Field keystroke, Chromium). Open: #178 (Chromium 160), #181 research, #189/#190 human, #191 #192 #193, useFormReset cancel-on-unmount nit.
- 2026-11-27 WAVE 28 start: dev-escape (#191+#192, fix/191-192-escape), dev-193 (fix/193-combobox-field).
- 2026-11-27 WAVE 28 DONE: #191/#192 MERGED bbb2c306, #193 MERGED 051e7135. alpha.24 RELEASED. Filed #194 (HoverCard/Tooltip stopPropagation, needs architect). Lesson: gates don't catch conflict markers in .md — grep for them after resolving. Open: #178 (Chromium 160), #181 research, #189/#190 human, #194.
- 2026-11-27 #194 MERGED 3fef2a14. alpha.25 RELEASED. Filed #195 (late-path double Escape, low). Open: #178 (Chromium 160), #181 research, #189/#190 human, #195.
- 2026-11-27 #181 TextField ACCEPTED (all rec.; b82123c0; NumberField Escape revert added for alignment). dev-181 on feat/181-text-field. Filed #196 (textarea Ctrl/Cmd+Enter).
- 2026-11-27 TextField MERGED 2eeb5a03 (+ reset tracker fix in 5 controls; rule 6 b1801e04). #181 closed. alpha.26 RELEASED. Filed #196 #197 #198. CI infra flake (playwright install-deps) → rerun --failed. Open: #178, #189/#190 human, #195, #196, #197, #198.
- 2026-11-28 #198 MERGED 520583e1 (tests only; all checkable rows pass as-is). #195 MERGED 95098d19 (no cancel + settle earlier Escapes in isEscapeRequest; reviewed). Reviewer left main checkout detached → added worktree rule to reviewer.md. Open: #178, #189/#190 human, #196, #197.
- 2026-11-28 #196/#197 MERGED 7272c6d4 (all rec.: Ctrl|Cmd, commit only, search unsupported). alpha.27 RELEASED. Open: #178 (Chromium 160, 2027-01-05), #189/#190 human.
- 2026-11-28 Consistency audit (4 audits merged acaee40f). User decisions 1-8 + transition off optimistic triggers. Issues #199-#204. Design merged 23586b44. Devs on #200/#201/#202 (feat/200-align-value-inputs, feat/201-align-overlays, feat/202-align-composites). Next: review, tech-writer docs pass (#199 docs half), alpha.28 with Breaking list.
- 2026-11-28 Consistency alignment DONE: #199-#202 closed, follow-ups (handler rule, separator role, focusgroup) merged, docs pass d8a5a991. alpha.28 RELEASED (breaking, no aliases). Open: #203 readOnly feature, #204 types subpath, #178, #189/#190 human. Removed 64 stale worktrees; kept agent-a53ea50e34e7008a5 and dev-126 (unpushed old commits).
- 2026-11-28 User: one 'Attribute' header for data attributes + pseudo-classes/custom properties is fine (tech-writer question closed). Started #203 (readOnly) + #204 (types subpath) design.
- 2026-11-28 #204 MERGED 62614d23, closed. #203 implemented on feat/203-readonly (f5bfe8bb, branch CI green all engines, probes P1-P8 passed); review was STOPPED at usage limit -> next: rerun reviewer on feat/203-readonly, judge dev's 4 gap-fills (popup close when readOnly turns on, Combobox keys, Field.Control readOnly, stale details), merge, release alpha.29. Screen-reader pass = human task.
- 2026-11-28 #203 MERGED 027b5a1a (reviewed, fixes), closed; #205 filed (human screen-reader pass). alpha.29 RELEASED (readOnly everywhere, @funstack/ui/types). Open: #178, #189/#190/#205 human.
2026-11-28 Beta prep: dogfood run started. Fresh Vite app at scratchpad/dogfood/app, @funstack/ui@0.1.0-alpha.29 from npm plus the skill via installer; general-purpose agent 'dogfood' builds 'Teamboard' with only the skill and docs, writing FRICTION.md. Next: triage findings into issues.
2026-11-28 Dogfood run 1 DONE: 17 findings (memo/product-owner/dogfood-1-friction.md). Filed #206 (pending actions hold unrelated opens, biggest), #207 (error without boundary; toast boundary advice wrong), #208 (form-level errors), #209 (MultiSelect.Value placeholder), #210 (TextField commits invalid), #211 (docs batch), #212 (skill restructure), #213 (dogfood run 2). Architects analysing #206 and #207-#210 for user decisions.
2026-11-28 Decisions: #207 details.reject() in-action signal (design 4cbb6718; implement after dev/208). #208 Form.Root error + Form.Error, #209 placeholder wins, #210 details.valid everywhere (design 86e610ae; dev-208 implementing on dev/208). #206 docs only (writer on docs/206), revisit after #213; #214 filed (human: React upstream).
2026-11-28 #206 docs MERGED 5138aba5 (issue stays open, revisit after #213). #208/#209/#210 MERGED 542a8493 (reviewed, fixes), closed. dev-207 implementing details.reject() on dev/207; writer-211 on docs/211. Next: #212 skill restructure after both land, then #213 dogfood run 2, then beta.
2026-11-28 #211 MERGED 84a39ba1; #215 (Combobox focus on hydrateRoot(document)) MERGED 48228b23; #216 (NumberField naming like React Aria, PO decision) MERGED 22910f06; #217 filed (dangling Field label idref). #207 on dev/207 (7f004159) in review + CI. Next: #212 skill restructure, #217, #213 dogfood 2, beta.
2026-11-29 #212 MERGED fe7cc61e, #217 MERGED 34610380. alpha.30 RELEASED (reject, Form.Error, valid, NumberField naming BREAKING, Field refs). dev-217 on #218 (dev/218). Dogfood run 2 (#213) started: FUNSTACK Static+Router 'Helpdesk' at scratchpad/dogfood2/app, agent onboards via README.
2026-11-29 #218 MERGED fdc5816f. Dogfood run 2 DONE (54/54 Chromium+Firefox, WebKit can't launch locally): filed #219 (vite-rsc dev duplicate module, bug), #220 (invalid early return moves rollback target, design: user), #221 (popup in <p>), #222 (npm latest tag: user), #223 (docs batch). F12 dangling refs already fixed by #218. #206 pending-hold not hit in run 2.
2026-11-29 #219 MERGED 8ea91bb0 (dev warning; upstream #224 human), #221/#223 MERGED 27da3336 (popup-in-p warning, no source maps 1.37->0.73MB), #222 workflow MERGED b745d084 (needs 'Allow npm dist-tag'), #220 MERGED 2c0dac3e (typed drafts kept). Next: alpha.31 (verifies dist-tag step), then beta decision.
2026-11-29 alpha.31 RELEASED; dist-tag step verified (latest = alpha = 0.1.0-alpha.31), #222 closed. Next: beta definition with user.
2026-11-29 User: beta policy = breaking changes allowed during beta if documented (release notes + migration), no deprecation period. User asked to post #224 to FUNSTACK Static: filed uhyo/funstack-static#206 (explicit user request overrides the no-external-issues rule for this case). Next: beta docs prep, then 0.1.0-beta.0.
2026-11-29 0.1.0-beta.0 RELEASED (latest = beta = 0.1.0-beta.0; alpha stays 0.1.0-alpha.31). Beta policy on /roadmap#stability. Open: #206 (revisit later), #224 (plugin-rsc part), #178, #162, human checks.
2026-11-29 Dogfood run 3 (Next.js 16.4.6) DONE, 16/16 Chromium+Firefox dev+prod. Filed #226 (render lazy element dropped in next dev, bug), #227 (flushSync cancels VT, bug), #228 (Slider next readonly -> fresh number[], PO alignment), #229 (Next.js guide), #230 (recipes). #206 new evidence (Next serial Server Functions).
2026-11-29 Dogfood 3 fixes all MERGED: #229/#230 docs 14e30e66, #226 9a44c1b3, #227/#228 98201715. Pending user: #206 docs-only vs prototype (d). Candidate: 0.1.0-beta.1.
2026-11-29 0.1.0-beta.1 RELEASED (latest = beta = 0.1.0-beta.1). #206 stays docs only (user). Open: human/upstream tasks, #178 (2027-01-05), #162 backlog.
2026-11-29 User: keep dogfooding until no major issue is found. Dogfood run 4 started: React Router v7 framework mode (SSR) 'Inbox' at scratchpad/dogfood4/app, @funstack/ui@0.1.0-beta.1; covers Drawer, ContextTrigger, Checkbox mixed, AlertDialog, Popover, Switch, Combobox, Accordion, Tabs, RadioGroup, CheckboxGroup, Form/Field, Toast, CSPProvider nonce.
2026-11-29 Dogfood run 4 DONE (memo/product-owner/dogfood-4-friction.md): 26/26 Playwright Chromium+Firefox dev+prod. Filed #231 (strict CSP inline styles, Firefox hydration mismatch, MAJOR), #232 (Drawer swipe from links/buttons), #233 (React Router guide + recipes). Deferred: Form.Root settled-result callback (C1), docs pattern first.
2026-11-29 #233 MERGED 49fa2eda (React Router guide). #231 design MERGED 330c299b (opt-in inlineStyles="after-hydration", shipped stand-in sheet, consumer style withheld, nonce'd value rules; use(browser()) consumer pattern only). Filed #234 + uhyo/funstack-static#208 (hash per-page styles, user asked). dev-231 implementing on dev/231. #232 1f6c3753 CI green, re-review running.
2026-11-29 #232 MERGED 282c252c (Drawer swipe from links/buttons, CI green). Open: dev-231 implementing; then dogfood run 5.
2026-11-29 #231 MERGED 35f32ada (strict-CSP mode, CI green all engines), closed. Filed #235 (WebKit <select> CSP, human). 0.1.0-beta.2 RELEASED (publish+deploy success). Next: dogfood run 5 on beta.2.
2026-11-30 Dogfood run 5 DONE (memo/product-owner/dogfood-5-friction.md): TanStack Start, strict CSP after-hydration 0 violations/0 hydration warnings, RTL correct. Filed https://github.com/uhyo/funstack-ui/issues/236 (Combobox.Trigger dangling aria-controls), https://github.com/uhyo/funstack-ui/issues/237 (Firefox crash under axe), https://github.com/uhyo/funstack-ui/issues/238 (docs).
2026-11-30 Merged: #237 (Firefox bug upstream-fixed FF160, regression rows), #238 docs, #236 (aria-controls only while List mounted, incl. SSR). Filed #239 (Combobox label cache; user: detection heuristic, chips docs-only; dev-239 implementing), #240 (React Router v8 docs), #241 (Tabs pending aria-controls). Next: #239 merge, then decide on #241, release beta.3, dogfood run 6 (confirmation).
2026-11-30 Merged #239, #240, #241 (all CI green). Releasing 0.1.0-beta.3. Next: dogfood run 6 (confirmation).
2026-11-30 0.1.0-beta.3 RELEASED (latest=beta=beta.3). Dogfood run 6 (confirmation) started: Vite SPA 'Admin' at scratchpad/dogfood6/app.
2026-11-30 Dogfood run 6 DONE (dogfood-6-friction.md): Vite SPA admin, all 34 subpaths, axe clean. Verdict: not yet — blockers F9/F4 (https://github.com/uhyo/funstack-ui/issues/242), F1 (https://github.com/uhyo/funstack-ui/issues/243); docs https://github.com/uhyo/funstack-ui/issues/244.
2026-11-30 #243 MERGED (mergeRefs normalisation for old-style ref callers). #242 design B merged 618dab19 (user: type map, siblings slide), dev-242 implementing. #244 docs ready, merge after #242. Filed #246 (React upstream, human, user approved), #247 (Combobox defaultOpen in modal). Next: #242 merge, #244, beta.4, dogfood 7.
2026-11-30 #242: dev found kind-keyed strings make unchanged siblings play; user chose instance-keyed strings (design 242b merged e6115d81) and map form for controlled parents. dev-242 reworking.
2026-11-30 Merged #242 (instance-keyed transition strings) + #244 docs (12bafeb8, CI green). Filed #248 (WebKit VT image, human). Releasing 0.1.0-beta.4. Next: dogfood run 7; recheck #245.
2026-11-30 0.1.0-beta.4 RELEASED (latest=beta=beta.4). Dogfood run 7 started: Vite SPA + TanStack Router 'Tracker' (transitions-heavy) at scratchpad/dogfood7/app.
2026-11-30 Dogfood run 7 DONE (dogfood-7-friction.md): all features work, 0 unexpected VTs, axe clean, router Link fine. Blockers are model-level: #206 (pending saves hold popups) and React VT keystroke loss (#246). Filed https://github.com/uhyo/funstack-ui/issues/249 docs, https://github.com/uhyo/funstack-ui/issues/250 console.warn.
2026-11-30 #206 user decisions: adopt (d) urgent write + deferred content (vision principle 2 sentence), try narrower rule (only promise-returning actions transition), background actions decided after (d)+dogfood. arch-206-2 writing design/206c. #249 docs in review.
2026-11-30 Merged design/206c (option d, vision principle 2 + 'otherwise' approved) and docs/249 (closed) at 5a6c1d26. dev-206 running spike S1-S7 then implementing. Open: #250 console.warn.
2026-11-30 #206 MERGED 110d503e (option d), closed; follow-up #251. Releasing 0.1.0-beta.5. Next: dogfood run 8.
2026-11-30 0.1.0-beta.5 RELEASED (latest=beta=beta.5). Dogfood run 8 started: save-heavy CMS editor, React Router 8 SPA mode, scratchpad/dogfood8/app.
2026-11-30 Dogfood run 8 DONE (dogfood-8-friction.md): save-heavy CMS on beta.5. Verdict: WOULD SHIP. All action-less popups/controls <100 ms with a 1.5 s save pending; 0 lost keystrokes; axe clean. No major library issue -> dogfooding loop goal met. Filed https://github.com/uhyo/funstack-ui/issues/252 docs, https://github.com/uhyo/funstack-ui/issues/253 Combobox DX, https://github.com/uhyo/funstack-ui/issues/254 typed values.
2026-11-30 #252 docs MERGED b015aceb, closed. Filed #255 (disabled Menu.Item render onClick), #256 (controlled Close request held). Dogfood loop goal met (run 8 'would ship'). Awaiting user: design #251/#253/#254/#255/#256 for beta.6, or release docs and collect feedback.
2026-11-30 User: design all five. arch-251 on #251/#253/#256 (library-made requests still held), arch-254 on #254 (typed values) + #255 (disabled render handlers). Target beta.6.
2026-12-01 Merged #254, #255, design/251b (VT one-commit gate, R4 deferred intent, S2 no bypass). dev-251 implementing tasks 1-7. Then merge dev/251, release beta.6 (notes: #252 docs, #254, #255, #251/#253/#256).
2026-12-01 #251/#253/#256 MERGED ff0fa397, closed. All five follow-ups done. NEXT: write notes-beta6 (from memo/developer/issue-251.md, issue-255.md, issue-254.md release-note lists + #252 docs) and release 0.1.0-beta.6.
2026-12-01 Releasing 0.1.0-beta.6 (#251 #253 #254 #255 #256 + #252 docs).
2026-12-01 0.1.0-beta.6 RELEASED (latest=beta=beta.6). Dogfooding loop complete (run 8 'would ship'); all follow-ups shipped. Open: human tasks #205 #235 #248 #246 #214 #234, Drawer device checks; #250 console.warn; #247 Combobox defaultOpen in modal; #245 Menubar flake recheck; #178; #162.
- 2026-12-01 Started small items: dev agents on #250 (dev/250), #247 (dev/247), #245 (recheck, dev/245 if needed). Plan: merge, review as needed, ship beta.7.
- 2026-12-01 #250 merged (5bd9f4c6, CI ok). #245 closed: react-dom drops events during VT prep (Firefox), from closed AlertDialog.Popup transition mounted by Suspense reveal; #246 addendum; filed #257 (docs widen + design question for user). #247 on dev/247: CI + reviewer running.
- 2026-12-01 #247 merged (ac6c2b7f) + review; follow-up #258. Releasing 0.1.0-beta.7.
- 2026-12-01 0.1.0-beta.7 RELEASED (latest=beta=beta.7). #257 approved by user ('try the fix'): architect designing on design/257.
- 2026-12-01 #257 design on design/257 (053b44fa). User chose two-step mount (option 1). Developer implementing on dev/257; then review + CI.
- 2026-12-01 #257 merged (2d5ccbd6, two-step mount) + review/257. Releasing 0.1.0-beta.8.
- 2026-12-01 0.1.0-beta.8 RELEASED (latest=beta=beta.8). Open agent-workable: #258 (nested popup keepMounted edge cases), #178 (2027-01-05), #162. Human: #246 (with #245 addendum) and others.
- 2026-12-01 #258 merged (ece4e790) after 2 review rounds; follow-up #259. Releasing 0.1.0-beta.9.
- 2026-12-01 0.1.0-beta.9 RELEASED (latest=beta=beta.9). Open agent-workable: #259, #162, #178 (2027-01-05).
- 2026-12-01 #259 design on design/259 (6f27e0b4): step-out rule 3.9.16. User approved: submenu exception, no focus move on return, full scope in 4 steps. Developer implementing on dev/259; then review.
- 2026-12-02 #259 merged (269540bf) + review/259. Releasing 0.1.0-beta.10.
- 2026-12-02 0.1.0-beta.10 RELEASED (latest=beta=beta.10). Open agent-workable: #162, #178 (2027-01-05).
2026-12-02 Dogfood run 9 started (user request): Next.js App Router + cacheComponents (Activity-preserved routes), nested-popup / step-out focus, on beta.10. scratchpad/dogfood9/app.
2026-12-02 Dogfood run 9 DONE (dogfood-9-friction.md): Next 16 cacheComponents, 33 container cases match docs in Chromium+Firefox dev/prod; 24/24 clicks after stream OK; axe clean (lib). Verdict: internal yes, public waits on F1. Filed https://github.com/uhyo/funstack-ui/issues/260 (bug: nested defaultOpen at hydration, one Escape closes both), https://github.com/uhyo/funstack-ui/issues/261 docs, https://github.com/uhyo/funstack-ui/issues/262 (DX sync action held, decision), https://github.com/uhyo/funstack-ui/issues/263 (Menu return focus, decision).
2026-12-02 Decisions: #262 docs callout only; #263 top-level Menu closes (dismiss) on step-out.
2026-12-05 Started (user): dev-260 (dev/260), dev-263 (dev/263), tw-261 (docs/261, #261+#262), dev-deps (deps/dec-2026, Dependabot #264 #265 #266). Plan: review 260/263, merge, release beta.11.
2026-12-05 #260: cause = close-watcher grouping before user activation (platform). User: document only. dev-260 resumed for docs+tests.
2026-12-05 docs/261 ready cc66625d (gates green). #262: 'use onXChange' untrue for most parts (only overlays/Combobox/OTP have on*); TW wrote shared ACTION_WAITS sentence + concepts/action-props#logging instead (PO accepts, within 'docs callout'). Follow-ups after 260/263 merge: design 3.9.16 row + popover.md 2.6 read as inner-callback-first (true only for hide order); test for Drawer swipe with nested popup (F9).
2026-12-05 Merged dev/260 + docs/261 -> master 2e9e6f39 (gates green); closed #260 #261 #262. Waiting: dev-263, dev-deps.
2026-12-05 dev/263 ready be5e18e7 (CI green; includes submenus + controlled-unmount report, user agreed); rev-263 reviewing. User concerned about consistency -> decision: one stated criterion ('comes back only if it works without focus inside'); arch-stepout auditing all popups on design/stepout.
2026-12-05 Merged deps/dec-2026 (8 dev deps, jest-dom 8, jsdom 31; playwright held at 1.64.1) + Dependabot ignore playwright 1.65.x -> 3200a04b. Filed https://github.com/uhyo/funstack-ui/issues/268 (Field :user-invalid detection under jsdom 31; jsdom upstream report = human). User adopted architect criterion (design/stepout f6a35b19): Combobox/MultiSelect/HoverCard/NavMenu panel/interest-opened Popover close; refused controlled re-shows. dev-263 implementing + review nits.
2026-12-05 #190 standalone repro done (memo/developer/repro-190/, 195dd6ef): crashes Chrome 159.0.8143.0-160.0.8169.0, incl. 159 Beta 8154.33 (Stable 2026-12-08); fixed 160.0.8170.0 (not merged to 159). Playwright 1.66 (Chromium 160.0.8195.7) ok -> unpin then. crbug report = human task (draft in README; ask for 159 merge).
2026-12-05 #190: user — no library workaround; upstream report + wait for Chrome 160 stable; unpin playwright at 1.66.
2026-12-05 0.1.0-beta.11 RELEASED (latest=beta=beta.11): #263 step-out criterion, #260/#261/#262 docs, deps. Open: #269 (nit), #268 (jsdom :user-invalid), #190 (wait Chrome 160 / PW 1.66), #162, #178.
2026-12-05 #268 docs-only done (Field 'Testing in jsdom' section + stub, repro memo/developer/repro-268/; 20de8261..3e790dad). Upstream jsdom report = human task (draft in README; no existing upstream issue). Issue kept open for that.
2026-12-05 #268 upstream filed by user: https://github.com/jsdom/jsdom/issues/4484. Keep #268 open to track; remove docs stub once fixed. Note: user trims drafts so they don't read as AI text; keep future upstream drafts short.

## Wave: #269 + refactoring #270 (2026-12-05)
- User: work on #269, then another refactoring session.
- dev-269 on dev/269 (keep interest flag across refused close; Chromium browser test).
- #270 filed (refactor plan as #157). Read-only audits running: architect → memo/architect/refactor-audit-2.md, reviewer → memo/reviewer/refactor-audit-2.md. Then ranked A/B/C list to user.
- Architect audit done (c3ff649a): A1–A9, B1 (details.event cause), B2 (possible double report; test first), spec debt (nested-popups.md part file, conventions split, direction-locale). A1/A3/A4 wait for #269. Waiting on reviewer audit before presenting.
- MERGED dev/269 aaa8ff84 (#269 closed; review MERGE). Review found real bug → #271 (inline Popup ref + re-render → lost interest ignored). dev-269 on dev/271: #271 + L1 stale flag + L2 HoverCard record + nits. Refactor A1/A3/A4 wait for #271 (same files).
- dev/271 pushed (5df00f40; #271 fixed, L2 + nits, L1 documented as undetectable); rev-269 reviewing. Branch CI failed only on a flaky jsdom popover focus test, which has also failed on master 3x since #263 → #272 filed, dev-272 on dev/272 (root cause, no retries). Failed CI job rerun.
- #271 review: code OK; S1 CHANGELOG misattribution → fix pre-merge. New: #273 (Chromium upstream, human task: removing interestfor while interested kills interest), #274 (HoverCard.Trigger ref cleanup removes interestfor; same class as #271). dev-269 continues on dev/271 with S1 + #274 + nit.
- MERGED dev/272 2cdc1697 (#272 closed): jsdom 31 focus fixup (Dependabot #266) raced shims' queued events; Popover test deterministic; Dialog real race fixed (focusWasInside at beforetoggle, dialog.md 6.2 amended). Follow-ups dev-272 on dev/272b (step-out clear row, Popover companion row, 6.2 nits, optional stress switch). dev/271 CI green (b22528a2), awaiting rev-269 re-review.
- dev/271 re-review: MERGE after R1 wording (same-value write ends interest silently but re-hover works; only remove+re-add is permanent) + R2 (Trigger strips consumer's own interestfor at mount) + nit → dev-269. #273 corrected by comment. #275 filed (Firefox two-step-mount 40-tries flake under load, local only). Design thought (reviewer): keep interestfor while disabled to dodge #273 — not pursued (a11y cost); mention to user.
- MERGED dev/271 a489b37c (#271, #274 closed; CHANGELOG conflict with #272 entry resolved keeping both). dev/272b 60b31db7 pushed by dev-272 (report pending). Next: reviewer refactor audit → ranked list to user.
- Reviewer audit done (1119a00b, memo/reviewer/refactor-audit-2.md): flaky Chromium rows (alert-dialog unrelated updates poll, tabs aria-controls, two-step-mount 40 tries = #275) first; unprotected branches (AO2/3/9/10, LG8, SC8/9/11, FD2/VA1/VA4); suite gaps (HoverCard/MultiSelect in overlay suite, escape-layer suite); combobox.test 28s of 30.5s jsdom. Presenting plan to user.
- USER DECISIONS #270: A plan all; A5 later; B1 yes (cause in details.event); nested-popups.md part file only (no conventions split, no direction-locale). dev-270-flakes on dev/270-flakes (step 1). Next: safety-net tests (step 2).
- dev/270-tests 262dcb9b CI green (tests only; kills documented). Found bugs: #276 (NavigationMenu double report on Escape = B2 confirmed), #277 (rejoin flashes closes-when-hidden popup open). LG8 equivalent (remove in A4), SC9 near-equivalent. HoverCard in jsdom overlay suite deferred (needs suite generalisation; HoverCard got exit rows). rev-269 reviewing.
- MERGED dev/270-tests b7297de9 (review MERGE, kills re-verified). dev-270-tests → dev/276-277 (fix #276, #277; T1/T2 nits). dev-270-small → refactor/270-small (A8, A9, combobox.test split, tooltip/hover-card harness). Still: dev/270-flakes, dev/272b report.
- dev/270-flakes 6675e531 CI green: real Dialog/AlertDialog/Drawer bug (re-open before library close's event stayed closed; fix in handleClose), tabs/#245(#275)/escape-last/latest-intent/#256/HoverCard pointer-leak test fixes, one loosened Chromium order assertion (close-watcher-group). rev-269 reviewing.
- MERGED dev/270-flakes ebc54eda (#275 closed). Release note: Dialog/AlertDialog/Drawer re-open right after a library close (before close event) stayed closed with transition — fixed. rev-269 next: dev/276-277.
- MERGED dev/276-277 8e86a59a (#276, #277 closed; CHANGELOG conflict resolved keeping both). Overlay refactor series started: dev-270-tests does A2→A1(+B1)→A3→A4(+LG8 removal, afterShow check)→A6, one branch each, review between. arch-270-nested on docs/270-nested-popups (design/nested-popups.md). Avatar WebKit flake: reviewer suspects blob image loading before commit; file issue if it recurs.
- MERGED docs/270-nested-popups 98accf4d (ff): design/nested-popups.md (sections 1–9), check-design-refs verifies its citations. Arch follow-up docs/270-nested-popups-2: submenu cascade contradiction (code = section 5 wins), stepped-out end, 3.9.16 numbering. CLAUDE.md doesn't list nested-popups.md: ask user. refactor/270-small in review (rev-269).
- MERGED refactor/270-small (A8, A9, combobox.test split, interest-helpers). Nit left: two JSDoc bullet continuations (report-dropped.ts, types.ts) — fold into a later branch.
- MERGED docs/270-nested-popups-2 8afdcca9 (ff): submenu cascade exception stated, stepped-out end unified, 3.9.16.1–.7 numbered. Spec part of #270 done (CLAUDE.md line pending user OK).
- MERGED refactor/270-small-2 (menu/popover test split, JSDoc nit). jsdom wall ~32s, now work-bound (16 workers); further gains need fewer shared-suite copies, not splits. dev-270-small next: A7 after A1 lands.
- MERGED refactor/270-a2 46cdb61a (registry; review MERGE; rebased version identical by range-diff). Survivor mutation closeNested fallback stepOut → row requested in a1.
- refactor/270-a1 0780965a CI green (LG13 row + fact-hide.ts + B1). rev-269 reviewing. PO decision: submenus closed by platform cascade keep ToggleEvent (= browser hide, fits B1 rule); doc it. dev-270-tests on a3 from a1.
- MERGED refactor/270-a1 eb9ff80d (LG13 row, fact-hide.ts, B1 + R1 docs). BREAKING-ish release note: Menu/Menubar details.event = cause. a3 (a913e630) pushed on top; send to review once dev reports.
- STALL 17:40–23:25 JST: a3 (a913e630, CI green) and dev/272b (60b31db7, CI green) were pushed but their reports were refused by the harness ("one report per result"); I waited instead of checking. Resumed: rev-269 → a3, new rev-272b → dev/272b, dev-270-tests → a4 from a3.
- LESSON: when a notification says a report was refused / not delivered, immediately check `git log origin/<branch>` + `gh run list --branch` and act on the branch state. Never idle on an undelivered report.
- MERGED dev/272b 13819829 (review MERGE; popover rows re-applied to popover-focus.test.tsx after split; gates pass incl. FUNSTACK_FOCUS_FIXUP=microtask). #272 thread done.
- MERGED refactor/270-a3 (4e27311b); review MERGE. Nits to fold into a4/a6: rename closesWhenHidden case field in two browser tests; optional layerCloses simplification. a4 in review (rev-272b); dev on a6.
- a6 review MERGE after rebase (drop duplicate a3) + CHANGELOG sentence (listeners exist in mount commit → beforetoggle heard). Asked dev. Waiting a4 review (rev-272b). LESSON: agents must use private scratchpad subdirs (rev-269's mutation script got overwritten).
- MERGED refactor/270-a7 0e1c2bb5 (listbox core; review MERGE, API identical). Remaining: a4 (rev-272b rerun), a6 rebase+CHANGELOG (dev).
- HOST REBOOT (2026-12-06): all agents terminated. State: master 776ec1af (a1, a2, a3, a7, small, small-2, nested-popups merged). a4 review was lost (no memo) → new reviewer rev-a4 on commit 92fcd38b (= ab65bd77). refactor/270-a6 e6dca383 (a4+a6, CI green, a6 reviewed MERGE) waits for a4 verdict; base 77a0fed1, merge onto master after.
- Housekeeping later: 84 git worktrees (55 under .claude/worktrees) + many merged remote branches.
- CLEANUP (user OK): removed 83 worktrees (all clean, content on master; 4 locked ones from dead agents unlocked first). Deleted 185+ local and 172 remote branches whose changes are all on master. Rescued 29 reviewer memos that only lived on review/* branches (2 commits on master). Kept: design/206b (superseded #206 options paper, local+remote), fix/149-accordion-close (abandoned, local only), refactor/270-a4 + a6 (pending merge), rev-a4's scratch worktree.
- Going forward: after merging a branch, delete it (remote + local) and remove its worktree; reviewer memos must land on master.
- STALL 2 (12:00–14:40 JST 12-06): rev-a4's mutation batch finished 11:58 but its completion notice was lost; I trusted its 'waiting' idle message. LESSON: for an agent 'waiting on a run', check its output dir mtime myself within ~30 min, and nudge.
- MERGED refactor/270-a6 24900c16 (A4+A6; rev-a4 MERGE). #270 CLOSED. Follow-ups: #278 (G1/G2 step-out test gaps + D1 nit), #279 (deferred A5). Branches deleted. Next: master CI, then propose beta.12 to user.
2026-12-06 0.1.0-beta.12 RELEASED (latest=beta=beta.12; publish+deploy green). Notes: memo/product-owner/notes-beta12.md. Dogfood run 10 started (user request): Vite SPA + FUNSTACK Router 'Helpdesk', focus close reasons (B1), interestfor + inline refs, Combobox/MultiSelect, Dialog reopen. scratchpad/dogfood10/app. Watchdog: check FRICTION.md mtime periodically.
2026-12-06 Dogfood run 10 DONE (dogfood-10-friction.md): Helpdesk on beta.12, Vite + FUNSTACK Router. Close reasons (70 cases) match docs in Chromium+Firefox dev/prod; axe 0; console 0. Verdict: internal yes, customer-facing after one more beta. Filed #280 (bug: Combobox create-new text wiped), #281 (right-click Popover/NavMenu engine divergence, decision), #282 (observe-only request callback, decision), #283 (interest Popover id DX), #284 (dev warn display on closed popup), #285 (docs batch).
2026-12-06 User decisions: #281 close everywhere, #282 design it (architect, approval before impl), #283 Popover.Trigger experimental_interestFor. dev-280 working on #280.
2026-12-06 MERGED dev/282 055a3f00 (#282 onOpenChangeRequest, closed). #285 docs merged d8b37f45 (closed). Filed #286 #287 #288 #289 #290. In review: #281 #283 #286; #280 fixing (user: empty field on unknown new value); #287 queued.
2026-12-06 MERGED dev/286 (#286 closed, follow-up #291), dev/282b (#282 follow-ups), dev/283 6ecc25da (#283 closed). dev-281 rebasing for R1/R2 (interest source, interestfor invokers). dev/280 applying user R1 decision (empty field); dev/287 done, (a) document multiple lag; both to review.
2026-12-06 MERGED dev/281 8dfc396a (#281 closed; follow-up #292), dev/287+280 16aec25e (#280 #287 closed). All dogfood-10 work merged except #284 (dev warn display), #288 (non-overlay request handlers), #289 #290 #291 #292 follow-ups. dev-280 on dev/287b small follow-ups. Next: master CI, propose beta.13.
2026-12-06 #288 decisions: minimal entry, scope-only identity. arch-282 writing rules on docs/288. beta.13 release in progress (bump e64eb60d).
2026-12-06 0.1.0-beta.13 RELEASED (latest=beta=beta.13; publish+deploy green). Notes: memo/product-owner/notes-beta13.md. dev-282 implementing #288 v1 on docs/288.
2026-12-06 MERGED dev/288 6ea42968 (#288 EventLogProvider v1, closed). Open: user to confirm 16.5 limits before later phases. Remaining small: #284 #289 #290 #291 #292.
2026-12-06 User: event-log root rule (entries belong to the component); keep room for a future pure-trigger kind -> #293. Releasing 0.1.0-beta.14 (event log) from a767c96d.
2026-12-06 0.1.0-beta.14 RELEASED (latest=beta=beta.14; publish+deploy green). Open: #284 #289 #290 #291 #292 #293 (event log later phases).
2026-12-07 User: defer #293; do small issues then dogfood run 11. Cleaned old worktrees/branches (kept wip-281-on-283 local branch). Spawned dev-284, dev-289, dev-290, dev-291 (#291+#292; PO decision: Dialog lightDismiss right-click -> extend #281 if Firefox/WebKit close natively, else document).
2026-12-07 MERGED dev/290 (#290 closed; PO-reviewed, docs-only). rev-289 reviewing dev/289 (Tooltip #273 repro, tests+docs only).
2026-12-07 MERGED dev/289 (#289 closed; Tooltip also hits #273; workaround design -> #294 for Tooltip+HoverCard, also HoverCard wording).
2026-12-07 MERGED dev/284 (#284 closed; rev-284 MERGE; minor: paused finite animation never reports, dead event.target guard). Filed #295 (Chromium nested Popover fact lost on Dialog light dismiss). rev-291 reviewing dev/291 (#291 #292 + Dialog right/middle-click close).
2026-12-07 MERGED dev/291 (#291 #292 closed; Dialog right/middle-click close in all engines). All small issues done. Next: master CI, then dogfood run 11.
2026-12-07 Dogfood run 11 started: 'Booker' on FUNSTACK Static (RSC/SSR) + Router, tarball of master 04639d47 (beta.14 + #284 #289-#292). Focus: EventLogProvider analytics, Dialog nested-popup dismissal (right/middle click), self-written popup CSS (dev error #284), InterestTrigger, hydration, broad component coverage. Brief: scratchpad/dogfood11-brief.md. Watchdog: check FRICTION.md mtime. Filed #294 #295 this session.
2026-12-07 Dogfood run 11 DONE (dogfood-11-friction.md, F1-F16): Booker on FUNSTACK Static SSR. Verdict: internal yes; public blocked by F4 only. Filed #296 (Combobox Tab bug -> dev-291), #297 (docs batch -> tw-297, F6 waits), #298 (dev msg dedupe etc -> dev-284), #299 (decision: JS-free overlays logging + submenu identity), #300 (decision: TextField reject erases draft). Commented #295 (engine order of facts).
2026-12-07 MERGED docs/297 (F6 part waits on #299). Filed #301 (human: FUNSTACK Static exclude). Waiting user on #299 #300; dev-291 on #296, dev-284 on #298.
2026-12-07 MERGED dev/298 (#298 closed). Remaining: #296 (dev-291), decisions #299 #300 (user).
2026-12-07 MERGED dev/296 (#296 closed; breaking: tabIndex owned on Combobox/MultiSelect List+Popup). dev-291 on dev/296b (rev-296 L1-L5; PO: L1 record native-listener exception in conventions 1.5). Filed #302 (WebKit MultiSelect Shift+Tab). Waiting user: #299 #300.
2026-12-07 MERGED dev/296b (rev-296 L1-L5; conventions 1.5 focus-leave exception). All run-11 work merged except decisions #299 #300 (user) and #297 F6 (waits #299b).
2026-12-07 MERGED dev/296b (rev-296 L1-L5; conventions 1.5 focus-leave exception). All run-11 work merged except decisions #299 #300 (user) and #297 F6 (waits #299b).
2026-12-07 User: #299 agreed (a JS-free facts after hydration, b docs-only) -> arch-299 rules+plan. #300: user finds revert unnatural; arch-300 sketching option B (keepDraft signal). beta.15 not yet asked/answered.
2026-12-07 MERGED docs/299 575548ed (rules: JS-free facts after hydration incl. platform open fact; submenu docs). dev-284 implementing #299. arch-300 writing rules on docs/300 (Q2 message open with user; PO leans keepDraft(message)->Field.Error). beta.15: asked user for explicit yes.
2026-12-07 User: #300 Q2 = option B (keepDraft(message) -> Field.Error + app toast; no ariaNotify) -> arch-300 finalising docs/300. beta.15 approved: bump 442980d5, background script waits CI then releases. dev-284 fixing rev-299 FIX FIRST (boundary hide).
2026-12-07 MERGED docs/300 b39a315d (keepDraft(message) -> Field.Error rules). dev-291 implementing #300.
2026-12-07 0.1.0-beta.15 RELEASED (latest=beta=beta.15; publish+deploy green). In progress: #299 fix (dev-284), #300 impl (dev-291).
2026-12-07 MERGED dev/299 (#299 #297 closed). dev-291 on #300.
2026-12-07 MERGED dev/300 (#300 closed). Since beta.15: #299 (JS-free event log facts), #300 (keepDraft). Nothing running.
2026-12-08 res-upstream: #295 = spec-allowed interop (draft comment for whatwg/html#9046 in upstream/295.md, human) + library bug (report from toggle only); #302 = WebKit 316027 already fixed upstream, nothing to report; #294 none.
2026-12-08 User: #295 option 1 -> arch-295 (rules+plan). beta.16 after #295.
2026-12-08 User: #295 non-button Trigger = plain dismiss (least special handling); filed #303. MERGED docs/295 195d6ace. dev-284 implementing #295. beta.16 after.
2026-12-08 MERGED docs/295b 7e284921 (3.9.4 late adoption amended, click-after-light-dismiss rule, Popup-local forced commit + row). rev-295 reviewing dev/295; dev-284 adding row.
2026-12-08 MERGED dev/295 (#295 closed). Filed #304 (R1 Chromium InvalidStateError, contrived); #303 comment (R2 Dialog close lost w/ keepMounted, Firefox). Next: beta.16 (user approved after #295).
2026-12-08 0.1.0-beta.16 RELEASED (latest=beta=beta.16; publish+deploy green). Open: #294 (decision), #303 (+R2), #304, #302 (cite WebKit 316027), #293 (deferred), #278 #279, human: #301 #295-upstream comment draft, #273.
2026-12-08 #294 closed not planned (user: keep documented, wait for Chromium); wording commit b443d15c.
2026-12-08 #303/#304 upstream research (d76850cf): neither is a browser flaw; both ours. Comments posted on both issues. Optional low-priority drafts in memo (crbug silent-return quirk, Playwright Firefox key microtask timing).
2026-12-08 #303 design 5a289afa (fact stays at close; close listener outlives detach/unmount; dialog-popup.tsx only). Q1 kept default (no sync fact), Q2 -> #305 filed, Q3 left. dev-303 and dev-304 running in parallel (dialog vs internal/overlay).
2026-12-09 #303 merged (83722a5a), closed; #306 filed (right/middle click outside both, pre-existing).
2026-12-09 #304 merged (764fb8f3), closed; #307 filed (nested variant). Next: report to user; candidates #305, #306, #307, beta.17.
2026-12-09 User: work on the issues before beta.17. Started dev-305 (returnValue reset), dev-306 (lightDismiss dialogs join outside-press registry), arch-307 (design; may recommend not fixing).
2026-12-09 #306 merged (4a1ac99d+), closed. Remaining behaviour change: dialog outside-press listeners at document (middle capture), stopPropagation no longer keeps dialog open.
2026-12-09 #307 design e9110a08 (widened: tryShowPopover + retry a task later); retitled; dev-307 started. #308 filed (Popover stuck after a dialog shown inside its hide); arch-307 planning it. Kept onOpenChange(false) inside the hide (#295).
2026-12-09 #305 merged, closed (burst case accepted limitation).
2026-12-09 #308 plan 88578016; user: keep part B. Implement after #307 (dev-307). #307 in review (rev-307), CI 48298146038.
2026-12-09 #307 merged (16f328b8), closed. dev-307 started #308 (A+B).
2026-12-10 #308 stalled ~23h: dev/308 86a21eb3 pushed, CI 48321557099 failed WebKit only (refused dismissal + Dialog mounted open row); previous developer unreachable. Spawned dev-308 to take over from the worktree.
2026-12-10 dev/308 CI green all engines (48568798687). WebKit failure = WebKit bug (dialog show hides popovers w/o events) -> #311 filed (upstream report human task; workaround needs architect decision). rev-308 reviewing.
2026-12-12 #308 stalled again ~35h (dev-308 unreachable, review fixes uncommitted). Spawned dev-308b with foreground-only rule; added the rule to agent definitions.
2026-12-12 #308 merged (3ea2c5c2), closed. Master since beta.16: #294 docs, #303-#308. Ask user about beta.17.
2026-12-12 0.1.0-beta.17 RELEASED (latest=beta=beta.17; publish+deploy green). Contains #303-#308, #294 docs.
2026-12-12 Chromium reports reworked: 12 reports in memo/product-owner/chromium-reports (README). File: #273, #312-#315. Closed fixed-upstream #190, #92, #52. #316 Playwright 1.66 bump. Comments on #34, #44, #51, #58, #70.
2026-12-12 #316 merged (18ccea94), closed: Playwright 1.66 (Cr160/Fx162), dropped #52 Select reset workaround and #92 inset:auto branch, Dependabot ignore removed. #178 closed (re-probed, no code change; Cr160 maps rich card to role tooltip + aria-expanded). Unreleased on master.
2026-12-12 #302 merged (8ef8a064), closed: WebKit focus-nav bug (Shift+Tab after pressing a button's text), documented, no workaround (hidden-span workaround rejected, like #294). WebKit report human task #317 (repro memo/developer/issue-302-repro.html). #311 design+impl on dev/311, review no blockers; nits being fixed by dev-311.
2026-12-12 #311 merged (928252a0), closed: dialog pre-hides popover parts (not engine-gated; behaviour change: onOpenChange(false) before dialog opens, focus return to part Trigger). Review nits fixed. Master since beta.17: #316, #178, #302, #311. Ask user about beta.18.
2026-12-12 0.1.0-beta.18 RELEASED (latest=beta=beta.18; publish+deploy green; registry took ~5 min to show it). Contains #311, #302 (doc), #316/#52/#92. Human upstream reports pending: Chromium #273 #312-#315, WebKit #317 #318. Next candidate: #162 plan.
2026-12-12 #162 closed: all P1/P2 sub-issues were already done (#163-#172). Asked user about P3 direction.
2026-12-12 #319 collection base: research 0ba6047d, scope 1ef79a02; user approved all 5 recommendations. arch-319 writing base + Listbox design.
2026-12-13 #319 design decisions approved (no clear on re-pick, arrows reach disabled, pick order, TagGroup v1 plain list). CLAUDE.md now lists collection.md and nested-popups.md (user OK). Next: dev-319 base + Listbox.
2026-12-13 #319 step 1 merged (4fba2029): Listbox + collection base. 2 review rounds (SSR busy/empty, O(n^2) focus repair, selective hydration). #319 stays open for step 2 (Combobox/MultiSelect migration), TagGroup, Tree. Unreleased on master.
2026-12-13 0.1.0-beta.19 RELEASED (latest=beta=beta.19; publish+deploy green). Contains Listbox + collection base (#319 step 1). Next: ask user — #319 step 2 + TagGroup design.
2026-12-13 #319 step 2 merged (755e5139) without separate review (pure refactor; suites unchanged; CI 49059555615 green). TagGroup design 7b98bfb8 awaiting user's 4 answers.
2026-12-13 TagGroup merged (67c53155); also #268 closed (jsdom 31.2.0, ffc5ba6d); pointer-capture under jsdom 31.1 checked, no consumer impact. Unreleased since beta.19: step 2 refactor, jsdom, TagGroup. Next: Tree design.
2026-12-15 #319: Tree Q1-4 decided; Q5 = option B selectionMode (rename Combobox/Listbox multiple; deprecated alias). arch-319 amending rules; then rename dev step; then Tree impl.
2026-12-15 selectionMode rename merged (e8308974); multiple = deprecated alias (console.warn advice). Unreleased since beta.19: step 2, jsdom 31.2, TagGroup, selectionMode. Ask user: release beta.20 before Tree.
2026-12-15 0.1.0-beta.20 RELEASED (latest=beta=beta.20). Contains TagGroup, selectionMode (breaking, deprecated alias), step 2 refactor, jsdom 31.2. Next: Tree implementation (dev-tree).
2026-12-15 Tree merged (99da0e1d). #320 filed (context change client-renders dehydrated boundary; Listbox released affected). Unreleased: Tree, Listbox status-marker fix. Next: ask user — #320 design vs Grid vs release beta.21.
2026-12-15 0.1.0-beta.21 RELEASED (Tree). arch-319 designing #320 fix before Grid.
2026-12-16 #320 merged (5abffd89), closed. Unreleased: #320. arch-319 to polish 17.11 post-merge. Next: ask user — release beta.22, then Grid.
2026-12-16 0.1.0-beta.22 RELEASED (#320). arch-319 designing Grid (wave 2 of #319).
2026-12-16 Grid design approved (5 recs). dev-grid implementing on dev/grid; WebKit focus-guard probe first.
2026-12-16 Grid merged (60428e8a); #319 closed (collection plan complete). Next: #321 shared perf (dev), then release beta.23 (ask user).
2026-12-16 #321 merged (0d2f4760), closed. Unreleased: Grid, #321 (breaking inlineStyles). Next: ask user — release beta.23.
2026-12-16 0.1.0-beta.23 RELEASED (Grid, #321 incl. breaking inlineStyles). Collection plan done. Next: ask user what's next (open backlog).
2026-12-25 User approved order #250, #278/#279, plus #267 (filled in). arch-250: #250 severity rule + inventory, #267 API questions (platform reason, Set values; proposals for the user). writer-267: docs prose on dev/267. dev-279: #278 then #279 on dev/279. #250 implementation after the rule and after dev/279 merges.
2026-12-25 #250 closed (shipped in beta.7, audit clean). #267 API: arch recommends keep platform + reword, keep arrays + order rule; WAITING for user.
2026-12-25 #267 API decided by user: keep platform (reworded), keep arrays + order rule. arch-250 landing rules, writer-267 docs. dev/279 done (real bug fixed: never-shown popup lost initial focus; release note), rev-279 reviewing.
2026-12-25 dev/279 merged (07c39260); #278 #279 closed. Unreleased: never-shown popup focus fix. Remaining: writer-267 on dev/267.
2026-12-25 #267 merged (docs rewrite + SKILL.md + prose-style.md, agents point to it), closed. Filed #325 (script-driven opens). Unreleased: never-shown popup focus fix, docs rewrite. Next: ask user - release beta.24.
2026-12-25 0.1.0-beta.24 RELEASED (popup focus fix, docs rewrite). Suggested next: #325.
2026-12-25 User approved #325 investigation + proposal: arch-325.
2026-12-25 #325 proposal ready (7b4a3378); WAITING for user on A (platform) and B (route as request).
2026-12-25 #325 A+B approved. arch-325 landing design; then dev-325 implements (breaking: reason platform for script opens).
2026-12-25 #325 design landed (373b093c); dev-325 implementing on dev/325, then review.
2026-12-25 #325 merged (0c7a4806, reviewed). Unreleased: #325 (BREAKING; full text in memo/developer/issue-325.md). Next: ask user - release beta.25.
2026-12-25 0.1.0-beta.25 RELEASED (#325, breaking). Next: ask user (#293, #234, or a deferred collection feature).
2026-12-27 User approved #293 design (arch-293) and filing an issue in uhyo/funstack-static for #234 if needed.
2026-12-27 FUNSTACK Static: nothing new to file; #234 = uhyo/funstack-static#208, #224/#301 = uhyo/funstack-static#206 (both open). #301 closed as duplicate.
2026-12-27 #293 design proposed (5dcb6eb6); 5 questions WAITING for user; arch-293 closing the allowCustomValue privacy gap.
2026-12-27 #293 approved (all 5). dev-293 implementing on dev/293; review focus: privacy.
2026-12-27 #293 merged (f4586ad3, privacy-reviewed). Unreleased: #293 (more log entries; release note text in memo/developer/issue-293.md). Next: ask user - release beta.26.
2026-12-28 0.1.0-beta.26 RELEASED (#293 event log). Next: ask user (visible-rows rendering, Grid typeahead, #327, or FUNSTACK Static #208/#206).
2026-12-28 User approved dogfood run 12 AND asked: does the library still give good async UX by default, without subtle prop combinations? Started dogfood-12 (npm beta.26, 'Depot', defaults-first method, scratchpad/dogfood12/app: FRICTION.md + DEFAULTS.md) and audit-vision (scratchpad/audit-vision.md). Combine both into one answer + proposals for the user.
2026-12-28 audit-vision DONE (memo/product-owner/audit-vision-2026-12.md): prop count fine, RULES grew; problems = held transitions for controlled/local state, failed saves remove the app, double submit, JS-free mode switch. Proposals P1-P9; hold decisions until dogfood-12 reports.
2026-12-28 dogfood-12 DONE (dogfood-12-friction.md, dogfood-12-defaults.md): 25/51 interactions good by default, 25 tuned, 1 unsolved; all tuning sits at seams between components. Agrees with the audit. #328 filed (Grid Escape), dev-328 fixing. WAITING for user: go-ahead for a 'good by default' programme (architect to design + prototype).
2026-12-28 User approved the 'good by default' round: #329 (umbrella). arch-329 prototyping items 1-3 on proto/329. New feature work paused until then.
2026-12-28 arch-329 first results (329-notes.md, 501704ed): items 1 and 3 good; item 2 option (b) works but idle Suspense content flashes its fallback (sort, views, folder). PO asked for variant (d): transition when idle, urgent when a save is pending; judge all 51 interactions. Then user decisions. dev-328 fixing 2 review regressions + small follow-ups.
2026-12-28 #328 merged (dd485608). Unreleased: #328 (release note: an app's onKeyDown around a Grid now sees Escape before the Grid prevents it). Follow-up filed (portalled field in option).
2026-12-28 #329: user approved (d) + errors + ignore + single overlay callback. arch-329 writing the design; implementation in steps, each reviewed.
2026-12-28 #329: design accepted on master (a2ea57e8), checked by PO. Five steps: errors, double submit, transition-unless-held, single overlay callback, docs+skill rewrite then trial app 13. dev-329-1 on step 1 (dev/329-1). navigation.transition dropped. Design docs grew ~1,100 words; the shortening must come in step 5.
2026-12-29 #329 step 1 merged (6c15187a): ActionErrorProvider; Next control flow rethrown to the boundary by digest prefix; AbortError silent (PO decision, told user). Not released. Step 2 (double submit) started, dev-329-2. For step 5 / trial 13: TanStack notFound, Next dev mode, Dialog bundle +1.4 kB.
2026-12-29 #329 step 2 review: Form.Root dropped submits with changed data. PO decision: ignore only duplicates (same FormData as the newest pending); different data overlaps as before; Form.Submit no aria-disabled. dev-329-2 reworking. React _retryCache bug filed here (human report).
2026-12-29 #329 step 2 merged (1fc67901). Step 3 (transition unless held) started, dev-329-3. For step 4: Dialog.Form runs its action again while an awaited openChangeAction(false) is pending. For step 5: name on every control.
2026-12-29 #329 step 3 built (dev/329-3): overlap 2.7 s -> <0.1 s, Button +0.4 kB, Grid +0.8 kB. Review: no wrong states in 1600 random runs; HIGH: control loses optimistic value when the action itself starts a transition (router navigation) during a save; back to dev-329-3. 7 old-wait rows approved to change.
2026-12-29 #329 step 3 merged (b217c145). Step 4 (single overlay callback) started, dev-329-4, with: Dialog.Form double run on awaited close, Close dead after a refused close during a save, kept request compared with the older patch. Later items to decide in this round: controlled parent that sets state after each save adopts out-of-order answers (natural code, wrong result). Documented limits: Button navigation during a save shows no pending; useOptimistic updater counts twice under overlap.
2026-12-29 #329 step 4 built (dev/329-4), review: 3 must-fix (asks twice under a held answer; URL-owned overlay returns after Escape; double save Close+Escape). PO: reject() on a dismissal = show again now. Filed the router focusReset focus loss here (relates to uhyo/funstack-router#215).
2026-12-29 #329 step 4 merged (8a4c2f46); CI Firefox split in two jobs. Step 5: writer plan accepted (dev/329-5), doing obsolete rules and examples; core pages wait for arch-329's prototypes of the remaining traps (proto/329b): older save wins, state before await, invalid commits, async onOpenChange, old form errors, self-disabling Button focus. User decides after that.
2026-12-29 #329: user approved one action per owner at a time (incl. steps and removals) and no commit for invalid values. arch-329 writing the design; dev-329b-1 on invalid commits, async onOpenChange, self-disabling focused Button, old form errors (dev/329b-1). State set before await stays a rule.
2026-12-29 #329 step 5 part 1 merged (c69fc3ac): obsolete workarounds out of the docs, AppRoot with ActionErrorProvider, 650 fewer lines. Writer waits for the queue. arch-329: design part 1 (f740362e), no exceptions for invalid commits requested; queue design next.
2026-12-29 #329 queue design accepted (858996c5): turns per action prop. dev-queue-1 on step 1 (dev/queue-1). Asked the user: should Form.Root submissions with other data also wait their turn (step 4)?
2026-12-29 #329: dev/329b-1 (invalid commits, async onOpenChange, disabled focus, old form errors; CI green) and dev/queue-1 (turns for values, on top of it; CI green) built, both in review. Merge 329b-1 first. Open with the user: Form.Root turns. PO decision: no flushSync at the settle; known throws give turns at once, 1 s fallback otherwise. Watch: NumberField default step 1 now blocks saving 1.5.
2026-12-29 #329: user approved Form.Root turns (step 4: other data waits, in order, none skipped). dev-queue-1 on steps 2-4 (dev/queue-2). dev/queue-1 green, waits for dev/329b-1 (validate outside a form, late commit timing).
2026-12-29 #329: invalid values + small defaults merged (8f00e449), queue step 1 merged (a0a4892b). Running: dev-queue-1 steps 2-4 (dev/queue-2), dev-329b-1 on lost keyup + #334 (dev/329b-2). Then writer part 2, trial app 13, one beta.
2026-12-29 #334 and the lost keyup fix merged (23073eb0). dev-queue-1 still on queue steps 2-4.
2026-12-29 #329: user decided: a waiting call uses the action from when the user acted, everywhere (wrong-record risk; as useActionState). Quick tag removals need the updater form. dev-queue-1 changing rule 4 on dev/queue-2 and deleting the commit wait and 1 s fallback; then review of steps 2-4.
2026-12-29 #329: queue steps 2-4 merged (ad0551f4). All behaviour of the round is on master. Writer starts part 2 (concept pages, examples, SKILL.md). Then trial app 13, then one beta.
2026-12-29 #329 step 5 merged (d5e4f3df): concept pages 17.3k -> 6k words, SKILL.md 2,000, eight rules in 194 words. Listbox error regression fixed (e87fd4a2). Trial 13 starting: (A) app 12 phase1 code re-judged, (B) a fresh developer with only the new docs. Tarball in scratchpad/trial13.
2026-12-30 trial 13: (A) phase1 code 25 -> 32 good, with the eight rules 34, with useDeferredValue 36 of 51; (B) docs-only new app 22 of 30 good as written. Reports: dogfood-13-*.md. Asked the user: server field errors don't block, error toasts skip the queue, autoHighlight default, useDeferredValue replaces rule 8. Bugs being looked at: dev/329c-1 (stale next sighting), dev/329c-2 (focus return, tooltip over menu, fast Enter).
2026-12-30 dev/329c-2 merged (afb59313): focus return to a disabled Trigger, no tooltip/hover card over the Trigger's open popup, held Enter in a tag Combobox. The stale next was real (React drops an optimistic value during a reload render, #336): usePatches on dev/329c-1, in review. Waiting for the user on the four pre-beta changes.
2026-12-30 dev/329c-1 merged (4e134ba5): optimistic values, steps and pending hold until the action's own write commits; Firefox Slider commit fix. beta.26 has the stale value bug: worth a release soon. Still waiting for the user on the four pre-beta changes.
2026-12-30 user approved all four pre-beta changes. dev/329d-1 (dev-queue-1): server field errors released by any edit, error toasts skip the limit. dev/329d-2 (dev-329b-1): Combobox autoHighlight by default. dev/329d-3 (writer-329-5): rule 8 -> useDeferredValue if it covers the old rule, trial 13 doc gaps incl. chat form. Then: reviews, merge, ask the user about releasing beta.27.
2026-12-30 rule 8: useDeferredValue does not cover a refresh that clears a cache entry of the same query; user approved the combined rule (useDeferredValue for loading, startTransition for clearing a cache). Writer applies it on dev/329d-3 if the second sentence passes its test.
2026-12-30 dev/329d-1 merged (61aad58a): any edit releases server field errors; error and high-priority toasts have limit places of their own. dev/329d-2 (Combobox) reviewed, must-fixes in progress. Waiting for the user: (1) refresh wording of rule 8 (number in the query, do not clear the cache; the startTransition sentence failed its test), (2) autoHighlight off by default for single mode with allowCustomValue.
2026-12-30 dev/329d-2 merged (ba64752b): Combobox autoHighlight by default for typed text. One local jsdom failure of the random TagGroup model ('records') while merging: message not kept, passed in 7 reruns and in a second full run; under CPU load the model needs over a minute, so probably the 60 s timeout (now 240 s for it). If it fails again, read the seed. Still waiting for the user: rule 8 refresh wording; autoHighlight off by default for single mode with allowCustomValue. Human checks to list: IME, autofill, touch, screen reader for Combobox.
2026-12-30 user approved both: rule 8 = useDeferredValue + number in the query, do not clear the cache (writer, dev/329d-3); autoHighlight off by default for single mode with allowCustomValue (dev-329b-1, dev/329d-4). Then merge 329d-4, 329d-3, write notes-beta27.md, ask the user about the release.
2026-12-30 dev/329d-3, -4, -5 merged (255411f6; CI on po/beta27 green on all engines). All pre-beta work is on master. #337 filed (tag picker with autoHighlight={false}, early Enter dropped). dev-329b-1 still adds one test row on dev/329d-4. Release check: clinic app tests against the final tarball (scratchpad/trial13/final). Then ask the user about beta.27; notes in notes-beta27.md.
2026-12-31 final check with the clinic app on the release candidate: no regressions, none of the 22 good ones worse, 110/110 with the workarounds removed (dogfood-13-b-final.md). Message box recipe needs two fixes first (writer, dev/329d-6). Filed the Chromium Tab case in a drawer. Asked the user for the OK to release beta.27.
2026-12-31 dev/329d-6 merged (2e8d3fb7): message box recipe. #338, #339 filed for after the beta. READY to release beta.27 on the user's OK (not given yet).
2026-12-31 RELEASED 0.1.0-beta.27 (a5b23670) on the user's OK. npm latest+beta = beta.27, docs live, redirect of /concepts/suspense works on Cloudflare. #329: remaining Later items stay open; next: decide on onOpenChange (deprecate?), #333, #335, #337, #338, #339; then feature work again.
2026-12-31 after beta.27, small bugs: dev/337 (dev-329b-1: #337, #338), dev/335 (dev-queue-1: #335, #339), dev/333 (dev-329-4: investigation of #333, no default built before the user/PO decides).
2026-12-31 #333: cause confirmed in all engines; the pointer-events rule we document is harmful (click goes to what is behind). Proposal: skipTransition() at a press inside an open popup; asked the user whether an app's own transition may be cut too. dev-329-4 corrects docs/conventions on dev/333 meanwhile. dev/337 in review (rev-337); dev/335 being extended to all single values.
2026-12-31 user approved #333: a press inside an open popup ends any running view transition, the app's too. dev-329-4 builds it on dev/333.
2026-12-31 dev/335 extended to all single values (3e6d383b), in review (rev-329c-1). dev/333: narrower view-transition rule replaces the documented one, then the default.
2026-12-31 dev/337 merged (#337, #338, #340 closed). Release Firefox has #338 too. In review: dev/335 (rev-329c-1), dev/333 (rev-333).
2026-12-31 dev/335 merged (#335, #339 closed): failed changes undone at once in every single value, undo rendered in a microtask (a press right after a failure saved the refused value in 8 set controls, beta.27 has it). Rare leftovers filed. dev/333 (6e4a138d) still has the Drawer swipe case to do, then a re-check by rev-333.
2026-12-31 dev/333 merged (#333 closed). All five small bugs fixed. Draft notes-beta28.md; ask the user for the OK to release beta.28 (not given yet). Then: text lost when a Tabs panel unmounts; Menu open for a whole save.
2026-12-31 RELEASED 0.1.0-beta.28 (e52ce2cd) on the user's OK. First gh release create got HTTP 500 after making the tag; repeated with --verify-tag. npm latest+beta = beta.28, docs live, install checked. Next: design of the two gaps (arch-329): text lost when a Tabs panel unmounts, Menu open for a whole save. Then onOpenChange.
2026-12-31 user approved both gaps: Tabs keep visited panels in <Activity> (the user wants Activity explicitly), submit selects the tab of an invalid hidden control; Menu closes at the activation, pending on the Trigger, guard on the Root. arch-329 writes the designs on dev/gaps; then two developers.
2026-12-31 designs on dev/gaps (tabs.md 5.1-5.6, menu.md 2.3). Tabs: hidden panels are dropped when the surrounding form resets (else the hidden Slider/Select posted the previous record's value). Building: dev/menu-close (dev-329-2), dev/tabs-activity (dev-329b-1).
2026-12-31 React does not reveal an <Activity> while a transition of a component inside it is pending. Menu keeps its content rendered instead (confirmed). Tabs keep <Activity>: save in A, go to B, come back works at once; only an action that STARTS while the panel is hidden holds the return (library actions get a fix, tabs.md 5.7; app's own remain). arch-329 checks whether a tab switch with valueChangeAction hangs during a library save (must not since #329 step 3).
2026-12-31 late write of an uncontrolled value after an async action waited for unrelated saves (beta.28 too): decided to apply the step 3 rule there (dev-queue-1, dev/late-write). In progress: dev/menu-close, dev/tabs-activity, dev/late-write.
2026-12-31 dev/menu-close (73ff832a) in review (rev-329-2), dev/late-write (701d9bdc) in review (rev-329c-1), dev/tabs-activity still being built. WebKit flakes seen once on dev/menu-close: a Grid row reorder row and a React-only event-path row (run 52909433325, attempt 1).
2026-12-31 #344 filed (React: a hidden Activity is not revealed during a pending transition inside). Its first version linked two React threads, which left cross-references on them (react issue 28923 and PR 29670, by the user's account); my instruction to link reports caused it. Asked the user: leave, or delete #344 and refile. RULE for all agents: never write another repo's issue as a link or owner/repo#number in this public repo (issues, comments, commits); plain numbers in backticks.
2026-12-31 dev/menu-close review: two serious findings (context menu shows row A's value on row B; a held Enter runs the first item), back with dev-329-2. dev/tabs-activity built (2745f9a1, CI green): dev-329b-1 now adds the re-check of hidden Fields (decided) and looks for a way around #331 (uncaught TypeError when the Tabs unmount during a save in a hidden panel). dev-queue-1: dev/own-pending (data-pending ends with the control's own work), on top of dev/late-write (357abaaf, in review).
2026-12-31 dev/own-pending built (52de33de, CI green): measured on beta.28, a new controlled tab panel is dimmed 1.4 s by an unrelated save; now never. Forms keep the old behaviour, own issue filed, design after this release. #343 closed as duplicate of #344. dev/menu-close 083f527a does not have the review fixes yet.
2026-12-31 MERGED dev/late-write 37f089fd (#342; jsdom 15391, CI green on the branch). Finding 'new panel dimmed' is solved by dev/own-pending, now in review: release both together. Filed #345 (forms still wait), #346 (Dialog type map, extra view transition); note in #341.
2026-12-31 trial merge of dev/own-pending (d91a9111) + dev/tabs-activity (53b9c15e): conflicts in use-own-transition.ts (keep own-pending's body, add holdReveal() after startOwn) and CHANGELOG; Tabs and action browser files pass in Chromium and Firefox (408), incl. tabs/pending-panel. Merge order: own-pending first; repeat the check on the final tabs merge (arch-329's warning on tabs.md 5.7 rule 1).
2026-12-31 dev/menu-close 2522aad7: both serious findings fixed, CI green, second look by rev-329-2. dev/tabs-activity 53b9c15e in review (rev-329d-2), #331 with dev-329b-1. dev/own-pending d91a9111 in review (rev-329c-1), merges first. #347 or so filed: held keys in the remaining places.
2026-12-31 dev/tabs-activity review (53b9c15e): NOT mergeable yet. Hidden content renders last, so a Save can post the previous record's value for seconds on a loaded machine, or miss keepMounted fields; Fields mounted inside a hidden panel are not validated. PO decision: a submission never reads a hidden panel that is behind (arch-329 designs: hold the submission, or bring it up to date); Activity stays. dev-329b-1 on the other findings and #331. Menu 7f422a97 in second review.
2026-12-31 USER: basically yes to (1) the three remaining #331 cases as a documented limit, (2) refresh of the form's hidden panels at a submission (stores); asked what 'pressing Save' means: explained as a submit event of the form around the Tabs. arch-329 writes the reveal into tabs.md 5.9 and measures validation before the submit event. dev/menu-close approved, 3 small additions, then merge.
2026-12-31 dev/own-pending: review says merge after one fix (writeLater, controlled Slider/NumberField), with dev-queue-1; both tabs demo styles checked. Models for #341 kept as memo/product-owner/model-341-*.tsx.txt.
2026-12-31 MERGED dev/menu-close d57396e0 (branch CI green, local jsdom green). Left: dev/own-pending (one fix), dev/tabs-activity (held submission + refresh, then second review). Then ask the user about beta.29.
2026-12-31 MERGED dev/own-pending dadbcf37 (CI 52934161311 green on the combined code, jsdom 15475). Tabs: design/tabs-submit a7a596c1 accepted (held submission, refresh of panels with controls, ConcealedContext, hold at invalid), dev-329b-1 builds it on dev/tabs-activity; then second review, then ask the user about beta.29.
2026-12-31 dev/tabs-activity b0dafa37 (CI green, master merged in, pending-panel rows pass): review findings fixed, held submission built. Still to build: refresh of concealed panels and hold at invalid (design/tabs-submit-2 e9928ec9). Then second review by rev-329d-2.
2026-12-31 dev/tabs-activity 140f2ce2 complete (CI green, master merged in): refresh of concealed panels after the hidden catch-up, blocked attempts held only for a submit click. Second review by rev-329d-2. User told: a save still running in a hidden tab delays Save until it ends (not <0.1 s as said before).
2026-12-31 dev/tabs-activity second review (140f2ce2): two blockers from the held submission (pending disables fields before the data is read; a page with frequent updates starves the Save), and code after requestSubmit() loses the Save. PO: no more patches before arch-329 has measured a simpler way: with a form AROUND the Tabs, hide visited panels with the plain hidden attribute (Activity mode visible), so content stays current and 5.9 goes; Activity hidden elsewhere. User decides (Activity is their wish). dev-329b-1 paused.
2026-12-31 USER DECIDED: when one form surrounds the Tabs, visited panels are hidden with the hidden attribute (active, current); all other Tabs use Activity. Held submission (tabs.md 5.9), refresh and ConcealedContext are dropped (wrong, lost or incomplete Saves). arch-329 rewrites the design, dev-329b-1 builds on dev/tabs-activity (from 809549c0); full review after.
2026-12-31 dev/tabs-activity f6bb7d3a: plain hiding in forms built, hold removed, CI green; full review by rev-329d-2. dev-329b-1: gestures in hidden content (rule 13), refused switch, issue for validate not run again when the parent changes a value (posts a refused value).
2027-01-01 dev/tabs-activity a6ee10e3 (gestures, refused switch in; CI green) in full review. #349 (validate not run again when the app changes a controlled Field.Control value: refused value submitted; on master too): dev-queue-1 on dev/349, wanted in beta.29.
2027-01-01 dev/tabs-activity 132b58f0: full review fine (no code defect in the new rule), one finding left: after a refused Save, an app's checkValidity() while typing switches the tab and the typed text lands in another field; dev-329b-1 fixes it plus docs texts, then merge. dev/349 aabe17e0 (CI green) in review by rev-329c-1 on a trial merge with Tabs; merges second.
2027-01-01 MERGED dev/349 d28f1380 (#349; branch CI green, local jsdom green). Left for beta.29: dev/tabs-activity (typing fix in use-reveal-panel.ts, last check by rev-329d-2). #350: refused field in nested Tabs announced twice.
2027-01-01 Typing fix for Tabs built (397e04c8, tabs.md 5.5 point 1 accepted by arch-329). #352: same flaw in Field without Tabs, in the released version: goes into beta.29, dev-queue-1 on dev/352 (design/field-attempt ab528866), on top of dev/tabs-activity. #351: throwing validate takes the page down, later.
2027-01-01 MERGED dev/tabs-activity ec2c08a8 (branch CI green, local jsdom green). Left for beta.29: dev/352 (five review points, shadow roots). Then ask the user.
2027-01-01 Release notes drafted: notes-beta29.md. The Roadmap page lacks the breaking changes of Tabs and #352: add them after dev/352 is merged. dev/352 b0e31b70: five points in; still to come: decision once per attempt, two small points, last look by rev-329c-1.
2027-01-01 MERGED dev/352 fa81c539 (#352; branch CI green, local jsdom green). Round complete: asking the user about beta.29 (notes-beta29.md ready). Open from the round: #331, #336, #344 (React, for the user), #345 forms' own pending, #346, #347 held keys, #348, #350, #351, #353, #354.
2027-01-01 RELEASED 0.1.0-beta.29 (7ccac85b, user approved). CI, Publish and Deploy Docs green; npm latest and beta = beta.29, fresh install verified (first try got beta.28 for a moment: registry lag); live docs checked. Next: recommendation on onOpenChange, then new features. Cleanup left: worktrees 329, 329b, gaps and the proto/*, design/*, dev/gaps branches (all pushed).
2027-01-01 USER DECIDED: remove onOpenChange now, no deprecation step (nobody uses the library yet). arch-329 designs it (design/remove-on-open-change), dev-queue-1 builds, then review. Trial app on the result before or after the next release.
2027-01-01 USER DECIDED next features: date picker first, based on the TEMPORAL API (user's requirement); research first. Alongside: #345 design and exclusive buttons design (arch-329). Later: file upload, very long lists. Design of #355 handed to dev-queue-1 (8d23ca09); the user was told of the Close wait and the read-only Root.
2027-01-01 USER DECIDED: build #345 (form action may return errors; dev-329b-1, dev/345) and #357 (ExclusiveActions; dev-329-2, dev/357). #355 built (dev/remove-on-open-change 2c7006c8, CI green): in review with rev-329c-1; open with arch-329: Escape during a pending close that then fails must not bring a controlled dialog back (my view). research-356 running (Temporal).
2027-01-01 research-356 DONE: docs/research/date-temporal.md (native Temporal, no polyfill; Safari 27.3 was last). Asked the user: D1/D2 strings and Server Functions, D3 one text input, D5 Gregorian only, D8 single day first; my defaults for D4 prop, D6 no native picker, D7 CI on Node 26. Also asked: may agents skip Playwright's host check to run WebKit locally? (browser-mode.md, October: not permitted; issue-333.md and research-356 did it.) Not to be used until the user answers. #355: building 285d0a3d.
2027-01-01 USER DECIDED #356: all recommendations (see the issue). USER PERMITS skipping Playwright's host check (PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1) to run WebKit on this machine; replaces the October note in browser-mode.md. arch-329 designs Calendar (design/356-dates); dev-329-4 moves CI to Node 26 (dev/node26).
2027-01-01 USER APPROVED: build Calendar as designed (dev-356, branch dev/356; single day, ranges later); CLAUDE.md additions OK (design/dates.md in the list when dev/356 merges; the Node 26/24 note when dev/node26 merges): I make them at those merges. User also allowed 'volta install pnpm@10.30.1' on this machine. In review: #357 (rev-329-2), #355 (rev-329c-1). Building: #345 (dev-329b-1).
2027-01-01 MERGED dev/node26 (Node 26 for CI, publish, docs; Node 24 job; CLAUDE.md note added, approved). #355: last texts + last look at 3d175737, then merge. #357: review passed, dialog-group trap in docs, confirm-dialog deadlock being checked.
2027-01-01 USER APPROVED DateField and DatePicker (five points, see #356). Order: Calendar (dev-356, running), DateField, DatePicker, ranges. #355: reviewer says merge; dev-queue-1 finishes texts and a row (Popover B), then I merge.
2027-01-01 MERGED dev/remove-on-open-change a28166a1 (#355; branch CI green incl. Node 26). Open: 7e2125f5 (design text, a script's showPopover during a pending close) needs a row first. Breaking text for the notes: CHANGELOG entry or Roadmap, not the commit.
2027-01-01 #355 complete (b55d601f, follow-up texts). #345 BUILT: dev/345 51400347, CI green, numbers hold (0.21 s vs 1.5 s); in review with rev-329c-1. #357: dev message + own group for an awaited dialog, then quick look, merge. dev-queue-1 next: #347, #348 (dev/held-keys). dev-356 builds Calendar.
2027-01-01 #357 MERGED (9d69a66d + follow-up). dev/held-keys: review says merge, last round running. #345: crash fixed (4c3ec37a), foreign error = failure requested; USER ASKED about the reset (a success waits for React's commit, 9281b71b). #356 Calendar: built, review fixes running; docs to be read by rev-329d-2. docs/button-hover: dev-329-2.
2027-01-01 USER AGREED #345: a success waits for React's commit before reset/close; errors end early. dev-329b-1 builds it; then rev-329c-1.
2027-01-01 MERGED dev/held-keys (#347, #348). New issues: #358 (Combobox openOnClick in a label), #359 (Grid rollback not animated / row fails under load). Calendar: last round (month rule, failed-load example). #345: reset rule being built.
2027-01-01 MERGED dev/356: Calendar (#356 step 1). CLAUDE.md entry added. Next for dev-356: DateField (design/356-dates: date-field.md), then DatePicker, ranges. Check Cloudflare's dev docs build: date pages need Node 26 there.
2027-01-01 MERGED dev/small-fixes (#350, #351, #353, #358). DateField (dev/356-field a626bf1a): review found wrong days saved (compact ISO, years, min with two-digit years, uncommitted text at requestSubmit also in NumberField, pre-hydration locale); being fixed, NOT needed for beta.30. beta.30 waits only for #345 (4cbadc8e in review).
2027-01-01 MERGED dev/345 (24602647), #345 closed. Earlier the same day: Calendar wording 9608799c, #359 5a8a7ffd. Master CI 13c22054 failed once in Firefox (tabs-form row, a click after typing had no effect), green at the rerun; dev-queue-1 checks the cause. beta.30: notes in notes-beta30.md, Roadmap trimmed to this release; waiting for the user's OK, CI green, and the Firefox answer. New issues #361, #362 (NumberField), #363 (typed text lost at a form's reset).
2027-01-01 User's OK for beta.30 (release when CI is green on the bump commit and the Firefox click is explained).
2027-01-01 RELEASED 0.1.0-beta.30 (16540662). CI green, Publish and Deploy Docs green, npm latest and beta = beta.30, docs live, fresh install verified. npm now processes a publish for about 5 minutes: dist-tags show the old version until then. The Firefox click: the browser loses the press (also on a plain HTML form, 7 of 791), not the library.
2027-01-01 User decisions: #364 (Combobox posts the text with allowCustomValue, refuses a search text, an emptied input clears) and #363 (typed text stays on the page after a success, dialogs still close and reset). arch-329 writes the designs; then dev-329b-1 (#363), dev-329-2 (#364).
Next merges: dev/356-field (DateField; waits for "years below 1000 refused" and a last look), dev/small-fixes-2. Then #362, DatePicker, ranges.
2027-01-01 MERGED dev/356-field (ba066628): DateField. rev-329d-2: merge. In progress: #362 (dev-356, dev/362), #363 (dev-329b-1), #364 (dev-329-2, dev/364-combobox), dev/small-fixes-2 (dev-queue-1). DatePicker next, with a second developer if dev-356 is busy.
2027-01-01 MERGED dev/small-fixes-2 (#361, refused tab after a refused Save and after a server error, Combobox in a <label> lost its value, Firefox tests without form history). #363 in review (dev/363); #364 + #354 (dev-329-2); #362 (dev-356). Follow-up filed: #366. For the user to report if they like: #365.
2027-01-01 MERGED dev/small-fixes-3 (86e63830: #360; #346 closed as a documented limit) and dev/362 (4d8de0a7: #362 NumberField; also TextField, a draft dropped by a blur after a failed save). Open: #363 (three low findings being fixed), #364 + #354 (press rule), DatePicker (dev/356-picker), docs anchors (dev-queue-1), flaky use-turns row = a lost action? (dev-329-4). Ideas: #366, #367.
2027-01-01 MERGED dev/use-turns (88ac051a, the test was at fault) and dev/docs-anchors (ca7f2024; live with the next release). The user lets me update CLAUDE.md freely. #369: rare race in the Form's settle, dev-329b-1 after #363.
2027-01-02 MERGED dev/363 (2e9bbe34): a form keeps what the user typed during the save; dialogs close and reset. Next: #369 (dev-329b-1), #364+#354 (dev-329-2, two findings), DatePicker (dev-356, findings), #371 double click (dev-queue-1). Filed: #370 (act() hang).
2027-01-02 MERGED dev/364-combobox (6f39880a): #364 and #354 (press rule). User agreed to the five points of a range's two inputs (half range = draft; a close keeps the start; Escape restores; no swap of typed dates). #372 (keepMounted dialog reopens late) after #369, dev-329b-1.
2027-01-02 MERGED dev/364-combobox again (81c91ce0): a Combobox without a name doesn't refuse the form for a search (unless required or in a Field); press-rule rows for DateField and Select. Next for dev-329-2: #366 (DateField, NumberField).
2027-01-02 MERGED dev/369 (18c9863f; same tree as 781adf56, CI green). dev/372 (keepMounted overlays reopen at once) built, b8937e4c, review + arch's trial open. dev/double-click (#371) f7214c7f in review (rev-329-2). #373 (toast Close double click): asked the user, recommendation = same guard. Note: CI on work branches needs 'gh workflow run ci.yml --ref <branch>'.
2027-01-02 MERGED dev/372 (27c645d0): keepMounted overlays and Tree.Group show again at once while an action inside is pending; limits in conventions 5.5. Open for beta.31: dev/double-click (#371, approved, texts), #373 (user: yes, same guard), dev/356-picker (press on text closes the popup), dev/366 (formatted number counts as edit). #374 filed (light dismiss on the second press).
2027-01-02 MERGED dev/double-click (d00f7c6c, #371; Firefox's CI tests now in three jobs, they had reached the 10-minute limit) and dev/366 (43459e2f). CI green on both combinations. Open for beta.31: dev/373 (Toast.Action), dev/356-picker (press on text closes the popup). Ranges: two must-fixes and the announcements (arch-329) with dev-356.
2027-01-02 MERGED for beta.31 (20e54fa9, CI green on the whole stack): DatePicker (#356), dev/373 (Toast.Close and Action), dev/375. Open before the release: rev-329d-2's check of a double click on a day (#371 with the picker), the Roadmap page. After it: dev/second-press-overlap (dev-queue-1), Calendar range (dev-356, two must-fixes).
2027-01-02 RELEASED 0.1.0-beta.31 (3cc0cd5f): npm latest and beta, docs live, fresh install verified (the package data is cached for 5 minutes after the dist-tags change, so check the install later than the tags). Next: Calendar range (dev/356-range, approved at a9c4bbb8), then the range field.
2027-01-02 MERGED the Calendar's range (f3a67935, CI green), docs scroll test (a4ffbf6c). Open: dev/second-press-overlap (fix approved, rows flaky in Firefox, dev-queue-1), the range fields on dev/356-range (dev-356). Roadmap 'next release' section: dev-356 starts it.
2027-01-02 MERGED dev/second-press-overlap: the guard starts at the click (spinner labels, nested popovers). Range fields: dev/356-range 201b4699 in review (rev-329d-2; rev-329c-1 for the Field part), three Field changes by arch-329 to come. #376 filed (WebKit flake).
2027-01-02 MERGED the range fields (7863a0e0; code as in 0aaa0d4e, CI green; both reviewers approve). #356 is complete except real-device checks and months side by side (Calendar.Grid offset). #377: a range's server errors before hydration, before 1.0. Next: propose beta.32 (ranges, beta.31's stale server error after a pick, spinner guard).
2027-01-02 PAUSE: the user reboots the host after the release of 0.1.0-beta.32. Release commit 204e1886, CI run 53284390163, notes in notes-beta32.md. If the release isn't logged below: check `gh release view 0.1.0-beta.32`, npm dist-tags, the docs, a fresh install. No agent has work in progress. Next candidates: #378 (months side by side), #380 (hidePopover in an own action), #374, #367, #370, #377 (before 1.0), file upload, very long lists. CHANGELOG conflicts: memo/product-owner/keepboth.py (the scratchpad in /tmp may be gone).
2027-01-02 RELEASED 0.1.0-beta.32 (204e1886): see the check before the pause; npm latest and beta, docs live, fresh install verified. Paused for the user's reboot.
2027-01-02 after the reboot (all earlier agents are gone): user approved trial app 14 + #380 + file upload design. Started trial-14 (booking app, docs only, report dogfood-14-booking.md), arch-381 (#381, design/381-upload), dev-380 (#380, dev/380). Later candidates: #378, very long lists, planning 1.0 (#377, #379).
2027-01-02 #381: USER AGREED to all six FileUpload recommendations. arch-381 finalizes the design (conventions, waiting submission rule), dev-381 builds on dev/381 (worktree funstack-ui-381-dev). Then a fresh reviewer. Revisit Q4 (existing files / defaultValue) after use in a real edit form.
2027-01-02 #381: final design merged (PO asked for: a waiting submission survives an unmount; required judged again after the wait; announce state = after the event everywhere, breaking for announceRemoved of TagGroup/Combobox). dev-381 building.
2027-01-02 trial 14 DONE: 21 of 26 good as written (trial 13: 22 of 30), 5 tuned. Filed #382 (reset of a required date), #383 (controlled value vs kept draft), #384 (two-digit year), #385 (docs). arch-381 designs rules for #382/#383 (design/382-383; then ask the user), writer-385 on dev/385, dev-380 takes #384 after #380.
2027-01-03 merged dev/385 (424dc8a7, #385 docs). USER AGREED to #382 + #383 rules; dev-382 builds them and #386 on dev/382 (from design/382-383; design merges with the code). #380 was real, fixed on dev/380 (4ae55c77, CI green), rev-380 reviews. dev-380 next: #384 (dev/384), #387 (flaky range rows). dev-381 on dev/381 (incl. announceRemoved, breaking). Plan: all in beta.33, ask the user first.
2027-01-03 #387 merged (88a633bd). #384: behaviour stays, docs fix only (silent 1927 is worse than an error). #380: rev-380 found a must-fix (controlled reopen during the action), dev-380 fixes. #381: rev-381-form found 12 faults in the waiting submission -> new model, USER AGREED: held press, the form sends what is on the screen when the uploads end, edits during the wait included (field-form.md 3.6.2, design/381-upload 4b2d67ec). dev-381 rebuilds; rev-381-ui reviews the component. #388 filed (WebKit flake press-hold).
2027-01-03 #381 waiting submission, FINAL (replaces the held press, which would send an empty record with <fieldset disabled={pending}>): USER AGREED to fields/submitter/action of the LAST PRESS + files live at the end; a press during the wait replaces (one record). arch-381 rewrites 3.6.2, rev-381-form reads the draft, dev-381 builds. First: #389 (in beta.32: a double click sends a second, empty submission when the fields are disabled while pending) on design/389 + dev/389. rev-381-ui: 7 findings fixed in 4e83ef10, recheck open. #388 cause known, dev-380 fixes the row after #380 and #384.
