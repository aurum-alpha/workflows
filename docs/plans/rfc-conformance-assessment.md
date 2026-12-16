# Assessment: RFC conformance of the standards and the platform repositories

Status: **for review** (2026-12-13). Nothing here is filed in the tracker yet.
The issue list in Part 2 is a proposal.

The standards adopt an outside standard before they invent one
(`standards/000-platform.md` PC2). This document measures how well that holds:

- **Part 1** takes every RFC the standards cite and checks the citation, the
  contract, and the code in the five platform repositories against the RFC.
- **Part 2** proposes issues: one per cited RFC that has a gap, then one per
  RFC worth adopting, including each place where a standard takes its own
  stand and an RFC fits better.
- **Part 3** lists the RFCs considered and not proposed, with the reason.

## Scope and method

| Repository | Commit read | What it is |
|---|---|---|
| `aurum-alpha/workflows` | `e52616d` | standards, contracts, corpora, checkers, devkit |
| `aurum-alpha/platform-go` | `bf99c6c` | Go library |
| `aurum-alpha/platform-ts` | `c3192db` | TypeScript library, Express and Nest bindings |
| `aurum-alpha/platform-php` | `c1e41f2` | PHP library, CodeIgniter binding |
| `aurum-alpha/platform-web` | `606bad1` | browser client library |
| `aurum-alpha/platform-reference` | `d2fb74d` | reference application: `services/go`, `services/ts`, `services/nest`, `services/php`, `client` |

The RFC 9457 verdicts read later commits of the three language libraries.
That section names them.

No repository in the organisation is named `reference-*`. "The reference
repositories" is read here as `platform-reference` plus the four `platform-*`
libraries it is built from. Product repositories were not read.

How the evidence was gathered, and how far to trust it:

- Every verdict comes from **reading** code and configuration at the commits
  above. Nothing was executed, except the three libraries' RFC 9457 tests.
  Where a verdict rests on a framework's default behaviour, it says so.
- RFC text was fetched from `rfc-editor.org` for RFC 6750, 8030, 8058, 8291,
  8292, 9068, 9116, 9457, 9562, 9700, 9728 and 10017, and for the IETF drafts
  named below. Claims about other RFCs are from memory of the text.
- Four parallel reads covered the four areas. The headline claims in each area
  were then re-checked by hand against the files. The line references carry
  the rest.
- Evidence is written `path:line`. A path starting `standards/`, `solutions/`,
  `contracts/`, `devkit/` or `tools/` is in this repository. Any other path
  starts with the repository's name.

## Summary

**The standards cite the right RFCs, and cite them accurately in all but four
places.** The gap is between the citation and the code, and between the three
language libraries.

1. **Six standards have no implementation in any of the five repositories**:
   messaging (055), jobs (057), notifications (058), blob storage (026),
   JSON document storage (027) and feature flags (038). For the RFCs those
   standards cite, only the specification could be assessed. That covers
   RFC 8058, 2369, 3834, 5322, 8030, 8291, 8292, 6266, 8187 and BCP 47.
2. **Two MUSTs of RFCs the standards cite are met nowhere, and one rule is
   met only in the libraries.**
   - No `401` carries a `WWW-Authenticate` challenge (RFC 6750 section 3,
     RFC 9068 section 4, RFC 9110 section 15.5.2). The one exception is the
     MCP module.
   - No CSRF defence exists, in a rule or in code. RFC 10017 section 6.1.3.3
     makes it a MUST, and AU1 "adopts that document whole".
   - Not every error path answers `application/problem+json`. HA3 says
     "every one". The three libraries do; the reference services have no
     catch-all.
3. **The three libraries disagree with each other** on things a contract
   exists to fix: the signature algorithms a verifier admits, what a
   non-`Bearer` scheme means, and which refusal code a JWKS outage produces.
   They agree on the slug and title of a problem for one condition. HA3 makes
   `type` the contract a client branches on, and `platform-web` branches on
   status.
4. **Little that is RFC-bearing is gated.** `standards/999-enforcement.md`
   marks HA3, NF3 and MC5 gated. It marks every other HA, NF, SB and MC rule
   "review only". The identifiers
   `canonical` corpus and the observability `propagation` corpus are run by
   no library: each library's `contracts/ANSWERS` lists five corpora, and
   those two are not among them.
5. **Four citations are wrong or contradicted by the standard's own files**:
   RFC 5322 for a 78-character subject, RFC 9116's `Canonical`, RFC 8707 as
   the audience mechanism, and the Web Push payload limit against RFC 8291.

### Scorecard

"Spec" is the standard and its contract against the RFC. A library column is
the code against the standard and the RFC. `ok` conformant, `part` partial,
`dev` deviates, `none` no implementation, `n/a` not applicable.

"Gated" is read from the corpora. A corpus case names the RFC requirement it
asserts in an `rfc` member (`standards/000-platform.md` PC3), and this
command lists the cases by RFC and section:

```sh
tools/check-contract-conformance --rfc
```

| RFC | Cited by | Spec | go | ts | php | web | reference | Gated |
|---|---|---|---|---|---|---|---|---|
| 9457 problem details | 050 HA3, HA9; 090 WC8 | ok | ok | ok | ok | dev | dev | envelope, register and declaration gated; eight RFC 9457 behaviour cases, the type base and one HA9 case run in each library; the other HA9 case is a product's |
| 9110 HTTP semantics | 075, 032 | ok | part | part | part | part | part | review only |
| 6750 bearer usage | 060 AU2 | part | dev | dev | dev | n/a | dev | live cases, header only |
| 9068 JWT access token | 060 AU2 | ok | part | part | part | n/a | via library | 4 live cases |
| 9700 OAuth security BCP | 060 AU2 | part | n/a | n/a | n/a | n/a | devkit: part | review only |
| 10017 browser-based apps | 060 AU1 | dev | n/a | n/a | n/a | n/a | devkit: part | review only |
| 8707 resource indicators | 060 AU2 | dev | n/a | n/a | n/a | n/a | devkit: none | review only |
| 8693 token exchange | 060 AU2 | ok | none | none | none | n/a | none | n/a |
| 7662 introspection | 060 AU2 | ok (forbidden) | ok | ok | ok | n/a | ok | n/a |
| 9728 resource metadata | 065 MC3 | ok | ok | none | none | n/a | go only | review only |
| 6265 cookies | 032 SE5 | part | part | part | part | n/a | n/a | checker, config only |
| 9562 UUID | 020 IP2 | part | part | part | part | n/a | dev | corpus unrun |
| 3339 timestamps | 020 IP4 | part | part | ok | ok | ok | dev | corpus unrun |
| 8259 JSON | 027 | ok | n/a | n/a | n/a | n/a | n/a | n/a |
| BCP 47 language tags | 058, 085 | part | none | none | none | none | none | schema only |
| 8058 one-click unsubscribe | 058 NF5 | part | none | none | none | none | none | review only |
| 2369 List-* headers | 058 NF5 | part | none | none | none | none | none | review only |
| 3834 Auto-Submitted | 058 NF5 | ok | none | none | none | none | none | review only |
| 5322 message format | 058 NF8 | dev | none | none | none | none | none | review only |
| 8030, 8291, 8292 Web Push | 058 NF12 | part | none | none | none | none | none | review only |
| 9116 security.txt | 085 SB7 | part | part | part | part | n/a | part | review only |
| 6266, 8187 Content-Disposition | 026 | part | none | none | none | none | none | review only |

Two cited standards are not RFCs and are assessed beside them:

| Standard | Cited by | Spec | go | ts | php | web | reference | Gated |
|---|---|---|---|---|---|---|---|---|
| W3C Trace Context | 040 OC1 | part | none | none | none | n/a | go: part; others: none | corpus unrun |
| CloudEvents 1.0 | 055 AM1 | part | none | none | none | none | none | schema only |

## Part 1. The cited RFCs, one by one

### HTTP

#### RFC 9457, problem details (050 HA3, HA9; 090 WC8)

The profile is faithful. `status` always equals the wire status, `type` is
absolute or `about:blank`, and extension names follow section 3.2. The
standard asks for the envelope on every error response from every endpoint.

**The product owns the `type` URI.** A `type` is the product's base, a slash
and the slug. No standard, contract or library names a domain. Section 3.1.1
makes the whole URI the identifier, so a client compares all of it.

**The three language libraries conform.** They were read at `platform-go`
`dbe76a7`, `platform-ts` `58cffff` and `platform-php` `eb5ca8c`.

- Each vendors `contracts/http/problem-types.json` and reads it in a test.
  A pinned `type` therefore carries one title and one status in all three.
- Each requires the base as a setting, with no default. A missing or
  malformed one fails at start-up.
- Each runs the corpus's eight `rfc9457-` behaviour cases. They cover an
  unhandled failure, a wrong method, a malformed body and the base.
- Each answers only a `type` the register pins or a declaration names. The
  case is `every-answered-type-is-pinned-or-declared`. Its partner,
  `declared-type-carries-its-declared-status-title-and-members`, needs a
  product's own types, so each library leaves it to the product.
- Each answers a status with no class of its own as `about:blank`, with the
  register's title.

**The releases that carry this are `platform-go` 0.18.0, `platform-ts` 0.17.0
and `platform-php` 0.17.0**. The base is a breaking change in all three, and the
release notes say which base keeps the URIs a product answers today.

What is open in the libraries. None of these breaks the envelope:

- **A Go handler's panic gets no answer.** `platform-go` recovers nothing, so
  the server drops the connection.
- **A product's own 4xx exception can answer 500.** The last-resort handlers
  in `platform-ts` (`src/log/express.ts`, `src/log/nest.ts`) and
  `platform-php` (`src/Auth/CodeIgniter/FallbackRoutes.php`) do this. They
  answer `internal-error` for everything except a 404.
- **The PHP 405 depends on configuration.** With CodeIgniter's `indexPage`
  set, a wrong method answers 404. The starter application sets it.
- **The Go grant-switch route does not check `Content-Type`.** SB6 asks for
  415. The TypeScript and PHP routes answer it.

What is open in `platform-web` and `platform-reference`:

- **No reference service has a catch-all.** An unrouted path gets Go's
  `text/plain` 404 (`platform-reference/services/go/main.go:262-286`),
  Nest's own JSON shape (`services/nest/server/app.ts:514-524`), or
  CodeIgniter's view (`services/php/app/Config/Routing.php:87`). These
  three are read from code and not run.
- **No reference service gives a base.** Each is on a library release that
  predates the setting. Its `type` URIs carry a domain the library chose.
- **Every reference service replaces the RBAC refusal.** Each library's guard
  writes `forbidden` under the product's base. The replacement has no reason
  left (`services/go/main.go:190`,
  `services/ts/server/index.ts:610`, `services/nest/server/app.ts:245`,
  `services/php/app/Controllers/Things.php:205`).
- **The reference Go guard has its own title.** It writes `unknown-subject`
  as "Refused" (`services/go/guard.go:69`). The register says
  "Unknown subject".
- **The reference Go service invents a slug for a 405.** Its MCP route
  answers `<service>/method-not-allowed` (`services/go/mcp.go:241`). The
  register answers a 405 with no class of its own as `about:blank`.
- **The client branches on status.** RFC 9457 section 3.1.1 makes `type` the
  primary identifier. `fetchMe` and `fetchGrants` map every 403 to
  `unknown-subject` (`platform-web/src/auth/fetch-me.ts:150-155`). The server
  gives `tenant-mismatch` its own type at 403 so that a client does not sign
  the person out.
- **`request_id` is minted twice in three reference services.** The envelope's
  id is a fresh value unrelated to the one bound for logs
  (`services/ts/server/index.ts:634-643`, `services/nest/server/app.ts:627`,
  `services/php/app/Controllers/Guarded.php:111-122`).

#### RFC 9110, HTTP semantics (075 BL, 032 SE5)

The two citations are accurate. The 402 decision
(`standards/075-billing.md:265-269`) matches section 15.5.3. Beyond what is
cited:

- **405 without `Allow`.** The vendored identity contract requires it
  (`contracts/auth/identity.openapi.yaml:18-19`). The three libraries send it
  and test it on the routes they serve. No reference service has a
  handler that answers it for the rest of the application.
- **The client caps `Retry-After`.** HA7 says the header "wins over the
  client's own backoff" (`standards/050-http.md:240`). `platform-web` caps a
  server-named wait at ten seconds (`platform-web/src/http/retry.ts:14-15,60`),
  so `Retry-After: 60` is retried at ten.
- **201 without `Location`** in the three reference services that create a
  row. The standard does not require it.
- **Conditional requests are absent.** No standard requires `ETag`,
  `If-Match` or 412, and no code implements them. Part 2 proposes it.
- The 401 challenge is under RFC 6750 below.

#### RFC 6266 and RFC 8187, Content-Disposition (026)

No blob read or write code exists in any repository. The rule
(`standards/026-blob-storage.md:171-175`) and its three corpus cases are
correct as far as they go. Two gaps will let three stacks pass the corpus with
three different headers:

- The ASCII fallback rule does not replace `%`. RFC 6266 Appendix D advises
  against `%XX` in `filename`, because some user agents decode it.
- No corpus case sits on the `attr-char` boundary. JavaScript's
  `encodeURIComponent` leaves `'()*` unescaped and Go's `url.PathEscape`
  leaves `=:@` unescaped. None of those is an `attr-char`.

### Authentication, authorization and MCP

#### RFC 9068, JWT access tokens (060 AU2)

The standard adds nothing to the token's shape, which is the right call. The
three verifiers agree on the checks that matter most: `typ`, exact `iss`,
`aud` membership, `exp`, a 30-second skew. They disagree on the rest, and the
corpus has four token cases, so nothing forces agreement.

| Check | go | ts (and Nest) | php |
|---|---|---|---|
| `typ` `application/at+jwt` | refused | refused | refused |
| `iat` in the future | refused (`auth/token/verifier.go:178`) | not checked | refused only without `nbf` |
| empty `sub` | refused (`:192`) | accepted | refused |
| discovery issuer equals configured issuer | checked (`keys.go:229`) | checked (`jwks.ts:130`) | **not checked** (`JwksVerifier.php:140-157`) |
| JWKS cache | no expiry; refetch on unknown `kid` only | 10 minutes | 900 seconds, **per object** |
| JWKS fetch fails | `jwks_unavailable` | **`signature`** (`verifier.ts:281-289`) | `jwks_unavailable`, stale set served |
| token with no `kid`, several keys | tries each | `signature` | `malformed` |

- **Section 4 says a resource server accepts `at+jwt` or
  `application/at+jwt`.** All three refuse the second form, and the solutions
  register pins only the first (`solutions/060-auth.md:116`). Keycloak emits
  `at+jwt`, so there is no effect today.
- **The PHP key cache does not survive a request.** AU1 requires cached keys
  "so a request does not wait on the provider"
  (`standards/060-auth.md:59-62`). The cache is an instance array
  (`platform-php/src/Auth/Token/JwksVerifier.php:27`) and the reference
  service builds the verifier per request
  (`platform-reference/services/php/app/Platform/Wiring.php:98`). The unit
  tests pass because one object lives across calls.
- **Section 2.2.3 authorization claims are never read**, by design
  (`standards/060-auth.md:169-173`). That is a stated deviation from a SHOULD,
  and a corpus case holds it.

#### RFC 6750, bearer token usage (060 AU2)

- **Header only: conformant** in all three. No query or form parameter is
  read. A corpus case holds it.
- **No `WWW-Authenticate` on any 401.** Section 3 says the resource server
  "MUST include" the field. RFC 9068 section 4 requires
  `error="invalid_token"`. The only challenge in five repositories is MCP's
  (`platform-go/mcphttp/discovery.go:174`). The standard is silent, and
  forbids the refusal code in the body (`standards/060-auth.md:125-128`). One
  generic `invalid_token` in the header breaks no part of that.
- **A non-`Bearer` scheme means three things.** Go treats it as no token, so
  `Authorization: Basic x` on a public route is the anonymous principal
  (`platform-go/auth/nethttp/api.go:446-448`). TypeScript and PHP hand the
  whole header to the verifier, so it is a 401
  (`platform-ts/src/auth/http.ts:88-93`,
  `platform-php/src/Auth/CodeIgniter/RequestReader.php:142-148`). The same
  code path makes TypeScript and PHP accept a bare JWT with no scheme, which
  section 2.1 does not admit.

#### RFC 9700, OAuth security BCP (060 AU2)

The standard cites section 2.3 for audience restriction. It does not state the
BCP's other MUSTs, and the devkit meets most of them anyway.

| Requirement | Devkit | Verdict |
|---|---|---|
| PKCE, S256 | set on all three clients (`devkit/keycloak/realm-template.json:64`, `devkit/oauth2-proxy/oauth2-proxy.cfg:42`) | ok |
| no implicit grant | off on every client | ok |
| no password grant (section 2.4) | **on** for `__REPO__-devtools` (`realm-template.json:130`), declared local-only (`devkit/README.md:208-210`) | exception, stated in the devkit and not in the standard |
| exact redirect URI (section 2.1) | browser client exact; MCP client `http://127.0.0.1/*`, `http://localhost/*` (`devkit/bin/render-devkit:414-415`); post-logout `{origin}/*` | part |
| refresh rotation or sender-constraint for a public client (section 2.2.2) | the realm sets no `revokeRefreshToken`; the MCP client is public | **dev** |

AU5 says the proxy "rotates it on each use" (`standards/060-auth.md:352-353`).
Rotation is the authorization server's act, and the realm does not do it.
`standards/065-mcp.md:96-97` says a deployment renders the same client, so the
loopback wildcards and the missing rotation are not local-only by rule.

#### RFC 10017, OAuth for browser-based applications (060 AU1)

RFC 10017 is BCP 212, published August 2026. The quotation at
`standards/060-auth.md:24-28` is verbatim from section 6.1.4.3. The proxy
arrangement meets section 6.1.3.1 (confidential client) and both cookie MUSTs
(`Secure`, `HttpOnly`). AU2 says "AU1 already adopts that document whole"
(`standards/060-auth.md:73`). Three parts of section 6.1 are not adopted:

- **Section 6.1.3.3: "The BFF MUST implement a proper CSRF defense."** The
  word CSRF appears in no standard, contract or devkit file. The RFC says
  `SameSite` alone "falls short when the BFF is hosted alongside other
  applications within the same site". Tenant subdomains (092) are exactly
  that. The RFC's own answer is CORS with a required custom request header
  (section 6.1.3.3.2).
- **Section 6.1.3.2: SHOULD `SameSite=Strict`.** The standard fixes `lax`
  (`standards/060-auth.md:463`). Lax is defensible, because Strict breaks
  arrival from an emailed link. The decision is not recorded.
- **Section 6.1.3.2: SHOULD the `__Host-Http-` prefix.** The standard uses
  `__Host-`.
- Section 6.1.3.6 makes outbound host validation a MUST. The edge forwards to
  fixed upstreams, so this holds by construction. It is not stated.

#### RFC 8707, resource indicators (060 AU2)

**Cited as the mechanism, and not used.** The audience comes from a Keycloak
audience mapper that hard-codes the client id
(`devkit/keycloak/realm-template.json:73-82`). The relying party sends no
`resource` parameter (`devkit/oauth2-proxy/oauth2-proxy.cfg:41`). `aud` is the
bare string `platform-reference`, where section 2 defines an absolute URI. All
four reference backends share it, so "the one backend" is "the one product".
The solutions register admits either route
(`solutions/060-auth.md:120-123`); the standard's own sentence
(`standards/060-auth.md:85-87`) reads as if RFC 8707 does the work.

The MCP authorization specification requires a client to send
`resource=<MCP URL>`. MC5 gives the MCP token the application's audience on
purpose (`standards/065-mcp.md:93-100`). That is a deliberate stand against
the MCP specification and it is not recorded as one.

#### RFC 8693 and RFC 7662

- **RFC 8693** is cited as the sanctioned route for a token swap
  (`standards/060-auth.md:88-89`). Nothing configures or uses it. That is
  correct: no swap case exists.
- **RFC 7662** introspection is forbidden on the data plane
  (`standards/060-auth.md:130-137`), and no code introspects. Conformant with
  the stated position.

#### RFC 9728, protected resource metadata (065 MC3)

**Go only.** `platform-go/mcphttp/discovery.go` is conformant on the
well-known path insertion (section 3.1), the `resource` match (section 3.3),
the members and the challenge (section 5.1), and it is tested. TypeScript,
Nest and PHP have no MCP module, which `platform-reference/AGENTS.md:117`
declares. Two smaller points:

- `resource` admits the `http` scheme (`discovery.go:39,56`). The RFC's
  identifier is `https`.
- MC3 is review-only, and its live check is "proposed"
  (`standards/999-enforcement.md:372`).

The realm carries one pre-registered public MCP client. A general MCP client
cannot register itself, and one vendor's callback is hard-coded
(`devkit/bin/render-devkit:416`).

#### RFC 6265, RFC 6749 and RFC 9110 as the redaction list (032 SE5)

The closed list of field names redacted by name
(`contracts/secrets/redaction.json`, `/fields/names`) holds `authorization`,
`cookie`, `set_cookie` and the RFC 6749 token fields. It omits the stack's own
credential-bearing names: `x_forwarded_id_token` (the header AU2 defines,
`platform-go/auth/nethttp/api.go:438`), `x_forwarded_access_token`,
`x_auth_request_access_token`, and RFC 6749's `code`, with `code_verifier`
and `client_assertion` beside it.

The production cookie follows the cookie draft that replaces RFC 6265
(`__Host-`, `Secure`, `HttpOnly`, no `Domain`). No standard cites that draft.
It is in the RFC Editor's queue as `draft-ietf-httpbis-rfc6265bis-22`.

### Identifiers, time and data

#### RFC 9562, UUID (020 IP2)

- **Six hand-rolled UUIDv7 generators**, all correct in layout: version
  nibble, variant bits, 48-bit big-endian milliseconds, a CSPRNG. Three are in
  the libraries. Three more are in `platform-reference`
  (`services/ts/server/uuidv7.ts`, `services/go/requestid.go`,
  `tools/seed-personas`), duplicating what the libraries have.
- **No generator checks monotonicity.** Section 6.2 makes it a SHOULD. Two ids
  minted in one millisecond are in random order. The tests assert order only
  after a 2 ms sleep. The standard does not ask for it.
- **The standard contradicts itself on uppercase.** The schema rejects it
  (`contracts/identifiers/corpus.json:30`). A canonical case in the same file
  says a parser can accept it and fold (`:86`). No implementation folds, and
  the PHP store's pre-check is case-insensitive
  (`platform-reference/services/php/app/Platform/Store.php:379`), so accept
  behaviour differs by path.
- **The UUIDv4 rule is reflected nowhere.** IP2 requires v4 for "an account,
  an invitation" (`standards/020-identifiers.md:69`). Accounts get UUIDv7
  (`platform-reference/services/go/store.go:124`), and
  `platform-reference/docs/DECISIONS.md:17` records it as design.
- **A derived id exists that IP2 forbids.** An audit target with no public id
  gets 24 hex characters of SHA-256 over its kind and natural key
  (`platform-go/audit/principal.go:78-82`, and the TypeScript and PHP
  equivalents). IP2 says an id "is never derived from other data" and refuses
  UUIDv5 as having "no use case here" (`standards/020-identifiers.md:95-102`).
  This is the use case.

#### RFC 3339, timestamps (020 IP4)

- **The libraries emit one form**: three fractional digits, `Z`, truncated.
- **The reference application emits three forms for one field.** `things.at`
  is variable-width from Go (`services/go/store.go:257`), `toISOString()` from
  TypeScript, and zero fractional digits from PHP with a literal `Z` and no
  conversion to UTC (`services/php/app/Platform/Store.php:405`).
- **Two library renderers leave the form**: `platform-go/rbac/object.go:114`
  uses variable width, and `platform-php/src/Rbac/PropertyValue.php:97` uses
  six digits with `+00:00`.
- **Accept is narrower than the corpus.** IP4 says "accept liberally" and the
  corpus requires lowercase `t` and `z` (`contracts/identifiers/corpus.json:52`).
  Go's `time.RFC3339Nano` rejects both
  (`platform-go/period/period.go:91-97`).
- **The schema patterns do not check ranges.** `2026-02-30T25:61:61.000Z` and
  an offset of `+99:99` pass. `format` is never asserted, because
  `tools/check-contract-conformance:336` builds the validator with no format
  checker.
- **Truncate against round.** IP4 says truncate. A `timestamptz(3)` column
  rounds. The libraries format before binding, which avoids it. The
  contract's own `recorded_at ... DEFAULT now()`
  (`contracts/audit/table.postgres.sql:10`) does not.

#### RFC 8259, JSON (027)

Cited once, to say a document is JSON. Nothing is pinned on duplicate names,
number range or encoding, so nothing is violated. `money.amount` is an
integer with an int64 bound in prose and no `maximum`
(`contracts/identifiers/primitives.schema.json:70-73`). A value above 2^53
does not survive a JavaScript client. Part 2 proposes RFC 7493.

#### BCP 47, language tags (058 NF8, 085 SB7)

- Two different regular expressions define one concept
  (`contracts/notifications/notification.schema.json:21-25`,
  `contracts/security-baseline/security-md.schema.json:148`).
- The notification pattern is case-sensitive and rejects valid tags: `en-gb`,
  `de-AT-u-co-phonebk`, `zh-cmn-Hans-CN`.
- The fallback `de-AT`, `de`, default (`standards/058-notifications.md:261-263`)
  is RFC 4647 section 3.4 Lookup, and is not cited.
- No repository contains locale code.

### Notifications

No repository builds mail, serves an unsubscribe endpoint or sends a push. The
only mail in the stack is Keycloak's own. These verdicts are on the
specification.

#### RFC 8058, one-click unsubscribe (058 NF5)

| RFC 8058 | Standard and corpus | Verdict |
|---|---|---|
| HTTPS URI in `List-Unsubscribe`; exact `List-Unsubscribe-Post` | required, with cases | ok |
| POST needs no cookie or login; GET does not act | required, with a detector case | ok |
| **valid DKIM signature covering both header fields** (section 3.1) | `standards/058-notifications.md:351` says only "DKIM, SPF and DMARC are the platform's" | **missing** |
| the POST must not answer with a redirect (section 3.1) | silent; the corpus expects 200 on the happy path only | gap |
| body arrives as `multipart/form-data` or form-urlencoded (section 3.2) | the corpus gives one raw string | under-specified |

Without the DKIM coverage a receiver does not offer the button, so the feature
does nothing and no test shows it.

#### RFC 2369, RFC 3834, RFC 5322

- **RFC 2369.** Syntax and ordering are right. The standard admits a `mailto:`
  form and defines no handler for it. An admitted address nobody reads is
  worse than none.
- **RFC 3834.** `Auto-Submitted: auto-generated` on every notification is
  correct per section 5.2. No gap.
- **RFC 5322. The citation is wrong.** `standards/058-notifications.md:274`
  gives "subject 78 characters" as "RFC 5322's line-length recommendation".
  Section 2.1.1 limits a **line** to 78 characters, the line includes
  `Subject: `, and header fields fold. RFC 5322 puts no limit on a subject.
  "Characters" is also undefined for a non-ASCII subject. The number is a
  sensible display rule with the wrong reason.
  The standard is silent on `Date`, `From` and `Message-ID`, and on CR/LF
  injection through a payload-derived subject or display name.

#### RFC 8030, RFC 8291 and RFC 8292, Web Push (058 NF12)

The three RFCs are adopted in one sentence
(`standards/058-notifications.md:352-355`).

- **RFC 8030.** The `TTL` header is a MUST (section 5.2) and no rule sets it.
  `Urgency` and `Topic` map onto quiet hours and NF10's collapse key, and
  neither mapping is stated. A gone subscription answers 404 or 410; the
  suppression reasons admit only `hard_bounce` and `complaint`
  (`contracts/notifications/preference.schema.json:31`).
- **RFC 8291. The payload limit is wrong.** NF8 sets 4 096 bytes
  (`standards/058-notifications.md:276`). Section 4 makes 4 096 octets the
  encrypted ceiling, which is at most 3 993 octets of plaintext. A render at
  the standard's limit is rejected. The "device token" of NF2 is also not a
  push subscription, which is an endpoint and two keys.
- **RFC 8292.** No rule for the VAPID token's `aud`, its 24-hour `exp`, its
  `sub`, or the key's storage and rotation.

### Security baseline

#### RFC 9116, security.txt (085 SB7)

Three renderers exist and agree with each other
(`platform-go/publichttp/config.go:152-173`,
`platform-ts/src/auth/public-core.ts:294-314`,
`platform-php/src/Auth/Http/SecurityTxt.php:47-74`). All three share the same
gaps:

- **`Expires` is a non-empty string and nothing more.** It is not parsed, not
  checked as in the future, and not bounded to a year. SB7 requires the bound
  (`standards/085-security-baseline.md:272`).
- **`Contact`, `Policy` and `Canonical` are not checked as URIs** (section
  2.5.3), and values are not checked for CR or LF.
- **The libraries and the schema disagree.** The libraries emit
  `Acknowledgments` and `Hiring` and a list of `Encryption`. The schema is
  closed, has neither field, and makes `Encryption` one string
  (`contracts/security-baseline/security-md.schema.json:125-164`).
  `Preferred-Languages` is a free string in code and an array in the schema.

In the standard and the reference application:

- **The standard misreads `Canonical`.** SB7 says "`Canonical` where the
  origin is not the policy's home". Section 2.5.2: `Canonical` lists where
  **this file** lives, and a file fetched from a URI it does not list "SHOULD
  NOT be trusted". A file that follows SB7 is one a finder is told to
  distrust.
- **Nothing renews `Expires`.** All four reference services hard-code
  `2027-09-17` (`platform-reference/services/go/public.go:43`). The live
  check asserts two other fields. `check-security-md` is "proposed"
  (`standards/999-enforcement.md:599`) and does not exist.
- **No repository carries `SECURITY.md`**, this one included. SB7 opens
  "Every repository carries `SECURITY.md` at its root".
- **`Policy` points at a standard**
  (`platform-reference/services/go/public.go:44`), which is a document about
  policies. It is in a repository an outside finder cannot open.

### The two cited standards that are not RFCs

#### W3C Trace Context (040 OC1)

- **No library parses or generates `traceparent`.** Each carries a value it is
  given. One reference service has a parser, a hand-rolled pattern
  (`platform-reference/services/go/audit.go:153-172`). It admits an all-zero
  parent id, which the specification and the corpus refuse. It never reads
  `tracestate` and sets `traceparent` on no outbound call.
- **Three of four reference services bind no trace.** `logContext()` binds a
  request id only (`platform-ts/src/log/express.ts:14-21`), and each logger
  emits the context block only when a trace id and a request id are both
  bound. So no log line from the TypeScript, Nest or PHP service carries a
  `trace_id` or a `request_id`, and their audit events carry no correlation.
  OC1 and OC4 call these required.
- The schema pins version `00`, so a later version restarts the trace. The
  specification says to parse it as `00`.

#### CloudEvents 1.0 (055 AM1)

No repository produces or consumes an event. The envelope is a faithful
narrowing of the specification, with three contradictions inside the
contract:

- **`id` must be a UUIDv7** (`contracts/messaging/envelope.schema.json:9-12`).
  AM8 sets `id` to the provider's event id
  (`standards/055-messaging.md:269-273`), and the corpus uses
  `evt_1PqR9s2eZvKYlo2C`. A re-enveloped webhook cannot validate.
- **`additionalProperties: false`** refuses an extension attribute an
  intermediary adds. That is right as a producer gate and wrong as what a
  consumer accepts.
- `data` must be an object, and `data_base64` is excluded.

## Part 2. Proposed issues

Each issue is one RFC. Two exceptions, each because the RFCs are one
mechanism and a change to one cannot pass alone: RFC 6266 with RFC 8187, and
RFC 8030 with RFC 8291 and RFC 8292. The titles state the end condition, in
the tracker's style. An issue that changes a rule lands in this repository.
The library and reference work it causes is listed under "Touches", and per
the charter that work is filed against each repository's own code.

Priority: **P1** a MUST of a cited RFC is broken in code that runs today.
**P2** a contradiction to fix before the first implementation copies it.
**P3** small, or only a citation.

### 2a. RFCs the standards already cite

| # | RFC | P | Proposed title | Touches |
|---|---|---|---|---|
| A1 | 9457 | P1 | Every reference service answers the HA3 envelope on every error path, and the client branches on `type` | go, ts, php, web, reference |
| A2 | 9110 | P2 | The client waits as long as `Retry-After` says | workflows, web |
| A3 | 6750 | P1 | A 401 carries the `WWW-Authenticate: Bearer` challenge, and a non-Bearer scheme means one thing | workflows, go, ts, php |
| A4 | 9068 | P1 | The three token verifiers refuse and accept the same tokens, held by corpus cases | workflows, go, ts, php |
| A5 | 9700 | P1 | Refresh tokens rotate, the MCP client's redirect URIs are exact, and 060 states the BCP's prohibitions | workflows (060, 065, devkit) |
| A6 | 10017 | P1 | The relying party has a CSRF defence, and 060 records where it departs from the BCP's cookie advice | workflows (060, devkit), web |
| A7 | 8707 | P2 | 060 names the audience mapper as what restricts the audience, and 065 records its stand on the `resource` parameter | workflows (060, 065) |
| A8 | 9728 | P3 | MC3 has its live check, and a resource identifier is `https` outside loopback | workflows, go |
| A9 | 6749 | P2 | The redaction list names every credential-bearing header and field the stack defines | workflows (032, contract), go, ts, php |
| A10 | 9562 | P2 | 020 settles uppercase input, admits the derived audit id, and the libraries hold the only generators | workflows (020, 080), go, ts, php, reference |
| A11 | 3339 | P1 | One timestamp form leaves every service, the accept side reads what the corpus says, and the canonical cases run | workflows, go, php, reference |
| A12 | BCP 47 | P2 | Locale is one primitive in 020, validated as BCP 47 and resolved by RFC 4647 Lookup | workflows (020, 058, 085) |
| A13 | 8058 | P2 | NF5 requires the DKIM coverage RFC 8058 requires, refuses a redirect, and reads both body encodings | workflows (058, corpus) |
| A14 | 2369 | P3 | The `mailto:` unsubscribe form is either processed or not admitted | workflows (058) |
| A15 | 5322 | P3 | The subject limit states its unit and its real reason, and NF pins the header fields a message must carry | workflows (058) |
| A16 | 8030, 8291, 8292 | P2 | Web Push is specified: TTL, Urgency and Topic, the plaintext limit, the subscription's shape, the VAPID claims, and a gone subscription | workflows (058, contracts, 090) |
| A17 | 9116 | P1 | `Expires` is parsed, bounded and renewed, `Canonical` means what the RFC says, and every repository carries `SECURITY.md` | workflows (085, schema, new checker), go, ts, php, reference |
| A18 | 6266, 8187 | P3 | The Content-Disposition corpus has a case on each `attr-char` boundary, and the fallback replaces `%` | workflows (026, corpus) |

What each one asks for:

**A1. RFC 9457.**
- The reference services take the library releases that require a base, and
  each gives its own.
- The reference services mount each library's not-found, method-not-allowed
  and last-resort handlers.
- The reference services keep the library's own RBAC refusal, and use the
  bound request id in the envelope.
- Each reference service declares its own types (HA9), and runs
  `declared-type-carries-its-declared-status-title-and-members`.
- `platform-web` branches on `type` first.
- Done when the `unrouted-path-answers-problem-json` case runs against every
  reference service.

**A2. RFC 9110.**
- HA7 and `platform-web` agree. Either the client honours `Retry-After` up to
  its overall deadline, or HA7 states the cap and its reason.
- HA states whether a 201 carries `Location`.

**A3. RFC 6750.**
- AU2 requires `WWW-Authenticate: Bearer error="invalid_token"` on every 401
  that refuses a token, and a bare `Bearer` challenge where none was sent.
  The specific refusal code stays out of the response, as AU2 already says.
- AU2 states what a non-`Bearer` scheme is. A 401 is the safer reading, and
  Go changes to match.
- A bare JWT with no scheme is refused in all three.
- The identity OpenAPI fragment declares the header. Corpus cases hold each.

**A4. RFC 9068.**
- New token cases in `contracts/auth/corpus.json`: `application/at+jwt`,
  `iat` in the future, empty `sub`, no `kid` with several keys, JWKS
  unreachable.
- PHP checks the discovery document's issuer and caches keys across
  requests.
- TypeScript answers `jwks_unavailable` when the key fetch fails.
- AU1 states one key-cache lifetime and one refetch floor.

**A5. RFC 9700.**
- The realm template sets refresh-token rotation, with the reuse interval the
  edge's `Set-Cookie` relay needs.
- The MCP client's redirect URIs follow section 2.1, with the loopback-port
  exception and no path wildcard. Post-logout URIs are exact.
- 060 states the BCP's prohibitions as rules: no implicit grant, no password
  grant, exact redirect matching. It names the devtools client as the one
  local exception.
- AU5's revocation paragraph says what the default route does. It claims
  Back-Channel Logout, and `solutions/060-auth.md:128-133` says the default
  relying party cannot do it.

**A6. RFC 10017.**
- AU1 adds the CSRF rule in the RFC's own form: a state-changing request
  carries a custom request header, and CORS admits no other origin. The edge
  refuses a request without it. `platform-web`'s HTTP core sends it.
- AU6 records `SameSite=Lax` and the `__Host-` prefix as decisions, each with
  its reason, against the BCP's SHOULDs.
- "Adopts that document whole" becomes true or is reworded.

**A7. RFC 8707.**
- 060 says the audience is restricted per RFC 9700 section 2.3 by the
  provider's audience mapper, and cites RFC 8707 only as the admitted
  alternative.
- 065 records under Decisions that MC5 gives an MCP token the application's
  audience, against the MCP specification's `resource` parameter, and why.

**A8. RFC 9728.** The proposed live check for MC3 is written. `Fixed` and
`FromHost` refuse an `http` resource unless the host is loopback.

**A9. RFC 6749.** `redaction.json` adds `x_forwarded_id_token`,
`x_forwarded_access_token`, `x_auth_request_access_token`, `code`,
`code_verifier` and `client_assertion`. The three libraries' lists follow,
and their tests already pin list to contract.

**A10. RFC 9562.**
- IP3 says whether an uppercase id is refused or folded on input, and the
  corpus agrees with itself.
- 080 describes the derived audit target id. Either 020 admits UUIDv5 for
  exactly that case, or 080 pins the construction and 020 names the
  exception.
- The reference application uses the libraries' generator and deletes its
  three copies.
- The reference application mints UUIDv4 for accounts and invitations, or
  IP2's rule changes.
- Each generator checks that an id is greater than the last one it minted
  (section 6.2).
- The identifiers `canonical` corpus is added to each library's `ANSWERS`.

**A11. RFC 3339.**
- The reference services emit the pinned form from every store. The two
  `rbac` renderers do too.
- The Go accept path reads lowercase `t` and `z`, or the corpus case goes.
- The contract gate asserts `format: date-time`, and the patterns bound each
  field's range.
- 025 states that a millisecond column receives a value the application has
  already truncated, and the audit table's default does not round.

**A12. BCP 47.** 020 defines `locale` once. 058 and 085 reference it. The
pattern is case-insensitive on input and canonical on output, and admits
extensions. NF8 cites RFC 4647 section 3.4 for the fallback.

**A13. RFC 8058.**
- NF5 requires a DKIM signature whose `h=` covers `List-Unsubscribe` and
  `List-Unsubscribe-Post`, and names who proves it.
- New corpus cases: the endpoint answers a redirect (refused), the body
  arrives as `multipart/form-data`, the body arrives form-urlencoded, the
  token is invalid.
- NF5 states how the token is built and what a bad one answers.

**A14. RFC 2369.** NF5 either defines the inbound handler for the `mailto:`
form or removes the form.

**A15. RFC 5322.** The render limit says "78 characters, counted as
[unit], so the subject shows whole in a list view". The citation goes. NF
names `Date`, `From` and `Message-ID` as the adapter's, and requires a mail
builder to refuse CR and LF in a header value.

**A16. RFC 8030, 8291, 8292.**
- The push limit is 3 993 octets of plaintext for Web Push.
- NF states the `TTL` rule, and maps the collapse key to `Topic` and quiet
  hours to `Urgency`.
- The contract models a browser subscription as an endpoint and two keys.
- A 404 or 410 from the push service removes the subscription, and the
  suppression reasons admit it.
- The VAPID token's `aud`, `exp` and `sub` are pinned, and the key is a
  declared secret under 032.
- 090 gains the service-worker rule Web Push needs, including what a worker
  is permitted to cache.

**A17. RFC 9116.**
- The three renderers parse `Expires` as an IP4 instant, refuse a past value
  and a value more than a year out, and check each URI field.
- SB7's `Canonical` sentence is rewritten to section 2.5.2, and the field is
  a list.
- The libraries and the schema agree on the field set.
- `check-security-md` is written, and a live check asserts `Expires`.
- `Expires` is derived at build or start, so nothing depends on a hand edit.
- Every repository gains `SECURITY.md`, this one first. `Policy` points at
  it.

**A18. RFC 6266, 8187.** Corpus cases for a filename holding each of
`' ( ) * = : @ %` and a non-BMP character. The fallback rule replaces `%`.

### 2b. Cited standards outside the RFC series

| # | Standard | P | Proposed title | Touches |
|---|---|---|---|---|
| A19 | W3C Trace Context | P1 | Each platform library holds the one `traceparent` propagator, and every reference service binds a trace | workflows (040), go, ts, php, reference |
| A20 | CloudEvents 1.0 | P2 | An inbound webhook's event validates against the AM1 envelope, and a consumer admits an extension attribute | workflows (055, schema, corpus) |

**A19.** One parse, validate, generate and inject function per library, or
the OpenTelemetry propagation API, which OC permits. All-zero ids are refused,
`tracestate` is dropped with an invalid `traceparent`, and outbound calls
carry the header. The `propagation` corpus joins each `ANSWERS` file. The
TypeScript, Nest and PHP reference services bind a trace, so their log lines
and audit events carry the correlation OC4 requires.

**A20.** `id` admits a provider's event id where `source` names a provider.
The schema is split into what a producer must emit and what a consumer must
accept.

### 2c. RFCs to adopt

Each row is a place where the standards are silent or take their own stand.

| # | RFC | P | The stand today | Proposed title |
|---|---|---|---|---|
| B1 | 9745 | P2 | HA5: a deprecation window is "stated in the API's documentation" (`standards/050-http.md:195-197`) | A deprecated version says so in the `Deprecation` header |
| B2 | 8594 | P2 | the same sentence; no date a client can read | A version with an end date carries it in the `Sunset` header |
| B3 | 9110 section 13 | P2 | no rule; the first product to need it will invent a `version` field | Optimistic concurrency is `ETag` and `If-Match`, with 412 and RFC 6585's 428 |
| B4 | 7396 | P2 | `PATCH` is undefined; `platform-web` admits the method | A `PATCH` body is a JSON merge patch |
| B5 | 6901 | P2 | `errors[].field`, audit `changes[].field` and `indexField.field` are three free-form path strings | A path into a document is a JSON Pointer |
| B6 | 9530 | P2 | 026: `checksum` is `sha256:<hex>`, sent "with the bytes" with no stated transport | A blob's checksum travels in `Repr-Digest` |
| B7 | 9110 section 14 | P3 | 026 describes ranged reads in prose with no citation | A ranged blob read is RFC 9110 range requests, with 416 and a strong `ETag` |
| B8 | 7493 | P2 | JSON rules are unstated; `money.amount` has no upper bound | The wire's JSON is I-JSON, and an integer stays inside 2^53 |
| B9 | 8725 | P1 | three hand-written verifiers, three algorithm lists, rules in prose | 060 names RFC 8725 as the verifier's rules and pins one algorithm list |
| B10 | 6376 | P2 | 058: "DKIM, SPF and DMARC are the platform's", one clause | 058 states the DKIM signing rule, including a tenant's own sending domain |
| B11 | 7489 | P2 | the same clause | A sending domain publishes a DMARC policy with aligned DKIM and SPF |
| B12 | 3463 | P2 | a receipt is `hard` or `soft` plus free text; a bounce after `delivered` is dropped | A bounce carries its enhanced status code, and a late bounce still suppresses |
| B13 | 1123 | P2 | 092 never says what a tenant label is; PHP leaves normalisation to the product | A tenant hostname label follows RFC 1123 and is compared as an IDNA A-label |
| B14 | 8659 | P3 | 092 is silent; a customer's CAA record fails issuance with no named cause | A custom domain's CAA record is checked before issuance |
| B15 | 9773 | P3 | 092: "renewed before expiry" | An edge that issues its own certificates renews by ACME Renewal Information |
| B16 | 6797 | P2 | SB3 pins the HSTS value with no citation, and has the process send it on every response | HSTS is sent over TLS only, and scoped on a customer's apex domain |
| B17 | 9557 | P3 | no primitive for a future local time; quiet hours are bare `HH:MM` strings beside a zone | 020 has a zoned date-time primitive and a time-zone primitive |
| B18 | 5952 | P3 | `actor.ip` is a free string | 020 has an IP address primitive in canonical form |
| B19 | 8785 | P3 | 080's opt-in signing path does not say which bytes are signed | A signed audit export signs the JCS form of the event |
| B20 | 6648 | P3 | the organisation minted `X-Forwarded-Id-Token`; no rule on new header names | A new header name carries no `X-` prefix |
| B21 | several | P3 | rules that already follow an RFC and do not cite it | The standards cite the RFC behind each rule that follows one |

What each one asks for, and why it fits:

**B1 and B2. RFC 9745 and RFC 8594.** HA5 already requires a stated window
before `/v1/` stops answering. The two headers put that statement where a
client and a log can read it. HA5 requires `Deprecation` on every response of
a deprecated version, and `Sunset` once the date is set. `platform-web` logs
both. No route changes. Two issues, because `Sunset` is useful on a resource
that is ending without having been deprecated.

**B3. RFC 9110 section 13.** A standard for mutable resources. A resource
that two people can edit carries an `ETag`. A write to it requires `If-Match`,
answers 412 on a stale tag and 428 where the header is missing. The
alternative is a `version` member in each product's bodies, invented once per
product.

**B4. RFC 7396.** No `PATCH` endpoint exists yet, so this costs nothing
today. HA pins `application/merge-patch+json` and its meaning: a `null`
removes a member and an array is replaced whole. RFC 6902 is named as the
form for an array edit.

**B5. RFC 6901.** RFC 9457's own example carries validation errors as
`pointer`. The profile has `field`, and code has already invented two
grammars for it: a dotted `context.status`
(`platform-go/publichttp/clienterror.go:185`) and the word `body` for the
root. `pointer` is added beside `field`, so nothing breaks. `rule` stays. The
RFC has no equivalent and a client needs it. The audit `changes[].field` and
the document store's `indexField.field` take the same form.

**B6 and B7. RFC 9530 and RFC 9110 section 14.** No blob code exists, so the
wire is still free. A single-part upload carries `Repr-Digest: sha-256=:…:`
and the server verifies it. The `sha256:<hex>` form stays in the JSON
reference, because RFC 9530 has no multipart composite. A read answers
`Accept-Ranges`, 416 with `Content-Range: bytes */N`, and a strong `ETag`
equal to the checksum, so a resumed download is safe under `If-Range`. The
blob contract says a checksum is never the object store's ETag
(`contracts/blob-storage/object-reference.schema.json:15`). That rule is about
the store's value and stays. This `ETag` is the application's own header.

**B8. RFC 7493.** One citation in 050 or 020 pins what every stack already
assumes: UTF-8, no duplicate names, numbers inside double precision.
`money.amount` gains `maximum: 9007199254740991`. A larger amount is a
decision 020 makes in the open.

**B9. RFC 8725.** RFC 7518 is where the algorithm names come from. RFC 8725
is the rule set for a verifier: an explicit allow-list, the key's `use` and
`alg` bound to the token's, explicit typing, issuer-to-key binding. AU2 cites
it and pins one list. Today Go admits nine algorithms, TypeScript ten with
EdDSA and a configurable list, and PHP eight, two of which its library cannot
verify (`platform-php/src/Auth/Token/JwkSet.php:39`). A corpus case per
algorithm holds the list.

**B10 and B11. RFC 6376 and RFC 7489.** A13 needs the DKIM `h=` rule. Beyond
it: `From` aligns with the DKIM `d=` domain, the domain publishes a DMARC
policy with a reporting address, and a tenant that sends from its own domain
(092 lists notification templates as a branding depth) delegates DKIM by a
stated record. Large mailbox providers now refuse bulk mail without all
three, so this is the condition for NF's mail arriving at all.

**B12. RFC 3463.** The class digit of an enhanced status code is the real
boundary between a hard and a soft bounce, and it survives a change of
provider. The receipt gains an optional `status_code`. The state machine
admits `delivered` then `bounced`, so a late hard bounce reaches NF7's
suppression. RFC 3464 parsing is named as what a plain-SMTP adapter does.

**B13. RFC 1123.** TH states the label rule: letters, digits and hyphen, at
most 63 octets, no leading or trailing hyphen, a reserved list. A custom
domain is stored and compared as an IDNA2008 A-label (RFC 5890). A shared
corpus pins normalisation, and the PHP library normalises as Go and
TypeScript do.

**B14 and B15. RFC 8659 and RFC 9773.** Both are small additions to TH6's
life cycle. A CAA lookup at `pending` to `verified` turns a silent `broken`
into a named cause in the notification TH6 already sends. ARI replaces a
home-grown renewal threshold where the product runs the ACME client. Public
certificate lifetimes are shortening, which makes a fixed threshold wrong
sooner.

**B16. RFC 6797.** SB3's value is right. Section 7.2 says a host "MUST NOT"
send the header over a non-secure transport. SB3 has the process emit it on
every response and a start check assert it on the started image, which is
plain HTTP wherever the edge ends TLS. Either the TLS terminator owns the
header, or SB3 states the exception. `includeSubDomains` on a customer's apex
custom domain forces HTTPS on subdomains the product does not serve, and TH
needs a rule for it. In passing: SB3's header set is not implemented in any
library, reference service or the devkit edge.

**B17. RFC 9557.** A cron tick and a reporting period are instants, and UTC
is right for them. A future event at a local time is not an instant: a
reminder at 09:00 in a person's zone moves when the zone's rules change. 020
gains `zoned_date_time` in RFC 9557 form and `time_zone` as an IANA name,
moved from the notifications contract. Quiet hours reference both. Additive.

**B18. RFC 5952.** `actor.ip` is compared and searched. IPv6 has many text
forms for one address. 020 pins the canonical one.

**B19. RFC 8785.** 080 argues against a hash chain, and the argument is
sound. Its opt-in path is "signing with a key the application cannot use to
re-sign history" (`standards/080-audit.md:272`). An event is stored as
columns and `jsonb`, so it has no byte form to sign. The rule names JCS as
the form and a detached JWS (RFC 7515) as the signature.

**B20. RFC 6648.** No rename. `X-Request-Id` and the `X-Forwarded-*` family
are de facto names that every proxy sets. The rule is forward-only: a header
this organisation defines carries no `X-` prefix.

**B21. Citations.** One documentation change, no behaviour: RFC 6585 for 429
in HA7, RFC 8246 for `immutable` on assets, RFC 4648 section 5 for the nanoid
alphabet, RFC 6761 and RFC 2606 for `.localhost` and `.test` in 016, RFC 9325
and RFC 8996 for the TLS floor in SB4, RFC 2142 for `security@` and
`postmaster@`, and the cookie draft for the `__Host-` prefix. A citation lets
a reader outside the organisation check the rule, which the charter asks of
every rule.

### 2d. IETF drafts that are not RFCs yet

A draft can change. Each of these is in a state where its shape is settled
enough to follow, and each replaces something the standards would otherwise
specify alone.

| # | Draft | State on 2026-12-13 | The stand today | Proposed title |
|---|---|---|---|---|
| D1 | `draft-ietf-httpapi-idempotency-key-header-09` | active, standards track | HA6 uses the header and does not cite the draft; 422 matches; two cases are unspecified | HA6 follows the Idempotency-Key draft: 400 without a key, 409 while the first request runs, 422 on a different body |
| D2 | `draft-ietf-httpbis-resumable-upload-16` | working group last call | 026: a large body "arrives in ranges", with no wire shape (`standards/026-blob-storage.md:232-237`) | A ranged upload is the IETF resumable upload protocol |
| D3 | `draft-ietf-oauth-client-id-metadata-document-03` | active, standards track | 065: one pre-registered public client, one vendor's callback hard-coded | An MCP client registers by a client id metadata document |

**D1.** HA6 gains the two missing answers, each with a pinned `type`. It
states the header's syntax. The draft makes the value a quoted structured
field string, and `platform-web` sends a bare token
(`platform-web/src/http/client.ts:117-119`). A server accepts both, and the
client sends the draft's form. No server implements HA6 today, and the
reference application's two creating `POST`s accept no key.

**D2.** Deferred until the draft passes last call, and filed now so that no
product specifies a fourth protocol first.

**D3.** Lowest priority. Pre-registration is permitted by the MCP
specification. This removes the hard-coded callback.

## Part 3. Considered and not proposed

Adopting an RFC is not the goal. Each of these was checked against what the
standards do today and loses.

| RFC or standard | The stand today | Why the stand is right |
|---|---|---|
| RFC 8288, `Link` pagination | HA4: `next_cursor` in the body | A body cursor is visible to an OpenAPI-generated client and needs no CORS header exposure. |
| RFC 9421, HTTP message signatures | 055 adopts Standard Webhooks | An open specification is already adopted, and it is what webhook senders and receivers implement. |
| RFC 9449 DPoP, RFC 8705 mTLS | bearer tokens | Tokens never reach the browser under AU1. The one public client is MCP's, where rotation (A5) is the cheaper fix. |
| RFC 9126 PAR, RFC 9396 RAR | neither | A confidential client with PKCE and exact redirects gains little from PAR. RAR puts authorization in the token, against RB1. |
| RFC 7643 and 7644, SCIM | a five-operation provisioning port | 060 considered SCIM and refused it with a reason (`standards/060-auth.md:250-253`). It covers no invitation and no application-access grant. |
| RFC 8414, authorization server metadata | OIDC discovery | The standard binds OIDC providers. The one gap, PHP's issuer check, is in A4. |
| RFC 7239, `Forwarded` | `X-Forwarded-*` and one edge-set `X-Real-IP` | Proxy support is weak and the trust problem is identical. One overwritten header avoids parsing a list. |
| RFC 8615, well-known URIs | `/healthz`, `/readyz`, `/config.json` at the root | The registry is for cross-site protocols. The standards use it where it applies: `security.txt` and the MCP metadata. |
| RFC 5545, recurrence rules | cron in UTC | Right for machine jobs. Revisit when a person edits a recurring schedule. |
| RFC 5424, syslog severities | five log levels | The five map one-to-one onto OpenTelemetry severity. Syslog's eight do not. |
| RFC 6902, JSON Patch for audit | `{field, before, after, redacted}` | JSON Patch carries no previous value and no redaction. |
| RFC 9162 and RFC 3161 for audit | no chain | 080's reasoning holds: a chain with no anchor out of reach proves nothing. |
| RFC 8141, URN | home-grown job keys and `source` | A URN adds ceremony and nothing a checker can test. |
| RateLimit headers draft (`-12`) | 429 with `Retry-After` | Still moving: the field names changed between revisions. `Retry-After` is the stable part. |
| RFC 9111, RFC 5861, RFC 9213 caching | `no-store` on API responses | Every response is authorised per request. Nothing is cacheable by a shared cache. |
| RFC 9309, robots.txt | TH8: `X-Robots-Tag: noindex` | 092 already explains why a crawl rule does not replace it. |
| Domain-verification draft (`_<service>-challenge` TXT) | TH6: an `_acme-challenge` CNAME | The CNAME is standard ACME practice and proves the same thing. A second record adds nothing. |
| MTA-STS, TLS-RPT, DANE, ARC, BIMI | silent | These belong to a mail provider, or to the organisation's own inbound domain. They are operations work, not a product standard. |
| Global Privacy Control | silent | The front door sets no cookie. This becomes a fit the day analytics arrives. |
| W3C Baggage | tenant and request context are not propagated in headers | Baggage is unauthenticated, and 040 already argues against caller-chosen correlation. |
| OpenID AuthZEN | an in-process `check` | It is a wire API to a remote decision point, and there is none. |

Deferred until a product needs it, and worth one sentence in the standard so
that the product does not invent its own: RFC 9470 for step-up
authentication, RFC 7009 for token revocation at logout, and RFC 7591 as the
alternative to D3.

## Noticed in passing

These are outside the question asked. They are listed and not proposed here.

- **Contradictions inside 060.**
  - `solutions/060-auth.md:37` says `set_authorization_header` is off;
    `devkit/oauth2-proxy/oauth2-proxy.cfg:65` sets it true.
  - AU5 cites "five minutes (AU2)"; AU2 states no lifetime.
  - `standards/060-auth.md:432-433` lists a `session` member the schema says
    was removed.
  - `standards/060-auth.md:925` places `vocabulary.json` under
    `contracts/auth/`.
- **The reference application against 050 and 020.**
  - No service returns HA4's `{data, next_cursor}` envelope
    (`platform-reference/services/go/things.go:69`).
  - An over-large `limit` is refused where HA4 says clamp.
  - `/healthz` is served at `/healthz/<svc>` with another body.
  - The `bigserial` key of `things` is on the wire as `id`, against IP1.
- **IP6 durations.** Four contracts carry a span as an integer with the unit
  in the name, which IP6 forbids: `trial_days`, `past_due_grace_days`,
  `max_age_days`, `triage_within_days`. Three contracts restate the duration
  pattern where IP6 says reference it. IP6 has no row in the ledger.
- **Jobs.** `audit-retain --daily` is a sleep loop
  (`platform-go/audit/auditsql/retain.go:26-27`), against 057's "no loop, no
  sleep".
- **SB3.** A per-response CSP nonce is mandatory
  (`contracts/security-baseline/response-headers.json:20-26`). A static front
  door (091 WE3) has no process to mint one. CSP Level 3 hashes are the
  standard answer.
- **Stale statement.** SB3 says `job-image-starts` "already requests
  `/readyz`". The workflow's own comment says it requests no endpoint.
- **082.** The standard says the retention kinds are W3C DPV concepts. The
  schema uses its own tokens.
