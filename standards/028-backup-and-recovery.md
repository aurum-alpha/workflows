# Backup and Recovery: Restore Is Exercised, Objectives Are Declared, and Erasure Survives a Restore

## Why This Exists

Most services store data, and every storage system can lose it. A disk can
fail, or an entire region can become unavailable. An operator can run the wrong
command, or an attacker can delete records with a stolen credential. The
simplest response is to enable automated backups. That response leaves four
problems unresolved:

- **An untested backup is unproven.** A team that has never restored a backup
  does not know whether the backup works.
- **A replica repeats the deletion.** A replica is a live copy of a database.
  It applies every change within seconds, including an accidental deletion.
- **The acceptable loss is undefined.** The *recovery point objective* (RPO)
  states how much recent data a service can lose, measured in time. The
  *recovery time objective* (RTO) states how long a service can operate without
  its data. Without both objectives, nobody can judge whether a backup plan is
  adequate.
- **A restore can reverse an erasure.** A backup taken before a person's data
  was erased still contains that data. Restoring the backup returns the data to
  the service.

This standard requires each service to declare both objectives and to test its
restores on a schedule. It also requires that erased data remains erased after
a restore.

## The Rules

### BR1. Every Stateful Backing Service a Service Owns Carries a Recovery Declaration

Kind: **convention**

**A service declares four things for every stateful server that it attaches:**

- How much of the data in that store the service is permitted to lose.
- How long the service is permitted to be without the store.
- How the copy is taken and kept.
- How the copy is proven to be restorable.

**The declaration is `recovery-declaration.json` at the service's root
([`000-platform.md`](000-platform.md) PC7). It is validated against
[`recovery-declaration.schema.json`](../contracts/backup-and-recovery/recovery-declaration.schema.json)**.
A store that has no declaration is a store that has no backup, and review
treats it as one. A reviewer therefore does not ask *is this backed up*,
because a checkbox can answer that question. The reviewer asks *where is the
declaration*, and the file is the answer.

The *recovery point objective* is the longest span of committed state that a
service is permitted to lose. The *recovery time objective* is the longest time
that a service is permitted to be without its state. Both terms have the
meaning that [NIST SP
800-34](https://csrc.nist.gov/pubs/sp/800/34/r1/upd1/final) and ISO 22301 give
them.

| Field | Values | What it decides |
|---|---|---|
| `service` | The service's logical name | Which service owns every store that the declaration lists. Each service has one declaration ([`025-structured-data.md`](025-structured-data.md) SD13). |
| `erasure_horizon` | ISO 8601 duration | The longest time that the data of an erased subject is permitted to remain in any copy. It limits every retention ceiling (BR5), and it is the retention period of the erasure ledger (BR6). Beside it, `runbook` contains the path of the BR8 procedure. |
| `stores[].kind` | `relational` · `object` · `document` · `filesystem` · `cache` | Which mechanisms are admitted (BR2). |
| `stores[].role` | `primary` · `derived` | Whether a backup exists at all (BR2). |
| `stores[].rpo`, `rto` | ISO 8601 durations | The two objectives. `rpo` is forbidden on a derived store, because everything that such a store loses can be rebuilt. `rto` is required on both roles, because a rebuild also takes time. |
| `stores[].mechanism` | One of the mechanisms in the BR2 table | How the copy is taken. |
| `stores[].encrypted` | `true` | That the copy is encrypted, as BR5 requires. The field states this, so nobody has to assume it. |
| `stores[].failure_domain` | `region` · `account` · `region_and_account` | Where the copy is stored in relation to the source (BR5). |
| `stores[].retention` | `floor`, `ceiling` | How long a copy is kept (BR5). |
| `stores[].drill` | `cadence`, `stale_after` | How often a drill proves that the store can be restored, and when the absence of a drill raises an alert (BR4). |
| `stores[].verification` | A list of checks | What the drill verifies in the restored store (BR4). |
| `stores[].rebuild` | `by: job` with the job's name, or `by: reads` | How the store is recovered without a backup. Only a derived store has this field. |

A *drill* is a scheduled test restore (BR4). Three readers use the declaration:

- **The platform** reads it to configure the mechanism and the lifecycle rules
  for retention.
- **The drill** reads it to find out what to restore and what to verify.
- **The deployment** reads it to find out whether the last drill is recent
  enough.

### BR2. The Role Decides Whether There Is a Backup, and the Engine's Mechanism Is the Backup

Kind: **requirement**

**A store is `primary` when it is the only copy of what it contains. It is
`derived` when a job can rebuild it from a primary**. The mechanism of the
engine backs up a primary store. A derived store has no backup. It declares
`rebuild`, which names the job or states that reads fill the store again. To
recover the store, that rebuild runs against the restored primary.

A backup of a derived store would be a second source of truth, and it could
disagree with the first. A declaration of a backup on a derived store is
therefore invalid. A declaration of `rebuild` on a primary store is also
invalid.

| Kind | Mechanism for a primary store | Why not the alternative |
|---|---|---|
| `relational` | `pitr`, which is *point-in-time recovery*: the engine continuously archives its write-ahead log or binary log, and the store can be restored to any instant | A scheduled dump can lose everything since the last dump, so its RPO is the interval between dumps. The RPO of PITR is the delay of the archive, which is measured in seconds. |
| `object` | `versioning`, with replication to the failure domain. Every overwrite and every delete keeps the prior version | A scheduled copy of the bucket misses every object that was written and deleted between two copies. Versioning is already the record of each point in time. |
| `document` | `snapshot` or `pitr`, whichever the engine offers continuously | The reason is the same as for `relational`. A primary JSON document store is a database in every sense that this standard uses. |
| `filesystem` | `snapshot` | A copy of the files in a live filesystem is not consistent at any instant. A snapshot is consistent. |
| `cache` | None. A cache is always `derived`, and it is rebuilt `by: reads` | A cache that must not be lost is a database with the wrong name, and it is declared as a database. |

**A queue is not a store that this document backs up**. The durable record of a
message is the outbox row in the database of the service that produced it
([`055-messaging.md`](055-messaging.md) AM4). That row is backed up with the
database. Messages in transit are delivered again or produced again, and the
inbox makes the repetition harmless (AM3).

**The service never performs its own backup.** No job in its images dumps a
table, copies a bucket or exports a collection. Such a job would cause three
problems:

- It would use the runtime credential against every table.
- The RPO of the store would become the interval between runs of the job.
- The job would store the copy in a place that the runtime credential can
  reach, which BR3 forbids.

Each part has one task. The service declares, and the mechanism of the engine
copies. The drill is the only part of backup that the service itself runs.

### BR3. The Backup Credential Is Not the Service's Credential

Kind: **requirement**

An attacker who obtains a service's credential can delete its data. If the same
credential can also reach the backups, the attacker can delete those too.
**Three credentials are used with a backup, and no process has more than the
one that its role needs.**

| Credential | Grants | Where it is stored | Where it is never stored |
|---|---|---|---|
| **Backup** | Read on the source, and write on the destination. | The platform's backup mechanism for the engine. | Any image of the service. Nothing that the service runs can take a copy, so nothing that it runs can write a copy to the wrong place. |
| **Restore** | Read on the destination. Create and destroy a temporary (*scratch*) stateful server. Write to a target store during a restore. | The service's recovery image alone (BR4). | The server, the pool, the ordinary jobs image and the migrate image. |
| **Runtime** | The access that [`035-workers.md`](035-workers.md) WK8 gives to the server, pool and jobs images. | Those images, and the recovery image for its run record (JB5). | The backup mechanism. |

The separation has one main result: **a compromise of the runtime credential
cannot destroy the backups**. That credential cannot write to the destination,
and it cannot delete a version there. The destination refuses a deletion under
any credential that the deployed images of the service hold. It does so through
an object lock or a retention rule that no identity of the service can change.
The copy therefore survives the event for which it exists.

The restore credential is the reason that the recovery image is separate, under
the credential criterion of WK2. It is the only deployed image that is
permitted to read a copy.

### BR4. Restore Is Exercised, and a Stale Drill Blocks a Deployment

Kind: **requirement**

**A backup that has not been restored recently is assumed to be unrestorable.**
Every primary store's declaration therefore states how often a drill runs.
`recovery.drill` is a periodic job under [`057-jobs.md`](057-jobs.md). It is
`periodic`, `single_flight`, `long`, and `idempotent` on its tick. It runs as a
one-shot from the recovery image, on the platform's runner
([`035-workers.md`](035-workers.md) WK5). One run performs these steps in this
order:

1. **It restores the data.** The newest copy of every primary store is restored
   into a scratch environment. The run records the copy's `as_of`, which is the
   latest committed instant that the copy contains. The scratch environment is
   an environment in the sense of [factor
   X](https://12factor.net/dev-prod-parity). It differs from production only in
   configuration.
2. **It migrates the schema.** The release's migrate image moves the restored
   relational store forward ([`025-structured-data.md`](025-structured-data.md)
   SD3). This is SD3's run from the previous release, against a real prior
   state. It also proves SD2's convergence, which means that a repeated
   migration gives the same result. The proof covers a copy that was taken
   after a migration was applied and before it was recorded.
3. **It replays the erasure ledger** (BR6) for every entry that is newer than
   `as_of`.
4. **It rebuilds every derived store** with the declared job, and it measures
   the time.
5. **It verifies the result** with every check in the store's `verification`
   list. That list can contain these checks:
   - **A query.** This is a SQL query that the repository authored
     ([`025-structured-data.md`](025-structured-data.md) SD1), with a minimum
     number of rows.
   - **A sample of object references.** The checksums stored in the sampled
     references must match the objects.
   - **Readiness.** The service's own server image is started against the
     scratch environment, and it answers `/readyz` with `200`
     ([`030-service.md`](030-service.md) SC1). This check is required in the
     list of every primary store. If the service cannot serve from a store, the
     store is not recovered.
6. **It measures the objectives.** The achieved RPO is the start of the drill
   minus `as_of`. The achieved RTO is the time from the start of the restore to
   readiness. When either is over its declared value, the drill ends as
   `failed`. The declaration is a promise, and the drill tests that promise
   before an incident does.
7. **It records the run and destroys the scratch environment.** The record is
   in `job_runs` ([`057-jobs.md`](057-jobs.md) JB5) and contains the achieved
   values. A restored copy of production data therefore exists only for
   minutes, and under one credential.

**The absence of a successful drill is the failure**, as JB8 states. The
declaration states `stale_after` beside `cadence`. The platform raises an alert
when the newest `succeeded` row of `recovery.drill` is older than
`stale_after`. Only success counts. A drill that runs every week and fails
every week is stale.

**The same query gates deployment**. `recovery.assert_drilled` is a blocking
job at the deployment step, and it runs once for each release. It reads the
newest `succeeded` drill row, and it exits as `failed` when that row is older
than `stale_after`. The period starts at the first copy. When the oldest copy
of a store is younger than the cadence, no drill is due yet, and the store is
not stale.

### BR5. Backups Are Encrypted, Out of the Source's Failure Domain, and Retained Between a Floor and a Ceiling

Kind: **requirement**

**A backup is encrypted**, at rest and in transit, under a key that the runtime
credential cannot use. The declaration states `encrypted: true`. A reviewer can
then see the property. Without that statement, the encryption would depend on a
default that somebody can change.

**A backup is in a different failure domain from its source**. A *failure
domain* is the set of things that one failure can affect together. For
production, the copy is in a different region, a different account, or both,
and the declaration states which. Each choice protects against a different
event:

- **A different region** survives the loss of the source region.
- **A different account** survives the compromise or deletion of the source
  account, which is what a leaked credential can cause.

Neither one replaces the other. The declaration therefore admits `region`,
`account` and `region_and_account`, and nothing weaker. A snapshot beside its
source improves availability, but it is not a backup.

**A backup is retained between a declared floor and a declared ceiling.** The
*floor* is the shortest time for which a copy is kept. The *ceiling* is the
longest.

The floor is at least as long as the drill cadence (`drill.cadence ≤
retention.floor`). If the time between drills were longer than the floor, a
broken mechanism could remain unnoticed for too long. A drill could
then find the problem at a time when no restorable copy remains within the
retention period.

Thirty days is the recommended floor. A monthly reconciliation is the shortest
business cycle that reads all of the data. When it finds corrupted data, a copy
from before the corruption must still exist.

The ceiling is limited by the service's `erasure_horizon` (`retention.ceiling ≤
erasure_horizon`). A copy that is older than the horizon is erased data that
the service still holds. The horizon is what the service tells its data
subjects about how long a copy can remain after their request. The service
tells them this under the data subject rights standard.

Ninety days is the recommended horizon. A longer horizon needs a reason, which
the repository records. The lifecycle rule of the destination deletes a copy
after the ceiling. A job of the service never does so (BR3).

### BR6. Erasure Survives a Restore

Kind: **requirement**

A backup can contain the data of a person whose data was erased after the
backup was taken. **After any restore, every erasure that the service performed
is performed again before the service receives traffic. No restore then brings
erased data back**. The mechanism is the erasure ledger.

The ledger records every erasure that the service has carried out. It has one
entry for each erased subject and each request, and
[`erasure-ledger.schema.json`](../contracts/backup-and-recovery/erasure-ledger.schema.json)
defines the form of an entry. An entry contains these values:

- The public id and the type of the subject
  ([`020-identifiers.md`](020-identifiers.md) IP1).
- The tenant.
- The public id of the erasure request.
- The instant of the erasure.
- The entities that the erasure changed, with the treatment that each one
  received.

The four treatments are these:

- `delete` is for rows that were removed.
- `anonymise` is for rows that were kept, with the subject's fields
  transformed.
- `reduce` is for rows that were kept under a legal basis, with every column
  removed that the basis does not need
  ([`082-data-subject-rights.md`](082-data-subject-rights.md) DR5).
- `redact` is for audit events that were kept, with their identification
  removed. It applies only where a product built redaction
  ([`080-audit.md`](080-audit.md) AE11).

A row that was kept whole under a legal basis is not in the entry, because the
erasure did not change it.

The ledger contains identifiers and never personal data, because it is kept
after the erasure for the whole retention window.

**The ledger is kept in two places, and the second copy is the one that
matters**. The first is a table in the service's database. The erasure job
writes the entry in the same transaction as the erasure, so the two cannot be
separated. [`080-audit.md`](080-audit.md) AE8 and
[`055-messaging.md`](055-messaging.md) AM4 use the same reasoning.

The second is an append-only copy in the failure domain of the backups. A
per-event job delivers it through the outbox, so the copy is as reliable as the
erasure.

The table is the place to query the ledger. **Replay reads the copy**, because
a restore returns the table to its earlier state. A database that is restored
to `as_of` has no entry for any erasure after `as_of`. Those are precisely the
erasures that must be replayed. An implementation that reads the restored table
replays nothing that matters. It also passes every test that does not perform a
restore.

**Replay runs the erasure again.** For every entry whose `erased_at` is later
than `as_of`, the restore runs the service's erasure job for that subject
again. This is the same job that the data subject rights standard defines, with
the same declared treatments. The restore also writes the entry back into the
restored table. Irreversible destruction is idempotent
([`057-jobs.md`](057-jobs.md) JB2).

When an entry is replayed against a copy that never contained the subject, the
replay therefore has no effect. Replaying every entry is admitted where that is
simpler than selecting the newer ones. Replay never deletes audit events. It
redacts them only where the product built redaction (080 AE11), so a restore
leaves the audit trail as it was.

**Replay is complete before the service is ready.** Until the run record of the
replay is `succeeded`, the restored service answers `/readyz` with `503`. A
server that accepts requests between the restore and the replay serves erased
data, even if the period is short.

Entries are retained for the `erasure_horizon` and no longer. After that time,
no copy contains the subject, and the entry is itself a record that a person
existed.

### BR7. A Restore Is a Deployment

Kind: **convention**

**A restore is not an operation on a database. It is a deployment of a release,
and its first step replaces the state**. It names a release and an environment.
Its steps run in this order, and each step is blocked until the step before it
has succeeded:

| Step | What runs | Credential | Why here |
|---|---|---|---|
| 1 | Every primary store is restored to one `as_of`. The instant of the relational store is the reference, and the object store is restored to its versions at the same instant | restore | All stores need one instant. Otherwise, a row can refer to an object version that does not exist yet. The row is the source of truth, as [`026-blob-storage.md`](026-blob-storage.md) states. After a restore, an object without a row is an orphan, and the purge job removes it. A row without an object is a finding of the verification. |
| 2 | The release's migrate image, forward from the schema version of the copy | migration | This is a real use of SD3's run from the previous release. SD2's convergence makes a copy that was taken during a migration safe. |
| 3 | The replay of the erasure ledger (BR6) | runtime | It runs before anything can read the data. |
| 4 | The declared jobs, which rebuild the derived stores | runtime | The derived stores depend on the final state of the primary stores. |
| 5 | The servers and workers start, and readiness admits traffic | runtime | `/readyz` is `503` until steps 2 to 4 have `succeeded` run records. |

`recovery.restore` is an `on_demand`, `single_flight`, `long`, `idempotent` job
that an operator triggers. The key that the operator supplies identifies the
run, so a retried restore continues and does not start again (WK4). The job
emits an audit event under [`080-audit.md`](080-audit.md), with the operator as
the actor and the store as the target. A restore is the most consequential
write that a service receives, and the fourth item of AE5 covers it.

**A restore loses everything after `as_of`, and this standard states that loss
so that nobody discovers it during an incident**. It has these effects:

- **Restored outbox rows are sent again.** The inboxes of AM3 make the
  repetition harmless downstream.
- **Some published messages no longer match the state.** Messages that were
  published after `as_of` describe changes that the restored state no longer
  contains. A consumer that acted on such a message holds an effect whose cause
  no longer exists.

The product's domain decides how to reconcile those effects, and the runbook
names who does it. A restore over a live store is the one case in which a
service actually loses the data that its RPO permits. In every other case, the
RPO is only a declared value.

The recovery of the platform itself includes the runner, the backup mechanism
and the registry. The operations documentation of the platform covers it.

### BR8. The Runbook Is in the Repository, and the Drill Runs It

Kind: **convention**

A *runbook* is a documented procedure that an operator follows. **The recovery
of a whole environment is a documented procedure in the repository's operations
documentation, at the path that the declaration names. The drill executes the
commands of that procedure**. This applies rule 3 of AGENTS.md to the procedure
that is most likely to be run under pressure by somebody who did not write it.

The runbook states these points:

- For each store, in order, the command that restores it, in the form that WK4
  defines.
- The credential that the operator needs, and where it is issued.
- How to choose `as_of`.
- What a successful verification looks like.
- What is lost after `as_of`, and who reconciles it.
- Who is informed.

When the drill does not execute a step of the runbook, nobody has tested that
step.

## Classifying a Store

| Store | Kind · role | Mechanism | Drill verifies | Why |
|---|---|---|---|---|
| The service's relational database | `relational` · `primary` | `pitr` | A query over the table without which the product cannot operate, plus readiness | It is the system of record, and its `as_of` is the reference for every other store. |
| The bucket that contains user uploads | `object` · `primary` | `versioning` | A sample of references whose checksums match the objects, plus readiness | The rows refer to the objects, and the objects have no other copy. |
| A search index or a materialised read model | `document` · `derived` | `rebuild` by its projection job | The rebuild is complete within `rto` | Every document is a projection of rows that a primary store contains. |
| A cache | `cache` · `derived` | `rebuild` by `reads` | Nothing. An empty cache only makes the service slower for a short time | A cache that must be restored is a database. |
| A read replica | Not in the declaration | — | — | It applies every delete within seconds. It serves availability, and not recovery. |
| A snapshot in the source account under the source credential | Not a backup | — | — | It survives the failure of a disk, but it does not survive a leaked credential. No admitted failure domain is that weak. |
| The queue | Not in the declaration | — | — | The outbox row is the durable record, and the transport delivers the message again. |

## The Artifacts

As PC3 requires, these files are stored under
[`contracts/backup-and-recovery/`](../contracts/backup-and-recovery/):

- **`recovery-declaration.schema.json`** contains BR1's declaration, with its
  conditional rules for each role and kind. It also states the four arithmetic
  relations that the test runner checks: `floor ≤ ceiling`, `ceiling ≤
  erasure_horizon`, `cadence ≤ floor` and `cadence ≤ stale_after`.
- **`erasure-ledger.schema.json`** contains BR6's entry. Its set of treatments
  and its set of properties are both closed.
- **`corpus.json`** contains the conformance test cases in three parts:
  `declarations`, `ledger` and `drills`.
