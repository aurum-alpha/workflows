# Async Messaging: The Envelope, Delivery, and Webhooks

## Why This Exists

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

## The Rules

### AM1. A Message Is a CloudEvent, Under This Profile

Kind: **convention**

Every message is a **CloudEvents 1.0 event in JSON structured format**. In that
format, one JSON object contains the envelope and the content together. The
rule applies to a message between services, and to a message that a service
sends to itself. It also applies to a message to or from a third party.

The CloudEvents specification leaves some choices open. This profile makes
those choices:

| Attribute | This profile pins |
|---|---|
| `specversion` | The value is `1.0`. |
| `id` | A UUIDv7, as [`020-identifiers.md`](020-identifiers.md) IP2 requires. The producer creates it. |
| `source` | A URI-reference that names the **producing service logically**. It is identical in every environment: `/invoicing`, never a hostname. The combination `source + id` identifies the event. If the source differed between staging and production, one event would become two. |
| `type` | The form is `<resource>.<event>`, in lowercase `snake_case` segments and in the past tense: `invoice.voided`, `user.invited`. The type does not repeat the producing service, because `source` already names it. The meaning of a type never changes. A different meaning is a different type (PC6). |
| `subject` | The public id of the entity that the event is about, as IP1 requires: `9Kd2mQ7xW3pLzR`. It is never an internal key. |
| `time` | The time when the occurrence happened, in RFC 3339 format, in UTC with `Z`, as IP4 requires. It is not the time when the event was published. |
| `datacontenttype` | The value is `application/json`. |
| `dataschema` | The URI of the JSON Schema that `data` conforms to. The URI contains the version of the schema. The content changes through this attribute, as PC6 requires. An addition keeps the same URI, and a breaking change has a new URI. |
| `traceparent`, `tracestate` | The distributed tracing extension. It carries the trace of the request or job that produced the event, as OC1 requires. `traceparent` is required. |
| `tenantid` | An extension attribute that contains the public id of the tenant, when a tenant context exists, as OC2 requires. The producer's log line contains the same value as `tenant_id`. |
| `data` | The content of the message. Its keys are in `snake_case`, as [`050-http.md`](050-http.md) HA8 requires. Its primitive values follow the identifiers contract. |

The attribute is named `tenantid` because CloudEvents permits only lowercase
letters and digits in an attribute name. The shared id vocabulary uses
`tenant_id`, so that name cannot be an attribute name. Under PC2, this profile
adopts the grammar of the published standard. The field in the log line keeps
its own name.

A message is different from an audit event. The `action` of an audit event is
the permission that authorized what was done, in the imperative: `invoice.void`
([`080-audit.md`](080-audit.md) AE3). The `type` of a message is the occurrence
that resulted, in the past tense: `invoice.voided`. An audit event is a record
that is kept, and a message is a signal that is sent. A service can produce
both in one transaction.

`data` contains what a consumer needs for its work, and never a copy of the
whole aggregate. An *aggregate* is an entity together with everything that
belongs to it. A consumer that needs more asks the producing service through
its interface. If the content included everything, its schema would change
whenever any part of the entity changed.

### AM2. The Transport Is Not the Contract

Kind: **trade-off**

**This document specifies the message, and the product chooses its transport.**
The contract consists of the envelope and the behaviour that each rule below
states. A gate that checked which broker is used would check the
implementation, and PC4 does not permit that.

Four transports are permitted. First, consider where the message goes. Then
consider what the consumer needs.

| Transport | Use it when | Do not use it when | What it costs |
|---|---|---|---|
| **A table in the service's own database**, read with `SELECT … FOR UPDATE SKIP LOCKED` | A service queues work for itself. | Another service consumes the message. Or the load of the queue slows the requests that the same database serves. | Every message causes several writes to the product's database. The consumer polls the table, so a message can wait for up to one interval. |
| **HTTP `POST`** | The message goes to another service, and the producer knows each receiver. Every message to a third party uses this transport (AM7). | Many services need the same event, or the list of them changes often. Or a burst of messages arrives faster than the receiver can record it. | The producer stores each receiver's address and manages its retries and its backlog. When a receiver is unavailable, the producer's outbox fills. |
| **A queue**: a broker or a cloud queue | Several services consume one event, and the producer does not need to know them. Or bursts have to wait in a place that is not the database of either service. | One service sends messages to itself, or to one receiver that it knows. | The product has one more system to run, secure and monitor. |
| **A stream** | A consumer has to read past messages again. For example, it builds a new view, or it joins late and starts from the beginning. | Each message is work to do once. | A stream costs everything that a queue costs, and it needs more work to run. Each consumer stores its own position. The retention of the stream is one more period to state. |

**Sometimes none of these conditions decides the choice.** Then use the table
inside a service, and the HTTP `POST` between services. Neither adds a system
to run. A later change costs little, because the envelope and the handler stay
the same. Every transport except the table needs the relay (AM4).

**A broker and a cloud queue are suitable for the same case.** In a cloud, use
that cloud's queue, which the provider operates. Use a broker when the product
runs on its own hosts, or in more than one place.

**The order of messages is not a reason to choose a transport.** A consumer
tolerates messages in a different order on all four transports (AM3).

**The choice is made for each destination.** A service can queue its own work
in a table, for example. The same service can send messages to a third party
over HTTP. A repository that uses a queue or a stream states this in its
**Conventions**. It names the need that the table or the `POST` did not meet.

Three limits apply, whichever transport is chosen:

- **A table that is used as a queue belongs to exactly one service.** Two
  services never share one. [`025-structured-data.md`](025-structured-data.md)
  SD13 states that a database is private to its service. A shared queue table
  is a shared table with a different name.
- **A service that receives a `POST` first records the message.** It then
  answers `2xx`, and only after that does the work. AM8 requires the same
  order. The order also applies between two services of the same owner. If the
  service did the work before it answered, the producer would have to wait for
  that work.
- **The transport is an attached resource**, as [factor
  IV](https://12factor.net/backing-services) defines it. Configuration names
  it, and each deployment can use a different one. A service never assumes that
  the transport is inside its own process.

### AM3. Delivery Is At-Least-Once, and the Consumer Is Idempotent

Kind: **requirement**

**Every transport permitted here delivers a message at least once.** No
transport delivers a message exactly once from end to end. The same message can
arrive again for several reasons:

- A consumer does the work and then crashes before it acknowledges the message.
- A broker loses an acknowledgement and delivers the message again.
- A relay retries after a timeout and publishes the message twice.

A transport cannot promise exactly-once delivery across the boundary between
processes. A design that assumes this promise has a defect that appears only
under load.

The consumer must therefore be **idempotent**, which means that a repeated
message has no further effect. It meets this requirement as follows:

- **The deduplication key is `(source, id)`.** CloudEvents already guarantees
  that this combination is unique. A consumer records each key that it has
  processed. When a key arrives again, the consumer treats the work as already
  done.
- **The record is written in the same transaction as the effect.** The
  consumer's *inbox* is the table of processed keys. The inbox row and the
  change that the message caused are committed together, or neither is
  committed. If the key is recorded before the effect, the next crash loses the
  message. If the effect is committed before the key, the next redelivery
  applies the message twice. This is the one-transaction rule of
  [`025-structured-data.md`](025-structured-data.md) SD11, with the message in
  place of the request.
- **The inbox is retained for at least as long as the transport can deliver a
  message again.** The retention period is stated. If a key is deleted before
  the last possible redelivery, that redelivery is processed as a new message.
- **When the effect can be idempotent by design, it is.** One example is an
  upsert that uses the subject as its key. Another is a change of state that
  first checks the current state. A third is a balance that is calculated and
  not incremented. Each of these can be applied twice safely without an inbox.
  The inbox is then a second protection and not the main mechanism.

**The inbox removes a duplicate delivery, and the job's duplicate policy
controls the effect.** [`057-jobs.md`](057-jobs.md) JB2 gives every job one of
three policies. It states what each policy promises when a run is repeated. A
message can trigger a job with any declared policy. It can never trigger a job
that has not declared one.

**The order of messages is not guaranteed, and a consumer does not depend on
it.** Two messages about different subjects can arrive in any order. Two
messages about the same subject arrive in order only when the transport
promises that for their key.

A consumer that tolerates a different order continues to work when a transport
is replaced by one without that promise. To tolerate it, the consumer uses a
version on the subject, or it checks the current state. When the order is
essential, the producer states it in the content of the message. It includes a
sequence number or the previous state, and it does not rely on the transport.

### AM4. A Message Is Produced in the Transaction That Caused It

Kind: **requirement**

A change of state and its message can become separated in two ways, and both
are common:

- The producer publishes the message and then fails to commit the change. A
  consumer then acts on something that never happened.
- The producer commits the change and then fails to publish the message. The
  other services then never learn about the change.

The database and the transport are two systems. Either can fail after the other
succeeds, so no order of the two operations prevents both failures.

**A producer never publishes a message whose change of state it did not
commit.** It never commits a change without capturing its message.

**The outbox is how a producer meets this rule.** The producer writes the event
to an outbox table in its own database. The event is in the AM1 envelope. The
producer writes it in the same transaction as the change of state. This is
again the one-transaction rule of
[`025-structured-data.md`](025-structured-data.md) SD11.

A relay reads the outbox, publishes each event to the transport, and marks its
row as published. The relay is a per-event job named `outbox.relay`. The
service's pool worker runs it ([`035-workers.md`](035-workers.md) WK1), and the
server never runs it.

The relay is itself a consumer of the outbox under AM3, so it can publish a row
twice. The deduplication in AM3 makes the second publication harmless. A reader
can conclude *no message, therefore no change* only if the message and the
change cannot be separated.

One transport supports a transactional publish from the same database: a queue
table in the service's own database. It satisfies this rule directly, because
the outbox and the queue are the same row. Every other transport needs the
relay.

### AM5. Failure Is Bounded and Visible

Kind: **requirement**

Sometimes a consumer cannot process a message. The consumer does not retry that
message forever, and does not discard it silently. The message does not stop
the messages behind it.

- **Retries are bounded, with exponential backoff and jitter.** Each wait is
  longer than the last, and *jitter* adds a random variation to it. The number
  of attempts and the schedule are configuration, stated for each consumer. A
  temporary failure is retried, such as an unavailable dependency or a lock
  timeout. A permanent failure is not retried, such as content that fails its
  schema or a subject that does not exist. The value that the handler returns
  distinguishes the two.
- **After the last attempt, the message is dead-lettered.** This means that it
  is stored separately, as a *dead letter*. The dead letter contains the
  complete envelope, the number of attempts and the last error. A person can
  then examine it. If the message were discarded after N failures, nobody would
  know about it.
- **Dead letters are replayable.** An operator starts a job,
  `deadletter.replay` ([`057-jobs.md`](057-jobs.md)), which delivers the same
  envelope again with the same id. AM3 makes this safe. This is the second
  reason that the key in AM3 is the identity of the envelope, and not the
  identity of a delivery attempt.
- **A poison message never blocks the queue.** A *poison message* is one that
  the consumer cannot process. If the consumer stopped at that message, one
  incorrect message would become an outage for every message behind it. The
  consumer dead-letters the message and takes the next one.
- **Every failure is logged with the context block** of
  [`040-observability.md`](040-observability.md) OC4. The log line continues
  the trace that the envelope carried, and it includes the event's `id` and
  `type`. A reader can therefore trace a dead letter to the request that
  produced it.

### AM6. Work Outside a Request Is a Consumer, in a Worker

Kind: **requirement**

**A message triggers background work, and a consumer in a worker process
performs it.** A timer inside the HTTP process does not perform it. Such a
timer causes these problems:

- It runs once in each replica. Three replicas do the work three times, or they
  compete to do it.
- It stops with the process at every deployment.
- It has no retry, no dead letter, no deduplication and no record that it ran.
- The lifecycle rules of the service standard do not detect it. `SIGTERM` lets
  requests finish, but not timers. Readiness reports the state of the listener,
  which accepts requests, and not the state of the timer.

**The worker is its own image** ([`035-workers.md`](035-workers.md) WK2). It is
built in the same build run as the server, and the consumer in this rule is the
pool. The worker's image includes the consumer and not the listener. As a
result, the server *cannot* consume messages, and the worker *cannot* accept
requests. The structure of the images therefore enforces the ban on timers, and
nobody has to remember it.

The build run determines the origin of an image. [`010-ci.md`](010-ci.md)
builds every image once in each run and tests the images together. A worker at
one version therefore never consumes rows that a server at another version
migrated.

The credential determines who owns a worker. A worker that has this service's
database credential belongs to this service. A worker that has its own state is
another service ([`025-structured-data.md`](025-structured-data.md) SD13).

On `SIGTERM`, a worker stops taking messages, finishes the messages that it
holds within the stated timeout, and exits ([`030-service.md`](030-service.md)
SC4). A message that it still holds after the timeout is delivered again.

Some work runs *on a schedule* and not *on a message*. That work is a job under
[`057-jobs.md`](057-jobs.md). Examples are the nightly report, the retention
sweep, and the backfill that [`025-structured-data.md`](025-structured-data.md)
SD4 assigns to a job. The runner starts such a job as a one-shot worker on a
tick ([`035-workers.md`](035-workers.md) WK5). The tick is an invocation and
not a message.

Sometimes such a job has to create many messages, which is called a fan-out. It
produces them through the outbox, and the pool consumes them under this rule.
The three standards therefore divide the subject. 057 states what the work is,
and 035 states what runs it. This standard states how the message is delivered.

### AM7. A Webhook Leaving Is a Signed CloudEvent

Kind: **convention**; the signature: **requirement**

A message to a third party uses **the AM1 envelope, in structured mode over
HTTP `POST`**. The request has the header `Content-Type:
application/cloudevents+json`. It is **signed as Standard Webhooks specifies**:

| Header | Value |
|---|---|
| `webhook-id` | The `id` of the event. The message and the delivery have one identity. The receiver's deduplication key is therefore the same key that AM3 uses. |
| `webhook-timestamp` | The time of *this delivery attempt*, in Unix seconds. It is not the event's `time`, which stays the same in every retry. |
| `webhook-signature` | `v1,<base64>`: an HMAC-SHA256 with the endpoint's secret over `webhook-id + "." + webhook-timestamp + "." + body`. The body is the exact bytes that are sent. |

- **Each endpoint has one secret.** The secret is base64 with the prefix
  `whsec_`, and the receiver gets it through a separate channel. To rotate the
  secret, the sender includes two signatures during an overlap period. The
  specification separates them by a space in the header. The receiver can
  therefore verify every delivery during a rotation.
- **A delivery is retried as AM5 requires**, and the specification defines the
  meaning of each response. `2xx` is success. `410 Gone` disables the endpoint.
  `429`, `502` and `504` tell the sender to slow down. Any other response is a
  failure, and the delivery is retried. The schedule covers days and not
  minutes, because the sender does not control how long the receiver is
  unavailable.
- **The product's documentation tells the receiver how to verify a delivery.**
  It states the three headers and the signed string. It also states the
  tolerance for the timestamp, which is five minutes in this profile. It tells
  the receiver to verify the raw body before parsing it. A body that is parsed
  and serialised again has different bytes, and therefore a different
  signature.

The signature connects the delivery to the sender, and the timestamp connects
it to a limited period. Somebody who captures a delivery therefore cannot
replay it later. Somebody without the secret cannot forge a delivery. Signing
does not encrypt the message. A webhook body therefore contains only what the
receiver needs.

The CloudEvents HTTP Webhook specification also defines a handshake that
protects against abuse. The handshake is permitted when a receiver implements
it, and it is never required. The signing contract already gives the protection
that the handshake is for.

### AM8. A Webhook Arriving Is Verified, Recorded, and Then Processed

Kind: **requirement**

A message from a third party arrives at an endpoint. The endpoint does exactly
four things, in this order:

1. **It verifies the signature over the raw request body.** It uses the
   provider's scheme and the endpoint's secret. It answers `400` when the
   signature is wrong or the timestamp is outside the tolerance. It parses the
   body after the verification, and never before. AM7 states the reason: a body
   that is parsed and serialised again has different bytes.
2. **It puts the content into a new envelope, as an AM1 event.** The `source`
   names the provider (`/stripe`). The `id` is *the provider's event id*. The
   deduplication key is then `(source, id)`, without any logic that is specific
   to the provider. When the provider delivers an event again, AM3 treats it as
   a repeat, like any other.
3. **It records the event durably.** It writes the event to the inbox, or to
   the service's own queue table, in one transaction.
4. **It responds `2xx`.** Only then does the work happen, in a consumer that
   follows AM3 to AM6.

The order is the rule, and each change of the order causes a failure:

- **The handler does the work before it responds.** The provider's request
  times out. The provider then delivers the event again while the work is only
  partly done.
- **The handler responds before it records the event.** If the handler then
  crashes, the event is lost.
- **The handler parses the body before it verifies the signature.** It has then
  trusted a body that it has not authenticated.

A provider that delivers twice, a crash and a forged request are all common
events. This order handles all three correctly.

## The Artifacts

As PC3 requires, these files are under
[`contracts/messaging/`](../contracts/messaging/):

- **`envelope.schema.json`** contains the AM1 profile as a JSON Schema 2020-12
  over the CloudEvents JSON format. Its ids, timestamps and trace fields are
  `$ref`s to the identifiers contract and the observability contract.
- **`corpus.json`** contains the conformance test cases, in three parts:
  - `validity` contains envelopes that must be accepted or rejected, with the
    reason.
  - `delivery` contains sequences of deliveries, and the number of effects that
    an idempotent consumer produces.
  - `signing` contains the exact `webhook-signature` for a given secret, id,
    timestamp and body. It also contains the cases that must be rejected: a
    changed message, a wrong secret and an old timestamp.
