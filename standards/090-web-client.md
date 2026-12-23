# The web client: what a browser holds, fetches, sends and reports

## Why this exists

Most of the other standards govern a process that runs on a server. A web
client runs in a browser, so it cannot comply with rules that were written for
a server process.

The decisions about a web client also depend on one another. What the page can
hold is a security decision. It determines how the API client identifies
itself, and that determines what the runtime configuration contains.

Configuration shows the risk of applying a server rule directly. [Factor
III](https://12factor.net/config) takes configuration from the environment. A
client that follows it at build time has the URL of the API compiled into its
code. One build can then no longer serve every environment, and no check fails
when that happens.

This standard specifies the obligations of one web client, as
[`030-service.md`](030-service.md) does for one service.

## The rules

### WC1. The browser holds no tokens, and is not part of the authentication exchange

Kind: **requirement**

A browser cannot keep a secret. Everything the bundle contains is readable by
anyone who opens developer tools. Any script running in the page, including
one that arrived through a compromised dependency, runs with the application's
full authority. Every rule here follows from that one fact.

**The browser's only credential is a session cookie it cannot read**. No
access token, no refresh token, no ID token is ever held by JavaScript, and
the page never talks to the identity provider directly. Authentication happens
entirely in front of the application. The browser's part in it is to be
redirected and to come back holding a cookie.

Three consequences, and they are the whole of this rule:

- **Nothing is stored in `localStorage`, `sessionStorage` or IndexedDB**.
  All three are readable by any script in the origin. So one cross-site
  scripting flaw anywhere in the page, or in anything the page imports, is a
  credential exfiltration. A short expiry does not redeem it: a stolen token
  is used immediately.
- **No credential that authenticates to the identity provider is compiled
  into the bundle**. No client secret, no provider credential, nothing that
  would let the page complete an exchange on its own. WC2 already forbids
  environment values in the bundle for a different reason. This is the
  security reason, and it is the harder of the two.
- **On a `401`, the client navigates to the login path from its runtime
  configuration** (WC2) and does nothing else. It never attempts a token
  exchange, never refreshes a token, never parses one. A client that finds
  itself needing to do any of those has been given a token, which is the
  thing this rule prevents.

**Everything else about authentication belongs to
[`060-auth.md`](060-auth.md)**: which component is the identity provider's
client, the cookie's attributes, refresh and revocation. A backend-for-frontend
owning the session and rotating refresh tokens is not chosen here, because
each of those holds for a server-rendered application with no JavaScript. Only what is true *because* the client is a browser belongs in
this document.

### WC2. Configuration is fetched at load, never baked into the bundle

Kind: **convention**

**The build produces one artifact, and that artifact is
environment-agnostic**. No API URL, no tenant, no provider hostname, no
feature toggle is compiled in. The bundle that was tested in staging is the
bundle that reaches production, byte for byte.

At load, the client fetches a small **bootstrap document** from the origin
that served it, shaped by
[`contracts/web-client/runtime-config.schema.json`](../contracts/web-client/runtime-config.schema.json).
That origin renders it from *its own* environment.

**The delivery is pinned, because the document is the one thing every surface
fetches before it can do anything else**. It is served at `/config.json` on
the origin that served the bundle, as `application/json` with `Cache-Control:
no-store`. The bundle awaits it before first render. The path is fixed so that
a front door on a static host, a product behind a proxy and an internal tool
are bootstrapped identically. `no-store` is what lets a deployment change a
value without a rebuild or a cache purge. How the origin renders it is the
origin's business.

A serving process substitutes from its environment at request time. A static
host's **deploy step writes the file into the artifact directory** from the
deployment's environment. The build never touches it, so the artifact stays
identical across environments.

The document carries, and carries only:

| Field | What it is | Present for |
|---|---|---|
| `schema_version` | the shape's version, `3` | every surface |
| `environment` | `development` · `test` · `staging` · `production` | every surface |
| `surface_class` | `front_door` · `product` · `internal`, per the [web estate standard](091-web-estate.md) WE1 | every surface |
| `api_origin` | the origin the API client (WC3) calls: scheme, host, port | product and internal; absent on a front door |
| `login_path` · `logout_path` | where a top-level navigation begins a session, and the path that ends it server-side | product and internal; absent on a front door |
| `global_flags` | the anonymous, global subset of the evaluated flag set ([`038-feature-flags.md`](038-feature-flags.md) FF7) | optional |
| `surface_settings` | per-surface, per-environment scalars (a booking link, a form endpoint) under keys **the repository declares** in a schema its CI validates the served document against | optional |

Every field is named for what it is, with no wrapper object and no free-form
bag. `surface_settings` is the one open map, open only to keys the repository
declares, because a map with undeclared keys is where a secret arrives
unnoticed.

**Three things are involved and only the middle one is this document**.
Conflating them produces a config that cannot be correct in every topology:

| | Where it comes from | Changes when |
|---|---|---|
| **Build provenance** | compiled into the bundle by the bundler | the frontend is rebuilt |
| **Bootstrap** | the origin that served the bundle, from its environment | that host is deployed |
| **Application config** | `GET /api/config` from the backend | the backend is deployed or reconfigured |

The bootstrap exists because of an ordering problem that has no other answer:
**the client cannot ask the API where the API is**. The API origin cannot be
compiled in. That is environment-specific, and the build-once violation this
rule exists to stop. So it has to arrive from the host that served the page.
Everything else the backend knows about itself belongs on `/api/config` and
not here. That includes its own version and whatever the frontend needs to
interact correctly with *that* deployment.

Where one origin serves both (the default topology) the two can be answered by
one endpoint. Keeping them distinct is what makes the split-origin topology
work without a special case.

**This is not a departure from [factor III](https://12factor.net/config)**.
Factor III requires configuration to live in the environment rather than in
the code, and here it does. It lives in the serving process's environment,
where every other standard keeps it. What changes is only that the browser
reads it one hop away, over HTTP, because a browser has no environment of its
own to read. The naive translation, *put it in the bundle at build time*, is
the violation. Config becomes code, and one artifact per environment breaks
the build-once separation of [factor V](https://12factor.net/build-release-run).

**Build provenance is compiled in, and is not fetched at all**. The
application version and the commit describe the *build* rather than the
environment, so baking them breaks nothing. And no server can supply them,
because under a split origin the backend has no idea which frontend build a
given browser is running. The bundler writes them at build time (`define` in
Vite and its equivalents, or a Vite plugin that exports
`virtual:app-version-info`). The shared template is
[`tools/templates/client-build-version/`](../tools/templates/client-build-version/).

Show the stamp on an existing admin or settings screen; add a route only when
no suitable screen exists. That is the browser's half of the runtime
provenance rule ([`030-service.md`](030-service.md) SC5), and WC5 requires it
in error reports.

**Nothing secret goes in either document**. Both are served to every visitor
who loads the page, the bootstrap to anonymous ones, so both are public by
construction. A value that must not be public belongs behind the server, where
the browser can use its effect without ever seeing it.

The authenticated application configuration's `flags` member is the evaluated
set of [`038-feature-flags.md`](038-feature-flags.md) FF7, shaped by
`contracts/feature-flags/evaluated-set.schema.json`. The browser renders from
it and evaluates nothing. The bootstrap's `global_flags` is the anonymous
subset of the same set: global scope, boolean, declared `served_to_client`.
The bootstrap is served before anyone is known, and a tenant- or user-scoped
value cannot exist yet.

### WC3. One API client module, generated, owning the boundary rules

Kind: **convention**

Calls to an Aurum Alpha service go through **one client module**, not `fetch`
scattered across components. The rule is not tidiness. Every cross-cutting
obligation the service interfaces standard places on a consumer needs exactly
one home. A codebase with forty call sites has forty places for one of them to
be missing:

- **Types are generated from the committed OpenAPI document**
  ([`050-http.md`](050-http.md) HA2), never hand-written. A hand-maintained
  interface mirroring an API is a copy that drifts. It drifts silently
  because nothing compares them.
- **Errors are parsed as problem+json** (HA3). The client branches on
  `type`, which is the contract, and shows `detail` to a human, which is the
  courtesy. It never branches on `detail`'s prose. WC8 states the whole
  rule.
- **Mutating requests carry an `Idempotency-Key`** (HA6), generated by the
  client as a UUIDv4 from `crypto.randomUUID()`
  ([`020-identifiers.md`](020-identifiers.md) IP7). It is sent as HA6's
  quoted String, and **the same key is reused on retry**. A fresh key on the retry
  defeats the entire mechanism and duplicates the charge.
- **Retries are bounded, jittered, and only for requests that are safe**
  (HA7): idempotent by method, or carrying the key above. `Retry-After`,
  when present, wins over the client's own backoff.
- **Collections are read in the form the endpoint serves** (HA4). A cursor
  collection is paged by the returned `next_cursor` until it is null. Code that
  needs every row never walks page numbers to get them.
- **The client sends the session cookie and attaches no `Authorization`
  header**. Under WC1 it has nothing to put in one. That means requests go
  to an origin the cookie is scoped to, so the client never needs
  cross-origin credential handling.

A repository can generate this module, hand-write it, or wrap a generated
core. What it is not permitted to do is spread these six obligations across a
component tree.

A file download is a request to the service's own API by object id
([`026-blob-storage.md`](026-blob-storage.md) BS5), through this module like
every other request. The client never holds a URL to a store.

### WC4. Presentation is the client's job, and it is done with `Intl`

Kind: **convention**

The [identifiers standard](020-identifiers.md) rules that the server speaks
base representations and that presentation is the UI's job; this rule is the
UI's half.

**The viewer's locale and time zone come from the viewer**. An explicit user
preference wins where the product has one. Otherwise the browser's own
resolution (`Intl.DateTimeFormat().resolvedOptions()`) is authoritative.
Neither is ever inferred server-side from an IP address. That is a guess about
geography answering a question about preference. It is wrong for every
traveller, every VPN user, and everyone whose language does not match their
country.

**Formatting uses the platform's `Intl` API**, not a bundled formatting
library carrying its own copy of the locale data. The browser's data is
maintained, complete, and already downloaded. A bundled copy of CLDR is a
large download that ages, for a consistency the platform's data already gives.

Three specifics. The first two are got wrong in the same way: by assuming
the developer's own locale is the general case. The third is got wrong by
showing the wire form to a person.

- **Money is not divided by 100**. The server sends minor units and a
  currency code (IP5). The exponent belongs to the currency, and JPY has
  zero of them while several currencies have three. `Intl.NumberFormat`
  with `style: "currency"` knows this. Hardcoding two decimal places is a
  bug that will not surface until the product is sold abroad.
- **An instant is not a date**. The server sends UTC. The calendar day a
  given instant falls on depends on the viewer's zone. So a timestamp
  rendered as a bare date without converting first is off by one for a
  predictable fraction of users every day.
- **A duration is words and units, never the ISO form**. The server sends
  an ISO 8601 duration (IP6). A person reads it in words, through
  `Intl.DurationFormat` where the browser has it. A person enters it as a
  whole number and a unit, through the design system's duration field. The
  field is locked to the units the product means, and translates to the
  wire form. A stored value those units cannot say is shown as custom and
  left unchanged until the person replaces it.

**The server never sends a pre-formatted string**, and a client never asks for
one. That would push one viewer's locale into a shared response, and turn
every other consumer's correct rendering into a parsing job.

### WC5. The browser does not originate the server's trace, and reports errors with the request id

Kind: **convention**

A browser is not a service. The observability standard's propagation rule
([`040-observability.md`](040-observability.md) OC1) already answers this case
without naming it. An inbound request without a valid `traceparent` starts a
new trace at the receiving service's edge. That is the correct default here.
The trace begins at the edge, not in the page.

**The client's correlation handle is the request id the server returns**. It
is already required in every error envelope (HA3 `request_id`), which is the
moment correlation is actually needed. It costs the client nothing to capture.
A support report quoting a request id turns a screenshot into a log query.

A **client error report** takes the shape
[`contracts/web-client/error-report.schema.json`](../contracts/web-client/error-report.schema.json)
defines. What it must and must not carry follows the same reasoning the
service standard applies to log lines:

- **It states a specific reason**: which operation, against which endpoint,
  with which request id. A report saying only that an error occurred is the
  [`030-service.md`](030-service.md) SC2 failure on a new surface. It is a
  class of problem with no occurrence in it.
- **It carries the application version and commit** from WC2. A stack trace
  against unknown source is unreadable, and browsers hold stale bundles
  longer than servers hold stale builds.
- **It never carries the session cookie, an access token, or personal
  data**. An error reporter is a pipe to a third party, and a report is
  written from the one context that holds everything the user typed.

**The intake is pinned.** The client posts the report to
`POST /api/client-errors` on the origin that served the bundle. The path is
fixed so a login page and a signed-in product post to the same place. The
route takes no credential. A crash on the login page has no session. The
report must still arrive.

**The process that answers the route applies four guards.** A gateway that
hands the path straight through applies none. SB5 puts the limit at the edge
where the edge can do it, and in the server otherwise. This path is the
otherwise.

- **One request per second per client address.** SB5's unauthenticated floor
  is 60 requests per minute. This route keeps that average and a burst of
  one. A crash loop would otherwise spend the minute's budget in one burst.
- **The body is at most 16 KiB.** SB6's default JSON bound is 1 MiB. An
  error report is a short document. A 1 MiB post on an unauthenticated write
  is the attack this bound stops.
- **A body that is not the WC5 shape is refused.** The schema is closed. An
  unknown field is the leak WC5 exists to stop. A report that does not
  validate is not stored. A report is telemetry, and it is never an audit
  event ([`080-audit.md`](080-audit.md) AE9).
- **A limit refusal is HA7's `429` with `Retry-After`.** The body is the RFC
  9457 envelope of 050 HA3.

Whether a client emits telemetry beyond error reports is a repository's
choice, stated in its **Conventions**. Where one runs full browser RUM and
wants a single trace across the page and the backend, it is permitted to send
`traceparent`. The server then continues it **as telemetry only**. Nothing
derived from a browser-supplied trace is ever a trusted input. The reason is
the one the observability standard gives about `tenant_id`: it arrives from a
caller who can put anything in it.

### WC6. A person sees words, never an identifier, and finds themselves in one menu

Kind: **convention**

**No raw identifier reaches the interface.** Role names, permissions,
scopes, enum values and database ids are the system's vocabulary, not the
reader's. The interface shows a label in words, in Title Case for a role:
"Platform Admin", never `platform_admin`.

**An error is told in words, with its code beside them.** The message says
what went wrong and what to do next. The error's code and the request id can
follow it, set apart as a reference for support. The code is the slug of the
problem `type` ([`050-http.md`](050-http.md) HA9). "This request is already
closed, so it can't be changed. Reference: `invalid-state`" passes. A code in
place of the sentence is forbidden; a code beside it is not.

**Who is signed in is shown as the person.** The header or account menu names
them by `user.name`, falling back to `user.email`. Where it shows a role, the
role sits beside the person ("Jared Gisin · Platform Admin"), never alone.

**The person and sign-out live in one account menu.** Its trigger in the
header shows who is signed in, by avatar or initials and name.
Opening it shows the person and their role, a link to the profile page where
the product has one, and sign-out last. Sign-out is never a bare link in the
header. Each product builds the menu from its own components, so it matches
the rest of that product.

The platform's client package carries the one implementation: `personName`,
`roleLabel` and `identityLabel`. A product passes its own role labels where it
defines them; the package's default turns an identifier into Title Case words.
A product does not write a second one.

**The product names a grant's place.** The grants view carries its
`scope_name` where the product supplies one (060 AU8). The package's grant
label writes that name first. A product's own scope labels come next. The
scope type in Title Case is the last default, and the id after the colon is
never shown.

### WC7. Every colour the client draws comes from its design system's tokens

Kind: **convention**

**A client styles with its design system's tokens alone.** Each colour it
draws is a custom property the design system defines. The design system
gives each role a value for every theme. A client that follows the reader's
light or dark preference stays legible only if every colour follows it too.

**Three mistakes break that unseen.** An undefined custom property resolves
to nothing, or to its fallback. A fallback such as `var(--surface, #fff)`
hides that mistake and pins one theme's colour. A literal in hex, `rgb()` or
`hsl()` ignores the theme entirely. None of the three fails a build, or a
review done in light mode.

**So a client writes none of the three.** A role the design system lacks is
added there first. Artwork that keeps one look in every theme, such as a
logo, keeps its own colours. The client names those files as
theme-constant.

**The check reads what the browser receives.** Every `var()` in the built
bundle resolves to a property the bundle declares. None carries a fallback.
A colour literal appears only as a custom property's value, where the design
system defines its tokens. That holds whatever framework built the bundle.

### WC8. The client reads an error's code, never its words

Kind: **requirement**

**Client code never parses an error string.** It does not compare, search,
match or split one, or take a value out of one. The rule covers every string
that says why something failed:

- `title`, `detail` and `errors[].message` in a problem document
  ([`050-http.md`](050-http.md) HA9);
- the `message` of a JavaScript exception, a rejected `fetch` included.

RFC 9457 section 3.1.4 says a consumer does not parse `detail`. This rule
holds every string in the list to that.

**Words change, and nothing fails when they do.** A service rewords its
prose, translates it and redacts it, and each change is correct. Browser
engines word one network failure three ways. A client that matched the old
words takes the wrong branch. Its own tests still pass, because the fixture
holds the old words too.

**The client reads what is fixed.**

| To learn | The client reads |
|---|---|
| which failure this is | the problem `type` |
| which input was refused, and by which constraint | `errors[].field` and `errors[].rule` |
| a value the handling needs | a member the type carries |
| what to do with a type it does not know | `status` |
| how a request failed before any answer | the exception's `name` |

**The API client module hands a caller the code.** WC3's module turns every
failure into one typed value. That value holds the status, the type, the
field errors, the carried members, the request id and the prose to show. The
module never reduces a failure to a string. A module that throws `detail`
alone has thrown the code away, and every caller after it can only read
words.

**The client takes its codes from the service's declaration.** HA9 has each
service declare its problem types. The client's set of codes comes from that
file and the pinned register, as its API types come from the OpenAPI
document (WC3). A code typed by hand is a copy that drifts.

**A type the client does not know is handled by its status.** A service adds
types, and a client released before them meets them. It handles such a
failure by `status`, and shows `detail` with the code and the request id
(WC6). It does not stop on it. A client that stops on an unknown type has
turned every new type into a breaking change.

**The client shows the service's prose whole, or not at all.** For a type it
knows, the client can show a sentence of its own. For any other, it shows
`detail` as it arrived. It does not trim a prefix, cut a clause or rewrite a
word. Each of those depends on how the sentence was built.

**A missing code is repaired in the service.** A client can need a
distinction or a value that no code carries. The repair is a type or a
member in the service (HA9), and the client change waits for it. No string
match stands in meanwhile.

**A third party the page calls directly is read by the codes it documents.**
Where it documents none, the call moves behind the service. The service's
adapter then classifies the text once (HA9).

**The test is a swap.** Answer one failure twice. The second time, replace
`title`, `detail`, every `errors[].message` and every exception `message`
with other text. The client takes the same branch, marks the same fields and
sends the same next request. Only the text it shows differs.

### WC9. The client says what a record lacks when its form opens

Kind: **convention**

A saved record can lack a value the product now requires. The person learns
that when the form opens. A refused save is the fallback, and never how the
person first hears of it.

**The client reads the list from the record.** It is `_meta.missing`
([`050-http.md`](050-http.md) HA10). The client does not work it out from an
empty value, because an optional field is empty too. It does not keep a list
of its own, and it does not send a trial save to learn one.

**The form names each missing value before the person edits.** It says so in
one place at its start, and again at each field. It uses the field's label,
never its key (WC6). A field that is not yet refused is not shown as an error.

**The form names the act that waits for the value.** That act is the save. For
a record saved in parts, it is the sending (HA10).

**The form stops naming a value once the person fills it in.** It says
nothing when none is left.

**Every form that saves the record does this.** Each one has every field the
list can name. A form that lacks one sends the person elsewhere to finish a
save they started here.

**A field the client does not know means the client is old.** The server
asks for a value this copy of the page cannot show. The form says to reload
the page.

**A form for a new record names nothing.** Nothing changed for that person,
and the form's own required marks are enough.

**A part nobody has filled in yet names nothing either.** That holds while the
record has never been sent. The person has still to reach that part, so it is
new to them.

How the message looks and reads belongs to the product's design system. The
server still refuses an incomplete save, and WC8 says how the client reads
that refusal.

## The artifacts

Per PC3, under [`contracts/web-client/`](../contracts/web-client/):

- **`runtime-config.schema.json`**: WC2's bootstrap document at schema
  version 3, with the surface class, the environment, and the fields only a
  product or internal surface carries.
- **`error-report.schema.json`**: WC5's client error report, with `$ref`s to
  the identifiers contract for its timestamp and the observability contract
  for the request id.
- **`corpus.json`**: validity cases for both shapes, plus behavioural cases
  a live client and its server must satisfy. The intake cases are the
  unauthenticated POST, the 16 KiB bound, the closed-schema refusal, and
  HA7's `429` with `Retry-After`. WC8's cases are the prose swap, the
  exception swap, the unknown type, and what the API client module hands a
  caller.

WC9's cases are in [`contracts/records/corpus.json`](../contracts/records/),
beside the shape they read.

## Decisions

- **Keeping error codes off the screen entirely.** A screenshot is often all
  support receives, and the code names the failure exactly. A meaningful
  sentence serves the person; the reference beside it serves whoever helps
  them. Hiding it would cost the second for nothing the first needs.
- **Authenticating the error-report intake.** A session would stop a
  login-page crash from reporting. The route stays unauthenticated. The four
  guards bound it.
- **The unauthenticated SB5 floor of 60 requests per minute, as-is.** Sixty
  per minute is the same average as one per second. A crash loop spends the
  minute in one burst. One request per second is the burst this write needs.
- **A rate limit on the gateway for this path.** SB5 prefers the edge where
  the edge can. A path handed straight through carries no limit at the
  gateway. The route already lives in the process that answers it. A prefix
  limit on the gateway would also bind health probes.
- **A lint rule that bans string methods on an error.** It reads the source,
  which PC4 forbids. It misses a string that passed through a variable, and
  it stops display code that does no harm. WC8's swap reads what the client
  does.
- **A string match admitted until the service adds a code.** Such a match
  has no owner and no end. Nothing fails when the words change, so nothing
  prompts its removal. A type or a member is a small change to the service.
- **The missing value told by the refused save alone.** The person fills in the
  form and presses save. Only then does the form ask for more. The server
  knew when it answered the record.
- **A gate that reads the client's source.** It would test what the source
  looks like, which PC4 forbids. It would also break whenever the framework
  or the file layout changed. The built bundle is what the browser receives,
  the artifact WC2's proposed gate also reads.
