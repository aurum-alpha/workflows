# Rollback: The Previous Release Again, One Step Back, and Only What It Can Still Read

## Why This Exists

When a release fails, the fastest correction is to run the release that ran
before it. That action is a *rollback*. The word is also used for other
actions. An operator turns a flag off, reverses a migration or restores a
backup, and each action is called a rollback. Four problems follow:

- **A rollback is promised that the data no longer permits.** The current
  release has written data that the previous release cannot read. Nobody learns
  this until the previous release runs again, during an incident.
- **A flag change is trusted as a return to a proven state.** The flag selects
  another path in the current release. That path has perhaps never run with the
  current data.
- **The way back is never tested.** A procedure that runs for the first time
  during a failure is untested code.
- **An operator goes back further when one step does not help.** Each further
  step runs older code against newer data. No test covers that combination.

This standard defines a rollback and limits how far it goes. It states what a
release must keep readable, and it requires a test of the way back. It also
states what an operator does when no rollback is available.

**[Factor V](https://12factor.net/build-release-run) is the foundation.** A
release is a build together with its configuration. Every release is kept, has
an identity, and never changes after it is created. A rollback is therefore a
deployment of a release that is already published. The factor leaves three
questions open, and this standard answers them:

- How far back does a rollback go?
- What must the older release still read?
- Which actions are not rollbacks?

## The Rules

### RK1. A Rollback Is the Previous Release Deployed Again, and Nothing Else Has the Name

Kind: **convention**

**A rollback deploys the release that the environment ran immediately before
the current one.** It is a deployment as [`000-platform.md`](000-platform.md)
defines the term. The migrate step runs
first, and the servers and workers start after it. Nothing is built again. The
artifacts are the ones that the release published
([`010-ci.md`](010-ci.md), Principle 17).

The migrate step of the previous release finds a schema that is ahead of it.
The version record lists migrations that this release does not contain. The
step applies nothing, reverses nothing, and exits with code zero
([`025-structured-data.md`](025-structured-data.md) SD3).

**A rollback changes which code runs. It reverses nothing that the current
release did.** All of these remain as they are:

- Every row and document that the current release wrote.
- Every addition that its migrations made to the schema.
- Every message that it published, and every notification that it sent.
- Every effect in another system, such as a payment or a call to a provider.

Five other actions are often given the same name. None of them is a rollback,
and each has its own rule:

| Action | What it is | Its rule |
|---|---|---|
| A change to the state of a flag | A change of behaviour inside the current release. No other release runs. | [`038-feature-flags.md`](038-feature-flags.md) FF12 |
| A down migration | A reversal of the schema that does not return the data. No deployment runs one. | [`025-structured-data.md`](025-structured-data.md) SD4 |
| A restore of a backup | A deployment whose first step replaces the state. It loses every write after the restored instant. | [`028-backup-and-recovery.md`](028-backup-and-recovery.md) BR7 |
| A merged change that reverts a commit | A new release. Its artifacts have never run. It is a correction that goes forward. | RK6 |
| A deployment of a release older than the previous one | A deployment that no test covers. | RK2 |

A document, a runbook and an incident report use the word *rollback* only in
the sense of this rule. An operator who is told to roll back then knows which
action is meant. The operator also knows what that action leaves unchanged.

### RK2. A Rollback Goes Back One Deployment, and It Is Never Repeated

Kind: **requirement**

**The target of a rollback is the release that the environment ran immediately
before the current one.** That release is the *rollback target*. Each
environment has its own target, because environments do not all run the same
sequence of releases.

**Only that one step is proven.** RK3 keeps the target able to read what the
current release writes. RK5 tests the target against the current schema. No
rule keeps an older release able to read that data. SD4 permits the current
release to drop a structure that the release before the target still reads.

**A rollback is not repeated to reach an older release.** After a rollback, the
data still contains what the newer release wrote. A second step back runs code
that is two releases older than that data. When one step does not correct the
failure, the newest deployment was not the cause. The operator then corrects
the fault with a new release, or restores under BR7.

**An environment that skips releases has a target that is several versions
back.** Suppose that production runs version 1.4 and then deploys version 1.7.
Its target is 1.4. The rollback is supported only when no migration in versions
1.5 to 1.7 drops or retypes a structure that 1.4 reads.

The SD4 marker decides this. Each statement that drops or retypes a structure
names the release that stopped reading the old shape. The rollback is supported
when every marker in the skipped range names the target or a release before it.
Otherwise the deployment has no rollback, and it is a one-way release under
RK3.

**The change that deploys a release names its rollback target.** It also states
whether a rollback to that target is supported. An operator then knows the
answer before the deployment starts, and does not have to find it during a
failure.

### RK3. The Previous Release Reads Everything That the Current Release Writes

Kind: **requirement**; whether a release is one-way: **trade-off**

**A release writes nothing that its rollback target cannot read.** *Read* has a
strict meaning in this rule. The target processes the data without an error and
gives a correct result. It also does not destroy a part of the data that it
does not understand.

Three rules already require this for structure. SD4 covers a relational schema,
[`027-json-document-storage.md`](027-json-document-storage.md) DS3 covers a
document, and [`000-platform.md`](000-platform.md) PC6 covers a versioned
contract. This rule extends the same guarantee to values, which a check of the
schema does not find:

| What the current release writes | What the target must do with it |
|---|---|
| A new member of a closed set in a column or field that is already there, such as a new status | Accept the member. A target that rejects an unknown member fails on the first row that contains it. |
| A job input or a message that waits in a queue or an outbox | Process it. A rollback does not empty a queue, so the target's consumer receives what the current release produced ([`055-messaging.md`](055-messaging.md) AM3). |
| An entry in a cache or in another derived store | Treat an entry that it cannot read as absent. The alternative is a key that contains the version of the format. |
| A value in a new encoding, such as compressed or encrypted content | Decode it. |
| A value that is already in use, with a new meaning | Nothing makes this safe. PC6 does not permit a new meaning for a field that is already in use. A new meaning needs a new field. |

**The reader is released first.** A change that the target cannot read takes
two releases. The first release accepts the new data and does not write it. The
second release writes it. The target of the second release is the first one,
which reads the new data. SD4 states this order for structure, and this rule
applies it to values.

**A release flag does not shorten the sequence.** The flag decides when the
current release starts to write the new data. The target still cannot read it.
A flag that is turned on in the release that introduces the reader therefore
breaks the rollback of that release.

**Some changes cannot be made readable.** A release that contains such a change
is a *one-way release*. No rollback is supported after it is deployed. These
are examples:

- A conversion that loses information that the previous release needs.
- A new encryption of stored data, when the old key must stop working at once.
- An upgrade of a backing service whose new version changes the stored format.

The product chooses between two options, and it records a one-way release where
this rule says:

| Option | It fits when | What it costs |
|---|---|---|
| The reader first, in two releases | The previous release can be changed to read the new data. This is the usual case. | One more release, and the time between the two. |
| A one-way release | No release can read both forms, or the old form must stop working at once. | No rollback for that deployment. A failure is corrected with a new release, or by a restore under BR7. |

**A one-way release contains the one-way change and nothing else.** A failure
then has one probable cause. No unrelated defect needs a rollback that is not
available. The pull request that contains the change
states that the release is one-way, and it states the reason. The change that
deploys the release repeats both (RK2).

The only way back from a one-way release is a restore. The drill that
[`028-backup-and-recovery.md`](028-backup-and-recovery.md) BR4 requires is
therefore the proof that a way back exists.

### RK4. Configuration Goes Back With Its Release, and a Secret Does Not

Kind: **convention**

A change of configuration can cause a failure as a release can. Factor V makes
the configuration a part of the release, so the two go back together.

**The record of what an environment runs names the release and its
configuration.** It contains every configuration value that is not a secret.
Each change to the record has an author and a time, and the record keeps every
version. The rollback target of RK2 is therefore a pair: the release,
and the configuration that ran with it.

**A configuration rollback deploys that record as it was before the current
change.** The limit of RK2 applies. The target is the configuration that the
environment ran immediately before the current one, and the step is not
repeated.

**Configuration expands as a schema does.** Under
[`030-service.md`](030-service.md) SC3, a service that lacks a required
variable does not serve. A rollback must not create that state:

- A new variable is added to the environment before the release that reads it
  is deployed. The previous release ignores a variable that it does not read.
- A variable is removed one release after the release that stopped reading it.
  The rollback target then does not read it either.

**A secret is not rolled back.** After a rotation under
[`032-secrets.md`](032-secrets.md) SE7, the old value is revoked or is about to
be. A rollback runs the previous release with the current secret. A release
therefore never depends on a previous value of a secret.

The state of a flag is not configuration
([`038-feature-flags.md`](038-feature-flags.md) FF9), and this rule does not
cover it.

### RK5. The Way Back Is Tested Before the Release Is Published

Kind: **requirement**

**CI starts the previous release against the schema that the current release
produces.** The *previous release* is the newest published release of the
repository. The test has four steps:

1. Create a database with the migrations of the previous release.
2. Apply the migrations of the current release.
3. Run the migrate step of the previous release. It must exit with code zero,
   and it must leave the schema unchanged.
4. Start the server image of the previous release. `/readyz` must answer `200`
   ([`030-service.md`](030-service.md) SC1).

The first two steps are the gate of SD3. The last two steps are what a rollback
does in production, so a failure here is a rollback that does not work.

**A schema that is ahead is not a readiness failure.** SD3 requires `fail` when
the schema is behind the expected version. A schema that is ahead is the state
after every rollback, and the service must serve in it. A service that requires
an exact schema version cannot be rolled back.

**This test proves the structure. It does not prove RK3 for values.** A release
that writes a new status value passes all four steps. A reviewer therefore asks
one question about every change: *What does this change write that the previous
release cannot read?*

A product with an end-to-end suite can extend the test. The suite of the
current release writes data, and the suite of the previous release then runs
against that data. This standard permits the extension and does not require it.

A repository's first release has no previous release, and the test passes.

### RK6. The Operations Documentation States the Way Back, Its Limits, and How to Find the Cause

Kind: **convention**

A rollback is an operational procedure, so the operations documentation of the
repository that deploys the product contains it. The documentation states four
things:

- **The action.** The exact command or change that deploys the rollback target.
- **The confirmation.** How the operator learns which release answers
  afterwards. The build information of [`030-service.md`](030-service.md) SC5
  is the evidence.
- **What stays as it is.** The list of RK1, stated for this product. It names
  the notifications, the providers and the other systems that a rollback does
  not reach.
- **The alternative.** What the operator does when no rollback is supported: a
  correction in a new release, or a restore under BR7.

**A rollback is the first response when the newest deployment is the probable
cause.** The failure started after that deployment, and nothing else changed.
The operator then rolls back first and investigates afterwards. The previous
release is proven, and a correction that is written in a hurry is not.

**A rollback does not correct an older defect.** A defect can stay inactive for
weeks, until data or load exposes it. The newest deployment is then not the cause, and a
rollback removes a change that did no harm. The operator corrects such a defect
with a new release.

**One record answers the question *what changed*.** For each environment, an
operator can list every change in a stated period. The period is at least
thirty days. The list contains three kinds of change:

- Each deployment of a release.
- Each change of configuration (RK4).
- Each change to the state of a flag
  ([`038-feature-flags.md`](038-feature-flags.md) FF12).

An operator cannot roll back a change that the operator cannot name. Without
the record, a rollback is a guess about the cause. Most of the time in a long
failure is then spent on the search, and not on the correction.

## Classifying a Change

| Proposed change | Releases | Rollback | Why |
|---|---|---|---|
| Add a column that accepts null, and write to it | One | Supported | The previous release does not read the column, and it ignores the values. |
| Add a new status to a set that the previous release validates | Two | Supported | The first release accepts the status. The second release writes it (RK3). |
| Rename a column | Three | Supported at each release | SD4 gives the sequence. Each release keeps what its target reads. |
| Add a field to a job input | Two, or one with a new job name | Supported | An input that waits in the queue reaches the target's consumer after a rollback. |
| Change the format of a cached value | One | Supported | The key contains the version of the format, so the target does not find the new entries. |
| Compress the content of a column in place | Two | Supported | The first release reads both forms. The second release writes the compressed form. |
| Upgrade the database engine to a version with a new stored format | One, alone | Not supported | It is a one-way release. A restore is the only way back (RK3). |
| Turn off a function with a flag | None | Not a rollback | The current release continues to run (038 FF12). |
| Deploy the release from two versions ago | None | Not permitted | No rule keeps that release able to read the current data (RK2). |

## Decisions

Each entry names an alternative that was considered and states why this
standard does not adopt it.

- **A guarantee that reaches two or more releases back.** Every structure and
  every value would then stay readable for one more release at each step. The
  cost is paid on every change, and the test of RK5 would cover every pair of
  releases. The longer guarantee also serves the wrong case. It helps when the
  newest deployment is not the cause, and RK6 does not answer that case with a
  rollback.
- **A deployment that reaches a part of the traffic first.** It limits how many
  requests a faulty release receives. It needs several instances of a service,
  a router that divides traffic, and signals that compare the two releases. A
  product that runs one instance of each service has none of these. This
  standard does not require the practice, and it does not refuse it. The
  guarantee of RK3 is the same in both cases.
- **A second complete environment that stays ready.** A change of the router
  then returns traffic to the previous release at once. The environment costs
  as much as the first one. Both environments use the same database, so RK3
  still decides whether the previous release can serve. The practice is a
  faster form of RK1, and it changes no rule here.
- **A rollback that an alarm starts with no operator.** It needs signals that
  rarely raise a false alarm. A false alarm then removes a release that did no
  harm. An automatic rollback also cannot know that a release is one-way. The
  operator decides under RK6.
- **Every change behind a flag, so that no rollback is needed.** A flag cannot
  contain a migration or a new version of a dependency. Each flag also adds a path that the tests must run (038 FF12),
  and FF3 limits how long a flag can remain. A flag reduces how often a
  rollback is needed. It does not replace one.
