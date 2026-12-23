# Observability transport and context propagation

## Why this exists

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

## The rules

### OC1. Context propagates as W3C trace context, across every boundary

Kind: **convention**

Every HTTP call between services carries `traceparent`, and forwards
`tracestate` unmodified, unparsed and unlogged, when one arrived. An inbound
request with a valid `traceparent` continues that trace; without one, the
service starts a new trace at its edge. No parallel correlation scheme is
invented. A bespoke correlation header beside `traceparent` is a second
answer to a solved question.

The async boundary is not an exception. The job envelope (the [messaging
standard](055-messaging.md)) carries the same `traceparent`/`tracestate` as
envelope fields. The worker that dequeues continues the trace that enqueued.
A background job with no trace identity is unattributable work.

### OC2. One id vocabulary, the same named fields everywhere

Kind: **convention**

Four ids exist. Each appears under exactly this snake_case name in every
log line and every audit event, in every language:

| Field | Format | Origin |
|---|---|---|
| `trace_id` | 32 lowercase hex (W3C) | from `traceparent`; minted by the first service in the chain |
| `span_id` | 16 lowercase hex (W3C) | the current span, where the service traces; omitted where it does not |
| `request_id` | UUIDv7 ([`020-identifiers.md`](020-identifiers.md) IP2) | minted by the receiving service at its edge, one per inbound request |
| `tenant_id` | a public id, per the identifiers standard | the authenticated tenant context, where one exists |

`trace_id` and `request_id` answer different questions, and both exist on
purpose. The trace spans the chain and lives in the tracing backend. The
request id names one service's handling of one request and appears in that
service's logs. The service echoes it to the caller in the `x-request-id`
response header. It is the value a person reads off an error page and pastes
into a support ticket. A trace id that sampling dropped cannot be that value.

**The service mints `request_id` and never adopts one from a request header**.
It is minted once, by the first thing in the service that needs it. Every
later handler and every error envelope of that request reads the one value.

An inbound `x-request-id` is a value the caller chose. Two unrelated requests
can carry one, and a log query keyed on it can be steered by whoever sent it.
That is [`060-auth.md`](060-auth.md) AU2's argument against an injected
header, applied to a smaller field. Correlation across a proxy hop is what
`trace_id` and `traceparent` are for. This table keeps the two jobs on two
fields so neither has to do the other's.

These are **wire names, not code names**. The rule binds the bytes on an
emitted line, never the identifier in source. A Go struct writes
`TraceID string` with a `json:"trace_id"` tag. The field follows Go's own
initialisms rule, and the tag follows this contract. A TypeScript DTO maps
at the serialization boundary the same way. In-code style follows the
language authors' guides, per the [platform contract](000-platform.md).

The wire choice is snake_case because these fields flow into
underscore-native and case-insensitive systems. A Prometheus label admits
only `[a-zA-Z0-9_]`. An unquoted SQL identifier case-folds (`traceId` becomes
`traceid` silently). A log grep matches raw bytes. At the first
case-insensitive hop, camelCase degrades. Across the whole chain, snake_case
round-trips unchanged.

How tenant context is established is
[`070-rbac.md`](070-rbac.md) RB10's; here it is a field name.

### OC3. Telemetry leaves the process as OTLP, to an endpoint from config

Kind: **convention**

Traces and metrics leave the application as **OTLP**. The endpoint and
protocol come from configuration, in the OpenTelemetry standard's own
environment variables (`OTEL_EXPORTER_OTLP_ENDPOINT` and family), per PC2.
The standard ships its own config contract, so a house spelling would be a
second answer. Per [factor III](https://12factor.net/config), that config
belongs in the environment. The collector behind that endpoint is an
attached resource in the sense of
[factor IV](https://12factor.net/backing-services): swappable per deploy,
named only by configuration. The default protocol is `http/protobuf`; gRPC
is admitted where the platform endpoint offers it.

What sits behind that endpoint is the platform's problem, never the
application's: a collector, a vendor, a black hole in dev. **No
vendor-specific exporter or agent in application code**: the vendor lives
behind the collector.

Logs are not part of this rule. They stay where
[factor XI](https://12factor.net/logs) puts them: **structured lines to
stdout as an event stream, per the [service baseline
standard](030-service.md)**. **OTLP is not required for logs**. An
application that routes or stores its own logs has taken on the execution
environment's job. One answer per signal: stdout for logs, OTLP for the
signals stdout cannot carry.

An OpenTelemetry SDK is an implementation choice; the contract is the wire
protocol and the config variables (PC4).

### OC4. The context block is required, not decorative

Kind: **convention**

Where a service emits a log line or audit event while request context
exists, the vocabulary fields for that context are present on it. That means
`trace_id` and `request_id` at minimum, `tenant_id` when tenant context is
established, and `span_id` where the service traces. A service that logs
`payment failed` without them has logged that a payment failed for someone,
sometime, in some request. During the incident that is a fact, not a lead.
Lines emitted outside any request context (startup, shutdown, maintenance
jobs' own lifecycle) omit what does not exist and still name what does. A
maintenance job run carries the trace context its trigger carried, per OC1.

## The artifacts

Per PC3, under [`contracts/observability/`](../contracts/observability/):

- **`context.schema.json`**: `$defs` for `traceparent`, `traceId`,
  `spanId`, `requestId`, `tenantId`, and `contextFields` (the block OC4
  requires). Log-line and audit-event schemas `$ref` these rather than
  restating them.
- **`corpus.json`**: `validity` cases for the defs, and `propagation`
  cases. A propagation case gives a synthetic inbound `traceparent` and the
  fields an emitted log line must carry. It carries the continuation rules:
  same `trace_id`, new `request_id`, and a fresh trace when the inbound
  header is absent or invalid.
