# Rate limiting a route in the service

A service limits its own unauthenticated and authentication routes with a
limiter it takes from its platform module. It puts the limiter on a route in
one line. An account limit, keyed by who the caller is, is always the
service's own. A network limit, keyed by the address, is the service's
wherever a request can reach it without passing an edge.

## Status

`planned`.

## What it answers

| Rule | What this design takes from it |
|---|---|
| [085 SB5](../standards/085-security-baseline.md) | Which routes are limited, what each is keyed by, and the default limits. A network limit is at the edge where every request passes through it, and in the server otherwise. An account limit is in the server. The refusal is HA7's. |
| [050 HA7](../standards/050-http.md) | `429` with `Retry-After`, always both. `503` where the service is temporarily unable. |
| [050 HA3](../standards/050-http.md) | The RFC 9457 envelope with `request_id`. A rate limit is answered `about:blank`, per [`contracts/http/problem-types.json`](../contracts/http/problem-types.json). |
| [080 AE10](../standards/080-audit.md) | The client address: the socket peer, unless the peer is the edge `TRUSTED_PROXY` declares. |
| [020 IP6](../standards/020-identifiers.md) | A limit's period is an ISO 8601 duration. |
| [020 IP2](../standards/020-identifiers.md) | A principal is counted by the user's row public id, never a provider subject. |
| [060 AU9](../standards/060-auth.md) | The anonymous principal and the link principal, which count by address. |
| [075](../standards/075-billing.md) | A plan's quota is metering, so a tenant limit is never one. |
| [032](../standards/032-secrets.md) | The key that hashes a counter is a secret, declared and passed in by the product. |
| [030 SC2](../standards/030-service.md) | A store failure is one log line carrying its cause intact. |
| [090 WC5](../standards/090-web-client.md) | `POST /api/client-errors` is one limit like any other, at one request a second per address. |

| Specification | What this design takes from it |
|---|---|
| RFC 6585 section 4 | The `429` status. A cache never stores it, which `Cache-Control: no-store` already says. |
| RFC 9110 section 10.2.3 | `Retry-After` in its delay-seconds form: a non-negative whole number of seconds. |
| RFC 9110 section 15.6.4 | `503 Service Unavailable` for a server temporarily unable to handle the request. It lets a 503 carry `Retry-After`, and does not require one. |
| RFC 9457 section 4.2.1 | `about:blank` with the status phrase as the title: `Too Many Requests`. |
| RFC 2104 | HMAC, so a counter key never holds the value it counts. |
| RFC 4291 sections 2.5.4 and 2.5.5.2 | An IPv6 client holds a /64, and an IPv4-mapped address is an IPv4 address. |
| RFC 5952 | The one text form of an IPv6 prefix, so every language derives the same key. |
| ITU-T I.371, the generic cell rate algorithm | The counting rule. It is not an RFC, and nothing in the HTTP RFCs fixes one. |
| draft-ietf-httpapi-ratelimit-headers | Not adopted while it is a draft. A limit's shape maps onto its quota, window and partition key, so adopting it later is one option. |

## How it works

### A limit is declared

A limit is data the route holds, never code it writes.

| Member | Meaning |
|---|---|
| `name` | Snake case, unique in the service. It names the counter and appears in the log. |
| `count` | How many requests the period admits. |
| `period` | An ISO 8601 duration, such as `PT1M`. |
| `burst` | How many can arrive at once. Absent, it is `count`. |
| `key_by` | One part a caller is counted by: `address`, `key`, `principal`, `tenant` or `every_caller`. |
| `ipv6_prefix` | The prefix length an IPv6 address is counted by. Absent, it is 64. |

### What a caller is counted by

A limit counts by one part. Each part but `every_caller` gives every caller a
budget of their own.

| `key_by` | One counter per | Where it is absent |
|---|---|---|
| `address` | Client address, read as below | Never absent |
| `key` | Value the route hands over for the request | The route refuses to run without one |
| `principal` | Signed-in user, by their public id | Counts by `address` |
| `tenant` | Tenant of the active grant, as audit's `tenant_id` names it | Counts by `principal`, then by `address` |
| `every_caller` | Limit itself: one counter that every caller shares | Never absent |

**`key`** is a value the route takes from the request: the email typed into a
login form, or the hash of an invitation token. The route normalises it
first, for instance by lowercasing an email. The limiter takes the bytes as
given. A `key` is what a caller presented, so it is never proof of who they
are.

**`principal`** is read from the verified principal the authenticator
produced, never from the request. An anonymous principal and a link principal
count by address. A link principal's subject is the same synthetic value for
every holder of a link, so counting by it would make every viewer one caller.

**`tenant`** gives each customer organisation one budget, for fairness between
customers. A session acting in no tenant counts by principal. A plan's quota
is billing's metering under 075, never a rate limit.

**`every_caller`** is one total for everyone, such as at most 500 invitation
emails a minute whoever sends them. It protects a downstream budget, such as
a mail provider's quota. It never stands alone: one caller could spend the
whole budget and lock every other caller out. So a route carrying an
`every_caller` limit carries a per-caller limit too, and a binding refuses at
start-up a route whose limits are all `every_caller`.

### Several limits on one route

A route carries a list of limits, and each is a counter of its own. They are
taken in the order the route lists them. The first that refuses answers the
request, and the limits after it are not taken. A limit taken before the
refusal keeps the request it counted. So a route lists its broadest limit
first.

SB5's authentication pair is two limits, because SB5 gives them different
numbers. One counts by address at ten a minute. The other counts by `key`,
the identifier presented, at five a minute.

### One name, one counter

The counter belongs to the limit's name, never to the route. **The same
limit on several routes is one budget across all of them**. That is how a
group of routes is limited together: sign-up, accepting an invitation and
resending one can share `signup_and_invites`.

A name declared twice with different settings is refused at start-up. Two
routes would otherwise share a counter by accident and disagree on its size.

A limit mounted on a router, a path prefix or the whole service covers every
route beneath it, under one counter. Such a mount exempts `/healthz` and
`/readyz` unless the product says otherwise. SB5 exempts the probes, and a
platform probe would otherwise spend a budget that real callers share.

### Where each limit runs in a request

A limit runs as early as the part it counts by is known:

| Part | Runs |
|---|---|
| `address`, `every_caller` | First: before authentication, and before the body is read |
| `principal`, `tenant` | Right after the authenticator, before the body is read |
| `key` | Once the body is parsed, inside 085 SB6's size bound, before the handler |

So a flood of anonymous requests is refused before a token is verified. A
signed-in caller is refused before their body is read.

### The default key for each kind of route

| Route | Limits |
|---|---|
| Unauthenticated | `address`, at SB5's floor, where a request can reach the service without passing an edge |
| Authentication: login, credential reset, token and code endpoints | `address` and `key`, as SB5 numbers them |
| `POST /api/client-errors` | `address`, one a second, per WC5 |
| Signed in, where the product limits it | `principal`, or `tenant` for fairness between customers |
| A route that spends a shared downstream budget | Its per-caller limit, then `every_caller` |

A product tightens these in its **Conventions**, as SB5 lets it.

### The counting rule

The rule is GCRA, the generic cell rate algorithm. A counter holds one
instant, its theoretical arrival time. Absent, it reads as now.

```text
T     = period / count          the interval one request earns back
tau   = T × burst               how far ahead of now a counter may run
new   = max(stored, now) + T
admit if new − now ≤ tau, then store new
refuse otherwise, store nothing, and wait new − tau − now
```

A refusal leaves the counter as it was, so a client retrying hard does not
lengthen its own wait. `Retry-After` is the wait, rounded up to the next
whole second. A counter whose instant has passed holds nothing, and a store can
drop it.

The arithmetic is in whole milliseconds. That is the finest instant every
language holds, and it is the grain of the shared cases. T is the period over
the count, rounded up to a whole millisecond, so a limit never admits more
than its count. A period is weeks, days, hours, minutes and seconds, with a
day as 86400 seconds.

The shared cases are a contract, [`contracts/ratelimit/`](../contracts/ratelimit/).
Its corpus fixes the period, the counting rule and the counter key, and every
implementation passes it by case id. The vocabulary carries the limit's
names.

### The counter key

A store never holds the value a request is counted by. The counter key is a
hex HMAC-SHA-256 over the limit's name, the part and the value:

```text
counter = lowercase hex of HMAC-SHA-256(secret, name 0x00 part 0x00 value)
part    = the part actually counted: "address", "key", "principal",
          "tenant" or "every_caller"
value   = the address, key, user public id or tenant id, and empty
          for "every_caller"
```

Where a part falls back, the counter names the part it fell back to. An
anonymous caller on a `principal` limit therefore shares the address counter
of that limit's name.

The address is hashed as well as the key. An address is personal data, and a
counter table full of them is a list of who visited. Two services that hold
one secret and one limit name count one client together, whatever language
each is written in. The shared cases fix the bytes.

The secret is the product's, declared under 032 and passed to the limiter.
Its UTF-8 bytes key the HMAC. The library reads no environment.

### The client address

The address is the socket peer, unless the peer is the edge `TRUSTED_PROXY`
declares. Then it is that edge's `X-Real-IP`. The parse is the one AE10
already uses, and a framework's own proxy setting is never read. The socket
peer is the connection's own address. A framework setting that rewrites it
from a forwarding header resolves the peer twice, so a product leaves that
setting unset.

Before it is counted, the address is normalised:

- An IPv4 address is counted whole, in dotted decimal.
- An IPv4-mapped IPv6 address is the IPv4 address it maps.
- An IPv6 address is counted by its prefix, 64 bits by default. The text is
  the network address in RFC 5952 form, a slash and the length.

### The store

The store is a port with one operation. It applies the counting rule to one
counter atomically, and answers whether the request was admitted and the wait.
The memory store and the SQL store pass the same shared cases.

**The memory store** is one process's map, with a bound on its size. When the
map is full of live counters, the oldest is dropped, and that client can send
again. It serves a single process and a test.

**The SQL store** serves a service on more than one instance. Its table is a
contract, `contracts/ratelimit/table.<engine>.sql`, for Postgres and MySQL.
The table is `rate_limit_counters`:

| Column | Type |
|---|---|
| `counter` | 64 hex characters, the primary key |
| `arrives_at` | an instant with microseconds |

Every take reads the database's own clock, so instances with drifting clocks
still agree. A refusal reads the stored instant to work out the wait.

The Postgres table is unlogged. A crash forgets the counters, which a rate
limit can afford, and a write skips the WAL. On Postgres a take is one
statement, which applies the rule and returns the instant it leaves.

MySQL has no `RETURNING`. An upsert's row count cannot tell an insert from a
refusal, either. So on MySQL a take reads the stored instant and the clock,
applies the rule in the service, then writes. The write inserts where no row
exists, or updates only the row holding the instant it read. A take that
loses that race reads again, a bounded number of times.

The application role holds `SELECT`, `INSERT`, `UPDATE` and `DELETE` on the
table, granted in the contract file. The store prunes its own table. A take
that finds the last prune over a minute old also deletes up to a thousand
passed counters, never its own. The schedule is kept per process and per
table, so a store built per request still prunes once a minute. No product
schedules anything.

### The refusal

A refused request is answered at the point its limit runs, as above:

- **Status** `429`, `Content-Type: application/problem+json`.
- **Body** `type: about:blank`, `title: Too Many Requests`, `status`,
  `instance` without its query string, and `request_id`.
- **Headers** `Retry-After` and `Cache-Control: no-store`.

Each refusal is one log line at `warn`, with type `rate_limited` from the
vocabulary. It names the limit, the part, the counter and the wait. A key the
route marks secret never appears, raw or hashed, in a log line. A refusal is
not an audit event: no permission was asked, so AE3 has nothing to record.

### When the store fails

`on_store_failure` decides, and each choice is loud:

| Value | The request | The log |
|---|---|---|
| `allow`, the default | It goes on. | One line at `error`, type `unavailable`, the cause intact, and that it was allowed. |
| `refuse` | `503`, `about:blank`. `Retry-After` only where the product sets `store_failure_retry_after`. | The same line, saying it was refused. |

RFC 9110 lets a 503 carry `Retry-After` and leaves it optional. The limiter
cannot know how long a store failure lasts, so it sends none of its own. A
product that has a delay to suggest sets `store_failure_retry_after`, an ISO
8601 duration, and the limiter sends it.

The default allows. A limiter that fails shut turns a database blip into an
outage of sign-up and invitations, and the edge still limits in front of it.

## Decisions

| Not taken | Why |
|---|---|
| A network limit at the edge alone, wherever an edge exists | A request that reaches the origin around the edge meets no limit. SB5 gives the limit to the edge only where nothing reaches the origin around it. |
| Every limit at both layers, everywhere | Where the origin is locked to the edge, a second address limit in the service counts what the edge already refused. The edge also stops a flood before it costs the service anything. |
| A slug of its own, such as `rate-limited` | The register answers a rate limit `about:blank`, and HA3 forbids inventing a slug for a status listed there. |
| A fixed window | It admits twice the limit across a window boundary. |
| A sliding log | It stores one row per request, where GCRA stores one instant per client. |
| A token bucket with a count and a time | It is the same rule as GCRA, with two columns to update where GCRA has one. |
| A cache server as the shared store | It is a new dependency in every service. The database is one each service already holds. |
| Failing shut by default | A store blip becomes an outage of the routes a person needs to sign up. |
| Storing the value raw | The table becomes a list of addresses and emails. |
| A plain SHA-256 of the value | An email has little entropy, so a dictionary of addresses reverses the hash. HMAC with a secret does not reverse. |
| A framework's own proxy setting | It is a second answer to the question AE10 already answers through `TRUSTED_PROXY`. |
| The RateLimit header fields | They are still a draft whose field names have changed between revisions. `Retry-After` is the stable part. |
| An audit event per refusal | A refusal decides no permission, and the log line carries what an operator needs. |
| A pruning job each product schedules | Every product would wire the same schedule. The store prunes itself in bounded batches. |
| A per-process shared memory extension in PHP | It is an extension dependency, and it still counts per host. |
| `key_by: both`, two parts on one limit | SB5 numbers the address and the identifier differently, and one limit has one count. Two limits say it plainly. |
| The address as the key for a signed-in caller | Many people share one address behind an office network or a carrier's address sharing. One person moves between addresses. The verified principal is the caller. |
| An `every_caller` limit on its own | One caller could spend the whole budget and lock everyone else out, which makes the limiter a denial of service. |
| A two-phase take that counts nothing on refusal | It doubles the store's round trips on every request. Listing the broadest limit first keeps the cost of the simple rule small. |
| A key by HTTP method or path pattern | A different budget for one method is another limit on that handler. A key by pattern would put routing inside the limiter. |
| A tenant budget as the plan's quota | A quota is billing's metering under 075, counted and shown to the tenant. A rate limit only protects the service. |
| An interval rounded down, or kept as a fraction | Rounding down admits more than the count in a period. A fraction is no whole millisecond, and two languages would round it apart. |
| A period in months or years | Neither has a fixed length, so the interval would move with the calendar. |
| The secret as encoded bytes, such as hex | A secret arrives as text under 032. Its UTF-8 bytes key the HMAC, so no language decodes it first. |

## Per language

| Language | Where it sits | Departure the language forces |
|---|---|---|
| Go | A `ratelimit` package holds the limit, the rule and the memory store. `ratelimit/ratelimitsql` holds the SQL store over `database/sql`'s `QueryContext`, because a take reads the instant back, and imports no driver. A `net/http` middleware wraps a handler. | A period is a `time.Duration`, read from the ISO string once. The vocabulary's `SqlStore` is `ratelimitsql.Store`, since a Go name does not repeat its package. An unset `Burst` or `IPv6Prefix` takes its default, because Go has no absent integer. |
| TypeScript | A `ratelimit` entry point holds the core and the memory store, and `ratelimit/sql` the SQL store over a one-method query handle. `ratelimit/express` is a middleware, and `ratelimit/nest` a guard with a decorator. Each framework is an optional peer. | A `Date` holds milliseconds, which is the grain of the rule. |
| PHP | `Platform\RateLimit` holds the core and the memory store, and `Platform\RateLimit\Sql` the SQL store, `Sql\SqlStore`, over audit's `Sql\Connection` port with a `query()` added for the read. `Platform\RateLimit\CodeIgniter` is a filter. | Each FPM worker is its own process, so a memory store counts per worker. A PHP service uses the SQL store, and the memory store serves tests. |

The `POST /api/client-errors` limiter in each module moves onto this one, as
a declared limit of one request a second per address.

## Open questions

1. **Whether two services share one secret.** Counting one client together
   across services needs one. Each product decides, and the design admits
   either.
2. **Whether 64 is the right default IPv6 prefix.** Some providers assign a
   /56 to one customer, which a /64 counts as 256 clients.
