# The Platform Contract

## Why This Exists

Every product needs authentication, authorization, background jobs, audit
trails, observability and admin surfaces, and none of them differentiates a
product. A full-stack framework solves each of these once and gives every
product the same solution. That goal is correct, but the product then depends
on the framework for as long as it runs. The framework also determines the
product's programming language and its vendor.

This standard keeps the goal and removes the dependency. For each capability, a
standard specifies how a product must behave at its boundary, which is the
point where other systems interact with it. A set of conformance tests then
verifies that behaviour. For example, every service returns errors in one
specified format. The same test cases apply to a service written in Go and to a
service written in PHP. A new owner can maintain the product without depending
on the team that built it.

## The Rules

### PC1. A Standard Specifies a Contract, Never a Tool

Kind: **convention**

A *capability* is a function that every product needs, such as authentication.
For each capability, a standard specifies a **protocol** or an **interface
specification**:

- **A protocol states behaviour at a boundary.** The boundary can be an
  endpoint, a message, a log line or an environment variable.
- **An interface specification states a data model and its operations.** Each
  operation has a defined meaning, and any programming language can implement
  it. The authorization standard is the main example.

A standard never specifies any of these:

- A command-line tool that an application's lifecycle depends on.
- A framework.
- A deployment tool.
- A shared runtime library that an application must import.

A framework delivers its answers as a command-line tool, a runtime library and
a deployment tool. Each of these causes a problem when many products use the
framework:

- **A product cannot remove the library.** Every generated application imports
  the framework's authentication, jobs and observability code at run time.
  Every product must then follow the framework's upgrade schedule. If its
  maintainers abandon the framework, every product has that problem too.
- **Generated code is difficult to upgrade.** The application owns the
  generated code, and the code starts to differ from the framework immediately.
  It still depends on the framework's runtime library. An upgrade must then
  account for every difference.
- **The framework determines the programming language.** Products are built in
  Go, TypeScript, PHP and embedded C++, so one library cannot serve all of
  them.

The same reasoning limits what this repository can publish. **Shared tooling
verifies an application, or is copied into it once.** These are permitted:

- A conformance checker that fails a build.
- A test suite that runs the conformance test cases.
- A template that is copied when a repository is created and is never used
  again.

These are not permitted, whoever writes them:

- A generator that stays connected to the application.
- A tool that controls deployment.
- A runtime that every application imports.

A framework that an organisation builds for itself would cause the same
problems. The organisation would also have to maintain it.

### PC2. Published Standard First, Profile Second, Internal Contract Last

Kind: **convention**

When a published industry standard is sufficient, the capability's standard
adopts it as a written **profile**. A profile names the published standard and
makes the choices that it leaves open. Examples are OIDC for identity, OTLP for
telemetry, W3C trace context for propagation, RFC 9457 for HTTP errors, and
CloudEvents for messages. Without a profile, products that all "use OIDC" can
still implement it in incompatible ways.

The [twelve-factor app](https://12factor.net/) is the foundation of most of the
capabilities below. A rule that restates a factor cites it and makes the
choices that the factor leaves open.

An **internal contract** is one that these standards define themselves. It is
permitted only when no published standard is sufficient, and the capability's
standard states why. It names the published standard that was evaluated and the
reason that it was not sufficient. An internal contract that duplicates a
published standard gives a second answer to a question that is already
answered.

### PC3. A Contract Is Stated in Files, Not Only in Prose

Kind: **convention**

Each agreed capability contract has files under `contracts/<capability>/` in
this repository:

- **The model**: a schema for each data shape. JSON Schema describes messages,
  events and log lines. OpenAPI fragments describe endpoints.
- **The operations**: the signature and the defined meaning of each operation,
  when the contract is an interface specification. They do not depend on a
  programming language.
- **The conformance test cases**: the input and the expected result of each
  case, stored as data. An implementation in any language must pass them.

The test cases let one source enforce a standard in every language. When an
implementation stops matching the prose, nothing reports it. When an
implementation stops matching a test case, the test fails and names the case.
Without these files, a standard can be agreed in principle but not enforced.
Its rows in the enforcement table state which of the two applies.

**A test case names the RFC requirement that it verifies.** The case has an
`rfc` member, which is a list of labels such as `RFC 9457 §3.1.3`. When a case
was written for one RFC, its id starts with `rfc<number>-`. Each implementation
identifies a case by its id, so the name of its test also names the RFC.
`check-contract-conformance --rfc` lists the labelled cases by RFC and section.
For an RFC that is adopted under PC2, that list measures how much of it is
enforced.

**A file of test cases names its standard.** Beside its `contract` member, it
has a `standard` member, which contains the standard's three-digit number. Most
contract directories have the same short name as their standard. A directory
with a different name still names its standard. For example, the tenancy test
cases name `060`.

`check-contract-conformance` verifies the form of that number. In this
repository, it also verifies that the number names a standard.

### PC4. A Gate Checks the Boundary, Never the Implementation

Kind: **convention**

A conformance gate runs the test cases against an implementation, calls its
endpoint, or validates a line that it writes. The gate never checks which
package is imported, which framework handled the route, or what the source code
looks like.

If a gate tested an implementation choice, every product would have to make
that choice. The choice would become a dependency, and the gate itself would
break PC1. Any implementation that passes the test cases conforms, including
one that somebody writes from the beginning in an afternoon. A product can
therefore always replace a shared implementation with its own.

### PC5. A Package Follows the Specification, Never the Reverse

Kind: **convention**

The platform is permitted to publish its own implementation of a contract, as a
Go module, a PHP package or an npm package. With such a package, each product
does not have to write the same code. The specification and its test cases
remain the authority, and the package follows them. A change in behaviour is
made first in the specification, in a change of its own, and the package
follows. Three limits apply:

- **One package per capability contract.** Do not create a general package such
  as `common`. A package that collects unrelated functions gradually becomes a
  framework.
- **No shared package depends on another shared package.** If they depended on
  one another, a product that imported one would import all of them. Together
  they would be a framework.
- **Every release of a package passes the contract's own test cases.** A
  product's own implementation passes the same gate. The gate cannot
  distinguish the two (PC4), and it must not.

A repository is permitted to use its own implementation of any contract. Its
gates pass when that implementation passes the test cases. At handover, the
repository copies each shared package that it uses, as it copies the standards.
This is practical because each package is small, implements one capability, and
is defined by its test cases.

### PC6. A Contract Changes by Addition

Kind: **requirement**

Every versioned data shape has a field that contains its schema version.
Envelopes, events and log lines are examples. An *envelope* is the set of
standard fields around the content of a message, an error or a document. A
change adds an optional field. It never removes a field or gives an existing
field a new meaning. A breaking change is a new version.

The contract states its *deprecation window*. This is the period during which
an implementation sends the new version and must still accept the old one.
Without this rule, products would follow different versions of a contract. They
would then differ from one another again, which is the problem that the
standards exist to solve.

### PC7. A Declaration in a Repository Has One Name and One Location

Kind: **convention**

A *declaration* is a file in which a repository states facts about itself, such
as the secrets that its service needs. Several standards require one, and a
schema under `contracts/` validates it. The standard that requires a
declaration also decides its file name.

The declaration is stored at the root of the directory that contains the
service. When a repository contains one service, that directory is the root of
the repository. A standard that uses another location states it in the rule,
and the schema states it too.

The schema of a declaration contains an `x-repository-file` annotation. The
annotation states the file's name and its location. It also states whether the
file contains one instance or an array of them. `job-contract-conformance`
reads the annotation to find the file in a repository and validate it.

If a file had no fixed name, no gate could find it. A reader could not tell
whether a repository had no declaration or stored it somewhere else.

| Declaration | File | Owning rule |
|---|---|---|
| Upload policy | `upload-policy.json` | [`026-blob-storage.md`](026-blob-storage.md) BS6 |
| Document-store admission | `document-store-admission.json` | [`027-json-document-storage.md`](027-json-document-storage.md) DS1 |
| Recovery declaration | `recovery-declaration.json` | [`028-backup-and-recovery.md`](028-backup-and-recovery.md) BR1 |
| Secret declaration | `secret-declaration.json` | [`032-secrets.md`](032-secrets.md) SE2 |
| Flag declaration | `flag-declaration.json`, an array | [`038-feature-flags.md`](038-feature-flags.md) FF2 |
| Problem type declaration | `problem-type-declaration.json` | [`050-http.md`](050-http.md) HA9 |
| Job declaration | `job-declaration.json`, beside each job | [`057-jobs.md`](057-jobs.md) JB3 |
| Category declaration | `category-declaration.json` | [`058-notifications.md`](058-notifications.md) NF5 |
| Data inventory | `data-inventory.json` | [`082-data-subject-rights.md`](082-data-subject-rights.md) DR1 |

The name of a declaration states what the file is, and it matches the name of
its schema. A reader or a scanner then does not mistake it for a file of
values. When the schema's own name is too general, the file name adds the noun
that its standard uses. `SECURITY.md`, `security.txt` and `devkit.json` keep
the names that their own conventions require.

## Terms

The standards share the terms below, and each term is defined once. A standard
uses these terms with these meanings. It defines only the terms that are its
own. When a standard states the rules for a term, the entry links to it.

### Structure

- **Platform.** The standards, contracts and shared CI jobs in this repository,
  together with the tools that enforce them. The platform is neither a runtime
  nor a library (PC1).
- **Portfolio.** The set of repositories in which one organisation adopts the
  standards. A standard is written for any portfolio, and never for one
  repository ([the charter](../README.md), D4).
- **Repository.** The unit of versioning and of building. A repository has one
  version. One build run produces every artifact that the repository ships at
  that version ([`010-ci.md`](010-ci.md), Principles 7 and 15). A repository
  can contain one service or many.
- **Service.** The servers and workers that together supply one capability,
  under one name and one owner. A service also includes the backing services
  that it attaches. The word never means a single process. A service has
  exclusive ownership of its state, and it is stored in exactly one repository.
  One service interacts with another only through a server's interface or
  through messages. It never reads or writes another service's state directly
  ([`025-structured-data.md`](025-structured-data.md) SD13).
- **Process.** An operating-system process: one running program. It has its own
  process id, address space, environment, standard streams, signals and exit
  code. A container runs one process of exactly one type, a server or a worker.
  Several processes of one type are called replicas
  ([`030-service.md`](030-service.md)).
- **Server.** A long-running process that handles network requests
  synchronously, when they arrive. It runs no jobs. A server is **stateless**
  when nothing that it holds has to survive a restart, and every server that a
  product team writes is stateless. A server is **stateful** when it is the
  place where state is stored. Every persistence engine is a stateful server,
  such as a database or an object store. It is attached as a backing service,
  and a product team does not write one.
- **Worker.** A process that runs jobs outside any request, in response to a
  trigger. A worker has two forms. The **pool** runs continuously and takes
  work from a queue, and it is scaled by adding replicas when the queue grows.
  The **one-shot** runs one job and exits, and its exit code states the
  outcome. [`035-workers.md`](035-workers.md) states the rules for workers.
- **Client.** A program that sends a request to a server. The word never means
  a customer. Examples are a browser that runs the web client
  ([`090-web-client.md`](090-web-client.md)), a process of another service, a
  command-line tool and a third party's program. A client has an identity
  ([`060-auth.md`](060-auth.md)) and is authorized
  ([`070-rbac.md`](070-rbac.md)). It never holds a credential for the state of
  a service.
- **Backing service.** A service that a process uses over the network. It is
  attached through configuration and never in code
  ([`030-service.md`](030-service.md) SC3; [factor
  IV](https://12factor.net/backing-services)). It can be the owner's or a
  vendor's. Examples are a stateful server, a cluster of them, a message
  broker, a mail relay and a third-party API. Everything else that a process
  has is local and temporary: its image, its environment and its scratch disk.

### Delivery

- **Artifact.** Any output of a build run, such as an image, a browser bundle,
  a package or a rendered manifest. Every artifact has the version of its
  repository.
- **Image.** An OCI container image, which is the unit of packaging and
  deployment. An image does one thing. It is a server, a worker or the migrate
  step. The migrate step can also be a subcommand of the server image
  ([`010-ci.md`](010-ci.md), Principle 15;
  [`025-structured-data.md`](025-structured-data.md) SD3).
- **Build run.** One execution of a repository's CI on one commit. It produces
  every artifact that the repository ships, and it tests them together. The
  artifacts of one run have the same origin, and that fact asserts that they
  are compatible with one another ([`010-ci.md`](010-ci.md), Principle 7).
- **Version.** The version of the repository, stored in `.version` in SemVer
  form. A release pull request changes the version and nothing else
  ([`010-ci.md`](010-ci.md), Principle 15).
- **Release.** The published, versioned artifacts of one build run. They have
  the repository's version as their tag, and they are ready to deploy
  ([`010-ci.md`](010-ci.md)).
- **Deployment.** The action of running a release's artifacts in one
  environment. The migrate step runs first, then the servers and workers start.
  *Deployment* is also the name of the trigger that this action creates.
- **Rollback.** The deployment of the release that an environment ran
  immediately before the current one, with the configuration that ran with it.
  It reverses no data ([`029-rollback.md`](029-rollback.md) RK1).
- **Environment.** A place where a release is deployed, such as development,
  staging or production. Environments differ only in their configuration
  ([factor X](https://12factor.net/dev-prod-parity)).
- **Configuration.** The values that a process reads from its environment when
  it starts ([factor III](https://12factor.net/config);
  [`030-service.md`](030-service.md) SC3). The *configuration surface* of a
  process is the set of values that it reads.
- **Secret.** A configuration value that must not be disclosed. Its disclosure
  gives access, or lets somebody forge something that a service trusts.
  Examples are a credential, a signing key, an encryption key and a webhook
  secret. [`032-secrets.md`](032-secrets.md) states how a secret is delivered,
  declared, named, redacted and rotated.
- **Credential.** A secret that gives a process access to a backing service
  ([`032-secrets.md`](032-secrets.md) SE6). Every credential is a secret, but
  not every secret is a credential.
- **Runner.** The component that starts a one-shot worker. It does so when a
  schedule is due, at a deployment step, or when an operator requests it. The
  platform states what a runner must do and does not build one, because every
  suitable runtime already includes one.

### Work

- **Job.** The definition of a task that ends. A job has a name, an input, a
  key, a declared class and an outcome. A job is never a process, and it is
  packaged only as part of a worker. [`057-jobs.md`](057-jobs.md) states the
  rules for jobs.
- **Run.** One execution of a job by a worker. A run has an id, a trigger, a
  key and an outcome, and the service's database records all four.
- **Trigger.** The cause of a run. There are four: a **message** that arrives,
  a **tick** of a schedule, a **deployment** step, and an **operator**.
  Messages arrive as a stream, and a pool processes them. Each of the other
  triggers starts a one-shot.
- **Event.** A fact that a service reports about one entity, stated in the past
  tense.
- **Message.** An event in its envelope, with an identity, sent over a
  transport. It is a CloudEvent under the profile in
  [`055-messaging.md`](055-messaging.md) AM1. *Event* names the fact, and
  *message* names the form in which it is sent.
- **Transport.** The mechanism that delivers messages. Examples are a broker, a
  cloud queue, a stream, a table in the service's own database and an HTTP
  push. The transport is not part of the contract
  ([`055-messaging.md`](055-messaging.md) AM2).
- **Queue.** The place on a transport where messages wait for a pool. It
  delivers each message at least once. A queue belongs to one service.
- **Outbox.** A table in a service's database that holds messages to send. The
  service writes a message in the same transaction as the change that caused it
  ([`055-messaging.md`](055-messaging.md) AM4).
- **Inbox.** A table in which a consumer records the `(source, id)` of each
  message that it has processed. It writes the row in the same transaction as
  the effect ([`055-messaging.md`](055-messaging.md) AM3).
- **Schedule.** A cron expression with five fields, in UTC. It is declared
  beside a job in the repository and is given to the runner at deployment.
- **Tick.** One scheduled time of a schedule. The job's name and that time
  identify it. If a scheduler starts a job twice for one tick, the two runs are
  the same piece of work.
- **Operator.** A person who is permitted to run a job manually, deploy a
  release, or intervene in a running system.
- **Migration.** One ordered `.sql` file that moves a database's schema
  forward. Running it again gives the same result
  ([`025-structured-data.md`](025-structured-data.md) SD2).
- **Migrate step.** The job that a deployment starts to apply the pending
  migrations ([`025-structured-data.md`](025-structured-data.md) SD3).
- **Backfill.** A job that fills in data after an *expand* migration, which is
  one that adds new structure. A backfill never runs inside a migration.
- **Notification.** A message about an event, sent through a channel to a
  person who has an identity record
  ([`058-notifications.md`](058-notifications.md)). An alert to an operator is
  not a notification.
- **Flag.** A named value with a type, which a process requests when it makes a
  decision. The answer can differ by environment, tenant or user, without a new
  release ([`038-feature-flags.md`](038-feature-flags.md)).

### Data

- **System of record.** The store whose rows are the authority for an entity.
  It is the relational store
  ([`027-json-document-storage.md`](027-json-document-storage.md) DS1). Any
  other store that holds a copy of the entity is *derived* from it, and a job
  can rebuild that copy. A store that cannot be rebuilt is *primary*, and it is
  treated as a database in every way.
- **Object.** A sequence of bytes stored under a key in an object store.
  Exactly one row, in one service's database, owns the object and holds its
  reference. The object store is a stateful server, attached as a backing
  service ([`026-blob-storage.md`](026-blob-storage.md)).
- **Document.** A JSON document: a record that a JSON document store reads and
  writes as a whole, under one id. It contains its own `schema_version`
  ([`027-json-document-storage.md`](027-json-document-storage.md)). The word
  never means a file. A PDF or a spreadsheet is an object.
- **Backup.** A copy of the state of a stateful server, made by the engine's
  own mechanism. It is stored where a failure of the original cannot affect it,
  and a test restore proves that it works
  ([`028-backup-and-recovery.md`](028-backup-and-recovery.md)). A replica is
  not a backup.
- **Erasure ledger.** A record of what each erasure removed, transformed,
  reduced or redacted. It has an entry for each person and each request
  ([`028-backup-and-recovery.md`](028-backup-and-recovery.md) BR6).
- **Subject.** A person about whom a service holds data. The service identifies
  the person by the application's own public user id
  ([`060-auth.md`](060-auth.md) AU3).
  [`082-data-subject-rights.md`](082-data-subject-rights.md) states the
  obligations of a service to a subject.

### Governance

- **Owner.** The team or organisation that is responsible for a product, a
  repository or a service.
- **Handover.** The point at which a repository changes owner ([the
  charter](../README.md)).
- **Standard.** A numbered document under `standards/` that states the rules
  for one subject and the reason for each rule.
- **Rule.** One binding statement of how software is built, with an id, a kind
  and an enforcement level. Most rules are numbered sections of a standard.
  [The charter](../README.md) and `AGENTS.md` also contain rules. The charter
  defines the kinds and the enforcement levels.
- **Contract.** The specification of a capability at its boundary. A standard
  states it, and files under `contracts/` make it testable (PC3). One standard
  can state several contracts.
- **Conformance test cases.** The input and the expected result of each case,
  stored as data files that any language can read (PC3). Some file and tool
  names use the word *corpus* for a set of these cases.
- **Gate.** A required CI check. When it fails, the change cannot merge. A
  conformance checker, a test, a linter or a build can be a gate.
- **Conformance checker.** A program that reads a repository and reports each
  violation that it finds. A shared CI job runs it.
- **Shared CI job.** A reusable GitHub Actions workflow in this repository that
  performs one task. Other repositories call it ([`010-ci.md`](010-ci.md)).
- **Finding.** One violation that a conformance checker or a scan reports, at a
  boundary that it can see. It has a name and belongs to a rule. A finding
  fails a gate, and an audit only prints it. An *acceptance* is the exception:
  a finding that a repository tolerates, for a recorded reason and until a
  stated date ([`085-security-baseline.md`](085-security-baseline.md) SB2).
- **Enforcement table.** The document that lists every rule, what enforces it,
  and its enforcement level ([`999-enforcement.md`](999-enforcement.md)).
- **Acceptable solutions list.** A document under `solutions/` that names the
  solutions known to satisfy one standard.
- **Capability.** In this document, one of the functions in the roster below.
  Every product needs it, and it does not depend on any product's domain. The
  platform therefore decides it once.

## The Capability Roster

The table lists every capability that the standards cover or have decided to
cover. **A capability that is not in the table is one that was considered and
declined.** A row can have no document. The standard is then not yet written.
If nobody has considered a capability, its absence is a defect in this
document.

| Capability | The standard takes the form of | Document |
|---|---|---|
| Authentication | OIDC profile | [`060-auth.md`](060-auth.md) |
| Authorization | Interface specification: model, operations, conformance test cases | [`070-rbac.md`](070-rbac.md) |
| Identity provisioning | SCIM or admin API profile | [`060-auth.md`](060-auth.md) AU4 |
| Session lifecycle | Internal contract | [`060-auth.md`](060-auth.md) AU5, AU8 |
| Configuration | [Factor III](https://12factor.net/config) profile | [`030-service.md`](030-service.md) SC3 |
| Secrets | [Factor III](https://12factor.net/config) profile for delivery; internal contract for the declaration | [`032-secrets.md`](032-secrets.md) |
| Logging | [Factor XI](https://12factor.net/logs) profile | [`030-service.md`](030-service.md) SC2 |
| Health & readiness | Internal contract: two endpoints | [`030-service.md`](030-service.md) SC1 |
| Service lifecycle | [Factor IX](https://12factor.net/disposability) profile | [`030-service.md`](030-service.md) SC4 |
| Runtime provenance | Internal contract | [`030-service.md`](030-service.md) SC5 |
| Observability & context propagation | OTLP and W3C trace context profile | [`040-observability.md`](040-observability.md) |
| Service interfaces & HTTP APIs | HTTP, OpenAPI and RFC 9457 profile | [`050-http.md`](050-http.md) |
| Identifiers & primitives | RFC 9562, RFC 3339 and ISO 4217 profile | [`020-identifiers.md`](020-identifiers.md) |
| Structured data | SQL adopted whole; internal contract for migrations and isolation | [`025-structured-data.md`](025-structured-data.md) |
| JSON document storage | JSON Schema 2020-12 profile; internal contract for admission | [`027-json-document-storage.md`](027-json-document-storage.md) |
| Backup and recovery | Internal contract: a recovery declaration | [`028-backup-and-recovery.md`](028-backup-and-recovery.md) |
| Rollback | [Factor V](https://12factor.net/build-release-run) profile | [`029-rollback.md`](029-rollback.md) |
| Async messaging | CloudEvents 1.0 profile | [`055-messaging.md`](055-messaging.md) |
| Jobs | Interface specification | [`057-jobs.md`](057-jobs.md) |
| Workers | [Factor XII](https://12factor.net/admin-processes) profile | [`035-workers.md`](035-workers.md) |
| Audit events | Internal contract; OCSF at the export boundary | [`080-audit.md`](080-audit.md) |
| Security baseline | Internal contract | [`085-security-baseline.md`](085-security-baseline.md) |
| Feature flags | OpenFeature profile | [`038-feature-flags.md`](038-feature-flags.md) |
| Notifications | Internal contract | [`058-notifications.md`](058-notifications.md) |
| Blob storage | S3 API profile | [`026-blob-storage.md`](026-blob-storage.md) |
| Data subject rights | Internal contract | [`082-data-subject-rights.md`](082-data-subject-rights.md) |
| What a browser may hold | Internal contract | [`090-web-client.md`](090-web-client.md) WC1 |
| Client configuration | [Factor III](https://12factor.net/config) profile | [`090-web-client.md`](090-web-client.md) WC2 |
| API client contract | Internal contract | [`090-web-client.md`](090-web-client.md) WC3 |
| Presentation, formatting & i18n | `Intl` profile | [`090-web-client.md`](090-web-client.md) WC4 |
| Frontend observability | Internal contract | [`090-web-client.md`](090-web-client.md) WC5 |
| Web estate and the front door | Internal contract | [`091-web-estate.md`](091-web-estate.md) |
| MCP endpoints | MCP Streamable HTTP and RFC 9728 profile | [`065-mcp.md`](065-mcp.md) |
| Tenant hostnames | Internal contract | [`092-tenant-hostnames.md`](092-tenant-hostnames.md) |
| Billing | Internal contract | [`075-billing.md`](075-billing.md) |
