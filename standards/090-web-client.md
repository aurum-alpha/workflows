# The Web Client: What a Browser Holds, Fetches, Sends and Reports

## Why This Exists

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

## The Rules

### WC1. The Browser Holds No Tokens, and Is Not Part of the Authentication Exchange

Kind: **requirement**

A browser cannot keep a secret. The *bundle* is the set of files that a build
produces for the browser. Anyone who opens the developer tools can read
everything in it. Any script that runs in the page has the full authority of
the application. This includes a script that arrived through a compromised
dependency. Every part of this rule follows from the one fact that a browser
cannot keep a secret.

**The browser's only credential is a session cookie that JavaScript cannot
read**. JavaScript never holds an access token, a refresh token or an ID token.
The page never communicates directly with the identity provider, which is the
system that verifies who a person is. Authentication happens entirely in front
of the application. The browser's only part is to be redirected and to come
back with a cookie.

This has three consequences, and they are the whole of this rule:

- **Nothing is stored in `localStorage`, `sessionStorage` or IndexedDB**. Any
  script in the same origin can read all three. An *origin* is the combination
  of a scheme, a host and a port. A cross-site scripting flaw lets an attacker
  run a script in the page. One such flaw in the page, or in anything that the
  page imports, would therefore disclose a stored credential. A short expiry
  does not remove this risk, because an attacker uses a stolen token
  immediately.
- **No credential that authenticates to the identity provider is compiled into
  the bundle**. The bundle contains no client secret and no provider
  credential. It contains nothing that would let the page complete an
  authentication exchange on its own. WC2 already forbids environment values in
  the bundle, for a different reason. The reason here is security, and it is
  the stronger of the two.
- **On a `401`, the client navigates to the login path from its runtime
  configuration** (WC2), and it does nothing else. It never attempts a token
  exchange, never refreshes a token and never parses one. If a client needs to
  do any of these, somebody has given it a token, which is what this rule
  prevents.

**Everything else about authentication belongs to
[`060-auth.md`](060-auth.md)**. That standard states which component is the
identity provider's client, the attributes of the cookie, and how refresh and
revocation work. That standard also decides whether a backend-for-frontend
(BFF), a server component, owns the session and rotates the refresh tokens.
None of this is decided here, because each of those points applies equally to a
server-rendered application with no JavaScript. This document contains only
what is true *because* the client is a browser.

### WC2. Configuration Is Fetched at Load, Never Compiled Into the Bundle

Kind: **convention**

A value that is compiled into the bundle cannot change without a new build. A
bundle that contains the values of one environment therefore cannot serve
another environment.

**The build produces one artifact, and that artifact is the same for every
environment**. No API URL, no tenant, no provider hostname and no feature
toggle is compiled into it. The bundle that was tested in staging is the bundle
that reaches production, byte for byte.

When the page loads, the client fetches a small **bootstrap document** from the
origin that served the page. The schema
[`contracts/web-client/runtime-config.schema.json`](../contracts/web-client/runtime-config.schema.json)
defines the shape of that document. That origin renders the document from *its
own* environment.

**The delivery of the document is fixed, because every surface fetches it
before it can do anything else**. A *surface* is one website or web application
that people open in a browser. The document is served at `/config.json` on the
origin that served the bundle. It is served as `application/json` with
`Cache-Control: no-store`. The bundle waits for it before the first render.

The path is fixed so that every surface starts in the same way. A front door on
a static host, a product behind a proxy and an internal tool all fetch the same
path. The `no-store` directive lets a deployment change a value without a new
build and without clearing a cache. The origin decides how it renders the
document.

A process that serves the page inserts the values from its environment when a
request arrives. On a static host, the **deploy step writes the file into the
artifact directory** from the deployment's environment. The build never writes
to this file, so the artifact stays identical in every environment.

The document carries these fields, and no others:

| Field | What it is | Present for |
|---|---|---|
| `schema_version` | the version of the document's shape, `3` | every surface |
| `environment` | `development` · `test` · `staging` · `production` | every surface |
| `surface_class` | `front_door` · `product` · `internal`, which are the three classes of the [web estate standard](091-web-estate.md) WE1 | every surface |
| `api_origin` | the origin that the API client (WC3) calls: scheme, host and port | product and internal; absent on a front door |
| `login_path` · `logout_path` | the path where a top-level navigation begins a session, and the path that ends the session on the server | product and internal; absent on a front door |
| `global_flags` | the part of the evaluated flag set that is global and needs no known user ([`038-feature-flags.md`](038-feature-flags.md) FF7) | optional |
| `surface_settings` | single values that differ by surface and by environment, such as a booking link or a form endpoint. **The repository declares** their keys in a schema, and its CI validates the served document against that schema | optional |

Every field has a name that states what it contains. The document has no
wrapper object and no field that accepts arbitrary content. The one open map is
`surface_settings`, and it accepts only the keys that the repository declares.
If a map accepted undeclared keys, a secret could enter it and nobody would
notice.

**The client uses three kinds of information, and the bootstrap document is
only the second**. If they are combined, the result cannot be correct in every
topology. A *topology* is the arrangement of the hosts that serve the page and
the API.

| | Where it comes from | Changes when |
|---|---|---|
| **Build provenance** | compiled into the bundle by the bundler | the frontend is rebuilt |
| **Bootstrap** | the origin that served the bundle, from its environment | that host is deployed |
| **Application config** | `GET /api/config` from the backend | the backend is deployed or reconfigured |

The bootstrap document solves a problem of order that has no other solution:
**the client cannot ask the API where the API is**. The API origin cannot be
compiled into the bundle, because it is specific to an environment. This rule
exists to prevent exactly that. The API origin therefore has to arrive from the
host that served the page.

Everything else that the backend knows about itself belongs on `/api/config`,
and not in the bootstrap document. This includes the backend's own version. It
also includes whatever the frontend needs so that it can interact correctly
with *that* deployment.

In the default topology, one origin serves both the page and the API. One
endpoint can then return both the bootstrap document and the application
configuration. The two remain distinct. For that reason, a topology with
separate origins for the page and the API needs no special case.

**This is not a departure from [factor III](https://12factor.net/config)**.
Factor III requires configuration to be stored in the environment and not in
the code, and this rule complies with it. The configuration is in the
environment of the serving process, where every other standard keeps it. The
only difference is that the browser reads it from that process over HTTP. A
browser has no environment of its own to read.

A direct translation of factor III is to *put the configuration in the bundle
at build time*, and that translation breaks the factor. The configuration
becomes code, and each environment needs its own artifact. [Factor
V](https://12factor.net/build-release-run) separates the build stage from the
release stage, so that one build can be released to every environment. One
artifact for each environment breaks that separation.

**Build provenance is compiled into the bundle, and it is never fetched**.
*Build provenance* is the application version and the commit. These values
describe the *build* and not the environment, so compiling them into the bundle
breaks nothing. No server can supply them. When the page and the API have
separate origins, the backend does not know which frontend build a given
browser is running.

The bundler writes these values at build time. It uses `define` in Vite or its
equivalent in another bundler, or a Vite plugin that exports
`virtual:app-version-info`. The shared template is
[`tools/templates/client-build-version/`](../tools/templates/client-build-version/).

Show the version and the commit on an existing admin or settings screen. Add a
route only when no suitable screen exists. This is the browser's part of the
runtime provenance rule ([`030-service.md`](030-service.md) SC5). WC5 requires
the same values in error reports.

**Neither the bootstrap document nor the application configuration contains a
secret**. Every visitor who loads the page receives both, and anonymous
visitors receive the bootstrap document. Both are therefore public by design. A
value that must not be public stays on the server. The browser can use the
effect of that value without ever seeing the value.

The `flags` member of the authenticated application configuration is the
evaluated flag set of [`038-feature-flags.md`](038-feature-flags.md) FF7. Its
shape is defined by `contracts/feature-flags/evaluated-set.schema.json`. The
browser renders from that set and evaluates no flag itself.

The `global_flags` member of the bootstrap document is the anonymous subset of
the same set. It contains only boolean flags with global scope that are
declared `served_to_client`. The bootstrap document is served before the
visitor is known. A value for a specific tenant or user therefore cannot exist
yet.

### WC3. One API Client Module, Generated, Owning the Boundary Rules

Kind: **convention**

The service interfaces standard places several obligations on every program
that calls an API. When forty places in a codebase call the API directly, any
one of them can omit an obligation.

Calls to a service that follows these standards therefore go through **one
client module**. Components do not each call `fetch`. The purpose of the rule
is more than a tidy codebase. Each of the following obligations needs exactly
one place that implements it:

- **Types are generated from the committed OpenAPI document**
  ([`050-http.md`](050-http.md) HA2), and are never written by hand. A type
  that a person maintains as a copy of an API gradually stops matching the API.
  Nothing reports the difference, because nothing compares the two.
- **Errors are parsed as problem+json** (HA3). The client branches on `type`,
  which is the contract. It shows `detail` to a person, as an explanation. It
  never branches on the wording of `detail`. WC8 states the whole rule.
- **Mutating requests carry an `Idempotency-Key`** (HA6). A *mutating* request
  is one that changes data. The client generates the key as a UUIDv4 with
  `crypto.randomUUID()` ([`020-identifiers.md`](020-identifiers.md) IP7), and
  it sends the key as HA6's quoted String. **It uses the same key again when it
  retries the request**. A new key on the retry defeats the whole mechanism,
  and a charge is then made twice.
- **Retries are bounded and jittered, and are only for requests that are safe
  to repeat** (HA7). *Jitter* is a random variation in the delay before each
  retry. A request is safe when its method is idempotent, or when it carries
  the key above. When the response has a `Retry-After`, the client obeys it
  instead of its own calculated delay.
- **Collections are read in the form that the endpoint serves** (HA4). When a
  collection uses a cursor, the client requests each next page with the
  returned `next_cursor`, until that value is null. Code that needs every row
  never steps through page numbers to get them.
- **The client sends the session cookie and attaches no `Authorization`
  header**. Under WC1, it has no token to put in that header. Requests
  therefore go to an origin to which the cookie is scoped. The client never
  needs to handle credentials across origins.

A repository can generate this module, write it by hand, or wrap a generated
core. It is not permitted to spread these six obligations across its
components.

A file download is a request to the service's own API by object id
([`026-blob-storage.md`](026-blob-storage.md) BS5). It goes through this
module, as every other request does. The client never holds a URL to an object
store.

### WC4. Presentation Is the Client's Job, and It Is Done With `Intl`

Kind: **convention**

The [identifiers standard](020-identifiers.md) states that the server sends
base representations. These are plain values in one standard form, such as a
UTC timestamp. The same standard makes presentation the job of the user
interface. This rule states how the user interface does that job.

**The viewer's locale and time zone come from the viewer**. A *locale* is a
language together with its regional formats. When the product has an explicit
user preference, that preference is used. Otherwise, the values that the
browser reports (`Intl.DateTimeFormat().resolvedOptions()`) are authoritative.

The server never infers either value from an IP address. An IP address suggests
where a person is, and not what the person prefers. The guess is wrong for
every traveller, for every VPN user, and for everyone whose language does not
match their country.

**Formatting uses the browser's own `Intl` API**. It does not use a formatting
library that puts its own copy of the locale data in the bundle. The browser's
data is maintained and complete, and the viewer already has it. A bundled copy
of CLDR, the public database of locale data, is a large download that becomes
outdated. It adds only a consistency that the browser's data already gives.

Three cases need particular care. Developers get the first two wrong for the
same reason: they assume that their own locale is the general case. They get
the third wrong when they show a person the wire form, which is the form that
the server sends.

- **Money is not divided by 100**. The server sends an amount in minor units,
  such as cents, together with a currency code (IP5). The number of decimal
  places, called the *exponent*, belongs to the currency. JPY has zero decimal
  places, and several currencies have three. `Intl.NumberFormat` with `style:
  "currency"` applies the correct number. A fixed number of two decimal places
  is a defect that does not appear until the product is sold abroad.
- **An instant is not a date**. The server sends an instant in UTC. The
  calendar day on which that instant falls depends on the viewer's time zone.
  When a client shows a timestamp as a date without converting it first, the
  date is wrong by one day for some users. The proportion of users is
  predictable, and the error occurs every day.
- **A duration is shown as words and units, never in the ISO form**. The server
  sends an ISO 8601 duration (IP6). A person reads it in words, which
  `Intl.DurationFormat` produces where the browser has it. A person enters it
  as a whole number and a unit, in the design system's duration field. That
  field offers only the units that the product intends, and it converts the
  entry to the wire form. When those units cannot express a stored value, the
  field shows it as custom and leaves it unchanged until the person replaces
  it.

**The server never sends a pre-formatted string, and a client never asks for
one**. Such a string would put one viewer's locale into a shared response.
Every other consumer would have to parse the string before it could show the
value correctly.

### WC5. The Browser Does Not Originate the Server's Trace, and Reports Errors With the Request Id

Kind: **convention**

When something fails in a browser, an engineer has to find the server's record
of the same request. Services do this with a *trace*, which links the work that
every service did for one request. The `traceparent` header carries the
identity of the trace from one service to the next.

A browser is not a service. The propagation rule of the observability standard
([`040-observability.md`](040-observability.md) OC1) already covers this case,
although it does not name it. When an inbound request has no valid
`traceparent`, the service that receives it starts a new trace at its edge.
That default is correct for a browser. The trace begins at the edge, and not in
the page.

**The client identifies a failed request by the request id that the server
returns**. Every error response is already required to contain it (HA3
`request_id`), and an error is the moment when somebody needs it. Capturing the
id costs the client nothing. An engineer cannot search the logs with a
screenshot. When a support report quotes a request id, the engineer can search
the logs for that request.

A **client error report** has the shape that
[`contracts/web-client/error-report.schema.json`](../contracts/web-client/error-report.schema.json)
defines. The rules for its content follow the same reasoning that the service
standard applies to log lines:

- **It states a specific reason**. The reason names the operation, the endpoint
  and the request id. A report that says only that an error occurred names a
  class of problem and says nothing about this occurrence. That is the failure
  that [`030-service.md`](030-service.md) SC2 describes, repeated in the
  browser.
- **It carries the application version and commit** from WC2. Nobody can
  interpret a stack trace without knowing which source code produced it.
  Browsers also keep old bundles for longer than servers keep old builds.
- **It never carries the session cookie, an access token, or personal data**.
  An error reporter sends data to a third party. The report is also written in
  the one context that holds everything that the user typed.

**The address that receives a report is fixed.** The client posts the report to
`POST /api/client-errors` on the origin that served the bundle. This route is
called the *intake*. The path is fixed so that a login page and a signed-in
product post to the same place. The route requires no credential, because a
crash on the login page happens when no session exists. The report must still
arrive.

**The process that answers the route applies four guards.** A gateway that only
forwards the path applies none of them. SB5 places a rate limit at the edge
when the edge can apply it, and in the server otherwise. For this path, the
server applies the limit.

- **One request per second for each client address.** SB5 sets a default limit
  of 60 requests per minute for unauthenticated routes. This route keeps the
  same average, but it permits a burst of only one request. In a *crash loop*,
  a page fails again and again. Without this limit, the loop would use the
  whole minute's allowance in one burst.
- **The body is at most 16 KiB.** SB6 sets a default limit of 1 MiB for a JSON
  body. An error report is a short document. On a route that accepts writes
  without authentication, a body of 1 MiB is the attack that this limit stops.
- **A body that does not have the WC5 shape is refused.** The schema is closed,
  which means that it accepts no unknown field. An unknown field is the kind of
  leak that WC5 exists to stop. A report that does not validate is not stored.
  A report is telemetry, and it is never an audit event
  ([`080-audit.md`](080-audit.md) AE9).
- **A refusal because of a limit is HA7's `429` with `Retry-After`.** The body
  has the RFC 9457 error format of 050 HA3.

A repository chooses whether its client sends telemetry beyond error reports,
and states the choice in its **Conventions**. Some repositories run full
browser RUM (*real user monitoring*), which measures the page in each visitor's
browser. When such a repository wants one trace across the page and the
backend, its client is permitted to send `traceparent`.

The server then continues that trace **as telemetry only**. Nothing that is
derived from a trace supplied by a browser is ever a trusted input. The
observability standard gives the same reason for `tenant_id`: the value arrives
from a caller who can put anything in it.

### WC6. A Person Sees Words, Never an Identifier, and Finds Themselves in One Menu

Kind: **convention**

**No raw identifier appears in the interface**. Role names, permissions,
scopes, enum values and database ids are the vocabulary of the system, and not
of the reader. The interface shows a label in words instead. The label of a
role is in Title Case. For example, the interface shows "Platform Admin", and
never `platform_admin`.

**An error is explained in words, with its code beside them.** The message
states what went wrong and what to do next. The error's code and the request id
can follow the message, set apart as a reference for support. The code is the
slug of the problem `type`, which is the last segment of that URI
([`050-http.md`](050-http.md) HA9).

For example, "This request is already closed, so it cannot be changed.
Reference: `invalid-state`" complies with this rule. A code in place of the
sentence is forbidden. A code beside the sentence is not.

**The signed-in user is shown as a person.** The header or the account menu
shows `user.name`, or `user.email` when the name is absent. When it shows a
role, the role is beside the person and never alone. An example is "Maria Lopez
· Platform Admin".

**One account menu contains the person and the sign-out action.** The control
in the header that opens the menu shows who is signed in. It shows the person's
name, and an avatar or initials. The open menu shows the person and their role,
then a link to the profile page where the product has one, and sign-out last.
Sign-out is never a separate link in the header. Each product builds the menu
from its own components, so that the menu matches the rest of that product.

One shared client package contains the only implementation of these labels:
`personName`, `roleLabel` and `identityLabel`. When a product defines its own
role labels, it passes them to the package. Otherwise, the default in the
package converts an identifier to words in Title Case. A product does not write
a second implementation.

**The product supplies the name of the place that a grant applies to**. A
*grant* gives a person a role in one place, such as one tenant. The grants view
lists a person's grants, and each one carries a `scope_name` where the product
supplies it (060 AU8).

The package's label for a grant uses that name first. When no name exists, it
uses the product's own label for the scope. When that is also absent, it uses
the scope type in Title Case. A scope is written as a type, a colon and an id,
and the id after the colon is never shown.

### WC7. Every Colour the Client Draws Comes From Its Design System's Tokens

Kind: **convention**

A client that follows the reader's light or dark preference stays legible only
if every colour follows that preference too.

**A client therefore takes its styles only from the tokens of its design
system**. Each colour that the client draws is a custom CSS property that the
design system defines. Such a property is called a *token*. A token belongs to
a role, which is the purpose of the colour, such as the surface of a page. The
design system gives each role a value for every theme.

**Three mistakes break this, and nothing reports them.** An undefined custom
property resolves to nothing, or to its fallback. A fallback such as
`var(--surface, #fff)` hides that mistake, and it fixes the colour of one theme
for all of them. A literal colour in hex, `rgb()` or `hsl()` ignores the theme
entirely. None of the three makes a build fail, and a review in light mode does
not find them.

**A client therefore contains none of the three.** When the design system lacks
a role, the role is added there first. Artwork that keeps one appearance in
every theme, such as a logo, keeps its own colours. The client names those
files as theme-constant.

**The check reads what the browser receives**. Every `var()` in the built
bundle resolves to a property that the bundle declares, and none has a
fallback. A literal colour appears only as the value of a custom property,
where the design system defines its tokens. This applies whichever framework
built the bundle.

### WC8. The Client Reads an Error's Code, Never Its Words

Kind: **requirement**

**Client code never parses an error string.** It does not compare, search,
match or split one, and it takes no value out of one. The rule covers every
string that says why something failed:

- `title`, `detail` and `errors[].message` in a problem document
  ([`050-http.md`](050-http.md) HA9);
- the `message` of a JavaScript exception, which includes a rejected `fetch`.

RFC 9457 section 3.1.4 says that a consumer does not parse `detail`. This rule
applies the same restriction to every string in the list.

**The words change, and nothing fails when they do**. A service rewords its
prose, translates it and redacts it, and each of these changes is correct.
Browser engines describe the same network failure in three different ways. A
client that matched the old words then takes the wrong branch. Its own tests
still pass, because their test data contains the old words too.

**The client reads the values that do not change.**

| To learn | The client reads |
|---|---|
| which failure this is | the problem `type` |
| which input was refused, and which constraint refused it | `errors[].field` and `errors[].rule` |
| a value that the client needs to handle the failure | a member that the type carries |
| what to do with a type that the client does not know | `status` |
| how a request failed before any answer arrived | the exception's `name` |

**The API client module gives the code to its caller.** The module of WC3 turns
every failure into one typed value. That value contains the status, the type,
the field errors, the carried members, the request id and the prose to show.
The module never reduces a failure to a string. If the module throws `detail`
alone, the code is lost. Every caller after it can then read only words.

**The client takes its codes from the service's declaration.** HA9 requires
each service to declare its problem types. The client's set of codes comes from
that file, and from the problem type register, which lists the types that the
standards pin. The client's API types come from the OpenAPI document in the
same way (WC3). A code that a person types by hand is a copy, and the copy can
stop matching the original.

**A type that the client does not know is handled by its status**. A service
adds types, and a client that was released before them then receives them. The
client handles such a failure by `status`. It shows `detail` with the code and
the request id (WC6), and it continues to run. If a client stopped on an
unknown type, every new type would be a breaking change.

**The client shows the service's prose whole, or not at all**. For a type that
it knows, the client can show a sentence of its own. For any other type, it
shows `detail` as it arrived. It does not remove a prefix, cut a clause or
change a word. Each of those changes depends on how the sentence was built.

**A missing code is repaired in the service.** A client can need a distinction
or a value that no code carries. The repair is a type or a member in the
service (HA9), and the change to the client waits for it. The client does not
match a string in the meantime.

**When the page calls a third party directly, the client reads the codes that
the third party documents**. If the third party documents none, the call moves
behind the service. The service's adapter, which is the code that calls the
third party, then classifies the text once (HA9).

**The test is to replace the words.** Answer the same failure twice. The second
time, replace `title`, `detail`, every `errors[].message` and every exception
`message` with other text. The client takes the same branch, marks the same
fields and sends the same next request. Only the text that it shows differs.

### WC9. The Client Says What a Record Lacks When Its Form Opens

Kind: **convention**

A saved record can lack a value that the product now requires. The person
learns this when the form opens. The refusal of a save is only the fallback,
and it is never how the person first learns that a value is missing.

**The client reads the list of missing values from the record.** The list is
`_meta.missing` ([`050-http.md`](050-http.md) HA10). The client does not derive
it from empty values, because an optional field is empty too. The client keeps
no list of its own, and it does not send a trial save to discover one.

**The form names each missing value before the person edits**. It does so in
one place at the start of the form, and again at each field. It uses the
field's label, and never the field's key (WC6). A field that has not yet been
refused is not shown as an error.

**The form names the action that needs the value.** That action is the save.
When a record is saved in parts, the action is the sending of the whole record
(HA10).

**The form stops naming a value when the person fills it in.** When no value is
missing, the form says nothing.

**Every form that saves the record does this.** Each of these forms has every
field that the list can name. If a form lacks one, the person has to go
elsewhere to finish a save that they started here.

**A field that the client does not know means that the client is out of date**.
The server asks for a value that this copy of the page cannot show. The form
tells the person to reload the page.

**A form for a new record names nothing.** Nothing has changed for that person,
and the form's own marks for required fields are enough.

**A part that nobody has filled in yet also names nothing.** This applies while
the record has never been sent. The person has not reached that part yet, so it
is new to them.

The product's design system decides how the message looks and reads. The server
still refuses an incomplete save, and WC8 states how the client reads that
refusal.

### WC10. A Release Tells the People Who Use the Product What Changed

Kind: **convention**

A person who uses the product sees that something changed, and has no place to
learn what. A technical changelog does not help. It names routes, migrations
and internal steps, which are the vocabulary of the system (WC6).

**The repository keeps `WHATS_NEW.md` at its root.** The release pull request
adds the entry for the release, at the top of the file. Each entry is a heading
with the version and the date, and a flat list of short bullets:

```md
## 1.4.0 (2026-12-23)

- Likely fake profiles are marked, and you can filter for them.
```

**A bullet says what a person can now do or see.** It is one or two plain
sentences. It names no route, migration, setting key, internal step or issue.
A change that nobody would notice has no bullet. When a release contains only
such changes, its entry is the line `No visible changes.`

**The client shows the last few releases.** The build compiles the file into
the bundle, so the text always describes the build that is running. Like build
provenance, it is a fact about the build and not configuration (WC2). The page
sends no request for it.

**The account menu opens the list** (WC6). A mark on the menu shows that a
release has not been read, and opening the list removes the mark. A person's
first visit has no mark, because nothing changed for them. A release with no
visible changes has no mark and is not listed.

The browser can keep the version that was last read. That value is a display
preference. It is not a credential and it identifies nobody, so WC1's reason
against browser storage does not apply to it.

The design system's package contains the implementation: `parseReleaseNotes`,
`useWhatsNew` and `WhatsNew`. A product with a different design system draws
its own list from the same file.

## The Artifacts

PC3 requires the contract to be stated in files. These are under
[`contracts/web-client/`](../contracts/web-client/):

- **`runtime-config.schema.json`**: WC2's bootstrap document at schema version
  3. It contains the surface class, the environment, and the fields that only a
  product or internal surface carries.
- **`error-report.schema.json`**: WC5's client error report. Its `$ref`s take
  the timestamp from the identifiers contract and the request id from the
  observability contract.
- **`corpus.json`**: the conformance test cases. Some are validity cases for
  both shapes. The others are behavioural cases that a running client and its
  server must satisfy.

The behavioural cases for the intake are the unauthenticated POST, the 16 KiB
limit, the refusal under the closed schema, and HA7's `429` with `Retry-After`.
The cases for WC8 are the replaced prose, the replaced exception message, the
unknown type, and what the API client module gives to a caller.

The cases for WC9 are in
[`contracts/records/corpus.json`](../contracts/records/), beside the shape that
they read.

## Decisions

Each entry names an alternative that was rejected, and states the reason.

- **Showing the technical changelog in the product.** Its reader maintains the
  system. Rewriting it for the people who use the product would take away what
  the maintainer needs, so each reader has a file.
- **Writing the release notes from commit messages.** A commit says what
  changed in the code. Often, several commits make one change that a person
  sees, and most make none.
- **Serving the release notes from a route.** A page that is open during a
  deployment would describe a build that it is not running.

- **Keeping error codes off the screen entirely.** Often, a screenshot is all
  that support receives, and the code names the failure exactly. A meaningful
  sentence helps the person, and the reference beside it helps whoever supports
  them. Hiding the code would harm support, and the person would gain nothing
  that they need.
- **Authenticating the error-report intake.** If the route required a session,
  a crash on the login page could not be reported. The route stays
  unauthenticated, and the four guards limit it.
- **Using SB5's unauthenticated limit of 60 requests per minute unchanged.**
  Sixty requests per minute is the same average as one per second. However, a
  crash loop uses the whole minute's allowance in one burst. A limit of one
  request per second gives the burst that this route needs.
- **A rate limit on the gateway for this path.** SB5 prefers the edge where the
  edge can apply the limit. When the gateway only forwards a path, it applies
  no limit there. The route is already part of the process that answers it, so
  the limit can be there too. A limit on a path prefix at the gateway would
  also apply to health probes.
- **A lint rule that bans string methods on an error.** Such a rule reads the
  source code, which PC4 forbids. It misses a string that passed through a
  variable, and it stops display code that does no harm. WC8's test reads what
  the client does.
- **A string match that is permitted until the service adds a code.** Such a
  match has no owner and no end date. Nothing fails when the words change, so
  nothing prompts anybody to remove the match. Adding a type or a member is a
  small change to the service.
- **Naming the missing value only when the save is refused.** The person fills
  in the form and saves it. Only then does the form ask for more. The server
  already knew about the missing value when it returned the record.
- **A gate that reads the client's source code.** It would test what the source
  looks like, which PC4 forbids. It would also break whenever the framework or
  the file layout changed. The built bundle is what the browser receives. WC2's
  proposed gate reads that same artifact.
