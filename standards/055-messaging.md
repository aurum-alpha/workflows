# Async messaging: the envelope, delivery, and webhooks

## Why this exists

Some work does not belong inside a request. A cleanup runs after the response
is sent, or another service needs to know that an event occurred. A payment
provider can also send a *webhook*, which is an HTTP request that one system
sends to another to report an event.

The simplest way to connect two services is a direct call. The calling service
then works only when the service that it calls is available. A message removes
that dependency, because the receiver processes the message when it is ready.
This standard specifies what a message is, what identifies it, how many times a
receiver can see it, and what the sender must do.

**CloudEvents 1.0 is adopted as the envelope (AM1).** An *envelope* is the set
of standard fields around the content of a message. The specification requires
the combination of `source` and `id` to be unique, so a receiver can use it to
detect a duplicate. The distributed tracing extension carries `traceparent`, as
[`040-observability.md`](040-observability.md) OC1 requires. The HTTP binding
supports webhooks. CloudEvents does not cover delivery, so this document
defines it.

**Standard Webhooks is adopted for signing webhooks (AM7).** It defines three
headers and an HMAC-SHA256 signature over the id, the timestamp and the body.
It also defines a replay window, which limits how long a signed message is
accepted. A signature format defined here would need a header that no receiver
recognises.

## The rules

### AM1. A message is a CloudEvent, under this profile

Kind: **convention**

Every message is a **CloudEvents 1.0 event in JSON structured format**:
between services, from a service to itself, to or from a third party. The
choices the specification leaves open are pinned as follows:

| Attribute | This profile pins |
|---|---|
| `specversion` | `1.0`. |
| `id` | A UUIDv7 per [`020-identifiers.md`](020-identifiers.md) IP2, minted by the producer. |
| `source` | A URI-reference naming the **producing service logically**, identical in every environment: `/invoicing`, never a hostname. Because `source + id` is the event's identity, a source that varies between staging and production would make one event two. |
| `type` | `<resource>.<event>`, lowercase `snake_case` segments, past tense: `invoice.voided`, `user.invited`. The producing service is not repeated in the type because `source` already names it. A type's meaning never changes; a different meaning is a different type (PC6). |
| `subject` | The public id of the entity the event is about, per IP1: `9Kd2mQ7xW3pLzR`, never an internal key. |
| `time` | When the occurrence happened, RFC 3339 UTC `Z` per IP4. Not when it was published. |
| `datacontenttype` | `application/json`. |
| `dataschema` | The URI of the JSON Schema `data` conforms to, carrying its version. This is how the payload evolves: additively under one URI, a breaking change under a new one, per PC6. |
| `traceparent`, `tracestate` | The distributed-tracing extension, carrying the trace of the request or job that produced the event, per OC1. `traceparent` is required. |
| `tenantid` | An extension attribute carrying the tenant public id where tenant context exists, per OC2. It is the same value that appears as `tenant_id` in the producer's log line. |
| `data` | The payload, `snake_case` keys per [`050-http.md`](050-http.md) HA8, primitives per the identifiers contract. |

On the naming of `tenantid`: CloudEvents' attribute grammar admits
lowercase letters and digits only, so the id vocabulary's `tenant_id`
cannot be an attribute name. Per PC2 the standard's own grammar is adopted
rather than fought, and the log-line field keeps its own name.

An audit event's `action` is the permission that authorized an act
([`080-audit.md`](080-audit.md) AE3, imperative: `invoice.void`). A
message's `type` is the occurrence that resulted (past: `invoice.voided`).
One is a record kept and the other a signal sent, and a service can emit
both from one transaction.

`data` carries what a consumer needs to act, and never a copy of the whole
aggregate. A consumer that needs more asks the producing service through
its interface. A payload that carries everything is a schema that changes
whenever anything does.

### AM2. The transport is not the contract

Kind: **trade-off**

**This document pins the message, and the product picks what carries it**.
The contract is the envelope and the semantics every rule below states. A
gate that checked the broker would be checking the implementation (PC4).

Four transports are admitted. Where the message goes decides first, and what
the consumer needs decides next.

| Transport | Use it when | Do not use it when | What it costs |
|---|---|---|---|
| **A table in the service's own database**, read with `SELECT … FOR UPDATE SKIP LOCKED` | A service queues work for itself. | Another service consumes the message. Or the queue's load slows the requests the same database serves. | Every message is several writes to the product's database. The consumer polls, so a message waits up to one interval. |
| **HTTP `POST`** | The message goes to another service, and the producer knows each receiver. Every message to a third party goes this way (AM7). | Many services want the same event, or the list of them changes often. Or a burst arrives faster than the receiver can record it. | The producer holds each receiver's address, its retries and its backlog. A receiver that is down fills the producer's outbox. |
| **A queue**: a broker or a cloud queue | Several services consume one event, and the producer does not need to know them. Or bursts have to wait somewhere that is neither service's database. | One service talks to itself, or to one receiver it knows. | One more system to run, secure and watch. |
| **A stream** | A consumer has to read past messages again: to build a new view, or to join late and start from the beginning. | Each message is work to do once. | All that a queue costs, and more to run. Each consumer keeps its own position, and the stream's retention is one more period to state. |

**Where none of these settles it, use the table inside a service and the HTTP
`POST` between services.** Neither adds a system to run. The choice is cheap
to change later, because the envelope and the handler stay as they are. Every
transport but the table needs the relay (AM4).

**A broker and a cloud queue fit the same case.** In a cloud, use that
cloud's queue, and the provider operates it. Use a broker where the product
runs on its own hosts, or in more than one place.

**Order is not a reason to choose a transport.** A consumer tolerates
reordering on all four (AM3).

**The choice is made for each destination.** A service can queue its own work
in a table and push to a third party over HTTP. A repository that uses a
queue or a stream says so in its **Conventions**. It names the need that the
table or the `POST` did not meet.

Three limits hold whatever is chosen:

- **A table used as a queue belongs to exactly one service**. Two services
  never share one. [`025-structured-data.md`](025-structured-data.md) SD13
  says a database is private to its service, and a shared queue table is a
  shared table with a different name.
- **A service that receives a `POST` records the message, answers `2xx`, and
  then does the work**. That is AM8's order, and it holds between our own
  services too. Work done before the answer makes the producer wait on it.
- **The transport is an attached resource** in the sense of
  [factor IV](https://12factor.net/backing-services): named by configuration,
  swappable per deploy, and never assumed to be in-process.

### AM3. Delivery is at-least-once, and the consumer is idempotent

Kind: **requirement**

**Every transport admitted here delivers a message at least once, and no
transport delivers it exactly once end to end**. A consumer that crashes
after acting and before acknowledging sees the message again. A broker
that loses an acknowledgement redelivers. A relay that retries after a
timeout publishes twice. Exactly-once is not a property a transport can
offer across the process boundary. A design that assumes it has a bug that
appears only under load.

So **the consumer is idempotent, and the standard says how**:

- **The deduplication key is `(source, id)`**, the identity CloudEvents
  already guarantees unique. A consumer records the keys it has processed
  and treats a repeat as already done.
- **The record is written in the same transaction as the effect**. The
  consumer's inbox, the table of processed keys, commits with the change
  the message caused, or neither commits. A key recorded before the effect
  is a message lost on the next crash. An effect committed before the key
  is a message applied twice on the next redelivery. This is
  [`025-structured-data.md`](025-structured-data.md) SD11's one-transaction
  rule with the message as the request.
- **The inbox is retained at least as long as the transport can
  redeliver**, and the retention is stated. A key forgotten before the
  last possible redelivery is a duplicate waiting to happen.
- **Where the effect can be made idempotent by construction, it is**.
  Examples: an upsert keyed on the subject, a state transition guarded by
  the current state, a balance computed rather than incremented. Each is
  safe to apply twice without an inbox at all, and the inbox becomes the
  backstop rather than the mechanism.

**The inbox deduplicates the delivery; the job's duplicate policy governs
the effect**. [`057-jobs.md`](057-jobs.md) JB2 gives every job one of three
policies and says what each promises on a repeat. A message can trigger a
job of any declared policy, and never a job that has not declared one.

**Ordering is not guaranteed, and a consumer does not depend on it.** Two
messages about different subjects arrive in any order. Two about the same
subject arrive in order only where the transport promises it for that key.
A consumer written to tolerate reordering keeps working when a transport
is swapped for one that does not promise. Tolerating reordering means a
version on the subject, or a check against current state. Where order genuinely matters, the producer
says so in the payload, with a sequence number or the prior state, rather
than on the wire.

### AM4. A message is produced in the transaction that caused it

Kind: **requirement**

**A producer never publishes a message its state change did not commit,
and never commits a state change whose message was not captured**. Both
failures are ordinary. Publish, then fail to commit, and a consumer acts
on something that never happened. Commit, then fail to publish, and the
change is invisible to everything downstream. No ordering of the two
operations avoids both, because they are two systems and either can fail
after the other succeeds.

**The outbox is how this is met**. The producer writes the event, as the
AM1 envelope, to an outbox table in its own database inside the same
transaction as the state change. That is
[`025-structured-data.md`](025-structured-data.md) SD11 again: one
transaction. A relay reads the outbox and publishes to the transport,
marking each row published. The relay is a per-event job, `outbox.relay`,
run by the service's pool worker ([`035-workers.md`](035-workers.md) WK1)
and never by the server.

The relay is itself a consumer of the outbox under AM3. That is why it can
publish a row twice, and why AM3's deduplication is what makes that
harmless. The inference *no message, therefore no change*
is only sound if the two cannot separate.

A transport that supports a transactional publish from the same database,
a queue table in the service's own database, satisfies this directly. The
outbox and the queue are the same row. Every other transport needs the
relay.

### AM5. Failure is bounded and visible

Kind: **requirement**

A message a consumer cannot process is not retried forever, is not dropped
silently, and does not stop the messages behind it.

- **Retries are bounded, with exponential backoff and jitter.** The
  attempt count and the schedule are configuration, stated per consumer. A
  transient failure (a dependency down, a lock timeout) is retried. A
  permanent one (a payload that fails its schema, a subject that does not
  exist) is not. The handler distinguishes the two in what it returns.
- **After the last attempt the message is dead-lettered**, with the
  envelope intact, the attempt count, and the last error. A dead letter is
  a fact for a person to look at; a message discarded after N failures is
  a fact nobody will.
- **Dead letters are replayable.** Replay is an operator-triggered job
  (`deadletter.replay`, [`057-jobs.md`](057-jobs.md)) that redelivers the
  same envelope, id and all. AM3 makes that safe, which is the second
  reason AM3 keys on the envelope's identity rather than on a delivery
  attempt's.
- **A poison message never blocks the queue**. A consumer that stops on
  the first message it cannot process has converted one bad payload into
  an outage for every message behind it. The bad one is dead-lettered and
  the next is taken.
- **Every failure is logged with the context block** of
  [`040-observability.md`](040-observability.md) OC4: the trace the
  envelope carried, continued, plus the event `id` and `type`. So a dead
  letter can be traced back to the request that produced it.

### AM6. Work outside a request is a consumer, in a worker

Kind: **requirement**

**A message triggers background work, and a consumer running in a worker
process performs it.** A timer inside the HTTP process does not. A timer
in the request-serving process runs once per replica, so three replicas do
the work three times or race to. It dies with the process on every deploy.
It has no retry, no dead letter, no deduplication, no record that it ran.
And the service standard's lifecycle rules cannot see it: `SIGTERM` drains
requests and not timers, readiness reports on the listener and not the
loop.

**The worker is its own image** ([`035-workers.md`](035-workers.md) WK2),
built in the same build run as the server, and the consumer here is the
pool. It links the consumer and not the listener, so the server *cannot*
consume and the worker *cannot* listen. That makes the timer ban structural
rather than remembered.

Provenance is the build run: [`010-ci.md`](010-ci.md) builds every image
once per run and tests them together. So a worker at one version never
consumes rows a server at another version migrated. Ownership is the
credential: a worker holding this service's database credential is this
service's worker. A worker with its own state is another service
([`025-structured-data.md`](025-structured-data.md) SD13).

On `SIGTERM` a worker stops taking messages, finishes what it holds within
the stated timeout, and exits ([`030-service.md`](030-service.md) SC4);
anything held past that is redelivered.

Work that runs *on a schedule* rather than *on a message* is a job under
[`057-jobs.md`](057-jobs.md). That includes the nightly report, the
retention sweep, and the backfill
[`025-structured-data.md`](025-structured-data.md) SD4 sends here. The
platform's runner invokes it as a one-shot worker on a tick
([`035-workers.md`](035-workers.md) WK5); the tick is an invocation, not a
message. Where that job's work is a fan-out, it produces messages through
the outbox and the pool consumes them under this rule. The documents meet
at the message: 057 says what the work is, 035 says what runs it, this one
says how the message travels.

### AM7. A webhook leaving is a signed CloudEvent

Kind: **convention**; the signature: **requirement**

A message delivered to a third party is **the AM1 envelope, in structured
mode over HTTP `POST` with `Content-Type: application/cloudevents+json`,
signed per Standard Webhooks**:

| Header | Value |
|---|---|
| `webhook-id` | The event's `id`. One identity for the message and the delivery, so the receiver's deduplication key is the same key AM3 uses. |
| `webhook-timestamp` | Unix seconds at the time of *this delivery attempt*. Not the event's `time`, which does not change across retries. |
| `webhook-signature` | `v1,<base64>`: HMAC-SHA256 with the endpoint's secret over `webhook-id + "." + webhook-timestamp + "." + body`, the body being the exact bytes sent. |

- **One secret per endpoint**, `whsec_`-prefixed base64, delivered to the
  receiver out of band. It is rotated by sending two signatures
  (space-separated in the header, per the specification) through an
  overlap window. So a rotation is never a moment of unverifiable
  deliveries.
- **Delivery is retried per AM5**, with the specification's response
  semantics. `2xx` is success. `410 Gone` disables the endpoint. `429`,
  `502` and `504` throttle. Anything else is a failure to retry. The
  schedule spans days, not minutes, because the receiver's outage is not
  the sender's to decide the length of.
- **The receiver is told how to verify**, in the product's documentation.
  That means the three headers, the signed string, and the tolerance to
  apply to the timestamp (five minutes is the profile's). It also means
  verifying over the raw body before parsing it. A parsed-and-re-serialised
  body is a different byte sequence and a different signature.

Signing binds the delivery to the sender and the timestamp binds it to a
window. Together they mean a captured delivery cannot be replayed later
and a forged one cannot be constructed without the secret. What signing
does not do is encrypt, so a webhook body carries what the receiver needs
and not a byte more. The CloudEvents HTTP Webhook abuse-protection
handshake is admitted where a receiver implements it and never required.
The signing contract already gives what the handshake is for.

### AM8. A webhook arriving is verified, recorded, and then processed

Kind: **requirement**

A message from a third party enters through an endpoint that does exactly
four things, in this order:

1. **Verifies the signature over the raw request body**, with the
   provider's scheme and the endpoint's secret. It rejects with `400` on
   failure or on a timestamp outside tolerance. Parsing comes after
   verifying, never before, for the byte-identity reason above.
2. **Re-envelopes the payload as an AM1 event**, with `source` naming the
   provider (`/stripe`) and `id` set to *the provider's event id*. So
   `(source, id)` is the deduplication key without any provider-specific
   logic, and a redelivered provider event is a repeat under AM3 like any
   other.
3. **Records it durably**, to the inbox or to the service's own queue
   table, in one transaction.
4. **Responds `2xx`.** Then, and only then, the work happens, as a
   consumer under AM3 through AM6.

The order is the rule. A handler that does the work before responding
turns the provider's timeout into a redelivery of work already half done.
A handler that responds before recording turns a crash into a lost event.
A handler that parses before verifying has trusted a body it has not yet
authenticated. The provider's redelivery, the crash and the forged request
are all ordinary, and this order survives all three.

## The artifacts

Per PC3, under [`contracts/messaging/`](../contracts/messaging/):

- **`envelope.schema.json`**: the AM1 profile as JSON Schema 2020-12 over
  the CloudEvents JSON format. Ids, timestamps and trace fields are
  `$ref`s into the identifiers and observability contracts.
- **`corpus.json`**: three parts. `validity`: envelopes accepted or
  rejected, with the reason. `delivery`: delivery sequences and the number
  of effects an idempotent consumer produces. `signing`: the exact
  `webhook-signature` for a given secret, id, timestamp and body, and the
  tampered, wrong-secret and stale cases that are rejected.
