# Rate Limiting a Route in the Service

A service limits its own unauthenticated and authentication routes with a
limiter that it takes from its platform module. A *platform module* is the
library that contains the functions that services share, in one programming
language. A service adds the limiter to a route in one line.

The service always applies an account limit itself. An *account limit* is keyed
by who the caller is, which means that each caller has a separate count. A
*network limit* is keyed by the client address. The service applies a network
limit wherever a request can reach it without passing through an edge. The
*edge* is the proxy or gateway that receives requests before the service does.

## Status

`planned`.

## What It Answers

| Rule | What this design takes from it |
|---|---|
| [085 SB5](../standards/085-security-baseline.md) | Which routes are limited, what each one is keyed by, and the default limits. A network limit is at the edge when every request passes through it, and in the server otherwise. An account limit is in the server. The refusal has the form that HA7 defines. |
| [050 HA7](../standards/050-http.md) | `429` with `Retry-After`, always both. `503` when the service is temporarily unable to answer. |
| [050 HA3](../standards/050-http.md) | The RFC 9457 error format with `request_id`. A rate limit is answered with the type `about:blank`, as [`contracts/http/problem-types.json`](../contracts/http/problem-types.json) states. |
| [080 AE10](../standards/080-audit.md) | The client address. It is the socket peer, unless the peer is the edge that `TRUSTED_PROXY` declares. |
| [020 IP6](../standards/020-identifiers.md) | The period of a limit is an ISO 8601 duration. |
| [020 IP2](../standards/020-identifiers.md) | A principal is counted by the public id of the user's row, and never by a provider subject. |
| [060 AU9](../standards/060-auth.md) | The anonymous principal and the link principal, which are counted by address. |
| [075](../standards/075-billing.md) | The quota of a plan is metering, so a tenant limit is never a quota. |
| [032](../standards/032-secrets.md) | The key that hashes a counter is a secret. The product declares it and passes it in. |
| [030 SC2](../standards/030-service.md) | A failure of the store is one log line, which contains the complete cause. |
| [090 WC5](../standards/090-web-client.md) | `POST /api/client-errors` has one limit like any other, at one request a second for each address. |

| Specification | What this design takes from it |
|---|---|
| RFC 6585 section 4 | The `429` status. A cache never stores a `429`, and `Cache-Control: no-store` already says so. |
| RFC 9110 section 10.2.3 | `Retry-After` in its delay-seconds form, which is a non-negative whole number of seconds. |
| RFC 9110 section 15.6.4 | `503 Service Unavailable`, for a server that is temporarily unable to handle the request. The RFC permits a 503 to contain `Retry-After`, and does not require it. |
| RFC 9457 section 4.2.1 | `about:blank`, with the status phrase as the title: `Too Many Requests`. |
| RFC 2104 | HMAC, so that a counter key never contains the value that it counts. |
| RFC 4291 sections 2.5.4 and 2.5.5.2 | An IPv6 client holds a /64 prefix, and an IPv4-mapped address is an IPv4 address. |
| RFC 5952 | The one text form of an IPv6 prefix, so that every language derives the same key. |
| ITU-T I.371, the generic cell rate algorithm | The counting rule. It is not an RFC, and none of the HTTP RFCs defines a counting rule. |
| draft-ietf-httpapi-ratelimit-headers | Nothing, while it is a draft. The members of a limit correspond to its quota, window and partition key. Adopting the draft later is therefore one option. |

## How It Works

### A Limit Is Declared

A limit is data that the route holds. It is never code that the route contains.

| Member | Meaning |
|---|---|
| `name` | The name in snake case, unique in the service. It names the counter and appears in the log. |
| `count` | The number of requests that the period admits. |
| `period` | An ISO 8601 duration, such as `PT1M`. |
| `burst` | The number of requests that can arrive at once. When it is absent, its value is `count`. |
| `key_by` | The one part by which a caller is counted: `address`, `key`, `principal`, `tenant` or `every_caller`. |
| `ipv6_prefix` | The prefix length by which an IPv6 address is counted. When it is absent, its value is 64. |

### What a Caller Is Counted By

A limit counts by one *part*, which decides the counter that a request uses.
With every part except `every_caller`, each caller has a separate budget. A
*budget* is the number of requests that one counter admits.

| `key_by` | One counter per | Where it is absent |
|---|---|---|
| `address` | Client address, which is read as described below | It is never absent. |
| `key` | Value that the route supplies for the request | The route refuses to run without one. |
| `principal` | Signed-in user, by the user's public id | The limit counts by `address`. |
| `tenant` | Tenant of the active grant, as `tenant_id` names it in the audit standard | The limit counts by `principal`, and then by `address`. |
| `every_caller` | Limit itself: one counter that every caller shares | It is never absent. |

**`key`** is a value that the route takes from the request. Examples are the
email typed into a login form, and the hash of an invitation token. The route
first normalises the value, for example by changing an email to lower case. The
limiter uses the bytes exactly as it receives them. A `key` is only what a
caller presented, so it is never proof of who the caller is.

**`principal`** is read from the verified principal that the authenticator
produced, and never from the request. An anonymous principal and a link
principal are counted by address. A *link principal* represents a person who
opened a shared link. Its subject is the same synthetic value for everybody who
holds a link. Counting by that value would therefore treat every viewer as one
caller.

**`tenant`** gives each customer organisation one budget, so that the service
is shared fairly between customers. A session that acts in no tenant is counted
by principal. The quota of a plan is metering, which belongs to billing under
075. It is never a rate limit.

**`every_caller`** is one total for everybody. An example is at most 500
invitation emails a minute, whoever sends them. It protects a budget that
belongs to another system, such as the quota of a mail provider.

This limit never stands alone, because one caller could use the whole budget
and block every other caller. A route that has an `every_caller` limit
therefore also has a limit for each caller. A *binding* is the code that
connects the limiter to one web framework. At start-up, a binding refuses a
route whose limits are all `every_caller`.

### Several Limits on One Route

A route has a list of limits, and each limit has its own counter. The limiter
takes them in the order in which the route lists them. To *take* a limit is to
count the request against it. The first limit that refuses answers the request,
and the limits after it are not taken. A limit that was taken before the
refusal keeps the request that it counted. A route therefore lists its broadest
limit first.

The authentication routes in SB5 have two limits, because SB5 gives them
different numbers. One counts by address, at ten a minute. The other counts by
`key`, which is the identifier presented, at five a minute.

### One Name, One Counter

The counter belongs to the name of the limit, and never to the route. **The
same limit on several routes is one budget for all of them.** A group of routes
can be limited together in this way. For example, signing up, accepting an
invitation and sending one again can share `signup_and_invites`.

A name that is declared twice with different settings is refused at start-up.
Otherwise, two routes would share a counter by accident and use different sizes
for it.

A limit can be attached to a router, a path prefix or the whole service. It
then covers every route under it, with one counter. Such a limit exempts
`/healthz` and `/readyz` unless the product states otherwise. SB5 exempts these
probes. Without the exemption, the hosting platform's probe would use a budget
that real callers share. The *hosting platform* is the system that runs the
service's processes.

### Where Each Limit Runs in a Request

A limit runs as soon as the part by which it counts is known:

| Part | Runs |
|---|---|
| `address`, `every_caller` | First, before authentication and before the body is read |
| `principal`, `tenant` | Immediately after the authenticator, and before the body is read |
| `key` | After the body is parsed, within the size limit of 085 SB6, and before the handler |

The service therefore refuses a flood of anonymous requests before it verifies
a token. It refuses a signed-in caller before it reads the body.

### The Default Key for Each Kind of Route

| Route | Limits |
|---|---|
| Unauthenticated | `address`, at the floor of SB5, when a request can reach the service without passing through an edge |
| Authentication: login, credential reset, token and code endpoints | `address` and `key`, with the numbers of SB5 |
| `POST /api/client-errors` | `address`, one a second, as WC5 states |
| Signed in, when the product limits it | `principal`, or `tenant` for fairness between customers |
| A route that uses a shared budget of another system | Its limit for each caller, and then `every_caller` |

A product can set stricter limits in its **Conventions**, as SB5 permits.

### The Counting Rule

The rule is GCRA, the generic cell rate algorithm. A counter holds one instant,
which is called its theoretical arrival time. When no instant is stored, the
counter reads as now.

```text
T     = period / count          the interval one request earns back
tau   = T × burst               how far ahead of now a counter may run
new   = max(stored, now) + T
admit if new − now ≤ tau, then store new
refuse otherwise, store nothing, and wait new − tau − now
```

A refusal does not change the counter. A client that retries many times
therefore does not make its own wait longer. `Retry-After` is the wait, rounded
up to the next whole second. A counter whose instant has passed holds no
information, and a store can delete it.

The arithmetic uses whole milliseconds. That is the finest instant that every
language can hold, and the shared test cases use the same precision. T is the
period divided by the count, rounded up to a whole millisecond. A limit
therefore never admits more than its count. A period consists of weeks, days,
hours, minutes and seconds, and a day is 86400 seconds.

The shared test cases are a contract,
[`contracts/ratelimit/`](../contracts/ratelimit/). They fix the period, the
counting rule and the counter key. Every implementation passes them, and
identifies each one by its case id. The platform's vocabulary file contains the
names that a limit uses.

### The Counter Key

A store never holds the value by which a request is counted. The counter key is
an HMAC-SHA-256 in hexadecimal, over the limit's name, the part and the value:

```text
counter = lowercase hex of HMAC-SHA-256(secret, name 0x00 part 0x00 value)
part    = the part actually counted: "address", "key", "principal",
          "tenant" or "every_caller"
value   = the address, key, user public id or tenant id, and empty
          for "every_caller"
```

When a part is absent and the limit counts by another part, the counter names
that other part. An anonymous caller on a `principal` limit therefore uses the
address counter of that limit's name.

The address is hashed, and not only the value of a `key`. An address is
personal data, and a counter table full of addresses is a list of the people
who visited. When two services hold the same secret and the same limit name,
they count one client together. This is true whatever language each service is
written in, because the shared test cases fix the bytes.

The secret belongs to the product, which declares it under 032 and passes it to
the limiter. The UTF-8 bytes of the secret are the key of the HMAC. The library
reads no environment variables.

### The Client Address

The address is the socket peer, unless the peer is the edge that
`TRUSTED_PROXY` declares. In that case, the address is the `X-Real-IP` that the
edge sent. The *socket peer* is the address at the other end of the connection
itself. The parsing is the one that AE10 already uses, and the limiter never
reads the proxy setting of a framework.

Such a setting can replace the socket peer with a value from a forwarding
header. The peer is then resolved twice, so a product leaves that setting
unset.

The address is normalised before it is counted:

- An IPv4 address is counted whole, in dotted decimal.
- An IPv4-mapped IPv6 address is counted as the IPv4 address that it maps.
- An IPv6 address is counted by its prefix, which is 64 bits by default. The
  text is the network address in RFC 5952 form, a slash and the length.

### The Store

The store is an interface with one operation. The operation applies the
counting rule to one counter atomically. It answers whether the request was
admitted, and how long the wait is. The memory store and the SQL store pass the
same shared test cases.

**The memory store** is a map in one process, with a limit on its size. When
the map is full of counters that are still in use, the oldest one is deleted,
and that client can send again. This store is for a single process and for
tests.

**The SQL store** is for a service that runs on more than one instance. Its
table is a contract, `contracts/ratelimit/table.<engine>.sql`, for Postgres and
MySQL. The table is `rate_limit_counters`:

| Column | Type |
|---|---|
| `counter` | 64 hexadecimal characters, which are the primary key |
| `arrives_at` | an instant with microseconds |

Every take reads the clock of the database. Instances whose own clocks differ
therefore still agree. A refusal reads the stored instant to calculate the
wait.

The Postgres table is unlogged, which means that its writes skip the
write-ahead log (WAL). A crash therefore deletes the counters, and a rate limit
can accept that loss. On Postgres, a take is one statement, which applies the
rule and returns the instant that the row then holds.

MySQL has no `RETURNING`. The row count of an upsert also cannot distinguish an
insert from a refusal. On MySQL, a take therefore has three steps:

1. It reads the stored instant and the clock.
2. It applies the rule in the service.
3. It writes the result. The write inserts a row when none exists, or updates
   the row only if it still holds the instant that was read.

When another take changes the row first, the take reads again, a limited number
of times.

The application role holds `SELECT`, `INSERT`, `UPDATE` and `DELETE` on the
table, and the contract file grants them. The store deletes old rows from its
own table. A take can find that the last deletion was more than a minute ago.
It then also deletes up to a thousand counters whose instant has passed. It
never deletes its own counter.

The time of the last deletion is kept for each process and each table. A store
that is created again for each request therefore still deletes only once a
minute. No product schedules this work.

### The Refusal

A refused request is answered at the point where its limit runs, as described
above:

- **Status** `429`, `Content-Type: application/problem+json`.
- **Body** `type: about:blank`, `title: Too Many Requests`, `status`,
  `instance` without its query string, and `request_id`.
- **Headers** `Retry-After` and `Cache-Control: no-store`.

Each refusal is one log line at `warn`, with the type `rate_limited` from the
vocabulary. The line names the limit, the part, the counter and the wait. When
the route marks a key as secret, that key never appears in a log line, either
raw or hashed. A refusal is not an audit event. No permission was requested, so
AE3 has nothing to record.

### When the Store Fails

The setting `on_store_failure` decides what happens, and each choice writes an
error to the log:

| Value | The request | The log |
|---|---|---|
| `allow`, the default | The request continues. | One line at `error`, with the type `unavailable` and the complete cause. It says that the request was allowed. |
| `refuse` | The answer is `503` with `about:blank`. It has `Retry-After` only when the product sets `store_failure_retry_after`. | The same line, which says that the request was refused. |

RFC 9110 permits a 503 to contain `Retry-After` and leaves it optional. The
limiter cannot know how long a failure of the store lasts, so it sends no value
of its own. A product that can suggest a delay sets
`store_failure_retry_after`, an ISO 8601 duration, and the limiter sends it.

The default allows the request. A limiter that refused every request would turn
a short database failure into an outage of sign-up and invitations. The edge
also still applies its limits in front of the service.

## Decisions

| Not taken | Why |
|---|---|
| A network limit at the edge alone, wherever an edge exists | A request that reaches the origin without passing through the edge meets no limit. SB5 gives the limit to the edge only when nothing reaches the origin in another way. |
| Every limit at both layers, everywhere | When the origin accepts requests only from the edge, a second address limit in the service counts what the edge already refused. The edge also stops a flood before it costs the service anything. |
| A slug of its own, such as `rate-limited` | The list of problem types answers a rate limit with `about:blank`. HA3 does not permit a new slug for a status that is listed there. |
| A fixed window | It admits twice the limit across the boundary between two windows. |
| A sliding log | It stores one row for each request, and GCRA stores one instant for each client. |
| A token bucket with a count and a time | It is the same rule as GCRA, but it has two columns to update and GCRA has one. |
| A cache server as the shared store | It is a new dependency in every service. Each service already has a database. |
| Refusing requests by default when the store fails | A short failure of the store becomes an outage of the routes that a person needs to sign up. |
| Storing the value raw | The table becomes a list of addresses and emails. |
| A plain SHA-256 of the value | An email has little entropy, so somebody with a dictionary of email addresses can reverse the hash. An HMAC with a secret cannot be reversed in this way. |
| A framework's own proxy setting | It is a second answer to a question that AE10 already answers through `TRUSTED_PROXY`. |
| The RateLimit header fields | They are still a draft, and their names have changed between revisions. `Retry-After` is the stable part. |
| An audit event for each refusal | A refusal decides no permission, and the log line contains what an operator needs. |
| A pruning job that each product schedules | Every product would configure the same schedule. The store deletes its own old rows in batches of limited size. |
| A shared memory extension for each process in PHP | It is a dependency on an extension, and it still counts separately on each host. |
| `key_by: both`, two parts on one limit | SB5 gives the address and the identifier different numbers, and one limit has one count. Two limits state this plainly. |
| The address as the key for a signed-in caller | Many people share one address behind an office network or a carrier's address sharing. One person also moves between addresses. The verified principal is the caller. |
| An `every_caller` limit on its own | One caller could use the whole budget and block everybody else. The limiter would then cause a denial of service. |
| A two-phase take that counts nothing on refusal | It doubles the number of calls to the store on every request. Listing the broadest limit first keeps the cost of the simple rule small. |
| A key by HTTP method or path pattern | A different budget for one method is another limit on that handler. A key by pattern would put routing inside the limiter. |
| A tenant budget as the plan's quota | A quota is metering, which belongs to billing under 075. It is counted and shown to the tenant. A rate limit only protects the service. |
| An interval rounded down, or kept as a fraction | Rounding down admits more than the count in a period. A fraction is not a whole millisecond, and two languages would round it differently. |
| A period in months or years | Neither has a fixed length, so the interval would change with the calendar. |
| The secret as encoded bytes, such as hex | A secret arrives as text under 032. Its UTF-8 bytes are the key of the HMAC, so no language decodes it first. |

## Per Language

| Language | Where it sits | Departure the language forces |
|---|---|---|
| Go | A `ratelimit` package holds the limit, the rule and the memory store. `ratelimit/ratelimitsql` holds the SQL store. It uses `QueryContext` of `database/sql`, because a take reads the instant back, and it imports no driver. A `net/http` middleware wraps a handler. | A period is a `time.Duration`, which is read from the ISO string once. The vocabulary's `SqlStore` is `ratelimitsql.Store`, because a Go name does not repeat its package. An unset `Burst` or `IPv6Prefix` takes its default, because Go has no absent integer. |
| TypeScript | A `ratelimit` entry point holds the core and the memory store. `ratelimit/sql` holds the SQL store, over a query handle with one method. `ratelimit/express` is a middleware, and `ratelimit/nest` is a guard with a decorator. Each framework is an optional peer dependency. | A `Date` holds milliseconds, which is the precision of the rule. |
| PHP | `Platform\RateLimit` holds the core and the memory store. `Platform\RateLimit\Sql` holds the SQL store, `Sql\SqlStore`. It uses the `Sql\Connection` interface of the audit module, with a `query()` added for the read. `Platform\RateLimit\CodeIgniter` is a filter. | Each FPM worker is its own process, so a memory store counts separately in each worker. A PHP service uses the SQL store, and the memory store is for tests. |

Each module's limiter for `POST /api/client-errors` moves onto this one. It
becomes a declared limit of one request a second for each address.

## Open Questions

1. **Whether two services share one secret.** Services that count one client
   together need the same secret. Each product decides, and the design permits
   either choice.
2. **Whether 64 is the right default IPv6 prefix.** Some internet providers
   assign a /56 to one customer. A /64 counts that customer as 256 clients.
