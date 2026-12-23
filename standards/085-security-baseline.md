# Security Baseline: Pinned Images, Scanned Dependencies, the Response Header Set, and Disclosure

## Why This Exists

Every service has security properties, whether or not anyone chose them. When
nobody chooses, the base image is the one that the first Dockerfile named, and
the response headers are the ones that the framework sends. These defaults
differ between repositories, and nobody notices the difference until it causes
an incident.

This standard states each property once, in a place where a conformance checker
can verify it. That place is a line in a Dockerfile, a response header, a file
at a fixed path, or an artifact attached to a release.

## The Rules

### SB1. Base Images Are Pinned by Digest, and the Checker Reads `FROM`

Kind: **requirement**

A *base image* is the image on which a Dockerfile builds. When a Dockerfile
names it by a tag only, its contents can change without any change in the
repository.

**Every `FROM` line names its image by digest and states its version beside
it.** A *digest* is a hash of the image's contents. It therefore always
identifies the same bytes. In the canonical form, the version is the tag inside
the reference:

```dockerfile
FROM node:22.6.0-bookworm-slim@sha256:3f8d…64 hex…9a2b
```

The container runtime resolves the digest and ignores the tag. The digest is
therefore the pin. The tag is only a statement of the version, for people and
for tools that read it.

A second form is permitted: a digest alone with the version in a comment, `FROM
node@sha256:… # 22.6.0`. The first form is canonical because an update tool
changes the tag and the digest in one edit. A comment is a second place, and it
can stop matching the digest.

A digest with neither a tag nor a comment is a finding. The pin is correct, but
nobody can read which version it is. Nobody can then review the change that
updates it.

The reason for this rule is the one that [`010-ci.md`](010-ci.md) gives for
pinning actions. Here it applies to the artifact that runs. The bytes behind a
tag change when the publisher rebuilds the image, when a registry is
compromised, or when a maintainer moves the tag. Nothing in the repository
changes when that happens. With an unpinned base image, a third party decides
the contents of the release at build time. That breaks the Build Once principle
of 010 one layer below the application.

The grammar of the rule exempts three forms, so that the checker reports no
false positives:

- `FROM scratch`, which is the empty image and has no digest.
- `FROM <stage>`, when an earlier `AS <stage>` in the same file declared that
  stage.
- The `--platform=` flag.

The checker refuses `FROM ${BASE}`, and any other reference that it cannot read
without evaluating the build.

The rule applies to every `FROM` line in every Dockerfile. This includes build
stages, because a build stage decides what the runtime stage copies. It applies
to every image that the build run produces. The migrate and worker images under
[`035-workers.md`](035-workers.md) WK2 are included, as well as the server
image.

An update tool that is configured for container images changes the pins. It is
the same class of tool that 010 requires for actions. A patch from the
publisher then arrives as a pull request that changes the digest and the tag
together, and a person can review it.

### SB2. Every Repository Scans Its Dependencies and Its Images, and an Acceptance Expires

Kind: **requirement**

A product includes much software that its team did not write. An *advisory* is
a published report of a vulnerability in such software. A repository learns
that an advisory affects it only when it scans.

**A repository runs three scans. Each one is a shared CI job, and each one
fails when it cannot run.**

| Scan | Reads | Catches | Job |
|---|---|---|---|
| Lockfile | Every lockfile, in every ecosystem that the repository has. | Known advisories in the declared dependencies, including the dependencies of those dependencies. | `job-osv-scan` ([`010-ci.md`](010-ci.md)) |
| Reachability | The call graphs of Go code. | Advisories in code that the binary can reach. | `job-go-govulncheck`, for Go only |
| Image | The OCI manifest that `job-image-build` pushed by digest. | Operating-system packages and bundled runtimes in the base image, which no lockfile lists. | `job-image-scan` (proposed), between build and start |

The image scan exists because the lockfile scan cannot read the base image. An
application whose own dependencies are all patched is still a vulnerable
service on an unpatched `libssl`. Only a scanner that reads the image's layers
finds this.

The image scan runs on the digest that the build pushed. `job-image-starts`
starts that same manifest, and `job-image-publish` promotes it. The image that
is scanned is therefore the image that is released.

**A scan that cannot run is a failure, and not a skip.** Examples are a missing
lockfile, a crashed scanner and a refused pull. In each case, the scan did not
happen. No configuration is permitted to report *could not look* as *nothing to
find*.

**Accepting a finding is a declaration that expires.** Standard 010 permits two
methods of accepting findings. One is a list of advisory ids, and the other is
a rollout stage that the repository can justify. This rule applies to the
entries in the id list. Each entry is validated against
[`acceptance.schema.json`](../contracts/security-baseline/acceptance.schema.json):

| Field | Required | What it decides |
|---|---|---|
| `id` | yes | The OSV identifier of the advisory. It is never a package name or a pattern. |
| `reason` | yes | Why this advisory does not apply here, or why it is tolerated here. Examples are that the defect is unreachable, that the function is not called, or that no fix is released. |
| `expires` | yes | A calendar date. After it, the entry is a finding again. **No acceptance is permanent.** |
| `accepted_on` | recommended | The date of the decision. With it, the checker limits the time between the decision and the expiry. |
| `retire_when` | recommended | The condition that removes the entry before it expires. Examples are a release by the publisher, or the removal of the dependency. |

**An acceptance lasts at most ninety days.** To accept a finding for longer is
to decide to stop looking at it. That decision is made through a rollout stage,
as 010 describes. It is not made through a date that is so distant that
everybody forgets it.

A list without dates, which somebody reviews on a schedule, is refused. When
that review is skipped, nothing fails. A date fails without anybody's action.
An entry that is past its `expires` date is a finding, whether or not the
scanner still reports the advisory.

The entry is stored in the scanner's own file. That is `osv-scanner.toml` from
010, or the equivalent file of the image scanner. A checker validates the
entries of each file against the schema.

**A new finding blocks the change from the first day. An existing finding has a
stage with a deadline.** Every scan uses the separation that 010 defines with
`fail_on_new` and `fail_on_existing`.

### SB3. Every Response Carries the Header Set for Its Class, and the Start Check Asserts It

Kind: **requirement**

A browser applies many protections only when a response header requests them. A
service that does not send the header does not have the protection.

**Each response belongs to one of three classes, and each class has a fixed set
of headers:**

- A **document** is anything that a browser renders as a page. Examples are the
  web client's shell, a view rendered by the server, and an error page.
- An **API** response is a representation that a program reads. Examples are
  JSON, problem+json and an event stream.
- An **asset** is a static file that the document loads. Examples are a bundle
  file with a hash in its name, and a font.

The set is stored as data in
[`response-headers.json`](../contracts/security-baseline/response-headers.json).
Its values are the consensus on browser security in two sources. They are the
[OWASP Secure Headers Project](https://owasp.org/www-project-secure-headers/)
and the MDN reference for each header.

| Header | Document | API | Asset | Why |
|---|---|---|---|---|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | same | same | A browser that has received this header never again sends its first request without encryption. `includeSubDomains` is required because a cookie set on the apex domain is sent to every subdomain. One unprotected subdomain then exposes that cookie. `preload` is added when the owner of the registrable domain submits the domain to the browsers' preload list. That decision is made for each domain, and it is effectively irreversible. Only the domain's owner makes it. `preload` is never sent on a domain that has not been submitted. One year is the minimum of the preload list and of this rule. |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'nonce-<nonce>' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'` | `default-src 'none'; frame-ancestors 'none'; sandbox` | — | The document policy is the strict CSP. A script runs only when it has the nonce of this response. `'strict-dynamic'` extends that trust to the scripts that it loads. An injected `<script>` therefore never runs. `'unsafe-inline'` and `'unsafe-eval'` never appear in `script-src`. A list of permitted hosts or schemes never appears there either, because every such list for a CDN has been bypassed through something that the CDN hosts. The API policy exists because a browser that opens a JSON URL renders it. The policy permits nothing to load and nothing to frame the response, and `sandbox` disables it. Three extensions are ordinary: `connect-src` to the API origin under topology B of 060 AU7 (the API on its own subdomain), `img-src` to `data:`, and `style-src` to a nonce. `'unsafe-inline'` in `style-src` is permitted with a **Conventions** entry that names the framework that needs it. `frame-ancestors` is extended only by naming the origins that are permitted to frame the page. |
| `X-Content-Type-Options` | `nosniff` | `nosniff` | `nosniff` | Without it, a browser can guess the type of a response from its content. A user's upload that is served as text can then run as a script. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | `no-referrer` | — | The URL of a document can contain an id. A navigation to another origin therefore sends the origin only. Nobody needs an API URL as a referrer. |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` at minimum | — | — | Features that the product does not use are denied to every frame, including the product's own. A compromised dependency then cannot use them. A product that uses a feature names it as `(self)`, with a **Conventions** entry. |
| `Cross-Origin-Opener-Policy` | `same-origin` | — | — | A page from another origin that opened this document would otherwise hold a reference to its window. This header removes that reference, which closes one class of side channel. |
| `Cross-Origin-Resource-Policy` | `same-origin` | `same-origin`, or `same-site` under topology B | `same-origin` or `same-site` | Only the origin or the site that owns a response is permitted to embed it. |
| `Cache-Control` | `no-store` | `no-store` unless the OpenAPI document declares the endpoint public and cacheable | `public, max-age=31536000, immutable` | A document with a nonce cannot be cached. A cached copy contains a nonce that the policy of the next response does not accept. An authenticated API response is one person's data, and it never enters a shared cache. An asset can be cached permanently only because its name contains the hash of its content. An asset without a hashed name gets `no-cache`. 030 SC1 already requires `no-store` on the health endpoints. |

**The header set does not include these headers, or restricts them:**

- `X-Frame-Options` is superseded by `frame-ancestors`, and it never replaces
  it. `DENY` beside `frame-ancestors 'none'` is harmless duplication. A
  response that has `X-Frame-Options` and no `frame-ancestors` relies on the
  header that browsers consult second.
- `X-XSS-Protection` is never sent. Every browser has removed the feature that
  it controlled, and its value `1; mode=block` caused information leaks of its
  own.
- `X-Powered-By` is never sent.
- `Server` contains a product name and never a version, when the edge requires
  the header. The *edge* is the proxy or gateway that receives requests before
  the service does.
- `Cross-Origin-Embedder-Policy` is not required, because it breaks every embed
  from another origin. A product that needs it says so.

**The nonce is new for each response.** A *nonce* is a random value that is
used once. It has at least 128 bits from a cryptographic source, it is encoded
in base64, and it is never reused. Every `<script>` in the document has it.

For this reason, the web client's shell is rendered for each response. The
files of the bundle are static, and they load through that shell under
`'strict-dynamic'`. A `Content-Security-Policy-Report-Only` header does not
satisfy this rule.

**No fallback is sent for browsers that do not support `'strict-dynamic'`.**
The compatible form contains `'unsafe-inline'` and a scheme source. Modern
browsers ignore both, and old browsers obey them. The fallback would therefore
give a permission only to the browsers that are least able to protect
themselves.

**The start check asserts the set.** The *start check* is the shared CI job
`job-image-starts`, which starts the built image. It already requests `/readyz`
from the running image, and the same request asserts the set for the API class.
A service that serves documents gets one request to `/`, which asserts the set
for the document class.

The start check cannot see a header that the edge sets. A repository that
leaves any header to the edge therefore names that header in its
**Conventions**. A live check against the deployed environment then makes the
assertion instead. The cookie attributes and the CORS headers of 060 AU7 are
asserted under that rule.

### SB4. TLS on Every Hop That Leaves a Private Network, and the Hosting Platform Holds the Certificate

Kind: **requirement**

A connection without TLS can be read or changed by anybody who controls a
network between its two ends.

**Every connection that crosses a network boundary that the service does not
own uses TLS.** The rule applies to each part of a request's path:

- **Between the client and the edge:** always.
- **Between the edge and the server:** always, with one exception. The
  exception is a network segment that both share and that no other tenant of
  the infrastructure can reach. A repository that uses this exception records
  where it does so in its **Conventions**.
- **Between a process and a backing service:** always. A process reaches each
  backing service over a network.
  [`025-structured-data.md`](025-structured-data.md) SD9 already requires TLS
  for the database.

**TLS 1.2 is the minimum, and TLS 1.3 is preferred.** The protocols and the
ciphers are those of Mozilla's intermediate profile. The service uses the
version of the profile that is current when it is configured. The [Mozilla SSL
Configuration Generator](https://ssl-config.mozilla.org/) maintains that list
against the clients that are really in use. The rule therefore names the
profile, and not a list that would be out of date within a year. No service
offers TLS 1.0 or 1.1.

The rule names the intermediate profile, and not the modern one, for a reason.
The clients of a public edge include devices that the modern profile refuses. A
product can decide in its **Conventions** to refuse a user because of a cipher
suite. The default does not make that decision.

**Certificates come from the hosting platform, and are never in the image.**
SE1 of 032 defines *hosting platform*. It is the system that runs the service's
processes, together with the components that deliver configuration to them. The
edge terminates TLS with a certificate that the hosting platform issues and
renews. Its source can be an ACME client, a cloud certificate manager, or the
identity system of a service mesh.

A server that terminates TLS itself receives its certificate and its key as a
secret file when the process starts, under [`032-secrets.md`](032-secrets.md).
A private key in an image is a credential in a build artifact, which 010 and
the secrets standard forbid. The key also expires on a schedule that the image
cannot follow. A client certificate for mutual TLS is a credential, as the
Terms of 000 define it, and it is delivered in the same way.

### SB5. Unauthenticated and Authentication Routes Are Rate Limited, and the Refusal Is a `429` With `Retry-After`

Kind: **requirement**

Two things limit what a caller can do on an authenticated route. They are the
account behind the request and the check in [`070-rbac.md`](070-rbac.md).
Without this rule, nothing limits a caller on an unauthenticated route.

**Every route that is reachable without a session, and every route that
authenticates, is rate limited.** The edge applies the limit when it can.
Otherwise, the server applies it.

A limit is one of two kinds, and the kind decides whether the edge or the
server can apply it.

- **A network limit is keyed by the client address.** A separate count is kept
  for each address. The edge applies it when every request to the origin passes
  through the edge. Otherwise, the server applies it. One such case is a
  service with no edge, which is its own origin. Another is an origin that also
  answers on a path that avoids the edge. An example of such a path is the
  hosting platform's own hostname for the service.
- **An account limit is keyed by the identity of the caller.** That is the
  account identifier presented, the signed-in user, or the tenant. The server
  applies it. An edge cannot verify a token or read an identifier from a
  request body, and the server can.

| Route class | Kind | Keyed by | Default |
|---|---|---|---|
| Unauthenticated, any | network | client address | 60 requests per minute |
| `POST /api/client-errors` (090 WC5) | network | client address | 1 request per second |
| Authentication: login, credential reset, token and code endpoints | network, and account | client address, and separately the account identifier presented | 10 per minute per address; 5 per minute per identifier |
| `/healthz` and `/readyz` (030 SC1) | — | exempt on the probe listener; not published on the public origin | — |

`/healthz` and `/readyz` are process probes under
[`030-service.md`](030-service.md) SC1. The product's public origin does not
publish them. The exemption in the table is for the probe listener, which the
hosting platform's probe calls without a session.

The route that receives error reports, `POST /api/client-errors`, has its own
class in the table. Its limit is not a stricter value that a product sets in
its **Conventions**. The process that answers the route applies the limit. A
gateway that only forwards the path applies none.

The defaults are a floor. A product can set stricter limits in its
**Conventions**. It never sets a less strict limit without a reason stated
there.

*Credential stuffing* is an attack that tries stolen passwords on many
accounts. The limit for each identifier makes such an attack slow. The limit
for each address does not do this alone, because the attack comes from many
addresses.

Authentication under [`060-auth.md`](060-auth.md) AU1 is in a tier in front of
the application. The rule applies to whichever process serves the route.

**The refusal has the form that 050 HA7 defines.** It is `429` with
`Retry-After`, always both. Its body is in the RFC 9457 error format of 050
HA3. A status without a body, or an HTML page, does not follow the error
contract. A rate-limited route is the one on which a client most needs to
process the error automatically.

### SB6. Input Is Validated by Schema at the Boundary and Bounded in Size

Kind: **requirement**

A service receives input from clients that it does not control. Input that is
invalid or too large has to be refused before a handler uses it.

**A request body is validated against the OpenAPI document before a handler
runs.** A body that fails is refused in the RFC 9457 error format. The refusal
contains the `errors` array of 050 HA3, with one entry for each rejected field.

Rule 050 HA2 requires the OpenAPI document. This rule requires the running
service to enforce it. Without enforcement, the document describes only what
the service hopes to receive. Query and path parameters are validated in the
same way. A path parameter that contains an id is validated against the format
that [`020-identifiers.md`](020-identifiers.md) IP2 permits, before anything
looks it up.

**Unknown request fields are refused.** The client is generated from the same
document (090 WC3). A field that the server does not know is therefore a
spelling mistake or an attack. If the server silently accepted a request with a
misspelled field, it would do something other than what was requested.

The additive evolution under PC6 applies to what a server *sends*, and to what
a client tolerates. It does not permit a server to ignore what it receives. A
request whose `Content-Type` is not one that the endpoint declares is refused
with `415`.

**Size is limited at the edge and in the server.** These are the limits:

- A JSON body is limited to 1 MiB by default. An endpoint can raise that limit
  in the OpenAPI document, with a reason. Anything larger is a blob, under the
  upload contract of [`026-blob-storage.md`](026-blob-storage.md).
- The nesting of JSON is limited to 32 levels.
- The query string is limited to 8 KiB.

A request over any limit is refused with `413` or `414`, in the same error
format, before the body is parsed. The limits exist to protect the parser,
because the parser is what an attacker can reach.

An endpoint can lower the limit. For `POST /api/client-errors` it is 16 KiB
([`090-web-client.md`](090-web-client.md) WC5). An error report is a short
document. The lower limit stops an attack that sends 1 MiB bodies to a route
that writes data without authentication.

### SB7. `SECURITY.md` and `security.txt` State the Channel, the Commitment and the Scope

Kind: **convention**

A person who finds a vulnerability needs to know where to report it and what
happens next. This rule calls that person the *finder*.

**Every repository has a `SECURITY.md` at its root.** Every served origin also
answers `/.well-known/security.txt`, as RFC 9116 defines. A person reads the
markdown file. The finder's tool reads the text file, and the `Policy` field of
that file points to the published policy.

`SECURITY.md` must state the following. Its content is validated in structured
form against
[`security-md.schema.json`](../contracts/security-baseline/security-md.schema.json):

| Section | States |
|---|---|
| **Reporting** | The channel, which is an address, a form, or the private advisory mechanism of the platform that hosts the code. At least one channel exists, and somebody monitors it. The section also states what a report needs to contain. It states where an encryption key is, if one is offered. |
| **Response** | Two numbers. The first is the time to acknowledge a report, which is at most three business days. The second is the triage time, which is at most fourteen days. By then, the finder is told whether the report is accepted and how severe it is. A commitment without a number is not a commitment. |
| **Scope** | The systems and repositories that the policy covers. It also states what is excluded: third-party services, denial of service, and social engineering. |
| **Safe harbour** | A statement, in plain words, that good-faith research within the scope will not be pursued. A finder who fears legal action because of the report will not send it. |
| **Disclosure** | Whether the finder is permitted to publish, and when. It also states that the finder is credited for the report if they wish. |

`security.txt` contains `Contact`, `Expires`, `Policy` and
`Preferred-Languages`. It also contains `Canonical` when the origin is not the
home of the policy. `Expires` is at most one year in the future, and it is
renewed before it passes. An expired file tells a finder that the policy might
be abandoned.

When a repository changes owner, a `SECURITY.md` can still name a channel that
the new owner does not read. That is worse than no file, because it looks like
a channel that works. **The repository therefore keeps the file, and the
channel is changed to the new owner's.**

[`../AGENTS.md`](../AGENTS.md) states what replaces a link to this repository
in the same situation.

### SB8. Every Release Carries a CycloneDX SBOM per Image

Kind: **convention**

A *software bill of materials* (SBOM) is a list of the components that a piece
of software contains. When a new vulnerability is published, an SBOM answers
*which of the releases contain this component* in minutes, from a file.

**The build run generates a CycloneDX 1.6 JSON SBOM for every image that it
produces.** The release attaches each one. Two choices in this rule have a
reason:

- **The SBOM is generated from the built image, not the source tree.** An SBOM
  of the source omits the packages of the base image. Those packages are
  exactly what the image scan of SB2 finds.
- **It is generated in the build run.** The release publishes the artifacts of
  that run. [`010-ci.md`](010-ci.md) states that a release publishes what the
  main branch already gated, and builds nothing. The SBOM therefore has the
  same origin as the bytes that it describes.

The SBOM is attached as a release asset, under a fixed name for each image
(`<image>.cdx.json`). When the registry supports OCI referrers, it is also
pushed as a referrer of the image digest. A *referrer* is an artifact that the
registry stores with a link to an image.

An acceptance under SB2 is passed to the users of the release as a CycloneDX
VEX statement on the same advisory id. A VEX statement says whether a known
vulnerability affects a product.

The alternative format is SPDX, which is also a standard, published by ISO. Its
main focus is the origin of licences, and fewer tools support its security
profile.

### SB9. Least Privilege Is Already Stated, and the Process in the Image Runs Unprivileged

Kind: **requirement**

*Least privilege* means that a process has only the access that it needs. These
rules already state it:

- [`032-secrets.md`](032-secrets.md) and the Terms of 000.
- [`035-workers.md`](035-workers.md) WK8.
- [`025-structured-data.md`](025-structured-data.md) SD3, SD9 and SD13.
- [`080-audit.md`](080-audit.md) AE6.

None of them states one further property. **The process in the image does not
run as root.** A Dockerfile that produces a runnable image always sets `USER`
before its entrypoint. The value is an unprivileged user. The filesystem is
writable only where the process declares that it needs to write.

When an attacker escapes from the container of an unprivileged process, the
damage is limited. When the process runs as root, the attacker controls the
host. The checker that reads `FROM` reads `USER` at the same time.

### SB10. Security Events Are Audited and Notified Under the Standards That Own Them

Kind: **requirement**

Three other standards state what a service does when a security event happens.
This rule refers to them and adds nothing, so that each requirement is stated
in one place:

- **What the service must record:** the floor in [`080-audit.md`](080-audit.md)
  AE5. It lists the actions that must have an audit event.
- **What the service must tell the person whom the event affects:** the
  security floor of the [notifications standard](058-notifications.md). It
  lists the notifications that must always be sent.
- **How the service responds to a leaked secret:**
  [`032-secrets.md`](032-secrets.md). This includes the audit event that the
  response produces.

A change to one of these floors is made in the standard that owns it.

## The Artifacts

PC3 requires a contract to have files. These are under
[`contracts/security-baseline/`](../contracts/security-baseline/):

- **`base-image.schema.json`** contains the grammar of SB1 as `$defs`. It
  defines a digest, a pinned reference, and a pinned `FROM` line in both
  permitted forms.
- **`acceptance.schema.json`** contains the acceptance entry of SB2, and the
  file that holds a list of such entries.
- **`response-headers.json`** contains the header set of SB3 as data, for each
  class. It also names the forbidden headers and the superseded one.
- **`security-md.schema.json`** contains the required content of SB7 in
  structured form, and the fields of `security.txt`.
- **`corpus.json`** contains the conformance test cases, in four parts:
  `headers`, `from-lines`, `scan-acceptance` and `security-md`.
