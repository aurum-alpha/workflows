# Observability Transport and Context Propagation

## Why This Exists

One request often passes through several services or a job queue. Without a
standard, each service names the identifier of that request differently. The
field is `traceId` in one service, `trace-id` in a second and absent from a
third. An engineer who investigates an incident must then search each service
in a different way.

The [service standard](030-service.md) requires structured logs with a request
id. This standard makes ids consistent *across* services, so that a request
keeps its identity at each boundary. It adopts two specifications and pins the
choices that they leave open. W3C Trace Context passes the identity of a
request between services. OTLP, the OpenTelemetry protocol, transports
*telemetry*: the logs, metrics and traces that a service reports about itself.

One part is defined here, because neither specification covers it. The *id
vocabulary* is the set of named fields that every log line and audit event
carries, in every language.

## The Rules

### OC1. Context Propagates as W3C Trace Context, Across Every Boundary

Kind: **convention**

A *trace* is the record of one request as it passes through several services. A
service can add its part to the trace only when it receives the identity of the
trace. W3C Trace Context defines two HTTP headers for this purpose.
`traceparent` carries the identity, and `tracestate` carries additional data
that belongs to tracing vendors.

Every HTTP call between services carries `traceparent`. When a service received
a `tracestate` header, it forwards that header unmodified. It does not parse
the header and does not log it.

When an inbound request has a valid `traceparent`, the service continues that
trace. Otherwise, the service starts a new trace at its edge, which is the
point where the request enters the service. A service never invents another way
to connect related requests. A custom correlation header beside `traceparent`
gives a second answer to a problem that is already solved.

**The rule also applies when work continues asynchronously.** The envelope of a
job message carries the same `traceparent` and `tracestate` as envelope fields.
The [messaging standard](055-messaging.md) defines that envelope. The worker
that takes the job from the queue continues the trace of the process that put
it there. When a background job has no trace identity, nobody can determine
which request caused its work.

### OC2. One Id Vocabulary, the Same Named Fields Everywhere

Kind: **convention**

The vocabulary contains four ids. Each has exactly the `snake_case` name in
this table, in every log line and every audit event, in every language:

| Field | Format | Origin |
|---|---|---|
| `trace_id` | 32 lowercase hexadecimal characters (W3C) | It comes from `traceparent`. The first service in the chain creates it. |
| `span_id` | 16 lowercase hexadecimal characters (W3C) | It identifies the current *span*, which is one operation within a trace. A service that does not record traces omits it. |
| `request_id` | UUIDv7 ([`020-identifiers.md`](020-identifiers.md) IP2) | The receiving service creates one at its edge for each inbound request. |
| `tenant_id` | A public id, as the identifiers standard defines it | It comes from the authenticated tenant context, when one exists. |

**`trace_id` and `request_id` answer different questions, so both are
necessary.** The trace covers the whole chain of services. It is stored in the
tracing backend. The request id identifies how one service handled one request,
and it appears in the logs of that service.

The service returns the request id to the caller in the `x-request-id` response
header. A person can read that value on an error page and copy it into a
support ticket. A trace id cannot serve this purpose. Tracing systems often use
sampling, which keeps only some of the traces, so the trace with that id can be
missing.

**The service creates `request_id` itself, and never takes one from a request
header**. The first component in the service that needs the id creates it, and
creates it only once. Every later handler of that request reads the same value,
and so does every error response.

The caller chooses the value of an inbound `x-request-id`. Two unrelated
requests can therefore carry the same value. The sender of the header can also
influence the results of a log query that uses it. [`060-auth.md`](060-auth.md)
AU2 refuses an injected header for the same reason, and this rule applies that
reason to a smaller field.

When a request passes through a proxy, `trace_id` and `traceparent` connect its
parts. The table assigns the two purposes to two separate fields, so that
neither field has to serve both.

**These are names for emitted data, not for source code.** The rule governs the
bytes of an emitted line, never the identifier in the source. For example, a Go
struct declares `TraceID string` with a `json:"trace_id"` tag. The field
follows Go's own rule for initialisms, and the tag follows this contract.

A TypeScript data transfer object also converts the name when it is serialized.
The style of names in source code follows the guides of the language's authors,
as the [platform contract](000-platform.md) states.

**The names use `snake_case` because these fields pass through systems that
restrict or change names:**

- A Prometheus label permits only the characters `[a-zA-Z0-9_]`.
- SQL changes the case of an identifier that is not quoted. `traceId` becomes
  `traceid`, and nothing reports the change.
- A text search in a log compares the exact bytes.

The first system that ignores case therefore damages a camelCase name. A
`snake_case` name passes through every system unchanged.

[`070-rbac.md`](070-rbac.md) RB10 states how the tenant context is established.
This standard specifies only the name of the field.

### OC3. Telemetry Leaves the Process as OTLP, to an Endpoint From Config

Kind: **convention**

**An application sends its traces and metrics as OTLP.** The endpoint and the
protocol come from configuration. The configuration uses the environment
variables that OpenTelemetry defines, which are `OTEL_EXPORTER_OTLP_ENDPOINT`
and the others of the same family. PC2 requires this, because OpenTelemetry
publishes its own contract for configuration. Different names would give a
second answer to a question that is already answered.

This configuration belongs in the environment, as [factor
III](https://12factor.net/config) states. A *collector* is a program that
receives telemetry and forwards it. The collector behind the endpoint is an
attached resource, in the sense of [factor
IV](https://12factor.net/backing-services). Each deployment can use a different
one, and only the configuration names it.

The default protocol is `http/protobuf`. gRPC is permitted when the platform's
endpoint supports it.

**Application code contains no vendor-specific exporter or agent.** The
platform decides what receives the telemetry at the endpoint, and the
application never does. The receiver can be a collector or a vendor. In
development, it can be an endpoint that discards everything. A vendor's product
is always behind the collector.

**OTLP is not required for logs**, and this rule does not govern them. [Factor
XI](https://12factor.net/logs) decides where logs go. They are **structured
lines that are written to stdout as an event stream, as the [service baseline
standard](030-service.md) states**. An application that routes or stores its
own logs performs a task that belongs to the execution environment.

Each signal therefore has one answer. Logs use stdout, and OTLP carries the
signals that stdout cannot carry.

An OpenTelemetry SDK is one possible implementation, and a team is free to
choose another. The contract consists of the wire protocol and the
configuration variables (PC4).

### OC4. The Context Block Is Required, Not Decorative

Kind: **convention**

The *context block* is the set of vocabulary fields on one log line or audit
event. When a service writes a log line or an audit event while a request
context exists, the line carries the fields for that context:

- `trace_id` and `request_id` are always present.
- `tenant_id` is present when the tenant context is established.
- `span_id` is present when the service records traces.

Suppose that a service logs `payment failed` without these fields. The line
states that a payment failed, but it does not state for whom, when, or in which
request. During an incident, an engineer cannot use that line to find the
cause.

Some lines are written outside any request context, for example during startup
or shutdown. The lines about a maintenance job's own start and end are another
example. Such a line omits the ids that do not exist, and it still carries
those that do. The run of a maintenance job carries the trace context that its
trigger carried, as OC1 requires.

## The Artifacts

PC3 requires these files, which are under
[`contracts/observability/`](../contracts/observability/):

- **`context.schema.json`** contains `$defs`, which are reusable definitions,
  for `traceparent`, `traceId`, `spanId`, `requestId`, `tenantId` and
  `contextFields`. The last one is the block that OC4 requires. The schemas for
  log lines and audit events use `$ref` to refer to these definitions, and they
  do not restate them.
- **`corpus.json`** contains the conformance test cases, in two groups. The
  `validity` cases test the definitions. A `propagation` case gives an example
  of an inbound `traceparent` and the fields that an emitted log line must
  carry. These cases contain the rules for continuing a trace. The `trace_id`
  stays the same and the `request_id` is new. When the inbound header is absent
  or invalid, the service starts a new trace.
