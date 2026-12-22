# Reading and writing the Idempotency-Key field

A service reads the `Idempotency-Key` field of a request with a reader it
takes from its platform module. The reader parses the field as the draft
specifies and checks the key against the forms 020 IP7 admits. A field it
cannot accept answers HA6's `400`. A client writes the field with a
minting function and a serializer from the same module. A caller that keeps
nothing between attempts derives its key from the call with a helper beside
them. What the service stores against the key, and for how long, stays the
service's.

## Status

`building`.

The sections below describe the code each implementation built.

## What it answers

| Rule | What this design takes from it |
|---|---|
| [050 HA6](../standards/050-http.md) | The field is an RFC 9651 Item whose value is a String, quoted on the wire. A field that does not parse, a value that is not a String, or a String in a form IP7 does not admit answers `400 malformed-idempotency-key`. The store is keyed on the authenticated caller, inside its tenant, and the key. |
| [020 IP7](../standards/020-identifiers.md) | The admitted forms: UUIDv4 by default, UUIDv7 accepted, UUIDv5 derived from the call by a caller that keeps nothing between attempts. What the derived key's name covers: the caller's identity, the method, the route, the body and an attempt word. The forms are the whole limit, compared byte for byte. |
| [020 IP3](../standards/020-identifiers.md) | The server never branches on which form a key takes. |
| [020, the artifacts](../standards/020-identifiers.md) | `idempotencyKey` in [`contracts/identifiers/primitives.schema.json`](../contracts/identifiers/primitives.schema.json) is the check, and its corpus cases are the validity half of the tests. |
| [050 HA3](../standards/050-http.md) | The refusal is the RFC 9457 envelope with `request_id`, under the slug [`contracts/http/problem-types.json`](../contracts/http/problem-types.json) pins. |
| [050 HA7](../standards/050-http.md) | A request carrying a key is one a client may retry, so the client keeps the key across its attempts. |
| [090 WC3](../standards/090-web-client.md) | A browser mints the key with `crypto.randomUUID()`, sends it as HA6's quoted String, and reuses it on retry. |
| [020 IP2](../standards/020-identifiers.md) | The caller in the store's key is the user's row public id, never a provider subject. |
| [060 AU9](../standards/060-auth.md) | The anonymous principal and the link principal, which name no caller of their own. |

| Specification | What this design takes from it |
|---|---|
| draft-ietf-httpapi-idempotency-key-header-09, section 2.1 | The field is an Item Structured Header Field, and its value MUST be a String. It defines no parameter. |
| draft-ietf-httpapi-idempotency-key-header-09, section 5 | A resource publishes a fixed key format and validates every key against it before it processes the request. IP7 is the format; the reader is the validation. |
| RFC 9651 section 3.3.3 | A String is zero or more printable ASCII characters, 0x20 to 0x7E, between double quotes. `\"` and `\\` are its only escapes. |
| RFC 9651 section 4.2 | Every field line of the field is joined with a comma before parsing, leading and trailing SP is discarded, and anything left after the Item fails the parse. A failed parse lets a recipient treat the message as malformed, which is what HA6's `400` does. |
| RFC 9651 sections 4.2.3, 4.2.3.2 and 4.2.4 to 4.2.10 | Parameters, their keys, and each bare item type a parameter's value can take, each parsed to its end. |
| RFC 9651 section 2.3 | A field specification is discouraged from making an unrecognised parameter an error. |
| RFC 9562 sections 5.4 and 5.5 | The UUIDv4 and UUIDv5 layouts: random bits, or the SHA-1 of a namespace and a name, with the version and variant bits set. |
| RFC 9562 appendix A.4 | The UUIDv5 test vector every implementation passes. |
| RFC 9110 section 5.5 | A field value carries no leading or trailing whitespace, so SP and HTAB around it are not part of it. |

## How it works

### The shared cases

The shared cases are a contract, [`contracts/idempotency/`](../contracts/idempotency/).
Every implementation passes its corpus by case id. The corpus fixes four
things: reading the field, writing it, the UUIDv5 test vector, and deriving a
key from a call. The vocabulary carries the package's names.

### Reading the field

The reader takes the request's field lines for `Idempotency-Key`, in order,
and answers one of three outcomes:

| Outcome | When |
|---|---|
| **absent** | The request has no field line for it. |
| **a key** | The field parses, and the String's content is in an admitted form. The key is that content, without the quotes. |
| **refused** | `malformed`: the field is no RFC 9651 Item whose bare item is a String. `unadmitted_form`: it is, and the String holds no form IP7 admits. |

The parse is RFC 9651's, for an Item, held to a String:

1. **Join every field line** with a comma and a space, as section 4.2 does.
   A second field line therefore leaves a comma after the Item, and the parse
   fails. A repeated field is refused through the grammar, with no rule of its
   own.
2. **Strip SP and HTAB** from both ends. Most servers strip them before the
   parser sees the value. The reader strips them again, so one server's habit
   cannot change the answer.
3. **The bare item must be a String.** The first character is a double quote.
   Anything else, a bare UUID, a Token or a Byte Sequence, is `malformed`. The
   reader never parses the bare item as another type to say which: HA6
   answers each the same.
4. **The String is parsed strictly.** Each character is 0x20 to 0x7E. A
   backslash is followed by `"` or `\`, and by nothing else. The String ends
   at the first unescaped double quote, and one must come.
5. **Parameters are parsed to their end, then ignored.** Each is a `;`, any
   SP, a key, and an optional `=` and bare item. A key is a lowercase letter
   or `*`, then any of lowercase letters, digits, `_`, `-`, `.` and `*`. The bare
   item is any of RFC 9651's types: Integer, Decimal, String, Token, Byte
   Sequence, Boolean, Date or Display String. Each is parsed to its end by its
   own section's rules, so a malformed parameter fails the whole field.
6. **Nothing follows** but SP. A space before a `;` is something.
7. **The content is checked** against primitives' `idempotencyKey`. That is
   a lowercase, hyphenated UUID. Its version digit is 4, 7 or 5, and its
   variant digit is 8, 9, a or b. One expression covers the three forms, and
   the reader does not say which form matched (IP3).

The reader bounds nothing itself. A field longer than the server's header
limit never reaches it, and its parse is one pass over the value.

### The refusal

A refused field is answered before the handler runs:

- **Status** `400`, `Content-Type: application/problem+json`.
- **Body** the product's base and `malformed-idempotency-key` as the type,
  `title: Malformed Idempotency-Key`, `status`, `instance` without its query
  string, `request_id`, and a `detail`.
- **The detail names the case.** For `malformed`: the field is not an RFC
  9651 String, and the key is sent quoted, as `Idempotency-Key: "<uuid>"`.
  For `unadmitted_form`: the key is not a lowercase UUIDv4, UUIDv7 or UUIDv5.
  The detail never echoes the field's value, which the client already holds.

A refusal is not logged by the reader. It is a client's defect that the
client learns from the response, and the request's own access log line
already records the `400`.

An absent field is not refused. Whether an endpoint requires a key is HA6's
requirement on that endpoint, so the binding passes an absent field on and the
endpoint decides.

### The store's key

HA6 keys the store on the caller, inside its tenant, and the key. The reader
hands over those three, never one string that joins them:

| Member | Value |
|---|---|
| `tenant` | The tenant of the active grant, as audit's `tenant_id` names it. Empty for a session acting in no tenant. |
| `caller` | The signed-in user's row public id, read from the verified principal. |
| `key` | The key, exactly as it arrived inside the quotes. |

A product stores them as three columns under one unique index. A store that
joins them into one string invents a separator, and a separator is a second
place for two callers' keys to meet.

**An anonymous principal and a link principal name no caller.** The anonymous
principal is every caller without a session. A link principal's subject is
the same for every holder of the link. The reader still reads and checks
the field for them, so a malformed field is refused for everyone. It hands
over no scoped key, and says that the caller is missing. An endpoint that
takes a key from such a caller decides its own scope.

### Writing the field

A client that sends a request to an Aurum Alpha service writes the field in
three steps.

1. **Mint once per act.** The key is minted when a person or a job decides to
   act, before the first attempt. The default is a UUIDv4 from the language's
   cryptographic generator. A browser and Node call `crypto.randomUUID()`.
   Where a language has no UUID function, it takes 16 bytes from the
   operating system's generator and sets RFC 9562's version and variant bits.
2. **Serialize as a String.** The field value is the key between double
   quotes. An admitted form holds no `"` and no `\`, so nothing is escaped.
   **The serializer refuses a key in no admitted form**, the same check the
   reader makes. A client can hand over a key it already quoted, or one
   minted in another shape. It learns so at its own call, not from the
   server's `400`.
3. **Reuse on every retry.** A client's retry loop sends the same field on
   each attempt. A client that means to repeat an act on purpose mints a new
   key for it.

A key a service sends to a third party in that provider's own format is
outside this design, as it is outside IP7.

### Deriving a key from the call

A caller that keeps nothing between attempts derives its key, so its retry
rebuilds the same one. An agent's tool server retrying a call it lost the
answer to is the case IP7 names.

```text
key  = UUIDv5(namespace, name)
name = part(caller) part(method) part(path) part(body) part(attempt)
part(x) = the length of x's bytes as a 4-byte big-endian unsigned
          integer, then x's bytes
```

| Part | What it holds |
|---|---|
| `caller` | The identity the call is made for, such as the user's public id or the bearer's subject. |
| `method` | The HTTP method, as sent. |
| `path` | The request path the call is sent to. |
| `body` | The request body's bytes, exactly as sent. |
| `attempt` | A word the caller names to act again on purpose, and empty otherwise. |

**The namespace is the deriving component's own UUID**, fixed in its code and
passed to the helper, which holds no default. Changing it changes every
derived key, so a retry across the change runs its call twice. Two components
with different namespaces never derive the same key from the same call.

The UUIDv5 function underneath is exported too, and passes RFC 9562's test
vector: the DNS namespace and `www.example.com` give
`2ed6657d-e927-568b-95e1-2665a8aea6a2`. SHA-1 is the hash RFC 9562 fixes for
a UUIDv5. It names; it protects nothing, as IP7 says of a derived key.

**A code scanner that reports SHA-1 here as a weak algorithm is answered by
dismissing the finding as a false positive**, with this reason. RFC 9562
section 5.5 fixes the hash, and any other hash makes a key IP7 does not
admit. The hash names a retried call and keeps no secret. Guessing a key
gains nothing, because the caller is a part of the name and the store's key
is scoped to the caller (IP7, HA6). The code keeps SHA-1, and nothing is
written to quiet the scanner.

## Decisions

| Not taken | Why |
|---|---|
| Refusing a field that carries a parameter | RFC 9651 section 2.3 discourages making an unrecognised parameter an error, so that a field can gain one later. The draft defines none, and a parameter changes nothing about the key. |
| Ignoring whatever follows a `;` without parsing it | A field with an unparseable tail is not an RFC 9651 Item. Accepting it would admit a value no conforming parser accepts, and two implementations would disagree on where the tail ends. |
| Taking the first field line, as most header APIs do | RFC 9651 parses the joined value. Two field lines are two keys, and choosing one would answer a request the client did not send in one piece. |
| A rule that refuses a repeated field by name | The join already refuses it. A second rule would be a second answer to one question. |
| Ignoring a field that fails to parse, as RFC 9651 also allows | A request whose key is ignored is processed as one without a key, which is the double charge HA6 exists to prevent. HA6 chooses the malformed-message branch. |
| Telling `malformed` apart by the type the bare item parsed as | HA6 answers each with the same type and status, and a full parse of the bare item buys a sentence of detail. |
| Accepting the bare, unquoted UUID during a transition | The draft makes the String a MUST, and HA6 refuses the bare form so a client learns on its first request. |
| One string as the store's key, such as the caller, a space and the key | It invents a separator, and three columns under one unique index say the same thing without one. |
| A scoped key for the anonymous principal, by its address | Many callers share one address, and one caller moves between addresses. A key scoped that way replays one caller's response to another. |
| Rejecting a key's form in the client only | The server is the boundary, and the client's check is a courtesy that a client outside the platform modules does not make. |
| A NUL after each part of the derived name | A body can hold a NUL, so two different calls could build one name. A length prefix keeps each part's bytes inside it. |
| A default namespace in the helper | Every component would share one, and a namespace is how two components that send the same call keep their keys apart. |
| UUIDv3 for the derived key | IP7 admits one name-based form, and it is UUIDv5. |
| A pinned Structured Fields library in each language | The field needs one Item held to a String, with parameters skipped: one parser of a few hundred lines over a grammar RFC 9651 fixes, which the shared cases test. A general library brings Lists, Dictionaries and serialisation nobody here calls, into every product that links a platform module. The Go module carries no dependency at all, and the other modules keep to the same reasoning. |
| A UUID library | Every language here has a cryptographic generator and SHA-1 in its standard library, and a UUIDv4 or UUIDv5 is a few lines over them. |
| Another hash for the derived key, or code shaped to quiet a scanner's SHA-1 finding | RFC 9562 fixes SHA-1 for a UUIDv5, and another hash makes a key IP7 does not admit. The finding is dismissed with the reason under "Deriving a key from the call". |
| A regular expression to trim the field's whitespace | The field is the caller's. An anchored alternation backtracks over a long run of spaces and tabs, so each reader trims with an index from each end, which reads each character once. |
| A body hash in the store's key | HA6 compares the body to answer a changed body with `422`. That is the store's comparison, made after the lookup, and the lookup's key is the caller and the key. |

## Per language

| Language | Where it sits | Departure the language forces |
|---|---|---|
| Go | An `idempotency` package holds `Parse` over the field lines, `Admitted`, `New`, `Format`, `NewV5`, `Call` with `Derive`, and `Middleware`. The middleware takes `MiddlewareOptions` with the problem type base and a `CallerOf` function, as the rate limiter's does: the product says who the caller is, and the package reads no identity type. `From` reads the scoped key back inside the handler. | A key is a `string` and a namespace a `[16]byte`. The outcomes are a key and an error, with `ErrAbsent`, `ErrMalformed`, `ErrUnadmittedForm` and `ErrNoCaller` for `errors.Is`, and `Reason` spells the first two as the vocabulary does. |
| TypeScript, Node | An `idempotency` entry point holds `readIdempotencyKey` over the field lines, `isAdmittedKey`, `newIdempotencyKey`, `formatIdempotencyKey`, `uuidv5`, `callName` and `deriveIdempotencyKey`. `idempotency/express` holds `idempotencyKey`, a middleware taking the problem type base and a `callerOf` function, and `idempotencyScope`, which answers the scope, `'absent'` or `'no_caller'`. The middleware reads `headersDistinct`, so it sees every field line. Express stays an optional peer. | The reader answers a tagged union, `key`, `absent` or `refused` with its reason, where Go answers an error. `crypto.randomUUID()` mints the key, and `node:crypto` hashes the UUIDv5. |
| TypeScript, browser | The web client's `http` entry point holds `newIdempotencyKey`, `formatIdempotencyKey` and `isAdmittedKey`. Its request function takes the key unquoted and sends it through the serializer on every attempt. It carries no reader and no derivation: a browser holds its key until its retries end. | The serializer throws a `TypeError` on a key in no admitted form, an already quoted one included, before the request is sent. |
| PHP | `Platform\Idempotency` holds `Field::parse`, `Key::new`, `Key::format`, `Key::v5`, `Key::derive`, `Call`, `Scope` and `NoScope`. `Platform\Idempotency\Http\IdempotencyGuard` is framework-free: it takes `Problems` and a `callerOf` closure, answers the refusal, and reads the scope. `Platform\Idempotency\CodeIgniter\IdempotencyKeyFilter` wraps the guard. | `random_bytes(16)` mints the key, and `sha1()` hashes the UUIDv5. PHP's server interface joins a header's field lines with a comma and a space before the application sees them, which is step 1 of the parse already done. The filter keeps no state between itself and the handler: the handler asks `IdempotencyKeyFilter::scope()`, which parses the field again. |

## Open questions

1. **Where a key from an anonymous caller is scoped.** No route a platform
   module serves takes one, and a product that needs it decides.
2. **A NestJS binding.** The TypeScript rate limiter has one. This design
   adds one when a product on NestJS takes the field.
