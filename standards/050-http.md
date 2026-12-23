# Service Interfaces: Protocol Selection and HTTP Conventions

## Why This Exists

Most products expose an interface to other programs. Without a standard, each
product chooses its own protocol, error format, pagination method and
versioning practice. The cost falls on the developer who writes the second
client. That developer must handle a different error format for each service. A
retry that is safe with one service can charge a customer twice with another.

This standard makes those choices once. It adopts RFC 9457 for the format of an
error and OpenAPI for the description of an interface. It also pins the choices
that both of them leave open.

## The Rules

### HA1. The Protocol Is Chosen for the Interaction, and HTTP Is the Default

Kind: **trade-off**

Two programs can communicate through several protocols, and each protocol suits
a different kind of interaction. **HTTP with JSON is the default. Every other
choice needs a reason that a reviewer can evaluate.**

HTTP is not the default because of its speed, because other protocols are
faster. It is the default because every consumer, proxy, load balancer,
debugger and support engineer already understands it. No other option has that
property.

The other shared contracts also depend on HTTP. They are the error format, the
shared id fields, trace propagation, readiness and the audit trail. A service
that does not use HTTP loses those contracts and has to build them again.

| Interaction | Protocol | Why, and what it costs |
|---|---|---|
| Request and response, on any surface that the public, a partner or a browser uses | **HTTP/REST + JSON** | This is the default. Any program can use it, and an engineer can debug it with `curl`. The consumer does not have to generate code. Every shared contract already applies. |
| Request and response between internal services, when the volume is high or the interface is strongly typed | **gRPC** | gRPC is a protocol for remote calls. It uses protobuf, a binary message format, with generated clients and real streaming. **It requires HTTP/2 on the whole path between client and server.** It has three costs. A browser cannot call it directly and needs a proxy and grpc-web. An engineer who debugs it cannot read the messages on the network. The team must maintain a pipeline for the schemas. It is permitted **only between services**. |
| The server sends data to the client, in one direction | **SSE** | Server-sent events (SSE) are a stream of events in one HTTP response. SSE is ordinary HTTP, so authentication, proxies, the error format and observability work without extra effort. Reconnection is automatic. **It requires HTTP/2 to work reliably in a real browser** (see below) **and OpenAPI 3.2 to be described** (HA2). |
| Both sides send data, with low latency, in a real two-way conversation | **WebSocket** | A WebSocket is *full duplex*: both sides can send at the same time. Its costs are large, and the text below lists them. |
| The sender does not wait for an answer, and the work must be stored and retried | **No synchronous protocol is suitable.** Use the envelope that the [messaging standard](055-messaging.md) defines. |

**HTTP/2 is a prerequisite for gRPC and SSE.** It is not an interface that a
service chooses.

- **gRPC requires HTTP/2.** The requirement is not an optimisation. The
  streaming modes and the status trailers of gRPC cannot be expressed in the
  request and response model of HTTP/1.1. A team that chooses gRPC therefore
  also chooses HTTP/2, whether or not anyone documents it.
- **SSE requires HTTP/2 to be usable at all in a browser.** Over HTTP/1.1, each
  open event stream occupies one of the browser's **six** connections. That
  limit applies *to each domain and is counted across every tab*. A user with a
  few open tabs has then used every connection to the origin. The next ordinary
  `fetch` waits behind an event stream. Over HTTP/2, the streams share one
  connection, and the negotiated limit is **100** by default. [MDN documents
  both
  numbers](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events).
- **Full duplex over plain HTTP needs more than HTTP/1.1.** Here, a client
  streams a request body while it reads the response body. HTTP/1.1 cannot
  express that at all. An interaction that really needs it requires HTTP/2 or a
  WebSocket. The repository includes that requirement in the reason that it
  documents.

**HTTP/2 has to reach the service itself, and not only the edge.** The *edge*
is the load balancer or proxy that receives requests from outside. Some load
balancers accept HTTP/2 and forward HTTP/1.1 on the internal connection to the
service. gRPC then does not work at all. SSE is limited to six connections
again, and nothing reports it. Every local test still passes, because the
developer's browser connects directly to the process.

A repository that serves gRPC or SSE states in its **Conventions** where HTTP/2
is terminated. It also confirms that the connection to the backend uses HTTP/2.
Inside a cluster, the usual solution is h2c, which is HTTP/2 without TLS.

**Use SSE before WebSocket, unless the client really needs to send data.** A
WebSocket has these costs:

- **It has no status codes.** The error format (HA3) does not apply, so each
  application invents its own.
- **It cannot carry an `Authorization` header from a browser.** Authentication
  then needs a custom exchange in the first message. The alternative is a token
  in a query string. That token is part of the URL, and it appears in the
  access logs.
- **It is stateful.** To scale horizontally, it needs *sticky sessions* or a
  *publish/subscribe backplane*. The first sends each client to the same server
  every time. The second is a shared channel that connects the servers.
- **It prevents ordinary HTTP caching and observability.**
- **It does not reconnect on its own.** SSE reconnects in the browser without
  extra code. With a WebSocket, the team has to write the reconnection, and can
  make mistakes in it.

These costs do not exclude a WebSocket. It is justified when the client needs
to *send* data with low latency, as in a collaborative editor, a terminal or a
live cursor. It is not justified when only the server needs to send data,
because SSE already does that. A repository that chooses a WebSocket states the
reason in its **Conventions**.

**A service that does not use HTTP must still follow the standards.** The
shared contracts apply to every protocol:

- **Trace context propagates** ([`040-observability.md`](040-observability.md)
  OC1). It travels in the gRPC metadata, in the envelope of a WebSocket
  message, or in the request that opened the SSE stream.
- **Identifiers keep their formats**
  ([`020-identifiers.md`](020-identifiers.md)).
- **A failure still states its reason.** Reporting only that something failed
  is not sufficient ([`030-service.md`](030-service.md) SC2).
- **A protocol without an error format of its own defines one in its message
  schema.** It does not omit the error format.

### HA2. The API Is Described by a Committed OpenAPI Document

Kind: **convention**

A developer or a tool that calls an API needs an exact description of it.
OpenAPI is the published format for that description. Every HTTP API has an
OpenAPI document, which is committed in the repository at a stable path. The
document describes every endpoint that the API serves. **The minimum version is
3.1, and a service that serves SSE uses 3.2.**

The minimum is 3.1 and not 3.0 for one concrete reason. The schema dialect of
3.1 *is* JSON Schema 2020-12, which every contract under
[`contracts/`](../contracts/) already uses. An API description can therefore
refer to the shared `$defs`, such as a timestamp, a public id or a money value.
Otherwise somebody has to transcribe them. A transcribed schema is a copy, and
over time the copy differs from its source.

**A service with an event stream uses 3.2.** The reason is the same one for
which HA1 requires HTTP/2 there. The stream needs a capability that the older
version does not have.

[OpenAPI 3.2](https://spec.openapis.org/oas/v3.2.0.html) added sequential media
types and `itemSchema`. With them, a description can state *what each event on
a `text/event-stream` looks like*. In 3.1, the best available description of an
SSE endpoint is that it returns a string. The events are the actual payload
that a client must parse. In 3.1 they are not described, and no code can be
generated for them.

3.2 is not the default for every service, because some tools do not support it
yet. Support in code generators is still maturing. An API without a stream
gains nothing from 3.2 that is worth that risk. The version therefore depends
on the capability that needs it. The default stays conservative, and streams
are still described. 3.1 is a minimum and not a maximum.

Each stack chooses whether the document is written by hand or generated from
the code. The repository states that choice in its **Conventions**. Three
things are not a choice. The document exists, it is committed, and **it matches
the running service**. A description that does not match its implementation is
worse than no description, because clients are generated from it.

#### A Library Describes the Endpoints That It Defines

A library can define endpoints and serve none of them itself. It still contains
an OpenAPI *fragment*, which describes only those endpoints. The fragment is
the base definition of the endpoints. It is committed in that library, beside
the implementation.

A service *mounts* the endpoints when it serves them under a path prefix of its
own. It then copies the fragment into its own document and makes three changes:

- It changes the path prefix to the prefix at which it mounts the endpoints.
- It changes the server URL to the address that it serves.
- It omits each operation that it does not mount.

The document of the service is the one that matches the running service. The
fragment is the starting point of every copy.

The fragment for the identity routes is
[`contracts/auth/identity.openapi.yaml`](../contracts/auth/identity.openapi.yaml).
Its paths are `/api/v1/me`, `/api/v1/me/grants` and `/api/v1/me/active`. The
request and response bodies refer to the auth and http schemas with `$ref` and
do not repeat them.

### HA3. Errors Are RFC 9457 problem+json, Profiled

Kind: **convention**

When each service invents its own error format, a client needs different code
for each service. [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) defines
one format, named *problem details*. Every error response from every endpoint,
without exception, is `application/problem+json` as that RFC defines it. Its
shape is the one in
[`contracts/http/problem.schema.json`](../contracts/http/problem.schema.json).

RFC 9457 leaves some choices open, and this profile makes them. The table lists
each member of the JSON object. The *slug* is the last part of a `type`, which
is the short name of the error:

| Member | Required | What this standard pins |
|---|---|---|
| `type` | yes | A **stable URI that identifies the error class**. It is the product's base, a slash and the slug, as in `https://example.com/problems/out-of-credit`. RFC 9457 does not require that the URI resolves. `about:blank` is permitted only where the status code alone says everything about the error. |
| `title` | yes | A stable text that a person can read. It is the same string for every instance of that `type`. It names the class, so errors can be grouped by it. |
| `status` | yes | The HTTP status code. The body repeats it, so an error that is logged or forwarded is still complete. |
| `detail` | yes | **The specific reason for this instance.** It follows the rule for stating a reason in [`030-service.md`](030-service.md) SC2: which value, which rule, which limit. It never repeats only the class, and it never contains a stack trace. |
| `instance` | where one exists | A URI for the specific occurrence, which is typically the request path. |
| `request_id` | yes | An extension member, which is a member that this profile adds to the RFC's own. It is the `request_id` from [`040-observability.md`](040-observability.md) OC2. With it, a support engineer who has only a screenshot of an error can search the logs. |
| `errors` | for validation failures | An extension member that contains an array. It has one entry for each rejected field: `field`, `rule`, `message`. A client that must highlight three incorrect inputs cannot find them in prose. |

**The `type` is a contract, and the `detail` is an aid for the reader.** A
client chooses its action from `type` and the status. A person reads `detail`.
A service is free to change the wording of `detail`. A service that changes
what a `type` means breaks its clients. Under
[`000-platform.md`](000-platform.md) PC6, a different meaning needs a new
`type`, and the old one is not edited. HA9 states what a program reads from a
failure, and how a `type` stays fixed.

**The base belongs to the product that answers.** The *base* is the part of the
`type` before the slug. It is an absolute `https` URI, including its path. It
has no query, no fragment and no trailing slash. The product states the base
once, where it configures its *platform library*, which is the package that
implements these contracts. No library names a domain.

A library has no default base. A product that states no base fails when it
starts, and the failure states the reason.

**Each organisation chooses a default base for its products, on a domain that
it controls.** An example is `https://errors.example.com/<product>`. A product
that only the organisation's own people use can take a separate base. A product
that is built for another organisation takes a base on that organisation's
domain. The choice belongs to each product, so the library takes the base as a
setting.

**The base is part of every code.** Every environment uses the same base, so a
failure has one identifier in staging and in production.

**A base can change when a reason exists.** One example is a product that was
internal and becomes public. Another is a product that changes owner. The pull
request that changes the base states the reason. One change moves every type
that the product answers. The product's own clients move to the new base in the
same change. Each slug stays the same, and HA9 applies to it.

**Services that share a base share one set of slugs.** One slug then names one
failure in all of those services. A service that needs a separate set adds a
segment to its base, as in `https://example.com/problems/billing`.

**A standard can pin a slug.** It fixes the slug when clients of several
products act on the same class of error. Without a fixed slug, each product
would invent its own spelling. Three examples are:

- `entitlement-required` is a `403`, and it was the first pinned slug. Its
  `errors` name the capability or metric that the tenant's plan does not
  include, under the [billing standard](075-billing.md) BL4.
- `forbidden` is a `403`. The route guard of [`070-rbac.md`](070-rbac.md) RB11
  uses it when it refuses a request.
- `audit-failed` is a `500`. The same guard uses it when it refuses a request
  and cannot record the refusal ([`080-audit.md`](080-audit.md) AE8).

A *binding* is the part of a platform library that connects it to one web
framework. Every binding writes `forbidden` and `audit-failed` with the title
and status that the problem type register states. RB11 also defines a refusal
hook, which is a function that the product supplies. With that hook, the
product can answer a refusal with a type of its own.

**The pinned types are listed in the *problem type register*.** The register is
the file
[`contracts/http/problem-types.json`](../contracts/http/problem-types.json). It
lists every slug that a standard pins, with its status, its title and the rule
that pins it. RFC 9457 section 4 asks a problem type to state its type URI, its
title and its status. This standard states them in the register.

A type that ends in a pinned slug has the title and status from the register,
under every base. A slug that is not in the register belongs to the service,
and that service declares it (HA9).

**A client compares the whole `type`.** RFC 9457 section 3.1.1 states that the
whole URI is the identifier. A client knows the base of the product that it
calls, so it compares the base and the slug together. The same slug under
another base is a type of another product.

**The register also lists the statuses that are answered with `about:blank`.**
They are in its `about_blank` list. For each of them, the code says everything
about the error. The cases are:

- a path that has no route;
- a method that the path does not serve;
- a body or a query that is larger than its limit;
- a media type that the endpoint does not declare;
- a caller that is over a rate limit;
- a server that is temporarily unable to handle the request.

Each status keeps the meaning that its RFC gives it.

A binding or the edge answers each of these cases with `about:blank`. The title
is the standard phrase for the status, under RFC 9457 section 4.2.1. No service
invents a slug for one of these cases. A service can have an error class of its
own with the same status, such as a resource that does not exist. That class
keeps its own type.

The redaction rule of SC2 applies to every error response.

### HA4. A Collection Is Paged in the Form That Its Reader Needs

Kind: **trade-off**

A *collection endpoint* returns a list of records. A list can be too long for
one response, so the endpoint divides it into pages. No single method of paging
suits every reader. A collection endpoint therefore serves one of three forms,
and the reader of the list decides which one.

A *cursor* is a value that marks a position in the list. The server returns it
with one page, and the client sends it back to request the next page.

| Form | Use it when | Do not use it when | What it costs |
|---|---|---|---|
| **Cursor**, the default | A program reads the whole set, as in a sync, an export or another service. The list is a feed or scrolls without an end. The set is large, or records are written to it all the time. | A person needs the total, or needs to go directly to a page. | The reader gets no total and cannot go directly to a page. The reader moves forward one page at a time. |
| **Page number** | A person works through a table. The person sees the total, goes directly to a page, and returns to that page by its address. Filters keep the set small enough for a person to work through. | A program must see every row once. The list is a feed. The set has no practical limit. | A row can be repeated or missed when the set changes between two pages. Each request has the cost of a count, and a page far into the list is slow. |
| **Whole list** | The set is small by design, such as roles or plans. The form also fits when a required filter limits the set, such as one calendar month. | The set grows with use, such as users or invoices. | Every read returns the whole set. |

**Where none of these conditions decides the form, use the cursor.** The costs
of a cursor are visible on the first day. The cost of a page number is a missed
row, and nothing reports a missed row.

**A person and a program can both read the same list.** This does not always
need two endpoints. If the person needs no total and no direct access to a
page, one cursor endpoint serves both. Otherwise, the person's table uses page
numbers, and the program gets an endpoint of its own.

Four requirements apply to every form:

- **The order is total.** This means that the order of any two rows is fixed,
  because the sort ends in a unique key. Without it, two rows with the same
  date can change places between requests.
- **The endpoint states its form in its OpenAPI document** (HA2). A change of
  form in a released endpoint is a breaking change (HA5). The one exception is
  described below, under Whole List.
- **A paged endpoint states its default and maximum `limit`.** It *clamps* a
  larger value, which means that it uses the maximum instead. It does not
  refuse the request.
- **A repository that serves page numbers names those collections in its
  Conventions**, with the reason.

#### Cursor

The endpoint accepts `?limit=&cursor=` and returns
`{ "data": [...], "next_cursor": string|null }`. The cursor is **opaque**, as
an identifier is opaque under [`020-identifiers.md`](020-identifiers.md) IP3.
The server generates it, the client returns it unchanged, and nobody parses it.
A client that decodes a cursor depends on the server's query plan, which is the
way that the database runs the query.

`next_cursor: null` always means the end of the list, and nothing else. An
empty `data` array with a cursor that is not null is permitted, and it does not
mean the end. This happens because filtering can remove every row of a page.

#### Page Number

The endpoint accepts `?limit=&page=` and returns
`{ "data": [...], "page": 3, "limit": 50, "total": 1204 }`. The first page is
page 1. The `limit` in the response is the one that the server applied, after
the clamp. The `total` counts every row that matches the filter, so a client
can calculate the last page.

A request for a page after the last one returns `200`, with an empty `data` and
the true `total`. This happens when rows are deleted while the person is
reading, and it is not an error.

**The endpoint states the deepest row that it serves.** The default is 10,000.
A request for a row past that depth is a validation error (HA3). A person who
has gone that far into a table needs a filter. A program that has gone that far
needs a cursor.

#### Whole List

The endpoint accepts no paging parameter. It returns the same envelope as the
cursor form, with `next_cursor: null`. It states the largest size that it
returns.

When the set becomes larger than that size, the endpoint starts to page by
cursor. That change breaks no client, because a client already reads until
`next_cursor` is null.

### HA5. One Major Version in the Path, and Change Is Additive Until It Cannot Be

Kind: **convention**; additive change: **requirement**

An API changes after programs depend on it. A breaking change stops every
client that nobody has updated. The major version is therefore a prefix of the
path: `/v1/…`. The prefix is present from the first endpoint. An API without
one can add it later only by breaking every client once. The purpose of the
version is to avoid breaking them again.

Change is **additive by default**, under [`000-platform.md`](000-platform.md)
PC6. New optional fields, new endpoints and new enum members that a client can
ignore are additive. None of them changes the version. These changes are
breaking:

- a field that is removed;
- a type that is narrowed, so that it accepts fewer values;
- a meaning that changes;
- a new required field in a request.

When the API has an outside caller, a breaking change means that `/v2/` is
served beside `/v1/`. The documentation of the API states the deprecation
window, which is the time before `/v1/` stops answering.

**The version protects a caller that the product does not release.** That
caller is an *outside caller*: a third party, a partner, or another product. It
releases on its own schedule, and the product cannot change its code. Two
versions give it time to move.

**An API with no outside caller can break under the version that it has.** Only
the product's own clients call it. The product releases both sides, so it
changes them together. Nobody would use a second version there. The path keeps
its `/v1/`, because the API can gain an outside caller later.

**An old copy of the product's own client can still be running.** Two examples
are an open browser tab and an installed app. When such a client sends a
request that the server no longer accepts, the server refuses it with a code
(HA9). The client shows that refusal. The server never accepts such a request
and then does the wrong thing with it.

**The repository states in its Conventions that its API has no outside
caller.** The statement stops being true when the first outside caller arrives.
From then, every part of this rule applies to each endpoint that the caller
reaches.

Minor and patch versions do not appear in the path. The running service already
reports the version of its build under [`030-service.md`](030-service.md) SC5.
That report is the correct place to learn exactly which code answered a
request.

### HA6. Mutating Endpoints Accept an Idempotency Key

Kind: **requirement**

A network timeout does not tell a client whether the server did the work. The
client then has two choices, and both are bad. It can send the request again
and risk a double charge. It can also abandon a request that possibly
succeeded.

A request is *idempotent* when sending it twice has the same effect as sending
it once. An *idempotency key* makes a repeat of any other request safe, because
the server recognises the repeat. With the key, the contract guarantees that
the retries of HA7 are safe. Without it, their safety depends on luck.

Every endpoint that is not idempotent accepts an **`Idempotency-Key`** request
header. Such an endpoint is a `POST` that creates something, or any endpoint
that charges, sends or dispatches. The client generates the key, in a form that
[`020-identifiers.md`](020-identifiers.md) IP7 permits. The default form is a
UUIDv4.

The key is sent in a header and not in a field of the body, because it is
metadata about the request. The server can also read a header when it never
parses the body.

The header field is the one that the Internet-Draft
`draft-ietf-httpapi-idempotency-key-header` specifies. It is an RFC 9651 Item
whose value is a String, which is sent in quotes. A client sends that form:
`Idempotency-Key: "<uuid>"`, where `<uuid>` is the key. The key is the content
of the String, without the quotes.

When the server cannot accept a key, it answers **`400`
`malformed-idempotency-key`**. This happens in three cases:

- The field does not parse as an RFC 9651 Item.
- The value is not a String. An example is a bare UUID, which has no quotes.
- The value is a String, and its form is not one that IP7 permits.

In the draft, the String is a MUST. A client that sends the bare form learns of
the error on its first request, in any environment.

**A stored key belongs to the caller that sent it.** The store identifies an
entry by two values. They are the authenticated caller, inside its tenant, and
the key. When two callers send the same key, the server treats it as two keys.
Neither caller is ever answered with the outcome of the other.

The security section of the draft asks for this composite key. Without it, one
caller could guess another caller's key, rebuild it, or read it in a log. The
server would then return the other caller's response.

The server stores the key with the outcome for a **stated window**, which is a
period that the documentation of the endpoint names. When the same request
arrives again within that window, the server **returns the original response**.
The status and the body are the same, and the server does not do the work
again.

A repeat with the same key and a *different* request body is a defect in the
client. The server answers `422`, with a `type` that names the conflict. The
server could instead return the first response to the second, different request
without comment. That is worse than refusing it.

### HA7. Backpressure Is Stated, and Retries Are Bounded

Kind: **requirement**

*Backpressure* is the signal with which a busy service tells its clients to
slow down. A service under load answers **`429` with `Retry-After`**, and
always sends both. The `Retry-After` header states how long the client must
wait. Without it, a client has to guess how long to wait, and every client
guesses differently and incorrectly. A service that is temporarily unable to
handle a request answers `503`. It adds `Retry-After` when the duration can be
known.

RFC 6585 permits a `429` without `Retry-After`, and this standard does not. A
service that refuses a request because of its rate always knows when the caller
can send more. When the server cannot know the end of a refusal, the refusal is
not a rate limit. The answer is then `503` when the service is overloaded, and
`403` when the caller is refused completely.

Clients retry **only** two kinds of request. The first kind is idempotent by
its method (`GET`, `PUT`, `DELETE`). The second kind has an idempotency key
(HA6). Every retry policy has these parts:

- **Exponential backoff plus jitter.** With *exponential backoff*, the wait
  becomes longer after each attempt. *Jitter* is a random variation in the
  wait.
- **A stated maximum number of attempts.**
- **An overall deadline.**

Jitter is necessary. Without it, a hundred clients that failed at the same time
retry at the same time. That burst of retries causes the second outage.

When `Retry-After` is present, the client uses it instead of its own backoff
calculation. A server that answers with four seconds has information that the
client's calculation does not have.

### HA8. Wire Field Names Are snake_case, and the Rule Stops at the Wire

Kind: **convention**

*The wire* means the data as it is sent between two programs. When one API uses
several spellings for its field names, every client has to handle each
spelling. Every field name in a JSON request or response body, and every query
parameter name, is therefore `snake_case`. Headers keep the convention of HTTP
itself (`Idempotency-Key`, `Retry-After`), because the HTTP standard governs a
header and this standard does not.

This choice follows a convention that the other standards already use. The
[observability standard](040-observability.md) requires snake_case for the
shared context fields. Log lines, audit events, job envelopes and SQL
identifiers are also in snake_case. One spelling therefore covers the database,
the log lines, the events and the API of a service. A different spelling for
the API alone is the choice that would need an argument.

**One key starts with an underscore, and it is `_meta`** (HA10). No field name
starts with an underscore, in a request or in a response.

**The rule applies to the bytes that are sent, and never to the identifier in
source code.** Each language maps between the two:

- **A Go server** writes `CreatedAt string` with `json:"created_at"`. The field
  follows [the initialisms rule of
  go.dev](https://go.dev/wiki/CodeReviewComments#initialisms), and the tag
  follows this contract.
- **A PHP or TypeScript server** converts the names in the same way, at the
  point where it serializes the data.
- **A TypeScript client** generates its types from the OpenAPI document (HA2),
  so nobody writes `created_at` by hand.

The cost of the convention falls on the frontend, and generating the types
removes it. A repository that wants camelCase in its own code generates that
mapping from the same source. It does not transcribe a second type by hand.

### HA9. A Failure Carries a Code, and the Code Never Changes

Kind: **requirement**

A program that handles a failure needs one part of the answer that stays the
same. The prose does not stay the same. A service rewords it, translates it and
redacts it ([`030-service.md`](030-service.md) SC2), and each of those changes
is correct. A caller that compared the old words then takes the wrong branch,
and no test fails when that happens.

**The code is the problem `type`.** RFC 9457 section 3.1.1 makes it the primary
identifier of the problem. Its last segment, the slug, is the short form that a
person quotes. A program reads four things from a failure:

| A program reads | To learn |
|---|---|
| `status` | The class of the failure. For a type that the program does not know, this is the only information that it has. |
| `type` | Which failure this is. |
| `errors[].field` and `errors[].rule` | Which input was refused, and which constraint refused it. |
| a member that the type carries | A value that the program needs to handle the failure: a limit, a time or an id. |

**`title`, `detail` and `errors[].message` are prose for a person.** No program
compares them, searches them or takes a value out of them. RFC 9457 section
3.1.4 states that a consumer does not parse `detail`. It names extension
members as the way to carry a value. Section 3.1.3 describes `title` as
advisory.

**Two failures that a caller handles differently are two types.** When one type
covers both, the caller has only the prose to distinguish them. That is a
defect in the service, and the service corrects it. The caller does not read
the text while it waits for the correction.

**A value that a caller needs is a member, and never part of a sentence.**
Extension members carry such values. Examples are a limit, a retry time and the
id of a conflicting record. The declaration of the type names each one under
`carries`. When a caller would otherwise take a number out of `detail`, the
service owes that caller a member.

**A code is immutable from the first release that answers it.**

- **It is never renamed.** A new spelling is a new code. When a base changes
  under HA3, every type moves with it, and no slug is renamed.
- **Its meaning never changes.** The meaning does not become wider, narrower or
  different. A different meaning is a different type.
- **Its status never changes.** A type answers with one status.
- **It is never removed or used again.** A type that the service no longer
  answers keeps its entry in the declaration, marked `retired`. A retired slug
  never names another failure. A new major version (HA5) does not make it
  available again.

`errors[].rule` is a code of the same kind, and the same rules apply to it.

**A released class that is too general gains a member.** Clients sometimes need
a distinction that the class does not make. A second, narrower type would
change what the first type means. The service instead adds a member with a
closed set of values. A caller that was written before the member existed still
handles the class.

**A new type is an additive change** under HA5. It is additive because every
caller handles an unknown type by its status.

**Each service declares its codes.** A service commits
`problem-type-declaration.json` at the root of the directory that contains the
service ([`000-platform.md`](000-platform.md) PC7). The schema of the file is
[`contracts/http/problem-type-declaration.schema.json`](../contracts/http/problem-type-declaration.schema.json).
The file lists every type that belongs to the service, with its status, its
title and the members that it carries. It does not repeat a slug that the
register pins. The declaration and the register together contain every code
that the service answers.

The declaration has two purposes:

- **A client takes its set of codes from it.** A code with a spelling mistake
  then fails a type check.
- **A gate compares it with the default branch.** A code that was removed or
  changed then fails a build.

**A failure outside HTTP also carries a code.** An event in a stream or a
message can report a failure. It carries a code and its prose, in the format
that HA1 requires that protocol to define. That code is immutable, as a type
is.

**Text from an upstream is classified once, inside the service.** An *upstream*
is another service that this service calls. Some upstreams answer with prose
and no code. The *adapter* is the part of the service that calls such an
upstream. It reads the text in one place and maps it to a type that belongs to
the service. The words of the upstream reach a caller only as `detail`.

### HA10. A Saved Record Says Which Required Values It Lacks

Kind: **convention**

A product can start to require a value after records without that value are
saved. A client that loads such a record finds an empty value. An optional
field is empty in the same way, so the client cannot distinguish the two. Only
the server knows the difference, and it states the difference in the record.

**A response that carries one saved record for editing carries `_meta`.** The
schema is
[`contracts/records/record.schema.json`](../contracts/records/record.schema.json):

```json
{
  "id": "sub_8fK2mQ7xW3pLzR",
  "billing_contact": null,
  "_meta": {
    "missing": [{ "field": "billing_contact", "rule": "required" }]
  }
}
```

**`_meta` contains what the server states about the record.** Every other key
is a field of the record. HA8 reserves the underscore for this one key, so a
field that is called `missing` is still a field. A new statement about the
record is a new member of `_meta`, and never a second reserved key. A client
ignores a member of `_meta` that it does not know.

**`missing` lists each required value that the saved record lacks.** The list
is always present, and it is empty when the record lacks none. An empty field
that is not in the list is optional.

**Each entry is a code and carries no prose.** `field` is the key as the record
spells it. `rule` is the code that `errors[].rule` carries when the server
refuses the save (HA9). The client writes the sentence that the person reads.

**A field with no value is sent as `null`, and is never omitted.** Each listed
field is then a key of the record. A value can also be missing inside an object
or a list. The entry then names the record's own key for that object or list.

**The list comes from the rule that refuses the save.** One function answers
both questions. If somebody maintained a second list by hand, it would disagree
with the refusal the first time that one of them changed. The person would then
fill in every field that the form names, and the server would still refuse the
save.

**Some records are saved in parts and sent as a whole.** Each part can be saved
without the rest, so no save refuses the record. The list then contains the
values without which the server refuses the request that sends the whole
record.

**The list is for the caller who reads the record.** It does not contain a
value that this caller cannot set now. A caller who can only read the record
gets an empty list.

**The column stays nullable while saved records lack the value.** The absent
case is real. [`025-structured-data.md`](025-structured-data.md) SD10 sets that
condition for a nullable column. The server requires the value on each save. A
default that nobody chose is not written to fill the gap. Such a default hides
the missing value from the person who knows it.

A list of records does not carry `_meta` on each item, unless the client edits
an item in place.

## The Artifacts

Under [`000-platform.md`](000-platform.md) PC3, the files of this contract are
in [`contracts/http/`](../contracts/http/):

- **`problem.schema.json`** is the schema of the RFC 9457 error format with the
  profile of HA3. It refers to the observability contract for `request_id` with
  a `$ref`.
- **`problem-types.json`** is the register. It lists the types that a standard
  pins, and the statuses that are answered with `about:blank`.
- **`problem-type-declaration.schema.json`** is the schema of the declaration
  of HA9, in which a service lists its own types. A tool finds the declaration
  in a repository by its fixed name.
- **`pagination.schema.json`** contains the cursor envelope, which a whole list
  also uses, and the page-number envelope.
- **`corpus.json`** contains the conformance test cases. Its validity cases
  test values against each of the three schemas above: the error format, the
  declaration and the pagination envelopes. Its behavioural cases state what a
  live service must do.

The behavioural cases in `contracts/http/` include these:

- The same idempotency key returns the first response again, and the work is
  not repeated.
- A `429` carries `Retry-After`.
- An unknown route answers with problem+json, and not with the HTML error page
  of a framework.
- Every type that a service answers is pinned or declared, with the declared
  status and title.

The files of HA10 are in [`contracts/records/`](../contracts/records/). They
are separate, so a product that serves no record for editing has no case to
answer.

- **`record.schema.json`** is the schema of a saved record with its `_meta`.
- **`corpus.json`** contains validity cases for the schema and behavioural
  cases for the server. The server refuses the save for exactly what `missing`
  names. The file also contains the cases for the client, which belong to
  [`090-web-client.md`](090-web-client.md) WC9.

## Decisions

Each entry names an alternative that was considered and rejected, and states
the reason.

These alternatives concern how a collection is paged (HA4):

- **One endpoint that accepts both `cursor` and `page`.** Its response then has
  two shapes, and every client has to handle both or guess. A request that
  carries both parameters has no correct answer.
- **Cursor paging alone, for every collection.** A person who works through a
  table then has no total and cannot go directly to a page. A product that
  needs them builds its own form, and no two products build the same one.
- **Page numbers alone.** A sync that reads page by page misses a row each time
  that an earlier row is deleted. The sync still reports success.

These alternatives concern the idempotency key (HA6):

- **A server that also accepts the bare, unquoted key.** A client that sends
  the bare key would never learn that it breaks the draft. Each server would
  also need a second parser for one header. Refusing the key costs a client one
  correction, which it finds on its first request.
- **A `422` for a key in a form that is not permitted.** A wrong key is a
  defect in the client's generator, whatever its shape. The draft answers a
  missing key with `400`. With one type for every key that the server cannot
  accept, the caller has one case to handle.

These alternatives concern versions (HA5):

- **A new version for every breaking change, whoever calls the API.** When the
  product releases every client, no caller needs the old version. The product
  still has to build it, test it and remove it.
- **No version prefix until an outside caller arrives.** To add the prefix is
  then a breaking change itself. A prefix that is present from the start costs
  nothing.

These alternatives concern errors, codes and missing values (HA3, HA9 and
HA10):

- **A numeric error code (errno) beside `type`.** RFC 9457 makes `type` the
  identifier of a problem, and PC2 takes the published standard first. A number
  beside it is a second identifier for one class, and two identifiers can
  disagree. A number also needs one authority that allocates it across every
  service. The base already keeps the URIs of one product separate from those
  of another. A person can read a slug in a log line or a screenshot without a
  lookup table.
- **One base for every product, fixed in this standard.** Consider a product
  that is built for another organisation. Its errors would then name a domain
  that its owner does not control. An internal product and a public one could
  not have different bases. HA3 lets each organisation choose a default base,
  and it leaves the choice to each product.
- **A base that never changes.** A product can become public or change owner.
  Its errors would then always name the wrong domain. A change of base is rare,
  and HA3 requires a reason for it.
- **A default base in the library.** A product that forgets the setting would
  release the default. A failure at start-up costs one restart. A change to a
  released base costs every client a change.
- **A service segment that the library adds to the base.** A product with one
  service would carry a segment that tells a caller nothing. A product that
  wants a segment writes it in its base.
- **A `code` member that repeats the slug.** It is a copy of `type` inside the
  same error. One client can read the first, and one log query can read the
  second. They disagree the first time that a service writes different values.
- **A narrower type that is split out of a class.** The first type would then
  mean less than before. A caller that chose its action from that type would
  lose the branch, and nothing would fail. A member adds the distinction and
  leaves the type unchanged.
- **Deleting the entry of a type that the service no longer answers.** The slug
  would then be available again. A caller, a dashboard or a runbook can still
  contain the code. It would then interpret the new failure as the old one.
- **JSON:API for HA10.** It has a `meta` member. It also puts every resource in
  its own envelope, with its own media type. Every response would have to
  change, only to carry one list.
- **HAL for HA10.** It reserves `_links` and `_embedded` beside the fields, and
  `_meta` has the same form. HAL states nothing about a missing value.
- **The `required` keyword of the JSON Schema that a service publishes.** It
  states what a type requires. It does not state what this record lacks, or
  what this caller can set. The client would have to run the server's rules a
  second time.
- **`missing` as a key of its own beside the fields.** A record can have a
  field with that name. A second statement about the record would need a second
  reserved name.
- **An empty value that is interpreted as a missing one.** An optional field is
  empty in the same way. The form would ask for a value that nobody needs.
- **The types as an enum in the OpenAPI document alone.** Each repository
  chooses the path of that document, so no gate can find it (PC7). An enum also
  has no place for a status, a title or a retired mark.
