# Service interfaces: protocol selection and HTTP conventions

## Why this exists

Most products expose an interface to other programs. Without a standard, each
product chooses its own protocol, error format, pagination method and
versioning practice. The cost falls on the developer who writes the second
client. That developer must handle a different error format for each service. A
retry that is safe with one service can charge a customer twice with another.

This standard makes those choices once. It adopts RFC 9457 for the format of an
error and OpenAPI for the description of an interface. It also pins the choices
that both of them leave open.

## The rules

### HA1. The protocol is chosen for the interaction, and HTTP is the default

Kind: **trade-off**

**HTTP with JSON is the default, and every other choice needs a reason a
reviewer can hear**. Not because it is fastest; it is not. HTTP is the only
option every consumer, proxy, load balancer, debugger and support engineer
already understands. And the rest of the shared contracts are written
against it: the error envelope, the id vocabulary, trace propagation,
readiness, the audit trail. Leaving HTTP means leaving those and rebuilding
them.

| Interaction | Protocol | Why, and what it costs |
|---|---|---|
| Request/response: any public, partner or browser-facing surface | **HTTP/REST + JSON** | The default. Universally consumable, `curl`-debuggable, no codegen for the consumer, and every shared contract already applies. |
| Request/response between internal services, high volume or strongly typed | **gRPC** | Binary protobuf, generated clients, real streaming. **Requires HTTP/2 end to end.** Costs: not browser-native (needs a proxy and grpc-web), opaque on the wire to anyone debugging, and a schema pipeline to own. Admitted **service-to-service only**. |
| Server pushes to client, one direction | **SSE** | Plain HTTP: it inherits authentication, proxies, the error envelope, observability and automatic reconnection for free. **Requires HTTP/2 to survive contact with a real browser** (see below) **and OpenAPI 3.2 to be describable** (HA2). |
| Both ends push, low latency, genuinely conversational | **WebSocket** | Full duplex. Costs are large and listed below. |
| Fire-and-forget, durable, retried | **Not a synchronous protocol at all**: the [messaging standard](055-messaging.md)'s envelope. |

**HTTP/2 is a prerequisite for gRPC and SSE, not an interface**.

- **gRPC requires HTTP/2.** Not as an optimisation: its streaming modes and
  its status trailers have nowhere to live in HTTP/1.1's exchange model.
  Choosing gRPC is choosing HTTP/2 whether anyone writes that down.
- **SSE requires HTTP/2 to be usable at all in a browser**. Over HTTP/1.1
  each open event stream holds one of the browser's **six** connections
  *per domain, counted across every tab*. So a user with a few tabs open
  has starved the origin, and the next ordinary `fetch` blocks behind an
  event stream. Over HTTP/2 the streams multiplex and the negotiated
  ceiling defaults to **100**;
  [MDN documents both numbers](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events).
- **Full duplex over plain HTTP**, a client streaming a request body while
  reading the response body, is not expressible in HTTP/1.1 at all. An
  interaction that genuinely needs it needs HTTP/2 or a WebSocket, and that
  requirement belongs in the reason a repository writes down.

**HTTP/2 has to reach the service, not just the edge**. A load balancer that
terminates HTTP/2 and forwards HTTP/1.1 on the internal hop breaks gRPC
outright. It also silently reimposes the six-connection cap on SSE, while
every local test passes, because the developer's browser spoke to the
process directly. A repository serving gRPC or SSE states in its
**Conventions** where HTTP/2 is terminated. It also confirms the backend hop
carries it; inside a cluster the usual answer is h2c.

**SSE before WebSocket, unless the client genuinely needs to push**.

A WebSocket has no status codes, so the error envelope (HA3) does not apply
and each application invents its own. It cannot carry an `Authorization`
header from a browser. So authentication becomes a bespoke first-message
handshake or a token in a query string, which means in the URL and in the
access logs. It is stateful, so horizontal scaling needs sticky sessions or
a pub/sub backplane. It defeats ordinary HTTP caching and observability.
Reconnection, which SSE gives you in the browser for free, becomes yours to
write and yours to get wrong.

None of that means never. It means a WebSocket is justified by the client
needing to *send* at low latency: a collaborative editor, a terminal, a
live cursor. It is not justified by the server needing to send, which SSE
already does. A repository choosing one states the reason in its
**Conventions**.

**Leaving HTTP never leaves the standards.** Whatever the protocol, the
shared contracts still bind. Trace context propagates
([`040-observability.md`](040-observability.md) OC1): in gRPC metadata, in
the WebSocket message envelope, in the SSE request that opened the stream.
Identifiers keep their formats ([`020-identifiers.md`](020-identifiers.md)).
Failures still state a reason rather than the fact of failure
([`030-service.md`](030-service.md) SC2). And a protocol without a native
error envelope defines one in its message schema rather than doing without.

### HA2. The API is described by a committed OpenAPI document

Kind: **convention**

Every HTTP API carries an OpenAPI document, committed in the repository at a
stable path, describing every endpoint it serves. **3.1 is the floor, and a
service that serves SSE uses 3.2.**

3.1 rather than 3.0 for one concrete reason: 3.1's schema dialect *is*
JSON Schema 2020-12, the dialect every contract under
[`contracts/`](../contracts/) already speaks. That makes the shared
`$defs` (a timestamp, a public id, a money value) referenceable from
an API description instead of transcribed into it. A transcribed schema is
a copy that drifts.

**3.2 where there is a stream, for the same reason HA1 requires HTTP/2
there.** [OpenAPI 3.2](https://spec.openapis.org/oas/v3.2.0.html)
added sequential media types and `itemSchema`. That is
what lets a description say *what each event on a `text/event-stream`
looks like*. In 3.1 the best available description of an SSE endpoint is
that it returns a string. So the events, the actual payload, the part a
client must parse, go undescribed and ungenerated.

3.2 is not the blanket default because tooling has not uniformly caught up.
Generator support across the ecosystem is still maturing, and a
non-streaming API gains nothing from it that is worth that risk. Tying the
version to the capability that needs it keeps the conservative default
without leaving a hole. 3.1 is a floor, not a ceiling.

Whether the document is handwritten or generated from code is a per-stack
choice and belongs in a repository's **Conventions**. What is not a choice:
it exists, it is committed, and **it matches the running service**. A
description that has drifted from its implementation is worse than none,
because clients are generated from it.

#### A library describes the endpoints it defines

A library that defines endpoints and serves none on its own still carries
an OpenAPI fragment for them. The fragment is the base definition of those
endpoints. It is committed in that library, beside the implementation.

A service that mounts the endpoints copies the fragment into its own
document. It rewrites the path prefix to the prefix it mounts. It rewrites
the server URL to the address it serves. It omits an operation it does not
mount. The service document is what matches the running service. The
fragment is what every copy starts from.

The identity routes are
[`contracts/auth/identity.openapi.yaml`](../contracts/auth/identity.openapi.yaml).
The paths there are `/api/v1/me`, `/api/v1/me/grants` and
`/api/v1/me/active`. Bodies `$ref` the auth and http schemas rather than
restating them.

### HA3. Errors are RFC 9457 problem+json, profiled

Kind: **convention**

Every error response, every one, from every endpoint, is
`application/problem+json` per [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457),
in the shape
[`contracts/http/problem.schema.json`](../contracts/http/problem.schema.json)
defines. The profile:

| Member | Required | What this standard pins |
|---|---|---|
| `type` | yes | A **stable URI identifying the error class**: the product's base, a slash and the slug, as in `https://example.com/problems/out-of-credit`. RFC 9457 does not require it to resolve. `about:blank` is admitted only where the status code alone is the whole story. |
| `title` | yes | Stable, human-readable, the same string for every instance of that `type`. It names the class, so it groups. |
| `status` | yes | The HTTP status code, repeated in the body so a logged or forwarded envelope stays complete. |
| `detail` | yes | **This instance's specific reason**, following the reason-giving rule of [`030-service.md`](030-service.md) SC2: which value, which rule, which limit. Never the bare class again, never a stack trace. |
| `instance` | where one exists | A URI for the specific occurrence: typically the request path. |
| `request_id` | yes | Extension member, the `request_id` from [`040-observability.md`](040-observability.md) OC2. It is what turns a screenshot of an error into a log query. |
| `errors` | for validation failures | Extension array, one entry per rejected field: `field`, `rule`, `message`. A client that must highlight three bad inputs cannot do it from prose. |

**`type` is a contract, `detail` is a courtesy.** Clients branch on `type`
and status; humans read `detail`. A service that changes `detail` wording
is free to. One that changes what `type` means has broken its clients, and
per PC6 that is a new `type`, not an edited one. HA9 says what a program
reads from a failure, and how a `type` stays fixed.

**The base belongs to the product that answers.** It is an absolute `https`
URI, its path included. It has no query, no fragment and no trailing slash.
The product gives it once, where it sets up its platform library. No library
names a domain. A library has no default: a product that gives no base fails
at start-up, and the failure says why.

**An Aurum Alpha product has a default base.** It is
`https://errors.aurumalpha.com/<product>`. A product that only Aurum Alpha's
own people use can take `https://errors.aurumalpha.dev/<product>` instead. A
product built for a client takes a base on the client's domain. The choice is
each product's, so the library takes the base as a setting.

**The base is part of every code.** Every environment uses the same one, so a
failure has one identifier in staging and in production.

**A base can move, for a reason.** A product that goes from internal to
public is one, and a product that changes owner is another. The pull request
that moves it states the reason. The move takes every type the product
answers at once, and its own clients move in the same change. Each slug stays
as it was, and HA9 holds it.

**Services that share a base share one set of slugs.** A slug then names one
failure across all of them. A service that needs a set of its own puts a
segment in its base, as in `https://example.com/problems/billing`.

**A slug can be pinned by a standard** where clients of several products
branch on one class, so that each does not invent a spelling. The first is
`entitlement-required`, a `403` whose `errors` name the capability or metric
the tenant's plan lacks, under the [billing standard](075-billing.md) BL4.
The route guard of [`070-rbac.md`](070-rbac.md) RB11 writes two more. A
refusal is `forbidden`, a `403`. A refusal the guard could not record is
`audit-failed`, a `500` ([`080-audit.md`](080-audit.md) AE8). Every binding
writes both with the register's title and status.

A product's refusal hook can answer a refusal with a type of its own (RB11).

**The pinned types are a register.**
[`contracts/http/problem-types.json`](../contracts/http/problem-types.json)
lists every slug a standard pins, with its status, its title and the rule that
pins it. RFC 9457 section 4 asks a problem type to state those three, and the
register is where this standard states them. A type that ends in a pinned slug
carries the register's title and status, under every base. A slug
absent from the register is the service's own, and that service declares it
(HA9).

**A client compares the whole `type`.** RFC 9457 section 3.1.1 makes the whole
URI the identifier. A client knows the base of the product it calls, so it
compares that base and the slug together. The same slug under another base is
another product's type.

**The statuses answered `about:blank` are in the register too.** Its
`about_blank` list names each status where the code is the whole story. They
are an unrouted path, an unserved method, a body or a query over the bound,
and an undeclared media type. They are also a rate limit, and a server
temporarily unable to handle the request. Each keeps the meaning its RFC
gives the status.

A binding or an edge answers one of them as `about:blank`, with the status
phrase as the title, per RFC 9457 section 4.2.1. No service invents a slug for
one. A class of a service's own with one of those statuses, such as a resource
that does not exist, keeps its own type.

SC2's redaction rule applies.

### HA4. A collection is paged in the form its reader needs

Kind: **trade-off**

A collection endpoint serves one of three forms. Who reads the list decides
which one.

| Form | Use it when | Do not use it when | What it costs |
|---|---|---|---|
| **Cursor**, the default | A program reads the whole set: a sync, an export, another service. The list is a feed or an endless scroll. The set is large, or is written to all the time. | A person needs the total, or a jump to a page. | No total and no jump. The reader moves forward one page at a time. |
| **Page number** | A person works through a table. They see the total, jump to a page, and come back to it by its address. Filters keep the set to a size a person can work through. | A program must see every row once. The list is a feed. The set has no practical limit. | A row can repeat or be missed when the set changes between two pages. Each request pays for a count, and a deep page is slow. |
| **Whole list** | The set is small by design, such as roles or plans. Or a required filter bounds it, such as one calendar month. | The set grows with use, such as users or invoices. | The whole set on every read. |

**Where none of these settles it, use the cursor.** Its costs are visible on
the first day. The cost of a page number is a missed row, and nothing reports
one.

**Some lists are read by a person and by a program.** One cursor endpoint
serves both where the person needs no total and no jump. Otherwise the table
takes page numbers, and the program gets an endpoint of its own.

Four things hold for every form:

- **The order is total.** The sort ends in a unique key. Two rows with the
  same date otherwise change places between requests.
- **The endpoint states its form in its OpenAPI document** (HA2). Moving a
  released endpoint to another form is a breaking change (HA5), with the one
  exception below.
- **A paged endpoint states its default and maximum `limit`.** It clamps an
  over-large one rather than refusing it.
- **A repository that serves page numbers names those collections in its
  Conventions**, with the reason.

#### Cursor

The endpoint accepts `?limit=&cursor=` and returns
`{ "data": [...], "next_cursor": string|null }`. The cursor is **opaque**: the
server generates it, the client echoes it, and nobody parses it, as an
identifier is opaque under [`020-identifiers.md`](020-identifiers.md) IP3. A
client that decodes a cursor has coupled itself to a query plan.

`next_cursor: null` means the end, unambiguously. An empty `data` array
with a non-null cursor is legal and does not mean the end. Filtering can
empty a page.

#### Page number

The endpoint accepts `?limit=&page=` and returns
`{ "data": [...], "page": 3, "limit": 50, "total": 1204 }`. The first page is
page 1. `limit` is the one the server applied, after the clamp. `total` is
every row the filter matches, so a client can work out the last page.

A page past the end is a `200` with an empty `data` and the true `total`. Rows
were deleted while the person was reading, and that is not an error.

**The endpoint states the deepest row it serves, 10,000 by default.** A
request past that depth is a validation error (HA3). A person that deep in a
table needs a filter, and a program that deep needs a cursor.

#### Whole list

The endpoint takes no paging parameter. It returns the cursor envelope with
`next_cursor: null`, and states the largest size it returns.

When the set outgrows that size, the endpoint starts to page by cursor. That
change breaks no client, because a client already reads until `next_cursor` is
null.

### HA5. One major version in the path, and change is additive until it cannot be

Kind: **convention**; additive change: **requirement**

The major version is a path prefix: `/v1/…`. It appears from the first
endpoint. Retrofitting a version onto an unversioned API means breaking
every client once to gain the ability to never break them again.

Change is **additive by default**, per PC6: new optional fields, new
endpoints, new enum members a client can ignore. None of those bump the
version. A removed field, a narrowed type, a changed meaning or a new
required request field is breaking. Where the API has an outside caller,
breaking means `/v2/` alongside `/v1/`. The API's documentation states the
deprecation window before `/v1/` stops answering.

**The version protects a caller the product does not release.** That caller
is an outside caller: a third party, a partner, or another product. It
releases on its own schedule, and the product cannot change its code. Two
versions give it time to move.

**An API with no outside caller can break under the version it has.** Only the
product's own clients call it. The product releases both sides, so it changes
them together. A second version there has no reader. The path keeps its
`/v1/`, because the API can gain an outside caller later.

**An old copy of the product's own client can still be running.** An open
browser tab and an installed app are two. The server refuses a request it no
longer accepts, with a code (HA9), and the client shows that refusal. The
server never accepts such a request and does the wrong thing with it.

**The repository states in its Conventions that its API has no outside
caller.** The statement ends with the first outside caller. From then, every
part of this rule applies to each endpoint that caller reaches.

Minor and patch versions do not appear in the path. The build's version is
already reported by [`030-service.md`](030-service.md) SC5, which is where
"exactly which code answered me" belongs.

### HA6. Mutating endpoints accept an idempotency key

Kind: **requirement**

Every non-idempotent endpoint accepts an **`Idempotency-Key`** request
header: a `POST` that creates, anything that charges, sends, or dispatches.
The header's value is a client-generated key in a form
[`020-identifiers.md`](020-identifiers.md) IP7 admits: a UUIDv4 by default.
It is a header rather than a body field. It is metadata about the request,
and a header survives a body the server never parses.

The field is the one `draft-ietf-httpapi-idempotency-key-header` specifies:
an RFC 9651 Item whose value is a String, quoted on the wire. A client
sends that form: `Idempotency-Key: "<uuid>"`, where `<uuid>` is the key.
The key is the String's content, without the quotes.

A key the server cannot accept answers **`400` `malformed-idempotency-key`**.
Three cases reach it:

- a field that does not parse as an RFC 9651 Item;
- a value that is not a String, such as a bare, unquoted UUID;
- a String in a form IP7 does not admit.

The draft makes the String a MUST. A client that sends the bare form learns
so on its first request, in any environment.

**A stored key belongs to the caller that sent it.** The store's key is the
authenticated caller, inside its tenant, and the key. Two callers that send
one key have sent two keys, and neither is ever answered with the other's
outcome. The draft's security section asks for
this composite key. Without it, a key another caller guesses, rebuilds or
reads in a log replays that caller's response.

The server stores the key against the outcome for a **stated window**,
named in the endpoint's documentation. A repeat within that window
**returns the original response**, the same status and the same body,
without performing the work again. A repeat with the same key but a
*different* request body is a client defect and answers `422` with a `type`
naming the conflict. Silently serving the first response to a second,
different request is worse than refusing.

This exists so that HA7's retries are safe by contract rather than by luck.
A network timeout tells a client nothing about whether the work happened.
Without a key its only options are to risk a double charge or to abandon a
request that could well have succeeded.

### HA7. Backpressure is stated, and retries are bounded

Kind: **requirement**

A service under load answers **`429` with `Retry-After`**, always both. A
`429` without `Retry-After` tells a client to back off by an amount it must
guess, and every client guesses differently and wrongly. A service that is
temporarily unable answers `503`, with `Retry-After` where the duration is
knowable.

RFC 6585 lets a `429` omit `Retry-After`. This standard does not, because a
service refusing for a rate always knows when the caller's budget returns. A
refusal whose end the server cannot know is not a rate limit. It is `503`
when the service is overloaded, and `403` when the caller is refused
outright.

Clients retry **only** requests that are idempotent by method (`GET`,
`PUT`, `DELETE`) or carry an idempotency key (HA6). They retry with
**exponential backoff plus jitter**, a stated maximum attempt count, and an
overall deadline. Jitter is not decoration: without it a hundred clients
that failed together retry together, and the retry storm is the second
outage.

`Retry-After`, where present, wins over the client's own backoff
calculation. A server that says four seconds knows something the client's
exponent does not.

### HA8. Wire field names are snake_case, and the rule stops at the wire

Kind: **convention**

Every field name in a JSON request or response body, and every query
parameter name, is `snake_case`. Headers keep HTTP's own convention
(`Idempotency-Key`, `Retry-After`), because the surrounding standard
governs a header rather than this one.

This is the house convention holding, not a new choice. The
[observability standard](040-observability.md) already fixes snake_case for
the context vocabulary. Log lines, audit events, job envelopes and SQL
identifiers are all snake_case already. One spelling therefore covers a
service's database, its log lines, its events and its API. Deviating on
this one surface is what would need the argument.

**One key starts with an underscore, and it is `_meta`** (HA10). No field name
starts with one, in a request or in a response.

**The rule binds the bytes, never the identifier in source code**. A Go
server writes `CreatedAt string` with `json:"created_at"`: the field
follows
[go.dev's initialisms rule](https://go.dev/wiki/CodeReviewComments#initialisms),
and the tag follows this contract. A PHP or TypeScript server maps at its
serialization boundary the same way. A TypeScript client generates its types
from the OpenAPI document (HA2), so nobody hand-writes `created_at`. The
cost of the convention lands on the frontend, and generation removes it. A
repository wanting camelCase in its own code generates that mapping from the
same source rather than transcribing a parallel type by hand.

### HA9. A failure carries a code, and the code never changes

Kind: **requirement**

A program that handles a failure needs one thing that stays the same. Prose
is not that thing. A service rewords it, translates it and redacts it
([`030-service.md`](030-service.md) SC2), and each change is correct. A
caller that matched the old words then takes the wrong branch, and no test
fails when it does.

**The code is the problem `type`.** RFC 9457 section 3.1.1 makes it the
problem's primary identifier. Its last segment, the slug, is the short form
a person quotes. A program reads four things from a failure:

| A program reads | To learn |
|---|---|
| `status` | the class of the failure, which is all it has for a type it does not know |
| `type` | which failure this is |
| `errors[].field` and `errors[].rule` | which input was refused, and by which constraint |
| a member the type carries | a value the handling needs: a limit, a time, an id |

**`title`, `detail` and `errors[].message` are prose for a person.** No
program compares them, searches them or takes a value out of them. RFC 9457
section 3.1.4 says a consumer does not parse `detail`, and names extension
members as the way to carry a value. Section 3.1.3 calls `title` advisory.

**Two failures a caller handles differently are two types.** A service that
answers one type for both leaves the caller only the prose. That is a defect
in the service, and the service repairs it. The caller does not read the
text while it waits.

**A value a caller needs is a member, never a phrase.** A limit, a retry
time and a conflicting record's id are extension members. The type's
declaration names each one under `carries`. A caller that would take a
number out of `detail` is owed a member.

**A code is immutable from the first release that answers it.**

- **It is never renamed.** A new spelling is a new code. A base that moves
  under HA3 takes every type with it, and renames no slug.
- **Its meaning never changes.** It does not widen, narrow or move. A
  different meaning is a different type.
- **Its status never changes.** A type answers with one status.
- **It is never removed, and never used again.** A type the service no
  longer answers keeps its entry in the declaration, marked `retired`. A
  retired slug never names another failure. A new major version (HA5) does
  not free it.

`errors[].rule` is a code of the same kind, and is held the same way.

**A released class that proves too coarse gains a member.** A narrower type
would change what the first one means. The service adds a member with a
closed set of values instead. A caller written before the member still
handles the class.

**A new type is an additive change** under HA5. It is additive because every
caller handles a type it does not know by its status.

**Each service declares its codes.** A service commits
`problem-type-declaration.json` at the root of the directory that holds it
([`000-platform.md`](000-platform.md) PC7). The shape is
[`contracts/http/problem-type-declaration.schema.json`](../contracts/http/problem-type-declaration.schema.json).
The file lists every type of the service's own, with its status, its title
and the members it carries. A slug the register pins is not repeated there.
The declaration and the register together are every code the service
answers.

The declaration does two jobs. A client takes its set of codes from it, so a
misspelt code fails a type check. A gate compares it with the default
branch, so a removed or changed code fails a build.

**A failure outside HTTP carries a code too.** A stream event or a message
can report one. It carries a code and its prose, in the envelope HA1 has
that protocol define. That code is immutable, as a type is.

**Text from an upstream is classified once, inside the service.** Some
upstreams answer prose and no code. The adapter that calls such an upstream
reads its text in one place, and maps it to a type of the service's own. The
upstream's words reach a caller only as `detail`.

### HA10. A saved record says which required values it lacks

Kind: **convention**

A product can start to require a value after records without it are saved. A
client that loads such a record sees an empty value. An optional field is
empty in the same way, so the client cannot tell the two apart. Only the
server knows, and it says so in the record.

**A response that carries one saved record for editing carries `_meta`.** The
shape is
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

**`_meta` holds what the server says about the record.** Every other key is a
field of the record. HA8 keeps the underscore for this one key, so a field
called `missing` stays a field. A new statement about the record is a new
member of `_meta`, never a second reserved key. A client ignores a member of
`_meta` it does not know.

**`missing` lists each required value the saved record lacks.** It is always
present, and it is empty when the record lacks none. An empty field that is
not in the list is optional.

**Each entry is a code, and carries no prose.** `field` is the key as the
record spells it. `rule` is the code that `errors[].rule` carries when the
save is refused (HA9). The client writes the sentence.

**A field with no value is sent as `null`, never left out.** Each listed
field is then a key of the record. A value missing inside an object or a list
is named by the record's own key for that object or list.

**The list comes from the rule that refuses the save.** One function answers
both questions. A second list, kept by hand, disagrees with the refusal the
first time one of them changes. The person then fills in every field the form
names, and the save is still refused.

**Some records are saved in parts and sent as a whole.** Each part saves
without the rest, so no save refuses the record. The list is then what the
sending is refused for.

**The list is for the caller who reads the record.** A value that caller
cannot set now is not in it. A caller who can only read the record gets an
empty list.

**The column stays nullable while saved records lack the value.** The absent
case is real, as [`025-structured-data.md`](025-structured-data.md) SD10 asks.
The server requires the value on each save. A default that nobody chose is
not written to fill the gap. It hides the missing value from the person who
knows it.

A list of records does not carry `_meta` on each item, unless the client edits
an item in place.

## The artifacts

Per PC3, under [`contracts/http/`](../contracts/http/):

- **`problem.schema.json`**: the profiled RFC 9457 envelope, `$ref`-ing the
  observability contract for `request_id`.
- **`problem-types.json`**: the register of the types a standard pins, and
  of the statuses answered `about:blank`.
- **`problem-type-declaration.schema.json`**: HA9's declaration of a
  service's own types, found in a repository by its fixed name.
- **`pagination.schema.json`**: the cursor envelope, which a whole list also
  uses, and the page-number envelope.
- **`corpus.json`**: validity cases for both, plus behavioural cases a live
  service must satisfy. The same idempotency key replays rather than
  repeats. A `429` carries `Retry-After`. An unknown route answers
  problem+json rather than a framework's HTML error page. Every type a
  service answers is pinned or declared, with the declared status and title.

HA10's artifacts are under [`contracts/records/`](../contracts/records/). A
product that serves no record for editing then has no case to answer.

- **`record.schema.json`**: a saved record with its `_meta`.
- **`corpus.json`**: validity cases for the shape, and behavioural cases for
  the server. The save is refused for exactly what `missing` names. The
  client's cases are there too, for
  [`090-web-client.md`](090-web-client.md) WC9.

## Decisions

- **One endpoint that accepts both `cursor` and `page`.** Its response then
  has two shapes, and every client handles both or guesses. A request that
  carries both parameters has no right answer.
- **Cursor paging alone, for every collection.** A person working a table then
  loses the total and the jump to a page. A product that needs them builds its
  own form, and no two products build the same one.
- **Page numbers alone.** A sync that walks page numbers misses a row each time
  an earlier one is deleted. It reports success.

- **A server that also accepts the bare, unquoted key.** A client that sends
  it would never learn it breaks the draft. Each
  server would carry a second parser for one header. Refusing it costs a
  client one fix, found on its first request.
- **A `422` for a key in an unadmitted form.** A wrong key is a defect in the
  client's generator, whatever its shape. The draft answers a missing key
  with `400`. One type for every key the server cannot accept gives the
  caller one thing to handle.

- **A new version for every breaking change, whoever calls the API.** Where the
  product releases every client, no caller needs the old version. The product
  still builds it, tests it and removes it.
- **No version prefix until an outside caller arrives.** Adding the prefix is
  then a breaking change itself. A prefix that is there from the start costs
  nothing.

- **A numeric errno beside `type`.** RFC 9457 makes `type` the identifier of
  a problem, and PC2 takes the standard protocol first. A number beside it
  is a second identifier for one class, and two identifiers can disagree. A
  number also needs one allocator across every service. A URI is already
  namespaced by its base. A slug reads in a log line and a
  screenshot without a lookup table.
- **One base for every product, fixed here.** A product built for a client
  then answers with a domain its owner does not hold. An internal product and
  a public one could not differ. HA3 names a default and leaves the choice to
  the product.
- **A base that never changes.** A product goes public, or changes owner. Its
  errors would then name the wrong domain for good. A move is rare, and HA3
  asks for its reason.
- **A default base in the library.** A product that forgets the setting
  releases the default. A start-up failure costs one restart. Moving a
  released base costs every client a change.
- **A service segment the library adds.** A product with one service carries a
  segment that tells a caller nothing. A product that wants one writes it in
  its base.
- **A `code` member that repeats the slug.** It is a copy of `type` inside
  the same envelope. A client that reads one and a log query that reads the
  other disagree the first time a service writes them apart.
- **A narrower type split out of a class.** The first type would then mean
  less than it did. A caller that branched on it loses that branch, and
  nothing fails. A member adds the distinction and leaves the type whole.
- **Deleting the entry of a type the service no longer answers.** The slug
  would then be free. A caller, a dashboard or a runbook that still holds
  the code would read the new failure as the old one.
- **JSON:API for HA10.** It has a `meta` member, and it wraps every resource in
  its own envelope with its own media type. Every response would change to
  carry one list.
- **HAL for HA10.** It reserves `_links` and `_embedded` beside the fields,
  which is the form `_meta` takes. It says nothing about a missing value.
- **The `required` keyword of the JSON Schema a service publishes.** It says
  what a type requires. It does not say what this record lacks, or what this
  caller can set. The client would run the server's rules a second time.
- **`missing` as a key of its own beside the fields.** A record can have a field
  of that name. A second statement about the record would need a second
  reserved name.
- **An empty value read as a missing one.** An optional field is empty in the
  same way. The form would ask for a value nobody needs.
- **The types as an enum in the OpenAPI document alone.** That document's
  path is each repository's own, so no gate can find it (PC7). An enum
  also has no place for a status, a title or a retired mark.
