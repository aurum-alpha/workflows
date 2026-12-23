# Structured data: the query language, migrations, and isolation

## Why this exists

Most products store their data in a relational database. Without a standard,
each product accepts the defaults of its tools for three decisions:

- What a *migration* is. A migration is a change to the structure of the
  database.
- How a query is written.
- How the rows of one *tenant* are kept separate from the rows of another. A
  tenant is one customer organisation.

A product makes these decisions in its first week, and different tools have
different defaults. This standard makes the decisions once, so that the next
product does not have to.

SQL is already a standard, so it is adopted in full, and the rules govern the
files that a repository contains. A migration is an ordered `.sql` file, and a
query runs exactly as it was written. A tool that produces those files is
permitted. A tool that replaces them with its own format is not.

## The rules

### SD1. SQL is the query language, and what runs is what was written

Kind: **convention**; bound values: **requirement**; paging: **trade-off**

**A query is a complete SQL statement, written by a person, committed to the
repository as text.** What executes against the database is that text. A
library is permitted to execute it, bind its parameters, and map result rows
onto a language type. A library is **not** permitted to generate SQL at
runtime from an object model, a fluent builder, or a chain of method calls.

The argument is not about taste: *a query you cannot paste into a console and
`EXPLAIN` as-is is one nobody will profile*. The SQL is the review surface,
the debugging surface and the performance surface. A builder chain hides the
one thing every one of those needs. Object-relational mapping also abstracts
the engine as though it were swappable. That trades the review surface for a
portability the product cannot use. The engine is pinned per repository, and
moving it is a migration project regardless of what the queries look like.

Three consequences follow:

- **Values bind through the driver's native placeholders, always.** A value
  never enters a SQL string by interpolation or concatenation. That is the
  injection boundary, and it is the one line in this document with no
  legitimate exception.
- **Dynamic shapes are explicit variants, not assembled fragments.** Optional
  filters use `coalesce($1, column)` or a second named query. A fragment that
  genuinely must vary comes from a compile-time allowlist. Runtime string
  assembly of SQL is SD1 broken by the back door.
- **Code generation from authored SQL is admitted and encouraged.** `sqlc` is
  the model. A tool of that kind reads the `.sql` file and emits a typed
  function to call it. It keeps the SQL as the source and adds type safety on
  top. The distinction is direction: SQL in, code out is fine; model in, SQL
  out at runtime is not.

A thin row mapper is not an ORM. Scanning a result row into a struct or a
record is the driver's job. That is what "map result rows onto a language
type" means. The line is whether the library *wrote the query*.

**The paging query follows the form the endpoint serves.**
[`050-http.md`](050-http.md) HA4 says which form fits which reader. Each has
one storage form:

| The endpoint serves | The query is |
|---|---|
| A cursor | Keyset: `WHERE key > $1 ORDER BY key LIMIT $2` |
| A page number | `ORDER BY sort_column, public_id LIMIT $1 OFFSET $2`, with a count over the same filter |
| A whole list | No paging, and a `LIMIT` one above the stated size, so an outgrown set is seen |

**Keyset is the default, and the only form a job or a sync uses.** Its key is
unique, indexed and monotonic. Each page then costs the same, and no row is
missed.

**`OFFSET` serves a page-number endpoint and nothing else.** It is O(n),
because the engine walks and discards n rows on every page. It is unstable,
because a row inserted or deleted between two pages makes the next one repeat
or skip. HA4's depth limit bounds the first cost. A person reading a table
accepts the second, and a program cannot.

The key with all three properties already exists on every addressable row:
the UUIDv7 public id of [`020-identifiers.md`](020-identifiers.md) IP2 is
time-ordered, unique and indexed. The internal key serves keyset paging
*inside* the service, never inside a cursor a client holds (IP1). A listing
sorted by something other than creation order keys on
`(sort_column, public_id)`, the id breaking ties so the order is total.

### SD2. A migration is an ordered `.sql` file, and never code

Kind: **convention**

**A schema change outside local development is a migration**. It is a file
of SQL, in a single migrations directory, with a name that orders it. It is
committed and reviewed like any other change. Once merged its bytes never
change. A correction is a new migration, exactly as a ledger is corrected by
a new entry.

**How the file is produced is unconstrained**. It can be written by hand. It
can be generated in development by a tool that diffs the desired schema
against the current one. Both are fine, because the rule binds the artifact
and not the authoring. What lands on disk is SQL a reviewer reads. The tool
that helped write it is not part of the contract.

**A migration is never code.** Not a `.ts` exporting an `up()` function, not a
Go file calling a builder, not a PHP class calling `$this->forge->addField()`.
Each of those puts a translation layer between the reviewer and the statement
that will run. That is SD1's objection arriving one directory over. Each also
ties the migration history to a language runtime, so that a database cannot
be built or inspected without one. The migrations directory contains `*.sql`
and nothing else.

**`db:push` and its equivalents are local-development tools**, admitted only
where the target database is disposable. They are absent from any script a
deploy path can reach. That means not in a `Dockerfile`, not in a compose
file that starts a persistent database, and not behind a script named
`migrate`. A repository that carries both a migrations directory and a
reachable push command has two answers to one question. The second answer
will be the one used at the wrong moment.

Each migration applies in its own transaction where the engine allows it.
Then a file's statements commit or roll back together, and the version record
is written only on success. A statement that cannot run inside a transaction,
such as `CREATE INDEX CONCURRENTLY`, opts out explicitly in the file, and
says so.

**Every migration converges.** A migration can run against a database where
it has already applied, in whole or in part after an interrupted run. It then
produces the same end state and exits zero. The guarded forms are
`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`,
`CREATE INDEX IF NOT EXISTS`, `DROP … IF EXISTS`, and
`INSERT … ON CONFLICT DO NOTHING` for seed rows. Where the engine has no guard
for a statement, the statement is wrapped in a conditional that checks the
catalog first. Postgres has none for `ADD CONSTRAINT`, and MySQL has none for
`ADD COLUMN`.

The version record is not a substitute, because the record and the schema can
disagree. A migration interrupted after its first statement leaves the schema
changed and the version row unwritten. On MySQL every DDL statement commits
on its own, so an interrupted multi-statement migration there is always
half-applied. The next run cannot skip it and, if its statements error on
what already exists, cannot apply it either. The same holds for a database
restored from a backup taken between apply and record. The version record
gives ordering and speed; convergence gives recovery.

### SD3. Migrations ship in an image the product builds and run as a step before rollout

Kind: **convention**; which image: **trade-off**

A migration is in the repository, and the repository is not present where the
service runs. So the question *how is a migration applied* has one answer.
**The migrations and their runner ship in an image built from the same
repository, in the same build run, at the same version as the service, and
nothing outside that repository carries a copy of the SQL.** A deployment
names the image and the command. It never holds a migration file, because a
copy held where the service runs falls behind the moment the next migration
lands in the repository, and nothing fails when it does.

**Which image carries them is the product's choice.**

| Image | Use it when | What it costs |
|---|---|---|
| **The service image**, with a `migrate` subcommand | The runner is written in the service's language and needs nothing the service does not already carry. | The server's image holds the SQL and the code that applies it. The database role alone keeps the server from using them. |
| **A migrate image**, `<service>-migrate` | The server's image is to hold nothing that can change the schema. Or the runner is a tool or a binary of its own. Or it needs dependencies the service does not. | One more image to build, scan and pin. A deployment moves both pins together. |

**Where neither settles it, use the service image.** It is one image fewer.
The migrations sit beside the bundle, and the binary that serves answers the
subcommand: `node dist/index.js migrate`, `cm migrate`, `php spark migrate`.

A product that ships a migrate image says so in its **Conventions**. That
image holds the migrations and their runner and nothing else.

**One image carries the SQL, and every stack runs it.** The local one-shot,
CI's e2e job and a deployed stack all run that image. That is one runner and
one copy of the SQL, which is the property this rule exists for. Where another
standard says *the migrate image*, it means whichever image the migrate step
runs.

Two rules of [`010-ci.md`](010-ci.md) bind the image either way. Under
BUILD ONCE it is assembled from what the build job stored, never recompiled.
Under repository versioning the runner and the service at one version carry
one schema by construction.

**The migrate image runs to completion and exits**. It applies every pending
migration in order and exits zero, or stops at the first failure and exits
non-zero, having applied nothing further. It is idempotent at two levels. The
runner skips what the version record says has applied, and each file
converges if run regardless (SD2). So a second run against a current database
applies nothing and exits zero. A run against a half-migrated one finishes
the job rather than refusing it.

This is [factor XII](https://12factor.net/admin-processes) met in its own
terms: migrations are run by `docker run <service>:<version> migrate`, or by
`docker run <service>-migrate:<version>`. Either runs against any release,
with nothing but the image reference. A pipeline step and a person at a
keyboard run the identical command.

The migrate step is the first one-shot worker of
[`035-workers.md`](035-workers.md), and the migration is a `once_ever`,
single-flight, blocking job under [`057-jobs.md`](057-jobs.md). A repository
that holds several services has one migrate step per service, because each
holds a different credential.

**It runs as a discrete step before rollout, never at service boot.** Two
replicas starting together and each applying migrations is a race. A process
that migrates before it serves is not disposable per
[factor IX](https://12factor.net/disposability). A failed migration must fail
the step rather than leave a half-ready process answering health checks. The
service checks the schema version at start. If it is behind, it reports
`fail` on `/readyz`, naming the version it expects and the version it found,
and takes no traffic ([`030-service.md`](030-service.md) SC6). That report is
the backstop, not the mechanism.

**The migration credential is not the runtime credential**, and the
database role is what makes that enforceable rather than remembered. The
service connects as a role that holds no DDL and cannot alter the schema; the
migrate step runs under the owner's. A runner inside the service image
therefore changes nothing under the runtime credential. Handed the service's
`DATABASE_URL`, it is refused at the first `CREATE`. The split
rests on the role, and the one-shot is what carries the owner's login; the
service process is never given it. This is the least-privilege split
[`080-audit.md`](080-audit.md) AE6 already asks for on one table,
generalised to all of them.

Where a product isolates by **one database per tenant** (SD6), the migrate
image iterates every tenant database. A failure in one is reported by name
and does not stop the others. That iteration, and the from-previous-release
gate running once per tenant, is the cost of that isolation pattern.

### SD4. Migrations expand; contraction is a later release

Kind: **requirement**

**A migration is permitted to add. It is not permitted to drop or retype
anything the previous release reads**. Removing a column takes three releases.
Add the new shape and write both; move reads to the new shape; drop the old
one a release later.

This rule is the entire reason rollback works. Redeploying the previous image
against a schema the current release has migrated forward succeeds. That
schema is a *superset* of what the previous release needs. Without it,
*rollback is a data-loss event wearing a tag change*. It is discovered at the
worst possible moment, because rollback is what one reaches for when
something is already wrong.

A migration containing `DROP COLUMN`, `DROP TABLE`, or `ALTER … TYPE` fails
review and the gate unless it carries a marker. The marker is
`-- expand-only-ok: <the release that stopped reading the old shape>`, on the
same line or the line before. It names the release after which the statement
became safe. The marker is a reason, not a permission. A marker with no
release named is a violation with a comment on it.

**Down migrations exist for local iteration and are never trusted in
production**. A down migration for a dropped column restores the column and
not the data. The down path is a convenience for a developer's disposable
database, and nothing in a deploy path runs one.

**A backfill is a job, not a migration.** A migration that rewrites fifty
million rows holds a lock for the duration. The deploy step then times out
with the table half-written. A data change that touches many rows is
therefore three artifacts, not one. The first is a migration that adds the
column nullable. The second is a batched job, in bounded batches, resumable
and observable, that fills it while the service keeps serving. The third is a
later migration that adds `NOT NULL` once the job reports the column full.

How the job is built, registered and run is [`057-jobs.md`](057-jobs.md)'s;
what this rule fixes is that rows do not move inside `migrate`.

### SD5. Isolation levels are declared, and they are the RBAC scope types

Kind: **convention**

**This standard does not fix how many isolation levels a product has.**
Products differ here for structural reasons, not stylistic ones. A practice
that serves client organisations has a level beneath the tenant that a
single-tenant tool does not have at all. A platform that hosts many practices
has one above it. A standard that named the levels would fit the products it
was written from and force a fiction on the rest. The fiction is an empty
middle level, or two things called by one name.

What it fixes is that **a product declares its levels, once, and the
declaration is the same one its authorization uses**. [`070-rbac.md`](070-rbac.md)
RB5 already requires the application to declare its scope types and how they
contain one another; the isolation levels *are* those scope types. A table
scoped to `tenant` carries `tenant_id`, and a table scoped to `client_org`
carries `client_org_id` **and** `tenant_id`. Containment is declared upward,
and the row must be addressable at every level that contains it. One
hierarchy, declared in one place, is read by both the authorization layer and
the storage layer. A product with two hierarchies has two answers to *who is
this row inside of*, and they will disagree.

**Every scoped table carries the column for every level that contains it,
denormalized.** The columns are redundant by design. The
client-organisation row already knows its tenant, so `tenant_id` on every row
below it repeats a fact. It is repeated so that **every isolation predicate is
a single joinless comparison**, `tenant_id = current_tenant()`, on the table
being queried. A predicate that has to join upward to find the tenant is
slower and easy to get subtly wrong. A policy engine cannot apply it. The
redundancy is the price of the predicate being trivially right.

**Name the levels, and never use one to mean another**. *The customer* is the
practice to the platform and the client organisation to the practice. A
codebase that lets the word drift ends up with a cross-tenant read under a
plausible variable name. So the declaration fixes the vocabulary as well as
the columns: one name per level, in code, schema and documentation alike.

### SD6. Isolation is a behaviour, proven by enumeration

Kind: **requirement**

**The contract is the behaviour: a query issued in one isolation context never
returns, modifies or counts a row belonging to another**. That is what the
gate proves. Per PC4 it proves it at the boundary, by issuing the query and
looking at the rows, without caring how the product achieved it.

Three mechanisms are admitted. The choice depends on the isolation level and
the security posture the product actually needs. Row-level security is not
required, because a requirement would make conformance a property of the
engine rather than of the design. Each is stated with its cost:

| Mechanism | What it is | What it costs |
|---|---|---|
| **Row-level security** | The engine enforces the predicate on every statement, from a context the connection binds per request. Application scoping remains; RLS is the backstop that makes a missed `WHERE` clause a denied row rather than a leak. | Postgres has it; MySQL does not. The per-request binding (`SET LOCAL`) is a discipline the code must make structural. One way is to make the bound transaction the only handle a query method will accept, so an unbound query cannot be written. |
| **One database per tenant** | The strongest boundary: the tenant is a connection string, and there is no query that can cross it. | Migrations apply per tenant (SD3), the from-previous-release gate runs per tenant, and connection pools multiply. Correct for a small number of high-assurance tenants; wrong for thousands of small ones. |
| **Application-layer scoping** | Every query carries the isolation predicate, and the check is in the code path. Ownership checks on individual rows are the authorization layer's, per RB5. | No backstop. A missed predicate is a cross-tenant read that no test exercising one tenant at a time will show. That is why the enumeration gate below exists, and why this mechanism leans on it hardest. |

Whichever mechanism, two rules hold across all three:

- **A missing isolation context denies.** A request that resolved no tenant
  sees no scoped rows, by construction. That covers the platform host, an
  unauthenticated path, and a background job with no tenant bound. Under
  row-level security this falls out of the predicate's shape:
  `has_tenant(NULL)` is false, so an unbound connection matches nothing. An
  application-layer implementation achieves it by refusing to run a scoped
  query with a null scope, rather than by omitting the predicate.
- **No bypass role on scoped tables.** The platform operator's predicate never
  appears in a policy on a tenant-scoped table. A platform-admin flag never
  short-circuits an application-layer scope check. Support access happens
  through consented, time-boxed impersonation, which satisfies the tenant
  membership check like any real membership. [`080-audit.md`](080-audit.md)
  AE2 records that impersonation with the impersonator named. This is
  [`070-rbac.md`](070-rbac.md) RB4 applied to the storage layer: the code
  does not branch on who you are, it checks what you hold.

**The gate enumerates; it never lists.** Scoped tables are discovered from the
engine's catalog, as every table carrying a declared isolation column. So a
table added tomorrow is covered the day it lands, and a table added *without*
the columns is the finding. A list of tables to check rots the day someone
adds a table.

### SD7. Identifiers and primitives in storage, per engine

Kind: **convention**

[`020-identifiers.md`](020-identifiers.md) says what an id, an instant, a date
and a money value look like on the wire. This rule says what column they land
in, and it is where that standard's deferrals resolve.

**IP1 in schema form**: an externally addressable table carries an internal
key that never leaves the service *and* a separate public id column. The
internal key is the primary key and is named `id`. A reference to another
table is an integer column named `<entity>_id`. The public id column is named
`public_id`. It is unique, indexed and immutable, in an admitted IP2 part A
format. No key is a public id, so the format can change without a foreign-key
migration rippling through the schema.

A display handle (IP2 part B) is a further column on the row that needs one,
such as `account_ref`. It is unique, indexed and immutable, and it is not a
key. The storage layer maps `public_id` to `id`, and `<entity>_id` to the
referenced row's public id, on the way out (IP1).

**The storage profile is per admitted engine.** This document does not
mandate an engine. Postgres and MySQL are both admitted. It does say, for
each, what column type each primitive takes, because the wrong column type is
how the identifiers rules fail silently:

| Primitive | Postgres | MySQL | Why the obvious alternative is wrong |
|---|---|---|---|
| UUIDv7 public id (the default) | `uuid`, minted by the application until the pinned engine has `uuidv7()` | `BINARY(16)`, or `CHAR(36)` where readability outweighs the index cost; the application mints it | A random value in the `public_id` index splits pages and keeps the whole index hot; an ordered one inserts at the edge |
| UUIDv4 public id (creation time is sensitive) | `uuid DEFAULT gen_random_uuid()` | As the UUIDv7 row | A `text` UUID indexes at twice the width for no benefit |
| nanoid public id (an id a person types) | `text COLLATE "C"` with a `CHECK` on the nanoid pattern that refuses the display handle pattern | `VARCHAR(n) CHARACTER SET ascii COLLATE ascii_bin` with the same check | An unconstrained text column admits anything; a locale collation compares ids as words |
| Display handle | `text` with a `CHECK` on the display handle pattern | `VARCHAR(n)` with the same check | The pattern belongs to the column, not to the code that writes it |
| Instant (IP4) | `timestamptz(3)` | `DATETIME(3)` holding UTC | Postgres `timestamp` *without* time zone stores a wall-clock reading and silently reinterprets it under a session zone; MySQL `TIMESTAMP` ends in 2038 and converts through the session zone. Both are the exact trap IP4 names |
| Calendar date (IP4) | `date` | `DATE` | An instant at midnight is off by a day for half the planet |
| Money (IP5) | `bigint` amount + `char(3)` currency, both `NOT NULL` | `BIGINT` + `CHAR(3)` | `numeric` invites fractional cents; `float` is the whole argument against floats |
| Internal key (column `id`; references are `<entity>_id`) | `bigint generated always as identity` | `BIGINT AUTO_INCREMENT` | A UUID primary key on a high-insert table fragments the index; the internal key is for joins and is never exposed |

A repository pinning six-digit precision per IP4 uses `timestamptz(6)` /
`DATETIME(6)` and says so in its **Conventions**. An engine not in this table
is admitted by adding its column to it, in its own change, with the fourth
column filled in.

**Time zone is the session's problem, never the column's.** Every connection
sets the session time zone to UTC at open. Then the engine's own casts and
`now()` agree with the profile. A product that relies on the server default
is one configuration change from silently shifting every timestamp it stores.

### SD8. Seed data is a migration; fixture data is never a production row

Kind: **convention**; fixtures never reach production: **requirement**

Two kinds of rows are not user data, and they are governed differently:

**Seed data** is reference rows the application cannot run without: the
system roles [`070-rbac.md`](070-rbac.md) RB3 keeps in code, a currency
table, a default configuration row. Seeds are **idempotent SQL applied through
the same migrate path**. So a database built from migrations alone is a
database the application can start against. A seed that is not idempotent is
a migration that fails the second time it runs.

**Fixture data** is the rows a test or a demo needs. Fixtures live with the
tests, are created by the tests, and **are never applied to a database that
holds real data**. No fixture is a migration, no fixture carries real personal
data, and no deploy path can reach the command that loads one. The failure
this prevents is a demo tenant, a test user with a known password, or a
placeholder email address found in production. Nobody can say when it
arrived.

### SD9. The database is an attached resource, reached with the least the service needs

Kind: **requirement**

The database is a backing service in the sense of
[factor IV](https://12factor.net/backing-services): named by configuration,
swappable per deploy, and never assumed to be local. Four rules follow:

- **The connection string comes from the environment** per
  [factor III](https://12factor.net/config) and
  [`030-service.md`](030-service.md) SC3. The credential inside it is a
  secret delivered as the [`032-secrets.md`](032-secrets.md) says. Nothing in
  the repository contains one.
- **The runtime role is the least the service needs**. It cannot create or
  alter tables (SD3), and it cannot bypass isolation (SD6). It holds only the
  privileges on the tables it reads and writes. A service running as the
  database superuser has made every other rule in this document advisory.
- **The connection is encrypted in transit**, and the pool is **bounded and
  sized from configuration**. An unbounded pool converts a traffic spike into
  a database outage. A pool that cannot obtain a connection surfaces that in
  readiness ([`030-service.md`](030-service.md) SC1) rather than in a request
  that hangs.
- **SQL parameters never reach a log, span or metric.** The statement text is
  permitted in a log. The values bound to it are not, because they are user
  data, and under SD6 are tenant data. This is the [observability
  standard](040-observability.md)'s rule about what a line is permitted to
  carry, at the point where it is most often broken. A driver's debug mode
  logs everything, and someone will turn it on in production once.

Backup, restore and recovery objectives are
[`028-backup-and-recovery.md`](028-backup-and-recovery.md)'s; what this
document holds is that SD2's convergence makes running `migrate` against a
restored schema safe.

### SD10. The schema carries its invariants

Kind: **requirement**

Code paths multiply. A rule enforced in one of them is a rule enforced in the
paths someone remembered. The paths are the write handler, the import job,
the admin script, the backfill. The database is the one place every write
goes through. So **an invariant of the data is declared in the schema, and
code is the second line, never the only one.**

- **`NOT NULL` is the default; nullable is a decision**. A column admits
  `NULL` because the domain genuinely has an absent case, stated in the
  migration that adds it. It never admits `NULL` because the author did not
  decide. A sentinel standing in for absence (an empty string, a zero, a date
  in 1970) is a `NULL` that lies about itself. Every query that touches it
  has to know the lie.
- **Foreign keys are declared.** A reference the code promises to honour is
  honoured in the paths that remember to. A declared constraint is honoured
  in all of them, including the one that runs at three in the morning. **And
  every foreign-key column is indexed**, because the engine does not do this
  for you. An unindexed foreign key turns every delete of a parent row into a
  scan of the child table. That is a table lock in a trench coat.
- **Uniqueness and domain rules are `UNIQUE` and `CHECK` constraints.** An
  email unique per tenant is `UNIQUE (tenant_id, email)`, not a `SELECT`
  before the `INSERT`, which races. A status that takes four values is a
  `CHECK`, not a comment.
- **No native `ENUM` types.** A `CHECK` constraint or a lookup table instead.
  A native enum cannot have a value removed. It cannot have one added inside
  a transaction on Postgres, and it turns a rename into an exercise nobody
  wants. The `CHECK` does the same job and migrates like any
  other constraint.
- **A JSON column holds what the application does not query by field**. A
  per-tenant configuration blob or an external payload kept verbatim is fine,
  because nothing filters or joins on their insides. A field the application
  filters, joins, sorts or indexes on is a column. A `jsonb` column that
  accumulates such fields is a schema someone did not want to write, carrying
  none of the invariants above.
- **Isolation columns lead the composite index** on every scoped table (SD5).
  The joinless predicate is only fast if the index starts where the predicate
  does. An index on `(created_at)` alone makes
  `WHERE tenant_id = $1 ORDER BY created_at` a scan of every tenant's rows.
- **Every table carries `created_at` and `updated_at`**, both `NOT NULL`, both
  instants per IP4, `updated_at` maintained on every write. The write or a
  trigger maintains it, decided once per repository. They are the two
  questions asked of every row on every support call.

**Identifiers are `snake_case`, decided once.** The argument
[`050-http.md`](050-http.md) HA8 made for the wire is sharper in the schema.
An unquoted SQL identifier case-folds *silently*. So `createdAt` becomes
`createdat` in one reference and stays `createdAt` in a quoted one, and they
are two columns until they are the same one.

Table names are plural nouns (`invoices`, `tenants`). A foreign key is the
singular of the referenced table plus `_id` (`tenant_id`), which is the form
SD5 already assumes. None of these three choices is better than its
alternative in any way that matters. That is exactly why each is made here,
once, rather than per repository.

### SD11. One request, one transaction, and nothing waits inside it

Kind: **requirement**

**A request's writes commit or vanish together.** One handler opens one
transaction, does its work, and commits or rolls back once. Two writes that
must agree are one transaction, or they are a bug waiting for the failure
between them. Examples are the change and its audit event, per
[`080-audit.md`](080-audit.md) AE8, and the order and its lines.

**A transaction never spans a network call or a human**. Not an HTTP request
to another service, not a queue publish, not a wait for the user's next
click. A transaction holds locks and a pooled connection for its lifetime.
One that waits on the network holds them for the network's worst case. One
that waits on a person holds them until the person comes back from lunch.
Gather the external inputs first, then open the transaction, then commit.

**`READ COMMITTED` is the default isolation level; `SERIALIZABLE` is opted into
per transaction where the domain needs it, with a retry**. The default must
be the one that does not surprise a developer with a failure mode they did
not write for. `READ COMMITTED` is that level: it never aborts a transaction
for a conflict the developer did not know could happen.

`SERIALIZABLE` is the correct choice where two concurrent transactions must
not both succeed. Examples are a balance that must not go negative, and a
seat that must not be sold twice. It is chosen deliberately there, with the
serialization-failure retry written alongside. A `SERIALIZABLE` transaction
without a retry fails a small fraction of the time for no reason a user can
see.

**A statement timeout is set on the runtime role**. A query that runs for
minutes holds a pooled connection for minutes. Under load the pool is the
resource that runs out first. The timeout is the ceiling a request is
permitted to spend in the database, set in configuration. A query that hits
it is a defect to fix rather than a limit to raise. This is the half of SD9's
bounded pool that bounds it in time as well as in count.

**The migrate step takes an advisory lock for its run**. It is a
`single_flight` job, and this is [`057-jobs.md`](057-jobs.md) JB6's lock in
its first instance. SD3 keeps migration out of the serve process to avoid the
replica race. Two deploy steps overlapping, a retried pipeline or a person
and a pipeline, is the same race one layer up. One lock held for the run
means the second invocation waits and then finds nothing to do, which SD2's
convergence guarantees is safe.

### SD12. A deleted row is gone

Kind: **trade-off**; an erasure request is honoured: **requirement**

**Hard delete is the default.** When a user deletes a thing, the row is
removed. When a user leaves, their data is removed. A row that owns an object
deletes the object with it, through the outbox
([`026-blob-storage.md`](026-blob-storage.md) BS8). The argument is
compliance and security before it is engineering. A product can defend *we
do not hold data after its owner asked us not to* to a regulator, an auditor
and a client. *We mark it deleted and keep it* is a sentence that has to be
followed by an explanation.

Data that is not held cannot leak, cannot be compelled, and cannot be the
subject of an erasure request the interface already reported as granted.

**Soft delete is a policy, not standard practice.** The business decides that
a deleted thing stays for a time, and says why. These are the usual policies:

| Policy | Use it when | It ends when |
|---|---|---|
| **Recovery window** | A person can change their mind: they close an account or delete a project. Thirty days is common. | The window passes. |
| **Legal retention** | A law sets how long a record is kept, such as an issued invoice. | The statutory period passes. |
| **Open matter** | Something about the row is not settled, such as an unpaid balance, a chargeback or an abuse report. | The matter is closed. |
| **Another party's record** | Someone else still relies on it. A message has a second party, and an object has rows that reference its history. | Nothing relies on it any more. |

**The list is open, and the test is fixed.** A product writes each policy in
its **Conventions**: which tables, why, and what ends it. "In case someone
needs it" names no reason and no end. A `deleted_at` column on every table is
a habit and not a policy. A table with no policy is hard deleted.

Four rules hold on a soft-deleted row:

- **A soft delete ends in a hard delete.** A periodic job removes the row when
  its policy ends ([`057-jobs.md`](057-jobs.md)), and its objects go with it.
  Recovery before then clears the mark. A legal hold stops the job
  ([`082-data-subject-rights.md`](082-data-subject-rights.md) DR6).
- **A soft-deleted row is still isolation-scoped.** It carries its isolation
  columns like any other row and SD6's predicate still applies. Deleted is not
  a fourth level.
- **A soft-deleted row is still personal data.** An erasure request reaches it
  as it reaches any other row. The row gets the treatment its product
  declared for it: deleted, anonymised, or retained under a named obligation
  ([`082-data-subject-rights.md`](082-data-subject-rights.md) DR5). Soft
  delete defers deletion; it does not exempt from it.
- **Ordinary queries exclude it in the query text**, per SD1. The exclusion is
  a `WHERE deleted_at IS NULL` a reviewer can see, never a global filter a
  library applies invisibly.

**Closing an account and asking for erasure are two requests.** Closing an
account starts the product's recovery window. An erasure request starts the
grace period of [`082-data-subject-rights.md`](082-data-subject-rights.md)
DR4, which has a statutory deadline behind it. The screen offers both, and
says when the data goes in each case. An erasure request made inside a
recovery window does not wait for the window to end.

**Where one button does both, it is an erasure request.** DR4 then sets the
longest window it can have. Thirty days does not fit a regime that allows one
month, because DR4 adds up to 72 hours for the work that follows.

What survives a hard delete is the audit trail, by construction.
[`080-audit.md`](080-audit.md) AE4 requires the audit row to carry the deleted
target's public id and display text and to be unreachable by cascade. *The
invoice is gone and the record that it was voided on the fourth is not* is
the intended state. It is what makes hard delete safe as the default.

### SD13. The database is private to its service, and is tested as the real thing

Kind: **convention**

**One service, one schema, one writer.** No other service reads this
service's tables, and no other service holds a credential to them.
Integration happens through the service's interface, never through a shared
database. The interface is its API per [`050-http.md`](050-http.md), or the
events of the [messaging standard](055-messaging.md). A table read by two
services is an interface with no contract, no version and no owner. The
moment one service changes a column the other breaks at runtime, and neither
has a test that could have shown it.

Every process that holds the database's credential is built from the one
repository that holds its migrations
([`000-platform.md`](000-platform.md#terms), *Service*).

**Tests run against the engine the product runs.** Postgres in a container,
MySQL in a container, never SQLite standing in for either. This follows from
SD1: the query text is the contract, and it is engine-specific in its
placeholders, `RETURNING`, `ON CONFLICT` and date arithmetic. A query proven
against a different dialect is a different query proven. A test suite that
cannot obtain a real engine does not run the data-access tests. It does not
run them against a substitute and report green.

## The artifacts

Per PC3, under [`contracts/structured-data/`](../contracts/structured-data/):

- **`storage-profiles.json`** is SD7's table as data: the column type per
  primitive for each admitted engine.
- **`corpus.json`** has three parts, `migrations`, `isolation` and `schema`,
  each the expected findings for a given migrations directory, declared
  hierarchy or declared schema.
