# Identifiers and primitive representations

## Why this exists

Most products represent identifiers, points in time and amounts of money.
Without a standard, each product chooses its own formats, and three defects
recur:

- **Identifiers can be guessed.** If orders are numbered in sequence, a
  customer who receives order 1041 can request order 1042. The number also
  reveals how many orders the business has taken.
- **Times are ambiguous.** Systems in different regions interpret a timestamp
  differently when it was recorded without a time zone.
- **Money is inexact.** Floating-point numbers cannot represent most decimal
  fractions exactly, so rounding errors accumulate and totals stop matching.

This standard defines one format for each of these values, and the other
standards refer to its definitions. The formats apply wherever a value leaves a
service, such as in a URL, an API payload, a log entry or an event. Within a
service, the code can use the native types of its language.

## The rules

### IP1. Internal keys never leave the service

Kind: **requirement**

A database's integer primary and foreign keys are an implementation detail
of storage. They do not appear in URLs, API payloads, events, logs, or
anything else that leaves the service.

A row that is addressable from outside the service carries a **separate,
opaque public identifier**. That identifier is generated at creation,
unique, immutable for the life of the row, and stored beside the internal
key. The internal key joins; the public id addresses.

The first rule: **never expose the sequence**. An enumerable id is a
resource-enumeration vulnerability and a business-metrics leak, such as
order volume readable from an invoice number. The second: **pick the public
format deliberately** (IP2). Exposing a UUID column that is also the primary
key fixes the first rule to the letter and loses the point. The public id
must be swappable without a schema migration rippling through every foreign
key.

**The public id is never the primary key and never the target of a foreign
key.** Joins use the internal key. A public id is also never a credential. It
names a row, and authorization decides whether the caller can touch that row.

**At every boundary, `id` is the public id.** A boundary is a
JSON or event member, a URL parameter or a log field. It is also an API type,
a domain type, or a parameter outside the storage layer. A name that crosses one is
either `id` (`ID` in Go, `$id` in PHP) or `<entity>_id`, a reference to
another entity. It holds a public id of IP2 part A. Where the field is
declared as one, it holds a display handle of IP2 part B. It never holds an
internal key.

Inside the database and the storage layer, the internal key keeps its
conventional name, `id`, and integer references are `<entity>_id`. The public
id column is `public_id`. The storage layer maps between the two. The integer
never surfaces under the name `id`. Column types are SD7 of
[`025-structured-data.md`](025-structured-data.md).

### IP2. The public id format table

Kind: **convention**

What the id is for decides which format it takes, not what the first library
to hand generated. There are three cases. Part A is the id that addresses a
row. Part B is a display handle, a special case of public identifier that a
person is meant to read. Part C is an issued credential, which is not an
identifier at all.

#### Part A. Row public ids

A row public id addresses a row in a URL, a payload, an event or a grant scope.

| Format | Use when | Profile |
|---|---|---|
| **UUIDv7** | The default. Any row addressed from outside, and every table that grows at volume. | RFC 9562. Wire form: lowercase, canonical hyphenated, e.g. `01923e8a-7f4e-7cc3-9a2b-3f8d2c1b0a99`. A native `uuid` column. The application mints it until the pinned engine generates it natively. |
| **UUIDv4** | A row whose creation time or creation order is itself sensitive: an account, an invitation, a record whose rate of creation is private. | RFC 9562, random, lowercase canonical hyphenated. Postgres generates it with `gen_random_uuid()`. A native `uuid` column. |
| **nanoid** | Only an id a person types or reads aloud, where 36 characters is hostile. Never a high-volume table. | Alphabet `A-Za-z0-9_-` (the nanoid default), length ≥ 12, CSPRNG-generated, unique index plus insert-retry on collision. Stored under a binary collation. The generator also retries when its output has the shape of a display handle (`<prefix>_` then base62), so a row public id is never mistaken for one. |

Why UUIDv7 and not a random id by default: `public_id` is how every request
finds its row. It therefore carries a unique index that every insert writes to. A
random value lands on a random leaf of that index, which splits pages,
widens the index and keeps all of it hot. A UUIDv7 lands at the right edge, so
recent rows stay cached and the index stays compact. Both engines recommend an
ordered UUID for exactly this reason.

What a UUIDv7 costs is that its first 48 bits are its creation time, and
anyone holding the id can read them. For most rows that is nothing. Where the
creation instant or the creation rate is itself private, the row takes a
UUIDv4. The index cost then falls on a table that stays modest.

Why nanoid and not a truncated UUID: the use case is a short handle. A
truncated UUID is a nonstandard format wearing a standard's name, the worst
of both. At ≥ 12 characters over a 64-symbol alphabet (~71 bits) with a
unique index and insert-retry, collision is an engineering non-event. A nanoid is random
and wider than 16 bytes, so it is the slowest of the three to index. A UUID
with its hyphens removed fails the same way. It is neither a nanoid nor a UUID,
and it is not admitted.

Three formats are **not admitted**. ULID is a second answer to the question
UUIDv7 answers, per PC2: a spec with libraries, where UUIDv7 is an RFC with
native column types. Sequential integers as public ids are refused under
IP1. UUIDv1/v3/v5 are refused: MAC leakage, name-derivation, and no use case
here.

A row public id carries no type. A prefix such as `lic_` on a location's
address tells every caller what the id points at. It also invites any service
that parses it to dispatch on the prefix (IP3). The type belongs in the route
and in a field. An id is never derived from other data, such as an identity
provider's subject. A derived id is as guessable as its source.

The nanoid alphabet contains `_`, so a display handle is also a valid nanoid
by shape, and a schema cannot tell the two apart. The rule is therefore kept
at three points: the generator, the `CHECK` on a nanoid `public_id` column
(SD7), and review.

#### Part B. Display handles

A display handle is a special case of public identifier. It is a value
shown to a person on purpose, for support, integration or connectivity. Nobody
then reads a nanoid or a UUID out of a URL. Examples are the account id
on a settings page and an integration's connection id. The id of an API key
is another, as distinct from its secret (part C). The prefix tells the reader
what kind of thing the value names.

| Format | Profile |
|---|---|
| **Display handle** | `<prefix>_<body>`: prefix lowercase `[a-z][a-z0-9]{0,7}`, one underscore, body from the **base62 alphabet only** (`A-Za-z0-9`, no `_` or `-`), length ≥ 12, CSPRNG-generated. The first underscore therefore always delimits the prefix. One stable prefix per concept, recorded in the owning service's docs. |

A display handle is **an attribute of the row, beside its row public id**. It
has its own column, such as `accounts.account_ref`. The column is unique,
indexed and immutable, and the handle is minted at creation. It is never the
primary key, the row public id, or the target of a foreign key. It is never a
URL path segment, a grant scope, an audit `target.id`, an event `subject` or a
log field.

A person quotes the handle. A support or integration surface can resolve a row
by it, and nothing else addresses a row by it. Quoting one proves nothing about
the caller, so a surface that resolves by handle authenticates the caller
another way.

#### Part C. Issued credentials

A credential a product issues to a caller, such as an API key, is neither a row
public id nor a display handle. It is secret, and how it is stored, shown and
revoked is not an identifier question. This standard covers only the
identifier side.

A credential can carry an issuer prefix, so a person or a secret scanner can
tell which system it came from. The prefix is a label, and no service branches
on it. A credential is never a row's public id and never a primary or foreign
key. It never appears in a URL path, a grant scope or an audit `target.id`.

### IP3. Ids are opaque

Kind: **requirement**

No consumer parses meaning out of an identifier. The timestamp inside a
UUIDv7 is an index-locality property, not an API, and nothing reads it
back. The prefix on a display handle is for the person reading a screen. A
service that switches behaviour on it has turned an id into a type field, and
type belongs in a field. The one act permitted on a foreign id is equality
comparison, byte for byte. That is also why wire forms are pinned to one
case: a consumer that case-folds ids has invented a second equality.

### IP4. Timestamps are RFC 3339 UTC, and a date is not a timestamp

Kind: **requirement**

The rule is three stages, and the direction matters:

1. **Accept liberally.** An API accepts any valid RFC 3339 instant as
   input, offset forms included. A caller in Sydney sends `+11:00` and is
   not wrong to.
2. **Normalise before persistence.** The server converts to UTC at the
   edge, truncating below the repository's pinned precision. What is
   stored is always the normalised instant. Nothing downstream of the
   edge ever sees an offset form.
3. **Emit canonically.** Anything the service produces (responses, logs,
   events) is **RFC 3339, UTC, `Z` suffix, at the repository's one pinned
   fractional precision**: `2026-08-31T14:07:02.417Z`. Not a Unix integer,
   which is unreadable in logs and ambiguous in unit. Not an offset form:
   `+02:00` makes equal instants unequal strings, and string inequality is
   how deduplication breaks.

Precision is **three digits by default, and a one-way ratchet**. A
repository with a real need for finer timekeeping pins six or nine digits
instead, and says so in its own **Conventions** section. It applies that
precision to everything it emits: never fewer than three, never mixed
widths. One fixed width per emitter is what keeps string equality and
instant equality the same test.

A clock produces every timestamp; nobody writes one by hand.

**The server speaks base representations, and presentation is the UI's
job**. Formatting an instant into a viewer's time zone, or a money value into
`€1.999,00`, happens in the presentation layer against the canonical forms
here. That half of the rule is [`090-web-client.md`](090-web-client.md) WC4's.
A server that emits pre-localised values has baked one viewer's locale into
every consumer and turned every other consumer's rendering into a parsing
job.

A **calendar date** (a birthdate, a due date, a holiday) is not an instant
and does not get a time or a zone glued on. It is RFC 3339 `full-date`:
`2026-08-31`. A birthdate stored as midnight-UTC is off by one for half
the planet, permanently.

Storage profile: MySQL columns are `DATETIME(3)` holding UTC, or
`DATETIME(6)` where the repository pins six digits. They are never
`TIMESTAMP`, whose 2038 ceiling and session-zone conversion are both traps.
Calendar dates use `DATE`. Other engines state their profile in the
[structured-data standard](025-structured-data.md) as they are admitted.

### IP5. Money is integer minor units plus an explicit currency

Kind: **requirement**

A monetary amount on the wire is two fields that travel together: an
**integer count of minor units** and an **ISO 4217 uppercase currency
code**. For example, `{"amount": 1999, "currency": "USD"}` is $19.99.
`{"amount": 1999, "currency": "JPY"}` is ¥1999, because the minor-unit
exponent is the currency's, not a universal 2. ISO 4217 says JPY has zero
decimals. IEEE 754 floats are not admitted for money in any wire shape:
`0.1 + 0.2` is the whole argument. An amount without a currency is not an
amount, and a currency assumed from context is a defect waiting for the
first non-USD tenant.

Sub-minor-unit precision (per-unit prices, FX rates) belongs to the standard
of the capability that needs it; this rule forbids floats and implied
currencies, not precision.

### IP6. A duration is an ISO 8601 duration

Kind: **convention**

A span of time on the wire is an **ISO 8601 duration string**:
`PnYnMnWnDTnHnMnS`. For example, `P1D` is a day and `PT4H` is four hours.
This covers every API field, event field, declaration and stored value that
holds a span: a deadline, a grace period, an SLA, a retention window.

It is not a bare number of seconds or milliseconds with the unit in the
field name. That is IP4's Unix-integer problem again. The unit lives outside the
value, and the first consumer that reads it wrongly is off by a factor of a
thousand. The exception is a **measurement**, such as a latency the
server observed. A `duration_ms` count is a sample, not a setting, and a
number is its honest type.

The direction is IP4's:

1. **Accept liberally.** An API accepts any valid ISO 8601 duration,
   including weeks and a fraction on the lowest-order component.
2. **Emit canonically.** Zero components are dropped, and a duration of
   nothing is `PT0S`. A server never folds one unit into another on the
   way out: `PT36H` stays `PT36H`.

**Years and months are calendar units, not fixed lengths.** A month is 28
to 31 days, and a year 365 or 366. They convert to each other, because a
year is always twelve months, but never to days. A product that needs a
fixed span refuses a calendar unit by name in its validation error.

How a person sees and enters a duration is the presentation layer's job,
in [`090-web-client.md`](090-web-client.md) WC4.

### IP7. An idempotency key is a UUID, and another form only where its situation demands one

Kind: **convention**; a key no other caller can guess: **requirement**

An idempotency key names one attempt at one request, so that a repeat of
the attempt is recognised ([`050-http.md`](050-http.md) HA6). The client
mints it. It is not the id of a row, and no part of IP2 fits it. A row
public id addresses a row the server creates. A display handle is read by a
person, and a credential is a secret.

The HTTP field that carries the key is specified by
`draft-ietf-httpapi-idempotency-key-header`, an Internet-Draft and not an
RFC. PC2 takes the standard first, and no RFC exists. This rule therefore
follows the draft where its shape is settled, and pins what it leaves open.

The draft recommends a UUID ([RFC 9562](https://www.rfc-editor.org/rfc/rfc9562))
or a similar random value. It fixes no length, no alphabet and no expiry.
Its security section asks each resource to publish a fixed key format and
to check every key against it. This rule is that format.

#### The recommended form: a UUID

| Format | Use when | Profile |
|---|---|---|
| **UUIDv4** | The default. Any client that holds the key until its retries end: a browser, a service, a job. | RFC 9562, random, lowercase canonical hyphenated. A browser mints it with `crypto.randomUUID()`. |
| **UUIDv7** | A client whose generator already mints UUIDv7 for its own rows. Accepted, never required. | RFC 9562, lowercase canonical hyphenated. |

Why UUIDv4 is the default: every client mints it natively, a browser
included, and a client is where the key is born (090 WC3). Its 122 random
bits mean two clients that never coordinate do not collide. A collision
becomes likely only near 2^61 keys. A guessed key is the draft's named
attack: a caller that guesses another's key reads the cached response. A
random key leaves nothing to guess.

Why the store's index does not move the default to UUIDv7: IP2 prefers
UUIDv7 for a row because a growing table pays for random inserts. The
idempotency store holds a key only for its stated window, so the table
never grows past one window's requests. The random-insert cost falls on a
bounded table. A browser would otherwise carry a generator of its own.

Why UUIDv7 is accepted at all: its first 48 bits are its creation time. For
a request key that is the request's own time, which the server already
holds. The leak IP2 weighs costs nothing here. Its 74 random bits are
enough inside one caller's scope (HA6). A service that mints UUIDv7 for its
rows then needs no second generator.

#### Alternatives, each for one situation

A UUID minted at random fits every client that can keep it between
attempts. Two situations break that assumption, and each has its form.

| Situation | Format | Why a random UUID does not fit |
|---|---|---|
| The caller keeps nothing between attempts and rebuilds the request from scratch, such as an agent's tool server retrying a call it lost the answer to. | **UUIDv5**, derived from the call: RFC 9562, name-based, lowercase canonical hyphenated. The namespace is a UUID the deriving component fixes. The name covers the caller's identity, the method, the route, the body and any attempt word the caller names. | A random key on the retry is a new key, so the work runs twice. The caller holds nothing but the call, so the key has to come from the call. |
| The service is the client of a third party that defines its own key, such as a payment or notification provider ([`057-jobs.md`](057-jobs.md), [`058-notifications.md`](058-notifications.md), [`075-billing.md`](075-billing.md)). | **The provider's format.** A UUID or a row public id where the provider accepts one. Otherwise the provider's shape, minted as randomly as that shape allows or derived from the row's public id. | The provider's API decides what it accepts, and this catalog does not govern it. The rule binds what a service accepts, and what it sends to another Aurum Alpha service. |

A derived key carries the entropy of its name and no more. Anyone who can
guess the caller, the route and the body can rebuild it. The draft's
security section names that risk. Two things answer it. The name covers the
caller's identity, and HA6 scopes the store to the caller. A peer that
rebuilds another caller's key then sends a key of its own, and replays
nothing.

IP2 refuses name-derivation for a row because a derived row id addresses
someone else's row. A derived key addresses only its own caller's attempt,
so the objection does not carry over. SHA-1's collision weakness does not
reach it either. The only keys a UUIDv5 key competes with are its own
caller's, so a forged collision harms only the forger.

A caller that means to repeat an identical request on purpose mints a new
UUIDv4. A deriving caller adds a new attempt word to the name.

The formats are the whole limit. A key in an admitted form is admitted at
its own length, and no other string is admitted at any length. The server
checks the shape and never branches on which form a key takes (IP3).

#### Never admitted

- **A short token a person or a model types.** Either one picks a guessable
  key, which is the draft's named attack.
  A tool that takes a person's word folds it into a derived key's name
  instead.
- **A composite key a resource defines, such as `tenant-4821:1007`.** The
  draft shows the shape. It is predictable from the ids in it, and those ids
  name rows, so the key reads as a type field (IP3).
- **A counter, a sequence or a timestamp alone.** Each is guessable from the
  last one seen.
- **A value that carries a secret or personal data.** A key is logged and
  stored in plain text for the window. An email address in a key is personal
  data in every log line ([`082-data-subject-rights.md`](082-data-subject-rights.md)).
- **A display handle (part B).** A handle is an attribute of a row, and a
  person quotes it. A key names an attempt, which no row holds and nobody
  quotes. A prefix on a key is a type label, and a server that reads it
  breaks IP3.
- **A nanoid.** IP2 admits it only where a person types the id, and nobody
  types a key. Its alphabet also accepts every display handle, so a check
  for a nanoid admits the form refused above.
- **UUIDv1 and UUIDv6.** Each carries the minting host's MAC address and its
  clock.
- **UUIDv3 and UUIDv8.** UUIDv3 does the job of UUIDv5 with MD5, and one
  name-based form is enough. UUIDv8's layout is the vendor's, so no two
  languages mint it alike.
- **ULID.** PC2, as IP2 says.
- **An uppercase or unhyphenated UUID.** The server compares keys byte for
  byte (IP3), so a second spelling of one key is a second key.

## The artifacts

Per PC3, the contract lives under
[`contracts/identifiers/`](../contracts/identifiers/):

- **`primitives.schema.json`**: JSON Schema (2020-12) `$defs` for
  `uuidv7`, `uuidv4`, `nanoid`, `prefixedHandle`, `publicId` (the row union),
  `uuidv5`, `idempotencyKey`, `timestamp`, `timestampInput`, `date`,
  `duration`, `money`, `currency`. `prefixedHandle` is the display handle of
  part B. `idempotencyKey` is IP7's union of the forms a service accepts.

  Every other contract's
  schema references these by `$ref` rather than restating a pattern: one
  source of truth per primitive, mechanically. The two timestamp defs carry
  IP4's direction. Request-side schemas reference `timestampInput` (any
  valid RFC 3339). Everything stored or emitted references `timestamp`
  (canonical `Z`). A response schema referencing `timestampInput` has the
  rule backwards.
- **`corpus.json`**: the conformance corpus as data, in two parts.
  `validity`: values that must be accepted or rejected against a named
  `$def`. `canonical`: parse-then-emit cases, where an implementation reads
  `input` and must emit exactly `emit`. An implementation in any language
  passes the whole file or names the case it fails.
