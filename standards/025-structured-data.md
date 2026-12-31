# Structured Data: The Query Language, Migrations, and Isolation

## Why This Exists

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

## The Rules

### SD1. SQL Is the Query Language, and What Runs Is What Was Written

Kind: **convention**; bound values: **requirement**; paging: **trade-off**

Many libraries let a developer describe a query in a programming language, and
they create the SQL while the program runs. The statement that the database
executes then does not appear in the code.

**A query is a complete SQL statement, written by a person and committed to the
repository as text.** The database executes that text. A library is permitted
to execute the text, bind its parameters, and convert the result rows to a type
of the programming language. A library is **not** permitted to generate SQL at
runtime from an object model, a fluent builder, or a chain of method calls. A
*fluent builder* is a library in which each method call adds one part of the
query.

The reason is practical and does not depend on preference. When a query cannot
be pasted into a console and run with `EXPLAIN` unchanged, nobody examines its
performance. A reviewer reads the SQL, a developer debugs it, and an engineer
measures it. A chain of builder calls hides the statement that all three of
them need.

An object-relational mapper (ORM) also treats the database engine as if it
could be replaced easily. The product loses the readable SQL and gains a
portability that it cannot use. Each repository uses one fixed version of one
engine. A move to another engine is a migration project, whatever form the
queries have.

This has three consequences:

- **Values are always bound through the placeholders of the database driver.**
  A value never enters a SQL string by interpolation or concatenation. This
  boundary prevents SQL injection, in which input from a user is executed as
  SQL. This is the one rule in this document that has no legitimate exception.
- **A query that varies is a set of explicit variants, and not an assembled
  string.** An optional filter uses `coalesce($1, column)` or a second named
  query. When a fragment really must vary, it comes from an allowlist that is
  fixed at compile time. Code that assembles a SQL string at runtime breaks
  this rule, even if it uses no builder.
- **Generating code from SQL that a person wrote is permitted and encouraged.**
  The model for this is `sqlc`. A tool of this kind reads the `.sql` file and
  produces a typed function that calls the query. The SQL remains the source,
  and the tool adds type safety. The direction decides whether a tool is
  permitted. A tool can read SQL and produce code. It cannot read a model and
  produce SQL at runtime.

A thin row mapper is not an ORM. A row mapper copies a result row into a struct
or a record, which is the work of the database driver. That is the conversion
of result rows that this rule permits. The question that separates the two is
whether the library *wrote the query*.

**The query for one page of results follows the form that the endpoint
serves.** [`050-http.md`](050-http.md) HA4 states which form fits which reader.
Each form has one matching query:

| The endpoint serves | The query is |
|---|---|
| A cursor | Keyset: `WHERE key > $1 ORDER BY key LIMIT $2` |
| A page number | `ORDER BY sort_column, public_id LIMIT $1 OFFSET $2`, with a count that uses the same filter |
| A whole list | No paging, and a `LIMIT` that is one above the stated size. The service can then detect a list that has become larger than that size. |

**Keyset is the default, and the only form that a job or a synchronisation
uses.** Each page starts after the previous page's last key. The key is unique,
indexed and monotonic, which means that it always increases. Each page then
costs the same, and no row is missed.

**`OFFSET` serves an endpoint that uses page numbers, and nothing else.** It
has two disadvantages:

- **It is O(n).** For every page, the engine reads and discards the n rows that
  come before it. HA4 limits how deep a page can be, which limits this cost.
- **It is unstable.** If a row is inserted or deleted between two pages, the
  next page repeats a row or omits one. A person who reads a table accepts
  this, and a program cannot.

Every addressable row already has a key with all three properties. It is the
UUIDv7 public id of [`020-identifiers.md`](020-identifiers.md) IP2, which is
ordered by time, unique and indexed. The internal key can be used for keyset
paging *inside* the service. It never appears in a cursor that a client holds
(IP1).

Some lists are sorted by something other than creation order. The key of such a
list is `(sort_column, public_id)`. When two rows have the same value in the
sort column, the public id decides their order. Every row then has exactly one
position.

### SD2. A Migration Is an Ordered `.sql` File, and Never Code

Kind: **convention**

**Outside local development, a change to the schema is a migration.** It is a
file of SQL in a single migrations directory. The name of the file determines
its place in the order. It is committed and reviewed like any other change.
After it is merged, its bytes never change. A correction is a new migration, as
an accountant corrects an account with a new entry.

**This rule does not restrict how the file is produced.** A person can write
it. In development, a tool can also generate it by comparing the desired schema
with the current one. Both methods are acceptable, because the rule applies to
the file and not to the way it was written. The file in the repository contains
SQL that a reviewer reads. The tool that helped to write it is not part of the
contract.

**A migration is never code.** For example, it is not a `.ts` file that exports
an `up()` function. It is also not a Go file that calls a builder, or a PHP
class that calls `$this->forge->addField()`. Each of these puts a translation
step between the reviewer and the statement that runs. SD1 forbids the same
thing for queries, for the same reason.

Each one also makes the history of migrations depend on a language runtime.
Without that runtime, nobody can build or inspect the database. The migrations
directory contains `*.sql` files and nothing else.

**`db:push` and equivalent commands are tools for local development.** Such a
command changes the database directly to match the desired schema, without a
migration. It is permitted only when the target database is disposable. It does
not appear in any script that a deployment can run. In particular, it does not
appear in these places:

- a `Dockerfile`
- a compose file that starts a persistent database
- a script named `migrate`

When a repository has both a migrations directory and a push command that a
deployment can run, it has two ways to change the schema. Somebody will
eventually use the push command at the wrong moment.

Each migration runs in its own transaction where the engine allows it. The
statements of one file are then committed or rolled back together, and the
version record is written only on success. The *version record* is the table
that lists the migrations that have been applied. Some statements cannot run
inside a transaction, such as `CREATE INDEX CONCURRENTLY`. A file that contains
one explicitly disables the transaction and states that it does so.

**Every migration converges.** To *converge* means that a second run gives the
same final state and exits with code zero. This is true when the migration has
already been applied in full. It is also true when an interrupted run applied
only a part of it.

A migration converges because its statements are guarded. The guarded forms are
`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`,
`CREATE INDEX IF NOT EXISTS`, `DROP … IF EXISTS`, and
`INSERT … ON CONFLICT DO NOTHING` for seed rows. For some statements, the
engine has no guarded form. Postgres has none for `ADD CONSTRAINT`, and MySQL
has none for `ADD COLUMN`. The migration then puts the statement inside a
condition that first queries the engine's system catalog. The *system catalog*
is the set of tables in which the engine describes the database's own
structure.

The version record does not replace convergence, because the record and the
schema can disagree. When a migration is interrupted after its first statement,
the schema has changed but the version row was not written. On MySQL, every DDL
statement is committed separately. *DDL* is the part of SQL that changes the
structure of a database. An interrupted MySQL migration with several statements
is therefore always partly applied.

The next run cannot skip that migration, because the version record does not
list it. If its statements fail on what already exists, the next run cannot
apply it either. The same problem occurs when a database is restored from a
backup that was made after the migration ran and before the record was written.
The version record gives order and speed. Convergence gives recovery.

### SD3. Migrations Ship in an Image the Product Builds and Run as a Step Before Rollout

Kind: **convention**; which image: **trade-off**

A migration is stored in the repository, but the repository is not present
where the service runs. This rule gives one answer to the question of how a
migration is applied. **The migrations and the program that runs them ship in
an image. That image comes from the same repository, the same build run and the
same version as the service.** That program is called the *migration runner*.

**Nothing outside that repository contains a copy of the SQL.** A deployment
names the image and the command, and it never contains a migration file. If a
copy were stored where the service runs, it would be out of date when the next
migration was merged. No check would fail when that happened.

**The product chooses which image contains the migrations.**

| Image | Use it when | What it costs |
|---|---|---|
| **The service image**, with a `migrate` subcommand | The migration runner is written in the service's language and needs nothing that the service does not already contain. | The server's image contains the SQL and the code that applies it. Only the database role prevents the server from using them. |
| **A migrate image**, `<service>-migrate` | The server's image is to contain nothing that can change the schema. Or the migration runner is a tool or a binary of its own. Or it needs dependencies that the service does not. | One more image to build, scan and pin. A deployment changes both pinned versions together. |

**When neither description decides the choice, use the service image.** The
product then has one image fewer. The migrations are stored beside the
service's bundle, and the program that serves requests also accepts the
subcommand. Examples are `node dist/index.js migrate`, `<service> migrate` and
`php spark migrate`.

A product that ships a migrate image states this in its **Conventions**. That
image contains the migrations and their runner, and nothing else.

**One image contains the SQL, and every stack runs it.** This applies to the
local one-shot worker, the end-to-end CI job and a deployed stack. They
therefore share one migration runner and one copy of the SQL, which is the
purpose of this rule. When another standard says *the migrate image*, it means
the image that the migrate step runs, whichever of the two that is.

Two principles of [`010-ci.md`](010-ci.md) apply to the image in both cases.
Under Build Once, the image is assembled from the files that the build job
stored, and nothing is compiled again. The other principle is that the
repository has one version for everything it ships. A migration runner and a
service with the same version therefore always contain the same schema.

**The migrate image runs until its work is complete, and then exits.** It
applies every pending migration in order and exits with code zero. If a
migration fails, it stops at that failure, applies nothing further, and exits
with a non-zero code.

A repeated run is safe for two reasons. The migration runner skips each
migration that the version record lists as applied. Each file also converges if
it runs again (SD2). A second run against a current database therefore applies
nothing and exits with code zero. A run against a partly migrated database
completes the work and does not refuse it.

This arrangement follows [factor XII](https://12factor.net/admin-processes),
which states that administrative tasks run as one-off processes. The command is
`docker run <service>:<version> migrate` or
`docker run <service>-migrate:<version>`. Either command works for any release,
and it needs only the image reference. A step in a pipeline and a person at a
terminal run the same command.

The migrate step is the first one-shot worker of
[`035-workers.md`](035-workers.md). Under [`057-jobs.md`](057-jobs.md), the
migration is a job with three properties. It is `once_ever`, only one run can
be active at a time, and the deployment waits for its result. A repository that
contains several services has one migrate step for each service, because each
step uses a different credential.

**The migrate step runs separately before the rollout, and never when a service
starts.** Three problems occur otherwise:

- Two replicas that start together both apply the migrations, and the result
  depends on which one is faster.
- A process that migrates before it serves traffic cannot start and stop
  quickly, which [factor IX](https://12factor.net/disposability) requires.
- A failed migration leaves a partly ready process that answers health checks.
  The failure must make the step fail instead.

The service checks the schema version when it starts. If the schema is behind,
the service reports `fail` on `/readyz` and receives no traffic
([`030-service.md`](030-service.md) SC6). The report names the version that the
service expects and the version that it found. This check is only a second
safeguard. The migrate step is the mechanism that keeps the schema current.

A schema that is ahead of the service is not a failure. It is the state after a
rollback, and the service serves in it ([`029-rollback.md`](029-rollback.md)
RK5).

**The migration credential is not the runtime credential.** The database role
enforces this separation, so it does not depend on anybody's memory. The
service connects as a role that has no DDL privileges and cannot change the
schema. The migrate step connects as the role that owns the schema.

A migration runner inside the service image therefore cannot change anything
with the runtime credential. If it receives the service's `DATABASE_URL`, the
database refuses its first `CREATE` statement. Only the one-shot worker
receives the owner's login, and the service process never does.
[`080-audit.md`](080-audit.md) AE6 already requires this separation of
privileges for one table. This rule applies it to every table.

Some products isolate their tenants with **one database per tenant** (SD6). The
migrate image then runs the migrations on the database of every tenant. When
one database fails, the image reports it by name and continues with the others.
The CI gate that migrates a database from the previous release also runs once
for each tenant. These repeated runs are the cost of that form of isolation.

### SD4. Migrations Expand; Contraction Is a Later Release

Kind: **requirement**

To *expand* a schema is to add to it. To *contract* a schema is to remove or
retype something in it. When a release fails, the usual correction is a
*rollback*, which deploys the previous image again
([`029-rollback.md`](029-rollback.md) RK1). The previous image then runs
against a schema that the current release has already changed.

**A migration is permitted to add. It is not permitted to drop or retype
anything that the previous release reads.** The removal of a column therefore
takes three releases:

1. Add the new structure, and write to both the old one and the new one.
2. Change the code to read from the new structure.
3. Drop the old structure, one release later.

A rollback works only because of this rule. The schema always contains
everything that the previous release needs, together with the additions.
Without the rule, *a rollback loses data, although it looks like a change of an
image tag*. The loss is discovered at the worst time, because somebody performs
a rollback when something is already wrong.

A migration that contains `DROP COLUMN`, `DROP TABLE`, or `ALTER … TYPE` fails
review and the gate unless it has a marker. The marker is
`-- expand-only-ok: <the release that stopped reading the old shape>`. It is on
the same line as the statement or on the line before it. It names the release
after which the statement became safe. The marker records a reason, and it does
not grant permission. A marker that names no release is a violation with a
comment beside it.

**Down migrations exist for local development and are never trusted in
production.** A *down migration* reverses a migration. When it reverses a
dropped column, it restores the column but not the data. It is a convenience
for a developer's disposable database, and no deployment runs one.

**A backfill is a job, and not a migration.** A *backfill* fills in data for
rows that already exist. If a migration rewrites fifty million rows, it holds a
lock until it finishes. The deployment step then reaches its time limit while
the table is only partly written. A data change that affects many rows
therefore has three parts:

1. A migration adds the column and allows it to be null.
2. A job fills the column in batches of limited size while the service
   continues to serve traffic. The job can be resumed, and an operator can
   observe it.
3. A later migration adds `NOT NULL` after the job reports that the column is
   full.

[`057-jobs.md`](057-jobs.md) states how the job is built, registered and run.
This rule states only that `migrate` does not rewrite the rows.

### SD5. Isolation Levels Are Declared, and They Are the RBAC Scope Types

Kind: **convention**

*Isolation* means that the data of one party is kept separate from the data of
another. An *isolation level* is one layer at which that separation applies,
such as the tenant.

**This standard does not fix how many isolation levels a product has.**
Products differ here because of their structure, and not because of style. For
example, the tenant of one product is a professional practice that serves
several organisations. That product has a level below the tenant. A tool that
serves a single tenant has no such level. A platform that hosts many practices
has a level above the tenant.

If a standard named the levels, it would fit only the products that its authors
knew. Other products would have to imitate that structure. They would have a
middle level that is always empty, or they would use one name for two different
things.

This standard requires instead that **a product declares its levels once, and
that its authorization uses the same declaration**.
[`070-rbac.md`](070-rbac.md) RB5 already requires the application to declare
its scope types and how they contain one another. The isolation levels *are*
those scope types.

In the example above, the level below the tenant is named `client_org`. A table
that is scoped to `tenant` has the column `tenant_id`. A table that is scoped
to `client_org` has the column `client_org_id` **and** the column `tenant_id`.
Each level declares the level that contains it, and a query must be able to
select the row at every level that contains it.

The authorization layer and the storage layer both read this one hierarchy,
which is declared in one place. A product with two hierarchies has two answers
to the question *who does this row belong to*, and the answers will eventually
disagree.

**Every scoped table has a column for every level that contains it, although
this repeats values.** The organisation's row already states its tenant. On
every row below it, `tenant_id` therefore repeats a fact. This repetition is
deliberate. Because of it, **every isolation predicate is a single comparison
without a join**, `tenant_id = current_tenant()`, on the table that is queried.
A *predicate* is the condition in a query that selects rows.

If a predicate had to join other tables to find the tenant, it would be slower.
A small mistake in it would also be easy to miss. A policy engine could not
apply it. The repeated column is the cost of a predicate that is simple enough
to be clearly correct.

**Give each level a name, and never use one name for another level.** The word
*customer* shows the problem. To the platform, the customer is the practice. To
the practice, the customer is the organisation that it serves. If the meaning
of the word varies in the code, a variable can have a plausible name and the
wrong meaning. One tenant's data is then eventually read by another.

The declaration therefore fixes the names as well as the columns. Each level
has one name, which is the same in the code, the schema and the documentation.

### SD6. Isolation Is a Behaviour, Proven by Enumeration

Kind: **requirement**

**The contract is a behaviour: a query in one isolation context never returns,
modifies or counts a row of another.** The gate proves it. As PC4 requires, it
tests the boundary. It runs the query and examines the rows, and it does not
check how the product achieved the result. An *isolation context* is the
tenant, or another declared level, for which a request runs.

Three mechanisms are permitted. The choice depends on the isolation level and
on the degree of security that the product needs. Row-level security is not
required. If it were, conformance would depend on the database engine and not
on the design. The table states the cost of each mechanism:

| Mechanism | What it is | What it costs |
|---|---|---|
| **Row-level security** | The engine enforces the predicate on every statement. It takes the isolation context from a value that the connection sets for each request. The application still adds its own predicate. Row-level security (RLS) is the second safeguard: when a query omits the `WHERE` clause, the row is denied and does not leak. | Postgres has it, and MySQL does not. The code must set the value for each request (`SET LOCAL`), and its structure must make this impossible to forget. One way is to let a query method accept only a transaction in which the value is set. A query without the value then cannot be written. |
| **One database per tenant** | This is the strongest boundary. The connection string selects the tenant, and no query can reach another tenant. | Migrations run for each tenant (SD3), the gate that migrates from the previous release runs for each tenant, and the number of connection pools multiplies. It is correct for a small number of tenants that need high assurance. It is wrong for thousands of small tenants. |
| **Application-layer scoping** | Every query contains the isolation predicate, and the application's code performs the check. The authorization layer checks the ownership of individual rows, as RB5 states. | It has no second safeguard. When a predicate is missing, one tenant can read another tenant's data. A test that uses one tenant at a time does not show this. The enumeration gate below exists for this reason, and this mechanism depends on it the most. |

Two rules apply to all three mechanisms:

- **A missing isolation context denies access.** When a request has no tenant,
  it sees no scoped rows, because of how the system is built. This applies to a
  request to the platform's own hostname, to an unauthenticated path, and to a
  background job that has no tenant. With row-level security, the form of the
  predicate gives this result. `has_tenant(NULL)` is false, so a connection
  without a context matches no rows. An application-layer implementation
  refuses to run a scoped query when the scope is null. It does not omit the
  predicate.
- **No role bypasses isolation on a scoped table.** On a tenant-scoped table,
  no policy contains a predicate for the platform operator. A flag that marks a
  platform administrator never skips a scope check in the application layer.
  This is [`070-rbac.md`](070-rbac.md) RB4 applied to the storage layer. The
  code checks which permissions a person holds, and never who the person is.

  Support staff obtain access through impersonation, which requires consent and
  has a time limit. Impersonation satisfies the check of tenant membership in
  the same way as a real membership. Under [`080-audit.md`](080-audit.md) AE2,
  the audit event records it and names the person who impersonates.

**The gate finds the tables itself, and never uses a list of them.** It reads
the engine's system catalog. There, it finds every table that has a declared
isolation column. A table that is added tomorrow is therefore covered on the
day it is added. A table that is added *without* the columns is itself a
finding. A list of tables to check would be out of date as soon as somebody
added a table.

### SD7. Identifiers and Primitives in Storage, per Engine

Kind: **convention**

[`020-identifiers.md`](020-identifiers.md) states the format of an id, an
instant, a date and an amount of money when a service sends them. It leaves the
storage of these values to this rule, which states the type of column that
stores each one.

**This is how the schema implements IP1.** A table with externally addressed
rows has an internal key and a separate public id. The internal key never
leaves the service. The columns have these names and properties:

- The internal key is the primary key, and its column is named `id`.
- A reference to another table is an integer column named `<entity>_id`.
- The public id column is named `public_id`. It is unique, indexed and
  immutable, and it uses a format that IP2 part A permits.

No key is a public id. The format of the public id can therefore change without
a migration of the foreign keys in every table.

A display handle (IP2 part B) is an identifier that a person is meant to read.
It is an additional column on the row that needs one, such as `account_ref`. It
is unique, indexed and immutable, and it is not a key. When data leaves the
service, the storage layer replaces `id` with `public_id`. It also replaces
`<entity>_id` with the public id of the row that it refers to (IP1).

**Each permitted engine has its own storage profile.** This document does not
require one engine. Postgres and MySQL are both permitted. For each engine, the
table states the column type of each primitive. When a column has the wrong
type, the rules for identifiers stop working and nothing reports it:

| Primitive | Postgres | MySQL | Why the obvious alternative is wrong |
|---|---|---|---|
| UUIDv7 public id (the default) | `uuid`. The application generates the value until the pinned engine has `uuidv7()`. | `BINARY(16)`, or `CHAR(36)` where readability matters more than the cost of the index. The application generates the value. | A random value in the `public_id` index splits pages and keeps the whole index in memory. An ordered value is inserted at the end of the index. |
| UUIDv4 public id (creation time is sensitive) | `uuid DEFAULT gen_random_uuid()` | The same as in the UUIDv7 row | A UUID stored as `text` makes the index twice as wide and has no benefit. |
| nanoid public id (an id a person types) | `text COLLATE "C"` with a `CHECK` on the nanoid pattern that refuses the display handle pattern | `VARCHAR(n) CHARACTER SET ascii COLLATE ascii_bin` with the same check | A text column without a constraint accepts any value. A collation that depends on a locale compares ids as if they were words. |
| Display handle | `text` with a `CHECK` on the display handle pattern | `VARCHAR(n)` with the same check | The column must enforce the pattern, and not the code that writes the value. |
| Instant (IP4) | `timestamptz(3)` | `DATETIME(3)` that contains UTC | Postgres `timestamp` *without* time zone stores a local clock reading. The engine then interprets it in the time zone of the session and gives no warning. MySQL `TIMESTAMP` ends in 2038 and is converted through the time zone of the session. IP4 names exactly this error. |
| Calendar date (IP4) | `date` | `DATE` | An instant at midnight shows the wrong day in about half of the world. |
| Money (IP5) | `bigint` amount + `char(3)` currency, both `NOT NULL` | `BIGINT` + `CHAR(3)` | `numeric` makes it easy to store fractions of a cent. `float` cannot represent many decimal amounts exactly, which is the reason that IP5 does not permit it. |
| Internal key (column `id`; references are `<entity>_id`) | `bigint generated always as identity` | `BIGINT AUTO_INCREMENT` | A UUID primary key fragments the index of a table with many inserts. The internal key is for joins and is never exposed. |

A repository that chooses a precision of six digits under IP4 uses
`timestamptz(6)` or `DATETIME(6)`, and states this in its **Conventions**. To
permit an engine that is not in the table, add a column for that engine in a
separate change. That change also completes the fourth column.

**The session sets the time zone, and never the column.** Every connection sets
the time zone of its session to UTC when it opens. The engine's own casts and
`now()` then agree with the storage profile. If a product relies on the default
of the server, one configuration change can shift every timestamp that it
stores. Nothing would report this.

### SD8. Seed Data Is a Migration; Fixture Data Is Never a Production Row

Kind: **convention**; fixtures never reach production: **requirement**

Two kinds of rows are not user data, and each kind has its own rule.

**Seed data** is the reference data without which the application cannot run.
Examples are the system roles that [`070-rbac.md`](070-rbac.md) RB3 keeps in
code, a table of currencies, and a row of default configuration. Seed data is
**idempotent SQL that the migrate step applies like any other migration**.
*Idempotent* means that a second run has no further effect. The application can
then start against a database that was built only from migrations. Seed data
that is not idempotent is a migration that fails when it runs a second time.

**Fixture data** is the set of rows that a test or a demonstration needs.
Fixtures are stored with the tests, and the tests create them. They **are never
applied to a database that contains real data**. Three limits apply:

- No fixture is a migration.
- No fixture contains real personal data.
- No deployment can run the command that loads a fixture.

This rule prevents demonstration data from being found in production. Examples
are a demonstration tenant, a test user with a known password, and a
placeholder email address. When such a row is found, nobody can say when it was
added.

### SD9. The Database Is an Attached Resource, Reached With the Least Access the Service Needs

Kind: **requirement**

The database is a backing service, as [factor
IV](https://12factor.net/backing-services) defines the term. Configuration
names it, each deployment can use a different one, and the code never assumes
that it is local. Four rules follow:

- **The connection string comes from the environment**, as [factor
  III](https://12factor.net/config) and [`030-service.md`](030-service.md) SC3
  require. The credential inside it is a secret, and it is delivered as
  [`032-secrets.md`](032-secrets.md) states. No file in the repository contains
  one.
- **The runtime role has only the access that the service needs.** It cannot
  create or change tables (SD3), and it cannot bypass isolation (SD6). It has
  privileges only on the tables that the service reads and writes. When a
  service connects as the superuser of the database, every other rule in this
  document becomes only advice.
- **The connection is encrypted in transit, and the pool is limited.**
  Configuration sets the size of the connection pool. If the pool has no limit,
  a sudden increase in traffic stops the database. When the pool cannot obtain
  a connection, the service reports this in its readiness check
  ([`030-service.md`](030-service.md) SC1). It does not let the request wait
  without an answer.
- **SQL parameters never appear in a log, a span or a metric.** A log is
  permitted to contain the text of a statement. It is not permitted to contain
  the values bound to the statement. Those values are user data, and under SD6
  they are also tenant data. The [observability standard](040-observability.md)
  states what a log line can contain, and SQL parameters are where that rule is
  most often broken. The debug mode of a database driver logs everything, and
  somebody eventually enables it in production.

[`028-backup-and-recovery.md`](028-backup-and-recovery.md) states the rules for
backups, restores and recovery objectives. This document adds one fact. Because
migrations converge (SD2), it is safe to run `migrate` against a restored
schema.

### SD10. The Schema Carries Its Invariants

Kind: **requirement**

An *invariant* is a statement about the data that must always be true, such as
"every invoice has a tenant". Many paths in the code write to the same table.
Examples are the request handler, the import job, the administration script and
the backfill. When one path enforces an invariant, another path can omit it.
Every write goes through the database, and through no other single place.
Therefore, **the schema declares each invariant of the data, and the code is a
second check and never the only one.**

- **`NOT NULL` is the default, and permitting null is a decision.** A column
  permits `NULL` only when the domain has a real case without a value. The
  migration that adds the column states that case. A column never permits
  `NULL` because the author did not decide. A *sentinel* is an ordinary value
  that stands for an absent one, such as an empty string, a zero or a date in
  1970. It hides the absence, and every query that reads the column has to know
  its special meaning.
- **Foreign keys are declared.** When only the code protects a reference, some
  paths can omit the check. A declared constraint applies to every path,
  including a job that runs at three in the morning. **Every foreign-key column
  also has an index**, because the engine does not create one. Without the
  index, each deletion of a parent row reads the whole child table. The effect
  is similar to a lock on that table.
- **Uniqueness and domain rules are `UNIQUE` and `CHECK` constraints.** For
  example, an email that is unique within a tenant is
  `UNIQUE (tenant_id, email)`. A `SELECT` before the `INSERT` is not
  sufficient, because two requests can both pass that check at the same time. A
  status that has four possible values is a `CHECK`, and not a comment.
- **The schema has no native `ENUM` types.** It uses a `CHECK` constraint or a
  lookup table instead. A value cannot be removed from a native enum. On
  Postgres, a value cannot be added to it inside a transaction. A rename is
  also difficult. A `CHECK` does the same work and is migrated like any other
  constraint.
- **A JSON column contains data that the application does not query by field.**
  One example is the configuration of a tenant. Another is a payload from an
  external system that is stored without changes. These are acceptable because
  no query filters or joins on the values inside them. A field that the
  application filters, joins, sorts or indexes on is a column. When a `jsonb`
  column collects such fields, it becomes a schema that nobody defined, and it
  has none of the invariants above.
- **The isolation columns come first in the composite index** of every scoped
  table (SD5). The isolation predicate is fast only when the index starts with
  the same columns. If the index is on `(created_at)` alone,
  `WHERE tenant_id = $1 ORDER BY created_at` reads the rows of every tenant.
- **Every table has `created_at` and `updated_at`.** Both are `NOT NULL`, and
  both are instants as IP4 defines them. Every write updates `updated_at`,
  either in the statement itself or through a trigger. Each repository chooses
  one of the two methods once. During every support request, somebody asks when
  a row was created and when it last changed.

**Identifiers in the schema are written in `snake_case`, and this decision is
made once.** [`050-http.md`](050-http.md) HA8 gives the argument for field
names on the wire. The argument is stronger for a schema. SQL changes the case
of an identifier that is not in quotation marks, and it does so *without a
warning*. In one reference, `createdAt` becomes `createdat`. In a reference
with quotation marks, it remains `createdAt`. The database treats these as two
different columns, although the author intended one.

A table name is a plural noun (`invoices`, `tenants`). A foreign key is the
singular form of the referenced table followed by `_id` (`tenant_id`), which is
the form that SD5 uses. None of these three choices is better than its
alternative in a way that matters. For that reason, this standard makes each
choice once, so that each repository does not have to.

### SD11. One Request, One Transaction, and Nothing Waits Inside It

Kind: **requirement**

**All the writes of a request are committed together, or none of them are.**
One handler opens one transaction. It does its work, and it commits or rolls
back once. When two writes must agree, they belong in one transaction.
Otherwise, a failure between them leaves the data inconsistent. One example is
a change and its audit event, as [`080-audit.md`](080-audit.md) AE8 requires.
Another example is an order and its lines.

**A transaction never contains a network call or a wait for a person.** It
contains no HTTP request to another service. It also contains no publication to
a queue and no wait for the user's next click. A transaction holds locks and a
pooled connection for as long as it is open. If it waits for the network, it
holds them for as long as the slowest network call takes. If it waits for a
person, it holds them until that person returns. Therefore, collect the
external inputs first, then open the transaction, and then commit.

**`READ COMMITTED` is the default isolation level.** In this rule, an isolation
level is the database setting that controls how concurrent transactions affect
one another. It is not an isolation level of SD5. The default must not cause a
failure that a developer did not expect and did not handle. `READ COMMITTED`
meets this condition. It never aborts a transaction because of a conflict that
the developer did not know was possible.

**A transaction uses `SERIALIZABLE` only where the domain needs it, and with a
retry.** It is correct where two concurrent transactions must not both succeed.
Examples are a balance that must not become negative and a seat that must not
be sold twice. The developer chooses it deliberately for that transaction, and
writes the retry for a serialization failure at the same time. Without the
retry, a small part of these transactions fails for no reason that a user can
see.

**The runtime role has a statement timeout.** A query that runs for minutes
holds a pooled connection for minutes. Under load, the connection pool is the
first resource that is exhausted. The timeout is the longest time that a
request is permitted to spend in the database, and configuration sets it. A
query that reaches the timeout is a defect to correct, and not a reason to
increase the limit. SD9 limits the number of connections in the pool, and this
timeout limits how long a query can hold one.

**The migrate step holds an advisory lock while it runs.** An *advisory lock*
is a named lock that the database keeps for the application. It does not lock a
table. The migrate step is a `single_flight` job, which means that only one run
can be active at a time. It is the first use of the lock that
[`057-jobs.md`](057-jobs.md) JB6 defines.

SD3 keeps migrations out of the service process, so that two replicas do not
migrate at the same time. Two deployment steps can cause the same problem when
they overlap. For example, a pipeline is retried, or a person and a pipeline
both start the step. Because one lock is held for the whole run, the second run
waits and then finds no work to do. SD2 requires migrations to converge, so the
second run is safe.

### SD12. A Deleted Row Is Gone

Kind: **trade-off**; an erasure request is honoured: **requirement**

**Hard delete is the default.** A *hard delete* removes the row from the
database. When a user deletes something, the row is removed. When a user
leaves, the user's data is removed. When a row owns an object in blob storage,
the object is deleted with it, through the outbox
([`026-blob-storage.md`](026-blob-storage.md) BS8).

The first reasons are compliance and security, and engineering reasons come
after them. A product can defend this to a regulator, an auditor and a
customer: *we do not keep data that its owner asked us to delete*. The
statement *we mark it as deleted and keep it* always needs an explanation. Data
that the product does not hold cannot leak, and no authority can compel its
disclosure. It also cannot be the subject of an erasure request that the
interface has already reported as granted.

**A soft delete follows a policy, and it is not the normal practice.** A *soft
delete* marks the row as deleted and keeps it. The business decides that a
deleted item is kept for a period, and it states the reason. These are the
usual policies:

| Policy | Use it when | It ends when |
|---|---|---|
| **Recovery window** | A person can change their mind after closing an account or deleting a project. Thirty days is common. | The window passes. |
| **Legal retention** | A law states how long a record is kept, such as an issued invoice. | The period in the law passes. |
| **Open matter** | Something about the row is not settled, such as an unpaid balance, a chargeback or an abuse report. | The matter is closed. |
| **Another party's record** | Another party still relies on the row. A message has a second party, and an object has rows that refer to its history. | Nothing relies on the row any more. |

**A product can add other policies, but every policy must pass the same test.**
The product documents each policy in its **Conventions**. The entry states
which tables the policy applies to, the reason, and what ends it. "In case
someone needs it" gives no reason and no end. A `deleted_at` column on every
table is a habit and not a policy. A row in a table without a policy is hard
deleted.

Four rules apply to a soft-deleted row:

- **A soft delete ends in a hard delete.** A periodic job removes the row when
  its policy ends ([`057-jobs.md`](057-jobs.md)). The row's objects are deleted
  with it. Before that time, recovery removes the mark. A legal hold stops the
  job ([`082-data-subject-rights.md`](082-data-subject-rights.md) DR6).
- **A soft-deleted row is still scoped for isolation.** It has its isolation
  columns like any other row, and the predicate of SD6 still applies. Deletion
  does not create an additional isolation level.
- **A soft-deleted row is still personal data.** An erasure request applies to
  it as it applies to any other row. The row receives the treatment that its
  product declared for it. It is deleted, anonymised, or retained under a named
  obligation ([`082-data-subject-rights.md`](082-data-subject-rights.md) DR5).
  A soft delete postpones the deletion, and it does not exempt the row from it.
- **An ordinary query excludes the row in the text of the query**, as SD1
  requires. The exclusion is a `WHERE deleted_at IS NULL` that a reviewer can
  see. It is never a global filter that a library applies without showing it.

**Closing an account and asking for erasure are two different requests.** When
a person closes an account, the product's recovery window starts. When a person
asks for erasure, the grace period of
[`082-data-subject-rights.md`](082-data-subject-rights.md) DR4 starts, and a
legal deadline applies to it. The screen offers both, and it states when the
data is removed in each case. An erasure request that is made during a recovery
window does not wait until the window ends.

**When one button does both, it is an erasure request.** DR4 then sets the
longest window that the product can use. Some laws allow one month for an
erasure. A window of thirty days is too long under such a law, because DR4 adds
up to 72 hours for the work that follows.

The audit trail deliberately remains after a hard delete.
[`080-audit.md`](080-audit.md) AE4 requires the audit row to contain the public
id and the display text of the deleted item. It also requires that a cascading
delete cannot reach the audit row. For example, the invoice is gone, but the
record that it was voided on the fourth remains. This is the intended state,
and it makes hard delete safe as the default.

### SD13. The Database Is Private to Its Service, and Tests Use the Real Engine

Kind: **convention**

**One service has one schema, and only that service writes to it.** No other
service reads its tables or has a credential for them. Services are integrated
through their interfaces, and never through a shared database. The interface is
the service's API ([`050-http.md`](050-http.md)) or the events of the
[messaging standard](055-messaging.md).

When two services read one table, the table becomes an interface that has no
contract, no version and no owner. As soon as one service changes a column, the
other service fails at runtime. Neither service has a test that could have
shown the problem.

Every process that has the credential of the database is built from one
repository, which is the repository that contains the migrations
([`000-platform.md`](000-platform.md#terms), *Service*).

**The tests run against the same engine as the product.** They use Postgres or
MySQL in a container, and never SQLite in place of either. This follows from
SD1, because the text of the query is the contract. That text is specific to
the engine in its placeholders, `RETURNING`, `ON CONFLICT` and date arithmetic.
A test against a different SQL dialect proves a different query. When a test
suite cannot obtain the real engine, it does not run the data-access tests. It
does not run them against a substitute and report that they passed.

## The Artifacts

These files are under
[`contracts/structured-data/`](../contracts/structured-data/), as PC3 requires:

- **`storage-profiles.json`** contains the table of SD7 as data. It gives the
  column type of each primitive for each permitted engine.
- **`corpus.json`** contains the conformance test cases in three parts:
  `migrations`, `isolation` and `schema`. Each part gives the expected findings
  for its input, which is a migrations directory, a declared hierarchy or a
  declared schema.
