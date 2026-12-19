# Rate limiting a route in the service

A service limits its own unauthenticated and authentication routes with a
limiter it takes from its platform module. It puts the limiter on a route in
one line. The limit holds whatever stands in front of the service, so a
request that reaches the origin by another path is still limited.

## Status

`planned`.

## What it answers

| Rule | What this design takes from it |
|---|---|
| [085 SB5](../standards/085-security-baseline.md) | Which routes are limited, what each is keyed by, and the default limits. The refusal is HA7's. |
| [050 HA7](../standards/050-http.md) | `429` with `Retry-After`, always both. `503` where the service is temporarily unable. |
| [050 HA3](../standards/050-http.md) | The RFC 9457 envelope with `request_id`. A rate limit is answered `about:blank`, per [`contracts/http/problem-types.json`](../contracts/http/problem-types.json). |
| [080 AE10](../standards/080-audit.md) | The client address: the socket peer, unless the peer is the edge `TRUSTED_PROXY` declares. |
| [020 IP6](../standards/020-identifiers.md) | A limit's period is an ISO 8601 duration. |
| [032](../standards/032-secrets.md) | The key that hashes a counter is a secret, declared and passed in by the product. |
| [030 SC2](../standards/030-service.md) | A store failure is one log line carrying its cause intact. |
| [090 WC5](../standards/090-web-client.md) | `POST /api/client-errors` is one limit like any other, at one request a second per address. |

| Specification | What this design takes from it |
|---|---|
| RFC 6585 section 4 | The `429` status. A cache never stores it, which `Cache-Control: no-store` already says. |
| RFC 9110 section 10.2.3 | `Retry-After` as delay-seconds: a whole number, never zero. |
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
| `key_by` | `address`, `key` or `both`. |
| `ipv6_prefix` | The prefix length an IPv6 address is counted by. Absent, it is 64. |

`key_by: key` takes a value the route hands over for each request: an email,
or a token. The route normalises it first, for instance by lowercasing an
email. The limiter takes the bytes as given.

`key_by: both` is two counters, one per part. A request passes only when both
admit it, and `Retry-After` is the longer wait. It is SB5's address and
identifier pair for an authentication route.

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
lengthen its own wait. `Retry-After` is the wait in seconds, rounded up, and
at least 1. A counter whose instant has passed holds nothing, and a store can
drop it.

The arithmetic is in whole milliseconds. That is the finest instant every
language holds, and it is the grain of the shared cases.

### The counter key

A store never holds the value a request is counted by. The counter key is a
hex HMAC-SHA-256 over the limit's name, the part and the value:

```text
counter = lowercase hex of HMAC-SHA-256(secret, name 0x00 part 0x00 value)
part    = "address" or "key"
```

The address is hashed as well as the key. An address is personal data, and a
counter table full of them is a list of who visited. Two services that hold
one secret and one limit name count one client together, whatever language
each is written in. The shared cases fix the bytes.

The secret is the product's, declared under 032 and passed to the limiter.
The library reads no environment.

### The client address

The address is the socket peer, unless the peer is the edge `TRUSTED_PROXY`
declares. Then it is that edge's `X-Real-IP`. The parse is the one AE10
already uses, and a framework's own proxy setting is never read.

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
contract, `contracts/ratelimit/table.<engine>.sql`, for Postgres and MySQL:

| Column | Type |
|---|---|
| `counter` | 64 hex characters, the primary key |
| `arrives_at` | an instant with microseconds |

The Postgres table is unlogged. A crash forgets the counters, which a rate
limit can afford, and a write skips the WAL. One upsert applies the rule and
reads the database's own clock, so instances with drifting clocks still
agree. A refusal reads the stored instant to work out the wait.

The application role holds `SELECT`, `INSERT`, `UPDATE` and `DELETE` on the
table, granted in the contract file. The store prunes its own table. A take
that finds the last prune over a minute old deletes up to a thousand passed
counters after its own statement. No product schedules anything.

### The refusal

A refused request is answered before its body is read and before it is
authenticated:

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
| `refuse` | `503`, with `Retry-After`. | The same line, saying it was refused. |

The default allows. A limiter that fails shut turns a database blip into an
outage of sign-up and invitations, and the edge still limits in front of it.

## Decisions

| Not taken | Why |
|---|---|
| The limit at the edge alone | A request that reaches the origin by another path meets no limit. The edge stays first, and the service is the second layer. |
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

## Per language

| Language | Where it sits | Departure the language forces |
|---|---|---|
| Go | A `ratelimit` package holds the limit, the rule and the memory store. `ratelimit/ratelimitsql` holds the SQL store over `database/sql`'s `ExecContext`, importing no driver. A `net/http` middleware wraps a handler. | A period is a `time.Duration`, read from the ISO string once. |
| TypeScript | A `ratelimit` entry point holds the core and the memory store, and `ratelimit/sql` the SQL store over a one-method query handle. `ratelimit/express` is a middleware, and `ratelimit/nest` a guard with a decorator. Each framework is an optional peer. | A `Date` holds milliseconds, which is the grain of the rule. |
| PHP | `Platform\RateLimit` holds the core and the memory store, and `Platform\RateLimit\Sql` the SQL store over the `Sql\Connection` port audit uses. `Platform\RateLimit\CodeIgniter` is a filter. | Each FPM worker is its own process, so a memory store counts per worker. A PHP service uses the SQL store, and the memory store serves tests. |

The `POST /api/client-errors` limiter in each module moves onto this one, as
a declared limit of one request a second per address.

## Open questions

1. **SB5 places the limit at the edge where the edge can do it, and in the
   server otherwise.** This design limits in both. SB5 changes first, under
   `standards/`.
2. **`refuse` answers `503`, and the register has no class at that status.**
   Either `503` joins the register's `about_blank` list, or `refuse` waits.
3. **The shared cases and the tables are a new contract,
   `contracts/ratelimit/`.** It holds the rule's cases, the counter-key
   cases and the two table files. The vocabulary gains the limit's names. All
   of it lands before any implementation.
4. **Whether two services share one secret.** Counting one client together
   across services needs one. Each product decides, and the design admits
   either.
5. **Whether 64 is the right default IPv6 prefix.** Some providers assign a
   /56 to one customer, which a /64 counts as 256 clients.
