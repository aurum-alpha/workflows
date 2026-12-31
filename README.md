# Aurum Alpha Engineering Standards

`aurum-alpha/workflows` contains engineering standards for building software,
and the shared CI infrastructure that implements them. Aurum Alpha publishes
both under the MIT License, so any team can use them. *Continuous integration*
(CI) is the automated process that builds and tests each change to a
repository.

The repository has three main parts:

- **A standard** is a numbered document under `standards/`. It states the rules
  for one subject and the reason for each rule.
- **A shared CI job** is a reusable GitHub Actions workflow that performs one
  task, such as running the unit tests. A repository calls the shared job and
  does not write its own.
- **A conformance checker** is a program that reads a repository and reports
  each violation that it finds. A shared CI job runs the checker. When the rule
  is enforced, the violation fails the build.

This page is the charter. It defines what a standard is, what makes a rule
binding, and how a standard is written. It also lists every standard.

When repositories solve the same problem in different ways, nobody has decided
which way is correct. A standard makes that decision once.

The standards apply to a team that develops its own product, and equally to a
team that builds software for another organisation. They matter most when
coding agents write the code, because an agent does not know a decision that
nobody documented. [Who the Standards Are For](#who-the-standards-are-for)
states what each one gains.

## What the Standards Are For

Every application requires two kinds of decision.

The first kind does not depend on what the product does. Examples are the
format of an error, the format of an identifier, where a session is stored, and
what an audit record contains. These decisions matter, but an invoicing system
is not better at invoicing because of its error format.

Without a standard, each repository makes these decisions separately and
reaches a different answer. The reason for the answer is often arbitrary. An
engineering team follows a personal preference, or it chooses the option that
it already knows. It often has no strong technical reason to prefer that option
over another. Neither preference nor familiarity is necessarily the best reason
for a decision that the product then has to keep.

The second kind belongs to the product's *domain*, which is the business
activity that the product supports. In an invoicing system, the domain decides
what an invoice is, when it can be voided, and who is permitted to void it.
These decisions are the reason that the product exists, and only its own team
can make them.

The standards therefore have three purposes:

1. **Make each shared decision once.** When a decision does not depend on the
   product, a standard makes it and records the reason. When the right answer
   depends on the product, the standard states when each option fits.
2. **Keep each team's judgment for its domain.** The team spends its time on
   the business logic that is specific to its product.
3. **Make development faster.** A repeated decision costs time in discussion,
   and it costs more time later, when products have to work together.

The standards are written as contracts with conformance tests. A decision is
settled only when nobody has to remember it.

## Who the Standards Are For

The standards are for any team that builds and maintains software. Two
situations are common, and every rule means the same in both.

In both situations, people and coding agents that did not write the software
eventually have to maintain it. The standards let them learn how a product
works from its rules and its tests, without depending on the authors.

### Coding Agents Need the Standards Most

A *coding agent* is an AI tool that reads and changes the code of a repository.
Both kinds of team use agents, and an agent follows the same rules as a person.

An engineer learns a team's unwritten conventions over time, by working with
colleagues. An agent usually starts each session without that knowledge. When a
decision is not documented, the agent has to guess, and two sessions can guess
differently. An agent also writes code faster than a person can review it, so
inconsistent decisions spread quickly.

The standards address this directly:

- **The agent does not have to guess.** Each rule states what to do and why.
  The agent reads the decision instead of inventing one.
- **The agent can check its own work.** An automated check fails when a change
  breaks an enforced rule. The agent can then correct the change before a
  person reviews it.
- **Different agents write consistent code.** The rules are documented with the
  code, and they do not depend on one tool or one session.
- **A reviewer can concentrate on the domain.** The automated checks cover the
  enforced rules. The reviewer can then spend more time on whether the change
  is right for the product.

[`AGENTS.md`](AGENTS.md) states how an agent works in a repository, and where
it must stop and ask a person.

### A Team That Develops Its Own Product

The team maintains the product for years, and the members of the team change
during that time. The standards have these benefits:

- **A new engineer becomes productive sooner.** Errors, logs, commands and
  permissions work in the same way in every repository. An engineer who knows
  one repository already knows much of the next one.
- **The team spends its time on the product.** It does not discuss the format
  of an error again for each new service.
- **A tool or a vendor can be replaced.** A standard specifies behaviour at the
  boundary. The team can change what is behind the boundary and run the same
  tests again.
- **The code stays consistent as more agents work on it.** Every session starts
  from the same rules, whichever engineer or tool starts it.
- **The team can show how its software is controlled.** A security review or an
  audit asks which rules apply and what enforces them. The enforcement table
  answers both questions.

### A Team That Builds Software for Another Organisation

The team delivers the software, and another organisation owns it. The owner
then maintains it, or appoints somebody else to do so. The standards have these
benefits:

- **The owner can verify what it receives.** The rules are published and the
  tests can be run. The owner does not have to rely on the builder's opinion of
  the work.
- **The owner does not depend on the builder.** The design follows documented
  rules, and not its authors' habits, so another team can maintain it.
- **The owner's agents can continue the work.** Handover copies the standards
  and the agent guidance with the code. The new agents then work from the same
  rules as the builder's agents.
- **The budget pays for the owner's domain.** The shared decisions are already
  made when the project starts.
- **The builder works in one way on every project.** An engineer can move
  between projects without learning a new set of conventions.

### What the Standards Bind

A team decides whether to adopt a standard. After a repository adopts it, every
rule in that standard is binding there. It does not matter who builds the
software or who owns it.

## Handover: When a Repository Changes Owner

**A standard must remain usable after handover.** The *owner* of a repository
is the team or organisation that is responsible for it. *Handover* is the point
at which a repository changes owner. For example, a company moves a product to
another team, sells it, or receives it from the team that built it.

`aurum-alpha/workflows` is public for this reason. After handover, the new
owner and its coding agents can still read every standard. They can also reuse
the shared CI jobs and the conformance checkers under the MIT License. They
need no permission from the previous owner.

However, this repository continues to change, and the new owner does not
control it. The new owner can decide to stop using it, and must still be able
to follow every rule. This has three consequences for every document here:

1. **A document states the rule as well as the mechanism.** The mechanism is
   the tool or shared CI job that makes a repository comply. A reader outside
   this repository must be able to read the rule, understand its reason and
   follow it. A shared CI job is an inexpensive way to follow a rule. It is
   never the only description of the rule.
2. **Every standard must be usable without this repository.** When a shared CI
   job satisfies a rule, the document describes what that job does. The
   description is complete enough for a person to build the same job.
3. **Handover copies the standards into the repository.** The copy is the
   version that the software was built to, and it stays with the code. It does
   not receive later updates, which is correct, because the new owner decides
   what changes.

## The Law

**Documenting a rule does not enforce it.** A rule is *enforced* when a
required CI check fails each time somebody breaks it. A rule that is only
documented depends on people and coding agents to remember it and to follow it.

A rule is *well developed* when it is documented with three things:

- **What must or must not be done.** The rule describes the action itself, and
  not only the place where it usually happens. For example, "do not store a
  password in the repository" covers every file. "Do not store a password in
  `config.yml`" does not. Somebody can put the password in another file, and
  the check still passes.
- **The reason.** A reader can then judge whether the reason is sound. The
  reader can also apply the rule to a case that its author did not expect.
- **How the rule is enforced.** The enforcement table names the check. When no
  check exists yet, the table names the one that is planned. When no tool can
  check the rule, the table says so.

### Three Enforcement Levels: What Happens When a Rule Is Broken

A rule's *enforcement level* states what happens today when somebody breaks the
rule. The [enforcement table](standards/999-enforcement.md) lists every rule.
Its **Enforced by** column names what enforces the rule, and its **Status**
column states the level. The three levels are:

- **Gated**: a required CI check fails when somebody breaks the rule, so the
  change cannot merge.
- **Audit only**: an automated check reports the violation, but it does not
  stop the change. Each of these rules is a candidate for a gate. When nobody
  acts on a check's reports, nobody notices when the check itself is wrong.
- **Review only**: no tool detects the violation, so a person looks for it in
  code review. The table states this openly, so that nobody assumes that the
  rule is enforced. Such a rule needs a question that the reviewer must answer,
  because a person can forget a statement.

A *gate* is a required CI check. When it fails, the change cannot merge. A gate
always runs in CI. An engineer or a coding agent runs the same check locally
first, because that finds a violation sooner. A local run is not a gate on its
own, because somebody can skip it.

A gate and a conformance checker are not the same thing:

- **Not every gate is a conformance checker.** A test, a linter or a build is
  also a gate when CI requires it to pass.
- **Not every conformance checker is a gate.** A checker is a program that
  finds violations. When its failure stops the change, the checker is a gate
  and the rule is gated. When it only reports, the rule is audit only.

The **Status** column has a fourth value, **mixed**. It means that parts of the
rule have different levels. For example, a gate checks one part, and a reviewer
checks the rest. The **Enforced by** column then states the level of each part.
A footnote gives any further detail.

### Three Kinds: What Breaking a Rule Costs

The enforcement level states what happens when somebody breaks a rule. The
**kind** states what it costs to break the rule. When a product does not follow
a rule, the kind tells the reader whether the correction is urgent.

| Kind | How to recognise it | Whether a repository can depart from it |
|---|---|---|
| **requirement** | Breaking the rule makes the product unsafe, loses data, gives wrong answers, or fails the people and programs that rely on it. | Not permitted. |
| **convention** | Another choice works as well. The benefit is that everyone makes the same choice. | Permitted. The repository states the departure and its reason in the **Conventions** section of its `AGENTS.md`. |
| **trade-off** | The right answer depends on the product. | Does not apply. The rule names the options and states when each one fits. The product chooses one, and records it where the rule says. |

**Each rule states its kind on the line under its heading.** Its row in the
enforcement table repeats the kind. The kind applies to what the rule's title
says. When one part of a rule is of another kind, the line names that part and
its kind.

The kind does not change three things:

- **Every rule is binding.** A repository follows a convention until it
  documents a departure. For a trade-off, it can choose only among the options
  that the rule names.
- **A gate enforces its rule, whatever the kind.** A documented departure from
  a gated convention does not make the check pass.
- **The names, numbers and paths in a requirement are conventions.** For
  example, a requirement states that a session must end. The limit of eight
  hours is a number that the standard chose.

**A trade-off states when each option fits.** A rule that leaves the reader to
discover this is not well developed.

### How the Kind and the Enforcement Level Combine

The kind and the enforcement level answer two separate questions:

- **The kind answers "Is a repository permitted to depart from this rule?"**
  The answer follows from what breaking the rule costs. It changes only when
  the rule itself changes.
- **The enforcement level answers "How is a violation found today?"** The
  answer depends on the checks that exist. It changes when somebody builds a
  better check.

One does not decide the other. A requirement is binding even when only a
reviewer can find a violation. A convention can be gated, although another
choice would work as well. Every combination is therefore valid.

The table states what each combination means and gives an example. An example
that starts with a rule id is a current rule. An example marked *illustrative*
is not. The enforcement table always states a rule's present level.

| Kind | Gated | Audit only | Review only |
|---|---|---|---|
| **requirement** | The change cannot merge until it follows the rule. *Example:* CI.12. A third-party action is pinned to an exact commit, so nobody can replace its code unnoticed. | A check reports the violation, but the change can still merge. The violation must be corrected. *Illustrative:* a nightly scan reports a service that accepts unencrypted connections. | A reviewer must find the violation. *Example:* AE8. The audit event is written together with the change that it records, or the failure is visible. |
| **convention** | The change cannot merge until it follows the rule. A documented departure is not sufficient. The check must also accept the exception. *Example:* CI rule 9. Every repository uses the same names for its scripts. | A check reports the difference. The repository corrects it or documents the departure. *Example:* D10. A sentence in a document has at most 25 words. | A reviewer asks whether the repository follows the convention or documents its departure. *Example:* CI rule 10. Lint results go to the standard CI output, and not to a pull request comment. |
| **trade-off** | The check fails when the product chooses an option that the rule does not name, or does not record its choice. *Illustrative:* a check fails when a service uses a message broker and records no reason. | A check reports the same problems, but the change can still merge. *Illustrative:* a weekly report lists the services that use a message broker and record no reason. | A reviewer asks whether the option fits the product. *Example:* HA4. A list is divided into pages in the form that its reader needs. |

A trade-off can be gated only in part. A tool can check that the choice is
permitted and recorded. Whether the choice is right for the product is usually
a judgment, so a reviewer decides it. When the two parts have separate levels,
the row is **mixed**.

**A requirement that is review only is the first candidate for a gate.**
Breaking it costs the most, and only a person can find that.

### A New Standard's Rules Start as Review Only and Name Their Gates

A standard is delayed when its rules and their enforcement have to be merged in
one change. The sequence is therefore fixed:

1. The standard is merged, and every rule has a row in
   [`standards/999-enforcement.md`](standards/999-enforcement.md). The row
   states the rule's kind and the enforcement level that the rule has today.
   For a new standard, the level is usually **review only**.
2. Each row names the gate that the rule will have later. When no tool can
   enforce the rule, the row states that, and the rule remains review only.
3. A separate change promotes a rule to gated, and it updates the row at the
   same time.

In the table, `(proposed)` marks a gate that is not yet built, and `resists`
marks a rule that no tool can enforce. A tool can then distinguish the two.

A review-only rule with neither mark is not well developed, because nobody has
decided how to enforce it.

**The enforcement level describes only how a rule is enforced.** It never
describes whether the document applies. Every merged document is binding.

## The Foundation: The Twelve-Factor App

**[The Twelve-Factor App](https://12factor.net/) is the foundation of these
standards.** It is a published set of twelve principles, called *factors*, for
building services. The factors include these:

- A service reads its configuration from the environment.
- A service writes its logs as a stream of events.
- The build, release and run stages are strictly separate.
- A process can be stopped at any time, and it shuts down gracefully.

Most of what the CI standard and the platform standard state about a service's
behaviour comes from these factors. These standards also make the choices that
the factors leave open.

Two rules follow for every document:

- **A rule that restates a factor cites the factor as its reason.** "Logs go to
  stdout because we said so" is a preference. "Logs go to stdout under [factor
  XI](https://12factor.net/logs), because the application must not be
  responsible for routing or storage" is a reason. The reader can check it
  against a source that is older and more widely tested than this one.
  Engineers also lose trust in a document that presents a well-known idea as
  its own.
- **A rule that departs from a factor says so.** The rule itself states the
  departure and the reason. Otherwise the next reader assumes that the author
  did not know about the factor.

The twelve factors deliberately leave some details open. These are the specific
names, formats and endpoints that let services in four languages work together.
For example, factor III states that a service reads its configuration from the
environment. It does not state what the variables are called. These standards
decide such details, and only those decisions are original to them.

## How a Document Is Written

Each convention below prevents a problem that is easy to overlook.

**A merged document is binding, and it does not state its own status.** Review
takes place in the pull request, and merging is the approval. A document
therefore has no `Status: proposed` or `Status: agreed` header. After the
merge, "proposed" is wrong, and "agreed" is true of every document. What varies
is how each rule is enforced, and the enforcement table records that.

**A document refers to another document by a link, and never cites a tracker.**
The link is always a relative markdown link. It goes from one `.md` file to
another, so a reader can open it. A name without a link is not a reference, and
a link to a missing file is broken.

A document never contains the number of an issue or a pull request. The number
does not state the reason for a rule, so the reader has to leave the document
to find it. A copy of the document in another repository has a further problem.
There, the same number refers to a different issue, or to nothing.

Sometimes a rule depends on a standard that is **not yet written**. The
document then links to that standard's row in the capability roster: `[the
secrets standard](standards/000-platform.md#the-capability-roster)`. The roster
is the table of every capability that the standards cover, and the row states
that the document is not yet written. When the standard is merged, the link is
changed to point to it. The unwritten standard is tracked as an issue here, and
no document cites that issue.

**A rule is justified by a principle, and never by precedent.** Every rule
states its reason. The reason is what the rule prevents, what it costs, and why
the alternative fails. A reader who does not know this organisation's history
can then check the reason. *Another repository already does this* reports only
that somebody once made the decision. When an implementation has a good reason,
the document states the reason and does not name the implementation.

**A standard never names a repository.** It does not use one as a
justification, a motivation, an illustration, an example or an incident report.
It does not count repositories. It does not describe the state of any
repository, or how far a repository is from following a rule. Each repository
tracks its own compliance beside its own code.

A rule that applies to every present and future repository cannot depend on
what one repository does today. When an incident led to a rule, the document
describes the failure in general terms. An example is *a timer in the request
process runs once per replica*. `tools/check-doc-style` detects repository
names and counts of repositories. The one repository name that a document
contains is `aurum-alpha/workflows`, which is its own address.

**A document never states the history of a decision.** It states the rule and
the reason. It does not state what the text said before, when a sentence
changed, or which incident led to the rule. The pull request records that
history. When an alternative was considered and rejected, the document states
the alternative and the reason under Decisions. A Decisions entry does not
repeat the rule, and it does not describe how the document was drafted.
`tools/check-doc-style` detects the phrases that usually introduce history.

**A document has no preamble.** It opens with the problem it addresses, what it
governs and its rules. It cites another document only when a rule relies on
that document for its reason, or leaves a subject to it. It does not contain a
list of related standards, a table of contents in prose, or a pointer to the
enforcement table.

**A document is written in clear technical prose.** Its readers are engineers,
agents, and people who do not write software. It is precise enough to implement
and clear enough to understand on the first reading.

- **Use the established technical term.** *Authentication*, *audit trail* and
  *observability* are exact, and a reader can look them up. A casual substitute
  is less exact and cannot be looked up.
- **Define an uncommon term where it first appears.** A term that these
  documents invent, or use in a special sense, is also defined there. A rule id
  does not replace the explanation.
- **Choose the exact verb.** A service *records* an event. It does not *write
  it down*.
- **Write complete sentences.** A fragment leaves the reader to supply the
  missing part.
- **State the cause and the effect.** *If orders are numbered in sequence, a
  customer can guess the next one* is clear. *Enumerable ids follow* is not.
- **State the point directly.** *This standard keeps the density of opinion*
  does not tell a reader what the standard does.
- **Open with the problem.** The first section of a standard states what goes
  wrong without it.

**A heading is written in Title Case.** Capitalize the first word, the last
word and every word between them, with three exceptions. The exceptions are
articles, coordinating conjunctions, and prepositions of three letters or
fewer. Capitalize the first word after a colon. Code in a heading keeps its own
spelling. *A Version Is a Commit, Not a Tag* is an example.

**A document is written in Simplified Technical English.** The writing rules of
[ASD-STE100](https://www.asd-ste100.org/) are the standard for every document
in this repository. They were developed for aircraft maintenance manuals, in
which a misread sentence can cause an accident. A misread rule causes a defect
in a product, one release later.

The readers include people who do not write software, engineers whose first
language is not English, and agents that turn a sentence into code. A short
sentence has the same meaning for all of them. A long sentence does not.

These are the main rules, restated for this repository:

- **A sentence gives one idea.** A descriptive sentence has at most 25 words.
  An instruction has at most 20.
- **A paragraph has one topic and at most six sentences.** The first sentence
  states the topic.
- **The voice is active and the tense is present.** The sentence names the
  actor: *the job writes the row*, not *the row is written*.
- **A rule is an instruction.** *Put the product catalog in the repository.*
  *Do not set `Domain=`.* A requirement uses *must*. A permission uses *can* or
  *is permitted*. The banned words do not appear; `tools/check-doc-style
  --help` lists them.
- **A word has one meaning.** Some words are technical names, such as *tenant*,
  *webhook* or *cursor*. Use a technical name as its standard defines it, and
  do not vary it for style. A *client* is always a program that calls a server.
  The team or organisation that is responsible for a product is its *owner*.
  [The platform standard](standards/000-platform.md#terms) defines the terms
  that the standards share. A sequence of nouns has at most three words.
- **A full stop separates two ideas.** A dash does not join them. When a
  sentence needs a dash, write two sentences.
- **Use a table, a list, a code block or a diagram where it is clearer than
  prose.**

`tools/check-doc-style` measures what a tool can measure, in this repository's
CI: sentence length, paragraph length, the banned words, and dashes in prose. A
reviewer judges the rest: whether a sentence gives one idea, and whether a word
has one meaning.

## Adopting the Standards in a Repository

Any repository can adopt these standards. A gate applies to a repository only
when that repository's own CI runs it.

**A repository that already breaks some rules can adopt them gradually.**
Several shared CI jobs have an input named `warn_only`. The job then reports
each violation, and the change can still merge. The repository removes the
input when it has corrected the violations.

**A repository tracks its own compliance.** This repository does not record who
uses the standards or which rules they break. If a standard or a shared CI job
is wrong or incomplete, open an issue here.

## The Standards

Every standard here is binding in a repository that adopts it. Read the
relevant standard before you make a change that it governs. The enforcement
table states how each rule is enforced. The [standards
site](https://standards.aurumalpha.com/) counts each standard's rules by
enforcement level from that table, so the index below does not repeat the
counts.

**Each document has a number, and the number is its address.** The number never
changes during the document's life. It is never reused or given to another
document. If a number moved, every citation of it would point to the wrong
document, and nothing would report the error.

Numbers are spaced by ten, so that a document can be inserted where it belongs
in the reading order. Otherwise a new standard takes the next free number.
Start with `000`. The last document is `999`, the enforcement table, because it
covers all the others.

`AGENTS.md` has no number. Cursor, Claude Code and `check-agent-docs` find it
by its name at the root of the repository, so its name is its address.

**Every rule has a short id.** The **Prefix** column of the index shows the
letters that start each standard's ids. The principles of the CI standard are
the exception, and their ids are plain numbers. A rule id identifies two
things:

- The section of the standard that states the rule and its reason.
- The row of the enforcement table that states what enforces the rule, and at
  which enforcement level.

A document number and a rule id together form a complete citation. For example,
`060 AU5` identifies one rule in one document. It remains correct when more
standards are added.

**Every row of the enforcement table has an id that is unique in the table.**
The first row of a rule has the rule's id. A further row for the same rule adds
a letter to that id, starting at `b`: `18b`. Some rows have no numbered rule in
their document. Such a row has the standard's prefix, a full stop and a number:
`AU.2`. In the CI standard, that prefix is `CI`.

A row id never changes and is never reused.

| # | Prefix | Document | Covers |
|---|---|---|---|
| `000` | PC | [`000-platform.md`](standards/000-platform.md) | The platform: each shared capability as a protocol or an interface specification, never a tool; the shared terms |
| `010` | CI | [`010-ci.md`](standards/010-ci.md) | CI: how a repository builds, tests, versions and publishes, and the shared CI jobs |
| `015` | DC | [`015-commands.md`](standards/015-commands.md) | Developer commands: one name for each command, and the same command locally and in CI |
| `016` | LD | [`016-local-development.md`](standards/016-local-development.md) | Local development: the listen port from the environment, one block of host ports for each repository, the development image |
| `020` | IP | [`020-identifiers.md`](standards/020-identifiers.md) | Identifiers and common value formats: public and internal ids, idempotency keys, timestamps, money |
| `025` | SD | [`025-structured-data.md`](standards/025-structured-data.md) | Structured data: SQL, migrations as ordered `.sql` files, isolation between tenants and at every other declared level, one database for each service |
| `026` | BS | [`026-blob-storage.md`](standards/026-blob-storage.md) | Blob storage: the S3 API behind one module, the database reference as the authority, reads served by the service |
| `027` | DS | [`027-json-document-storage.md`](standards/027-json-document-storage.md) | JSON document storage: a JSON column in a relational database by default, a document database when a declaration justifies it |
| `028` | BR | [`028-backup-and-recovery.md`](standards/028-backup-and-recovery.md) | Backup and recovery: a recovery declaration for each store, three separate credentials, tested restores, erasures that survive a restore |
| `029` | RK | [`029-rollback.md`](standards/029-rollback.md) | Rollback: the previous release deployed again, one step back, what that release must still read, the test of the way back |
| `030` | SC | [`030-service.md`](standards/030-service.md) | How a running service behaves: health and readiness, structured logs, configuration, graceful shutdown, build information |
| `032` | SE | [`032-secrets.md`](standards/032-secrets.md) | Secrets: delivered as environment variables or files, declared with an owner and an age, never stored in the repository |
| `035` | WK | [`035-workers.md`](standards/035-workers.md) | Workers: the pool and the one-shot, how images are divided, the seven operations of a runner |
| `038` | FF | [`038-feature-flags.md`](standards/038-feature-flags.md) | Feature flags: OpenFeature, a declared kind and lifetime for each flag, never used for authorization |
| `040` | OC | [`040-observability.md`](standards/040-observability.md) | Observability: W3C trace context, the shared id fields, telemetry over OTLP |
| `045` | PF | [`045-performance.md`](standards/045-performance.md) | Performance over time: production telemetry as the record, benchmarks against committed baselines, time limits for named requests in end-to-end tests, profilers for diagnosis only |
| `050` | HA | [`050-http.md`](standards/050-http.md) | Service interfaces: the choice of protocol (HTTP, gRPC, SSE, WebSocket), OpenAPI, RFC 9457 errors, pagination, versioning, idempotency, retries, field names, error codes, missing required values |
| `055` | AM | [`055-messaging.md`](standards/055-messaging.md) | Messaging: CloudEvents 1.0 as the envelope, delivery at least once, the inbox and the outbox, workers instead of timers, signed webhooks |
| `057` | JB | [`057-jobs.md`](standards/057-jobs.md) | Jobs: the unit of work, its key, three policies for duplicates, the declaration, the record of each run |
| `058` | NF | [`058-notifications.md`](standards/058-notifications.md) | Notifications: the record of each message, a pipeline of three jobs, consent for each category and channel, security messages that ignore preferences |
| `060` | AU | [`060-auth.md`](standards/060-auth.md) | Authentication: the login proxy in front of the application, the verified access token, how a user is matched to an identity, provisioning, sessions, deployment topologies, which system owns each identity field |
| `065` | MC | [`065-mcp.md`](standards/065-mcp.md) | MCP endpoints: each tool is an existing route, the person's own token, RFC 9728 discovery, disabled until configured, every route either a tool or a named exclusion, one grant for each connection, named by its address |
| `070` | RB | [`070-rbac.md`](standards/070-rbac.md) | Authorization: permissions and roles, scopes, the check operation, the route guard, the conformance test cases |
| `075` | BL | [`075-billing.md`](standards/075-billing.md) | Billing: the product catalog as a file, the subscription derived from a ledger, four kinds of entitlement, the entitlement check |
| `080` | AE | [`080-audit.md`](standards/080-audit.md) | Audit events: the fields of an event, the actions that must record one, immutable storage, retention, redaction as a rare exception |
| `082` | DR | [`082-data-subject-rights.md`](standards/082-data-subject-rights.md) | Data subject rights: the inventory of personal data, export and erasure requests, three treatments, the legal hold |
| `085` | SB | [`085-security-baseline.md`](standards/085-security-baseline.md) | Security baseline: images pinned by digest, three scans, response headers, TLS, rate limits, input limits, the software bill of materials |
| `090` | WC | [`090-web-client.md`](standards/090-web-client.md) | The web client: browser credentials, runtime configuration, the API client module, presentation and translation, error reporting, design tokens, error codes, missing values |
| `091` | WE | [`091-web-estate.md`](standards/091-web-estate.md) | The web estate: three classes of web surface, hostnames, the public site as static files, the four connections between surfaces |
| `092` | TH | [`092-tenant-hostnames.md`](standards/092-tenant-hostnames.md) | Tenant hostnames: the tenant as an authentication boundary, cookies limited to one host, the life cycle of a custom domain |
| `999` | — | [`999-enforcement.md`](standards/999-enforcement.md) | The enforcement table: every rule, what enforces it, and its enforcement level |
| — | A | [`AGENTS.md`](AGENTS.md) | How coding agents work in a repository: one source of guidance, the work queue, approval |

Standards that are not yet written are tracked as issues in this repository.
The capability roster in `000` shows which capability is waiting for one. Each
issue records the reasoning for the proposed standard, so the author writes the
document from that reasoning and not from memory. Each new standard takes the
next free number and its own prefix.

## Acceptable Solutions: What Satisfies a Standard

A standard remains valid for longer than the tools that satisfy it. Vendors
change their names, packages lose their maintainers, and new protocols replace
old ones. A standard that listed products would be out of date after each of
these changes. A team that builds a capability still has to choose a product,
and a standard that names none does not help that team.

These choices are therefore listed in separate documents under `solutions/`.
Each document is called an *acceptable solutions* list. It names the solutions
known to satisfy one standard, and it has the same number as that standard. A
*solution* is a product, a library or an arrangement of tools. For example,
[`solutions/038-feature-flags.md`](solutions/038-feature-flags.md) lists
solutions that satisfy
[`standards/038-feature-flags.md`](standards/038-feature-flags.md).

Building codes use the same arrangement. The code states what a wall must
achieve, and a separate document lists constructions that achieve it.

For each solution, the list gives the ids of the rules that the solution
satisfies. It also names the rules that the repository must still implement
itself. Four rules apply to a list:

1. **A list never states a rule.** If a list were deleted, every rule would
   still apply, and every repository could still follow it.
2. **A solution that is not on the list is not refused.** Nobody has examined
   it yet. A repository can use it after showing that it satisfies the
   standard's rules, and the solution is then added to the list. Only a rule in
   the standard refuses a solution, and the list cites that rule.
3. **An entry is a technical claim on a date.** It is never an endorsement or a
   purchase. A list contains no prices, no contract terms and no ranking of
   vendors. Commercial terms become out of date faster than technical facts.
4. **A list can name one default solution, with the argument for it.** The
   default is for a repository that has no reason to choose another. The list
   also states what would change the default.

**A tool that a standard requires is part of the rule, and the standard names
it.** A document names a specific component in two cases. Either the rule is
stated in that component's vocabulary, or a list in `contracts/` states which
components are permitted. One question decides where a tool belongs. **Would
using something else be a violation, or a choice?** When it would be a
violation, the standard names the tool.

Lists exist today for these standards: `032`, `035`, `038`, `060`, `075`,
`091`. A standard without a list has not been examined yet, or its permitted
components are stated in `contracts/`. At handover, a list is copied into the
repository, as a standard is.

To add a list, follow a shorter form of the steps for a standard. Open an issue
with the argument. Write `solutions/<number>-<slug>.md`, and cite the id of
each rule that a solution satisfies. Add the number to the paragraph above.

## What This Repository Contains

- `standards/`: the numbered documents in the index above.
- `solutions/`: the acceptable solutions lists.
- `designs/`: how a shared function is built across repositories, mainly in the
  platform modules. A design is the plan until the function is built, and it
  then describes the code. [`designs/README.md`](designs/README.md) states what
  each design contains.
- `contracts/`: the files behind the application standards, with one directory
  for each capability. They are JSON Schemas and conformance test cases.
- `.github/workflows/job-*.yml`: the shared CI jobs. Each build, test or
  publishing task has one reusable workflow, and every repository that needs
  the task calls it.
- `site/`: the standards site. It shows these documents and the state of every
  rule, from the model that `tools/render-standards-model` creates.
  [`designs/999-standards-site.md`](designs/999-standards-site.md) describes
  how it is built.
- `tools/check-*`: the conformance checkers. The same program runs in CI and on
  an engineer's own computer.
- `config/`, `setup/`: shared configuration and composite actions. A *composite
  action* is a reusable group of steps in a GitHub Actions workflow.
- `dependency-versions.json`: the versions that every adopting repository must
  use. It names the package manager, the development and build tools, and the
  few runtime packages that every repository has agreed on. It also names the
  language runtimes and the tags of shared third-party images. It names
  versions, never repositories.

## Adding or Changing a Standard

1. **Open an issue first.** State the rule and the reason. A finished document
   that arrives without a reason is only a preference.
2. **Write the document under `standards/`.** Give it the next free number.
   State the rule, the reason, and what compliance looks like to a reader
   outside this repository.
3. **Add a row for every rule to the enforcement table.** State its enforcement
   level today and the gate that it will have.
4. **Add the document to the index above.**

A change to an existing rule follows the same steps. The document states the
new rule and its reason. When the old rule is an alternative worth recording,
the Decisions section states it and the reason that it was rejected. The pull
request records everything else.
