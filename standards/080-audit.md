# Audit Events: Who Did What, When, to What

## Why This Exists

A customer can ask who changed a record and when. A product can answer only if
it kept that information. Without a definition of an audit event, each product
records something different. The customer bears the cost of a wrong answer,
because an audit record has value only when it is accurate.

This standard defines an *audit event*. It specifies the fields of an event,
the actions that must produce one, how events are stored, and how long they are
kept.

**OCSF is the export format, and AE2 defines the record.** The [Open
Cybersecurity Schema Framework](https://github.com/ocsf/ocsf-schema) is a
common format for security data. Its list of event classes is closed. The list
has no class for `invoice.void`. Recording that event as API Activity discards
the meaning that the product's own history screen needs.

The field names in AE2 therefore match the names in OCSF where an equivalent
exists (`actor`, `time`, `status`, `metadata`). A product that sends events to
a security monitoring system (SIEM) converts them at that boundary. When audit
events travel on a message bus, CloudEvents is the envelope and the AE2 event
is the payload.

## The Rules

### AE1. An Audit Event Is Data, Not a Log Line

Kind: **requirement**

An audit event and a log line look similar, but they are different things with
different readers:

| | Log line (SC2) | Audit event |
|---|---|---|
| Reader | An engineer, during an incident | An administrator, an auditor, a customer |
| Question | Why does this not work? | Who did this, and when? |
| Completeness | Best effort. Sampling and filtering by level are permitted. | Complete. An incomplete record is not evidence. |
| Lifetime | Days to weeks | The product's retention period (AE7) |
| Queried by | A person with a log search tool | **The application itself**, on a history screen |
| Owner | The execution environment | The application |

**Audit events are written to the application's own storage.** That storage is
durable, it can be queried, and it is separated by tenant. An audit event
resembles telemetry, but it is business data. The application itself queries it
in cases such as these:

- A panel in the product shows the history of one record.
- An administrator reviews who has access.
- A customer asks to see everything from the last year.

Data that the application queries is stored in the application's own datastore.

An implementation **is permitted to** emit the event to the log stream as well,
which is often convenient. But **the log stream is never the system of
record**, which is the store whose rows are the authority. A product that
writes audit events only to stdout depends on the platform's log pipeline for
the whole retention period. It then relies on three conditions that it cannot
guarantee:

- No part of the pipeline samples the events.
- The pipeline's retention is set correctly, and it stays set.
- A line that is ten months old can still be queried by tenant during a support
  call.

Two of these conditions are completely outside the application's control.

*On [factor XI](https://12factor.net/logs)*: this factor states that an
application must not route or store **its log stream**.
[`030-service.md`](030-service.md) SC2 adopts the whole factor. An audit event
is not a log line. It is application data, and its store is an attached
resource in the sense of [factor IV](https://12factor.net/backing-services).
Configuration names that store, and each deployment can use a different one.
The same is true of every other table that the product owns.

### AE2. One Event Shape, and Actor Is Not Target

Kind: **convention**

Every audit event is the same object, whatever produced it:

| Field | Meaning |
|---|---|
| `schema_version` | The version of the event's shape, as PC6 requires. |
| `event_id` | The event's own public id (UUIDv7, IP2). A support ticket quotes it. It also makes it possible to detect an event that is delivered twice. |
| `occurred_at` | When the action happened, read from a clock, in RFC 3339 UTC as IP4 requires. It is **not** the time when the row was written. The two times differ when work is queued or retried, and that difference is useful information. |
| `action` | What was done, as AE3 defines. |
| `outcome` | `success` or `failure`. A refused action is also audited, and its row is usually the more interesting one. |
| `actor` | **Who did it.** |
| `target` | **What it was done to.** |
| `tenant_id` | The tenant in which the action happened, as OC2 defines. |
| `trace_id`, `request_id`, `span_id` | The request that produced the event, as OC2 and OC4 define. An audit row can then be joined to the logs of its own request. |
| `changes` | Optional. What the action altered, with the value of each field before and after. |
| `reason` | Optional free text. It is the justification that an administrator typed, or the reason for the decision under RBAC's RB8 when the action was refused. |
| `decision` | Optional. The permission under which the action was decided, and the capacity that satisfied it, as RB6 and RB8 define. |

**`actor` and `target` are separate objects, and neither is optional.** An
audit table that combines them in one `user_id` records that access was
granted. It cannot state who granted it. Each object contains three things:

- A `type`.
- The application's own **public id**, and never an internal key (IP1).
- A `display` string, which is stored when the event is written (AE4).

```
actor:  { type: "user",     id: "01923e8a-…", display: "Dana Okoye <dana@…>",
          ip: "…", user_agent: "…", impersonator: { … } }
target: { type: "user",     id: "01923f10-…", display: "Sam Reyes <sam@…>" }
action: "user.grant_role"
```

That row answers the question *who gave Sam that role*.

`actor.type` is one of `user`, `service`, `system` or `anonymous`. The value
`system` means a scheduled job or a maintenance job that no person started.
**`anonymous` means that the application has no local record to refer to.** It
can appear as the actor and as the target, for different reasons.

An actor is `anonymous` in only two cases. The first is an authentication that
was refused. The second is AU6's subject, who is authenticated but unknown to
the application. These are the only two actions for which no identified actor
can exist. An anonymous actor on any other action means that the implementation
did not identify the actor and wrote a placeholder. The schema therefore
accepts it only on those two actions.

A target is `anonymous` when a failed login names an account that does not
exist. The identifier that the person tried is then stored as `display`, and
nothing else is stored. When the account *does* exist, the target is that user,
with the user's real public id. That row is more useful, because somebody
eventually asks how many attempts failed for each account.

Some support and administration features let one person act as another person,
which is called *impersonation*. `actor.impersonator` is required, and is
present, on every action of that kind. The action is recorded under the
impersonated user, because that is what happened. The impersonator is recorded
too, because that person is accountable. If the audit rows do not separate the
two, nobody can be held accountable for what was done through the feature.

**`decision` states the capacity in which an action was done.** It contains the
permission and the grant that satisfied it. It also contains the scope that the
check asked about. When RB11 decided the action, it contains the object and the
condition too. When the action was refused, it contains the denial instead of
the grant. RB6 states that an action names the capacity in which it was done,
and this member is where that name can be queried.

### AE3. The Action Names the Permission That Authorized It

Kind: **convention**

An audit trail that uses its own names for actions needs a mapping from each
name to a permission, and somebody has to maintain it. `action` is therefore
`resource.verb`, which is exactly the format of an RBAC permission:
`^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$`. [`070-rbac.md`](070-rbac.md) RB2 fixes
the same pattern.

**When a permission authorized an action, the `action` string *is* that
permission.** It contains the same bytes. It is neither a paraphrase of the
permission nor a form of it in the past tense. An imperative verb is slightly
unusual in a record of the past, but the rule has two benefits that justify it:

- *"Show me everything anyone did under `invoice.void` last quarter"* is one
  query on one column. Nobody has to maintain a mapping table between two
  vocabularies for the same concept.
- **A tool can check the minimum list of AE5.** A checker can list the
  permissions that a product declares and select the destructive ones. It can
  then assert that an audit event exists for each one. This is possible only
  while permissions and actions use one vocabulary.

Some actions must be audited but have no permission, because they happen before
authorization or outside it. Their names come from a small reserved namespace
that this standard owns, so that every product spells them in the same way:

| Reserved action | When it is emitted |
|---|---|
| `auth.login` | A session was established. |
| `auth.login_failed` | Somebody tried to authenticate and was refused. `actor.type` is `anonymous`, and the `target` is the account that the person tried to use. |
| `auth.logout` | The user ended the session. |
| `auth.session_revoked` | Something other than the user ended the session: a back-channel logout, an administrator, or an expiry. |
| `auth.access_denied` | An authenticated subject was refused, and no permission was involved. The cases are the unknown subject of [`060-auth.md`](060-auth.md) AU6, a host that the session does not belong to, and a session with no grant. |
| `auth.grant_activated` | A session was bound to a grant, or it changed the grant in which it acts. The event contains the grant that was activated, and the previous grant when one existed. |

**`auth.grant_activated` is one action for both cases.** No second action
exists for the change. A session acts in one grant
([`070-rbac.md`](070-rbac.md) RB5). To bind the session to a first grant and to
bind it to another one are the same action on the same record. The fields of
the event state which one happened. The previous grant is present on a change
and absent on the first binding. With two actions, the question *when did this
person's capacity change* would need a query that combines both.

A product does not add names to this namespace, because `auth.*` belongs to
this standard. Everything else that a product audits is one of the product's
own declared permissions.

**When a permission guard refuses a request, the refusal is recorded under that
permission.** The outcome is `failure`. `reason` and `decision.denial` contain
the denial of RB8. `auth.access_denied` is never used for such a refusal. One
query for a permission then returns both what was done under it and what was
refused.

The *route guard* is the code that checks the permission of a route
([`070-rbac.md`](070-rbac.md) RB11). **It records one event for each request
that it refuses**, before it answers. Two refusals produce no event:

- A route that names no permission supplies no action under which the refusal
  can be recorded.
- A request with no authenticated actor supplies nobody under whom it can be
  recorded.

When the guard cannot record the event, the refusal becomes a `500` (AE8).

A product's refusal hook is code of its own that runs when the guard refuses.
It can change the answer, and never the event.
[`guard.json`](../contracts/rbac/guard.json) states the event for each case.

### AE4. An Audit Event Is Self-Contained, Immutable, and Outlives Its Subject

Kind: **requirement**

An audit row is read years after it is written. By that time, the user has been
deleted, the record has a new name, the role has a new definition, and the
tenant has left. **A row that is readable only through a join to live tables is
not an audit trail.** It is a report that stops working.

The following rules prevent that:

- **The readable identity is copied into the event when it is written.**
  `actor.display` and `target.display` contain the values *as they were at that
  time*. They are not foreign keys that are resolved when somebody reads the
  row. Both are stored with the public id, and never instead of it. The id is
  the durable identity, and the display text makes the row readable.
- **Events are append-only.** An event is never changed with `UPDATE`, removed
  with `DELETE` or corrected in place. After a mistaken event, the product
  records another event. An accountant corrects a ledger in the same way, with
  a reversing entry. Retention (AE7) is the only removal, and redaction (AE11)
  is the only change.
- **Removing a person changes nothing in that person's history.** The events
  remain true. A person who leaves, or whose account is deleted, still did what
  the events state. This is why the display text is stored when the event is
  written. The trail stays readable after the person has left. A building keeps
  its record of who entered when an employee leaves, for the same reason.
- **Deleting the target never deletes its events.** The history of a deleted
  invoice is the part that people need most. A foreign key to the audit table
  with a cascading delete would remove it, and nothing would report the loss.
  The audit store holds public ids precisely so that no foreign-key constraint
  can affect it.
- **`changes` records values, and not references.** Each entry contains the
  values before and after, in the format of the identifiers contract. The row
  therefore still states what changed, even after the code that produced it has
  been rewritten twice.

`changes` never contains a secret, a credential, or a raw authentication
factor. A changed password is audited as *the password changed*, with no value
before or after. The same applies to tokens, keys and recovery codes.
[`030-service.md`](030-service.md) SC2 limits what a log line is permitted to
contain. This paragraph applies that rule to the store that keeps data for the
longest time.

### AE5. The Floor: What Must Emit an Event

Kind: **requirement**

An action must be audited when a person could later have a reasonable need to
know that it happened. That is a judgment. This standard therefore also states
a *floor*, which is a fixed minimum list that needs no judgment:

1. **Authentication and the life of a session**: every reserved action in AE3.
2. **Changes of authorization**: `grant` and `revoke`, which
   [`070-rbac.md`](070-rbac.md) RB7 already defines as audited events. The
   floor also includes a change to a role's permission set, and a role that is
   created, renamed or deleted.
3. **The life of an identity**: the five operations of
   [`060-auth.md`](060-auth.md) AU4. A person is invited. Access to the
   application is granted. That access is revoked. The local record is removed.
   The login email address is changed.
4. **Destructive and irreversible writes**: delete, void, cancel, refund,
   publish, and anything that a user cannot undo from the interface.
5. **Changes to the security configuration**: the lifetime of sessions, the
   allowed origins, the configuration of a provider, and anything that changes
   who can get access.
6. **The export of personal data in bulk.** This is a read, but it is the read
   that people ask about.

**Other reads are not audited.** If a product audited every `GET`, the audit
store would become a log store. It would be expensive and impossible to query,
and the six categories above would be hidden in it. A regulation can require a
product to audit the reads of one specific dataset. The product then states
which dataset, and why, in its own **Conventions**. It audits that dataset and
not everything.

A reviewer asks this question about a change, in these words: **this route
destroys something; where is the audit event?**

### AE6. Append-Only Discipline Is Required; Hash Chaining Is Not

Kind: **requirement**

**This standard requires append-only storage, and it does not require
tamper-evidence.** *Tamper-evidence* means that a later change to a row can be
detected.

Append-only storage means that events are added and never changed or deleted.
The application's database grant on the audit table contains `INSERT` and
`SELECT`. It does not contain `UPDATE` or `DELETE`, where the database engine
can separate them. The code also has no path that updates or deletes. Retention
(AE7) deletes events under the schema owner's credential and by policy. The
code that handles requests never has that ability.

**The application role has one name and one origin.** This is the database role
under which the application runs. Its name is the product's name in snake case
followed by `_app`. A migration creates the role and grants it every table, so
a database that is built only from migrations also has it. The deployment sets
the role's password from the secret that is named for the product,
`<PRODUCT>_DB_APP_PASSWORD`. The schema owner runs the migrations, and the
application role never does.

In *hash chaining*, each row contains a hash of the row before it. It appears
to be the obvious answer, but it is **not required**. A chain makes a change
*evident* only when the person who made the change cannot calculate the chain
again. Suppose that the chain is in the same database as the rows, and that the
application holds credentials for both. An attacker with those credentials
rewrites the row and the chain together, and the verification passes.

In that configuration, a chain detects only accidental changes. It also has a
cost. Each new row needs the hash of the last one, so every writer has to wait
for the writer before it. That reduces throughput for a protection that the
product does not receive.

Tamper-evidence is useful only when the verifier is in a place that the writer
cannot reach. When a product has a **stated** obligation to supply it, the
answer is one of these:

- **Export the events to an external append-only store.** The store has one of
  two forms. It is object storage with an object lock, which prevents changes,
  or a SIEM in which the application cannot change earlier events. OCSF applies
  at that boundary.
- **Sign the events with a key that the application cannot use to sign the
  history again.**

Either answer can be *combined* with a hash chain. The chain is then worth
having, because the writer cannot reach its *anchor*. The anchor is the
exported copy or the signature that proves the chain. A product that does this
states it in its **Conventions**, and names which of the two answers it chose.
A chain with no external anchor only appears to protect the trail. The
product's effort is better spent on AE8.

**The identifier migration is a one-time exception.** A product can hold events
whose ids have a form that [`020-identifiers.md`](020-identifiers.md) no longer
permits. The product rewrites the identifier values in `audit_events` in one
migration, which runs as the schema owner. The rewrite maps each old value to
exactly one new public id, and each new id to one old value.

Every other member of every row has exactly the same bytes afterwards. The
migration verifies this with row counts and with a checksum of the members that
it did not change. The application role still has only `INSERT` and `SELECT`.
The product records the migration in its operations notes. The exception covers
this migration only, and AE4 governs every later change.

### AE7. The Product Sets Its Retention Period, and One Operation Applies It

Kind: **convention**; the period: **trade-off**

**Audit events belong to a tenant, like any other tenant data.** The
[structured-data standard](025-structured-data.md) states the isolation rules,
and the same rules apply here. A query that can read another tenant's audit
rows is the same defect as a query that can read its invoices. The disclosure
is worse, because audit rows show who does what inside that organisation.

**The product chooses the retention period and sets it in code.** It passes the
period to the *audit module*. This is the platform module for audit events. A
*platform module* is a package that the platform publishes to implement a
contract in one programming language (PC5). The audit module applies the value
that it receives. When the product passes none, the module's default is 400
days.

The product states its period, and the reason for it, in its **Conventions**.
No environment variable sets the period. If a deployment could change the
period, a deployment could also empty the trail.

**The period depends on who can require an answer from the trail.** When nobody
has stated a number, use the default.

| Period | Use it when | What it costs |
|---|---|---|
| **400 days**, the default | No law, contract or certification states a number. The period covers a full year and one more month in which to ask. A yearly review and a request to see the last year therefore both find their rows. | A question about the year before last has no answer. |
| **Longer** | A law, a customer contract or a certification states a longer period. A second case is a trail that is evidence, for example of a payment or an approval, when the law lets a dispute about it start more than 400 days later. | Personal data is kept longer, and an erasure request does not remove it ([`082-data-subject-rights.md`](082-data-subject-rights.md) DR5). A breach exposes more of it. |
| **Shorter** | A law or a customer contract sets a maximum below 400 days. | A review that takes place less often than the period finds that rows are missing. |

**A longer period takes its number from the law, contract or certification that
sets it.** When several apply, the longest one decides. "To be safe" states no
number and is not a reason.

**The size of the trail is not a reason for a shorter period.** First examine
what the trail records. AE5 excludes reads, and reads are what make a trail
large.

**A maximum also includes the backups.** An event that is deleted from the
table stays in a backup until the backup expires. The *erasure horizon* is the
longest time for which the data of an erased subject is permitted to remain in
any copy ([`028-backup-and-recovery.md`](028-backup-and-recovery.md) BR5). The
retention period and the service's erasure horizon together must therefore stay
under the maximum.

**One period covers the whole trail.** The operation takes one number, for
every tenant and for every action. When the contract of a single customer
requires seven years, the period is seven years for all of them. The product
considers that before it signs.

**Sometimes one obligation's minimum is above another obligation's maximum.**
No period then satisfies both. Legal counsel resolves the conflict before the
product is released. The product does not choose which obligation to break.

**No trail is kept forever.** The audit store is declared `retain` under 082
DR5, which refuses a basis that has no expiry.

**An obligation that is expected sets the period now.** A product that plans to
be certified next year uses the longer period today. A period can be shortened
on any day. To lengthen it later does not restore anything that was already
deleted.

**Retention is one operation with one name.** `audit-retain` is a subcommand of
the product image's own entry point, and the audit module implements it. It
deletes the events that are older than the period, and nothing else. It
connects with the schema owner's credential, which it reads from
`DATABASE_URL`, because the application role has no `DELETE` (AE6).

**The product supplies the connection and the period.** The module does not
open a connection of its own. The product therefore opens one from
`DATABASE_URL` and passes it to the module with the period. A product writes no
other code for retention.

**The deployment runs the operation daily, as `audit-retain --daily`.** The
module's command runs once, and then it waits. It waits one day after a success
or one hour after a failure, and it runs again. A product never schedules its
own retention. Every product's trail is therefore maintained in the same way. A
product that does not have the subcommand fails visibly in its own deployment.

### AE8. The Event Is Written With the Change, or the Failure Is Visible

Kind: **requirement**

An audit trail is valuable because of one conclusion: *nothing happened,
because no event exists*. That conclusion is correct only when a change cannot
be committed without its event.

**When the change and the audit event are in the same datastore, they share a
transaction.** Either both are committed or neither is. The cost is low, and
every permitted database engine supports it. The audit trail is then a
guaranteed part of the write, and not a separate step that can fail alone.

Sometimes a shared transaction is truly impossible, because the change is in an
external system or the audit store is separate infrastructure. The fallback is
then fixed:

- The event is written **after** the change succeeds, and never before it. The
  record then cannot claim something that did not happen.
- A failed audit write is logged at `error`, with the **complete event payload
  in the log line**, as [`030-service.md`](030-service.md) SC2 requires. The
  record then exists in a place from which a person can recover it.
- The outcome of the operation states what happened. An operation must never
  hide the audit failure and return `200`. That response creates exactly the
  gap that the conclusion above assumes cannot exist.

**The code always waits for the result of an audit write and checks it.** Three
mistakes break this rule. A promise is not awaited, an error return is not
checked, or nobody confirms that a queue accepted the event. Each one leaves
gaps in the trail that nothing reports. A trail with unreported gaps is worse
than no trail, because people trust it.

### AE9. An Audit Event Is Produced by the Service, and a Client Produces None

Kind: **requirement**

A browser or a native client never writes an audit event. It has no clock that
the service trusts, it cannot prove who the actor is, and it has no transaction
to share. The service records the action at the moment when it performs it,
with the actor that it authenticated.

A client error report ([`090-web-client.md`](090-web-client.md) WC5) is
telemetry with a closed shape, and it is not an audit event. No route accepts
an audit event from a caller. A history screen shows what a service route reads
from the audit store, under a declared permission.

### AE10. `actor.ip` Is the Socket Peer Unless a Declared Proxy Forwarded It

Kind: **requirement**

The *socket peer* is the address from which the network connection arrived. A
proxy can add a forwarding header that states the original address. However,
any caller can write that header too, unless a trusted proxy wrote it. The
service reads such a header only when the connection comes from a proxy that
the product declared. In every other case, `actor.ip` is the address from which
the connection arrived.

The declaration names the header and the addresses of the proxies. It is in
configuration, and never in code. The same rule governs the key of the limiter
for client errors under WC5.

**The declaration is one variable, `TRUSTED_PROXY`.** Its value is the name of
the header, a space, and then CIDR prefixes separated by commas. A *CIDR
prefix* is a range of network addresses. For example, the value can be
`X-Real-IP 172.16.0.0/12`. The header is `X-Real-IP`. The *edge*, which is the
proxy that receives requests from outside, overwrites it with the client's
address on every request. A product reads no other variable for this purpose,
and the audit module parses the value.

### AE11. Redaction Is a Rare Exception a Product Builds in Code

Kind: **trade-off**

**By default, no event is ever changed (AE4).** *Redaction* is the one
exception. It removes the information that identifies one named person from the
events that name that person, and it keeps the events. A product turns
redaction on only by a code change that calls the audit module. Configuration
or a document never turns it on.

Redaction has a narrow scope:

- **It applies to the target, and never to the actor.** A person who acted in a
  role stays named. Examples are an employee, an administrator and an operator.
  The trail exists to keep that person accountable.
- **It removes specific values.** They are the target's `display` and the
  personal values inside `changes`. The ids, the action, the outcome and the
  time remain.
- **It applies in two cases.** In the first, a person was acted on and was
  never a user. A candidate and a sales lead are examples. In the second, a
  legal regime or a customer contract names redaction. The product states which
  case applies in its **Conventions**.
- **It runs as the module's redaction operation.** The operation uses the
  schema owner's credential and runs outside the request path. It sets
  `erased_at` and `erased_subjects`, and it records an event of its own.

A product with neither case does not build redaction. Most products never need
it, because the trail exists to record who did what. Data that is kept for
accountability and for legal claims is commonly exempt from erasure requests.
When a legal regime states otherwise, the product confirms it with legal
counsel first.

## The Artifacts

As PC3 requires, these files are under
[`contracts/audit/`](../contracts/audit/):

- **`event.schema.json`** defines the AE2 event in JSON Schema 2020-12. It
  contains the action pattern of AE3, the reserved `auth.*` set, the `decision`
  block, and the conditional rules of AE2.
- **`corpus.json`** contains the conformance test cases. The `validity` cases
  test whole events, the `floor` cases test each category of AE5, and the
  `redaction` cases test the exception of AE11.
- **`table.postgres.sql`, `table.mysql.sql` and `table.sqlite.sql`** define the
  table that every product applies. It has one column for each member of AE2,
  and the grant block of AE6 where the engine has roles. A product's migration
  contains the file without any change.

## Decisions

- **Recording a guard's refusal under `auth.access_denied`.** One reserved
  action for every refusal was considered and rejected. A query for
  `invoice.void` would then not find a refusal of `invoice.void`. The names of
  permissions and the names of actions would differ on the rows that matter
  most.
- **Stating the capacity as text in `reason`.** This alternative was rejected.
  A query has to be able to ask for a capacity, and free text cannot be used as
  a key. Three implementations would spell it in three ways.
- **An event that a client sends in a signed request.** This alternative was
  rejected. Only the service has a clock that it trusts, a verified actor and a
  transaction to share.
- **Trusting a forwarding header without a condition.** This alternative was
  rejected. The caller could then choose the address in the record, and also
  the key of the limiter.
- **One JSON column for each event, instead of a defined table.** This
  alternative was rejected. Each product would then write its own queries for
  retention, for redaction, and for the indexes on action, actor, target and
  tenant.
- **Redacting on every erasure request.** This alternative was rejected. It
  changes the record of who did what each time a person leaves. The trail
  exists to keep that record, and the record is commonly exempt from erasure.
- **A minimum and a maximum retention period that the module enforces.** This
  alternative was rejected. The period is the product's policy, and the module
  applies the value that it receives.
- **The retention period in an environment variable.** This alternative was
  rejected. One edit in a deployment could then empty the trail. A policy
  belongs in reviewed code.
- **A product's own retention command or schedule.** This alternative was
  rejected. Each product would then maintain the same table in its own way, and
  each way would fail differently.
