# Design: The Standards Site

The standards site is a static website that is built from this repository at
one commit. A reader uses it to browse the standards and to see the state of
every rule. This design has the number of the enforcement table, `999`, because
the site shows that table.

## Status

building

## What It Answers

The site states no rule. It shows the rules that exist, and it reports what the
gates and the tests already measure.

| Source | What the site takes from it |
|---|---|
| Charter, "The Law" | When a rule is not enforced, a reader must be able to see that. The site shows the enforcement level of every rule. |
| Charter, "How the Kind and the Enforcement Level Combine" | A requirement that is review only is the first candidate for a gate. The site lists those rules on one page. |
| Charter, "Adopting the Standards in a Repository" | This repository holds no list of who complies. Each implementation publishes its own report. |
| [`999-enforcement.md`](../standards/999-enforcement.md) | The enforcement table has one row for each rule, with its kind, its mechanism and its enforcement level. |
| Charter D2 | A relative link must lead to a file that exists. The site build fails on a link that does not. |
| Charter D12 | Every rule states its kind. The site reads the kind in the same place as `tools/check-rule-kinds` reads it. |
| [`000-platform.md`](../standards/000-platform.md) PC3 | A contract is stated in files that a tool can read. The site shows the schemas and the conformance test cases beside the prose. |
| [`000-platform.md`](../standards/000-platform.md) PC5 | A package conforms to the specification. The conformance report is the result of running the conformance test cases. |
| [`010-ci.md`](../standards/010-ci.md) 12, 17, 18, 19 | The build and the publish are shared CI jobs, and the one `ci.yml` calls both. The publish job publishes the same bytes that the build job made. |
| [`010-ci.md`](../standards/010-ci.md) 13 | Every page names the version and the commit from which it was built. |

## How It Works

### One Source, One Model, One Site

The site is built in two steps. A tool first reads this repository and writes a
*model*, which is one JSON file that holds the structured facts from the
documents. The site is then built from the model and the documents.

A *reference implementation* is a library that implements contracts from this
repository and runs their conformance test cases. Each one publishes its own
report, and the site build fetches it.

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

The design depends on three properties.

- **The Markdown files remain the source.** The site reads them in their
  present location. No file moves, and no document gains a header for the
  benefit of the site.
- **The model is derived, and nobody edits it.** A tool reads the structured
  parts of the documents and writes one JSON file. The site reads that file.
- **A state is measured when the site is built.** No document contains a count.
  The site computes every total from the model, in the same way that a gate
  measures again on every run.

### What the Site Contains

The site is about this repository. It contains the charter, the agent standard,
the standards, the acceptable solutions lists, the designs, the contracts and
the shared CI jobs. It does not contain `docs/plans/`.

The first release of the site shows only this repository. The implementation
pages are added when a reference implementation is public.

### Why Markdown Remains the Source

A rule in this repository is an argument. It states what the rule prevents,
what the rule costs, and why the alternative fails. An argument is prose, and
JSON is a poor format for prose. A person reads the rule on GitHub, and an
agent reads it in a session. A new owner reads the copy in its own repository
after the repository changes owner. All three can read Markdown without a tool.

The parts that are data are already stored as JSON. The schemas, the
conformance test cases and the vocabulary are under `contracts/`.

The remaining structured parts are tables and lines of a fixed form inside the
documents. They are regular enough for a tool to read today, and
`tools/check-rule-kinds` already reads two of them. The remaining work is to
give the last irregular table cells a fixed form, and to add a gate that checks
the form. "Changes to the Sources" lists each change.

### What the Model Holds

In this table, a *test case file* is one JSON file of conformance test cases. A
*part* is one list of cases in that file. The field named tier holds the
enforcement level of the row.

| Entity | Fields | Read from |
|---|---|---|
| Standard | number, prefix, document, slug, title, what it covers | the index table in `README.md`, and the title of each document |
| Rule | id, document, line, title, kind, anchor | each `###` rule heading and its `Kind:` line |
| Enforcement table row | id, document, rule id, clause, title, kind, mechanism, tier, footnotes, and its mark: a proposed gate, a stated resistance, both or neither | `standards/999-enforcement.md` |
| Capability | name, form, document, the rule ids that it names | the capability roster in `000-platform.md` |
| Contract | directory, standard, schemas, other files, each test case file and its parts | `contracts/` |
| Case | id, contract, test case file, part, `valid`, RFC labels, what judges it | each test case file and its `judged_by` map |
| Acceptable solutions list | document, standard, title, the rule ids that it cites | `solutions/` |
| Design | document, number, slug, title, status | `designs/` |
| Shared CI job | name, file, capability, language, role, each input and whether it is required | each `job-*.yml`, its `# aurum-job:` line and its `workflow_call` inputs |
| Pin | group, name, an exact version or a floor and a ceiling, `same_as` | `dependency-versions.json` |

The model also contains the commit and the `.version` from which it was built.
It contains no count. The standard of a contract is the one that its test case
files name. When a directory has no test case file, its standard is the one
with the same slug.

A schema at `site/model.schema.json` defines the form of the model. The model
tool validates its own output against that schema. When the tool cannot read a
document, it reports a finding, and the build fails.

### The States That the Site Shows

The site measures states on separate axes. For example, it shows whether a
standard is defined separately from whether its rules are enforced. The site
never merges the axes into one score.

| Axis | States, in order | Measured from |
|---|---|---|
| Definition | listed: a roster row with no document | the capability roster |
| | written: a document with numbered rules | `standards/` |
| | contracted: a schema and a test case file exist | `contracts/` |
| Enforcement, for each rule | review only, audit only, gated, mixed | the Status cell of the enforcement table |
| | a proposed gate is named, a resistance is stated, or neither | the Enforced by cell of the enforcement table |
| Implementation, for each release | the test case files for which a library answers | the conformance report of the library |
| | the cases that its tests name, compared with the current test case file | the report and `contracts/` |

The state of a standard is the list of the states of its rules. The site shows
the distribution as a bar and as a table. It does not reduce a standard to one
word.

### The Pages

| Page | What it shows |
|---|---|
| Introduction | This page is the site root. It states why the site exists, in plain words, for a reader who is not an engineer. It also states what each tab contains, and it explains the four values: gated, mixed, audit only and review only. |
| Standards | One table shows the definition and enforcement state of every standard. The charter follows. A link to the charter leads to its text, below the table. |
| A standard | The document is shown as a web page. Each rule heading has the kind, the enforcement level and the mechanism of the rule, from the enforcement table. |
| A rule | Each rule has a stable address for a citation. `060 AU5` has a URL, and that URL opens the rule itself. |
| Enforcement | Every row of the enforcement table is shown, and a reader can filter by standard, kind and enforcement level. The filter lists a standard by its number, then its title. Each row has its own address. One preset lists each requirement that is review only. |
| What is next | Every rule with a proposed gate is listed, grouped by the gate that it names. |
| A contract | The page shows the schemas, the parts of the test case files, and each case with the RFC sections that it asserts. |
| RFC index | Every RFC that a case labels is listed by section, with the cases that assert it. |
| CI Jobs | Every shared CI job is listed, with its capability, its language and its inputs. |
| Solutions | Each acceptable solutions list is shown, and the rules that it cites link to it. |
| Designs | Each design is listed with its status. |
| Implementations | Each reference implementation has one page, which is built from its own report. |

The introduction states in plain words why the site exists. Existing standards
already settle most of the decisions that a product requires, and the site
shows which of them a machine checks. The introduction has its own tab, so a
reader who is not an engineer first sees prose. The table is on the next tab.

The introduction is the site's own content, in `site/src/introduction.md`, and
no standard contains it. It states no rule and no count.
`tools/check-doc-style` reads it together with the documents.

A tab is named for its subject, with a word that a reader knows without
learning the vocabulary of this repository. The rows of the enforcement table
are on the Enforcement page, and the shared CI jobs are on the CI Jobs page.
The addresses `/ledger/` and `/catalog/` forward to those two pages, and the
query string and the anchor are kept.

The filter on the Enforcement page is a small script that reads the model,
which is embedded in the page. Another script sets the anchor offset to the
height of the sticky header. That height changes when the header wraps on a
narrow screen. The site sends no client framework to the browser. Search uses a
static index, which is built after the pages.

### Analytics

The site counts visits with Google Analytics 4. It uses an existing analytics
property and web stream of the organisation that publishes the site. The
reports distinguish this site by its hostname. The measurement ID is
configuration and not a secret. It is public by design, because every page that
loads the analytics tag contains it.

- **Nothing loads before consent.** A banner asks first, and it gives equal
  weight to accepting and declining. The tag is fetched only after the visitor
  accepts. Advertising storage stays denied under Consent Mode v2, whatever the
  visitor chooses.
- **The visitor can change the choice.** A link in the footer opens the banner
  again. When a visitor accepts and later declines, analytics is turned off and
  its cookies are deleted.
- **Only the published site reports.** The script of the banner acts only on
  the site's own hostname. A local build, or the artifact of a pull request,
  loads nothing when it is served anywhere else. One artifact is built and
  tested on the pull request, and it is deployed unchanged. The switch is
  therefore in the page and not in the build.
- **Without a measurement ID, the site has no analytics.** A build without the
  ID contains no banner, no footer link and no tag.

### The Brand

The site takes its brand from a design system package that is published under
the `@aurum-alpha/*` scope. No brand file is committed to this repository.

- **Tokens and fonts.** A *token* is a named design value, such as a colour or
  a size. Every page imports `styles.css` from the package. The site's own
  stylesheet contains the layout, and it reads every colour, font and size
  from a token.
- **The header and the footer come from the package.** The header of every page
  is the package's `SiteHeader`, on the brand colour Midnight Brief. It
  contains the logo, and the navigation as plain links. The footer of every
  page is the package's `SiteFooter`, and its small print names the version and
  the commit.
- **A document is styled as prose.** A document page places its text inside
  `.aa-prose`, and the prose stylesheet of the package styles it. That
  stylesheet sets the line length, the typefaces for headings and text, and the
  line under each `h2`. A table has the form of the package's DataTable, in a
  box that scrolls. A wide table therefore never makes the page wider. The site
  has no prose styles of its own.
- **Components are rendered when the site is built.** The pages use React
  components from the document tier of the package: `SiteHeader`, `SiteFooter`,
  `Badge`, `Callout`, `Breadcrumbs`. Astro renders them to HTML. No component
  is *hydrated*, which means that no script makes it interactive in the
  browser. The rules plugin renders the same `Callout` and `Badge` to markup
  for the state of each rule.
- **The enforcement levels keep the brand's signal meanings.** Each signal
  colour of the brand has a meaning. Gated is good, mixed is data, audit only
  is risk, and review only is a problem. A kind uses the strategy family of
  colours, which no level uses. Each mark has a contrast of at least 4.5:1.
- **The files that a page loads.** The build copies brand files from the
  installed package into its output. They are the logo lockups, the favicons,
  the social image and the licence texts of the fonts. Every page links the
  favicons and names the social image as its `og:image`. The build also removes
  any script that no built file loads. This step is necessary because Astro
  builds the client bundle of a renderer even when nothing is hydrated.

Access to the package is restricted. A token with `read:packages` can install
it, and in CI the workflow token reads it. A pull request from a fork has no
such token, so the site is not built for one.

### Links

A relative link between `.md` files becomes a link between pages. A link to a
file that the site shows, such as a schema, becomes a link to that page. A link
to any other file becomes a link to that file on GitHub, at the commit that was
built. When a link leads to nothing, the build fails.

### The Conformance Report

A reference implementation states which conformance test cases it answers for.
This repository reads that statement and stores none of its own.

`tools/check-corpus-coverage` already determines the facts. It reads
`contracts/ANSWERS`, which lists the test case files that the implementation
answers for. It then finds each case id in the test tree. With `--report` it
also writes the result to a file:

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

`contracts/platform/conformance-report.schema.json` defines the valid form of
the file. `job-version-release` attaches the file to the GitHub release as
`conformance.json`. The job already accepts release assets through its
`artifacts` input.

The site build finds the implementations by a repository topic,
`aurum-reference-implementation`. A *topic* is a label on a GitHub repository.
A repository sets the topic on itself. Two actions therefore put a repository
on the site: it calls the gate, and it sets the topic. Both actions happen in
that repository.

The site compares the case ids in a report with the test case file at the
commit that was built. A case that was added after the release is shown as not
yet answered. A reader can therefore see that an implementation has an outdated
copy of the cases, and no repository has to keep a list.

An implementation does three things, and all three are in its own repository:

- It has the topic.
- Its CI runs `tools/check-corpus-coverage --report`.
- Its release attaches `conformance.json`, through the `artifacts` input of
  `job-version-release`.

A module that contains `contracts/ANSWERS` and one test for each case id needs
no other change.

The build reads public release assets without a credential. A private
repository is not on the site, whatever topic it has.

**What the report claims.** The report claims that a release names each listed
case in a test, and that the release passed its own CI. It does not claim that
a product built on the library conforms. The implementation page states this in
its first paragraph.

### Build and Publish

- `site/` is a Node project. It has its own `.node-version`, exact version pins
  and the canonical script names.
- The build is a shared CI job, `job-build-js-astro.yml`, and the command that
  it runs is `astro build`. The configuration of the site runs
  `tools/render-standards-model` before anything is rendered. That one command
  therefore derives the model and builds the pages. A finding of the model tool
  makes the command fail.
- The publish is a shared CI job, `job-pages-publish.yml`. It restores the
  directory that the build job made, and packs it into the artifact that Pages
  reads. It then deploys the artifact to GitHub Pages. It installs nothing and
  builds nothing.
- `ci.yml` calls both jobs. The build runs on every pull request from this
  repository. A broken link, or a row of the enforcement table that the tool
  cannot read, therefore makes the required check `ci-ok` fail.
- The publish job runs on the same pull requests, inside `ci-ok`. The path to
  the artifact is therefore tested before a merge needs it. The deploy step
  runs only on the default branch.
- A pull request from a fork skips both jobs. Every check that reads the
  documents and the contracts still runs on it. The condition reads where the
  change came from, and not the branch that it targets.
- When a later commit is already on the default branch, the earlier push
  deploys nothing. Pages accepts one deployment at a time. Without this
  condition, an older run that had waited would replace a newer site.
- Only a merge to the default branch rebuilds the site. The build reads the
  conformance reports that exist at that moment. Each implementation page names
  the release that its report came from.
- The site is served at `https://standards.aurumalpha.com/`. That is the custom
  domain of this repository's Pages site, so the site is at the root of the
  domain. `https://aurum-alpha.github.io/workflows/` redirects there.
- The address is configuration. The site URL is
  `https://standards.aurumalpha.com` and the base path is `/`. `SITE_URL` and
  `SITE_BASE` override them for one build.
- The footer of every page names `.version` and the commit.

### Changes to the Sources

Changes 1 to 4 and 10 each give a fixed form to a cell that a tool cannot yet
read with certainty. Each is a check on the form of the document, in the
checker that already reads the document. Changes 5 to 9 are single edits. No
check covers them after they are merged, because their result cannot become
inconsistent.

1. **The Status cell of the enforcement table accepts a closed vocabulary**:
   `gated`, `audit only`, `review only`, `mixed`, each with an optional
   footnote mark. A row that has more to state does so in its Enforced by cell
   or in a footnote. `tools/check-rule-kinds` checks this.
2. **A review-only row names its proposed gate or states that it resists.** The
   charter requires this already. The form becomes fixed: the mechanism
   followed by `(proposed)`, or the word `resists` with the reason.
   `tools/check-rule-kinds` checks this, and it fails a row that has neither
   mark.
3. **Every row of the enforcement table has an id that is unique in the
   table.** The charter states the form. The table below repeats it.
   `tools/check-rule-kinds` checks this.
4. **A test case file names its standard.** Beside `contract`, each file has
   `standard`, which is the document number. Most contract directories have the
   same slug as a standard, but `tenancy` and `ratelimit` do not.
   `tools/check-contract-conformance` checks this.
5. **`tools/check-corpus-coverage` gains `--report`.** The verdict does not
   change. The tool writes what it already determines.
6. **The charter gains one sentence** in the section on how a repository tracks
   its own compliance. The sentence states that a reference implementation
   publishes its own conformance report, and that the site reads it.
7. **`README.md` lists `site/`** under "What This Repository Contains".
8. **GitHub Pages is enabled** for this repository, with GitHub Actions as the
   source. That is a repository setting, and an owner of the repository sets
   it.
9. **The index in `README.md` loses its Enforcement column.** The column is a
   summary of the enforcement table that a person writes by hand. The site
   computes that summary, and the index links to it.
   `tools/render-standards-model` checks that an index row has four cells, so
   the column cannot return.
10. **A case names the rules that it asserts**, in a `rules` list beside `rfc`.
    This change is merged after the site is live. The site then shows, for each
    rule, the cases that test it. `tools/check-contract-conformance` checks
    that each id names a rule.

The id of a row in the enforcement table has one of these forms:

| The row | Its id | Example |
|---|---|---|
| The first row of a numbered rule | the id of the rule, as today | `18`, `AU5` |
| A further clause of a numbered rule | the id of the rule and a letter | `18b` |
| A row with no numbered rule in its document | the prefix of the standard, a full stop, a number | `AU.2` |
| The same, in the CI standard | `CI`, a full stop, a number | `CI.7` |

An id is never reused and never moves. The number of a document follows the
same rule.

Nothing else changes. No standard is rewritten, renumbered or split.

### Build Order

The work in this repository is merged in this order, with one issue and one
pull request for each step. A step that is complete ends with the word "Built".

1. The closed vocabulary and the row ids of the enforcement table, each with a
   gate. Built.
2. `tools/render-standards-model` and the model schema. Built.
3. `site/` with the home page, the standard pages and the enforcement table
   page, built in `ci.yml` and not yet deployed. Built.
4. The publish job, Pages enabled, and the Enforcement column removed from the
   index. Built.
5. The pages for contracts, RFCs, shared CI jobs, solutions and designs. Built.
6. The `standard` field on each test case file, the `--report` flag and the
   report schema. Built.
7. The implementation pages.
8. The `rules` list on each case, and the cases shown for each rule.
9. Every review-only row rewritten to the form that names a proposed gate, and
   that form made a gate. Built.

Steps 1 to 5 are the first release, and they need nothing from any other
repository. Steps 6 to 8 follow when an implementation is public.

## Decisions

Each entry below names an alternative that was considered and not chosen, and
it states the reason.

**The rules as JSON documents, with the prose rendered from them.** This was
not chosen. The argument is the largest part of a rule, and a JSON string is a
poor place to write and review it. The writing gate reads Markdown. GitHub
renders Markdown, and a copy in another repository stays readable without a
tool.

**The enforcement table as a JSON file, with its table generated.** This was
not chosen. The table has one form in every section, so a tool can read all of
it. A generated table is a second copy, and it needs a gate to stay equal to
the first. The same gate on the form of the table costs less, and it removes
nothing that a reader uses.

**YAML front matter on each document.** This was not chosen. *Front matter* is
a block of fields at the start of a file. The charter states that a document
has no preamble and no status header. GitHub shows front matter as a table
above the title. The number, the prefix and the title are already in the index,
and a second copy would begin to differ from it.

**A committed `model.json`.** This was not chosen. The model is a build output.
A committed copy is out of date after the first edit that does not update it.

**A documentation theme that controls the content tree.** This was not chosen.
Such a theme expects the documents in its own directory, with its own front
matter. The most important pages here are the derived ones, and a theme has no
form for them. Plain Astro with one layout supports both types of page.

**The design system made public, so that a fork can build the site.** This was
not chosen. The repository of the design system contains the brand's delivery
templates and their history, and a public repository publishes both. The value
of this repository is the Markdown and the JSON, which the pull request of
every fork still checks. The site is only one more way to show them.

**GitHub's built-in Jekyll build.** This was not chosen. It runs outside
`ci.yml`, so `ci-ok` cannot gate it, and it renders documents only.

**A Python site generator.** This was not chosen, although the checkers and the
model tool are written in Python. The site needs components and a build
pipeline, and Node and pnpm already have pinned versions here.

**The site in its own repository.** This was not chosen. The model reads the
files of this repository at one commit. A second repository would build from a
fetched copy. A pull request that breaks the site would then pass its own
checks.

**A list of reference implementations in this repository.** This was not
chosen. The charter does not permit that list. A topic that a repository sets
on itself gives the same result, and no name is written here.

**This repository cloning each implementation and measuring it.** This was not
chosen. The implementation's own CI has the test tree and already runs the
checker. A second measurement can disagree with the first.

**An address derived from the title of a row in the enforcement table.** This
was not chosen. It needs no change to the table. However, a reworded title then
moves the address, and every link to the row breaks without a failure.

**A scheduled rebuild.** This was not chosen. It would show a release within a
day. It would also give `ci.yml` a second trigger, and most runs would rebuild
a site that has not changed.

**A rebuild that the releasing repository starts.** This was not chosen. It
would show a release at once. Each implementation would then hold a credential
that can start a workflow in this repository.

**The `rules` list on every case before the site is live.** This was not
chosen. It requires an edit to every test case file, and the site is useful
without it. It is a later step.

**The working papers under `docs/plans/` on the site.** This was not chosen.
The working papers are not binding, and a page on the site would appear to be.

**One domain for every project site, on the organisation's Pages site.** This
was not chosen. GitHub can serve each project site under the domain of the
organisation's site, at `/<repository>`. That works only when a repository that
is named for the organisation exists to hold the domain. A domain on this
repository needs no second repository, and it puts the site at the root of its
own subdomain.

**A credential that lets the build read a private implementation.** This was
not chosen. A public page would then show the state of code that its reader
cannot open.

**The Enforcement column kept, with a check that keeps it equal to the
enforcement table.** This was not chosen. A value that a tool can derive needs
no copy written by hand. The check would cost more than the column is worth.

**One score for each standard.** This was not chosen. A single word hides which
rule is not enforced, and the site exists to show that fact.

## Per Language

The report has one form in every programming language. The difference is where
`tools/check-corpus-coverage` finds the tests that name a case id. The tool
chooses by the manifest at the root of the module.

| Language | Manifest | Test files read |
|---|---|---|
| Go | `go.mod` | `*_test.go` |
| TypeScript | `package.json` | `*.test.ts` and `*.test.tsx` under `src/`, and `.ts` files under `test/` and `tests/` |
| PHP | `composer.json` | `.php` files under `tests/` |

No language forces a departure. When a repository has more than one manifest,
the tool reads the tests for all of them, and it writes one report.

## Open Questions

None.
