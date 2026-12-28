# Data Subject Rights: Export and Erasure as Endpoint Contracts, and the Data Inventory That They Need

## Why This Exists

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

## The Rules

### DR1. The Data Inventory Is the Precondition, and It Is a Declaration

Kind: **requirement**

A service can export or erase a person's data only if it knows every place
where that data is stored.

**Every store that holds data about a person is declared in a data inventory.**
This is the file `data-inventory.json` at the service's root
([`000-platform.md`](000-platform.md) PC7). It conforms to
[`inventory.schema.json`](../contracts/data-subject-rights/inventory.schema.json).
Each service has one inventory. 025 SD13 gives each service its own stores, so
no service can declare the stores of another.

Each entry in the inventory states the following:

- The name of the store and its kind: `relational`, `document`, `blob` or
  `external`.
- The column that connects a row to the subject. This is the *subject column*.
- The entry through which that column resolves (`via`), when a row reaches the
  subject indirectly through another store.
- Whether the store is tenant-scoped, which means that each row belongs to one
  tenant.
- The treatment of the rows on erasure (DR5).
- Whether the rows are in the export (DR3).

The inventory does not declare consent or purposes. A separate document, the
record of processing, states why the data is held. The inventory states where
the data is, and what happens to it when the subject makes a request.

**The inventory has one entry for each subject column, and not one for each
table.** A row can name two people. It then has two entries, with two
treatments. Examples are a message with a sender and a recipient, and an audit
event with an actor and a target.

The reason is that an erasure applies to a subject, and a subject can appear in
either position. An implementation that decides one treatment for the whole row
is right for exactly one of the two people. The redaction test cases of 080
AE11 already detect that failure for audit events. This rule applies the same
reasoning to every table.

**A store with no personal data is declared too.** Its entry has `treatment:
none` and a reason. The inventory is complete when every table in the engine's
catalog has an entry. The *engine's catalog* is the database engine's own list
of its tables. The coverage check reads every table from that catalog to prove
that the inventory is complete.

025 SD6 uses the same method for the same reason. A manual list of tables to
check becomes incomplete on the day that somebody adds a table. A list that is
read from the catalog cannot become incomplete in this way. A table that is
absent from the inventory is therefore a finding. It is never silently assumed
to contain no personal data.

The check also refuses an inventory that the jobs cannot execute. It refuses
each of these cases:

- The entry names a retained or excluded column that the table does not have.
- A `via` names no entry.
- Two entries are marked as the membership entry (DR4).
- A column is `NOT NULL`, is not text, and is neither structural nor retained
  (DR5). The reduction of the row then has no value to write in that column.

An expand migration (025 SD4) corrects the last case, or the entry declares the
column as retained. The job never corrects it by inventing a placeholder value.

### DR2. Both Rights Are Request Resources Under One Status Machine

Kind: **convention**

A job performs the export or the erasure after the request is made. The
requester therefore needs a resource that states the progress and the outcome.
A *status machine* is a fixed set of statuses and the permitted changes between
them.

A requester exercises either right by creating a request resource. The
requester then reads that resource until it reaches a final status. The schema
[`request.schema.json`](../contracts/data-subject-rights/request.schema.json)
defines its shape. The routes are under the prefix that 050 HA5 defines:

| Route | Who | Authorized by |
|---|---|---|
| `POST /v1/me/data-exports` · `GET …/{id}` · `GET …/{id}/download` | the subject | identity: the actor is the target |
| `POST /v1/me/erasures` · `GET …/{id}` · `POST …/{id}/cancel` | the subject | identity: the actor is the target |
| `POST /v1/tenants/{tenant_id}/subjects/{subject_id}/data-exports` | a tenant administrator | `data_subject.export` in the tenant's scope (070 RB5) |
| `POST /v1/tenants/{tenant_id}/subjects/{subject_id}/erasures` | a tenant administrator | `data_subject.erase` in the tenant's scope (070 RB5) |
| `POST /v1/tenants/{tenant_id}/subjects/{subject_id}/legal-holds` · `POST …/{id}/release` | a tenant administrator | `legal_hold.place` · `legal_hold.release` |

The service declares the four permissions as 070 RB1 requires. The
administrator's routes then have a permission to check, and the audit event has
an action to name (080 AE3). The subject's own routes are authorized by
identity, and they are audited under the same action string. One query
therefore finds every export of one person's data, whoever requested it. The
sixth category in 080 AE5 requires an audit event for such an export.

**Both kinds of request use one set of statuses.** These are `pending`,
`running`, `completed` and `failed`. Some statuses belong to one kind only:

- An export can be `expired`, when the period in which its package is available
  has ended.
- An erasure can be `cancelled` or `held`.

The schema states which fields each status requires:

- A completed export requires its package.
- A completed erasure requires its result (DR7).
- A held erasure requires its hold (DR6).
- A failed request requires its problem type and its detail.

As a result, **a request cannot state that it is completed without the thing
that completion produced.**

Errors are problem types under 050 HA3, and each class of error has a stable
type: `erasure-not-cancellable` (409), `export-not-ready` (409),
`export-expired` (410) and `hold-exists` (409).

**A subject has at most one open request of each kind.** While one is open, a
second creation returns the open resource with `200`. It does not return a new
resource with `201`. The create route accepts an `Idempotency-Key` as 050 HA6
states. The job is `idempotent` on the request id, as 057 JB2 defines it. A
repeated click, a repeated HTTP request and a message that is delivered twice
therefore produce one export and one erasure.

**Every request has a deadline, and a late request raises an alert.** The field
`deadline_at` contains the deadline. For an export, it is 72 hours after
creation. For an erasure, it is 72 hours after the grace period ends.

The strictest common data-protection regime allows one month. The 72 hours are
an engineering floor, which is the minimum that the service must achieve, and
not a legal limit. After the inventory exists, the work is a job that processes
a declaration, and only a backlog makes it slow. A request that is still open
after its deadline raises an alert. The alert is computed from the request
table, in the same way that 057 JB8 computes whether a periodic job is stale.

### DR3. The Export: A Job-Built Package, Tenant-Bounded, Delivered as a Blob

Kind: **convention**; tenant-bounded: **requirement**

**One transaction creates an export request.** It writes the request row and
one `data_export.requested` message to the outbox (055 AM4). The pool then runs
the job `export.build`. The job runs once for each event, one run at a time for
each request, and it is declared `long` and `idempotent`. The work is never a
nightly job that processes all pending exports, because 057 refuses that
design.

**The package is a zip file.** Every operating system can open one. It contains
the following:

- One `manifest.json`.
- One `rows/<entry>.jsonl` file for each exported entry.
- One `blobs/<entry>/<object public id>` file for each object that the
  subject's rows own.

The rows are in JSON Lines format, which a job can write as a stream in keyset
batches (057 JB7). **When a store has two entries, each rows file has the
suffix `.<subject_column>`.** The suffix comes before the `.jsonl` extension.

Each line of a `.jsonl` file is one row as JSON. Its keys are in snake_case
(050 HA8), and its primitive values are in the wire forms of 020. The line
contains every exported column, with two exceptions:

- The internal key is excluded, and no entry has to name it (020 IP1).
- The columns in the entry's `export_excludes` are excluded.

When an exported entry has no rows for this subject, the package still contains
an empty file. The recipient can then distinguish *nothing held* from *not
exported*.

The manifest is defined by
[`manifest.schema.json`](../contracts/data-subject-rights/manifest.schema.json).
It lists every file with its SHA-256. It also names the request, the subject,
the tenant and the release that built the package. Finally, it contains the
digest of the inventory from which the package was built. The inventory alone
determines the content of the package, so a reviewer uses that digest to
connect a package to its inventory.

**An entry can declare `export: false` for one of three reasons only:**

- The rows are credential material. An example is a session, whose id is a
  credential under 090 WC1.
- The rows are a derived projection of entries that are already exported. An
  example is a search index under 027.
- The rows are a provider's copy of data that the service already exports.

`export_excludes` names the columns that are withheld from an exported entry.
Such a column is a credential hash, or it describes another person in a shared
row. **The package never contains a credential, a secret, an internal key, or
another person's data.**

**A package contains the data of one tenant.** From a tenant-scoped entry, it
contains the rows of the request's tenant. From a global entry, which is one
that is not tenant-scoped, it contains the subject's rows. A person who belongs
to two tenants therefore receives two packages from two requests. An export is
the one read that crosses every table, and this rule applies the isolation of
025 SD6 to it.

**The service itself delivers the package, and never a URL to it.** No such URL
appears on the request resource or anywhere else. The job writes the package to
the service's own bucket under 026, as an object that the request row owns.

The route `GET …/{id}/download` checks the requester. It then streams the
object as [`026-blob-storage.md`](026-blob-storage.md) BS5 states, with
`Content-Disposition: attachment`, and answers `200`.

The package is available for seven days after completion. After that, the route
answers `410 export-expired`, the status of the request is `expired`, and the
retention job deletes the object. The package concentrates one person's data in
one file. It is therefore kept no longer than the person needs to collect it.

### DR4. Erasure Is a Grace Period, Then a Job That Walks the Inventory in Order

Kind: **requirement**; the grace period: **convention**

An erasure cannot be reversed. A request that the subject did not make, or no
longer wants, has to be withdrawn before the job runs.

**Creating an erasure request starts a grace period, fourteen days by
default.** During that period no data changes, and the subject can cancel the
request. The service notifies the subject at creation and at cancellation,
through the security floor of 058. The *security floor* is the set of
notifications that are sent whatever the person's preferences are. When
somebody makes a request from another person's session, the owner of that
session therefore learns of it while it can still be withdrawn.

A product can shorten the grace period in its **Conventions**, with a reason.
The grace period plus the 72 hours of DR2 never exceeds the shortest statutory
deadline that applies to the product. A product never lengthens the grace
period past that point. Under a regime that allows one month, fourteen days is
the longest default that leaves time for a failed run and a retry.

**A recovery window for a closed account is a separate period.** The product
sets it as a policy under [`025-structured-data.md`](025-structured-data.md)
SD12. It never lengthens the grace period.

**The product decides until when the subject can cancel.** The *cut-off* is the
moment after which a request is final. It depends on whether a contract or an
instruction makes the request final on a stated date.

| Cut-off | Use it when | What it costs |
|---|---|---|
| **The start of the job**, the default | Nothing makes the request final on a stated date. The subject can cancel while the status is `pending` or `held`, also after the grace period, because no data has changed. | Nobody can state in advance when the request becomes final. A legal hold (DR6) can postpone that moment by months. |
| **The end of the grace period** | A contract or an instruction makes the request final on a stated date. An example is a product that erases on the instruction of a customer, when that customer has told the subject the date. | A subject who changes their mind during a hold still loses the data after the release. |

A product that uses the second cut-off states it in its **Conventions**, with
the reason.

A cancellation after the cut-off answers `409 erasure-not-cancellable`. **No
product permits a cancellation while the status is `running`.** The job is then
changing the data in batches. A cancellation at that point would leave the data
in a state that nobody declared.

**A periodic job dispatches the erasures, and a per-event job performs each
one.** 057 divides `digest.schedule` and `digest.send` in the same way.

- `erasure.dispatch` runs hourly and is single-flight, which means that only
  one run exists at a time. It selects the requests whose grace period has
  ended and that have no hold (DR6). It changes the status of each one to
  `running`, and writes one `erasure.due` message for each request to the
  outbox.
- `subject.erase` performs the erasure. It runs once for each event, one run at
  a time for each subject, and it is declared `long` and `idempotent`.

**The job processes the inventory with children before parents.** An entry that
has a `via` is treated before the entry that it names. A foreign key therefore
never points to a missing row during the run. If the job crashes between two
batches, a second run can continue from the state that the crash left.

Within an entry, the job works in keyset batches. Each batch is one
transaction, and the job writes a checkpoint after every batch (057 JB7, JB10).
The job applies the declared treatment (DR5). For a tenant-scoped entry, it
treats the subject's rows in that tenant. For a global entry, it treats all of
the subject's rows.

Some data is outside the relational store, and the job treats it as follows:

- Blobs are removed through the mechanism of 026 when the rows that own them
  are removed.
- Documents are treated through the mechanism of 027.
- An `external` entry is treated through the provider's interface. A failure
  there fails the run.

The suppression of notifications under 058 happens first.

**Global rows are treated when the subject's last membership is removed.** The
inventory marks one entry as the subject's tenant memberships. An erasure in
one tenant first treats the subject's rows in that tenant. It then checks
whether the subject still has a membership in any other tenant.

If no membership remains, the job treats the global entries, such as the person
row and the identity link. It also calls `revokeAppAccess`, which 060 AU4
defines. In a product with no membership entry, every erasure treats the global
rows. The application never disables the identity itself (AU4). It revokes the
subject's access to this application, and it records that.

**The order of the steps is fixed, and the conformance test cases check it:**

1. The suppression of notifications.
2. The tenant-scoped entries, children first.
3. The membership test.
4. The global entries, children first.
5. `revokeAppAccess`.
6. The two records of DR7.
7. The status `completed`.

### DR5. Three Treatments, and Anonymisation Is an Allowlist

Kind: **requirement**

Each entry declares what happens to the subject's rows. After the subject
leaves, a row can be in one of three states. It is removed, it is kept without
the person, or it is kept with the person because of an obligation. A
*treatment* produces each of these states:

| Treatment | The rows | The declaration carries |
|---|---|---|
| `delete` | The rows are removed. This is the default under 025 SD12. | Nothing further. |
| `anonymise` | The rows are reduced to their structural columns plus `retained_columns`. Every other value is replaced by a tombstone, which is a fixed value that contains no data. The row remains, because other rows reference it. It identifies nobody after every entry is treated. | `retained_columns`, which is an allowlist and is declared even when it is empty. A `stamp` is optional. |
| `retain` | The rows keep their link to the subject. They are reduced in the same way or kept whole, as the declaration states. The retention job deletes them when the legal basis expires. | `retained_columns` and `legal_basis`. The basis has a `kind` from a closed set, a `reference` that names the obligation, a period `retain_for`, and the column from which that period is counted, `from`. |

**Every reduction keeps the structural columns.** These are the internal key,
the public id, the isolation columns (025 SD5), `created_at` and `updated_at`.
They also include the entry's subject column and the stamp columns.

**Every other column receives a tombstone unless the allowlist names it.** The
tombstone is `NULL` in a column that accepts `NULL`. It is the literal text
`[erased]` in a text column that is `NOT NULL`.

The list names the columns to keep, and never the columns to erase. The reason
has two parts:

- A list of columns to erase is complete only until the next migration adds a
  column.
- The column that discloses personal data is the free-text one. A notes field
  that contains a phone number is personal data, whatever the name of the field
  is.

**A row that `anonymise` leaves has the same form as an event redacted under
080 AE11.** This holds for any store. The subject's public id remains on the
rows that referenced it. That id now leads to a row that contains no
identifying values. In the same way, a redacted audit event keeps `target.id`
and loses `display`. What remains is anonymous on one condition: every entry
that names the subject has been treated.

**The audit store is declared `retain`, never `delete` or `anonymise`.** Its
events record who did what. 080 AE4 therefore keeps them whole when somebody
leaves. The store has two entries, one by actor and one by target, and each
entry retains every column. The basis is `legal_claims`, and its reference is
080 AE4. Its `retain_for` is the product's retention period, counted from
`occurred_at`. When that period ends, the retention operation of 080 AE7
deletes the events.

A product that built redaction (080 AE11) declares its target entry
differently. That entry is `anonymise`, with the stamp of AE11 (`erased_at`,
`erased_subjects`). The actor entry stays `retain`.

**Only `retain` keeps personal data against the subject's request.** It is
therefore permitted only when the declaration names the obligation and states
when it expires. The set of values for `kind` is closed (`legal_obligation`,
`legal_claims`, `contract`), so a declaration cannot invent a basis. The values
are the legal-basis concepts of the W3C Data Privacy Vocabulary. A retention
declaration therefore corresponds directly to a record of processing, without
translation.

The `reference` names the statute, the contract clause or the legal claim.

**The product decides how much of a retained row it keeps.** The law that
applies to the row determines which choice is right. Each entry declares its
own choice in `retained_columns`. One product can therefore reduce its invoices
and keep its signed records whole.

| Choice | Use it when | What it costs |
|---|---|---|
| **Reduce the row** at the time of the erasure. `retained_columns` names only the columns that the obligation needs. | An erasure law applies to the row, and the obligation needs only a part of it. | The removed values cannot be recovered. The list must therefore be right before the first erasure. |
| **Keep the row whole** until the basis expires. `retained_columns` names every column. | One of these is true. The obligation covers the whole record. A law forbids a change to the record. The whole row is evidence for a legal claim. No erasure law applies to the row. | Personal data is kept longer, and a breach exposes more of it. A migration that adds a column also adds it to the list, or the next erasure removes its values. |

For example, an invoice that is reduced keeps its amount, currency, issue date
and tax id for seven years. It loses the billing email at the time of the
erasure, and not when the basis expires.

**Neither choice is the default.** The stricter choice is not always the safer
one. A product that reduces a record can break a law that protects the record from
changes. A product that keeps a record whole can break an erasure law that
exempts only a part of it. These laws show how the answer differs:

- **The [GDPR, Article 17(3)](https://gdpr-info.eu/art-17-gdpr/)**, in the
  European Union, exempts data from erasure only "to the extent that
  processing is necessary". A legal obligation is one such exemption. A column
  that the obligation does not need is outside it.
- **[11 CCR § 7022(f)](https://www.law.cornell.edu/regulations/california/11-CCR-7022)**,
  in California, applies when an exception lets a business refuse a part of a
  deletion request. The business still deletes the personal information that
  the exception does not cover.
- **[21 CFR § 11.10(e)](https://www.law.cornell.edu/cfr/text/21/11.10)**, in the
  United States, applies to electronic records under the rules of the Food and
  Drug Administration. A change to a record must not obscure what was recorded
  before.
- **[17 CFR § 240.17a-4(f)](https://www.law.cornell.edu/cfr/text/17/240.17a-4)**,
  in the United States, applies to the electronic records of securities
  brokers and dealers. The original record must be recoverable after a change,
  or the storage must prevent changes.

The list contains examples, and it is not legal advice. Legal counsel decides
which laws apply to the product. When two of them conflict for one row, counsel
resolves the conflict before the product is released.

When the basis expires, `retention.purge` deletes the row. 057 uses the same
job as its example of a periodic job. The schema refuses a basis without
`retain_for`, because a basis with no expiry keeps personal data forever.

In every treatment, the job reads the declaration and applies the tombstone
rule. A product can want a more detailed transformation, such as a generalised
postcode or an age range. It then declares a derived column as retained, and
its ordinary code fills that column. The declaration alone therefore still
determines what the job does, and the job never contains special cases.

### DR6. A Legal Hold Suspends Deletion, Is Audited, and Is Visible

Kind: **requirement**

A *legal hold* preserves data that is evidence, for example in a dispute.
Without one, an erasure or an expired retention period would delete that
evidence.

**A hold is a row that names a subject.** An administrator who has the
permission `legal_hold.place` places it, and one who has `legal_hold.release`
releases it. **Both actions are audited** under those action strings (080 AE3).

While a hold exists, no deletion for that subject runs:

- The dispatcher changes an erasure to `held` when its grace period ends.
- `retention.purge` does not delete the subject's expired rows.

A hold does not suspend an export. It preserves evidence, and it does not
remove the person's right to see that evidence. A hold also does not change the
cut-off of DR4. When the cut-off is the start of the job, the subject can cancel
a held request. When it is the end of the grace period, a held request is
already final.

**A release resumes the erasure, but does not complete it.** A released request
returns to `pending`, and the next dispatch runs it. It needs no new request
and no new verification.

**The hold is visible on the request** as `hold.id` and `hold.placed_at`. The
administrator's reason is not visible, because it can name a dispute in which
the subject is a party.

A hold has a `review_at` date. A hold that is past that date is a finding, in
the form that 057 JB8 uses. Without a review, a hold keeps personal data
forever, although it has a more acceptable name. The hold table is itself an
entry in the inventory, with the treatment `retain` under `legal_claims`.

### DR7. Every Erasure Leaves Two Records: The Audit Event and the Ledger Entry

Kind: **requirement**

If a service cannot prove that an erasure ran, the subject has only a promise.
The job therefore ends by writing two records, in the same transaction as its
last batch. A request is `completed` only when both records exist.

**The first record is the audit event** (080). Its action is
`data_subject.erase`, its actor is the requester, and its target is the
subject. It is written like any other event, with the `display` of the actor
and of the target as they were at that time. When the product built redaction
(080 AE11), the event contains the subject's public id and no `display`. Its
`erased_at` and `erased_subjects` then name the subject from the moment that
the event is written.

**The second record is the entry in the erasure ledger** (028). It contains the
subject's public id, the tenant, the request id, the entries that were treated,
and the instant. After a restore, these entries are replayed before the service
receives traffic again. A backup from before the erasure therefore cannot
restore the data that the erasure removed.

028 states how long the erasure ledger is kept, and it also defines the names
of the treatments there. They are `delete`, `anonymise`, `reduce` and `redact`.
`redact` is for an append-only store that has the stamp of AE11. When a product
built redaction, `redact` is the name in the erasure ledger for this standard's
`anonymise` on the audit store.

**The erasure ledger records a `retain` entry only when the erasure changed its
rows.** An entry that reduces its rows (DR5) is recorded as `reduce`. A check
after a restore can then find that the removed values are absent. An entry that
keeps its rows whole is not recorded, because the erasure did not change them.

The longest time that any copy of an
erased subject's data can exist is the service's `erasure_horizon` (028 BR5).
The service states that number to its subjects.

The `result` of the request contains the ids of both records, the counts, and
whether the subject's access was revoked. The resource therefore states what
happened, and nobody has to query the logs.

### DR8. A Tenant Leaving Takes Its Subjects' Data With It

Kind: **requirement**

When a tenant leaves the product, the data of its subjects leaves with it. The
*offboarding* of a tenant is therefore an erasure of every row that the tenant
owns.

An operator triggers it as a job, `tenant.offboard`. The job is on-demand,
single-flight, `long` and `idempotent`. Its form depends on the isolation
mechanism that the product chose under 025 SD6. This rule states both forms, so
that a team knows this cost when it chooses the mechanism.

**With one database per tenant, the job reduces the rows, and the database is
dropped later:**

1. The retain and anonymise treatments run, so that only rows with a legal
   basis remain.
2. The database is kept read-only, under the retention credential, until
   `retention.purge` reports that nothing is left.
3. An operator drops the database as the final step.

The bucket follows the deletion rules of 026 in the same way.

**With row-level isolation, the job is an erasure over every tenant-scoped
table.** It processes children before parents. It reads the list of those
tables from the engine's catalog, as the gate of SD6 does.

In both forms, a subject who belongs to other tenants keeps their rows in those
tenants. Global rows are treated only when the membership test of DR4 permits
it. The declaration that applies to a single erasure also applies to the data
of the tenant's *subjects*.

## Classifying a Store

| Store | Entry | Why |
|---|---|---|
| the person row | `anonymise`, `retained_columns: []`, global, `export_excludes: [password_hash]` | The row loses its identifying values, and every other row can still reference it. The hash is a credential, so no export contains it. |
| tenant memberships | `delete`, `membership: true` | This row states that the subject belongs to a tenant. When no tenant has such a row, the global rows can be treated. |
| invoices | `retain` under `legal_obligation`, seven years from `issued_at`, keeping amount, currency, issue date and tax id | The obligation names the columns to keep. The billing email is not one of them, so the erasure removes it immediately. |
| records that a law protects from changes | `retain` under `legal_obligation`, for the period that the law states, every column retained | The law requires the record as it was made. The erasure therefore changes nothing in it, and `retention.purge` deletes it when the period ends. |
| audit events | two `retain` entries, by actor and by target, every column retained, `legal_claims` under 080 AE4 for the retention period, third-party columns excluded from export | The events record who did what, and a person's departure changes none of them (080 AE4). |
| messages | two `anonymise` entries, by sender and by recipient, keeping body and time | The other party still holds the message (025 SD12). The identity of the subject is removed from it. |
| notification provider | `external`, `delete`, `export: false` | The service placed this copy with the provider, so the service removes it through the provider's interface. |

## The Artifacts

PC3 requires a contract to have files. These are under
[`contracts/data-subject-rights/`](../contracts/data-subject-rights/):

- **`inventory.schema.json`** contains the declaration of DR1. It states the
  treatments of DR5 as conditional rules.
- **`request.schema.json`** contains the resource of DR2 and its statuses. It
  states the fields that each kind and status requires and forbids.
- **`manifest.schema.json`** contains the manifest of DR3. It covers the origin
  of the package, the row format, and every file with its digest.
- **`corpus.json`** contains the conformance test cases. It has seven parts
  over one set of sample data: `inventory`, `requests`, `coverage`, `erasure`,
  `export`, `hold` and `transitions`.
