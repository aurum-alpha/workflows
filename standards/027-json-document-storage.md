# JSON Document Storage: The Relational JSON Column First, When a Document Database Is Admitted Beside It, and Which Structured-Data Rules Transfer

## Why This Exists

A JSON document database stores each record as one document instead of as rows
in related tables. It is easier to start with than a relational database,
because it postpones four decisions:

- What a document represents.
- Which fields every document must carry.
- What happens to existing documents when the structure changes.
- Whether the database holds the original data or a copy of it.

The product must still make those decisions later, and it must then make all of
them together.

A relational database can also store JSON in a column. That column meets most
of the needs for which a document database is chosen. It also shares the owning
row's transaction, tenant isolation and backup. This standard therefore makes
the JSON column the default. A document database is an exception, and the
product must state the reason for it. This combination is called the *hybrid
model*.

## The Rules

### DS1. The Relational Store Is the System of Record, and a Document Store Is Admitted by Declaration

Kind: **trade-off**

**Every entity that the product owns has its authoritative row in the
relational store.**

A document store is admitted only for data that is a document by nature. It is
admitted only after the JSON column has been found insufficient. It is never
admitted for data whose integrity a relational constraint governs.

A document store lacks four things that a relational database has:

- It has no foreign key.
- It has no uniqueness that survives a race between two writes.
- It has no check on a money field.
- It has no transaction across an arbitrary set of documents.

Data that needs any of these is stored as rows under 025 SD10, whatever
structure is convenient for the code.

*A document by nature* has two properties. It is read and written as a whole,
and its structure is decided for each document rather than for the whole
collection. Examples are a form that a user designed, a payload that a provider
sent, and a page that a renderer assembled. In addition, no other entity holds
a reference to anything inside it.

SD10 already states that test for the JSON column, so the column is the first
answer. The column is one `jsonb` value in one row, and SQL/JSON path queries
it under SD1. It is inside the row's transaction, the row's isolation predicate
and the row's backup. SQL/JSON path is part of ISO/IEC 9075, and every engine
that SD7 admits implements it. PC2 prefers a published standard, which is a
further reason to try the column first.

A document database is admitted only when the column fails one of three tests.
The *admission* is the declaration that admits the store
([`admission.schema.json`](../contracts/json-document-storage/admission.schema.json)).
It names the test that the column failed, and the class of engine. A statement
that says only "a document store" leaves the choice of engine to whoever builds
the feature. [The hybrid
model](#the-hybrid-model-the-json-column-or-a-document-database) below states
which engine each test usually leads to:

| Test | The column is insufficient when | Typical role |
|---|---|---|
| `query_shape` | The product filters, sorts, ranks or aggregates *inside* the documents, in ways that the relational engine's JSON indexing cannot serve. Examples are relevance, faceting, and geospatial ranking over a structure that a user designed. | derived (a search index) |
| `scale` | The collection's volume or write rate measurably slows the transactional rows beside it, and the documents relate to nothing except their owner. The declaration states the number. | primary (an archive) |
| `derivedness` | The data is a projection, which means that it is computed from many rows into one structure that is optimised for reading. It is rebuilt from those rows, and it is read far more often than it is written. The column cannot recover the cost of the projection. | derived (a read model) |

The admission is `document-store-admission.json` at the service's root
([`000-platform.md`](000-platform.md) PC7). It is validated against the schema,
and the rest of this document applies to it. It states the role, the engine,
the collections with their schemas and indexes, the rebuild job, and how the
store is backed up.

**A document store without an admission is not admitted.** 057 JB3 treats an
undeclared job in the same way. When nobody declared a store, nobody decided to
use it.

The admission states evidence for the test that the column failed. Two of the
three tests need a number, and the third needs a query:

- **`scale`** is stated as the size and the write rate of the collection, and
  what they did to the table beside it. "It will be big" is a forecast and not
  a test.
- **`derivedness`** is stated as the ratio of reads to writes, and the cost of
  the join that the projection replaces.
- **`query_shape`** is stated as the query that the column could not serve,
  committed as the text that DS3 requires. A reviewer can then try the query
  against the column and agree.

A cache is a different kind of stateful server under
[`000-platform.md`](000-platform.md#terms), and losing its contents has
different consequences. It is not a document store under this document.

### DS2. A Document Store Is Derived or Primary, and Most Are Derived

Kind: **trade-off**

**Every admitted store is declared in one of two roles.** The role decides
whether the loss of the store is an incident or an inconvenience.

| Role | What it is | Can be lost | Backup | Rebuilt by |
|---|---|---|---|---|
| `derived` | A projection of the system of record, such as a search index, a read model or a denormalised view. Every document can be computed again from rows that still exist. | Yes. Its recovery is its rebuild. | None, by declaration ([`028-backup-and-recovery.md`](028-backup-and-recovery.md) reads the field). | A job (DS8). |
| `primary` | The only copy of what it holds. Nothing in the product can compute it again. | No. It is a database in every sense of 025 and of 028. | Required, and declared under 028. | Nothing. That is the definition of the role. |

**A store is `primary` only when two conditions are true.** Its data has no
relational integrity to lose (DS1), and the data cannot be reproduced. Examples
are a form definition that a user wrote, and an archive of payloads that the
provider will not send again.

A search index, a read model with joins computed in advance, and a materialised
report are all derived. They are derived however expensive the rebuild is,
because the rows exist.

**A store that is declared `derived` is misdeclared when its rebuild cannot in
fact reproduce it.** Such a store is `primary`. Because of the wrong
declaration, nothing backs it up.

A derived store has exactly one writer, which is the projection job (DS8). A
server never writes a derived document directly. The rebuild does not reproduce
a write that bypasses the projection. Such a write therefore makes the store
primary by accident.

### DS3. Which Structured-Data Rules Transfer, and Which Do Not

Kind: **convention**

[`025-structured-data.md`](025-structured-data.md) says that its rules do not
transfer to a document store by analogy. This rule therefore considers each one
separately. It states which rules transfer, with the reason. It also states
which rules do not transfer, because the property that they protect does not
exist in a document store:

| 025 rule | Here | Why |
|---|---|---|
| SD1, the query is authored text | **Transfers in its reasoning.** The query is written in the engine's own language, such as a query document, the body of a search DSL, or a path expression. It is committed as text, it is bound to values through the driver, and a reviewer reads it as it will run. No object-document mapper writes it at runtime. A thin mapper from a document to a language type is admitted, as SD1 admits a row mapper. | The query is what people review, debug and profile. Operator injection through the query language of a document engine is also injection. A value never enters a query by string assembly, and an untrusted key never becomes an operator. |
| SD1, the paging query | **Transfers verbatim.** A cursor is `id > $cursor ORDER BY id LIMIT n` on the UUIDv7 id (DS4). A skip count serves only a page-number endpoint, within the depth limit of HA4. | In any engine, the cost of a skip grows in proportion to what it skips, and its result is unstable while documents are written. |
| SD2, an ordered `.sql` file | **Does not transfer.** A document store has no DDL, so no ordered history of DDL exists. DS6 and DS7 do what a migration did. | The artifact that SD2 applies to does not exist. |
| SD3, the migrate image and the credential split | **Changes shape.** A job in a deployment step applies the declaration of collections and indexes before rollout. It uses a declaration credential that the runtime never holds (DS7). | The property remains: a schema change is a separate step, never runs at start, and uses a credential that the server cannot use. |
| SD4, expand-only | **Transfers in its reasoning.** A field is added within a version. A version is increased over three releases. A rewrite is a backfill (DS6, DS7). | Rollback is safe only when the reader of the previous release accepts what the current release wrote. |
| SD5, declared isolation levels | **Transfers verbatim.** Every scoped document carries the field for every containing level (DS4). | The purpose of the rule is a predicate without a join, and a document store cannot join at all. |
| SD6, isolation proven by enumeration | **Transfers verbatim.** The enumeration reads the collections from the admission instead of from the engine's system catalog (DS4). | A document store has no system catalog, so the admission takes its place. |
| SD7, per-engine storage profile | **Transfers in form** (DS9). | In any engine, a wrong native type makes the identifiers rules fail without an error. |
| SD8, seeds and fixtures | **Transfers verbatim.** Reference documents are applied through the declaration step, and applying them again gives the same result. Fixtures never reach a store that holds real data. | The failure is the same: a demonstration tenant is found in production. |
| SD9, an attached resource reached with the least it needs | **Transfers verbatim.** The connection comes from the environment. The runtime role cannot create collections or indexes. The connection uses TLS. The pool is bounded, and readiness reports its state. Query parameters are never in telemetry. | SD9 restates [factor IV](https://12factor.net/backing-services), and that factor does not depend on the kind of engine. |
| SD10, the schema carries its invariants | **Does not transfer, and its absence is the test in DS1.** A document store enforces none of the invariants. | Data that needs an invariant is relational. This is the boundary between the two stores, and not a gap in this standard. |
| SD11, one request, one transaction | **Does not transfer.** The document is the unit of atomicity. When a change must be atomic across a row and a document, it is written to the row. The document follows through the outbox and the projection. A product does not rely on an engine's multi-document transaction. | This contract cannot require a property that is specific to one engine. |
| SD12, a deleted row is gone | **Transfers verbatim**, and goes further. The projection deletes a derived document when its source row is deleted. A store is never the reason that a hard delete becomes a soft delete. | The compliance argument is the same. |
| SD13, private to its service; tested on the real engine | **Transfers verbatim.** One service has one store and one credential, and every process that holds the credential is built from the one repository. Tests run against the engine that the product runs, and never against an in-memory substitute. | A shared collection is a shared table with a different name. A test against a substitute proves a different query. |

### DS4. A Document Is Identified and Scoped the Way a Row Is

Kind: **convention**; the isolation fields: **requirement**

**When a document describes an entity, its id is the public id of that
entity.** Otherwise, its id is a new UUIDv7. The id is stored in the engine's
id field, and it is never the identifier that the engine generates.

For example, a derived document for an invoice carries the public id of the
invoice. The projection then *upserts* by that key, which means that it inserts
the document or updates the existing one. Running the rebuild again therefore
gives the same result. A primary document that is its own entity gets a new
UUIDv7 per [`020-identifiers.md`](020-identifiers.md) IP2.

An identifier that the engine generates is a second format, outside the table
of IP2. It usually contains a timestamp and a machine id. A consumer would
parse them, which IP3 forbids. Such an identifier never leaves the service, in
the same way that an integer key never leaves it under IP1.

**Every scoped document carries its isolation fields at the top level.** They
are the tenant's public id and the id of every containing isolation level. The
product declares those levels under
[`025-structured-data.md`](025-structured-data.md) SD5. The fields have the
same names as in the rows: `tenant_id`, and `client_org_id` beneath it where
that level exists.

Every query carries the predicate on those fields. A missing isolation context
denies access, as SD6 requires, and no bypass exists.

**Every index on a scoped collection starts with the outermost isolation
field.** The reason is the one in SD10. The predicate is fast only when the
index starts with the same field. On a partitioned store, this order also keeps
the documents of one tenant together.

**Isolation is proven by enumeration**, as SD6 proves it. The test suite reads
the collections from the admission and tests each one. A collection that is
used but not declared is the finding.

### DS5. Every Document Carries the Envelope

Kind: **convention**

The *envelope* is the set of standard fields that surrounds the content of a
document. The *body* is that content.

**Every document carries the five fields of the envelope at its top level,
whatever else it contains.** The schema is
[`document-envelope.schema.json`](../contracts/json-document-storage/document-envelope.schema.json):

| Field | Value | Why it is in every document |
|---|---|---|
| `id` | The identifier of DS4, in the engine's id field. | The projection upserts by this key, and a cursor pages by it. |
| `tenant_id` | The public id of the tenant where the collection is scoped, plus the field for each contained level. | DS4. It is absent only on a collection that the admission marks as unscoped. The conformance test cases read the admission, and not the document, to decide whether the field can be omitted. |
| `schema_version` | A positive integer. It is the version of the collection's schema under which the document was written. | DS6. No DDL records the schema of an existing document, so this field is the only place that can record it. |
| `created_at` | An RFC 3339 UTC instant per IP4, stored as the engine's profile states. | SD10 requires two timestamps on every table, and the same reason applies here. |
| `updated_at` | The same format. It is maintained on every write. | The freshness of the projection (DS8) is measured from it. |

The envelope schema is the one schema under `contracts/` that is **open**,
which means that it accepts fields that it does not list. The body belongs to
the versioned schema of the collection. The envelope states only which fields
must be present around the body.

Every version of a collection's schema keeps these five fields with these
meanings. A reader can therefore read the envelope of a document whose version
it does not know, and refuse the document by naming that version (DS6). No
field in the envelope marks a document as soft-deleted, because SD12 transfers.

### DS6. Every Document States Its Schema Version, and a Reader Accepts a Window of Versions

Kind: **requirement**

**A document store has no schema to migrate. The schema is therefore versioned
per collection, and every document states its version.**

In a relational database, SD4 controls how DDL changes the schema. Here, the
same discipline applies to the reader and the writer.

- **Within a version, change is additive.** A new *optional* field is added to
  the collection's schema without a change of version, per PC6. A reader
  ignores any field that it does not know. Suppose that a reader refuses a
  document because it contains a field that the reader's schema does not list.
  Every additive change is then a breaking change. One conformance test case
  detects exactly that reader.
- **A change that is not additive creates a new version.** Such a change makes
  a field required, or removes, renames or retypes it. A change to the meaning
  of a field is also not additive. The new version gets a new schema under a
  new URI.
- **A reader accepts the current version and the one before it, and refuses
  every other version.** The refusal names the version. The two accepted
  versions are the *version window*.
- **A version increase takes three releases.** The reason is the one in SD4:
  rollback is safe only when the previous release can read new documents.

A document above the window can contain a required field that the reader cannot
interpret. A document below the window is one that the backfill (DS7) was
expected to rewrite. The reader refuses both, names the version, and never
guesses. When a document is misread without an error, its next write corrupts
it.

A reader upgrades a document at the previous version when it reads it, with the
defaults of the current version. The reader does not rewrite the document. A
read path that writes fails under a read-only credential.

The three releases of a version increase from `N` to `N+1` are:

1. **Release one** contains a reader that accepts `N` and `N+1`, and a writer
   that still writes `N`.
2. **Release two** writes `N+1` and runs the backfill (DS7).
3. **Release three** stops accepting `N`, but only after the backfill has
   reported nothing left.

Two shortcuts fail. A release that first accepts `N+1` and also first writes it
fails during its own rollout, while replicas of the previous release still
read. A release that stops accepting `N` before the backfill completes refuses
the documents that the backfill has not reached. The `rollouts` part of the
conformance test cases decides both.

Each version's schema is a JSON Schema, draft 2020-12, in the repository. The
admission names it beside its version number. The document format is JSON ([RFC
8259](https://www.rfc-editor.org/rfc/rfc8259)). The contract is the file in the
repository, which any language and any editor can open.

Some engines have their own validator, which usually supports a subset of an
older draft. The declaration can render the schema into that validator as an
additional protection. The reader validates a document against the schema
before the body of any handler or job runs. This is the rule of 057 JB1,
applied to a document.

### DS7. A Rewrite Is a Backfill Job, and the Declaration Is Applied at Deployment

Kind: **convention**

**A job under 057 JB10 rewrites existing documents, and a script never does.**
The job is long, single-flight, on demand, idempotent and rate-bounded.
*Single-flight* means that only one run executes at a time. The job works in
keyset batches of the id, and it is run until it reports nothing left.

Each of these is such a job: the rewrite for a version increase, the population
of a field, and a new projection after a bug. The job is declared under JB3 and
leaves the run record of JB5. It can resume from the checkpoint of JB7. A store
without a migration history has nothing else that could show that the rewrite
happened.

**The declaration of collections and indexes is the document store's migrate
step.**

The admission names each collection, its current schema version, its indexes
and any reference documents. A job that the deployment triggers,
`documents.declare`, applies it before rollout, in the same position as
`schema.migrate`. The job is `once_ever`, blocking, `single_flight` and
idempotent.

The job converges: it does not change what exists, and it creates what is
missing. It drops nothing without the `-- expand-only-ok: <release>` reason
that SD4 requires of a `DROP`. When the queries of the previous release depend
on an index, that index is treated as a column that the previous release reads.

The job runs under a **declaration credential**, which can create collections
and indexes. The runtime credential cannot. This is the split of SD3 and the
least privilege of SD9. The job ships in the migrate image, which exists to
hold what the server must never see. The declaration states the required
result, and not a sequence of steps, so it has no ordered history of files. The
run record of `documents.declare` for each release is the history.

### DS8. A Derived Store Is Rebuilt by a Job, Its Freshness Is Watched, and It Is Not Backed Up

Kind: **convention**

**A projection writes a derived store, and a rebuild creates it again.** Both
are jobs, and the admission declares both by name.

- **The projection** is a per-event job in the service's pool. It consumes the
  service's own events through the outbox
  ([`055-messaging.md`](055-messaging.md) AM4). A row changes, and the event is
  produced in that transaction. The projection then upserts the document by its
  id (DS4). It is idempotent under JB2, because the upsert uses a key.
- **The rebuild** is `documents.rebuild`, which is `on_demand`,
  `single_flight`, `long` and `idempotent`, as JB10 describes. It reads the
  system of record in keyset batches and projects every document again. The
  result is what the projection would have produced. The rebuild is how the
  store is recovered. The drill of
  [`028-backup-and-recovery.md`](028-backup-and-recovery.md) exercises it, by a
  rebuild into a scratch store and a comparison.
- **Freshness is the success of a periodic job**, in the pattern of JB8.
  `documents.reconcile` compares a sample of the system of record with the
  store on a schedule. It succeeds when the store is within the declared lag.
  The alert comes from its `stale_after`. A store that no longer matches the
  record produces no error of its own, and JB8 exists for failures that produce
  nothing.
- **A derived store is excluded from backup by declaration.** The admission
  declares `backup: rebuild` and names the rebuild job. Standard 028 reads that
  declaration and leaves the store out. A derived store with a backup has two
  ways to recover. Restoring an old copy over a live record is a corruption.

Because the projection writes every document, the store is behind the system of
record by exactly the lag of the queue. A wrong document is a bug in the
projection, and never a lost write.

### DS9. An Engine Is Admitted by a Storage-Profile Entry

Kind: **convention**

**No engine is mandated, and no engine is admitted until it has a
storage-profile entry.** The entries are in
[`storage-profiles.json`](../contracts/json-document-storage/storage-profiles.json).
They have the form that [`025-structured-data.md`](025-structured-data.md) SD7
established. For each primitive, such as an identifier or an instant, an entry
states the native representation in which it is stored. It also states why the
obvious alternative is wrong. An entry fixes:

- how the identifier of DS4 is stored, and which engine identifier is not used;
- how the instants of IP4 are stored, and at what precision;
- that the isolation fields are top-level, are indexed, and come first in every
  index on a scoped collection;
- the form into which `documents.declare` renders indexes;
- what "authored text" means for the engine's query language under DS3;
- the engine's own maximum document size, so that the ceiling of DS10 is below
  it;
- which roles the engine can take (a search engine is a projection by
  construction, and it is `derived` only);
- whether the engine is admitted as a profile of a protocol with several
  implementations, or as a single implementation.

### DS10. A Document Is Not a Blob, and a Blob Is Not a Document

Kind: **convention**

A *blob* is a sequence of bytes, such as a file or an image, that is stored as
an object.

**A document body larger than 256 KiB is a blob under
[`026-blob-storage.md`](026-blob-storage.md).** The document then carries a
reference to the blob, and not its content. A document is read, indexed, cached
and replicated as a whole. A document larger than a few hundred kibibytes is
being used as a file, and every read of its metadata also reads its content.

The ceiling is well below the limit of any admitted engine. An engine's own
limit states what the engine survives, and a design needs a lower target. The
admission states the ceiling of each collection, at or below 256 KiB, and the
writer enforces it. A document that would exceed the ceiling is refused, and it
is not truncated.

The rule also applies in the other direction. A document store never holds
encoded file content. For example, a base64 image in a JSON field is a blob,
and standard 026 applies to it. A blob store never holds a record that is
queried by field.

## The Hybrid Model: The JSON Column or a Document Database

**The relational store holds every row.** Its JSON column holds every JSON
document that can be stored beside its owner. That is the default, and it needs
no declaration.

**A document database is attached beside the relational store, and never
instead of it.** Each document store has one admission (DS1). Each one is a
backing service of its own under
[`025-structured-data.md`](025-structured-data.md) SD13.

### When to Stay on the JSON Column

- The document is read and written as a whole, beside the row that owns it.
  Some reads look inside the document, but they use a small number of known
  paths that a JSON index serves.
- The size and the write rate of the collection are a fraction of the table
  that contains it. Nobody has a number that shows otherwise.
- The document must change in the same transaction as its owner, or its
  isolation must be the predicate of the row and nothing less strict.
- The product has one persistence engine today, and the document database would
  be the second. A second engine brings a second backup, a second credential
  split, a second profile, and a second failure mode in every drill. It needs a
  stated reason, and a preference is not sufficient.

### Move to a Document Database When the Column Fails a Test, and Choose by the Test

| Engine class | Admitted as | Answers | Role | What it gives up |
|---|---|---|---|---|
| **General-purpose document engine** | A **protocol profile**, because several servers implement the same wire protocol independently. A repository moves between them by changing the connection string. | `scale`: a large collection with many writes, whose volume slows the transactional tables beside it. Its documents are self-contained, relate to nothing except their owner, and are queried by many interior fields with secondary indexes. It also answers `query_shape`, where the need is rich secondary indexing over structures that differ per document, and not relevance. | `primary` or `derived` | Foreign keys, uniqueness across documents, checks, and a transaction with the owner row (DS3: SD10 and SD11 do not transfer). |
| **Key-value document store** | A **single implementation**, because the design of the access patterns and the cost of the indexes are specific to that engine and do not transfer. | `scale` at the extreme: a collection that is read by known keys, along access patterns that are designed in advance. Examples are a per-tenant event log, a record with the structure of a session, and the last known state of a device. The relational engine cannot sustain the write rate, and no ad hoc query exists at all. | `primary` (its own copy) or `derived` (a read model that is read by key) | Every query that the design did not anticipate. Secondary indexes are declared and paid for. It has no query language for the interior of a document. |
| **Search engine** | A **single implementation per lineage**. Engines that share an origin and have since diverged are two engines, and not one profile. | `query_shape`: relevance ranking, full-text analysis, faceting, aggregation and geospatial ranking over structures that users designed. The relational engine's JSON indexing cannot serve these. | `derived` only, by construction | Durability as a system of record. An index is a projection that is rebuilt from rows (DS8), and the profile admits no other role. |

An engine is admitted by one change that adds two things. They are its entry in
[`storage-profiles.json`](../contracts/json-document-storage/storage-profiles.json)
and its enumeration value in
[`admission.schema.json`](../contracts/json-document-storage/admission.schema.json).
An engine that is absent from the file is refused.

### The Engine Follows the Data; Examples

| Data | Store | Role | Why |
|---|---|---|---|
| A form definition that a user wrote, rendered as a whole, beside its owner row | relational, JSON column | — | This is exactly the rule of SD10. The definition is a document by nature, and it is inside the owner's transaction and isolation. |
| The same definition, in a product that searches inside thousands of definitions by field type and label | general-purpose document engine | `primary` | The column fails `query_shape` on secondary indexing over structures that differ per document. The definitions are the only copy. |
| Full-text search over invoices, contacts and notes | search engine | `derived` | A search index is a projection, and the rows exist. |
| A read model for a dashboard that joins six tables and is read a thousand times per write | general-purpose document engine, or a key-value store where the reads are by key alone | `derived` | `derivedness`: the column cannot recover the cost of the projection. |
| A verbatim archive of every provider payload, kept for disputes | JSON column; a general-purpose document engine on stated `scale` | `primary` if moved | The archive relates to nothing except its owner, and it is never reproduced. The column is used first, and the document store is used when the number is stated. |
| The last known state of a device, with one record per device, written every few seconds for a large number of devices | key-value document store on stated `scale` | `primary` | The key is known, the access pattern is single, and the write rate meets the test. Nothing queries across devices except a job that reads the keys in sequence. |

## The Artifacts

Per PC3, these files are under
[`contracts/json-document-storage/`](../contracts/json-document-storage/):

- **`admission.schema.json`** is the schema of the declaration in DS1. It
  contains the engine, the role, the test that the column failed, and the
  fields that each role requires. It also contains the collections, with their
  scoping, id source, schema versions by URI, indexes and ceiling.
- **`document-envelope.schema.json`** contains the five fields of DS5, and it
  is open to the body of the collection.
- **`storage-profiles.json`** is the table of DS9 as data, in the form that
  standard 025 uses.
- **`corpus.json`** contains the conformance test cases in four parts:
  `admissions`, `envelopes`, `evolution` and `rollouts`.
