# Accepted harness plan

Plan id: `eb2f56796bf3998a41757510b44178e7c6f184b3b8358bf514b6ec162b745191`

| Kind | Component | Decision | Reason | Reevaluate when |
| --- | --- | --- | --- | --- |
| agent | developer | selected | The accepted substantial software workflow requires this implementation or review role. | — |
| agent | finding-verifier | selected | The accepted substantial software workflow requires this implementation or review role. | — |
| agent | react-build-resolver | selected | The accepted substantial software workflow requires this implementation or review role. | — |
| agent | react-reviewer | selected | The accepted substantial software workflow requires this implementation or review role. | — |
| agent | refuter-correctness | selected | The accepted substantial software workflow requires this implementation or review role. | — |
| agent | refuter-security | selected | The accepted substantial software workflow requires this implementation or review role. | — |
| agent | refuter-tests | selected | The accepted substantial software workflow requires this implementation or review role. | — |
| agent | typescript-reviewer | selected | The accepted substantial software workflow requires this implementation or review role. | — |
| capability | memory | selected | Local bounded project memory supports continuity without an external account. | — |
| guard | gitmoji-guard | deferred | This commit-message guard runs only in Claude Code, which is not among the selected assistants. | Claude Code is selected and a governed software workflow adopts the convention |
| hook | code-hooks | selected | The accepted software workflow needs its deterministic code gates. | — |
| integration | context7 | excluded | External MCP connections require a separate, provider-specific consent flow and are outside this local harness plan. | — |
| route | harness-documents | selected | The accepted profile and plan are persisted under 02-DOCS/wiki/harness/. | — |
| skill | analyze | selected | ASDD chain, used for features at growing scope. Cross-checks spec, plan and tasks before any code. | — |
| skill | asdd | selected | Selected because the accepted work has authentication, external-integrations, payments, persistence complexity. The full feature lane: spec, plan, tasks, build, review, ship. | — |
| skill | automation-strategy | selected | Decides whether a repeated process is worth automating. | — |
| skill | clarify | selected | ASDD chain, used for features at growing scope. Asks the few questions that change what a spec builds. | — |
| skill | connect-tool | selected | Connects an outside tool (an API, a database, a SaaS) when you name one. | — |
| skill | constitution | selected | ASDD chain, used for features at growing scope. Writes the project's non-negotiable rules that ASDD specs are checked against. | — |
| skill | debug | selected | Something broken or a failing test: reproduce the cause first, then fix it. | — |
| skill | decision-challenge | selected | Challenges a risky plan or migration before you commit to it. | — |
| skill | deprecation | selected | Retires an API or feature without breaking whoever uses it. | — |
| skill | design | selected | UI found here (package.json (next, react), src/app/admin/add-active-column/page.tsx, src/app/citas/page.tsx). How web pages and app screens look. | — |
| skill | fable-operator | selected | Careful, checked reasoning for analysis, diagnosis or advice you will act on. | — |
| skill | ftd | selected | The everyday lane: one short feature document per change in 02-DOCS/wiki/ftd/. | — |
| skill | harness | selected | Keeps 01-TOOLS/ and 02-DOCS/ in order when you file or document something. | — |
| skill | idea-refinement | selected | Pressure-tests a rough idea before it becomes a spec. | — |
| skill | implement | selected | ASDD chain, used for features at growing scope. Builds the tasks test-first, with review scaled by `rsc risk`. | — |
| skill | init | selected | Re-runs this setup conversation if you want to change your answers. | — |
| skill | nextjs | selected | Detected Next.js (package.json) in this project: the Next.js stack skill. | — |
| skill | orient | selected | How the assistant talks to you: short answers, analogies if you asked for them. | — |
| skill | parallel | selected | Splits independent tasks across subagents when you ask for several at once. | — |
| skill | plan | selected | ASDD chain, used for features at growing scope. Turns an approved spec into a technical plan. | — |
| skill | react | selected | Detected React (package.json) in this project: the React stack skill. | — |
| skill | review | selected | ASDD chain, used for features at growing scope. Adversarial review of a diff against its spec. | — |
| skill | sdd-init | selected | ASDD chain, used for features at growing scope. Calibrates the ASDD chain to this repo: test and build commands. | — |
| skill | security-audit | selected | Answers «is this secure?»: code, secrets, dependencies, platforms. | — |
| skill | ship | selected | ASDD chain, used for features at growing scope. Lands a verified branch: checks, explainer, merge. | — |
| skill | simplify-code | selected | Makes working code easier to read without changing what it does. | — |
| skill | source-grounded-development | selected | Checks library and framework APIs against their current docs before using them. | — |
| skill | specify | selected | ASDD chain, used for features at growing scope. Turns a fuzzy feature into an approved what/why spec. | — |
| skill | suggest | selected | Notices when a request needs a skill that is not installed, and offers it. | — |
| skill | tasks | selected | ASDD chain, used for features at growing scope. Slices a plan into ordered, checkable tasks. | — |
| skill | tidy | selected | Leaves every repo on its default branch, pushed and pulled, when you ask. | — |
| skill | typescript | selected | Detected TypeScript (tsconfig.json) in this project: the TypeScript stack skill. | — |
| skill | unslop | selected | Rewrites text other people will read (README, PR text, messages) so it sounds human. | — |
| skill | ux | selected | UI found here (package.json (next, react), src/app/admin/add-active-column/page.tsx, src/app/citas/page.tsx). Whether people can use a screen or flow: every state, forms, navigation. | — |
| skill | verify | selected | ASDD chain, used for features at growing scope. The evidence gate before calling work done: tests, build, criteria. | — |
| skill | worktrees | selected | Gives a task its own git worktree when another session uses this folder. | — |
