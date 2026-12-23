# Data subject rights: export and erasure as endpoint contracts, and the inventory that makes them answerable

## Why this exists

A person can ask a service for a copy of the data that it holds about them.
They can also ask the service to erase it. A service that improvises its
response cannot state where all of the personal data is. Examples are a script
that is written when the request arrives, and a delete that cascades through
the database.

This standard requires each service to declare that information first. The
declaration lists each store that holds personal data and the column that
connects each row to a person. It also states the treatment of each row when
the person leaves. An export or an erasure is then a job that processes the
declaration in dependency order. The standard also specifies the routes, the
statuses, the grace period before an erasure, and the proof that an erasure was
completed.

## The rules

### DR1. The data inventory is the precondition, and it is a declaration

Kind: **requirement**

**Every store that holds data about a person is declared in
`data-inventory.json` at the service's root
([`000-platform.md`](000-platform.md) PC7), against
[`inventory.schema.json`](../contracts/data-subject-rights/inventory.schema.json)**.
There is one inventory per service, because 025 SD13 gives each service its
own stores and none can declare another's. An entry names the store and its
kind (`relational`, `document`, `blob`, `external`), and the column that ties
a row to the subject. Where the subject is reached indirectly, the entry names
the entry through which that column resolves (`via`). The entry also states
whether the store is tenant-scoped, its treatment on erasure (DR5), and
whether it is in the export (DR3).

Consent and purposes are not declared here. A record of processing says why
data is held; the inventory says where it is and what happens when the
subject asks.

**One entry per subject column, not per table**. A row that names two people
is two entries with two treatments. Examples are a message with a sender and a
recipient, and an audit event with an actor and a target. Erasure targets a
subject, and a subject can appear in either position. An implementation that
reasons per row gets exactly one of the two right. That is the failure 080
AE11's redaction corpus already detects, arriving here for every table.

**A store with no personal data is declared too**, with `treatment: none` and
a reason. The inventory is complete when every table in the engine's catalog
has an entry. The coverage check enumerates the catalog to prove it. That is
025 SD6's pattern, for the same reason. A list of tables to check rots the day
someone adds a table, and an enumeration cannot. So absence from the inventory
is the finding, rather than a table quietly assumed clean.

The check also refuses an inventory it cannot execute. That is a retained or
excluded column the table lacks, a `via` naming no entry, or two membership
entries (DR4). It is also a `NOT NULL` non-text column that is neither
structural nor retained, for which reduction has no value to write. That last
case is fixed by an expand migration (025 SD4) or by retaining the column. It
is never fixed by the job improvising a sentinel.

### DR2. Both rights are request resources under one status machine

Kind: **convention**

A requester exercises either right by creating a request resource, shaped by
[`request.schema.json`](../contracts/data-subject-rights/request.schema.json),
and reading it until it is terminal. The routes, under 050 HA5's prefix:

| Route | Who | Authorized by |
|---|---|---|
| `POST /v1/me/data-exports` · `GET …/{id}` · `GET …/{id}/download` | the subject | identity: the actor is the target |
| `POST /v1/me/erasures` · `GET …/{id}` · `POST …/{id}/cancel` | the subject | identity: the actor is the target |
| `POST /v1/tenants/{tenant_id}/subjects/{subject_id}/data-exports` | a tenant administrator | `data_subject.export` in the tenant's scope (070 RB5) |
| `POST /v1/tenants/{tenant_id}/subjects/{subject_id}/erasures` | a tenant administrator | `data_subject.erase` in the tenant's scope (070 RB5) |
| `POST /v1/tenants/{tenant_id}/subjects/{subject_id}/legal-holds` · `POST …/{id}/release` | a tenant administrator | `legal_hold.place` · `legal_hold.release` |

The four permissions are declared per 070 RB1, so the administrator's form has
a check and the audit event an action (080 AE3). The self-service form is
authorized by identity, and audits under the same action string. So one query
finds every export of one person's data, whoever asked (080 AE5's sixth
floor).

**Statuses** are one vocabulary for both kinds: `pending`, `running`,
`completed` and `failed`. Per kind there are `expired` (an export whose
package window closed), and `cancelled` and `held` (an erasure). The schema
binds which fields each status requires. A completed export requires its
package, and a completed erasure its result (DR7). A held erasure requires its
hold (DR6), and a failed request its problem type and detail. So **a request
cannot claim completion without the thing completion produced.**

Errors are 050 HA3 problem types, stable per class:
`erasure-not-cancellable` (409), `export-not-ready` (409), `export-expired`
(410), `hold-exists` (409).

**One open request per subject per kind**. A second creation while one is open
returns the open resource with `200`, rather than a new one with `201`.
Creation honours `Idempotency-Key` per 050 HA6, and the job is `idempotent` on
the request id per 057 JB2. A retried click, a retried request and a
redelivered message produce one export and one erasure.

**Deadlines are a floor the service meets, and lateness is an alert**. Every
request carries `deadline_at`: 72 hours after creation for an export, and 72
hours after the grace period for an erasure. The strictest common regime
allows a month. The 72-hour figure is an engineering floor. Once the inventory
exists the work is a job over a declaration, and only a backlog makes it slow.
A request open past its deadline is an alert, computed from the request table
the way 057 JB8 computes staleness.

### DR3. The export: a job-built package, tenant-bounded, delivered as a blob

Kind: **convention**; tenant-bounded: **requirement**

**Creating an export request writes the request row and one
`data_export.requested` message to the outbox in one transaction** (055 AM4).
The pool then runs `export.build`: per-event, serial per request, `long`,
`idempotent`. It is never "process pending exports nightly", which 057
refuses.

**The package is a zip containing `manifest.json`, one `rows/<entry>.jsonl`
file per exported entry, and one `blobs/<entry>/<object public id>` file per
object the subject's rows own**. ZIP is a container every operating system
opens, and JSON Lines is a row format a job streams in keyset batches (057
JB7). **Where a store carries two entries, the rows file is suffixed
`.<subject_column>`**. Each `.jsonl` line is one row as JSON: snake_case keys
(050 HA8), and primitives in 020's wire forms. The line carries every exported
column except the internal key (020 IP1, excluded without being named) and
the entry's `export_excludes`. An exported entry with no rows for this subject
still yields an empty file, so a recipient can tell *nothing held* from *not
exported*.

The manifest,
[`manifest.schema.json`](../contracts/data-subject-rights/manifest.schema.json),
lists every file with its SHA-256. It names the request, subject, tenant, the
release that built it, and the digest of the inventory it was built from. The
package is a function of the inventory, and that is the join a reviewer uses.

**`export: false` needs one of three reasons**. The rows are credential
material (a session, whose id is a credential under 090 WC1). Or they are a
derived projection of entries already exported (a search index under 027). Or
they are a provider's copy of what the service already exports.
`export_excludes` names the columns withheld from an exported entry: a
credential hash, or the columns describing another person in a shared row.
**The package never carries a credential, a secret, an internal key, or
another person's data.**

**Tenancy bounds the package**. Scoped entries contribute the request's
tenant's rows, and global entries the subject's. So a person in two tenants
receives two packages from two requests. That is 025 SD6's isolation applied
to the one read that crosses every table. **Delivery is through the service,
and never a URL, on the resource or anywhere else.**

The job writes the package to the service's own bucket under 026, as an object
the request row owns. `GET …/{id}/download` checks the requester and streams
the object per [`026-blob-storage.md`](026-blob-storage.md) BS5 with
`Content-Disposition: attachment`, answering `200`. The package is available
for seven days from completion. After that the route answers `410
export-expired`, the request reads `expired`, and the retention job deletes
the object. A concentrated copy of personal data is held no longer than the
person needs to collect it.

### DR4. Erasure is a grace period, then a job that walks the inventory in order

Kind: **requirement**; the grace period: **convention**

**Creating an erasure request starts a grace period, fourteen days by default,
during which nothing moves and the subject can cancel**. The subject is told
at creation and at cancellation through 058's security floor. So a request
made from a borrowed session is seen by its owner while it can still be
withdrawn. A product shortens the grace in its **Conventions** with a reason.
It never lengthens the grace past the point where grace plus the 72-hour floor
exceeds the shortest statutory deadline it is under. Fourteen days is the
longest default that leaves room for a failed run and a retry under a
one-month regime.

**A recovery window for a closed account is a separate clock.** It is the
product's policy under [`025-structured-data.md`](025-structured-data.md)
SD12, and it never lengthens this one.

Once grace has ended the request is no longer cancellable (`409
erasure-not-cancellable`). The data is moving in batches, and a cancellation
now would leave a state nobody declared.

**Dispatch is a periodic job and the erasure is a per-event job**, split the
way 057's `digest.schedule` and `digest.send` are. `erasure.dispatch` runs
hourly, single-flight. It selects requests whose grace has ended and that
carry no hold (DR6), and moves each to `running`. It writes one `erasure.due`
message per request to the outbox. `subject.erase` runs per event, serial per
subject, `long`, `idempotent`, and does the work.

**The job walks the inventory children before parents**. Entries carrying
`via` are treated before the entry they name. So a foreign key never dangles
mid-run, and a crash between batches leaves a state a rerun continues from.
Within an entry the work is keyset batches, one transaction each, with a
checkpoint after every batch (057 JB7, JB10). The job applies the declared
treatment (DR5) to the tenant's rows for a scoped entry, and to all rows for a
global one.

Blobs go through 026's mechanism as their owning rows go, and documents
through 027's. An `external` entry goes through the provider's interface, and
a failure there fails the run. Notification suppression under 058 happens
first.

**Global rows go when the last membership goes**. The inventory marks one
entry as the subject's tenant memberships. A scoped erasure treats the
tenant's rows, then checks whether a membership remains in any other tenant.
If none does, the global entries (the person row, the identity link) are
treated, and 060 AU4's `revokeAppAccess` is called. A product with no
membership entry treats global rows on every erasure. The application never
disables the identity itself (AU4); it revokes its own access and records it.

**The order is fixed, and the corpus checks it**. It is suppression, scoped
entries children-first, the membership test, global entries children-first,
`revokeAppAccess`, the two records of DR7, then `completed`.

### DR5. Three treatments, and anonymisation is an allowlist

Kind: **requirement**

An entry declares what happens to the subject's rows, and there are three
answers. There are three things a row can be after its subject leaves: gone,
kept without the person, or kept with the person under an obligation.

| Treatment | The rows | The declaration carries |
|---|---|---|
| `delete` | Removed. The default, per 025 SD12. | Nothing further. |
| `anonymise` | Reduced to their structural columns plus `retained_columns`; every other value tombstoned. The row remains for the rows that reference it and identifies nobody once every entry is treated. | `retained_columns`, an allowlist, declared even when empty. Optionally a `stamp`. |
| `retain` | Reduced the same way, keeping the subject linkage, and deleted by the retention job when the basis expires. | `retained_columns`, and `legal_basis`: a `kind` from a closed set, a `reference` naming the obligation, `retain_for`, and the column it counts `from`. |

**Structural columns survive every reduction**. They are the internal key, the
public id, the isolation columns (025 SD5), `created_at` and `updated_at`, the
entry's subject column, and the stamp columns. **Everything else is tombstoned
unless the allowlist names it**: `NULL` where nullable, the literal `[erased]`
where `NOT NULL` text.

It is an allowlist and never a denylist, for two reasons. A list of columns to
scrub is complete only until the next migration. And the column that leaks is
the free-text one: a notes field carrying a phone number is personal data
whatever its name says.

**What `anonymise` leaves is 080 AE11's shape, generalised**. The subject's
public id remains on the rows that referenced it, and resolves to a shell row
that identifies nobody. That is how a redacted audit event keeps `target.id`
and loses `display`. The residue is anonymous on one condition: every entry
naming the subject has been treated.

**The audit store is declared `retain`, never `delete` or `anonymise`**. Its
events record who did what, so 080 AE4 keeps them whole when a person leaves. Each of its two entries, by actor and by target, retains every column.
The basis is `legal_claims`, and its reference is 080 AE4. Its `retain_for` is
the product's retention period, counted from `occurred_at`.
080 AE7's operation is what deletes the events once that period ends.

A product that built redaction (080 AE11) declares its target entry
`anonymise` with the AE11 stamp (`erased_at`, `erased_subjects`) instead. The
actor entry stays `retain`.

**`retain` is the only treatment that keeps personal data against the
subject's request. It is admitted only with the obligation named and an expiry
declared**. The `kind` is closed (`legal_obligation`, `legal_claims`,
`contract`), so a declaration cannot invent a basis. The kinds are the W3C
Data Privacy Vocabulary's legal-basis concepts, so a retention declaration
maps onto a record of processing without translation.

The `reference` names the statute, clause or claim. A retained row is reduced
at erasure time, not at expiry. The invoice keeps its amount, currency, issue
date and tax id for seven years, and loses the billing email now.

On expiry `retention.purge`, 057's own periodic example, deletes it. The
schema refuses a basis without `retain_for`, because a basis with no expiry
keeps personal data forever. In every treatment the job reads the declaration and applies
the tombstone rule. A product wanting a richer transformation, such as a
generalised postcode or a bucketed age, declares the derived column as
retained. It populates that column in ordinary code. So the job stays a
function of the declaration and is never ad hoc.

### DR6. A legal hold suspends deletion, is audited, and is visible

Kind: **requirement**

**A hold is a row naming a subject, placed and released by an administrator
holding `legal_hold.place` and `legal_hold.release`**. **Both acts are
audited** under those action strings (080 AE3). While a hold stands, no
deletion for that subject runs. The dispatcher moves an erasure whose grace
ends to `held`, and `retention.purge` skips the subject's expired rows. A hold
does not suspend export: it preserves evidence, not the person's right to see
it. Nor does it suspend cancellation, which remains the subject's while
nothing has run.

**Release resumes; it does not complete**. A released request returns to
`pending` and the next dispatch runs it, with no new request or verification.

**The hold is visible on the request** as `hold.id` and `hold.placed_at`. The
administrator's reason is not, because it can name a dispute the subject is a
party to. A hold carries a `review_at`, and a hold past review is a finding in
057 JB8's shape. A hold nobody reviews is retention forever under a better
name. The hold table is itself an inventory entry, `retain` under
`legal_claims`.

### DR7. Every erasure leaves two records: the audit event and the ledger entry

Kind: **requirement**

An erasure that cannot be proved ran is a promise. The job therefore ends by
writing two records in the same transaction as its last batch. A request is
`completed` only when both exist.

**The audit event** (080) has action `data_subject.erase`, actor the
requester, and target the subject. It is written like any other event, with
both displays as they were at the time. Where the product built redaction
(080 AE11), the event carries the subject's public id and no display. Its
`erased_at` and `erased_subjects` then name the subject from the moment it is
written.

**The erasure ledger entry** (028) carries the subject's public id, the
tenant, the request id, the entries treated and the instant. It is what a
restore replays before a service is readmitted to traffic, so a backup taken
before the erasure cannot resurrect what it removed. Its retention is 028's to
state. The ledger's treatment vocabulary is 028's: `delete`, `anonymise`, and
`redact` for an append-only store carrying AE11's stamp. `redact` is what this
standard's `anonymise` means on the audit store, where a product built it.

A `retain` entry writes nothing to the ledger, because nothing was done to the
row. The longest any copy of an erased subject's data persists is the
service's `erasure_horizon` (028 BR5). That is the number stated to subjects.
The request's `result` carries both ids, the counts, and whether identity
access was revoked. So the resource answers *what happened* without a log
query.

### DR8. A tenant leaving takes its subjects' data with it

Kind: **requirement**

A tenant offboarding is an erasure over every row the tenant owns. It runs as
an operator-triggered job, `tenant.offboard`: on-demand, single-flight,
`long`, `idempotent`. Its shape depends on 025 SD6's isolation mechanism, and
is stated here so the mechanism is chosen with this cost known. Under **one
database per tenant** it is a reduction followed by a drop. The retain and
anonymise treatments run, so that only rows with a legal basis remain. The
database is held read-only under the retention credential until
`retention.purge` reports nothing left, and the drop is the final operator
step.

The bucket follows 026's deletion rules the same way. Under **row-level
isolation** it is an erasure over every scoped table, enumerated from the
catalog as SD6's gate enumerates them, children before parents. In both,
subjects who belong to other tenants keep their rows there. Global rows go
only when DR4's membership test says so. The tenant's *subjects'* data is
treated by the same declaration as any single erasure.

## Classifying a store

| Store | Entry | Why |
|---|---|---|
| the person row | `anonymise`, `retained_columns: []`, global, `export_excludes: [password_hash]` | Becomes the shell every other row can still reference; the hash is a credential and leaves with nothing. |
| tenant memberships | `delete`, `membership: true` | The row that says the subject belongs; its absence everywhere is what lets global rows go. |
| invoices | `retain` under `legal_obligation`, seven years from `issued_at`, keeping amount, currency, issue date and tax id | The obligation names the columns; the billing email is not among them and goes now. |
| audit events | two `retain` entries, by actor and by target, every column retained, `legal_claims` under 080 AE4 for the retention period, third-party columns excluded from export | The trail records who did what, and a person leaving changes none of it (080 AE4). |
| messages | two `anonymise` entries, by sender and by recipient, keeping body and time | The other party still holds the message (025 SD12); the subject's identity behind it is gone. |
| notification provider | `external`, `delete`, `export: false` | A copy the service placed there, removed through the provider's interface. |

## The artifacts

Per PC3, under
[`contracts/data-subject-rights/`](../contracts/data-subject-rights/):

- **`inventory.schema.json`**: DR1's declaration and DR5's treatment
  vocabulary as conditional rules.
- **`request.schema.json`**: DR2's resource and its status machine, with the
  fields each kind and status requires and forbids.
- **`manifest.schema.json`**: DR3's manifest, with provenance, the row format,
  and every file with its digest.
- **`corpus.json`**: seven parts over one fixture: `inventory`, `requests`,
  `coverage`, `erasure`, `export`, `hold` and `transitions`.
