# Identifiers and Primitive Representations

## Why This Exists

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

## The Rules

### IP1. Internal Keys Never Leave the Service

Kind: **requirement**

A database usually identifies its rows with integer primary keys and foreign
keys. These integers are an implementation detail of storage. They do not
appear in URLs, API payloads, events, logs, or anything else that leaves the
service.

A row that can be addressed from outside the service has a **separate, opaque
public identifier**. *Opaque* means that the identifier has no meaning that a
reader can extract. The service generates the public id when it creates the
row, and stores it beside the internal key. The public id is unique, and it
never changes during the life of the row. The internal key joins tables, and
the public id addresses the row from outside.

Two rules follow from this separation:

- **Never expose the sequence.** If ids are consecutive numbers, a caller can
  request each number in turn. The caller then discovers rows that it was not
  told about. This is a resource-enumeration vulnerability. The numbers also
  disclose business metrics. For example, an invoice number can reveal the
  order volume.
- **Choose the public format deliberately** (IP2). A product could make a UUID
  column the primary key and expose that column. The sequence is then no longer
  exposed, but the public id is still tied to storage. It must be possible to
  replace the public id without a schema migration that changes every foreign
  key.

**The public id is never the primary key and never the target of a foreign
key.** Joins use the internal key. A public id is also never a credential. It
names a row, and authorization decides whether the caller can access that row.

**At every boundary, `id` is the public id.** A boundary is a JSON or event
member, a URL parameter or a log field. It is also an API type, a domain type,
or a parameter outside the storage layer. A name that crosses a boundary has
one of two forms. It is `id` (`ID` in Go, `$id` in PHP), or it is
`<entity>_id`, which is a reference to another entity. The value is a public id
of IP2 part A, or a display handle of IP2 part B where the field is declared as
one. The value is never an internal key.

Inside the database and the storage layer, the internal key keeps its
conventional name, `id`. Integer references are named `<entity>_id`, and the
public id column is named `public_id`. The storage layer translates between the
internal names and the public names. The integer never appears outside that
layer under the name `id`. The column types are stated in SD7 of
[`025-structured-data.md`](025-structured-data.md).

### IP2. The Public Id Format Table

Kind: **convention**

The purpose of an id decides its format. The format is not whatever the first
available library happens to generate. This rule covers three cases:

- **Part A** is the id that addresses a row.
- **Part B** is a display handle. It is a special case of a public identifier,
  and a person is meant to read it.
- **Part C** is an issued credential, which is not an identifier at all.

#### Part A. Row Public Ids

A row public id addresses a row in a URL, a payload, an event or a grant scope.
A *grant scope* is the part of the product in which a grant of a role applies,
such as one tenant (070 RB5).

| Format | Use when | Profile |
|---|---|---|
| **UUIDv7** | This is the default. Use it for any row that is addressed from outside, and for every table that grows to a high volume. | RFC 9562. The wire form is lowercase, canonical and hyphenated, for example `01923e8a-7f4e-7cc3-9a2b-3f8d2c1b0a99`. The column has the native `uuid` type. The application generates the value until the pinned engine generates it natively. |
| **UUIDv4** | Use it for a row whose creation time or creation order is itself sensitive. Examples are an account, an invitation, and a record whose rate of creation is private. | RFC 9562, random, lowercase, canonical and hyphenated. Postgres generates it with `gen_random_uuid()`. The column has the native `uuid` type. |
| **nanoid** | Use it only for an id that a person types or reads aloud, where 36 characters are too many. Never use it for a high-volume table. | The alphabet is `A-Za-z0-9_-` (the nanoid default) and the length is ≥ 12. A cryptographically secure random number generator (CSPRNG) generates it. The column has a unique index, and the insert is retried on a collision. It is stored under a binary collation, which compares exact bytes. The generator also retries when its output has the shape of a display handle (`<prefix>_` then base62). A row public id is then never mistaken for a display handle. |

**UUIDv7 is the default, and a random id is not.** Every request finds its row
through `public_id`. The column therefore has a unique index, and every insert
writes to that index. A random value is inserted at a random leaf of the index.
Such inserts split index pages, make the index larger, and require the database
to keep the whole index in memory.

A UUIDv7 starts with a time value, so each new value is inserted at the right
edge of the index. Recent rows stay cached, and the index stays compact. Both
of the engines that [`025-structured-data.md`](025-structured-data.md) admits,
Postgres and MySQL, recommend an ordered UUID for exactly this reason.

UUIDv7 has one cost. Its first 48 bits are its creation time, and anyone who
has the id can read them. For most rows, this disclosure does not matter. Where
the creation instant or the creation rate is itself private, the row uses a
UUIDv4. The index cost then applies to a table that stays at a modest size.

**A short id is a nanoid, and not a truncated UUID.** The use case is a short
handle. A truncated UUID is a nonstandard format that still has the name of a
standard, so it has the disadvantages of both. A nanoid has at least 12
characters from a 64-symbol alphabet, which gives about 71 bits of randomness.
With a unique index and a retried insert, a collision is not a practical
problem.

A nanoid is random and wider than 16 bytes, so it is the slowest of the three
formats to index. A UUID with its hyphens removed fails in the same way as a
truncated UUID. It is neither a nanoid nor a UUID, and it is not admitted.

Three formats are **not admitted**:

- **ULID.** ULID answers the same question as UUIDv7, and PC2 does not permit a
  second answer. ULID is a specification with libraries. UUIDv7 is defined by
  an RFC and has native column types.
- **Sequential integers as public ids.** IP1 refuses them.
- **UUIDv1, UUIDv3 and UUIDv5.** UUIDv1 discloses a MAC address, which is the
  hardware address of the generating machine. UUIDv3 and UUIDv5 are derived
  from a name. A row public id has no use case for any of them.

A row public id does not state its type. A prefix such as `lic_` on the address
of a location tells every caller what kind of thing the id names. The prefix
also encourages a service that parses the id to select its behaviour from the
prefix, which IP3 does not permit. The type belongs in the route and in a
field.

An id is never derived from other data, such as the subject that an identity
provider assigns. A derived id can be guessed as easily as its source.

The nanoid alphabet contains `_`, so every display handle also has the shape of
a valid nanoid. A schema cannot distinguish the two. The rule is therefore
enforced at three points: the generator, the `CHECK` constraint on a nanoid
`public_id` column (SD7), and review.

#### Part B. Display Handles

A display handle is a special case of a public identifier. It is a value that
is deliberately shown to a person, for support, integration or connectivity.
Without one, the person has to read a nanoid or a UUID out of a URL. Examples
are the account id on a settings page, the connection id of an integration, and
the id of an API key. The id of an API key is separate from its secret, which
part C covers. The prefix tells the reader what kind of thing the value names.

| Format | Profile |
|---|---|
| **Display handle** | The form is `<prefix>_<body>`. The prefix is lowercase, `[a-z][a-z0-9]{0,7}`, and one underscore follows it. The body uses the **base62 alphabet only** (`A-Za-z0-9`, no `_` or `-`). Its length is ≥ 12, and a CSPRNG generates it. The first underscore therefore always marks the end of the prefix. Each concept has one stable prefix, which is recorded in the documentation of the owning service. |

A display handle is **an attribute of the row, stored beside its row public
id**. It has its own column, such as `accounts.account_ref`. The column is
unique, indexed and immutable, and the service generates the handle when it
creates the row. The handle is never the primary key, the row public id, or the
target of a foreign key. It is never a URL path segment, a grant scope, an
audit `target.id`, an event `subject` or a log field.

A person quotes the handle, for example to a support team. A support or
integration surface can find a row by its handle, and nothing else addresses a
row by it. A person who quotes a handle has not proved who they are. A surface
that finds a row by handle therefore authenticates the caller in another way.

#### Part C. Issued Credentials

A product can issue a credential to a caller, such as an API key. That
credential is neither a row public id nor a display handle. It is secret, and
the way it is stored, shown and revoked is not a question about identifiers.
This standard covers only the part that concerns identifiers.

A credential can have an issuer prefix, so that a person or a secret scanner
can tell which system issued it. The prefix is a label, and no service selects
its behaviour from it. A credential is never the public id of a row, and it is
never a primary key or a foreign key. It never appears in a URL path, a grant
scope or an audit `target.id`.

### IP3. Ids Are Opaque

Kind: **requirement**

An identifier can appear to contain useful information, such as a time or a
type. No consumer parses meaning out of an identifier. Two examples show how
the rule applies:

- **The timestamp inside a UUIDv7.** It exists so that new rows are inserted
  close together in the index. It is not an API, and nothing reads it back.
- **The prefix on a display handle.** It is for the person who reads a screen.
  A service that changes its behaviour because of the prefix has turned the id
  into a type field. The type belongs in a field of its own.

One action is permitted on an id that another service issued: an equality
comparison, byte for byte. This is also the reason that each wire form has
exactly one letter case. A consumer that ignores the case of ids has created a
second definition of equality.

### IP4. Timestamps Are RFC 3339 UTC, and a Date Is Not a Timestamp

Kind: **requirement**

The rule has three stages, and their direction matters:

1. **Accept liberally.** An API accepts any valid RFC 3339 instant as input,
   including a form with a time zone offset. For example, a caller in Sydney
   sends `+11:00`, and that input is correct.
2. **Normalise before persistence.** The server converts the instant to UTC at
   the edge, which is the point where the request enters the service. It
   truncates the digits that are finer than the repository's pinned precision.
   The stored value is always the normalised instant. Nothing after the edge
   ever receives a form with an offset.
3. **Emit canonically.** Everything that the service produces, such as a
   response, a log line or an event, uses one form. That form is **RFC 3339,
   UTC, with the `Z` suffix, at the repository's one pinned fractional
   precision**. An example is `2026-08-31T14:07:02.417Z`.

Two other output forms are not permitted. A Unix integer is unreadable in logs,
and its unit is ambiguous. A form with an offset, such as `+02:00`, makes two
equal instants into two different strings. Deduplication that compares strings
then fails.

The precision is **three digits by default, and it can only increase**. A
repository that needs finer timekeeping pins six or nine digits instead. It
states this in its own **Conventions** section. It applies that precision to
every value that it emits. The precision is never fewer than three digits, and
widths are never mixed. When each emitter has one fixed width, two equal
instants are always equal strings.

A clock produces every timestamp. Nobody writes one by hand.

**The server emits base representations, and presentation is the task of the
user interface**. The presentation layer converts an instant to the viewer's
time zone, or formats an amount of money as `€1.999,00`. It works from the
canonical forms in this standard. That half of the rule belongs to
[`090-web-client.md`](090-web-client.md) WC4. A server that emits localised
values has fixed the locale of one viewer for every consumer. Every other
consumer must then parse the localised text before it can display the value.

A **calendar date**, such as a birthdate, a due date or a holiday, is not an
instant. It is never given a time or a time zone. Its form is the RFC 3339
`full-date`, for example `2026-08-31`. If a birthdate is stored as midnight in
UTC, it is permanently wrong by one day for half of the world.

The storage profile for MySQL is as follows. A timestamp column is
`DATETIME(3)` and contains UTC, or `DATETIME(6)` where the repository pins six
digits. A timestamp column is never `TIMESTAMP`, for two reasons. That type
cannot represent dates after 2038, and it converts values through the time zone
of the session. A calendar date uses `DATE`. The profile of each other engine
is stated in the [structured-data standard](025-structured-data.md) when the
engine is admitted.

### IP5. Money Is Integer Minor Units Plus an Explicit Currency

Kind: **requirement**

A monetary amount on the wire consists of two fields that are always sent
together. One is an **integer count of minor units**, and the other is an **ISO
4217 uppercase currency code**. A *minor unit* is the smallest unit of a
currency, such as the cent. For example, `{"amount": 1999, "currency": "USD"}`
is $19.99.

The number of decimal places belongs to the currency, and it is not always 2.
ISO 4217 states that JPY has zero decimals. `{"amount": 1999, "currency":
"JPY"}` is therefore ¥1999.

IEEE 754 floating-point numbers are not admitted for money in any wire format.
The sum `0.1 + 0.2` shows the reason, because its floating-point result is not
exactly 0.3. An amount without a currency is not an amount. If a service
assumes the currency from the context, the assumption becomes a defect with the
first tenant that does not use USD.

Some values need a precision finer than one minor unit, such as a price per
unit or a foreign exchange rate. The standard of the capability that needs such
a value defines it. This rule forbids floating-point numbers and implied
currencies. It does not forbid precision.

### IP6. A Duration Is an ISO 8601 Duration

Kind: **convention**

A span of time on the wire is an **ISO 8601 duration string** in the form
`PnYnMnWnDTnHnMnS`. For example, `P1D` is one day and `PT4H` is four hours. The
rule covers every API field, event field, declaration and stored value that
contains a span. Examples are a deadline, a grace period, a service level
agreement (SLA) and a retention window.

A span is not a bare number of seconds or milliseconds with the unit in the
name of the field. That form has the same problem as the Unix integer in IP4.
The unit is stored outside the value. A consumer that assumes the wrong unit is
then wrong by a factor of a thousand.

The exception is a **measurement**, such as a latency that the server observed.
A `duration_ms` count is a sample and not a setting, so a number is the correct
type for it.

The direction is the same as in IP4:

1. **Accept liberally.** An API accepts any valid ISO 8601 duration, including
   weeks and a fraction on the lowest-order component.
2. **Emit canonically.** The server omits each component that is zero, and it
   writes a duration of nothing as `PT0S`. A server never converts one unit
   into another in its output. For example, `PT36H` stays `PT36H`.

**Years and months are calendar units, not fixed lengths.** A month has 28 to
31 days, and a year has 365 or 366. A year is always twelve months, so years
and months convert to each other. They never convert to days. A product that
needs a fixed span refuses a calendar unit, and its validation error names that
unit.

The presentation layer decides how a person sees and enters a duration, as
[`090-web-client.md`](090-web-client.md) WC4 states.

### IP7. An Idempotency Key Is a UUID, and Another Form Only Where Its Situation Demands One

Kind: **convention**; a key no other caller can guess: **requirement**

A client sometimes has to repeat a request because it did not receive the
answer. An idempotency key names one attempt at one request, so that the server
recognises a repeat of that attempt ([`050-http.md`](050-http.md) HA6). The
client generates the key. The key is not the id of a row, and no part of IP2
fits it. A row public id addresses a row that the server creates, a display
handle is read by a person, and a credential is a secret.

The HTTP field that contains the key is specified by
`draft-ietf-httpapi-idempotency-key-header`. That document is an Internet-Draft
and not an RFC. PC2 requires a published standard first, and no RFC exists for
this field. This rule therefore follows the draft where its form is settled,
and it makes the choices that the draft leaves open.

The draft recommends a UUID ([RFC
9562](https://www.rfc-editor.org/rfc/rfc9562)) or a similar random value. It
fixes no length, no alphabet and no expiry. Its security section asks each
resource to publish a fixed key format and to check every key against that
format. This rule is that format.

#### The Recommended Form: A UUID

| Format | Use when | Profile |
|---|---|---|
| **UUIDv4** | This is the default. Use it for any client that keeps the key until its retries end, such as a browser, a service or a job. | RFC 9562, random, lowercase, canonical and hyphenated. A browser generates it with `crypto.randomUUID()`. |
| **UUIDv7** | Use it for a client whose generator already creates UUIDv7 values for its own rows. It is accepted and never required. | RFC 9562, lowercase, canonical and hyphenated. |

**UUIDv4 is the default because every client can generate it natively.** A
browser can also do so. The client is where the key is created (090 WC3). A
UUIDv4 has 122 random bits, so two clients that never coordinate do not produce
the same key. A collision becomes likely only near 2^61 keys.

A guessed key is an attack that the draft names. A caller that guesses the key
of another caller reads the cached response. A random key contains nothing that
an attacker can guess.

**The index of the key store does not change the default to UUIDv7.** For a
row, IP2 prefers UUIDv7. The reason is that random inserts are expensive in a
table that keeps growing. The idempotency store keeps a key only for its stated
window. The table therefore never grows beyond the requests of one window, and
the cost of random inserts is limited to a table of bounded size. If UUIDv7
were the default, a browser would need a generator of its own.

**UUIDv7 is accepted because its disclosure costs nothing here.** Its first 48
bits are its creation time. For a request key, that is the time of the request,
which the server already knows. The disclosure that IP2 considers therefore
does no harm in this case. Its 74 random bits are sufficient within the scope
of one caller (HA6). A service that generates UUIDv7 values for its rows then
does not need a second generator.

#### Alternatives, Each for One Situation

A randomly generated UUID suits every client that can keep it between attempts.
Two situations do not meet that condition, and each has its own form.

| Situation | Format | Why a random UUID does not fit |
|---|---|---|
| The caller keeps nothing between attempts and rebuilds the request from the beginning. An example is an agent's tool server that retries a call after it lost the answer. | **UUIDv5**, derived from the call: RFC 9562, name-based, lowercase, canonical and hyphenated. The namespace is a UUID that the deriving component fixes. The name covers the caller's identity, the method, the route, the body and any attempt word that the caller names. | A random key on the retry is a new key, so the work is done twice. The caller has nothing except the call, so the key has to be derived from the call. |
| The service is the client of a third party that defines its own key, such as a payment or notification provider ([`057-jobs.md`](057-jobs.md), [`058-notifications.md`](058-notifications.md), [`075-billing.md`](075-billing.md)). | **The provider's format.** Use a UUID or a row public id where the provider accepts one. Otherwise use the provider's form. Generate it as randomly as that form allows, or derive it from the row's public id. | The provider's API decides what it accepts, and this standard does not govern that API. The rule applies to what a service accepts, and to what it sends to another service that follows these standards. |

A derived key is only as difficult to guess as the name from which it is
derived. Anyone who can guess the caller, the route and the body can rebuild
the key. The security section of the draft names that risk. Two measures
address it. The name covers the caller's identity, and HA6 keeps the stored
keys of each caller separate. If another caller rebuilds the key, it sends the
key as its own, and no stored response is replayed to it.

IP2 refuses a name-derived id for a row, because a derived row id addresses a
row that belongs to somebody else. A derived key addresses only the attempts of
its own caller, so that objection does not apply here. The collision weakness
of SHA-1, the hash function of UUIDv5, does not matter here either. A UUIDv5
key can collide only with other keys of the same caller, so a forged collision
harms only the forger.

A caller that intentionally repeats an identical request generates a new
UUIDv4. A caller that derives its keys adds a new attempt word to the name.

The admitted formats are the only limit. A key in an admitted form is admitted
at the length of that form, and no other string is admitted at any length. The
server checks the form of a key. It never changes its behaviour because of
which form the key has (IP3).

#### Never Admitted

- **A short token a person or a model types.** Either one chooses a key that
  can be guessed. A guessed key is the attack that the draft names. When a tool
  takes a word from a person, it includes the word in the name of a derived key
  instead.
- **A composite key a resource defines, such as `tenant-4821:1007`.** The draft
  shows this form. The key can be predicted from the ids in it. Those ids name
  rows, so the key acts as a type field (IP3).
- **A counter, a sequence or a timestamp alone.** Each can be guessed from the
  last value that somebody saw.
- **A value that contains a secret or personal data.** A key is logged, and it
  is stored in plain text for the window. An email address in a key is personal
  data in every log line
  ([`082-data-subject-rights.md`](082-data-subject-rights.md)).
- **A display handle (part B).** A handle is an attribute of a row, and a
  person quotes it. A key names an attempt, which no row contains and nobody
  quotes. A prefix on a key states a type, and a server that reads it violates
  IP3.
- **A nanoid.** IP2 admits it only where a person types the id, and nobody
  types a key. Its alphabet also accepts every display handle. A check for a
  nanoid would therefore admit the form that the item above refuses.
- **UUIDv1 and UUIDv6.** Each contains the MAC address and the clock of the
  machine that generated it.
- **UUIDv3 and UUIDv8.** UUIDv3 does the same work as UUIDv5 with the MD5 hash
  function, and one name-based form is sufficient. Each vendor defines its own
  layout for UUIDv8, so no two languages generate it in the same way.
- **ULID.** PC2 refuses it, as IP2 states.
- **An uppercase or unhyphenated UUID.** The server compares keys byte for byte
  (IP3), so a second spelling of one key is a second key.

## The Artifacts

As PC3 requires, the contract is stored under
[`contracts/identifiers/`](../contracts/identifiers/):

- **`primitives.schema.json`** contains JSON Schema (2020-12) `$defs` for
  `uuidv7`, `uuidv4`, `nanoid`, `prefixedHandle`, `publicId`, `uuidv5`,
  `idempotencyKey`, `timestamp`, `timestampInput`, `date`, `duration`, `money`
  and `currency`. `publicId` is the union of the row formats. `prefixedHandle`
  is the display handle of part B. `idempotencyKey` is IP7's union of the forms
  that a service accepts.

  The schema of every other contract refers to these definitions by `$ref` and
  does not repeat a pattern. The references themselves therefore keep exactly
  one source for each primitive. The two timestamp definitions state the
  direction of IP4. A schema for a request refers to `timestampInput`, which
  accepts any valid RFC 3339 instant. A schema for anything stored or emitted
  refers to `timestamp`, which is the canonical `Z` form. A response schema
  that refers to `timestampInput` applies the rule in the wrong direction.
- **`corpus.json`** contains the conformance test cases as data, in two parts.
  The cases in `validity` are values that must be accepted or rejected against
  a named `$def`. The cases in `canonical` test reading and then writing. An
  implementation reads `input` and must emit exactly `emit`. An implementation
  in any language passes the whole file, or it names the case that it fails.
