# The Service Contract

## Why This Exists

An operator who runs several services needs all of them to behave in the same
way. Without a standard, each product chooses its own health check paths, log
fields and response shapes. The operator must then learn each service
separately.

The other standards specify how a service is built, tested, packaged and
shipped. This standard specifies what a running service must **expose**. It
defines the paths, field names and response shapes that the [twelve-factor
app](https://12factor.net/) leaves open. Two related subjects are specified
elsewhere. The shape of an error is in [`050-http.md`](050-http.md) HA3, and
rate limits and response headers are in
[`085-security-baseline.md`](085-security-baseline.md).

## The Rules

### SC1. Two Endpoints, Fixed Paths, Fixed Shapes

Kind: **requirement**

Every service exposes the two endpoints below. Each one answers a different
question:

| Path | Question | Checks dependencies | Failure means |
|---|---|---|---|
| `/healthz` | Is this process alive? | **No** | Restart the process. |
| `/readyz` | Can this process serve traffic? | **Yes** | Stop sending traffic to the process. |

The first question is called *liveness*, and the second is called *readiness*.
A common operational error is to use one check for both. The *orchestrator* is
the system that starts, stops and restarts processes. If it restarts a process
when the readiness check fails, one slow database makes it restart healthy
processes repeatedly. If the liveness check calls a database, it reports the
health of the database as the health of the process.

Both endpoints are **unauthenticated and never cached**
(`Cache-Control: no-store`). They respond with `application/json` in the shape
that
[`contracts/service/health.schema.json`](../contracts/service/health.schema.json)
defines. `/healthz` returns `200` whenever the process is alive.

Both paths are *probes*, which are requests that a machine sends to check a
process. The orchestrator, the load balancer and the shared CI job
`job-image-starts` send them directly to the port on which the process listens.
A probe has no session, so the endpoints require no authentication. An
unauthenticated probe does not mean that the endpoint is published on the
product's public hostname.

The public hostname of the product does not forward either path. The JSON body
names the build and each dependency, and that information is not for the public
internet. [`085-security-baseline.md`](085-security-baseline.md) states what a
public origin exposes. The public origin answers these paths before it knows
who the user is: `GET /config.json`, `GET /.well-known/security.txt` and
`POST /api/client-errors`.

**Every readiness check declares whether the service can serve traffic without
its dependency.** Without this declaration, `/readyz` can report only whether
every dependency works. With it, `/readyz` reports whether the service can
serve traffic:

| Body `status` | Code | Means |
|---|---|---|
| `ok` | `200` | Every check passes. |
| `degraded` | `200` | A check fails, but the service can serve traffic without that dependency. **Continue to send traffic to the process.** |
| `fail` | `503` | A check fails, and the service cannot serve traffic without that dependency. Stop sending traffic to the process. |

**The status code tells the load balancer whether to send traffic, and it has
only two values.** A load balancer has exactly two behaviours. It sends
traffic, or it stops. The body gives more detail. With `degraded`, it tells a
person and a dashboard that something is wrong, while the service can still
accept traffic.

For example, a service has an optional cache, and the cache is empty. The
service was built to work in that condition. If it returns `503`, the load
balancer stops sending traffic to it. The service has then caused its own
outage.

Each readiness check states four things: the dependency that it tested, whether
that dependency is required, the result, and the time that the check took. A
readiness endpoint that returns `{"status":"ok"}` and checks nothing is worse
than no endpoint. Without an endpoint, the operator knows that the state is
unknown. With this one, the operator receives a wrong answer.

### SC2. One Structured Log Line, to Stdout

Kind: **convention**; redaction: **requirement**

A service writes its logs to stdout as a stream of events, as [factor
XI](https://12factor.net/logs) requires. The application never routes, rotates
or stores its own logs, because the execution environment does that work. This
part of the rule comes from the factor and is not original to this standard.

This standard adds the format of the line: **one JSON object on each line**.
The object contains `ts`, `level`, `msg` and `service`. The value of `ts` is an
instant in the format of [`020-identifiers.md`](020-identifiers.md) IP4. When a
request context exists, the object also contains the context block that
[`040-observability.md`](040-observability.md) OC2 and OC4 define. The schema
is
[`contracts/service/logline.schema.json`](../contracts/service/logline.schema.json).

The five levels are `debug`, `info`, `warn`, `error` and `fatal`. The
*threshold* is the lowest level that the service writes. It comes from
configuration (SC3), and never from code that detects its environment.

Some output has several lines, such as a stack trace or a formatted object.
That output is a field inside the one JSON object, and never a second line. A
log pipeline treats each new line as a separate record. A stack trace that is
printed directly can therefore become forty separate records that do not name
their source. No query can join them again.

A repository can show the logs in a form that is easier for a person to read
during local development. That form shows the same records, and configuration
selects it.

**A line that reports a failure states the reason, and never only the fact that
something failed.** Every `error` and `fatal` line answers three questions. A
line that answers fewer tells the reader that a failure happened, but it does
not help the reader to find the cause:

- **Which operation was attempted?** The line names the specific operation that
  the code was performing. "Request failed" is not sufficient.
- **What was the operation performed on?** The line identifies the object, so
  that a person can go and examine it. Examples are the host and port of a
  connection string, a configuration key, and a record's public id. Other
  examples are the endpoint that was called, a file path and a queue name.
- **Why did the operation fail?** The line gives the underlying cause as the
  service received it. Examples are the errno, the status code and body from
  the upstream service, and the constraint that was violated. Other examples
  are the validation rule that rejected the input, and the timeout that elapsed
  with its limit. When one failure wraps another, the line preserves the whole
  chain and does not replace it.

The phrases `error occurred`, `operation failed`, `invalid input`,
`something went wrong`, `internal error` and `unexpected error` name **a class
of failure, and a class is not a diagnosis**. Such a phrase is suitable as the
beginning of a message, but it is not useful as the whole message. The rule
therefore does not forbid the phrases. It requires that the specific details
follow them:

| Not this, alone | This |
|---|---|
| `invalid input` | `invalid input: expiry_date must be RFC 3339 full-date, got "31/08/2026"` |
| `operation failed` | `charge authorisation failed: acquirer returned 402 insufficient_funds` |

To test a line, ask one question instead of searching for forbidden words.
**Which kind of error occurred, in which operation, with which input, and what
exactly went wrong?**

The specific values are stored in **fields**, so that a query can use them. The
`msg` field names the type of failure. It is precise enough to be useful on its
own, and it stays the same each time, so that similar failures can be grouped.
For example, the correct message is `mysql connect timeout`. The message
`db error` is too general. The message
`mysql connect timeout after 5000ms to db-primary:3306` contains values that
belong in fields.

One exception applies: a `fatal` line that is written immediately before the
process exits (SC6). No later system will query that line, and a person is
reading the output of stdout directly. Its `msg` therefore contains the whole
diagnosis in plain words.

Some runtimes record the *frame*, which is the place in the code where the
error was created. The `error` object then also contains `file` and `line`,
always together. They identify the place where the error was created, and not
the line of code that wrote the log. When the runtime did not record a frame,
the object omits both fields. The path is relative to the root of the module
when the logging code was given that prefix. The path of a person's home
directory does not appear in the line.

**The need for specific details never justifies the disclosure of secret or
personal data.** Name the configuration key, and never its value. Refer to a
record by its public id, and never by its contents. Name the field that failed
validation, and not the personal data that it contained.
[`032-secrets.md`](032-secrets.md) SE5 states the rules for redaction.

### SC3. Configuration Comes From the Environment, and Absence Blocks Serving

Kind: **convention**; absence blocks serving: **requirement**

A service reads its configuration from environment variables, as [factor
III](https://12factor.net/config) requires. This standard adds four rules:

- **A name is written in `SCREAMING_SNAKE_CASE`.** It describes the thing that
  is configured, and not the component that reads it. Examples are
  `DATABASE_URL` and `OTEL_EXPORTER_OTLP_ENDPOINT`.
- **A required variable has no default.** When a required variable is missing
  or invalid, the service **does not serve traffic**. Under SC6, it still
  starts its endpoints and reports the problem, and it does not exit. Its
  message names **every** missing or invalid variable at once, and not only the
  first one. Otherwise an operator finds one error for each restart, and a
  deployment of ten minutes takes an hour.
- **The default of an optional variable is the safe value.** The service logs
  the value when it starts. An operator can then learn the running
  configuration from the logs.
- **Code does not detect its environment.** No code path depends on `NODE_ENV`,
  a hostname, the presence of a Docker socket, or whether a path exists. Two
  deployments differ in their *values*, and not in the code that runs.

The last rule is what makes the environments equivalent, which [factor
X](https://12factor.net/dev-prod-parity) requires. The code that ran in staging
is identical, byte for byte, to the code in production. Only its inputs differ.
When a service guesses where it is running and changes its behaviour, it
contains a code path that nobody can test.

Secrets are delivered in the same way, and [`032-secrets.md`](032-secrets.md)
states the rules for them. Nothing in this standard permits a service to log a
secret.

### SC4. SIGTERM Means Drain

Kind: **requirement**

`SIGTERM` is the signal that asks a process to stop. To *drain* is to finish
the current work before stopping. When a process receives `SIGTERM`, it
performs these steps in this order:

1. **It makes the readiness check fail.**
2. It stops accepting new work.
3. It lets the work that is in progress finish.
4. It closes its pools and connections.
5. It exits with code `0`.

[Factor IX](https://12factor.net/disposability) states the reason. A process
that does not stop correctly cannot be deployed safely.

The order is part of the rule. Because the readiness check fails *first*, a
rolling deployment loses no requests. The load balancer stops sending new
requests while the process can still finish the ones that it has. In most
runtimes, the default is to exit immediately on `SIGTERM`. A process that does
so loses every request in progress, and nothing reports the loss.

The time limit for draining is a configuration value with a stated default. It
is shorter than the time after which the orchestrator ends the process by
force. When a service has not finished draining at its limit, it exits anyway
and **logs the work that it abandoned**. If the work were lost without a
record, nobody would know that it has to be reconciled.

### SC5. The Running Service Says Which Build It Is

Kind: **convention**

An operator often has to know whether a correction is deployed.
[`010-ci.md`](010-ci.md) Principle 13 puts the commit and the build timestamp
into every artifact. This rule makes the running service report them, so the
operator can read the answer and does not have to infer it.

When it starts, every service writes **one log line that contains its service
name, version, commit SHA and build timestamp**. It reports the same values in
the body of `/healthz`. The values deliberately appear in two places. The log
line is always written, and CI reads it. The CI check therefore does not depend
on how a repository exposes an endpoint. An operator reads the body of
`/healthz` on the port where the process listens.

The commit in the response to an unauthenticated probe identifies the build
that is running. A probe or an operator on the network of the process reads it.
The public hostname of the product does not serve the body.
[`085-security-baseline.md`](085-security-baseline.md) states what can be
exposed, and the log line at startup still satisfies this rule.

### SC6. Start Fast, Degrade Rather Than Block, and Never Crashloop

Kind: **convention**

A *crashloop* is a cycle in which a process exits soon after it starts and the
orchestrator restarts it repeatedly.

**The process starts to listen on its port, and answers both endpoints, as
early as it can.** All other startup work happens afterwards and concurrently.
Examples are opening connection pools, filling caches, testing dependencies and
requesting the first tokens. If a service spends thirty seconds checking its
dependencies before it answers `/healthz`, nobody can diagnose it during those
thirty seconds.

**A dependency does not prevent the service from starting.** One question tests
this. *If this dependency became unavailable an hour after startup, would the
service have to continue to work?* The answer is yes. Dependencies fail while a
service runs, and the code that handles such a failure already exists or must
exist. A service that must handle the failure during the day has no reason to
exit because of it at startup.

The service therefore **assumes that its dependencies are available**, starts,
and reports their real state on `/readyz`. It handles a failure when a request
needs the dependency, through the same code that it uses during normal
operation. A service that tests its dependencies at startup, only to refuse to
start, handles the same error a second time and less well. At startup, no
request exists that can fail, and no caller exists that can receive the error.

This has two consequences:

- **When an optional dependency is missing, the service starts as `degraded`
  and serves traffic.** The code that handles its absence was written for this
  situation. A service that refuses to start does not use that code.
- **When a required dependency is missing, the service starts, reports `fail`
  on `/readyz`, and receives no traffic.** The result matches a refusal to
  start. However, an operator can observe the state and can request the
  endpoint with a tool such as curl. The service also does not restart in a
  loop.

**Incorrect configuration is the only thing that blocks serving** (SC3), and it
still does not stop the endpoints. A service with incorrect configuration does
all of the following:

- It binds its port and serves `/healthz` and `/readyz`.
- It reports `fail`, with a check that is named for the configuration and a
  detail that names every incorrect variable.
- It logs the same information at the level `fatal`.
- It **continues to run in that state**, and it never serves application
  traffic.

When readiness never passes, the orchestrator treats the rollout as failed and
returns to the previous release. This state is easier to diagnose than a
process that has exited.

**A process exits only when it cannot serve its own health endpoints.** This
has two possible causes. The process could not bind its port, or the runtime
itself is failing. Every other problem is a state that the service *reports* in
detail, on an endpoint that answers. Examples are incorrect configuration, a
database that cannot be reached, an expired credential and a missing optional
service.

**When a process cannot bind its port, it exits immediately with a non-zero
code.** This is correct even though it causes a crashloop. That crashloop
differs from the one that this rule forbids, and the difference explains why
one is acceptable:

- **The failure to bind is certain and immediate.** When a port is in use,
  every restart produces the same failure. It occurs at the same moment and
  with the same message. A restart hides no information, because the loop only
  repeats the same correct statement. The process cannot report the
  problem on an endpoint, because it has no endpoint. An exit is therefore the
  only correct option, and an early and repeated failure is intended here.
- **The failure of a dependency is conditional and slow.** When a process exits
  because a database cannot be reached, its restart can find different
  conditions. It then alternates between running and failing, and its restart
  count increases while a person tries to read the logs. A diagnosis that takes
  five seconds becomes a long investigation. This rule forbids that behaviour.

When a process cannot bind its port, the `msg` of its `fatal` line contains the
whole diagnosis, as SC2 states. It names the address and port that the process
tried, the underlying cause, and the service.

## The Artifacts

These files are under [`contracts/service/`](../contracts/service/), as PC3
requires:

- **`health.schema.json`** defines the shapes of the `/healthz` and `/readyz`
  responses. They include the record of each check and the block that
  identifies the build.
- **`logline.schema.json`** defines the one log line. Through `$ref`, it takes
  the timestamp from the identifiers contract and the context block from the
  observability contract.
- **`corpus.json`** contains the conformance test cases. Some of them test
  whether a document is valid under each schema. The others are lifecycle cases
  that a running implementation must satisfy. Readiness returns `503` when a
  dependency fails. When variables are missing, startup fails and names every
  one of them. `SIGTERM` makes the readiness check fail before the process
  drains.

## Decisions

Each entry names an alternative that was considered and states why this
standard does not adopt it.

- **Publishing `/healthz` and `/readyz` on the public product hostname.** The
  body names the commit and each dependency. A client on the internet could
  learn which build to attack and which checks the process runs. The probes
  therefore stay on the port where the process listens (SC1, SC5). They are for
  operators, orchestrators and CI, and they are not part of the website that a
  visitor uses.

  A platform library is permitted to register the same paths on an
  application's router, for convenience in local development. A product still
  **omits** them from its public origin
  ([`085-security-baseline.md`](085-security-baseline.md)). For monitoring, it
  uses the port of the process directly.
- **A public page that only says the process is up.** `github.com/healthz` is
  an example. It is 58 bytes long and contains the text "Service ready". GitHub
  publishes no `/readyz` in the style of Kubernetes. A public page answers a
  different question from a probe of the process. This standard does not
  require such a page.
- **Build information only in the startup log.** CI reads the log line, but an
  operator who queries the process still needs the body. If `/healthz` omitted
  the build, a probe would make the request and not learn which build answered
  (SC5).
