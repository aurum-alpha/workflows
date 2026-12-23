# Reading and Writing the Idempotency-Key Field

An *idempotency key* lets a server recognise a repeat of a request, so that the
work is not done twice. The client sends the key in the `Idempotency-Key` field
of the request. If each service wrote its own code to read that field, two
services could treat the same field differently. This design describes one way
to read the field and to write it.

A service and its clients take the code from their *platform module*. That is
the package that implements the shared contracts for one programming language.
The module contains these parts:

- **A reader, for the service.** It parses the field as the draft specifies,
  and it checks the key against the forms that 020 IP7 permits. When it cannot
  accept a field, the answer is the `400` of HA6.
- **A minting function and a serializer, for the client.** To *mint* a key is
  to generate a new one. The serializer writes the key in the form that the
  field requires.
- **A helper that derives a key from a call.** It is for a caller that stores
  nothing between attempts.

The service itself decides what it stores with the key, and for how long.

## Status

`built`.

The sections below describe the code that each implementation built.

## What It Answers

| Rule | What this design takes from it |
|---|---|
| [050 HA6](../standards/050-http.md) | The field is an RFC 9651 Item whose value is a String, which is sent in quotes. The answer is `400 malformed-idempotency-key` in three cases: the field does not parse, the value is not a String, or the String has a form that IP7 does not permit. The store identifies an entry by the authenticated caller, inside its tenant, and by the key. |
| [020 IP7](../standards/020-identifiers.md) | The permitted forms. UUIDv4 is the default, and UUIDv7 is accepted. UUIDv5 is derived from the call, by a caller that stores nothing between attempts. IP7 also states what the name of a derived key covers: the caller's identity, the method, the route, the body and an attempt word. The forms are the only limit, and keys are compared byte for byte. |
| [020 IP3](../standards/020-identifiers.md) | The behaviour of the server never depends on which form a key has. |
| [020, the artifacts](../standards/020-identifiers.md) | `idempotencyKey` in [`contracts/identifiers/primitives.schema.json`](../contracts/identifiers/primitives.schema.json) is the check. Its conformance test cases are the part of the tests that decides whether a key is valid. |
| [050 HA3](../standards/050-http.md) | The refusal uses the RFC 9457 error format with `request_id`. Its slug is the one that [`contracts/http/problem-types.json`](../contracts/http/problem-types.json) pins. |
| [050 HA7](../standards/050-http.md) | A client is permitted to retry a request that carries a key, so the client keeps the key for all its attempts. |
| [090 WC3](../standards/090-web-client.md) | A browser mints the key with `crypto.randomUUID()`, sends it as the quoted String of HA6, and uses it again on a retry. |
| [020 IP2](../standards/020-identifiers.md) | The caller in the store's key is the public id of the user's row. It is never the subject that an identity provider assigns. |
| [060 AU9](../standards/060-auth.md) | The anonymous principal and the link principal. Neither one identifies a caller. |

| Specification | What this design takes from it |
|---|---|
| draft-ietf-httpapi-idempotency-key-header-09, section 2.1 | The field is an Item Structured Header Field, and its value MUST be a String. The draft defines no parameter. |
| draft-ietf-httpapi-idempotency-key-header-09, section 5 | A resource publishes a fixed key format. It validates every key against that format before it processes the request. IP7 is the format, and the reader performs the validation. |
| RFC 9651 section 3.3.3 | A String is zero or more printable ASCII characters, 0x20 to 0x7E, between double quotes. Its only escapes are `\"` and `\\`. |
| RFC 9651 section 4.2 | Every field line of the field is joined with a comma before parsing. SP (space) at the start and at the end is discarded. Anything that remains after the Item makes the parse fail. After a failed parse, a recipient can treat the message as malformed, and the `400` of HA6 does that. |
| RFC 9651 sections 4.2.3, 4.2.3.2 and 4.2.4 to 4.2.10 | Parameters, their keys, and each bare item type that the value of a parameter can have. Each one is parsed to its end. |
| RFC 9651 section 2.3 | The RFC discourages a field specification from treating an unrecognised parameter as an error. |
| RFC 9562 sections 5.4 and 5.5 | The layouts of UUIDv4 and UUIDv5. A UUIDv4 contains random bits. A UUIDv5 contains the SHA-1 hash of a namespace and a name. Both have the version and variant bits set. |
| RFC 9562 appendix A.4 | The UUIDv5 test vector, which is a known input and its correct result. Every implementation passes it. |
| RFC 9110 section 5.5 | A field value has no whitespace at its start or end. SP and HTAB (tab) around the value are therefore not part of it. |

## How It Works

### The Shared Test Cases

The shared test cases are a contract,
[`contracts/idempotency/`](../contracts/idempotency/). Every implementation
passes them and identifies each case by its id. The test cases cover four
subjects:

- reading the field;
- writing the field;
- the UUIDv5 test vector;
- deriving a key from a call.

The platform vocabulary, which is the shared list of names, contains the names
that the package uses.

### Reading the Field

The reader takes the field lines of the request for `Idempotency-Key`, in
order. It gives one of three outcomes:

| Outcome | When |
|---|---|
| **absent** | The request has no field line for the field. |
| **a key** | The field parses, and the content of the String is in a permitted form. The key is that content, without the quotes. |
| **refused** | The reason is `malformed` when the field is not an RFC 9651 Item whose bare item is a String. The reason is `unadmitted_form` when it is such an Item, but the String has no form that IP7 permits. |

The reader uses the parse that RFC 9651 defines for an Item, and it accepts
only a String. A *bare item* is the value of the Item without its parameters.
The parse has these steps:

1. **Join every field line** with a comma and a space, as section 4.2 does. A
   second field line therefore leaves a comma after the Item, and the parse
   fails. The grammar itself refuses a repeated field, so no separate rule is
   necessary.
2. **Remove SP and HTAB** from both ends. Most servers remove them before the
   parser receives the value. The reader removes them again, so that the
   behaviour of one server cannot change the answer.
3. **Check that the bare item is a String.** The first character must be a
   double quote. Anything else is `malformed`, such as a bare UUID, a Token or
   a Byte Sequence. The reader never parses the bare item as another type to
   report which type it is. HA6 gives the same answer for each of them.
4. **Parse the String strictly.** Each character is in the range 0x20 to 0x7E.
   A backslash is followed by `"` or `\`, and by nothing else. The String ends
   at the first double quote that is not escaped, and that quote must be
   present.
5. **Parse the parameters to their end, then ignore them.** A parameter is a
   `;`, any SP and a key. An optional `=` with a bare item can follow the key.
   The rules for the key and the bare item are below this list.
6. **Check that nothing follows** except SP. A space before a `;` counts as
   something that follows.
7. **Check the content** against `idempotencyKey` in the primitives schema. The
   content must be a lowercase UUID with hyphens. Its version digit is 4, 7 or
   5, and its variant digit is 8, 9, a or b. One expression covers the three
   forms. The reader does not report which form matched (IP3).

In step 5, the key of a parameter starts with a lowercase letter or `*`. The
characters after it are any of lowercase letters, digits, `_`, `-`, `.` and
`*`. The bare item can have any type of RFC 9651: Integer, Decimal, String,
Token, Byte Sequence, Boolean, Date or Display String. The reader parses each
one to its end by the rules of the RFC section for that type. A malformed
parameter therefore makes the whole field fail.

The reader sets no size limit itself. A field that is longer than the server's
header limit never reaches it. The parse reads the value once, from start to
end.

### The Refusal

The service answers a refused field before the handler runs:

- **The status** is `400`, with `Content-Type: application/problem+json`.
- **The body** has the product's base and `malformed-idempotency-key` as the
  type. It also has `title: Malformed Idempotency-Key`, `status`, `instance`
  without its query string, `request_id`, and a `detail`.
- **The `detail` names the case.** For `malformed`, it states that the field is
  not an RFC 9651 String. It adds that the key is sent in quotes, as
  `Idempotency-Key: "<uuid>"`. For `unadmitted_form`, it states that the key is
  not a lowercase UUIDv4, UUIDv7 or UUIDv5. The `detail` never repeats the
  value of the field, because the client already has it.

The reader does not log a refusal. The refusal is a defect in the client, and
the client learns of it from the response. The access log line of the request
already records the `400`.

An absent field is not refused. HA6 decides for each endpoint whether a key is
required. The *binding*, which connects the reader to a web framework,
therefore passes an absent field on, and the endpoint decides.

### The Store's Key

HA6 identifies a stored entry by the caller, inside its tenant, and by the key.
The reader returns those three values separately. It never returns one string
that joins them:

| Member | Value |
|---|---|
| `tenant` | The tenant of the active grant, which is the value that the audit standard names `tenant_id`. It is empty for a session that acts in no tenant. |
| `caller` | The public id of the signed-in user's row, read from the verified principal. |
| `key` | The key, exactly as it arrived inside the quotes. |

A product stores them as three columns under one unique index. A store that
joins them into one string has to invent a separator. With a separator, the
entries of two callers can become the same string in one more way.

**An anonymous principal and a link principal identify no caller.** A
*principal* is the identity under which a request runs. The anonymous principal
represents every caller without a session. A link principal represents the
holders of one link, and its subject is the same for all of them.

The reader still reads and checks the field for these principals, so a
malformed field is refused for everyone. It returns no scoped key, and it
reports that the caller is missing. An endpoint that accepts a key from such a
caller decides its own scope.

### Writing the Field

A client that sends a request to a service that follows HA6 writes the field in
three steps.

1. **Mint one key for each action.** The client mints the key when a person or
   a job decides to act, before the first attempt. The default is a UUIDv4 from
   the language's cryptographic generator. A browser and Node call
   `crypto.randomUUID()`. Some languages have no UUID function. The client then
   takes 16 bytes from the operating system's generator and sets the version
   and variant bits of RFC 9562.
2. **Serialize the key as a String.** The field value is the key between double
   quotes. A permitted form contains no `"` and no `\`, so nothing is escaped.
   **The serializer refuses a key that is not in a permitted form.** It makes
   the same check as the reader. A client can pass a key that it already
   quoted, or a key that it minted in another form. It then learns of the error
   at its own call, and not from the `400` of the server.
3. **Use the same key on every retry.** The retry loop of a client sends the
   same field on each attempt. A client that repeats an action on purpose
   mints a new key for it.

A service can also send a key to a third party, in the format of that provider.
Such a key is outside this design, as it is outside IP7.

### Deriving a Key From the Call

Some callers store nothing between attempts. Such a caller derives its key from
the call, so its retry produces the same key again. IP7 names one example: the
tool server of an agent retries a call because it lost the answer.

```text
key  = UUIDv5(namespace, name)
name = part(caller) part(method) part(path) part(body) part(attempt)
part(x) = the length of x's bytes as a 4-byte big-endian unsigned
          integer, then x's bytes
```

| Part | What it holds |
|---|---|
| `caller` | The identity for which the call is made, such as the public id of the user or the subject of the bearer token. |
| `method` | The HTTP method, as sent. |
| `path` | The request path to which the call is sent. |
| `body` | The bytes of the request body, exactly as sent. |
| `attempt` | A word that the caller chooses when it repeats the action on purpose. It is empty otherwise. |

**The namespace is a UUID that belongs to the component that derives the key.**
The component's code fixes the value. The code passes it to the helper, which
has no default. A change to the namespace changes every derived key. A retry
that spans the change then runs its call twice. Two components with different
namespaces never derive the same key from the same call.

The package also exports the UUIDv5 function that the helper uses. The function
passes the test vector of RFC 9562: the DNS namespace and `www.example.com`
give `2ed6657d-e927-568b-95e1-2665a8aea6a2`. SHA-1 is the hash that RFC 9562
fixes for a UUIDv5. Here the hash only names a call and protects nothing, as
IP7 states for a derived key.

**A code scanner can report SHA-1 here as a weak algorithm.** Dismiss that
finding as a false positive, and give this reason:

- RFC 9562 section 5.5 fixes the hash. Any other hash produces a key that IP7
  does not permit.
- The hash names a call that is retried, and it keeps no secret.
- An attacker gains nothing by guessing a key. The caller is a part of the
  name, and the store's key is limited to the caller (IP7, HA6).

The code keeps SHA-1, and nothing is written to silence the scanner.

## Decisions

| Not taken | Why |
|---|---|
| Refusing a field that carries a parameter | RFC 9651 section 2.3 discourages treating an unrecognised parameter as an error, so that a field can gain a parameter later. The draft defines none, and a parameter changes nothing about the key. |
| Ignoring whatever follows a `;` without parsing it | A field whose end cannot be parsed is not an RFC 9651 Item. If the reader accepted it, the reader would accept a value that no conforming parser accepts. Two implementations would also disagree about where the ignored part ends. |
| Taking the first field line, as most header APIs do | RFC 9651 parses the joined value. Two field lines are two keys. If the reader chose one, the service would answer a request that the client did not send in one piece. |
| A rule that refuses a repeated field by name | The join already refuses it. A second rule would be a second answer to one question. |
| Ignoring a field that fails to parse, as RFC 9651 also allows | A request whose key is ignored is processed as a request without a key. The result is the double charge that HA6 exists to prevent. HA6 therefore chooses to treat the message as malformed. |
| Dividing `malformed` by the type that the bare item has | HA6 answers every such field with the same type and status. A full parse of the bare item would add only one sentence of detail. |
| Accepting the bare, unquoted UUID during a transition | In the draft, the String is a MUST. HA6 refuses the bare form so that a client learns of the error on its first request. |
| One string as the store's key, such as the caller, a space and the key | It needs a separator. Three columns under one unique index express the same thing without one. |
| A scoped key for the anonymous principal, by its network address | Many callers share one address, and one caller moves between addresses. A key with that scope would return one caller's response to another caller. |
| Checking the form of a key in the client only | The server is the boundary. The client's check is a convenience, and a client that does not use the platform modules does not make it. |
| A NUL byte after each part of the derived name | A body can contain a NUL byte, so two different calls could produce one name. A length prefix keeps the bytes of each part separate. |
| A default namespace in the helper | Every component would share one namespace. The namespace is what keeps the keys of two components separate when they send the same call. |
| UUIDv3 for the derived key | IP7 permits one name-based form, and it is UUIDv5. |
| A pinned Structured Fields library in each language | The field needs one Item that is a String, with its parameters skipped. That is one parser of a few hundred lines, for a grammar that RFC 9651 fixes, and the shared test cases test it. A general library would add Lists, Dictionaries and serialization that nothing in this design calls. Every product that uses a platform module would then contain them. The Go module has no dependency at all, and the other modules follow the same reasoning. |
| A UUID library | The standard library of every language in this design has a cryptographic generator and SHA-1. A UUIDv4 or a UUIDv5 needs only a few more lines of code. |
| Another hash for the derived key, or code that is written to avoid the SHA-1 finding of a scanner | RFC 9562 fixes SHA-1 for a UUIDv5, and another hash produces a key that IP7 does not permit. The finding is dismissed with the reason under "Deriving a Key From the Call". |
| A regular expression to remove the whitespace around the field | The caller controls the field. An anchored expression with alternatives backtracks over a long run of spaces and tabs, which means that it reads the same characters many times. Each reader instead moves an index inward from each end, which reads each character once. |
| A hash of the body in the store's key | HA6 compares the body so that a changed body is answered with `422`. The store makes that comparison after the lookup. The key of the lookup is the caller and the key. |

## Per Language

| Language | Where it sits | Departure the language forces |
|---|---|---|
| Go | An `idempotency` package contains `Parse` over the field lines, `Admitted`, `New`, `Format`, `NewV5`, `Call` with `Derive`, and `Middleware`. The middleware takes `MiddlewareOptions` with the problem type base and a `CallerOf` function, as the middleware of the rate limiter does. The product states who the caller is, and the package reads no identity type. Inside the handler, `From` returns the scoped key. | A key is a `string`, and a namespace is a `[16]byte`. The outcomes are a key and an error. The errors for `errors.Is` are `ErrAbsent`, `ErrMalformed`, `ErrUnadmittedForm` and `ErrNoCaller`. `Reason` spells the first two as the vocabulary does. |
| TypeScript, Node | An `idempotency` entry point contains `readIdempotencyKey` over the field lines, `isAdmittedKey`, `newIdempotencyKey`, `formatIdempotencyKey`, `uuidv5`, `callName` and `deriveIdempotencyKey`. `idempotency/express` contains two functions. `idempotencyKey` is a middleware that takes the problem type base and a `callerOf` function. `idempotencyScope` returns the scope, `'absent'` or `'no_caller'`. The middleware reads `headersDistinct`, so it receives every field line. Express remains an optional peer dependency. | The reader returns a tagged union: `key`, `absent`, or `refused` with its reason. Go returns an error in the same place. `crypto.randomUUID()` mints the key, and `node:crypto` calculates the hash of the UUIDv5. |
| TypeScript, browser | The `http` entry point of the web client contains `newIdempotencyKey`, `formatIdempotencyKey` and `isAdmittedKey`. Its request function takes the key without quotes and sends it through the serializer on every attempt. It has no reader and no derivation, because a browser holds its key until its retries end. | The serializer throws a `TypeError` before the request is sent when a key is not in a permitted form. A key that is already quoted is one example. |
| PHP | `Platform\Idempotency` contains `Field::parse`, `Key::new`, `Key::format`, `Key::v5`, `Key::derive`, `Call`, `Scope` and `NoScope`. `Platform\Idempotency\Http\IdempotencyGuard` depends on no framework. It takes `Problems` and a `callerOf` closure, answers the refusal, and reads the scope. `Platform\Idempotency\CodeIgniter\IdempotencyKeyFilter` wraps the guard. | `random_bytes(16)` mints the key, and `sha1()` calculates the hash of the UUIDv5. The server interface of PHP joins the field lines of a header with a comma and a space before the application receives them. Step 1 of the parse is then already done. The filter keeps no state between itself and the handler. The handler calls `IdempotencyKeyFilter::scope()`, which parses the field again. |

## Open Questions

1. **What scope a key from an anonymous caller has.** No route that a platform
   module serves accepts such a key. A product that needs one decides the
   scope.
2. **A binding for NestJS.** The TypeScript rate limiter has one. This design
   adds one when a product on NestJS uses the field.
