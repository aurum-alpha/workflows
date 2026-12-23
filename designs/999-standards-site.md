# Design: the standards site

A static website, built from this repository at one commit, that lets a reader
browse the standards and see the state of every rule. It takes the number of
the ledger, because the ledger is the register it renders.

## Status

building

## What it answers

The site states no rule. It renders rules that exist and reports what gates
and tests already measure.

| Source | What the site takes from it |
|---|---|
| Charter, "The law" | An unenforced rule must be visibly unenforced. The site shows every rule's enforcement level. |
| Charter, "Three kinds" | A requirement that is review only is the first candidate for a gate. The site lists those rules on one page. |
| Charter, "Non-compliance is tracked where the code is" | This repository holds no list of who complies. Each implementation publishes its own report. |
| [`999-enforcement.md`](../standards/999-enforcement.md) | The register: one row per rule, with its kind, its mechanism and its enforcement level. |
| Charter D2 | A relative link resolves. The site build fails on one that does not. |
| Charter D12 | Every rule states its kind. The site reads the kind where `tools/check-rule-kinds` reads it. |
| [`000-platform.md`](../standards/000-platform.md) PC3 | A contract is stated in artifacts. The site shows the schemas and the corpora beside the prose. |
| [`000-platform.md`](../standards/000-platform.md) PC5 | A package conforms to the specification. The conformance report is the output of that corpus run. |
| [`010-ci.md`](../standards/010-ci.md) 12, 17, 18, 19 | The build and the publish are catalog jobs, called from the one `ci.yml`. The publish job ships the bytes the build job made. |
| [`010-ci.md`](../standards/010-ci.md) 13 | Every page names the version and the commit it was built from. |

## How it works

### One source, one model, one site

```text
this repository, at one commit
  README.md  AGENTS.md  standards/  solutions/  designs/
  contracts/  .github/workflows/job-*.yml  dependency-versions.json
        |
        |  tools/render-standards-model      (Python, standard library)
        v
  model.json                                 (a build output, never committed)
        |
        |  site/                             (Astro, built with pnpm)
        v
  a directory of static files  ----------->  GitHub Pages

each reference implementation, at one release
  tools/check-corpus-coverage --report  -->  conformance.json, a release asset
                                                   |
                         the site build fetches it |
                                                   v
                                        the implementation pages
```

Three properties hold the design together.

- **The Markdown files stay the source.** The site reads them where they are.
  No file moves, and no document gains a header for the site's benefit.
- **The model is derived, and nobody edits it.** A tool reads the structured
  parts of the documents and writes one JSON file. The site reads that file.
- **A state is measured at build time.** No document carries a count. The
  site computes every total from the model, the way a gate measures again on
  every run.

### What the site carries

The site is about this repository. It carries the charter, the agent
standard, the standards, the registers, the designs, the contracts and the
job catalog. It does not carry `docs/plans/`.

Its first release shows this repository alone. The implementation pages
follow when a reference implementation is public.

### Why Markdown stays the source

A rule here is an argument: what it prevents, what it costs, why the
alternative fails. That is prose, and JSON holds prose badly. A person reads
the rule on GitHub, an agent reads it in a session, and a client reads the
vendored copy after handover. All three read Markdown with no tool.

The parts that are data are already JSON. The schemas, the corpora and the
vocabulary live under `contracts/`.

The remaining structured parts are tables and fixed lines inside the
documents. They are regular enough to parse today, and
`tools/check-rule-kinds` already parses two of them. The work is to close the
last loose cells and gate their form. "Changes to the sources" lists each one.

### What the model holds

| Entity | Fields | Read from |
|---|---|---|
| Standard | number, prefix, document, slug, title, what it covers | the index table in `README.md`, and each document's title |
| Rule | id, document, line, title, kind, anchor | each `###` rule heading and its `Kind:` line |
| Ledger row | id, document, rule id, clause, title, kind, mechanism, tier, footnotes, and its mark: a proposed gate, a stated resistance, both or neither | `standards/999-enforcement.md` |
| Capability | name, form, document, the rule ids it names | the capability roster in `000-platform.md` |
| Contract | directory, standard, schemas, other files, each corpus and its parts | `contracts/` |
| Case | id, contract, corpus, part, `valid`, RFC labels, what judges it | each corpus and its `judged_by` map |
| Register | document, standard, title, the rule ids it cites | `solutions/` |
| Design | document, number, slug, title, status | `designs/` |
| Catalog job | name, file, capability, language, role, each input and whether it is required | each `job-*.yml`, its `# aurum-job:` line and its `workflow_call` inputs |
| Pin | group, name, an exact version or a floor and a ceiling, `same_as` | `dependency-versions.json` |

The model also carries the commit and the `.version` it was built from. It
carries no count. A contract's standard is the one its corpora name. A
directory with no corpus takes the standard whose slug it shares.

The model's shape is a schema at `site/model.schema.json`. The model tool
validates its own output against it. A document the tool cannot parse is a
finding, and the build fails.

### The states the site shows

Two axes. The site never merges them into one score.

| Axis | States, in order | Measured from |
|---|---|---|
| Definition | listed: a roster row with no document | the roster |
| | written: a document with numbered rules | `standards/` |
| | contracted: a schema and a corpus exist | `contracts/` |
| Enforcement, per rule | review only, audit only, gated, mixed | the ledger's Status cell |
| | proposed gate named, resistance stated, or neither | the ledger's Enforced by cell |
| Implementation, per release | the corpora a library answers for | the library's conformance report |
| | the cases its tests name, against the current corpus | the report and `contracts/` |

A standard's state is the list of its rules' states. The site shows the
distribution as a bar and a table. It does not reduce a standard to one word.

### The pages

| Page | Shows |
|---|---|
| Introduction | The site root. Why the site exists, in plain words, for a reader who is not an engineer, what each tab holds, and a key to the four enforcement levels. |
| Standards | The definition and enforcement state of every standard in one table, then the charter. A link to the charter lands on its text, below the table. |
| A standard | The document, rendered. Each rule heading carries its kind, its enforcement level and its mechanism from the ledger. |
| A rule | A stable address for a citation. `060 AU5` resolves to a URL, and the URL lands on the rule. |
| Enforcement | Every row of the ledger, filtered by standard, kind and enforcement level. The filter lists a standard by its number, then its title. Each row has its own address. One preset lists each requirement that is review only. |
| What is next | Every rule with a proposed gate, grouped by the gate it names. |
| A contract | The schemas, the corpus parts and each case, with the RFC sections it asserts. |
| RFC index | Every RFC a case labels, by section, with the cases that assert it. |
| CI jobs | Every job in the shared catalog, its capability, its language and its inputs. |
| Solutions | Each register, linked from the rules it cites. |
| Designs | Each design and its status. |
| Implementations | One page per reference implementation, from its own report. |

The introduction says why the site exists, in plain words. Most of a
product's decisions are settled by standards already, and the site shows
which of them a machine checks. It is a tab of its own, so a reader who is not
an engineer lands on prose, and the table waits one tab along. It is the site's own content, in
`site/src/introduction.md`, and no standard carries it. It states no rule and
no count. `tools/check-doc-style` reads it with the documents.

A tab is named for its subject, in a word a reader knows without the
repository's vocabulary. The ledger's rows are the Enforcement page, and the
job catalog is the CI jobs page. `/ledger/` and `/catalog/` forward to them,
with the query string and the anchor kept.

The Enforcement filter is a small script over the embedded model. Another
sets the anchor offset to the sticky header's height, which changes as the
header wraps on a narrow screen. The site ships no client framework. Search is
a static index built after the pages.

### Analytics

The site counts visits with Google Analytics 4, in the organisation's
existing property and web stream. Its reports tell the site apart by
hostname. The measurement ID is configuration, public by design, because it
ships in every page that loads the tag.

- **Nothing loads before consent.** A banner asks first, and accepting and
  declining carry equal weight. The tag is fetched only on acceptance.
  Advertising storage stays denied under Consent Mode v2 whatever the visitor
  chooses.
- **The choice is reversible.** A footer link reopens the banner. Declining
  after accepting turns analytics off and deletes its cookies.
- **Only the served site reports.** The banner's script acts on the site's
  own hostname alone. A local build or a pull request's artifact, served
  anywhere else, loads nothing. One artifact is built and proved on the pull
  request and deployed unchanged, so the switch sits in the page, not in the
  build.
- **No ID, no analytics.** A build without a measurement ID renders no
  banner, no footer link and no tag.

### The brand

The site takes its brand from the package the organisation's design system
publishes under the `@aurum-alpha/*` scope. No brand file is committed here.

- **Tokens and fonts.** Every page imports the package's `styles.css`. The
  site's own stylesheet holds layout, and reads every colour, font and size
  from a token.
- **The chrome is the package's.** Every page's header is its `SiteHeader`,
  on Midnight Brief, with the logo and the navigation as plain links. Every
  footer is its `SiteFooter`, and its small print names the version and the
  commit.
- **A document is set as prose.** A rendered document sits inside
  `.aa-prose`, and the package's prose stylesheet styles it. That gives the
  measure, the heading and body faces, and the rule under each `h2`. A table
  takes the DataTable's form, in a box that scrolls, so a wide table never
  widens the page. The site writes no prose styles of its own.
- **Components, rendered at build time.** The pages use the package's
  document-tier React components: `SiteHeader`, `SiteFooter`, `Badge`,
  `Callout`, `Breadcrumbs`. Astro renders them to HTML, and none is
  hydrated. The rules plugin renders the same `Callout` and `Badge` to
  markup for each rule's state.
- **The enforcement levels keep the brand's signal meanings.** Gated is good,
  mixed is data, audit only is risk, and review only is a problem. A kind takes
  the strategy family, which no level uses. Each mark meets 4.5:1 contrast.
- **The files a page loads.** The build copies brand files from the
  installed package into its output. They are the logo lockups, the
  favicons, the social image and the fonts' licence texts. Every page links
  the favicons and names the social image as its `og:image`. The build
  removes any script that no built file loads, because Astro builds a
  renderer's client bundle even when nothing hydrates.

The package is restricted. A token with `read:packages` installs it, and
the workflow token reads it in CI. A pull request from a fork has no such
token, so the site is not built for one.

### Links

A relative link between `.md` files becomes a link between pages. A link to a
file the site renders, such as a schema, becomes a link to that page. A link
to any other file becomes a link to that file on GitHub at the built commit.
A link that resolves to nothing fails the build.

### The conformance report

A reference implementation says what it answers for. This repository reads
that statement and holds none of its own.

`tools/check-corpus-coverage` already decides the facts. It reads
`contracts/ANSWERS` and finds each case id in the test tree. With `--report`
it also writes them down:

```json
{
  "schemaVersion": 1,
  "repository": "<owner>/<name>",
  "version": "1.4.0",
  "commit": "0123abc",
  "corpora": [
    {
      "path": "http/corpus.json",
      "named": ["problem-minimal-ok", "problem-no-type"],
      "not_named": []
    }
  ]
}
```

`contracts/platform/conformance-report.schema.json` judges the file.
`job-version-release` attaches it to the GitHub release as
`conformance.json`. The job takes release assets through its `artifacts`
input today.

The site build finds the implementations by a repository topic,
`aurum-reference-implementation`. A repository sets the topic on itself. So
calling the gate and taking the topic are the two acts that put a repository
on the site, and both happen in that repository.

The site compares the case ids in a report with the corpus at the built
commit. A case the corpus gained after the release shows as not yet answered.
That makes a stale vendored corpus visible without any repository's list.

An implementation does three things, and all three are in its own
repository:

- It carries the topic.
- Its CI runs `tools/check-corpus-coverage --report`.
- Its release attaches `conformance.json`, through the `artifacts` input of
  `job-version-release`.

A module that carries `contracts/ANSWERS` and one test per case id needs no
other change.

The build reads public release assets with no credential. A private
repository is not on the site, whatever topic it carries.

**What the report claims.** A release names each listed case in a test, and
that release passed its own CI. It does not claim that a product built on the
library conforms. The implementation page says so in its first paragraph.

### Build and publish

- `site/` is a Node unit. It carries its own `.node-version`, exact pins and
  the canonical script names.
- The build is a catalog job, `job-build-js-astro.yml`. The command it owns
  is `astro build`. The site's configuration runs
  `tools/render-standards-model` before anything renders. That one command
  derives the model and builds the pages, and a finding of the model tool
  fails it.
- The publish is a catalog job, `job-pages-publish.yml`. It restores the
  directory the build job made, packs it into the artifact Pages reads, and
  deploys it to GitHub Pages. It installs nothing and builds nothing.
- Both are called from `ci.yml`. The build runs on every pull request from
  this repository, so a broken link or an unparsed ledger row turns `ci-ok`
  red.
- The publish runs on the same pull requests, inside `ci-ok`, so the path to
  the artifact is proved before a merge needs it. The deploy step runs on the
  default branch alone.
- A pull request from a fork skips both. Every check that reads the
  documents and the contracts still runs on it. The condition reads where
  the change came from, not the branch it targets.
- A push that a later commit has passed deploys nothing. Pages takes one
  deployment at a time, so an older run that waited would otherwise replace
  a newer site.
- A merge to the default branch is the one thing that rebuilds the site. The
  build reads the conformance reports that exist at that moment. Each
  implementation page names the release its report came from.
- The site is served at `https://standards.aurumalpha.com/`. That is the
  custom domain this repository's Pages site carries, so the site sits at the
  root of it. `https://aurum-alpha.github.io/workflows/` redirects there.
- The address is configuration. The site URL is
  `https://standards.aurumalpha.com` and the base path is `/`, and `SITE_URL`
  and `SITE_BASE` override them for one build.
- The footer of every page names `.version` and the commit.

### Changes to the sources

Changes 1 to 4 and 10 each close a cell that a tool cannot yet read with
certainty. Each is a check on the document's form, in the checker that
already reads the document. Changes 5 to 9 are single edits. Nothing holds
them after they land, because nothing can drift.

1. **The ledger's Status cell takes a closed vocabulary**: `gated`,
   `audit only`, `review only`, `mixed`, each with an optional footnote mark.
   A row that says more says it in its Enforced by cell or a footnote.
   `tools/check-rule-kinds` holds it.
2. **A review-only row names its proposed gate or states that it resists.**
   The charter requires this already. The form becomes fixed: the mechanism
   followed by `(proposed)`, or the word `resists` with the reason.
   `tools/check-rule-kinds` holds it, and fails a row that marks neither.
3. **Every ledger row carries an id that is unique in the ledger.** The
   charter states the form, and the table below repeats it.
   `tools/check-rule-kinds` holds it.
4. **A corpus names its standard.** Beside `contract`, each corpus carries
   `standard`, the document number. Most contract directories share a slug
   with a standard, and `tenancy` and `ratelimit` share none.
   `tools/check-contract-conformance` holds it.
5. **`tools/check-corpus-coverage` gains `--report`.** The verdict does not
   change. The tool writes what it already decides.
6. **The charter gains one sentence** under "Non-compliance is tracked where
   the code is". It says a reference implementation publishes its own
   conformance report, and that the site reads it.
7. **`README.md` lists `site/`** under "What is here".
8. **GitHub Pages is enabled** for this repository, with GitHub Actions as
   the source. That is a repository setting, and an owner sets it.
9. **The index in `README.md` loses its Enforcement column.** The column is
   a hand-written summary of the ledger. The site computes that summary, and
   the index links to it. `tools/render-standards-model` holds that an index
   row has four cells, so the column does not come back.
10. **A case names the rules it asserts**, in a `rules` list beside `rfc`.
    This lands after the site is live. The site then shows, for each rule,
    the cases that hold it. `tools/check-contract-conformance` holds that
    each id names a rule.

The form of a ledger row's id:

| The row | Its id | Example |
|---|---|---|
| The first row of a numbered rule | the rule's id, as today | `18`, `AU5` |
| A further clause of a numbered rule | the rule's id and a letter | `18b` |
| A row with no numbered rule in its document | the standard's prefix, a full stop, a number | `AU.2` |
| The same, in the CI standard | `CI`, a full stop, a number | `CI.7` |

An id is never reused and never moves, like a document's number.

Nothing else changes. No standard is rewritten, renumbered or split.

### Build order

The work in this repository lands in this order, one issue and one pull
request for each step:

1. The ledger's closed vocabulary and the row ids, each a gate. Built.
2. `tools/render-standards-model` and the model schema. Built.
3. `site/` with the home page, the standard pages and the ledger page, built
   in `ci.yml` and not yet deployed. Built.
4. The publish job, Pages enabled, and the Enforcement column removed from
   the index. Built.
5. The contract, RFC, catalog, solutions and designs pages. Built.
6. The `standard` field on each corpus, the `--report` flag and the report
   schema. Built.
7. The implementation pages.
8. The `rules` list on each case, and the cases shown for each rule.
9. Every review-only row rewritten to the proposed-gate form, and that form
   made a gate. Built.

Steps 1 to 5 are the first release, and need nothing from any other
repository. Steps 6 to 8 follow when an implementation is public.

## Decisions

**The rules as JSON documents, with the prose rendered from them.** Not
taken. The argument is the largest part of a rule, and a JSON string is a
poor place to write and review it. The writing gate reads Markdown. GitHub
renders Markdown, and a vendored copy stays readable with no tool.

**The ledger as a JSON file, with its table generated.** Not taken. The table
has one shape in every section, so a parser reads it whole. A generated
table is a second copy, and it needs a gate to stay equal to the first. The
same gate on the table's form costs less and removes nothing a reader uses.

**YAML front matter on each document.** Not taken. The charter says a
document has no preamble and no status header. GitHub renders front matter as
a table above the title. The number, the prefix and the title are in the
index already, and a second copy drifts.

**A committed `model.json`.** Not taken. It is a build output. A committed
copy is stale after the first edit that forgets it.

**A documentation theme that owns the content tree.** Not taken. Such a theme
expects the documents under its own directory, with its own front matter. The
pages that matter most here are the derived ones, and a theme has no shape
for them. Plain Astro with one layout carries both.

**The design system made public, so a fork can build the site.** Not
taken. Its repository holds the brand's delivery templates and their
history, and a public repository publishes both. The value here is the
Markdown and the JSON, which every fork's pull request still checks. The
site is one more rendering of them.

**GitHub's built-in Jekyll build.** Not taken. It runs outside `ci.yml`, so
`ci-ok` cannot gate it, and it renders documents only.

**A Python site generator.** Not taken. The checkers are Python, and the
model tool is too. The site needs components and a build pipeline, and Node
and pnpm are pinned here already.

**The site in its own repository.** Not taken. The model reads the tree at
one commit. A second repository builds from a fetch, and a pull request that
breaks the site passes its own checks.

**A list of reference implementations in this repository.** Not taken. The
charter keeps that list out. A topic the repository sets on itself gives the
same result with no name written here.

**This repository cloning each implementation and measuring it.** Not taken.
The implementation's own CI holds the test tree and already runs the checker.
A second measurement can disagree with the first.

**An address derived from a ledger row's title.** Not taken. It needs no
change to the ledger. A reworded title then moves the address, and every
link to the row breaks without a failure.

**A scheduled rebuild.** Not taken. It shows a release within a day. It
also gives `ci.yml` a second trigger, and most runs rebuild a site that has
not changed.

**A rebuild dispatched by the releasing repository.** Not taken. It shows a
release at once. Each implementation then holds a credential that can start
a workflow in this repository.

**The `rules` list on every case before the site is live.** Not taken. It
edits every corpus, and the site is useful without it. It is a later step.

**The working papers under `docs/plans/` on the site.** Not taken. They are
not doctrine, and a page on the site reads as if it were.

**One domain for every project site, on the organisation's Pages site.** Not
taken. GitHub serves each project site under the organisation site's domain,
at `/<repository>`, but only once a repository named for the organisation
exists to carry it. A domain on this repository needs no second repository,
and puts the site at the root of its own subdomain.

**A credential that lets the build read a private implementation.** Not
taken. A public page then shows the state of code its reader cannot open.

**The Enforcement column kept, with a check that holds it equal to the
ledger.** Not taken. A value a tool can derive needs no hand-written copy,
and the check costs more than the column is worth.

**One score per standard.** Not taken. A single word hides which rule is
unenforced, and that is the fact the site exists to show.

## Per language

The report has one shape in every language. What differs is where
`tools/check-corpus-coverage` finds the tests that name a case id. It
chooses by the manifest at the module's root.

| Language | Manifest | Test files read |
|---|---|---|
| Go | `go.mod` | `*_test.go` |
| TypeScript | `package.json` | `*.test.ts` and `*.test.tsx` under `src/`, and `.ts` files under `test/` and `tests/` |
| PHP | `composer.json` | `.php` files under `tests/` |

No language forces a departure. A repository with more than one manifest is
read over all of them, and it writes one report.

## Open questions

None.
