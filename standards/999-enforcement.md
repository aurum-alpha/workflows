# Enforcement ledger

A rule that nothing enforces can be broken without anyone noticing. This ledger
lists every rule in every Aurum Alpha standard, the mechanism that enforces it,
and the enforcement level that the mechanism reaches today. One table covers all
of the standards, so a reader can find how any rule is enforced in one place.

The charter, [`../README.md`](../README.md), defines the terms in the table and
gives the reasons for them. The enforcement levels are **gated**, **audit only**
and **review only**, and a row whose clauses hold different levels is **mixed**.
The kinds are **requirement**, **convention** and **trade-off**.

**A proposed gate is a commitment.** A rule that starts as review only names
the mechanism that will enforce it. A later change adds the mechanism and
updates the row. When a rule resists automation, its row states that, and the
rule stays review only.

This ledger states what a mechanism *can* enforce. It does not state which
repositories have adopted the mechanism. Each repository tracks its adoption in
its own issue tracker.

## CI standard

Rules from [`010-ci.md`](010-ci.md). `tools/check-ci-conformance` runs two ways
from one source: `--repo-root` inside a repo's own CI via
`job-ci-conformance.yml`, and `--portfolio` for sweeps. An audit and a gate that
can disagree eventually will.

| # | Principle | Kind | Enforced by | Status |
|---|---|---|---|---|
| 1 | One source of truth per pin | convention | `check-dependency-versions` reading a Dockerfile, a workflow or a compose file that restates a version a pin file holds (proposed) | **review only** |
| 2 | Local = CI | convention | `check-package-scripts` (TS); Go and PHP unchecked | mixed⁶ |
| 3 | Fail closed | requirement | `check-ci-conformance` P3 | gated |
| 4 | Standard runner line | convention | `check-ci-conformance` P4 | gated |
| 5 | Ephemeral-runner assumptions | requirement | `check-ci-conformance` reading a workspace clean-up step in a job (proposed). Which tier a dependency belongs in resists a checker: the test is whether every repository would break without it, which is judgment | **review only** |
| 6 | Concurrency everywhere | requirement | `check-ci-conformance` P6 | gated |
| 6b | A main run has its own concurrency group, so none waits to be replaced | requirement | — `check-ci-conformance` P6 reads `cancel-in-progress` only. Review question: *does the group end in `github.run_id` on main*. `check-ci-conformance` P6 reading that the group ends in `github.run_id` on main (proposed). It moves to gated once every caller carries it | **review only** |
| 7 | BUILD ONCE | requirement | `check-ci-conformance` reading a compile command in any job other than the build job (proposed) | **review only** |
| 8 | No multi-stage prod Dockerfiles | convention | `check-ci-conformance` reading a second `FROM` in a Dockerfile that `job-image-build` builds (proposed), in the same pass as 085 SB1's `FROM` read | **review only** |
| 9 | Canonical script names | convention | `check-package-scripts` | gated¹ |
| 10 | Lint output through standard channels | convention | `check-ci-conformance` reading a lint job step that posts a pull request comment (proposed) | **review only** |
| 11 | Registry auth in user-level npmrc | requirement | `check-dependency-versions` refuses a credential in a unit's `.npmrc` | gated¹ |
| 11b | A unit installing `@aurum-alpha/*` routes the scope in its own `.npmrc` | convention | `check-dependency-versions` | gated¹ |
| 12 | One way per capability | convention | `check-ci-conformance` | gated¹ |
| 13 | Provenance in every artifact | convention | `job-image-starts` reading the commit and build time the started service reports, per 030 SC5 (proposed) | **review only** |
| 14 | A version is a commit, not a tag | convention | `job-version-gate` + `job-version-release` (partly) | mixed² |
| 15 | The repo is versioned, not the artifact; images are cut on dependency closure, credential and configuration surface, and an image does one thing | convention | the image set per repository is readable from the catalog calls; applying the three criteria resists a checker: where an image is cut is judgment, and it stays a review question | **review only** |
| 16 | A version is required where consumed, and allowed anywhere | convention | — resists a checker: whether something outside the repository decides from the version string is not written in any file a checker reads. Review question: *does anything outside the repository compare this version* | **review only** |
| 17 | Release is promotion, not production | requirement | `check-ci-conformance` D4, D5, REL | gated |
| 18 | One workflow per repo | convention | `check-ci-conformance` P18 | gated |
| 18b | A fork names its inherited workflows, and the list names files that exist | convention | `check-ci-conformance` UP | gated |
| 18c | No rule reads a fork's inherited workflows | convention | `check-ci-conformance` skips them in P18, LOCK and RET; `job-ci-conformance` leaves them out of actionlint | gated |
| 18d | A fork disables the inherited workflows that act, requires the ones that test what it ships, and repeats none of them in `ci.yml` | convention | — settings and duplication the checker cannot read. The settings half is the scheduled settings audit that footnote 8 describes (proposed); whether a `ci.yml` job repeats an inherited one resists a checker. Review question: *is each listed workflow that acts disabled, is each that tests what ships required, and does any `ci.yml` job run what one of them runs* | **review only** |
| 18e | A fork builds with its upstream's toolchain | convention | `job-ci-conformance` skips `check-dependency-versions` and `check-exact-pins` when `upstream_workflows` is set | gated |
| 19 | The catalog is the default; a local job is a claim | convention | `check-ci-conformance` ADOPT (half) | mixed⁴ |
| 20 | Production is the default; a job id marks the exception | convention | — resists a checker: whether an output is allowed to ship is not written in the workflow. Review question: *can a reader tell from the job id alone that the output never ships* | **review only** |
| 21 | A dependency tree that ships is a build output, and one that does not is a cache | requirement | — `check-ci-conformance` reading that the image job takes a shipped tree from an artifact and never from a cache (proposed). Review question: *is a tree the image contains published as an artifact, never passed through a cache* | **review only** |
| CI.1 | A job's kind is read off the workflow it calls | convention | `check-ci-conformance` ROLE, DECL | gated |
| CI.2 | A job id ends in the capability it calls | convention | `check-ci-conformance` ID | gated |
| CI.3 | With two callers of one catalog job, neither id is bare | convention | `check-ci-conformance` ID | gated |
| CI.4 | The catalog's own job ids follow the same grammar | convention | `check-ci-conformance` ID resolving the catalog's local-path calls in this repository (proposed) | **review only**⁵ |
| CI.5 | Standard job DAG (build first) | convention | `check-ci-conformance` D1–D3 | gated |
| CI.6 | Every job blocks something | requirement | `check-ci-conformance` D6 | gated |
| CI.7 | Something runs the image | requirement | `check-ci-conformance` D7 | gated |
| CI.8 | `needs.<id>` expressions resolve | requirement | `check-ci-conformance` D8 | gated |
| CI.9 | `workdir` names a shape, not a path | convention | `check-ci-conformance` WD | gated |
| CI.10 | Every upload declares `retention-days` | convention | `check-ci-conformance` RET | gated⁹ |
| CI.11 | Per-stack DAG in multi-codebase repos | convention | `check-ci-conformance` D1 to D3 applied per stack in a repository with more than one codebase (proposed) | **review only** |
| CI.12 | Third-party actions SHA-pinned with a version comment | requirement | `check-ci-conformance` PIN | gated |
| CI.13 | First-party catalog referenced at `@main`, never pinned | convention | `check-ci-conformance` PIN | gated |
| CI.14 | `ci-ok` is the only required check | convention | the scheduled settings audit that footnote 8 describes, reading the setting through the organisation's GitHub App (proposed) | **review only**⁸ |
| CI.15 | Branches up to date before merging | requirement | the scheduled settings audit that footnote 8 describes, reading the setting through the organisation's GitHub App (proposed) | **review only**⁸ |
| CI.16 | Squash is the merge method, and merge commits are disabled | convention | the scheduled settings audit that footnote 8 describes, reading the setting through the organisation's GitHub App (proposed) | **review only**⁸ |
| CI.17 | A merged pull request's head branch is deleted | convention | the scheduled settings audit that footnote 8 describes, reading the setting through the organisation's GitHub App (proposed) | **review only**⁸ |
| CI.18 | The `ci-ok` body is the one the pull request ships | convention | a gate comparing the head's `ci-ok` `needs:` list with the base branch's (proposed). Until it exists, review holds the gap, as the CI standard says | **review only** |
| CI.19 | Standard pnpm version | convention | `check-dependency-versions` | gated¹ |
| CI.20 | Every Node unit carries its own `.node-version` | convention | `check-dependency-versions` | gated¹ |
| CI.21 | Standard Node, Go, PHP and Python versions, read from each pin file | convention | `check-dependency-versions` | gated¹ |
| CI.22 | Standard tag for each converged third-party image | convention | `check-dependency-versions` | gated¹ |
| CI.23 | Each converged package declared at an exact version inside its interval | convention | `check-dependency-versions` | gated¹ |
| CI.24 | An interval's floor rises to the lowest version any repository declares | convention | `raise-dependency-floors` | **audit only**¹³ |
| CI.25 | Shared lint and format configs unedited (`.oxlintrc.json`, `.prettierrc.yaml`) | convention | `check-lint-configs` | gated¹ |
| CI.26 | Caller `with:` matches the shared job's inputs | requirement | `check-ci-conformance` IN | gated |
| CI.27 | One shared `ci-ok` rollup, not eleven copies | convention | `check-ci-conformance` RU | gated |
| CI.28 | The version moves forward, or not at all | requirement | `job-version-gate` | gated² |
| CI.29 | A release pull request changes only the version file and prose | convention | `job-version-gate` | gated² |
| CI.30 | The version file is never deleted | convention | `job-version-gate` | gated² |
| CI.31 | Only a version change mints the tag and the GitHub release | convention | `job-version-release` | gated³ |
| CI.32 | Only a version change mints a `v<version>` image tag or package version | requirement | `check-ci-conformance` reading that every step minting a `v<version>` image tag or package version runs only where `version_changed` is true (proposed) | **review only** |
| CI.33 | A version or artifact name built for a package manager obeys that manager's semantics | requirement | each packaging job proving its rendered version with its ecosystem's own comparison tool, such as `dpkg --compare-versions` (proposed) | **review only** |
| CI.34 | A Go release's major matches the module path suffix | requirement | `job-version-gate`, `job-go-build`, `tools/check-go-module-version` | gated¹¹ |
| CI.35 | A pull request's later push builds only on a head holding the base's tip | convention | `job-freshness-gate` | gated¹² |
| CI.36 | Caller permissions cover shared jobs | requirement | `check-caller-permissions` | gated¹ |
| CI.37 | Overrides use pnpm's key alone, not npm's or yarn's | requirement | `check-overrides` | gated¹ |
| CI.38 | Every override carries a reason, and no reason outlives its override | convention | `check-overrides` | gated¹ |
| CI.39 | The reason is true, still true, and names a real retirement condition | convention | — resists a checker: whether a reason is true, and whether its retirement condition is real, is judgment. `check-overrides` holds the presence half | **review only** |

¹ Gated in every repository whose `ci.yml` calls `job-ci-conformance`, which
runs these checkers. The row claims what the mechanism can do. This repository
keeps no register of who calls it; read a repository's own `ci.yml`.

² Gated in every repo whose `ci.yml` calls `job-version-gate`, and in no
other. Unlike the ¹ checkers this one is not carried by
`job-ci-conformance`. It needs the pull request's base commit and its own
`pull-requests: write` grant, so it is a job a repo adds deliberately. A repo
with no version file passes it trivially and is right to call it anyway. The
job is what makes adding one later safe.

Row 14 reads **mixed** because the principle is two claims and one has a
mechanism. That the version moves forward, alone, in its own pull request is
gated. That no tag, release or artifact is minted except by a commit changing
the file is each repository's own `ci.yml`, and nothing checks it.

³ Gated in every repository whose `ci.yml` calls `job-version-release`. It
covers the two emissions the job itself produces and nothing else. A
`v<version>` image tag comes from the caller's own `job-image-publish` stub,
and a package version from whatever renders it, so both stay review questions.
A `v<version>` tag applied on `is_default_branch` alone is re-pointed at new
bytes by every merge.

⁴ Two halves, and one of them is gated. What a stub must look like once it
calls the catalog is checked: the pin, the stub keys, `secrets: inherit`, the
rollup. What is **not** checked is the half that decides which jobs are stubs
at all. That half says a job id naming a catalog capability must call that
catalog job.

Rule ID is the near half of that and now gated. A job that *does* call the
catalog must be named for the capability it calls. The far half, a job that
names a capability and calls nothing, stays a review question. The checker
reaches a job through its `uses:` line, and a local body has none to follow.
So a local body whose id names a covered capability still passes.

⁵ Rule ID resolves a job through an `aurum-alpha/workflows/...@main`
reference, so it is silent on `workflows` itself, which calls its own jobs by
local path.

The local path is the price of testing a catalog change with its own rules. A
catalog pull request must run the rules as it changes them, not the rules on
`main`. [`010-ci.md`](010-ci.md) carries the argument. The catalog's own job
ids are held to the grammar by review.

⁶ Two halves, and the TypeScript one is now gated. `check-package-scripts`
proves that every command a person runs is present, and equal to what the gate
runs. It derives that from the catalog jobs the repo's own `ci.yml` calls. Go
and PHP have no equivalent. Their commands live in `Makefile` targets,
`tools/checks/*` and composer scripts, which no checker reads, so Principle 2
stays a review question there.

⁸ These four are repository settings, not files, so no checker in this
repository reads them. Nothing goes red when a setting drifts, and nothing goes
red when it was never applied. The gate they are getting is a scheduled audit
that reads the settings through the organisation's GitHub App and reports
drift. It never turns a required check red, because a pull request author
cannot change a repository setting.

⁹ Presence only. `RET` proves an upload states a retention, never that the
number is the right one. One day is correct for a hand-off between jobs and
ninety is correct for firmware that has no other durable home. No checker can
tell those apart. Whether a long retention is earned stays a review question,
and so does whether the deliverable needs a release instead.

¹⁰ Gated in every repository whose `ci.yml` calls `job-contract-conformance`.
The job runs the schema-decided half of every vendored corpus, as each
corpus's `judged_by` map states it, with the runner checks the corpus names.
It proves `rbac/decisions.json` and `billing/entitlements.json` are fixtures
a runner can load, with the billing catalog valid against its schema. It
holds `rbac/guard.json` to `rbac/guard.schema.json` and to the problem type
register. It validates every repository file a schema names in
`x-repository-file`. A part judged by running an implementation is the
product suite's, and `check-corpus-coverage` holds that set.

¹¹ `job-go-build` rejects a module path Go would reject, on every build, and
rejects a release commit whose version major and module path disagree.
`job-version-gate` rejects that release pull request when `go.mod` is at the
repository root. `tools/check-go-module-version` runs in this repository and
holds the two copies of the decision to one text. A module that is not at
the repository root is judged by the build job in its own directory.

¹² Gated in every repository whose `ci.yml` calls `job-freshness-gate` with
its graph roots waiting on it. A repository that calls it with nothing
waiting on it fails red on a stale push and still spends the runners.

¹³ `tools/raise-dependency-floors` needs every repository at its default
branch, and no job here holds a clone of every repository. Until one does, a person
runs it over local clones and opens the pull request it writes.

Each platform module still executes `check()` itself, and runs the guard
corpus against each binding's guard. Each product that answers for billing
still executes `entitlementsFor()` itself. The behaviour half of the auth
corpus runs only where a repository has a live stack, and decides nothing
where it does not. A repository that vendors none of the four corpora passes.

## Developer commands standard

Rules from [`015-commands.md`](015-commands.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| DC1 | A command name means the same thing in every repository | convention | `check-package-scripts` S5 | gated¹ |
| DC2 | A script's body is the invocation its gate runs | convention | `check-package-scripts` S2 | gated¹ |
| DC3 | The repository's shape decides which commands exist, in both directions | convention | `check-package-scripts` S1 | gated¹ |
| DC4 | No second name for a command that already has one | convention | `check-package-scripts` S3 | gated¹ |
| DC5 | A script never reaches a local binary through the package manager | convention | `check-package-scripts` S4 | gated¹ |
| DC6 | An added command follows the same rules | convention | `check-package-scripts` S3, S4 | gated¹ |
| DC7 | A document naming a command names one that exists | convention | `check-package-scripts` reading every `pnpm <script>` a tracked document prints against the package's scripts (proposed) | **review only**⁷ |
| DC.1 | `test:unit` reproduces the gate's verdict, not its coverage telemetry | convention | `check-package-scripts` S2 | gated¹ |
## Local development standard

Rules from [`016-local-development.md`](016-local-development.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| LD1 | A process reads its listen port from the environment, with a default in code | convention | — **not in the checker, which shipped without it**. The read and the fallback take a different shape in each language, so a check per language is its own change: `check-dev-stack`, one check per language (proposed). Review question: *does the process start with no `PORT` set* | **review only** |
| LD2 | A container binds defaults, so a development compose file sets no port | convention | `check-dev-stack` DS1: `PORT` under any service's `environment:` is the finding | **gated** |
| LD3 | Host bindings come from one aligned block of twenty | convention | `check-dev-stack` DS2, reading the development compose file and nothing else. It needs no allocation record, because alignment is a property of a single clone | **gated** |
| LD4 | Offset zero is what a person opens in a browser | convention | — **resists a checker**: which service a person opens is not written down anywhere a machine reads. Review question: *does the base port serve pages, or does it answer nothing* | **review only** |
| LD5 | The development image says so in its name, and it never ships | convention; it never ships: requirement | `check-dev-stack` DS3, over the compose `build` key. A one-shot and a profiled service are outside it, and LD5 says why | **gated** |
| LD6 | The development image installs from the lockfile, with the pinned package manager | convention | `check-dev-stack` DS5: a hand-written package-manager version, or an install naming no lockfile | **gated** |
| LD7 | The dependency tree is a named volume the container populates | convention | `check-dev-stack` DS4: an anonymous volume over the dependency directory is the finding | **gated** |
| LD8 | A clean clone reaches a working stack in one command | convention | — **resists a checker**: proving it means running the stack, which no conformance job does. Review question: *did you run `docker compose down -v && docker compose up` on a clean tree, and did an edit show up* | **review only** |
| LD9 | The local session cookie drops `__Host-` and `Secure` | convention | `check-devkit-nginx` pins both oauth2-proxy cookie profiles on the catalog source. A product renders `dev/` with the package's command, whose default is the local profile, and `check-devkit-render` keeps a rendered `dev/` out of git | **gated** |
| LD10 | A debugger or profiler is opt-in in the development image and absent from every CI image | convention | `tools/test-devtools-toggles` holds the mechanism in this repository's CI: the toggle's state, the refusal, the rollback on a failed build, and `DX_DEBUG`/`DX_PROFILE` on every compose call. Whether a product's CI image installs a debugger is not read by any checker. Review question: *does any Dockerfile a CI job builds install Xdebug, SPX or another debugger or profiler* | **mixed** |
| LD.1 | No two recorded blocks overlap | convention | `check-dev-stack --registry`, reading [`../ports.json`](../ports.json). **This one runs in this repository alone**, because it is the only question a single clone cannot answer | **gated** |
| LD.2 | No client build config names a port from the block | convention | `check-dev-stack` DS6, over the client build config, comparing against the block DS2 derives from the same clone. It covers the port the server binds and the port the browser is told to reach | **gated** |
| LD.3 | A product renders its development stack from the devkit package and commits none of it | convention | `check-devkit-render`: where a repository has a root `devkit.json`, the renderer's own `read_record` accepts it, a `package.json` at the root or one directory below declares `@aurum-alpha/devkit`, and git tracks nothing under `dev/` (#819). The version pinned is `check-dependency-versions`' question, held to a window like every other package. Nothing compares a render: a product renders what its pin says, and moving the pin is a Dependabot pull request in that product | gated¹ |
| LD.4 | The development stack's shared nginx configuration parses | requirement | `check-devkit-nginx`, rendering `devkit/` with throwaway inputs and running `nginx -t` under the image the fragment itself starts. **It runs in this repository alone**: the question is about the source, and a product re-validating a file it may not edit learns nothing | gated |
## Agent standard

Rules from [`../AGENTS.md`](../AGENTS.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| A1 | Every repository has an `AGENTS.md` at its root | convention | `check-agent-docs` A1 | gated¹ |
| A2 | It answers all six required sections | convention | `check-agent-docs` A2 | gated¹ |
| A3 | It references the Aurum Alpha standard, or vendors it | convention | `check-agent-docs` A3 | gated¹ |
| A4 | No rule tree outside the two supported tools | convention | `check-agent-docs` A4 | gated¹ |
| A5 | `CLAUDE.md` opens by importing `AGENTS.md` | convention | `check-agent-docs` A5 | gated¹ |
| A6 | The named work queue is the only work queue | convention | — resists a checker: which tracker an issue was filed in is not in the repository. `AGENTS.md` names it a review question | **review only** |
| A7 | Gates pass before commit; hooks are never skipped | requirement | — resists a checker: what a person or an agent ran before a commit leaves no record. CI runs every gate again on the pull request | **review only** |
| A8 | The human approval gate is honoured | requirement | — resists a checker: who approved an act is a fact of the conversation, not of the repository. `AGENTS.md` names it a review question | **review only** |
| A9 | Docs win over code, and a correction lands in the docs | convention | — resists a checker: whether a correction belongs in a document is judgment. `AGENTS.md` names it a review question | **review only** |
| A10 | Agent guidance states no count of findings, errors, warnings or failures | convention | `check-agent-docs` A6 | gated¹ |
## Platform standard

Rules from [`000-platform.md`](000-platform.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| PC1 | A Standard Specifies a Contract, Never a Tool | convention | — resists honestly | **review only** |
| PC2 | Published Standard First, Profile Second, Internal Contract Last | convention | — resists honestly | **review only** |
| PC3 | A Contract Is Stated in Files, Not Only in Prose | convention | `check-contract-artifacts` (proposed) | **review only** |
| PC3b | A file of test cases names its standard | convention | `check-contract-conformance`, from `job-contract-conformance`: every file holding a case carries `standard` as three digits, and in this repository the number names a file under `standards/` | gated |
| PC4 | A Gate Checks the Boundary, Never the Implementation | convention | `job-contract-conformance` is the shape: it validates instances against schemas and loads fixtures, and reads no implementation's source; the test cases that verify behaviour run in the product's own suite. Whether a new gate reads an implementation resists a checker, and is the review question on each new gate | **review only** |
| PC5 | A Package Follows the Specification, Never the Reverse | convention | the package's CI runs the conformance test cases and checks the manifest (proposed) | **review only** |
| PC6 | A Contract Changes by Addition | requirement | `check-contract-evolution` (proposed) | **review only** |
| PC7 | A Declaration in a Repository Has One Name and One Location | convention | every file named by an `x-repository-file` annotation validates against its schema under `job-contract-conformance`, in the repository under test; that every declaration a standard requires carries the annotation, and that the file sits at its stated home, are review questions until `check-contract-artifacts` (proposed) reads the table, as PC3's row says | **review only** |
## Identifiers standard

Rules from [`020-identifiers.md`](020-identifiers.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| IP1 | Internal keys never leave the service | requirement | schema-level column check, `check-storage-profile` (proposed): it flags a `uuid` or `text` primary key, a foreign key that targets `public_id`, and a `public_id` used as a key. Until it exists, the stated review question | **review only** |
| IP2 | The public id format table | convention | **schema-decided** under `job-contract-conformance`: the `validity` cases against `primitives.schema.json`; the `canonical` part needs an implementation and is the product suite's. A nanoid and a display handle can look alike, so that a row public id is not a display handle is held by the generator, the column `CHECK` (SD7) and review | gated¹⁰ |
| IP3 | Ids are opaque | requirement | — resists honestly; review question on consumers | **review only** |
| IP4 | Timestamps are RFC 3339 UTC, and a date is not a timestamp | requirement | corpus validity + canonical cases, in the same job (proposed) | **review only** |
| IP5 | Money is integer minor units plus an explicit currency | requirement | corpus validity cases, in the same job (proposed) | **review only** |
| IP6 | A duration is an ISO 8601 duration | convention | — corpus validity cases for the duration string, in the same job as IP4 (proposed). Review question: *does a field that holds a span carry a duration string, and no unit in its name* | **review only** |
| IP7 | An idempotency key is a UUID, and another form only where its situation demands one | convention; a key no other caller can guess: requirement | the format is **schema-decided** under `job-contract-conformance`: the `validity` cases for `idempotencyKey` against `primitives.schema.json`. That a server checks every key against it, and that a client mints a UUIDv4 unless it rebuilds the key, are behaviour cases in the http and web-client corpora, under a live harness (proposed). Review question: *does every key this client mints come from a UUID generator, or from a situation IP7 names, and does a derived key cover the caller and the whole call* | **mixed**¹⁰ |
## Observability standard

Rules from [`040-observability.md`](040-observability.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| OC1 | Context propagates as W3C trace context, across every boundary | convention | the `validity` half is **schema-decided** under `job-contract-conformance` (sixteen cases against `context.schema.json`); the `propagation` part needs a running service and is the product suite's, under a live harness (proposed); the envelope half is met by the CloudEvents tracing extension, gated by [`055-messaging.md`](055-messaging.md)'s schema | **review only** |
| OC2 | One id vocabulary, the same named fields everywhere | convention | corpus validity cases, in the same job (proposed) | **review only** |
| OC3 | Telemetry leaves the process as OTLP, to an endpoint from config | convention | env presence is a check in `job-image-starts` (proposed); wire half proven where the corpus runs live; vendor-exporter half a review question | **review only** |
| OC4 | The context block is required, not decorative | convention | startup-line assertion in `job-image-starts` (proposed) + propagation corpus | **review only** |
## Performance standard

Rules from [`045-performance.md`](045-performance.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| PF1 | Production telemetry is the record of performance over time | convention | — **not in any checker**. The metric's name and attributes could join the contract corpus (proposed); the retention floor is a property of the collector, which no repository holds. Review question: *does the service emit `http.server.request.duration` by route template, with `service.version` on every point* | **review only** |
| PF2 | A product names its hot paths, and each one has a benchmark | convention | — **resists a checker**: which paths are hot is the product's judgment. Review question: *does a change to a hot path keep its benchmark, and does a baseline move say why* | **review only** |
| PF3 | Benchmarks run on a schedule, on a quiet runner | convention | — **no catalog benchmark job yet**, so no job id for `check-ci-conformance` to resolve. Once the job exists, `check-ci-conformance` resolving its id is the gate (proposed). Review question: *does the benchmark job run on `vars.RUNNER_BENCH`, on a schedule, and never on a pull request* | **review only** |
| PF4 | A benchmark regression opens an issue, and does not block a merge | convention | — the catalog benchmark job (proposed) will carry it; until then, review | **review only** |
| PF5 | The e2e stack catches gross regressions, against generous ceilings | convention | — the product's e2e suite carries the ceilings and fails on them; no checker reads them. Whether the reason for a moved ceiling is sound resists a checker. Review question: *does a moved ceiling say why* | **review only** |
| PF6 | A profiler diagnoses one request and tracks nothing | convention | the catalog half is [`016-local-development.md`](016-local-development.md) LD10's row: `tools/test-devtools-toggles`. Whether a product's CI image carries a profiler is LD10's review question, and a read of the Dockerfiles CI builds for a profiler package is its gate (proposed) | **review only** |

## Charter: document conventions

Rules from [`../README.md`](../README.md)'s "How these documents are
written", "The foundation: twelve-factor" and "Acceptable solutions: the
register of what satisfies a standard". D5 to D9 govern the registers under
`solutions/`, which state no rules of their own and are therefore governed
entirely from here.

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| D1 | No document carries a status header; a merged document is binding | convention | `check-standards-docs` (proposed): no `Status:` line in a standard | **review only** |
| D2 | Documents reference documents by working relative link — never a tracker number, never a bare name; a standard not yet written is linked at its roster row | convention | `check-standards-docs` (proposed): no issue or pull-request reference in a standard's prose, and every relative link resolves | **review only** |
| D3 | A rule restating a twelve-factor factor cites it; a rule departing from one says so, in the rule, with the reason | convention | — resists honestly: whether a citation is apt, or a departure argued, is judgment | **review only** |
| D4 | A rule is argued from principle, never from precedent. A standard names no repository, ever: not as justification, motivation, colour, example or incident. It counts no repositories and describes no repository's state or distance from the rule. Compliance is tracked where the code is, never in a standard. A failure mode is stated as the general property it is | convention | `tools/check-doc-style` holds the countable half: a repository name (any `aurum-alpha/<name>` other than this repository, or a portfolio repository slug) or an inventory phrase (a count of repositories, an *existing* or *prior* implementation, a phrase locating the rule inside the estate, a measurement across it) in a standard is a finding. It runs in this repository's CI beside D10, warn-only until the count is zero. The fallacy itself, a reason that rests on what one repository did, is the review question on every rule and every Decisions entry: *would this reason hold if no current repository existed?* | **audit only** |
| D5 | An acceptable solutions list states no rule: if it were deleted, every rule would still apply, and every repository could still comply | convention | the citation half is **static and decidable**: `check-solutions` (proposed) checks that every rule id a list cites exists in the standard with the same number. That detects a claim whose rule was renumbered or removed. Whether a sentence is a claim or a rule in the wrong document resists a checker, and is the review question on every change to a list | **review only** |
| D6 | A solution that is not on the list is not refused; only a rule in the standard refuses one, and the list cites that rule | convention | — resists honestly. A tool can check one part: a list's table of refusals cites a rule id in every row, which D5's check covers | **review only** |
| D7 | An entry in a list is a technical claim on a date, and never an endorsement, a price, a contract term or a ranking of vendors | convention | `check-solutions` (proposed): a currency symbol, or the pricing vocabulary, in a list is a finding. Close to no false positives, because the vocabulary has no other use on a page this class admits | **review only** |
| D9 | A list can name at most one default solution, with the argument for it, and states what would change it | convention | — resists honestly: that an argument is good is judgment. That there is at most one is a review question a reader answers by reading the page | **review only** |
| D10 | A document is written in Simplified Technical English: one idea per sentence; at most 25 words in a descriptive sentence and 20 in an instruction; at most six sentences in a paragraph; active voice; no *should*, *may* or *ensure*; no dash joining two clauses | convention | `tools/check-doc-style` measures the mechanical half: sentence length, paragraph length, the banned words, dashes in prose. It runs in this repository's CI in warn-only mode. It gates when the documents are under the threshold, and that promotion is its own change. A caller's `job-ci-conformance` runs it over the documents its `doc_style_paths` input names. One idea per sentence, active voice and one meaning per word are review questions | **audit only** |
| D11 | A document carries no history of its own drafting; the pull request holds that | convention | `tools/check-doc-style` D11: the phrases history arrives in (*an earlier draft*, *used to read*, *amended on*, *learned the hard way*) are findings, warn-only beside D4 and D10. Whether a sentence is history or reason is the review question on every diff | **audit only** |
| D12 | Every rule states its kind, and the ledger agrees | convention | `tools/check-rule-kinds`, in this repository's CI: a numbered rule with no kind, a ledger row with none, a rule with no row, and a row that disagrees with its rule. Whether the kind is the right one is the review question, and so is whether a trade-off says when each option fits | gated |
| D13 | Every ledger row carries an id unique in the ledger, and its Status cell names one of four enforcement levels | convention | `tools/check-rule-kinds` K5 to K7, in this repository's CI: a row with no id or a repeated one, a clause id with no row for its rule, a prefix id whose prefix no standard carries, and a status outside the four | gated |
| D13b | A review-only row marks its proposed gate `(proposed)`, or states that it `resists` | convention | `tools/check-rule-kinds` K8, in this repository's CI: a review-only row whose Enforced by cell carries neither | gated |
| D14 | A document is written in clear technical prose: the established technical term, an uncommon term defined where it first appears, the exact verb, complete sentences, cause stated with effect, the problem first | convention | — resists honestly: no tool can tell whether a reader understands a sentence on the first reading. `tools/check-doc-style` measures length, not clarity (D10). The review question on every diff is whether a reader who does not know this repository can follow it | **review only** |
| D15 | A heading is written in Title Case | convention | `tools/check-doc-style` D15 (proposed): a heading with a word in the wrong case is a finding, in this repository's CI | **review only** |

## Service standard

Rules from [`030-service.md`](030-service.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| SC1 | Two endpoints, fixed paths, fixed shapes | requirement | `job-image-starts` with an `http` probe on `/readyz`, asserting the schema (proposed); `check-service-contract` (proposed) for route registration | **review only** |
| SC2 | One structured log line, to stdout | convention; redaction: requirement | corpus validity cases against captured stdout, incl. the `error` object required on error and fatal lines and the insufficient-message list, matched by equality and never by containment (proposed) | **review only** |
| SC3 | Configuration comes from the environment, and absence blocks serving | convention; absence blocks serving: requirement | `check-service-contract` (proposed) for declared variables; the fail-loud behaviour is a lifecycle corpus case | **review only** |
| SC4 | SIGTERM means drain | requirement | lifecycle corpus case under a live harness (proposed) | **review only** |
| SC5 | The running service says which build it is | convention | `job-image-starts` asserting the startup line (proposed) | **review only** |
| SC6 | Start fast, degrade rather than block, and never crashloop | convention | `job-image-starts` with every dependency absent: the image must answer `/healthz` and stay running (proposed) | **review only** |
## Service interfaces standard

Rules from [`050-http.md`](050-http.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| HA1 | The protocol is chosen for the interaction, and HTTP is the default | trade-off | — resists honestly: whether a reason is good is judgment. Two reviewable acts: a repository choosing a non-default protocol states why in its **Conventions**, and one serving gRPC or SSE states there where HTTP/2 terminates and that the backend hop carries it | **review only** |
| HA2 | The API is described by a committed OpenAPI document | convention | static and decidable: the document exists, lints, declares `openapi: 3.1.x` or later, and declares 3.2 if any response is `text/event-stream` (proposed). That it still *matches* resists a checker: the mechanism is the repository's own contract tests, and the review question is whether they exist | **review only** |
| HA3 | Errors are RFC 9457 problem+json, profiled | convention | **the envelope and the register are schema-decided** under `job-contract-conformance`: the `validity` cases against `problem.schema.json`, the register's own shape, its agreement with the platform vocabulary, and a pinned slug's title and status. That every error path answers the envelope is the corpus's `behaviour` cases, which need an implementation and are the product suite's. `job-image-starts` requesting an unroutable path and validating the body against the schema is proposed | gated¹⁰ |
| HA4 | A collection is paged in the form its reader needs | trade-off | the envelopes are **schema-decided** under `job-contract-conformance`: the `validity` cases against `pagination.schema.json`. That every item is read once, and that a page-number order is total, are corpus behaviour cases under a live harness (proposed). Whether the form fits the reader is the review question: *does a program read this list by page number* | **review only** |
| HA5 | One major version in the path, and change is additive until it cannot be | convention; additive change: requirement | — resists honestly: whether a change is breaking is judgment, and so is who calls the API. Review question: *does anything the product does not release call this endpoint, and does the repository's **Conventions** section say so* | **review only** |
| HA6 | Mutating endpoints accept an idempotency key | requirement | corpus behaviour cases under a live harness (proposed): the replay, the conflict, the quoted String as the key, the unquoted and the unadmitted key refused with `400`, and the store scoped to the caller | **review only** |
| HA7 | Backpressure is stated, and retries are bounded | requirement | server half is a corpus behaviour case; the client half resists a checker | **review only** |
| HA8 | Wire field names are snake_case, and the rule stops at the wire | convention | **the one mechanically decidable rule here**: a checker walks the committed OpenAPI document's schema property names and parameter names, and fails on any that is not `[a-z][a-z0-9_]*`, by `check-wire-naming` (proposed). The wire/code split needs no gate, because a gate reading source would itself be the violation | **review only** |
| HA9 | A failure carries a code, and the code never changes | requirement | **the declaration's shape is schema-decided** under `job-contract-conformance`, which finds `problem-type-declaration.json` by its `x-repository-file` annotation, and validates it against the catalog's schema where the repository vendors no contracts: eleven `validity` cases, one of them a pinned slug a declaration repeats. That every answered type is pinned or declared, with the declared status, title and members, is two `behaviour` cases, which need an implementation and are the product suite's. Immutability is a comparison of the declaration with the default branch: no entry removed, no status changed, no `retired` mark taken off, no pinned slug repeated (proposed `check-problem-types`). That a repository with error answers carries the file at all is the same checker's. That two failures a caller handles differently have two types resists a checker. Review question: *what does a caller need to tell apart here, and which code says it* | **review only** |
| HA10 | A saved record says which required values it lacks | convention | **the shape is schema-decided** under `job-contract-conformance`: the `validity` cases of `contracts/records/corpus.json` against `record.schema.json`, and a runner check that each listed field is a key of the record. That the list names exactly what the save is refused for is a behaviour case, which needs an implementation and is the product suite's (proposed). That no field starts with an underscore is `check-wire-naming`'s (proposed). Review question: *does one function answer both the list and the refusal* | **mixed** |
## Web client standard

Rules from [`090-web-client.md`](090-web-client.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| WC1 | The browser holds no tokens, and is not part of the authentication exchange | requirement | the storage half is a corpus behaviour case reading all three stores after a login (proposed). The central claim, that no token reaches JavaScript, **resists a checker entirely**: proving it means proving a negative about a running program, and a gate that read the source would be the PC4 violation. Review question: *what credential does this page hold, and what could read it* | **review only** |
| WC2 | Configuration is fetched at load, never baked into the bundle | convention | **the cheapest gate in this standard and the one to build first**: a static grep of the build output for any environment's API origin, provider hostname or `surface_settings` value, needing no browser and no running service: `check-bundle-config` (proposed). The served document validates against its schema under `job-image-starts`, and a static host's deploy step is checked the same way against the artifact directory. The no-secrets half is held by the schema's closed property set; the per-repository `surface_settings` keys are held by that repository's own declared schema. Thirteen `validity` cases, including the version 2 shape rejected | **review only** |
| WC3 | One API client module, generated, owning the boundary rules | convention | corpus behaviour case for key reuse across a retry (proposed). That the module is generated rather than hand-written correct **must not** be gated. A checker failing a build for a direct `fetch` would be enforcing an implementation choice, which PC4 forbids | **review only** |
| WC4 | Presentation is the client's job, and it is done with `Intl` | convention | corpus behaviour cases for the two that are actually got wrong: a zero-exponent currency, and an instant whose calendar day differs by zone (proposed). The server half is reviewable in the OpenAPI document: a response field typed as a formatted string is visible there | **review only** |
| WC5 | The browser does not originate the server's trace, and reports errors with the request id | convention | schema validation of emitted reports, and the conditional requirement that an `api_error` carries a `request_id` (proposed). What a report must *not* contain is held by `additionalProperties: false` rather than by a denylist, which is the only version of that rule that holds against a field nobody predicted. The intake is live: unauthenticated `POST /api/client-errors`, 16 KiB bound, closed-schema refusal, and HA7's `429` with `Retry-After` at one request per second per address (proposed) | **review only** |
| WC6 | A person sees words, never an identifier, and finds themselves in one menu | convention | — resists a checker: whether a label reads as words is judgment. Review question: *does any screen show a role name, a permission, an enum value or an id* | **review only** |
| WC7 | Every colour the client draws comes from its design system's tokens | convention | a static read of the build output, needing no browser and no running service: every `var()` resolves to a property the bundle declares, none carries a fallback, and a colour literal appears only as a custom property's value: `check-bundle-tokens` (proposed). Review question: *does every screen read in dark mode as it does in light* | **review only** |
| WC8 | The client reads an error's code, never its words | requirement | four corpus behaviour cases under the client's own test runner: the prose swap, the exception swap, the unknown type, and the value the API client module hands a caller (proposed). The swap is a detector: a client that compared, searched or split the prose behaves differently on the second answer. A gate that searched the source for string methods **must not** exist. It reads the implementation, which PC4 forbids, and it misses a string that passed through a variable. Review question: *replace every word of this error with another; does the page do anything different* | **review only** |
| WC9 | The client says what a record lacks when its form opens | convention | the client's behaviour cases of `contracts/records/corpus.json`, under the client's own test runner (proposed): the value named before a save, the optional empty field left alone, the unknown field, and the new record. Review question: *open the form on a record that lacks a required value; does it say so before you press save* | **review only** |
## Authentication standard

Rules from [`060-auth.md`](060-auth.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| AU1 | Authentication is a tier in front of the application, not a library inside it | convention | — **resists a checker entirely**: whether authentication sits in a tier or in the application is an architecture question, and a gate reading source to answer it would be the PC4 violation. Review question: *which process is the OAuth client, and what holds the tokens* | **review only** |
| AU2 | The credential is the provider's access token, and the backend verifies it | requirement | **live cases only, and deliberately so**: the shape is RFC 9068's and no contract here restates it, so nothing is schema-checkable. Four black-box cases carry the rule: a token signed with an untrusted key, one for another audience, one with no audience, and an ID token presented as a bearer. They are the auth corpus's `behaviour` part, which needs a stack and runs in each platform module's own suite, with `check-corpus-coverage` holding the set; the `validity` half has no token case | gated¹⁰ |
| AU3 | An application stores a reference to the subject, never adopts it as a key | requirement | corpus rejects a subject without its issuer. That an application did not key its user table on the subject is a schema review question, not something a boundary shows, until `check-storage-profile` (proposed) reads the user table's key | **review only** |
| AU4 | Users are created in the application, and the application creates the identity | trade-off | two corpus behaviour cases: a second application reusing an identity, and revocation in one application leaving another unaffected (proposed). Which provisioning mode a repository runs is a **Conventions** declaration, and the rest governs who can change what, which no boundary reveals | **review only** |
| AU5 | Sessions end, and revocation does not wait for them to | requirement | live gates are available for the observable half: a session refusing service after its absolute cap, and logout ending the proxy session (proposed). Ending the provider session too is a product option, not the default. **Accepted gap:** back-channel logout is not implemented because oauth2-proxy does not support it; revocation rests on the five-minute token | **review only** |
| AU6 | An authenticated subject the application does not know is refused, and logged out | requirement | **a clean live behaviour case**: authenticate as an unknown subject, require 403 with the session ended. The `entitlements` block and `user.editable_fields` are schema-decided by `me.schema.json` under `job-contract-conformance`. That the server also enforces every permission and entitlement resists a checker and is the review question | gated¹⁰ |
| AU7 | The topology is one of three, and each states its cookie and CORS posture | trade-off | `check-devkit-nginx` pins both oauth2-proxy cookie profiles. Live HTTPS `Set-Cookie` on a production host stays the review question (proposed) | **review only** |
| AU8 | A session is an authentication into exactly one tenant | requirement | **two live behaviour cases** (proposed): a session made on one tenant's entry presented to another tenant's resource is refused with `403` and audited, and a login response on a tenant host carries a `Set-Cookie` with no `Domain=`. A third, where a product admits a change of active grant: the change rebinds the session record and emits `auth.grant_activated`. That the binding is read from the session and not from the request resists a checker, because a gate reading routes for it would be the PC4 violation. It stays the review question: *how does a request's tenant get chosen, and by whom* | **review only** |
| AU9 | The gateway routes, and where a route goes is how it is authenticated | convention | `check-devkit-nginx` renders a table carrying one route of every shape and proves the result parses under the pinned nginx; `render-devkit` renders a product's gateway from its own `devkit.json`, and `check-devkit-render` holds the record to what the renderer accepts. Whether a service authenticates what reaches it, and runs its check on every route, is the review question. A catalog gate reading routes for it would be the PC4 violation, so it resists a catalog gate and each repository carries that assertion itself | **review only** |
| AU10 | Each identity field has one master, and the application renders read-only what it does not master | convention | — **resists a checker**: which field a provider masters is that provider's configuration, and a gate here would read a deployment rather than this repository. Two review questions: *does the application write `email_verified`, ever*, and *does any screen in it post a password*. Both are a grep in the application and neither is a boundary a corpus reaches | **review only** |
| AU.1 | The auth corpus decides the token and the client identity document | requirement | `job-contract-conformance` running [`../contracts/auth/corpus.json`](../contracts/auth/corpus.json). **The two halves run in different places and the row states both.** The `validity` half is static: each case validates against `me.schema.json` and reaches its stated verdict, with nothing running. The token has no validity case, because this repository describes no shape for it. The `behaviour` half needs a live stack with a provider behind it, so it runs in each platform module's own suite, and `check-corpus-coverage` holds the set | gated¹⁰ |
| AU.2 | One corpus judges every implementation of the active-grant resolver | requirement | each platform module's own tests running [`../contracts/tenancy/resolution.json`](../contracts/tenancy/resolution.json): a fixture, then how a session resolves, how a switch is answered and what the grants view says, each with the outcome AU8 and 092 TH1–TH3 fix. Static, and it needs no service, because the resolver is a pure function of its arguments. A module listing `tenancy/resolution.json` in `contracts/ANSWERS` puts every case under `check-corpus-coverage` (proposed) | **review only** |
| AU.3 | Every name an implementation carries is the vocabulary's | convention | each platform module's own test asserting the names in [`../contracts/platform/vocabulary.json`](../contracts/platform/vocabulary.json) are present under the language's casing and no name outside it is exported for the same concept. A name a module invents is a second answer to a question the file answers once. A catalog gate reading a module's exports would be the PC4 violation, so it resists one and each module's test holds it | **review only** |
| AU.4 | Every corpus case a module answers for is named by a test | convention | `check-corpus-coverage`, from `job-ci-conformance`: for each corpus a module lists in `contracts/ANSWERS`, every case id appears in a test file. A loop that runs whatever a corpus hands it names nothing, and a test suite that hand-picks ids executes a different set from the next module's; a table naming every id that the runner asserts is the corpus's whole set satisfies both. A repository with no `ANSWERS` has adopted no corpus and passes | gated¹ |
## MCP endpoint standard

Rules from [`065-mcp.md`](065-mcp.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| MC1 | A tool is one route of the service's own API, dispatched in process | requirement | the product's coverage test (MC7) proves every tool names a route. That no tool reads the store resists a checker, because a gate reading source for it is the PC4 violation. Review question: *what does this tool's handler call* | **review only** |
| MC2 | The identity is the person's own token, and the inner request carries the caller's facts | requirement | the platform module's dispatch tests: the inner request carries every named fact. The product's act test asserts an event naming the person and their address, in AE10's shape, under a live harness (proposed) | **review only** |
| MC3 | Discovery is RFC 9728, and every `401` names the metadata document | requirement | the platform module's discovery tests decide the document and the header. A live check against a running stack is one request with no token (proposed) | **review only** |
| MC4 | The endpoint is stateless Streamable HTTP answering JSON, and it bypasses the edge's sign-in hop | convention | the edge half is visible in the rendered stack: the endpoint's route goes straight to the service. The `405` on any other method is a product test, under a live harness (proposed) | **review only** |
| MC5 | A person signs an agent in through the realm's MCP client | convention; the token audience: requirement | `render-devkit` renders the client from `realm.mcp_client`, the one source of it, and `check-devkit-render` holds `realm` to the options the renderer accepts | gated |
| MC6 | The endpoint is off until configuration turns it on | requirement | a product test: disabled, the endpoint is not mounted; with no identity provider, it is never mounted; both under a live harness (proposed) | **review only** |
| MC7 | Every route is a tool or a named exclusion, and a test holds the list | convention | the product's coverage test, which walks the router's registered routes; a catalog check that the test exists and runs (proposed) | **review only** |
| MC8 | Every tool states its effect, and outside text is data | requirement | the annotation half is a product test over the tool table. That the instructions say outside text is data is a review question, and resists a checker: whether prose says it is judgment | **review only** |

## Authorization standard

Rules from [`070-rbac.md`](070-rbac.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| RB1 | Permissions are a closed set, declared in code | convention | the decision corpus's rejection case carries the error behaviour; `job-contract-conformance` proves the fixture loads and each module's suite runs it. That the declaration is genuinely complete is a judgment about content | gated¹⁰ |
| RB1b | A permission is a type, and a call site names it by symbol | convention | the compiler or the static analyser in each language, for a misspelled symbol and for a plain string where the type is distinct. A check in each product's CI reports a permission's text outside its declaration (proposed) | **review only** |
| RB2 | A permission is `resource.action` | convention | **static and decidable**: every declared permission matches `^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$`, which also catches the three-segment form. Held over the decision corpus's declared permissions by `job-contract-conformance`, and by each module's suite over its own | gated¹⁰ |
| RB3 | A role is a named set of permissions, and every permission in it is real | trade-off; only declared permissions: requirement | three corpus rejection cases: an undeclared permission in a role, a tenant editing or deleting a system role, and a tenant role shadowing a system role's name | gated¹⁰ |
| RB4 | Code never branches on a role name | requirement | **one corpus case is a mechanical detector**: a subject holding a tenant-defined role that carries exactly the permissions of a code-declared one. An implementation gating on the name refuses a subject the permission model allows, and fails that case while passing every other. A grep for role-name comparisons is a weak second gate with real false positives: display and seeding are legitimate | gated¹⁰ |
| RB5 | A grant binds a subject to a role within a scope | convention | **decided entirely by the decision corpus**: five containment cases including the two an implementation gets wrong, upward and sibling, each made in a stated active grant. The rejection case for a second grant, where the product declares one per subject, covers the **Conventions** half | gated¹⁰ |
| RB6 | Deny by default, one grant at a time, and no permission means "everything" | requirement | **decided entirely by the decision corpus**, plus a rejection case covering all four surfaces a wildcard could enter by. **One case is the detector for the model itself**: a subject holding two grants at one scope, acting in the one that does not carry the permission, where an additive implementation returns allowed. A pair of `permissionsFor` cases on that subject says the same thing as an enumeration | gated¹⁰ |
| RB7 | `check` is a pure function of its arguments | convention | the corpus is only writable *because* of this rule, so passing it is the evidence. Purity itself resists a checker. A gate reading source for it would be the PC4 violation | gated¹⁰ |
| RB8 | A decision carries its reason | convention | the reason's presence and shape are corpus-checked; whether it is *informative* is a judgment, like SC2's | gated¹⁰ |
| RB9 | A cached decision is keyed by everything the decision depends on | requirement | **two corpus cases, one per term a key loses**: the same permission checked in two scopes, allowed in the first and denied in the second; and the same permission at one scope under two active grants, denied in the first and allowed in the second. Each runs its first half as a `before`, so a cache missing scope fails the one and a cache missing the active grant fails the other | gated¹⁰ |
| RB10 | The scope of a request comes from the authenticated session, never from the request | requirement | **one live behaviour case**: a request carrying a tenant header or hostname for a tenant the session is not bound to, against a resource the subject would be allowed in that tenant, must be refused. An implementation reading scope from the request passes every single-tenant test and fails this one. Where the argument is actually read from resists a static checker honestly and is the review question | gated¹⁰ |
| RB11 | A role's permission can be conditional on the object, and the library decides it | convention | the condition cases of the decision corpus, [`../contracts/rbac/decisions.json`](../contracts/rbac/decisions.json), run by each platform module's own tests. The route step is the guard corpus, [`../contracts/rbac/guard.json`](../contracts/rbac/guard.json), run by each binding's suite, and each binding's coverage function, called by a product's suite, names an authenticated route that declares no permission. `check-corpus-coverage` gates the guard corpus once each platform module lists it in its `contracts/ANSWERS` (proposed). That a handler writes no ownership check and no route step of its own is the review question | **review only** |
| RB.1 | One corpus judges every implementation of `check` | requirement | `job-contract-conformance` running [`../contracts/rbac/decisions.json`](../contracts/rbac/decisions.json). Static, and it needs no service: the fixture, an active grant per case, and the decision each case expects. **It decides the one thing nothing else can, that an implementation in one language and an implementation in another return the same decision**, because both read this file rather than each other | gated¹⁰ |
| RB.2 | One corpus judges every binding's route guard | requirement | `job-contract-conformance` holds [`../contracts/rbac/guard.json`](../contracts/rbac/guard.json) to its schema, to the problem type register, and to its own fixture, so every role, permission, denial and event in it agrees. Each binding's suite runs every case by its id. **That run decides that every binding answers one case the same way**: the status, the headers, the problem and the audit event. `check-corpus-coverage` gates the run once each platform module lists the corpus in its `contracts/ANSWERS` (proposed) | **review only** |
## Audit standard

Rules from [`080-audit.md`](080-audit.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| AE1 | An audit event is data, not a log line | requirement | resists a checker honestly: whether a store is the system of record or a convenience is intent, not shape. The review question is whether a history screen could be built from it | **review only** |
| AE2 | One event shape, and actor is not target | convention | **schema-decided** under `job-contract-conformance`: twenty-five `validity` cases against `event.schema.json`, the `decision` block among them; the `floor` and `redaction` parts need an implementation and are the product suite's | gated¹⁰ |
| AE3 | The action names the permission that authorized it | convention | the format half is schema-decided, and the refusal action is corpus-decided by a `validity` case and the refused-act `floor` case. The identity half gets **a static check worth writing early**: read the product's declared permission set, assert every emitted action is one of them or a reserved `auth.*` action, by `check-audit-actions` (proposed) | **review only** |
| AE4 | An audit event is self-contained, immutable, and outlives its subject | requirement | the shape half is schema-decided. That the store is genuinely append-only and uncascaded is a schema fact for a catalog check (proposed) once the [structured-data standard](025-structured-data.md) gives a checker a schema to read; that no credential reaches `changes` is SC2's judgment again | **review only** |
| AE5 | The floor: what must emit an event | requirement | **the generative gate, and the one worth the most here**: enumerate the routes guarded by a destructive permission, exercise each, assert an event carrying that permission as its action (proposed). Nineteen `floor` cases in the corpus describe the acts; three of them are negative | **review only** |
| AE6 | Append-only discipline is required; hash chaining is not | requirement | the grant is a schema fact, readable against [`025-structured-data.md`](025-structured-data.md) SD3's credential split. The role's name and its creating migration are readable from the schema, by a grant check (proposed). That the request path holds no update is a review question | **review only** |
| AE7 | The product sets its retention period, and one operation applies it | convention; the period: trade-off | the operation is the platform module's and its tests decide it. That a product dispatches `audit-retain` to it and holds no retention code of its own is a review question; that the deployment runs it daily is a check over the rendered stack (proposed). Whether a period other than the default fits is the review question: *which law, contract or certification sets this number* | **review only** |
| AE8 | The event is written with the change, or the failure is loud | requirement | **resists a checker at the rule's own level**: whether a write shares a transaction is a fact about a call graph, and a gate reading source for it is the PC4 violation. The corpus reaches the observable half: a failed change produces no event, a successful one produces exactly one | **review only** |
| AE9 | An audit event is produced by the service, and a client produces none | requirement | the negative `floor` case over `POST /api/client-errors` is a live check a product suite runs; that no client code builds an envelope resists a checker honestly, and a route accepting one is the review question | **review only** |
| AE10 | `actor.ip` is the socket peer unless a declared proxy forwarded it | requirement | two `floor` cases, one per direction, which each platform module performs against its client-address helper. The `TRUSTED_PROXY` format is decided by each module's parser tests; that a deployment declares it is a check over the rendered stack (proposed) | **review only** |
| AE11 | Redaction is a rare exception a product builds in code | trade-off | the operation is corpus-decided by `redaction` cases, and `erased_at` and `erased_subjects` travelling together is schema-decided. Whether a product has a case for it is a judgment its **Conventions** state, and resists a checker | **review only** |
## Structured data standard

Rules from [`025-structured-data.md`](025-structured-data.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| SD1 | SQL is the query language, and what runs is what was written | convention; bound values: requirement; paging: trade-off | **resists a clean gate honestly**: checking imports is checking the implementation (PC4). The boundary gate is a driver-level capture in the conformance job asserting every executed statement matches committed text; it does not exist yet. Until then: *can I paste this into a console?* | **review only** |
| SD2 | A migration is an ordered `.sql` file, and never code | convention | **three greps with no false positives**: only `*.sql` in the migrations directory, no merged file's bytes changed (from history), no push command reachable. Plus a static, partial fourth for unguarded common forms. Ten corpus cases: `check-migrations` (proposed); the live replay in SD3's gate is the proof of convergence | **review only** |
| SD3 | Migrations ship in an image the product builds and run as a step before rollout | convention; which image: trade-off | **live gate**: apply from empty, apply from the previous release's image, then replay every file against the migrated database bypassing the version record and require exit zero and an unchanged schema. It runs as a sibling of `job-image-starts` (proposed `job-migrate`). A schema check at start that reports on `/readyz` is a `job-image-starts` assertion against an old schema (proposed) | **review only** |
| SD4 | Migrations expand; contraction is a later release | requirement | a regex over each file's up section for the three statement kinds and the marker; the corpus covers the violation, the marker, and the marker with no release named, by `check-migrations` (proposed) | **review only** |
| SD5 | Isolation levels are declared, and they are the RBAC scope types | convention | schema-decided by the isolation corpus; **one case is a verified detector**: a table carrying the inner column but not the outer one, which a suite checking only the innermost column passes wrongly; the cases run under SD6's enumeration gate (proposed) | **review only** |
| SD6 | Isolation is a behaviour, proven by enumeration | requirement | **the generative gate worth the most here**: discover scoped tables from `information_schema`, assert columns, types, keys and coverage (proposed); a table added tomorrow is covered the day it lands, and a table added without its columns is the finding | **review only** |
| SD7 | Identifiers and primitives in storage, per engine | convention | **catalog check against the profile**: `check-storage-profile` (proposed). This is the check IP1's row has been waiting for | **review only** |
| SD8 | Seed data is a migration; fixture data is never a production row | convention; fixtures never reach production: requirement | seeds: the from-previous-release run applies them twice, so a non-idempotent seed fails SD3's gate. Fixtures: reachability is a grep (proposed); that a fixture carries no real personal data is a judgment | **review only** |
| SD9 | The database is an attached resource, reached with the least the service needs | requirement | role privileges are a catalog fact for a checker that connects as the runtime role and attempts `ALTER` (proposed); the rest is review | **review only** |
| SD10 | The schema carries its invariants | requirement | **catalog-decided by the `schema` corpus** for the mechanical half (unindexed FK, missing timestamps, native enum, non-snake identifier, isolation column not leading an index), under `check-schema` (proposed); `NOT NULL` intent and the JSON rule stay review questions | **review only** |
| SD11 | One request, one transaction, and nothing waits inside it | requirement | timeout and lock are configuration facts a checker reads (proposed); transaction span is a review question on every handler | **review only** |
| SD12 | A deleted row is gone | trade-off; an erasure request is honoured: requirement | the Conventions declaration is a grep (proposed); the default is a review question on every delete path. For a soft delete the question is *which written policy keeps this row, and what ends it* | **review only** |
| SD13 | The database is private to its service, and is tested as the real thing | convention | privacy is a credential fact (no second role on the database), read from 032's secret declaration (proposed); the real-engine rule is a CI fact: the test job starts the real engine or data-access tests do not run | **review only** |
## Messaging standard

Rules from [`055-messaging.md`](055-messaging.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| AM1 | A message is a CloudEvent, under this profile | convention | **schema-decided** under `job-contract-conformance`: ten `validity` cases against `envelope.schema.json`. Past tense is the one half the schema cannot tell and stays a review question | gated¹⁰ |
| AM2 | The transport is not the contract | trade-off | whether the transport fits resists a checker and is the review question: *what does this message need that the table or an HTTP `POST` does not give it*. SD13's credential check covers the shared-table half | **review only** |
| AM3 | Delivery is at-least-once, and the consumer is idempotent | requirement | **decided by the `delivery` corpus**: deliver the sequence, count the effects, under a live harness (proposed). **One case is a verified detector**: the same id from two sources, which a consumer keyed on id alone collapses to one effect | **review only** |
| AM4 | A message is produced in the transaction that caused it | requirement | resists a boundary gate honestly: transaction sharing is a call-graph fact (PC4). The observable half (change without message, message without change, each provoked) is a live test | **review only** |
| AM5 | Failure is bounded and visible | requirement | the dead-letter shape is schema-checkable (proposed); the rest is review | **review only** |
| AM6 | Work outside a request is a consumer, in a worker | requirement | **static check with no false positives**: no `setInterval`/ticker/cron in the request-serving entrypoint, by `check-no-timers` (proposed); the worker image is built, started and published like any other image | **review only** |
| AM7 | A webhook leaving is a signed CloudEvent | convention; the signature: requirement | **decided by the `signing` corpus**: computed signature values an implementation reproduces byte for byte, held by `check-corpus-coverage` in each module that lists the corpus (proposed) | **review only** |
| AM8 | A webhook arriving is verified, recorded, and then processed | requirement | the rejections are `signing` corpus cases; the re-envelope dedupe is a `delivery` case; the order of the four steps is a review question, and resists a checker: order inside a handler is a call-graph fact (PC4) | **review only** |
## Workers standard

Rules from [`035-workers.md`](035-workers.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| WK1 | There are two worker models, and the trigger picks one | trade-off | the timer half is AM6's `check-no-timers` (proposed); the relay's placement and the boot path are review questions | **review only** |
| WK2 | A worker is packaged as the platform packages everything, and a job is not an image | convention | the image set is read from the CI catalog calls (a migrate image and a jobs image where one-shot jobs exist, a pool image where per-event jobs exist); the one-repository rule is a credential fact (one database's credential in one repository's deployables), checkable once credentials are declared per image (proposed); the three-reasons rule is review | **review only** |
| WK3 | One pool per service by default; partitioning is a measured optimisation | trade-off | resists a checker: whether a measurement justifies a partition is judgment. Review question: the recorded reason | **review only** |
| WK4 | The one-shot's interface is one command, and it constructs the invocation | convention | **decided by the `one_shot` corpus** against the repository's one-shot image, under a live harness (proposed): nine cases, each an exit code and a run-record outcome | **review only** |
| WK5 | The runner is the platform's, and it satisfies seven verbs | convention | the rendered runner configuration is compared to the contract's settings per runner (proposed); a runner that cannot satisfy a verb is a review finding | **review only** |
| WK6 | The declaration is rendered to the runner at deployment, and the rendered form is an artifact | convention | every periodic declaration has a rendered counterpart in the deployment output and the two agree: a diff, once the renderer exists (proposed) | **review only** |
| WK7 | A worker exposes what scales it and what stops it | convention | the metric names and the log fields are checkable against the 040 shape (proposed); the readiness meaning is review | **review only** |
| WK8 | A worker's configuration and credential are the least its jobs need | requirement | a credential fact, checkable once credentials are declared per image (proposed); SD13's row covers the shared-database half | **review only** |
## Jobs standard

Rules from [`057-jobs.md`](057-jobs.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| JB1 | A job is a function from an input to an outcome | convention | the declaration's shape is **schema-decided** under `job-contract-conformance` (twelve `declarations` cases, the name grammar included); the `keys` and `policies` parts need a runtime and are the product suite's; "knows nothing of its trigger" is a review question, and resists a checker | **review only** |
| JB2 | Every job has a key and a declared duplicate policy, and no run repeats an effect silently | requirement; which policy: trade-off | **decided by the `keys` and `policies` corpus parts**, under a live harness (proposed): five key derivations, eight run sequences. **Two cases are verified detectors**: an implementation that acts before claiming fails `at-most-once-crash-between-act-and-record` and its sibling and passes everything else; an implementation that ignores `valid_for` fails exactly the two validity-window cases. Whether a declared `idempotent` job's effect really has a dedup handle stays a review question | **review only** |
| JB3 | Every job declares its class beside its code | convention | **schema-decided**: twelve declaration cases, eight of them rejections each naming its rule; the worker's refusal to load an undeclared job is a `one_shot` corpus case, under a live harness (proposed); every `job-declaration.json` in the repository validates against the schema under `job-contract-conformance`, and a repository with none passes | **review only** |
| JB4 | A run ends in one of five outcomes, and each has an owner | convention | the enumeration is in `run-record.json` and the exit mapping in `exit-codes.json`; that `unknown` rows are resolved is a review question, and resists a checker: resolving one is an owner's act | **review only** |
| JB5 | Every run leaves a record, and the record is the authority | convention | the table shape is checkable against the storage profile by `check-storage-profile` (proposed); the log fields against the OC4 block; the authority claim is review | **review only** |
| JB6 | Single-flight is enforced by the job, whatever runs it | requirement | a held lock ending `skipped` is a `one_shot` corpus case, under a live harness (proposed); that the lock is taken before any work is review | **review only** |
| JB7 | Every job has a deadline, honours cancellation, and a long job resumes | requirement | the checkpoint-and-resume behaviour is a `one_shot` corpus case, under a live harness (proposed); one-transaction-per-batch is a review question | **review only** |
| JB8 | For a periodic job, absence is the failure | requirement | the declaration requires `stale_after` on every periodic job (schema); the alert itself is platform configuration read from the declaration, by a check over the rendered stack (proposed) | **review only** |
| JB9 | A job produces through the outbox and reads only its own service's database | requirement | AM4's and SD13's rows; SD13's read of the secret declaration (proposed) holds the database half | **review only** |
| JB10 | A backfill is a long, single-flight, on-demand, idempotent job, and never a migration | convention | SD4's expand-only gate, `check-migrations` (proposed), keeps data movement out of `migrate`; the rest is review | **review only** |
## Blob storage standard

Rules from [`026-blob-storage.md`](026-blob-storage.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| BS1 | The S3 API is the storage protocol, behind a boundary module | convention | the profile's configuration half is readable (`BLOB_ENDPOINT`, `BLOB_REGION`, `BLOB_BUCKET` declared per SC3); the boundary-module half **resists a checker honestly**: a gate reading source for an SDK type would be the PC4 violation. Review question on every diff that imports the client | **review only** |
| BS2 | One bucket per service per environment, private, reachable from the service alone | requirement | bucket configuration facts a checker reads from the platform: public-access block on, no anonymous ACL or policy, website hosting off, endpoint on the private network or under a policy admitting the service's credential alone, by `check-bucket-posture` (proposed); the one-credential rule is WK8's and SD13's credential check | **review only** |
| BS3 | The key is tenant, entity and object id, and carries nothing else | convention | **schema-decided** under `job-contract-conformance`: twelve `keys` cases against `key.schema.json`, and the `references` cases' two key equalities as runner checks | gated¹⁰ |
| BS4 | The application stores a reference, and the row is the source of truth | convention | **schema-decided** for the shape (`object-reference.schema.json`, closed, fourteen `references` cases), plus the two equalities the corpus states (key tail is the id, key head is the tenant); that the row genuinely owns the object is a schema review question once a checker reads foreign keys (proposed) | **review only** |
| BS5 | Reads are served by the server, by object id, after the authorization check | requirement | decided by the `reads` corpus against a live service, under a live harness (proposed), which is the product suite's and not `job-contract-conformance`'s: every served case expects the bytes, so an implementation answering a redirect fails all six served cases; that the boundary module has no URL-returning operation is a grep and a review question on every diff touching it | **review only** |
| BS6 | Uploads pass through the server, which verifies what the client declared | requirement | the policy is **schema-decided** (`upload-policy.schema.json`, ten `policies` cases, one of which refuses a read lifetime under any name); the sequence is decided by the `uploads` corpus against a live service, under a live harness (proposed). **One case is a verified detector**: a declared `image/png` over PDF bytes with size and checksum agreeing. An implementation that trusts the declared type, or sniffs and silently overwrites it, stores it and fails exactly that case; every `upload-policy.json` in the repository validates against the schema under `job-contract-conformance`, and a repository with none passes | **review only** |
| BS7 | What one person uploads for another is scanned before it is served | requirement | the posture is **schema-decided**: `others` without `scan` does not validate; the gate is decided by the `reads` corpus, under a live harness (proposed). **One case is a verified detector**: a stored object with `scan: pending` for a permitted subject in the right tenant. An implementation treating the verdict as advisory serves it and fails exactly that case | **review only** |
| BS8 | Deleting the row deletes the object, and the purge job catches what slips | requirement | the outbox-and-delete sequence and the three purge findings are `uploads` corpus cases; the purge job's declaration is JB3's schema; the lifecycle rule is a bucket configuration fact. That the row delete and the outbox write share a transaction **resists a boundary gate**, exactly as AM4's does | **review only** |
| BS9 | Encryption at rest is on, and versioning follows the store's role | requirement | bucket configuration facts (default encryption, versioning state) readable by the same `check-bucket-posture` (proposed); the version-id rule is a review question on the boundary module | **review only** |
| BS10 | The key prefix is a convenience; the row and the check are the boundary | requirement | decided by the `reads` corpus: another tenant's row with a valid grant, and a missing tenant context, are each refused; the enumeration form (every tenant's objects requested in every other tenant's context) is a live gate in SD6's shape (proposed) | **review only** |
## JSON document storage standard

Rules from [`027-json-document-storage.md`](027-json-document-storage.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| DS1 | The relational store is the system of record, and a document store is admitted by declaration | trade-off | **schema-decided** for the declaration under `job-contract-conformance`: sixteen `admissions` cases against `admission.schema.json`, with the profile, schema-version, credential and index judgments as runner checks; that a store exists without an admission is a credential fact (a document-store connection variable in a service's configuration with no admission beside it) checkable once credentials are declared per image (035 WK8), by WK8's read (proposed); whether the stated reason is true is a review question; every `document-store-admission.json` in the repository validates against the schema under `job-contract-conformance`, and a repository with none passes | **review only** |
| DS2 | A document store is derived or primary, and most are derived | trade-off | the role's conditional fields are schema-decided (four `admissions` rejections); the profile's admitted roles are a runner cross-check; **whether a derived store is genuinely rebuildable resists a checker** and is the first review question on every admission | **review only** |
| DS3 | Which structured-data rules transfer, and which do not | convention | each transferred rule is gated by its own row above where a gate exists; the authored-query half **resists a clean gate for SD1's reason**: a gate reading source for a mapper is the PC4 violation. It stays the review question *can I paste this into the engine's shell?* | **review only** |
| DS4 | A document is identified and scoped the way a row is | convention; the isolation fields: requirement | `id_source` is schema-decided; the leading-index rule is a runner check over the admission (one `admissions` case); the enumeration gate is SD6's, walking the admission instead of a catalog, in the same suite (proposed); that the engine's identifier is not in use is a sample of documents against the envelope plus the review question | **review only** |
| DS5 | Every document carries the envelope | convention | **schema-decided** under `job-contract-conformance`: ten `envelopes` cases against `document-envelope.schema.json`, with the scoped-needs-tenant and size-ceiling judgments as runner checks against the case's collection; one case is recorded as passing because a 24-hex engine identifier is a well-formed nanoid and no schema can tell them apart | gated¹⁰ |
| DS6 | The schema lives in the documents, and a reader honours a version window | requirement | **decided by the `evolution` and `rollouts` corpus parts**: eight reader cases and four release sequences, under a live harness (proposed). **One case is a verified detector**: a current-version document carrying an unknown optional field, which a reader that closes its schema refuses while passing the other seven | **review only** |
| DS7 | A rewrite is a backfill job, and the declaration is applied at deployment | convention | the credential split is a runner check on the admission (two distinct names) and a credential fact per image once declared (WK8); that `documents.declare` runs as a deployment step is readable from the deployment's step order (035 WK6's renderer); that no script rewrites documents is a review question, and resists a checker | **review only** |
| DS8 | A derived store is rebuilt by a job, its freshness is watched, and it is not backed up | convention | the three job names and `backup: rebuild` are schema-decided; the reconcile job's `stale_after` is JB8's alert read from its own declaration; the drill is 028's row; **that the projection is the only writer resists a checker** and is a review question | **review only** |
| DS9 | An engine is admitted by a storage-profile entry | convention | the admission's engine enumeration and the profile's keys are asserted equal by the runner; the profile's admitted roles are a runner check (one `admissions` case); the native-type half is a catalog check per engine, alongside SD7's `check-storage-profile` (proposed) | **review only** |
| DS10 | A document is not a blob, and a blob is not a document | convention | the ceiling is schema-decided (`maximum: 262144`, one `admissions` rejection) and the over-ceiling document is a runner check (one `envelopes` case); that the writer refuses rather than truncates, and that no field carries base64 file content, are review questions; the base64 half resists a checker, because a string field can hold anything | **review only** |
## Backup and recovery standard

Rules from [`028-backup-and-recovery.md`](028-backup-and-recovery.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| BR1 | Every stateful backing service a service owns carries a recovery declaration | convention | **schema-decided** for the declaration's shape under `job-contract-conformance`: sixteen `declarations` cases, with the four arithmetic relations as runner checks; that every store the configuration attaches appears in it is a review question until a checker (proposed) compares the declaration to the declared configuration variables (030 SC3); every `recovery-declaration.json` in the repository validates against the schema under `job-contract-conformance`, and a repository with none passes | **review only** |
| BR2 | The role decides whether there is a backup, and the engine's mechanism is the backup | requirement | the role and kind rules are **schema-decided**: a derived store with retention or a drill, a primary store with a rebuild, a cache declared primary, a relational store under snapshot are all rejections in the `declarations` part; that a store declared derived is genuinely rebuildable, and that no job of the service dumps a table, are review questions, and each resists a checker | **review only** |
| BR3 | The backup credential is not the service's credential | requirement | — resists a repository-side checker honestly: where a credential lives is a fact about the platform's configuration and the destination's policy, not about the repository. The recovery image standing alone is readable from the CI catalog calls (035 WK2's row); the rest is a review question on the deployment | **review only** |
| BR4 | Restore is exercised, and a stale drill blocks a deployment | requirement | **decided by the `drills` corpus**, under a live harness (proposed): five `freshness` cases and three `objectives` cases; one freshness case separates an implementation reading the newest succeeded row from one reading the newest row of any outcome. The deployment gate is a blocking deployment-step job with a run record, so it is gated in every service that puts it in its deployment order; the alert is platform configuration read from the declaration, as JB8's is | **review only** |
| BR5 | Backups are encrypted, out of the source's failure domain, and retained between a floor and a ceiling | requirement | encryption and failure domain are **schema-decided**; the two retention relations and the cadence relation are **arithmetic rules the runner checks**, each with its own rejection case; that the declared failure domain is the deployed one is BR3's review question again, and resists a checker: the deployed domain is a platform fact no repository holds | **review only** |
| BR6 | Erasure survives a restore | requirement | the entry is **schema-decided**, seven `ledger` cases. The replay is **decided by the `restore` scenario**, under a live harness (proposed), and **both restore cases are verified detectors**: an implementation that reports ready before replaying fails exactly the at-readiness case; one that reads the ledger from the restored table fails both. That the table row shares the erasure's transaction is a call-graph fact (PC4) and stays a review question | **review only** |
| BR7 | A restore is a deployment | convention | the order is observable at the boundary: the restore case asserts the schema is at the release's version when replay runs and that erased rows are absent at readiness. It is the same `restore` scenario, under a live harness (proposed); the audit event is 080 AE5's enumeration; the reconciliation of post-`as_of` effects is a review question on the runbook | **review only** |
| BR8 | The runbook is in the repository, and the drill runs it | convention | the path's presence is a file-exists check beside the schema (proposed, same job); that the runbook's steps and the drill's steps are the same steps resists a checker and is the review question stated in the rule | **review only** |
## Secrets standard

Rules from [`032-secrets.md`](032-secrets.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| SE1 | A secret reaches a process as configuration does, and never through a vendor SDK | convention | the absent-at-start half is SC3's lifecycle corpus case and WK4's `one_shot` case (`missing variable exits 78`); the no-fetch half **resists a checker honestly**: a call-graph fact PC4 keeps a gate away from. Review question: *what process talks to the secret store, and is it the application?* | **review only** |
| SE2 | Every secret is declared, and the declaration is the source of truth | convention | **schema-decided** under `job-contract-conformance`: thirteen `declarations` cases, with unique names and one credential per backing service as runner checks; every `secret-declaration.json` in the repository validates against the schema in the same job, and a repository with none passes; the environment-vs-declaration diff is a live check in `job-image-starts`: `check-secret-declaration` (proposed); that no process opens the file is a call-graph fact (PC4) and stays a review question | **review only** |
| SE3 | A secret's name states its subject and its kind | convention | **static and decidable** (proposed): the `secretName` pattern over every variable the declaration and `.env.example` list (fifteen `names` cases, one recorded as passing because the grammar cannot know a subject is vague); whether the subject names a real backing service is a review question | **review only** |
| SE4 | No secret value enters the repository, at any point in its history | requirement | **the gate is `job-secret-scan`**: gitleaks over every commit the event judges, and `check-secret-locations` over every tracked file it judges (a tracked `.env` path, a value on a secret name in `.env.example`, a Dockerfile `ENV` or `ARG`, a compose credential to a host the project does not start, a repository-side allow-list). The job proves both halves against the fourteen `forbidden_locations` cases before it judges, the low-entropy detector included. A pull request is blocked on what it introduces; the standing state blocks under `fail_on_existing`. Host push protection is an organisation setting an owner enables. Review-only until repositories call the job, which is each repository's gate (proposed) | **review only** |
| SE5 | A secret is never in an image, a log line, a URL or an error body, and it is recognised by declaration | requirement | the Dockerfile half is **a grep with no false positives** (`ENV`/`ARG` naming a secret-grammar variable), `check-secret-locations` under `job-secret-scan`, three `forbidden_locations` cases; the log half is the `redaction` corpus against a running emitter, under a live harness (proposed), which is the product suite's, **one case a verified detector**: a passphrase-shaped secret a shape-filtering redactor misses. The URL and error-body halves are HA3's problem+json validation plus review | **review only** |
| SE6 | One credential per backing service per service, the least per image, and platform-issued before static | requirement | the migrate-alone rule is **schema-decided**; the one-credential count is a runner check over the declaration (corpus case); the image set against `images` is checkable (proposed) once credentials are declared per image, which this declaration is (the row WK8 and SD13 were waiting on); platform-before-static is a review question on each `issued_by: static` | **review only** |
| SE7 | Every secret has an owner and a maximum age, and rotation never needs a code change | requirement | the age and mode are schema-decided; the freshness comparison is four `rotation` corpus cases and, live, a check reading the platform store's rotation dates against the declaration, by `check-secret-freshness` (proposed); that the procedure is followed rather than worked around is review | **review only** |
| SE8 | A leak is answered by rotation first, investigation second, and an audit event, and never by rewriting history | requirement | the event shape is **decided by `leak_response` corpus cases** against `contracts/audit/event.schema.json` plus the no-value scan; the order of operations and the handover rotation are review questions, stated as such, and each resists a checker: both are an operator's acts | **review only** |
| SE9 | Local development and the pipeline use their own secrets, and `.env.example` is the contract | requirement | the `.env.example`-matches-declaration diff is a static check beside SE2's (proposed); the compose admission is two `forbidden_locations` cases, decided by `check-secret-locations` under `job-secret-scan`: a credential to a host the compose project does not start is the finding; that a development credential grants nothing outside the developer's machine is review | **review only** |
| SE10 | The store renders into the environment through the runtime's own mechanism, and there is one store per platform | convention | the mapping's names against the declaration is the same gate as `.env.example`'s (SE2, SE9); a value in the mapping is SE4's scanner; that the mechanism is one from the table and that the application process holds no store credential are review questions (a call-graph and a platform fact, PC4), and each resists a checker. Which implementations meet the four properties is [`../solutions/032-secrets.md`](../solutions/032-secrets.md)'s and carries a date, not a gate | **review only** |
## Feature flags standard

Rules from [`038-feature-flags.md`](038-feature-flags.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| FF1 | OpenFeature is the evaluation API, and the provider is configuration | convention | **resists a checker at its own level**: whether domain code imports a provider is a fact about source, and a gate reading source for it is the PC4 violation. The observable halves are live: the startup line names the provider (`job-image-starts`, proposed), and `/readyz` stays `200` with the provider unreachable (SC6's gate) | **review only** |
| FF2 | Every flag is declared in the repository, and the declaration says what exists | convention | **schema-decided** for the file: fifteen `declarations` cases. **One `evaluation` case is a verified detector**: a provider holding a flag no declaration names, which an implementation that asks the provider first answers from the provider and passes every other case. Disjointness is an intersection of two committed sets: `check-flag-names` (proposed); every `flag-declaration.json` in the repository validates against the schema under `job-contract-conformance`, and a repository with none passes | **review only** |
| FF3 | A flag has one of three kinds, and every kind has an end | convention | the kind-conditional fields are **schema-decided**; both horizons and the date comparison are decided by the `expiry` corpus part, ten cases, **two of them verified detectors**: a sweep with no forward ceiling on `review_by` fails exactly the century-date case. One bounding `review_by` from `created` rather than from the reading date fails exactly the long-lived-but-recently-reviewed case, by `check-flag-declarations` (proposed), static over one committed file. That a kind was chosen honestly is a review question | **review only** |
| FF4 | Every boolean flag defaults to `false`, and evaluation failure returns the default | requirement | the boolean default is **schema-decided**. **One `evaluation` case is a verified detector**: the provider unavailable, which a fail-open implementation answers `true` and passes every case in which the provider is up. A call-site default disagreeing with the declaration is an `evaluation` finding case. The `evaluation` part runs under a live harness (proposed). Whether a non-boolean default is the shipped variant is a review question | **review only** |
| FF5 | A flag is not authorization | requirement | **decided by the `gating` corpus**: four cases, under a live harness (proposed). **One is a verified detector**: flag on and permission denied, which an implementation treating the flag as authorization serves and passes the other three. `check-flag-names` (FF2's) catches a flag name in the permission set | **review only** |
| FF6 | The evaluation context is the platform's id vocabulary, and nothing personal travels in it | requirement | **schema-decided** by `evaluation-context.schema.json` at the platform hook: ten `contexts` cases, including the key denylist, the `@`-in-value rule and a nested object. The denylist catches spellings and not the property, so *would this attribute identify a person* stays the review question on every new attribute, and resists a checker | **review only** |
| FF7 | Flags are evaluated by the server, and the browser receives an evaluated set | requirement | the served document is **schema-decided** (four `evaluated_sets` cases) under `job-image-starts`; the no-credential half is WC2's `check-bundle-config` grep (proposed) for a provider hostname or SDK key in the build output. That the client renders from the set rather than evaluating rules is a review question | **review only** |
| FF8 | Every evaluation is observable on the span, and none is a log line at volume | convention | the attribute names are checkable against the semantic conventions where the propagation corpus runs live, in the product suite, under a live harness (proposed); the no-line-per-evaluation rule is a review question on every diff that logs | **review only** |
| FF9 | Flag state lives with the provider, and the provider is attached by configuration | convention | the Conventions declaration is a grep (proposed); the credential half is the per-image credential fact WK8's row waits on. That no bespoke flag machinery or provider has grown beside the service is a review question. The refused shape is defined by what a value can do rather than by a file a checker could name | **review only** |
| FF10 | An experiment assigns deterministically, records exposure once, and ends with a decision | convention | the `experiments` corpus part decides determinism and once-per-subject recording against a repository's assigner, under a live harness (proposed); that the event goes through the outbox is AM4's row; the decision is a review question at expiry | **review only** |
| FF11 | A flag is removed in one change, and the sweep that finds an overdue one is a job | convention | the CI half is `check-flag-declarations` (FF3's, proposed); the job's declaration is JB3's schema and its staleness is JB8's alert. A declaration with no call site resists a checker honestly: a grep for the name finds the common case and misses a generated accessor. It stays a review question | **review only** |
## Notifications standard

Rules from [`058-notifications.md`](058-notifications.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| NF1 | A notification is a message to a person, through a channel, about an event | convention | — resists honestly: whether a message is to a person or to a rota is judgment. Review question: *who is the recipient's identity record, and which event caused this* | **review only** |
| NF2 | The pipeline is three jobs and two messages, under 055 and 057 | convention | the job declarations are JB3's schema and WK2's image set; `status-events.json` fixes the event types and transitions; that decide writes rows and messages in one transaction is AM4's call-graph question, and resists a checker (PC4) | **review only** |
| NF3 | The record is the source of truth for *did we tell them*, and it is the service's | convention | **schema-decided** under `job-contract-conformance`: the `records` cases, each against the schema it names, `notification.schema.json` among them, including the address, body, missing-provider, missing-reason and security-by-preference rejections. Log fields are checkable against the OC4 block; the alert is platform configuration | gated¹⁰ |
| NF4 | The recipient is a public id, and the address is resolved at send time | convention | the no-address half is schema-decided (closed property set); `channelAddress` shape is schema-decided; the verified rule is decided by three `decide` cases. That the send job resolves rather than caches the address is a review question, and resists a checker: it is a call-graph fact (PC4) | **review only** |
| NF5 | Two classes, declared categories, and consent per category per channel | requirement | **decided by three corpus parts**, the behaviour cases under a live harness (proposed): `category-declaration.schema.json` and `preference.schema.json` for the declarations, eight `decide` cases for consent and the switch, nine `unsubscribe` header cases and four endpoint cases. **One endpoint case is a verified detector**: an implementation that withdraws consent on `GET` fails `a-get-on-the-unsubscribe-link-changes-nothing` and passes everything else. Whether a category's class was chosen honestly is a review question; every `category-declaration.json` in the repository validates against the schema under `job-contract-conformance`, and a repository with none passes | **review only** |
| NF6 | The security floor notifies regardless of preference | requirement | **decided by the `decide` corpus, and its case is the verified detector**, under a live harness (proposed): `a-preference-cannot-suppress-the-security-floor` fails an implementation that treats `security` as one more transactional category and channel-switches it, which passes every other case. The schema refuses a `security` row suppressed by preference and a `security` preference row. That the product's list of privileged roles is complete is a review question | **review only** |
| NF7 | Suppression is a state on the address, and erasure leaves nothing | requirement | five `decide` cases (bounce on the floor and on optional, complaint on each class, erased subject) and the `channelAddress` schema. That the status-event consumer sets suppression is a live test against the webhook endpoint (proposed) | **review only** |
| NF8 | Templates are files in the repository, rendered at send time in the recipient's locale and zone | convention | locale and zone formats are schema-decided (two `records` rejections); the render-in-CI rule is a test job a checker can see exists: `check-templates` (proposed); purity of the render and the limits table are review questions | **review only** |
| NF9 | Authorization is checked at render time, and links require authentication | requirement | **decided by the `render_authorization` corpus**: four cases including the required-field refusal, under a live harness (proposed). Link targets and token lifetimes are a review question on every template | **review only** |
| NF10 | Repeats collapse, optional is rate-limited, and quiet hours are the recipient's | convention | **decided by the `decide` corpus**, under a live harness (proposed): seven cases, including the Berlin/Los Angeles pair at one instant that fails an implementation evaluating quiet hours in UTC or the server's zone | **review only** |
| NF11 | The provider is behind one adapter, and a vendor swap is configuration | convention | the credential placement is WK8's credential fact; the webhook handling is AM8's `signing` and `delivery` corpora; the no-SDK rule **must not** be gated, because a checker reading imports is the PC4 violation, so it resists a checker and is the review question | **review only** |
| NF12 | The in-app channel is the service's API, with cursor paging and SSE | convention | HA4's pagination and HA1/HA2's SSE rows cover the API shape; the `in_app` schema rules (no provider, `read_at`) are `records` cases; that the list is the truth and the stream a hint is a review question, and resists a checker | **review only** |
## Data subject rights standard

Rules from [`082-data-subject-rights.md`](082-data-subject-rights.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| DR1 | The data inventory is the precondition, and it is a declaration | requirement | **schema-decided** for the declaration (eight `inventory` cases) and **catalog-decided** for completeness: the `coverage` corpus part enumerates tables the way 025 SD6's gate does and names the undeclared table, the unknown column, the dangling `via`, the duplicate membership entry and the column with no tombstone, by `check-data-inventory` (proposed); every `data-inventory.json` in the repository validates against the schema under `job-contract-conformance`, and a repository with none passes | **review only** |
| DR2 | Both rights are request resources under one status machine | convention | the resource is **schema-decided** under `job-contract-conformance` (seven `requests` cases: each status requires and forbids its fields); the `transitions` part decides the open-request `200`, the cancellation rules and the download route in the product suite, under a live harness (proposed); that the deadline alert is wired is platform configuration read from the request table | **review only** |
| DR3 | The export: a job-built package, tenant-bounded, delivered as a blob | convention; tenant-bounded: requirement | the manifest is **schema-decided** (four `export` manifest cases); the package contents are decided by the `export` build cases — file list, counts, column sets — against a repository's builder, in the same job (proposed); whether an `export: false` has one of the three admitted reasons is a review question | **review only** |
| DR4 | Erasure is a grace period, then a job that walks the inventory in order | requirement; the grace period: convention | the treatment order and the tenant-and-membership boundary are **decided by the `erasure` corpus** (`entries-are-treated-children-before-parents`, `erasure-is-bounded-by-tenant-…`); the grace mechanics by the `transitions` dispatch cases, under a live harness (proposed); that suppression runs first and revocation runs last is a sequence a boundary does not show, and stays a review question | **review only** |
| DR5 | Three treatments, and anonymisation is an allowlist | requirement | **decided by the `erasure` corpus, and two cases are verified detectors**, under a live harness (proposed): an implementation that scrubs identifying columns by name fails exactly `anonymise-is-an-allowlist-not-a-denylist`, and one that deletes every dependent row fails exactly `audit-rows-survive-and-only-the-target-is-redacted`; the retain and purge cases cover the rest. Whether a treatment is the right one for its data and whether a basis is real are judgments | **review only** |
| DR6 | A legal hold suspends deletion, is audited, and is visible | requirement | **decided by the `hold` corpus** (four lifecycle sequences), under a live harness (proposed), and the `held` conditionals of `request.schema.json`; that a hold is reviewed is a review question, stated as one | **review only** |
| DR7 | Every erasure leaves two records: the audit event and the ledger entry | requirement | the `result` requirement is **schema-decided** (`a-completed-erasure-without-its-result-is-rejected`); that the two writes share the last batch's transaction is a call-graph fact PC4 keeps out of a gate, so it resists a checker and is the review question on the job | **review only** |
| DR8 | A tenant leaving takes its subjects' data with it | requirement | the row-level half is the same enumeration SD6's gate (proposed) performs and the same treatments the `erasure` corpus decides; the one-database half is an operator runbook, and that it exists is a review question | **review only** |
## Security baseline standard

Rules from [`085-security-baseline.md`](085-security-baseline.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| SB1 | Base images are pinned by digest, and the checker reads `FROM` | requirement | **static and decidable with no false positives**: an extension of `check-ci-conformance` PIN reading every `FROM` in every Dockerfile against `base-image.schema.json`'s grammar, by `check-ci-conformance` FROM (proposed); thirteen `from-lines` corpus cases, one a verified detector for a checker that reads only the first `FROM` | **review only** |
| SB2 | Every repository scans its dependencies and its images, and an acceptance expires | requirement | the entry shape is **schema-decided** by `acceptance.schema.json` read from each scanner's native file: `check-scan-acceptances` (proposed); the calendar half is two `scan-acceptance` corpus cases; `job-osv-scan` and `job-go-govulncheck` exist, `job-image-scan` is proposed between `job-image-build` and `job-image-starts`. Whether a reason is true stays a review question | **review only** |
| SB3 | Every response carries the header set for its class, and the start check asserts it | requirement | **live and cheap**: `job-image-starts` already requests `/readyz`; asserting the API-class set on that response and the document-class set on `/` is one more assertion in a job every repository calls (proposed). Twenty-one `headers` corpus cases, **two verified detectors**: `X-Frame-Options` without `frame-ancestors`, and HSTS without `includeSubDomains`. A header delegated to the edge is declared in Conventions and is a live check against the deployed environment, and whether it is actually set there is the review question | **review only** |
| SB4 | TLS on every hop that leaves a private network, and the platform holds the certificate | requirement | the protocol floor and cipher profile are observable from outside with one handshake per listener (proposed live check); a private key in an image is a secret-scanning finding under the secrets standard; whether a hop declared private is private **resists a checker honestly** and stays the review question on the Conventions entry | **review only** |
| SB5 | Unauthenticated and authentication routes are rate limited, and the refusal is HA7's | requirement | the refusal shape is 050 HA7's corpus case under a live harness; that a limit exists on an unauthenticated route is a live test that sends more than the floor (proposed); the error-report intake's 1/s bound is a named class of that floor (090 WC5); whether the floors were chosen rather than defaulted is a review question, and so is whether a network limit left to the edge has an origin no request reaches around it | **review only** |
| SB6 | Input is validated by schema at the boundary and bounded in size | requirement | the size bounds and the unknown-field refusal are live behaviour cases under the same harness as HA6/HA7 (proposed); that the schemas the service enforces are the ones the document publishes is HA2's unfixable half and stays a review question | **review only** |
| SB7 | `SECURITY.md` and `security.txt` state the channel, the commitment and the scope | convention | **schema-decided** by `security-md.schema.json` over the sections a checker extracts, by `check-security-md` (proposed); six corpus cases; `security.txt` presence and `Expires` within a year are a live request against the started image; that the channel is monitored is a review question | **review only** |
| SB8 | Every release carries a CycloneDX SBOM per image | convention | presence is a release fact: `job-version-release` can assert one asset per image the run built (proposed); that it was generated from the image rather than the source is a provenance fact the job itself controls once it generates it | **review only** |
| SB9 | Least privilege is already stated, and the process in the image runs unprivileged | requirement | `USER` is read from the same file SB1's checker reads, in the same pass, by the same extension (proposed); not yet in the corpus and this row says so; the writable-filesystem half is a runtime configuration fact | **review only** |
| SB10 | Security events are audited and notified under the standards that own them | requirement | — a pointer rule; enforced by the rows it points at, so it resists a gate of its own | **review only** |
## Web estate standard

Rules from [`091-web-estate.md`](091-web-estate.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| WE1 | A surface belongs to one of three classes, and the class fixes its identity posture | convention | — **resists a checker**: which class a surface is in is an arrangement of processes and hosts, and a gate reading source to decide would be the PC4 violation. Review question: *what identity does this surface hold, and which population can reach it* | **review only** |
| WE2 | The host convention is the class boundary, and the class is decidable from the name | convention | a per-repository host declaration checked against the edge configuration and the certificate list (proposed). The declaration does not exist yet; until it does the review question is *which zone is this host in, and could a product cookie reach it* | **review only** |
| WE3 | The front door is a built directory, not a service, and it has environments | convention | **the one to build first, and mostly already named**: the WC2 static check of the build output (proposed `check-bundle-config`) applies to the front door's directory unchanged, and the served document validates against its schema. This standard adds one live assertion on the same origin: no `Set-Cookie` on any response (proposed) | **review only** |
| WE4 | Content is data in the repository, and nothing is live without a build and a record | convention | a build from a clean checkout with the network closed proves the build reads only the repository, a job shared with WE5 (proposed). That the diff is *readable as prose* is a review question | **review only** |
| WE5 | Every surface is maintainable from its repository alone | convention | the test is a job (proposed) — clean checkout, build, gates, no other access — and it stays review-only until such a job exists; a gate running with the pipeline's own access would not be asking the question | **review only** |
| WE6 | The seams are the existing contracts, named, and no other route crosses one | convention | — **resists a checker**: a route between surfaces is visible only in deployment topology. The front door's half is reviewable in its build output (no form action pointing at the product's API, no personal field on the sign-up link), and that is the review question | **review only** |
| WE7 | An automated actor on any surface is a workload identity | requirement | the pipeline half is 032's gate: a static deploy credential in the CI secret store where the host accepts federation is a finding there. The borrowed-session half resists a checker; review question: *whose name is on the audit event this automation writes* | **review only** |
| WE8 | Campaign pages live in the front door's zone | convention | the same host declaration as WE2, once it exists (proposed): a front-door build deployed to a host declared product is the finding. Until then, review | **review only** |
## Tenant hostnames standard

Rules from [`092-tenant-hostnames.md`](092-tenant-hostnames.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| TH1 | A tenant is an authentication boundary, and a role is an authorization boundary within one | requirement | — **resists a checker**: where a decision is made is architecture. Review question: *where does this handler get its tenant, and could a request have supplied it* | **review only** |
| TH2 | Before login the hostname chooses the tenant; after login it only agrees | requirement | the agreement half is a live behaviour case: a session for tenant A presented on tenant B's host is refused (proposed, with TH3). That nothing reads `Host` as an authorization input resists a checker for PC4's reason and is TH1's review question | **review only** |
| TH3 | A host that names no tenant is `404` at the edge, and the four invalid cases each have one answer | convention | **the one to build first, with TH4, as one live check**: request an unknown host and require `404` with no `Set-Cookie`; present a tenant-A session to a tenant-B host and require `403` and the audit event (proposed) | **review only** |
| TH4 | The session cookie is host-only, and `Domain=` is never set | requirement | **observable from outside**: a login response's `Set-Cookie` either carries `__Host-` and no `Domain=` or it does not, in the shape 060 AU7's own cookie check takes (proposed) | **review only** |
| TH5 | One callback host per topology, and the session lands on the tenant host without the browser holding a token | convention | the observable half (no token in any URL the browser is redirected through) is a 090 WC1 corpus case, not a new gate. That the handle is single-use and bound to the host is a behaviour case (proposed): redeem it twice and require the second to fail | **review only** |
| TH6 | Subdomains are covered by a pre-issued wildcard, and a custom domain walks a state machine the product implements | trade-off; one tenant per hostname: requirement | the declaration half is 057's gate — the job exists, `periodic`, with `stale_after`. The transitions are a fixture against a fake zone (proposed); the drift case needs a customer's DNS to move and stays review | **review only** |
| TH7 | No certificate is ever requested for a host the tenant table does not hold | requirement | a periodic comparison of certificate transparency for the product's zones and ACME account against the tenant table (proposed); any certificate naming a host the table does not hold is the finding. Review-only until that job exists | **review only** |
| TH8 | A tenant host is `noindex`, on the header and in the document | convention | a header check on every tenant-host response in the shape 085 SB3's start check already asserts its header set (proposed): one more header, on hosts of one class | **review only** |
## Billing standard

Rules from [`075-billing.md`](075-billing.md).

| # | Rule | Kind | Enforced by | Status |
|---|---|---|---|---|
| BL1 | The catalog is a file in the repository, and the provider is provisioned from it | convention | **schema-decided** for the file. The corpus fixture is validated against `catalog.schema.json` by `job-contract-conformance`, which also checks the two cross-references the schema cannot express: a plan missing a declared metric, a plan listing an undeclared capability. A product catalog is the same two checks over that product's committed file, by `check-billing-catalog` (proposed). That the provider was provisioned from it and not edited by hand is BL6's finding; a price typed into content is a review question | **review only** |
| BL2 | The subscription is a projection of an append-only ledger | convention | the closed sets and the single `pending_change` are **schema-decided**; the fold is **decided by the corpus**: the plan before the last upgrade, the pending downgrade, the last and first day of a cancelled period, the superseded cancellation, two of them verified detectors. The `INSERT`/`SELECT`-only grant is AE6's grant check (proposed) applied to a second table | **review only** |
| BL3 | An entitlement is one of four kinds, and nothing is per user | convention | ids are **static and decidable**: every declared id matches `^[a-z][a-z0-9_]*$` and intersects neither the permission set nor the flag declaration , an extension of RB2's `check-permission-names` (proposed); a per-user entitlement is a schema rejection; no-ceiling-is-not-zero and a quota at its ceiling are corpus cases. That a term is genuinely unchecked is a review question | **review only** |
| BL4 | The check is a pure function, run in a fixed order, and its decision carries a reason | convention | **decided entirely by the decision corpus**: twenty-eight cases across seven operations, loaded by `job-contract-conformance`. **One corpus case is a verified detector for the cache rule**: the same capability inside and then outside a grace period with no row between, which a cache keyed on the ledger alone answers twice. The problem shape is schema-decided against `problem.schema.json` and the extension def. Purity and the request-path order each resists a checker, because a gate reading source for either is the PC4 violation, and stay review questions | **review only** |
| BL5 | One provider adapter, chosen by configuration | convention | the startup line names the adapter (`job-image-starts`, proposed) and the credential half is WK8's per-image fact. Whether domain code imports the SDK is a fact about source and resists a checker at its own level; that no card field posts to our server is a review question on every payment route | **review only** |
| BL6 | Provider events arrive as webhooks and are reconciled by a job | requirement | the endpoint order is 055's corpus, under a live harness (proposed); the duplicate-event rejection is a corpus case; the job's declaration is JB3's schema and its staleness JB8's alert. That a disagreement became a finding and not a quiet row is a review question on the job's body | **review only** |
| BL7 | Plan changes are made in the product, under stated policies | convention | the timings and the over-quota rule are **corpus-decided**, under a live harness (proposed): the pending downgrade before and after its effective time, the exceeded quota after it. A dashboard change is BL6's finding. That a route deletes nothing to fit a plan is a review question | **review only** |
| BL8 | A trial is a subscription state with an end date | convention | the trial-contributes-the-full-plan and expired-trial-is-suspended cases are in the corpus; the job's declaration is JB3's schema; the Conventions declaration is a grep (proposed). That the notification category exists is NF5's row | **review only** |
| BL9 | Sign-up creates the tenant, its first administrator and its subscription in one transaction | requirement | resists a checker honestly: one transaction is a property of a code path, and a gate proving it would read source. The observable half (a tenant row with no subscription row) is a proposed schema invariant under SD10 (a foreign key the migration carries) | **review only** |
| BL10 | Money events are audit events, and billing history is exportable | convention | the event-per-row is AE8's transaction test and AE5's floor check (proposed) over the `subscription.*` permissions; the inventory entries are DR1's schema. That the retention basis is genuine is a review question | **review only** |
| BL.1 | One corpus judges every implementation of `entitlementsFor` | requirement | `job-contract-conformance` running [`../contracts/billing/entitlements.json`](../contracts/billing/entitlements.json). Static, and it needs no service: the catalog, the ledger, the checks and the rejections. **It decides the one thing nothing else can, that an implementation in one language and an implementation in another return the same decision**, because both read this file rather than each other. Each product still executes the function itself | gated¹⁰ |
