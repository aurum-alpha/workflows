# Authentication: The Identity Tier, the Token, and the Session

## Why This Exists

Most products authenticate people, which means that they confirm who a person
is. Without a standard, each product chooses its own method. The usual choices
are a session library inside the application, a hosted provider built into the
code, or a custom token scheme. An error in authentication is a security
breach, and each additional implementation must be audited separately.

This standard rests on one principle: **the identity provider authenticates and
the application authorizes**. An *identity provider* is a separate service that
signs people in. The application then decides what each person is permitted to
do. The rules state what follows from that division.

## The Rules

### AU1. Authentication Is a Tier in Front of the Application, Not a Library Inside It

Kind: **convention**

**A reverse proxy is the OpenID Connect relying party.** A *reverse proxy* is a
server that receives each request before the application does. A *relying
party* is the component that relies on the identity provider to sign a person
in. OpenID Connect (OIDC) is the protocol between the two.

The proxy runs the authorization code flow with PKCE, holds the tokens, owns
the session, and stands in front of the application. In this document, the
*identity tier* is this layer in front of the application. The application
server is never an identity provider and is never in the authentication chain.

This is the Backend-For-Frontend (BFF) pattern of [RFC 10017 / BCP
212](https://www.rfc-editor.org/rfc/rfc10017.html). The RFC defines three
patterns. It says that the BFF is **"strongly recommended for business
applications, sensitive applications, and applications that handle personal
data"**. A product that authenticates people handles personal data, so the
recommendation applies to it. This standard therefore adopts the pattern as the
profile that PC2 asks for, and not as a preference.

**The proxy is strongly preferred, and application code is not forbidden.** RFC
10017 does not require the BFF to be a proxy. A Node or Go process that does
the same work is a legitimate reading of the pattern.

This standard prefers the proxy for reasons that apply to every product:

- The backend stays smaller.
- Authentication is a tier that the application never links against.
- The whole capability arrives as configuration, and not as a runtime that the
  product's team must maintain. PC1 asks this of every choice that these
  standards make.

Established OIDC modules for the common reverse proxies satisfy this rule, and
the team writes no code of its own.
[`solutions/060-auth.md`](../solutions/060-auth.md) names those modules.

A BFF in application code is permitted when the repository states the reason in
the **Conventions** section of its `AGENTS.md`. AU7 states what that choice
costs.

#### The Application Does Talk to the Provider, on Two Planes, and One of Them Is Narrow

The statement that the application is *never in the authentication chain*
concerns the life cycle of tokens. The application performs no code exchange,
no refresh, no rotation, no revocation and no session management. The proxy
performs every one of those operations.

The application still contacts the provider for two purposes:

- **Control plane.** The application calls the provider directly to provision
  identities (AU4). An administrator triggers these calls. The application's
  own credential for the provider belongs to this plane.
- **Data plane.** The application fetches the provider's public keys, and makes
  no other call. The backend cannot verify a signature without the key that
  matches it. Key distribution is therefore the only contact that the data
  plane has. It is stated here so that it is not an undocumented exception to
  the rule above.

Three operational points follow from that one call:

- **The keys are cached.** A request then does not wait for the provider.
- **An unknown `kid` triggers one refresh, and refreshes are throttled.** The
  `kid` is the key identifier in the token's header. Without the limit, an
  attacker who chooses key identifiers also chooses how often the backend calls
  the provider.
- **An unreachable provider does not fail readiness.** The backend reports it
  as degraded. A cached key set continues to verify every token that it already
  covers.

### AU2. The Credential Is the Provider's Access Token, and the Backend Verifies It

Kind: **requirement**

An application receives identity in one way only. The relying party forwards
the identity provider's access token, in the form that [RFC
9068](https://www.rfc-editor.org/rfc/rfc9068.html) defines.

[RFC 10017 / BCP 212](https://www.rfc-editor.org/rfc/rfc10017.html) describes
this arrangement, and AU1 already adopts that document whole. In section 6.1,
the RFC gives the relying party's third responsibility. The relying party
forwards requests to a resource server, and it adds the correct access token to
them. A *resource server* is a server that accepts access tokens, which here is
the backend. The RFC names no other token on that connection.

**The token has the shape that RFC 9068 defines.** This standard adds nothing
to it. A *claim* is one named statement inside a token. This document defines
no set of claims, and no contract in this repository describes one. The RFC
states which claims a JWT access token carries and which claims are optional. A
provider emits the claims that it is built and configured to emit.

**The proxy does not mint a token of its own.** To *mint* a token is to create
and sign it. If the proxy signed a token in its own shape, that shape would be
an internal contract. PC2 permits an internal contract only where no published
standard is sufficient. Here, published standards cover both cases:

- [RFC 8707](https://www.rfc-editor.org/rfc/rfc8707.html) and [RFC 9700 / BCP
  240](https://www.rfc-editor.org/rfc/rfc9700.html) section 2.3 restrict the
  audience to the one backend. The *audience* is the service for which a token
  is intended.
- [RFC 8693](https://www.rfc-editor.org/rfc/rfc8693.html) covers the case where
  one token is exchanged for another. In that case the authorization server
  mints the new token, and the proxy does not.

**Plain injected headers are not permitted.** An injected header is one in
which the proxy states who the person is, without a signature. The backend then
has nothing to verify. Authentication would depend entirely on the assumption
that no request can reach the backend except through the proxy. A property of
the network layout would then support a guarantee about authentication, and no
document would record that dependency.

**A credential compiled into a frontend bundle is forbidden.** This excludes
every browser-based OIDC client that requires one. The bundle must contain no
client secret, no provider credential, and nothing else that lets a page
complete an exchange itself. Native and mobile clients are a separate case,
because they have no same-origin model to rely on. They are outside the scope
of this document.

**The backend verifies the token as RFC 9068 section 4 states.** The
verification uses the provider's JWKS. The JWKS is the provider's published set
of public keys. A token that is parsed but not verified has not been checked at
all. AU1 covers key rotation.

**The token arrives in the `Authorization: Bearer` header.** [RFC
6750](https://www.rfc-editor.org/rfc/rfc6750.html) defines that form. A
*verifier* is the code that checks the token. It reads that header and no
other.

Some relying parties put the token in another place. The product's own edge,
which is the proxy layer that its requests enter first, then moves the token
into `Authorization`. The repository states this in its **Conventions**. If a
verifier read a second header, that header would also have to be secured. A
token that arrives in a second header is therefore a missing token.

**The ID token is forwarded beside the access token, and is never a
credential.** It is sent in the header `X-Forwarded-Id-Token`. The relying
party holds both tokens for a session and forwards both. The two tokens have
different purposes:

- **The access token** is what a backend authenticates on.
- **The ID token** is the provider's statement about the authentication event,
  as OIDC defines it. A product reads it where it has a use for one, and
  declares that use in its **Conventions**.

Nothing in this standard reads the ID token. A backend refuses it as a bearer
token because of its `typ` header (RFC 9068 section 4). When a backend receives
no ID token, the request is still fully authenticated. When it receives no
access token, the request is not authenticated.

**A refusal carries one of eleven codes.** Every verifier uses the same names
for them. The codes are `no_token`, `malformed`, `algorithm`, `token_type`,
`missing_claim`, `issuer`, `signature`, `audience`, `expired`, `not_yet_valid`
and `jwks_unavailable`. Every one is a `401`.

The code is recorded in the log and in the audit event, and it never appears in
the response body. A caller who learns which check refused the token learns how
to pass that check. The vocabulary contract lists the codes with the spelling
for each programming language.

**A provider that issues only opaque access tokens is not permitted.** An
opaque token contains no information that the backend can read. The only way to
read one is to ask the provider on every request, through [RFC
7662](https://www.rfc-editor.org/rfc/rfc7662.html) introspection or OIDC
UserInfo. AU1 forbids that call on the data plane. The call would also make the
application unavailable whenever the provider is unavailable. Whether a
provider can issue a JWT access token is therefore a criterion for selecting
the provider, and not a detail of configuration.

#### Why the Backend's Job Is This Small

A session connects a credential to a known user and a known source. Making that
connection is authentication, and it belongs to the identity tier. The tier
also does the caching that saves a person from logging in on every request.

The application asks the token one question: who is authenticated. Where the
request came from also matters, and the proxy is responsible for it. The
application's own code is responsible for authorization, which
[`070-rbac.md`](070-rbac.md) covers.

#### What This Standard Reads, and What It Never Reads

The rules below name the claims that they depend on. The table describes those
rules, and it never redefines the token.

| Claim | Read by | For |
|---|---|---|
| `iss` and `sub` | AU3 | The key of the identity link. RFC 9068 requires both claims. |
| `sid` | AU8, conditionally | The login session, where a person can hold more than one grant in one tenant. |
| `email`, `email_verified`, `name` | AU3, AU4 | Display, and the condition of the provider-is-source mode. They are never keys. |

**Nothing in this standard reads how or when the person authenticated.** The
claims `auth_time`, `amr` and `acr` are therefore not read. They describe the
authentication, which belongs to the identity tier. OAuth and OIDC govern
session lifetime, session freshness and how a person proved who they are. This
document restates none of it.

`sid` is the only claim in that table that RFC 9068 does not require. AU8
permits any stable per-login identifier in its place.
[`solutions/060-auth.md`](../solutions/060-auth.md) contains the checklist for
a provider.

**Nothing reads `roles`, `groups`, `entitlements` or `scope`.** A provider
emits what it is configured to emit. The token is well formed when any of these
claims is present. If an application read one of them, its access control would
depend on the configuration of the provider. This standard exists to prevent
that failure. No schema can enforce the rule, because the claims are legal.

**One conflict between two conventions is stated here openly.** Registered JWT
claims keep their RFC spelling and their NumericDate encoding. The claims
concerned are `exp` and `iat`. NumericDate is a Unix-epoch timestamp.
[`020-identifiers.md`](020-identifiers.md) IP4 otherwise minimises Unix-epoch
timestamps, and this case is the exception. PC2 asks for a standard to be
adopted whole. Renaming half of a registered set of claims also breaks every
library that reads it.

### AU3. An Application Stores a Reference to the Subject, Never Adopts It as a Key

Kind: **requirement**

A person has four values that look like identifiers, and each one has a
different purpose. When a product uses one of them for the purpose of another,
a later migration can fail severely. In the token, `iss` names the issuer,
which is the provider. `sub` names the subject, which is the person at that
provider. The *master* of a field is the system that owns its value (AU10).

| Value | Its job | The rule |
|---|---|---|
| `(iss, sub)` | **The identity.** | This is the only value that is stored as the link, and it is read directly from the token. It is opaque. It is never displayed and never parsed. |
| The login email | The key that matches a person at provisioning, and the address for the invitation. | **It is never a foreign key.** It is unique and verified within the identity domain. The provider is its master (AU10). |
| The contact email | The address at which the product writes to a person. | The application is its master (AU10). It is permitted to differ from the login email. |
| Username | The provider's login name, where a domain uses one. | It never reaches the application as an identifier. |

**The application keeps its own user primary key.** Under IP1, an identifier
that another system created is not the application's own. Beside its own key,
the application keeps an identity-link record that holds `(iss, sub)`. The
external key is the **pair**, and never `sub` alone. OIDC guarantees that a
subject is unique and never reassigned only *within* one issuer.

A migration to another provider then has three steps:

1. Add a second link row for each user.
2. Switch to the new provider.
3. Delete the first link row.

The application's ids never change, and foreign keys never break. A user can
hold two identities while both providers are in use.

**An application that keyed its user table on the subject cannot do any of
this.** It has lost the ability to replace its provider. AU2 is arranged to
preserve that ability, and nothing reports the loss.

The rule has two consequences:

- **The provider enforces that each email is unique, and that it is verified.**
  Otherwise a second, unverified account with the same address can exist. The
  matching key then no longer identifies one person.
- **A person can change either email at no cost.** The subject does not change,
  the link remains valid, and no foreign key changes. This is the benefit of
  not using an email as a key. A change to the contact email is an ordinary
  write. A change to the login email goes through `changeLoginEmail` in AU4,
  because that email is a credential.

**Set the subject identifier type to `public`.** OIDC defines two types. Under
`pairwise`, the provider issues *a different subject to each client for the
same human*. Two applications then cannot tell that they are looking at the
same person. When a set of applications behind one provider has to recognise
the same person, it requires `public`. It is also a provider setting that
somebody can easily change without knowing what the change costs.

### AU4. Users Are Created in the Application, and the Application Creates the Identity

Kind: **trade-off**

In the classic enterprise arrangement, a directory is the source of users and
sends them to the applications. That direction is wrong for an application that
decides its own access. A user becomes valid in an application because an
administrator added them *there*. That is also where the roles are decided. The
provider does not know what a role means in any application, and therefore
cannot give one to a person.

```mermaid
sequenceDiagram
    actor Admin
    participant App as Application
    participant IdP as Identity provider
    Admin->>App: invite person@example.com, with roles
    App->>IdP: ensureIdentity(email)
    IdP-->>App: (issuer, subject)
    App->>IdP: grantAppAccess(subject)
    App->>App: store identity link + local roles
    App->>IdP: sendInvitation(subject, [verify_email, set_password])
```

The application receives the subject in the response to the creation request.
**The identity link therefore exists before the person has ever logged in.** No
list of users has to be reconciled later. No later step has to match people to
accounts, so no error can occur there.

#### The Five Operations

An *adapter* is the code that performs the operations below at one provider. It
implements them over SCIM, over the provider's admin API, or over anything else
with the same semantics. The rule applies to the interface, and not to the
transport (PC4).

SCIM alone would not be sufficient. Its user schema covers the account. It
covers none of the actions at first login, the invitation, or the access grant.

| Operation | Semantics |
|---|---|
| `ensureIdentity(person) → (identity, created)` | Idempotent. It creates the identity if it is absent, returns the existing identity if it is present, and states which one happened. **It never assumes ownership**: a second application that invites the same human reuses the account. |
| `grantAppAccess(identity)` | Sets the coarse access gate on this application's registration at the provider. |
| `revokeAppAccess(identity)` | Removes this application's grant and its local record. **It never disables the identity.** |
| `sendInvitation(identity, actions, delivery)` | Sets the required first-login actions at the provider: verify the email, set a password, enrol in multi-factor authentication (MFA). `delivery` names who sends the mail. |
| `changeLoginEmail(identity, email)` | Sets the login email as **unverified** and triggers the provider's verification. It is the only operation that a person triggers and an administrator does not. **It never sets `email_verified`** (AU10). |

**`identity` is the `(issuer, subject)` pair, never the subject alone.** AU3
states that rule, and a subject without its issuer cannot satisfy it. An
adapter must refuse a reference from a provider that it does not serve. A plain
string contains nothing that would let the adapter recognise such a reference.

**`ensureIdentity` states whether it created the account.** Without that
answer, the caller cannot comply with "never assumes ownership". Suppose that
the caller required `set_password` at first login on an account that already
exists. That would reset a credential that another application's user relies
on. An invitation is therefore sent only where `created` is true. The
conformance test cases measure this value as `identities_created`.

**`revokeAppAccess` is defined by the state that it must reach.** In that
state, this application's grant is not set at the provider. A revocation that
finds no grant has already reached that state. It reports success, never a
fault, and the removal continues to the local record. Otherwise a local user
stays linked to an identity that the provider no longer holds. The operation
exists to clear exactly that broken link.

The result still states that the provider held nothing. An operator can then
distinguish "removed" from "there was nothing there". Without that statement, a
revocation with a wrong realm or a wrong subject could appear to succeed. It
could "revoke" thousands of people and change nothing. A *realm* is one
separate set of accounts at a provider.

This definition also makes the removal idempotent. Every other step that a
retry repeats is already idempotent.

**The provider enforces, at login, the gate that `grantAppAccess` sets.** An
identity with no grant for this application is refused before any token is
issued. If nothing checks the grant, the gate is open, and the failure is
silent. Every identity then reaches the application, whether or not the
application admitted it. AU6 is the second gate, behind this one. It covers a
person whom the provider admits and the application does not know.

**The application sends the invitation by default.** It is permitted to leave
that to the provider. The application is the default sender because the message
names the application and carries its branding. Mail that the provider sends
usually cannot do that. Leaving it to the provider costs less and remains
permitted, and the repository states that choice in its **Conventions**.

Under either choice, the required actions are set at the provider. Nothing else
can require them of a person at login. `delivery` decides only who sends the
mail. The product therefore makes one decision, and not two decisions that can
disagree.

#### One Provider Account, Many Applications

**The identity belongs to the provider, and the profile does not** (AU10). The
provider holds the subject and the credentials. They are written when the
identity is created, and applications do not compete to change them afterwards.
An organisation disables an identity when a person leaves it. That action has
its own trigger, and no application administrator performs it.

From the application's side, the user is deleted. The application cannot know
whether that person still holds permissions in other applications. To know
that, it would have to read another application's authorization state. The
separation described here exists to prevent that dependency.

#### The Provider-Is-Source Mode

Everything above describes the default provisioning mode, in which an
administrator creates the user and the application creates the identity. A
second mode is named **provider-is-source**. A repository declares in its
**Conventions** which mode it uses. In the second mode, the provider owns the
life cycle of each user, and the application learns of a person at first
login.

Two situations lead to this mode:

- **A system provisions people into the provider.** The system is an HR system
  or an identity-governance system. A provider's own SCIM support exists for
  this purpose.
- **A person registers at the provider, with no directory behind it.** This
  happens in a self-service product. **It is the normal mode for a product sold
  to individuals.** No administrator exists who could add anyone. The person
  registers at the provider, and the application learns of them when they first
  arrive.

**Two conditions apply, and the mode needs both of them:**

- **The email is verified.** `email_verified` is true in the token of AU2. An
  unverified address is only a claim, and the mailbox can belong to somebody
  else.
- **The product declares the grant that a new person receives.** The grant is a
  role and a scope under [`070-rbac.md`](070-rbac.md) RB5. Without the
  declaration, an authenticated stranger becomes a user although nobody decided
  it.

**The control plane is not used in this mode.** The five operations above are
not called, because the application is not the source. The application writes
its own user record and its identity link at first login, and it changes
nothing at the provider.

**The directory is the master of the profile in this mode.** AU10's table of
default masters has a row for every field under this mode. Every field that the
directory carries is read-only in the application. A person changes such a
field in the place where their organisation administers it.

### AU5. Sessions End, and Revocation Does Not Wait for Them To

Kind: **requirement**

Every session ends, and revocation takes effect without waiting for that end.
These rules apply:

- **The idle timeout is eight hours, and the absolute maximum is seven days.**
  An idle timeout ends a session that nobody uses. Eight hours means that a
  person is not logged out at lunch during a working day. The absolute maximum
  is necessary because an idle timer alone never ends a session that somebody
  keeps active.
- **Refresh is invisible to the browser.** The proxy holds the refresh token
  and rotates it on each use. It renews the tokens that it forwards, and the
  session cookie does not change. When a refresh fails, the proxy drops the
  session, so the next request redirects to login.
- **Revocation uses OIDC Back-Channel Logout.** The provider posts a logout
  token to the proxy, and the proxy destroys the session. This published
  standard covers exactly this case. PC2 therefore says to adopt it and not to
  invent a polling scheme.
- **The short lifetime of the access token is the second safeguard.** The
  lifetime is five minutes (AU2). A disabled identity therefore stops working
  within one refresh cycle, even where back-channel logout is unsupported or
  broken. This limits the damage without depending on a mechanism that might
  not run.
- **Logout ends the relying party's session, not the provider's.** The proxy's
  cookie is this application's session (AU1, AU7), and destroying it is logout.
  The provider's session is the person's sign-in at the identity provider.
  Every application that uses that provider shares it.

  An end-session request asks the provider to end that shared session, which is
  the realm's single sign-on (SSO). It does not end the scope of one client
  only. If logout sent that request here, it would sign the person out of the
  other applications. Signing out of a site that uses Google does not sign a
  person out of Google, and the same applies here.
- **One logout can end the provider's session too.** A product that is the only
  application on its realm calls the end-session endpoint. So does a product
  that wants its logout to sign the person out everywhere. The request carries
  `id_token_hint`, so the provider does not show a confirmation page. The
  person still selects Log out only once. That product states this in its
  **Conventions**.
- **Logout cannot return to a path that requires a session.** This applies when
  the provider's session is left active. The next request would create a new
  proxy session from the provider session that is still active. The person
  would arrive back in the application without asking. A product that wants a
  page for a logged-out person serves it without the authentication hop. The
  Sign in control on that page starts `/oauth2/start`.

A repository that needs shorter limits sets them in its **Conventions** and
states the reason. A repository that needs longer limits does the same, and its
argument must be stronger.

### AU6. An Authenticated Subject the Application Does Not Know Is Refused, and Logged Out

Kind: **requirement**

An identity that is created at the provider grants nothing. A user exists in an
application only because an administrator added them there (AU4). An
authenticated subject that has no local user is therefore refused.

This rule belongs to AU4's default provisioning mode. Under provider-is-source,
the application writes the user at first login, so no unknown subject reaches
this refusal.

```mermaid
flowchart LR
    T["access token<br/>(iss, sub)"] --> L{"known<br/>subject?"}
    L -->|yes| R["the app's own RBAC decides"]
    L -->|no| X["403, then end the session"]
```

A `401` means *you are not authenticated*, and this person is authenticated. If
the application answered `401`, the provider would sign the person in again at
once and return them to the same refusal. This would repeat without end. The
correct answer is **`403`, and the session is terminated**.

#### The Boundary With Authorization

Everything after the *known subject* step belongs to the [RBAC
standard](070-rbac.md).

This standard does define **what the client is told**, because the
authentication session makes that answer possible. A client fetches its own
identity and permissions when it loads. The schema
[`contracts/auth/me.schema.json`](../contracts/auth/me.schema.json) defines the
shape of the document:

- `user`: the application's own public id (IP1), and OIDC's registered claim
  names for display. The values come from the application's own user record.
  That record is the authority for every field of which the application is the
  master. For the other fields, it is a cache of the provider's values (AU10).
- `user.editable_fields`: the fields that this person can change here. **The
  server sends this list because the master of a field can differ.** It is not
  compiled into the client. One provider brokers a social login for one tenant
  and holds local passwords for another. To *broker* a login is to pass it to
  another provider. The same client then has two answers for two tenants
  (AU10).

  A product with no editable profile omits the member. A product with one lists
  the fields of which it is the master. An empty list and an absent list state
  different things, as they do for `permissions`.
- `permissions`: a flat list that the interface can test against.
- `roles`: used to show a person which roles they have, and not used for
  branching in code.
- `entitlements`: what the session's tenant has bought, derived under the
  [billing standard](075-billing.md) BL4. It contains the plan, the
  capabilities, and the quotas, allowances and settings for each metric. It is
  present wherever a product sells plans. It is as advisory as `permissions`,
  for the same reason. The alternative was a second document for the client to
  fetch when it loads.
- `session`: the time at which the session expires, so that the client can warn
  the person before it does. It also states the tenant to which the session is
  bound (AU8).

**The client uses permissions and entitlements to decide what to render, never
to decide what is allowed.** The server enforces each one again. It does so on
every request. `check` under 070 enforces the permission, and the billing
standard's check beside it enforces the entitlement. A client that hides a
button has improved the experience. A server that trusts the client to have
hidden the button has a vulnerability.

No published standard covers this shape. Two were evaluated, as PC2 requires:

- **OIDC's UserInfo** returns identity claims only and carries nothing about
  authorization in the application. It also belongs to the provider, which the
  browser cannot reach.
- **SCIM's `/Me`** returns a directory resource, and it has the same gap.

The document is therefore a shared contract that this standard defines. The
identity fields inside it reuse OIDC's registered claim names, and do not
invent other spellings.

### AU7. The Topology Is One of Three, and Each States Its Cookie and CORS Posture

Kind: **trade-off**

The *topology* is the arrangement of the hosts that the browser contacts. It
decides how the session cookie is set, and whether cross-origin resource
sharing (CORS) applies. CORS is the set of browser rules for a request from one
origin to another. An *origin* is a scheme, a host and a port. The three
topologies are A, B1 and B2.

#### A · One Origin, Path-Based — the Default

Everything that the browser contacts shares one origin. The cookie carries the
`__Host-` prefix, and CORS never applies.

A deployment uses the production cookie by default.

| Setting | Value |
|---|---|
| `cookie_name` | `__Host-<repository>_session` |
| `cookie_secure` | `true` |
| `cookie_httponly` | `true` |
| `cookie_samesite` | `lax` |
| `cookie_path` | `/` |
| `cookie_domain` | absent |
| `cookie_expire` | `604800s` |
| `cookie_refresh` | `240s` |

Local development over HTTP is the one named exception. That profile omits
`__Host-` and `Secure`, and the cookie's name is `<repository>-session`. Every
other setting is the same.
[`016-local-development.md`](016-local-development.md) LD9 states that
exception.

```mermaid
flowchart LR
    B["Browser"] -->|"__Host- cookie"| E["app.example.com<br/>RP proxy"]
    E --> S["/ → bundle + bootstrap"]
    E --> A["/api → backends"]
    E --> O["/auth → OIDC endpoints"]
```

#### B · Split Across Subdomains — Permitted, and It Costs Three Things

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as example.com
    participant A as api.example.com
    B->>S: GET / — bundle
    B->>S: GET /bootstrap.json
    B->>A: OPTIONS /api/me — preflight, NO cookie
    A-->>B: Allow-Origin: https://example.com · Allow-Credentials: true
    B->>A: GET /api/me — credentials: include
    A-->>B: 200 · Expose-Headers: Retry-After
```

- **The cookie reaches more hosts.** It must carry `Domain=example.com` to
  reach the API host. The `__Host-` prefix is then unavailable, and `__Secure-`
  takes its place. Every subdomain can now send the cookie, so a security
  failure on one subdomain can affect more of the product.
- **The preflight request carries no credentials.** A *preflight* is the
  `OPTIONS` request that a browser sends first, to ask whether the real request
  is permitted. By specification, it arrives with no cookie. A proxy that
  requires a session on all methods rejects it. The browser then reports an
  unclear CORS error, and not a `401`.
- **Script can no longer read most response headers.** It reads only a small
  safelist, unless the server names others in `Access-Control-Expose-Headers`.
  **This breaks [`050-http.md`](050-http.md) HA7, and nothing reports it.** HA7
  states that `Retry-After` takes precedence over the client's own backoff. In
  this topology only, the client cannot see `Retry-After`, so that rule stops
  applying.

| Header | What it must say |
|---|---|
| `Access-Control-Allow-Origin` | The exact origin. **Never `*`**: that value is illegal together with credentials, and the browser rejects the response. |
| `Access-Control-Allow-Credentials` | `true`. With any other value, the cookie is not sent. |
| `Access-Control-Allow-Headers` | `Content-Type` and **`Idempotency-Key`**. If the second is omitted, HA6 breaks in this topology alone. |
| `Access-Control-Expose-Headers` | `Retry-After` and the request-id header. |
| `Access-Control-Max-Age` | A value must be set. Otherwise every request pays for a round trip that it did not need. |
| `Vary` | `Origin`, whenever the server echoes the allowed origin and does not use a fixed one. Without it, a shared cache serves one origin's response to another. |

**The split stays inside one registrable domain.** A *registrable domain* is
the domain name that an owner registers, such as `example.com`. `example.com`
and `api.example.com` are same-site, so `SameSite=Lax` still sends the cookie.

A split across *different* registrable domains makes the session cookie a
third-party cookie. Safari blocks those cookies completely, and Chrome's plans
for them have reversed more than once. A session credential must not depend on
browser behaviour that is so uncertain. That arrangement is therefore not
permitted.

#### Where the OAuth Client Sits, in Topology B

Topology B has two variants. They differ only in which component is the OAuth
client.

| | B1 · proxy | B2 · application code |
|---|---|---|
| The OAuth client is | the proxy at the edge | the API server |
| Tokens are held | in the proxy, never in application memory | in the application process |
| The API server receives | the provider's access token | its own session |
| The API server faces the internet | no | yes |
| Scaling to more replicas | is the proxy's concern | needs a shared session store or sticky sessions |
| An OIDC library as a runtime dependency | none | one, per language |
| **Adding a second backend** | **covered by the same proxy** | **implemented again, in the other language** |

The last row decides the choice where backends are written in more than one
language. Under B1, one proxy configuration covers a Go backend and a
TypeScript backend against one identity. Under B2, the same authentication
logic is written twice, with two libraries on two upgrade schedules. The second
copy can then start to behave differently, and nobody notices.

**B2 remains permitted**, when the repository states the reason in its
**Conventions**. It is simpler for a product with a single backend and for
local development. It is not the default, because its costs are paid
permanently and its saving is received once.

### AU8. A Session Is an Authentication Into Exactly One Tenant

Kind: **requirement**

Where a product has tenants, **a tenant is an authentication boundary, and a
role is an authorization boundary inside one**. Those two statements decide
everything below.

This document connects a session to a tenant. It does not decide how a provider
models tenants, for example as one realm for each customer or as one realm with
groups. The provider and the product's commercial architecture decide that.

A *grant* gives a subject a role at a scope, as [`070-rbac.md`](070-rbac.md)
RB5 defines. The *active grant* is the one grant in which a session currently
acts. The *binding* connects a session to that grant, and therefore to one
tenant.

- **The binding is the active grant's tenant.** A session acts in one grant,
  under [`070-rbac.md`](070-rbac.md) RB5, and that grant names a role and a
  tenant. The connection to a tenant therefore follows from the active grant,
  and it is not a second mechanism beside it. A session still authenticates
  into exactly one tenant.
- **The binding is stored for each login session, and never on the user
  record.** Two logins by one person are two sessions. Each session holds its
  own active grant. With a binding on the user record, a choice on one device
  would change the scope on another device.
- **A session identifier reaches the application where a person can hold more
  than one grant in one tenant.** It reaches the application only there. In
  that case alone, the request does not decide the scope. The host names the
  tenant (092 TH2), and the user is known. A person with two grants in that
  tenant still needs one of them to be chosen.
- **Where a person holds at most one grant for each tenant, no session
  identifier is needed.** The host and the user together decide the scope. The
  identifier is useful only when a choice exists. Activating a grant is an
  action on a session, so the application has to know which session is asking.
- **Any stable per-login identifier is sufficient, and this standard names
  none.** The provider's `sid` is one, where the provider emits it. The relying
  party's own session identifier is another, where the proxy forwards it. A
  product chooses one and states which in its **Conventions**. The identifier
  must be stable for one login and different for the next.
- **Whether the active grant can change inside a session is a product choice.**
  The repository declares it in its **Conventions**. Where a product permits
  the change, it binds that session's record to the new grant. It also writes
  an audit event that names the activated grant. Where a product does not
  permit it, the session's first choice remains, and acting in another grant
  requires a new login. In both cases the scope comes from the binding, and
  never from the request.
- **For an MCP connection, the address of the endpoint is the binding.** An
  agent has no login session in which to activate a grant. The path of the
  endpoint names the scope, under [`065-mcp.md`](065-mcp.md) MC9. The person
  chooses that address when they add the connector, and no call changes it.
- **This rule applies to every topology.** Under AU7's topology A, a product
  can serve every tenant from one host. It still binds each session to one
  tenant. A product can also give tenants their own hostnames, under the
  [tenant hostnames standard](092-tenant-hostnames.md). It makes the same
  binding with a host-only cookie. A session for one tenant's host is then
  never presented to another tenant's host.
- **The session cookie is host-only wherever hosts differ by tenant.**
  `Domain=` is never set on the cookie. The browser then limits it to the exact
  host that set it. The wider cookie of topology B is permitted for the `app.`
  and `api.` hosts of one product. It is not permitted across tenant hosts. If
  a cookie reached every tenant's host, one routing mistake would present a
  credential to the wrong tenant.
- **An identity in several tenants is not a session in several tenants.** More
  than one tenant's user table can contain the identity link of AU3. The
  session names one of those tenants. The person decides which one, by the
  grant that they activate. A value that the client sends on a request never
  decides it.
- **A subject with no user in the session's tenant is refused as AU6 states.**
  The answer is `403`, and the session ends. It makes no difference that the
  same identity has a user in another tenant.

**The session holds the binding because the caller must not choose it.** RB7
makes the scope an argument of `check`. RB10 states that this argument is read
from the authenticated session. If a header, a query parameter or a body field
named the tenant, the caller would have chosen the tenant. Activating a grant
is an action on the session. It is recorded in the session and audited, and a
request never carries a grant.

**Activating a grant names a role and a scope, and nothing else.** A body that
also names a subject or a session is refused. The refusal is a validation
failure. The extra member is never ignored, and the error names it. The subject
is always the authenticated principal, and the session is always the one that
asks.

A client that sends either member believes that it chooses one. If the server
ignored the member, the client would keep that belief until some code read the
member. The refusal has a cost. A member that is added later is not backward
compatible with an older server. For a request that binds a session's scope,
that cost is acceptable.

Where a hostname names the tenant, the [tenant hostnames
standard](092-tenant-hostnames.md) TH1 to TH5 continue to apply. The host
limits which grants are candidates for the session. The binding is still the
active grant.

Roles do not change. A person who holds three grants in one tenant acts in one
of them at a time. The grants belong to 070, and the session names the active
one.

#### Two Tenancies, and a Product Declares One

A repository names one of two tenancies in its **Conventions**, and no third
value exists. The *tenancy* states what the host of a request decides.

| Tenancy | What the host decides | Where a session's candidates come from |
|---|---|---|
| `single_host` | Nothing. One hostname serves every tenant. This value also covers a product with no tenants at all. | Every grant that the subject holds |
| `host_names_tenant` | The tenant, before login (092 TH2). | The grants that the host's tenant contains (092 TH1) |

`single_host` is also the declaration of a product with no tenants. A third
value for that case would give the same result as `single_host` in every
implementation. When no code reads a declared value, that value can differ from
what the product believes it set.

#### A Product With No Tenants

A product that is sold to individuals has accounts and no tenants. This
document and [`070-rbac.md`](070-rbac.md) fix how such a product is arranged,
so that no product has to invent an arrangement:

- **Every account holds one grant**: a system role at `global`. The tenancy is
  `single_host`, and the subject holds one grant. The active grant never
  changes inside a session, because no other grant exists.
- **A resource that accounts share is a resource with an access list, and never
  a scope.** Three examples show this. They are a group with members, a
  document with collaborators, and a list to which one person invites another.
  Each is a row with a membership table. RB10's ownership check decides whether
  this account can act on this row, and it runs after the permission check.

  If each membership were a grant, a person with ten groups would hold ten
  grants. RB6 makes a session act in one grant at a time. The person would then
  have to choose a grant to see their own list. RB6 refuses that arrangement,
  and the refusal is correct.
- **Provisioning is provider-is-source** (AU4). A person registers at the
  provider. The application writes the user and the identity link at first
  login, with the declared default grant. `email_verified` is required. An
  invitation into a shared resource is matched on the login email at that first
  login (AU3's matching key). The email is never stored as a key.

#### Resolving the Active Grant Has Three Outcomes

To *resolve* a session is to determine the grant in which it acts for this
request. Under either tenancy, the result is one of three outcomes. The third
outcome, `none`, carries one of four reasons.

Every implementation uses the same names for them. The HTTP binding is the code
that turns an outcome into an HTTP response. If a binding had to work out a
reason from a status, two bindings would work out different reasons.

| Outcome | Meaning | The answer |
|---|---|---|
| `active` | The session acts in one grant. | The request proceeds under that grant. |
| `choose` | No grant is active, more than one can be reached, and this session is still permitted to choose. | `200` on the three routes that serve a choosing session, so that the client can render the chooser. `409` with the problem slug `grant-not-chosen` on every other route, because an application route cannot serve a session that acts in no grant. |
| `none` · `no_grant` | The subject holds no grant that this host reaches. | AU6 applies: `403`, and the session ends. |
| `none` · `binding_lost` | The session's bound grant is no longer valid, and the product does not permit a change of active grant. | `403`, and the session ends. If the software bound the session to another grant, it would make the change that the product refuses. Where the product permits the change, the software drops the old binding and resolves the session again. |
| `none` · `host_disagrees` | The host names one tenant, and the session is bound to another (092 TH3). | `403`. The session is kept, and an `auth.access_denied` event is written. The session is valid for its own tenant, and the request is at fault. |
| `none` · `host_names_no_tenant` | The host names no tenant (092 TH3). | `404`, which the edge answers before the application runs. The application gives the same answer where a request reaches it. |

The *grants view* is the response that lists the grants a session can activate.
Its `must_choose` member reports exactly the `choose` outcome, and is not
derived separately. Suppose that a session has already chosen, and that the
product does not permit a change. When that grant is lost, the outcome is
`binding_lost`, whatever the number of candidates is.

#### The Grants View Names the Place, and the Product Supplies the Name

The scope of a grant is an identifier. A person who chooses between grants
needs to read the name of a place. Each option in the grants view therefore
carries an optional `scope_name`. It is the product's name for the place that
the grant's scope identifies. In "Admin · Northwind Workshop", the first part
is a role label and the second is a `scope_name`.

**The product names the place, and the platform never invents a name.**
Products call a tenant a workshop, a company, a practice or a team. Neither the
name nor the noun belongs to the platform.

A product that wants names implements the `ScopeNames` port. A *port* is an
interface that the product implements and the identity tier calls. This port
has one operation, `namesFor`, which maps a list of scopes to their names. The
identity tier calls it once for each view, with the scopes of the options.

- **`global` carries no name.** It does not identify a place. The tier does not
  ask the port about it, and drops a name that the port offers for it.
- **A scope that the port leaves unnamed carries no member.** The member is
  absent, never null and never empty. The client then writes its own label for
  the scope.
- **A product without the port carries no `scope_name` at all.** The member is
  optional, and a view without it is complete.
- **A failure of the port fails the view.** The port reads the product's own
  tables. The tier answers an error from the port in the same way as an error
  from the grant store.
- **The name decides nothing.** Activating a grant names a role and a scope,
  and never a name. A client renders the name as text and does not interpret
  it.

**The view carries the name because a choosing session can reach nothing
else.** Every application route answers a choosing session with `409`. A client
that shows the chooser therefore cannot fetch the names from the product. The
grants view is one of the three routes that serve such a session.

### AU9. The Gateway Routes, and Where a Route Goes Is How It Is Authenticated

Kind: **convention**

**The tier in front of an application is a gateway.** A gateway decides which
hop comes next. A *hop* is the next component that receives the request. The
gateway holds a routing table, and each entry contains a path and the service
to which the request goes.

One of those services can be the relying party of AU1, which is a proxy. That
proxy handles the whole login for a request that is sent to it. When the proxy
is satisfied, the request continues to the service behind it.

The gateway therefore has no switch for authentication. **Choosing the hop is
the authentication decision**, and everything else follows from it.

- **A route sent to the relying party** requires a user principal from the
  provider. A *principal* is the party on whose behalf a request acts. The
  proxy runs the login and holds the session. It puts the access token of AU2
  in the `Authorization` header before the request continues.
- **A route sent straight to a service** is authenticated by that service. The
  request arrives with every header intact, because one of the headers carries
  the credential that the service must check.

**Public is not one of the choices.** A share link, a webhook signature and an
API key are credentials. Those routes are authenticated, although not by this
tier. The only truly public route is one that a service accepts with no
credential at all. That is a property of the service, and not of the gateway.

```mermaid
flowchart TD
    B["request"] --> G{"gateway:<br/>which hop?"}
    G -->|"relying party"| P{"session?"}
    P -->|"no · page"| L["302 to the provider"]
    P -->|"no · API"| U["401"]
    P -->|yes| T["set Authorization<br/>to the access token"]
    G -->|"a service"| S["forward untouched"]
    T --> A
    S --> A["the service"]
    A --> V["establish the principal:<br/>user, link, machine<br/>or anonymous"]
    V --> Q["scope from the host,<br/>the path, the body,<br/>and the session binding"]
    Q --> D{"permission<br/>in scope?"}
    D -->|no| F["403"]
    D -->|yes| H["handler"]
```

**Every principal is a role at a scope.** One decision therefore serves all
four kinds of principal:

- **A *user*** arrives with the provider's token, and holds the role and the
  scope of the active grant.
- **A *link* principal** arrives with a token in the path, which the
  application minted. It holds a declared role at the scope to which that token
  resolves.
- **A *machine* principal** arrives with a signature or a key that the
  application verifies. It holds a declared role at `global`.
- **An *anonymous* principal** arrives with no credential, and holds an
  anonymous role that is declared in code.

After that step the four are treated in the same way, and the check of 070 RB7
runs for each.

**The tier that establishes a credential also gives the refusal for it.** The
relying party answers `401` for a session that it could not establish. It also
redirects a browser to the login. That redirect is an action of the proxy, and
never of the application (AU1).

A service answers `401` for a signature or a key that it could not verify. A
link token that resolves to nothing is answered with `404`, and never with
`403`. The answer "it exists but is not yours" would disclose that the resource
exists.

**Only the application answers `403`.** No gateway can ask the question that it
answers. The caller is known, and this action is not permitted to them. The
step that determines the scope reads every signal that the request carries, and
no signal can widen the scope. The host names a tenant (092 TH2). A path
segment names a resource, or a narrower scope inside the tenant. A body names
the object of the action.

Each signal is a *claim* that the application checks against the session's
active grant (AU8, 070 RB10). The request chooses what it asks about, and never
what it holds.

**The routing table is declared once, and it is the whole of the routing.** A
fixed product route in a gateway configuration assumes an architecture. Usually
it assumes a single application process. However, a product serves its paths
from one service or from a dozen, and the table has the same form in both
cases. The table therefore names the services and names the hop for every path.
The gateway configuration is rendered from the table.

No gate checks that the table and the services agree about what a route needs.
Both possible disagreements become visible the first time that the route is
used:

- **The route goes straight to a service that guards it.** The service refuses
  the request.
- **The route goes to the relying party although it needed no login.** The
  person is asked for a login that nobody needed.

It is useful to assert that every authenticated route declares its permission.
The coverage function of the platform module names each route that does not,
and the product's test suite calls that function ([`070-rbac.md`](070-rbac.md)
RB11).

An internal tool that is also a public package can run with no identity
provider. It routes every path straight to its service. The table and the code
are the same, and this is never a second mode.

### AU10. Each Identity Field Has One Master, and the Application Renders Read-Only What It Does Not Master

Kind: **convention**

A person's name, email and profile are stored in more than one system, so one
system has to own each value. That system is the field's *master*. Which system
is the master depends on the field. A rule that gives one answer for each
deployment, or for each provider, does not describe any real system.

#### Federation Moves a Master, and Changes Nothing Else

A provider can *broker* another provider, which means that it passes the
sign-in to that provider. The other provider is the *upstream*. It is a social
login, or a customer's own directory. Three parties are then involved, and the
application sees only the middle one.

```mermaid
flowchart LR
    U["upstream provider<br/>Google, a customer's IdP"] --> P["the provider<br/>the application's IdP"]
    P --> A["the application"]
    A -. "never reaches" .-> U
```

**The token's `iss` is the provider, never the upstream.** The `sub` is the
provider's subject. The link key of AU3 does not change, and the application
never learns that the upstream exists. Brokering changes one thing. The master
of a field moves one step further from the application, and the provider
becomes a cache of the upstream's copy.

Brokering is therefore not a mode that the application switches into. It is a
fact about where some fields are written. The application follows the same rule
in both cases: it renders as read-only each field of which it is not the
master.

#### The Default Masters

| Field | Master | Why |
|---|---|---|
| The subject | The provider | It is the identity (AU3). |
| Password, MFA enrolment | The provider | They are credentials. A tier that holds a credential is in the authentication chain (AU1). |
| The login email, and `email_verified` | The provider | A person signs in and recovers the account with this address, so it is a credential. Its verification is a fact that authentication relies on. |
| Display name, avatar, locale, timezone, and every product preference | **The application** | The upstream never had them, and nobody else writes them. |
| The contact email | **The application** | It is an attribute for display and notification, and not a credential. |
| A profile field that a provider mapper syncs, and every field under AU4's provider-is-source mode | The provider | Something upstream writes the field, so the application caches it. |

**A person with a brokered login still edits their timezone in the product.**
Only the fields that have a master upstream become read-only. The provider's
*mapper* decides which fields those are. A mapper is the provider's setting
that copies fields from the upstream. The result is a matter of configuration,
and not a property of brokering.

**A repository declares the fields of which it is the master** in its
**Conventions**, and it never declares a global mode. One provider brokers a
social login for one tenant and holds local passwords for another. A switch for
the whole deployment would therefore describe neither tenant correctly.

#### The Login Email and the Contact Email Are Two Fields

The two emails start with the same value, and they are permitted to become
different.

| | Login email | Contact email |
|---|---|---|
| Master | The provider | The application |
| What it is | A credential: the address with which a person signs in and recovers the account | An attribute: the address at which the product writes to a person |
| Verified by | The provider, and `email_verified` states the result | The application, for its own delivery purposes |
| Changing it | `changeLoginEmail` in AU4, and the provider verifies the address | An ordinary write |

Commonly, a product has one address for both purposes. It still holds the
address as two fields that have the same value. **When a product treats them as
one field, a change to a notification preference looks like a change to a
credential.**

#### The Application Owns the Screen, and the Provider Performs the Operation

When the provider is the product's own, the application has no reason to send a
person to an account console without branding. The application builds the
screen. What it does behind the screen depends on the field.

| The person changes | The application does |
|---|---|
| A field of which the application is the master | It writes the field. It makes no provider call. |
| The login email | It calls `changeLoginEmail` (AU4), which sets the address as **unverified** and triggers the provider's verification. |
| A password, or an MFA enrolment | It opens a flow that the provider hosts. It never uses a form that the application posts. |

**The application never asserts that it verified an address to which it sent
mail.** Suppose that application code set `email_verified`. The claim would
then mean whatever the application decided. Every rule that reads the claim
would then have no basis. One of them is the condition of AU4's
provider-is-source mode.

**A password never enters the application's process.** AU1 states that rule. A
branded page that collects a password breaks it as completely as an OIDC
library in the application would. The application decides where the person goes
and what that place looks like. The provider owns the form.

One sentence states the division: **the application owns the navigation, never
the credential**.

## The Artifacts

Under PC3, these files are in [`contracts/auth/`](../contracts/auth/):

- **`me.schema.json`**: the client identity document of AU6.

**No schema for the AU2 token exists, and its absence is the rule.** RFC 9068
defines the shape. A file here that restated it would be a second answer to a
question that is already settled. The two would differ as soon as either one
changed.

- **`grants.schema.json`**: the session grants view of AU8. It uses `$ref` to
  refer to the RBAC contract for the grant. It is an input for rendering and
  never a control, and it carries no permission for any grant. The `me`
  document states what the active grant can do. If the view listed the
  permissions of the other grants, the screen would show a union of all of
  them.

  Each option carries the product's `scope_name` where the product supplies
  one. That member is an addition under PC6, so the view stays at schema
  version 1.
- **`activation.schema.json`**: the request and the 200 body of `POST
  /api/v1/me/active`. The request names a role and a scope. The subject is the
  session's subject, and is not a member of the request. The 200 body names
  `bound`, `switched` or `unchanged`.
- **`identity.openapi.yaml`**: the three identity routes, in OpenAPI 3.1. The
  response bodies use `$ref` to refer to the schemas in this directory and to
  the problem envelope. The library that implements the routes keeps a copy of
  this file. A service that mounts the routes copies the file and rewrites the
  path prefix ([`050-http.md`](050-http.md) HA2).
- **`corpus.json`**: the conformance test cases. Some check whether a client
  identity document is valid. Others describe behaviour that a live deployment
  must show. Every statement about the token is a behaviour case, because
  nothing here describes the token's shape.
- **`vocabulary.json`**: every name that this document and
  [`070-rbac.md`](070-rbac.md) give an implementation to carry. It contains the
  outcomes, reasons, error codes, audit actions, and the problem slugs with
  their statuses. It also contains the option dimensions with their values, and
  the operations of each port.

  Where the conventions of programming languages differ, the file carries one
  spelling for each language. An implementation carries only names that are in
  the file. If three implementations each spelled one refusal in their own way,
  one question would have three answers. This file answers it once.
- **`resolution.json`**, under [`contracts/tenancy/`](../contracts/tenancy/): a
  fixture of grants, bindings and a host map, and then the cases that AU8
  fixes. The cases cover how a session resolves, how a switch is answered, and
  what the grants view states. Each case has the outcome that it expects. One
  set of test cases judges every implementation of the resolver. The resolver
  is therefore a pure function of its arguments.

**The vocabulary defines the problem slugs.** HA3 builds the type URI from the
product's base and the slug. It leaves the choice of slug to the service. The
slugs of the identity tier are the same set in every implementation, because a
client reads them.

| Slug | Status | Carries |
|---|---|---|
| `not-authenticated` | `401` | |
| `unknown-subject` | `403` | `end_session` |
| `tenant-mismatch` | `403` | |
| `tenant-not-found` | `404` | |
| `grant-not-chosen` | `409` | |
| `grant-not-held` | `403` | `outcome`, `grant` |
| `switch-not-permitted` | `404` | `outcome`, `grant` |
| `malformed-body` | `400` | |
| `invalid-request` | `422` | `errors[]` |
| `internal-error` | `500` | |

A problem carries `end_session`, `outcome` and `grant` as its extension
members, and no other. If a stored binding names another person, the stored
data is faulty. The answer is then `internal-error`. It is never a refusal that
the caller is told about.

## Decisions

- **The provider owns the whole profile, as an identity provider does at a
  social login.** A person edits their name where they signed in. The
  application caches it. That works well where somebody else owns the provider
  and the person already administers an account there. It is wrong where the
  provider is the product's own. It sends a person to a console without
  branding for a field that the product could have written itself. AU10 keeps
  this arrangement in one row of its table, for the fields that something
  upstream actually writes.
- **The application owns the whole profile and pushes it back to the
  provider.** One screen writes everything. A synchroniser carries the
  credentials up to the provider. That gives two writable copies of one fact,
  and the synchroniser is the place where they start to differ. It also has a
  worse effect. It puts a password in the application's process, which AU1
  forbids for reasons that do not concern the profile (AU10).
- **One mode for the whole deployment, either provider-owned or
  application-owned.** It appears to be the simpler rule. It fails when one
  provider brokers a social login for one tenant and holds local passwords for
  another. The master is a property of the field, so the declaration is a list
  of fields (AU10).
- **An identity token that the proxy mints, as the preferred form.** One shape
  would reach every backend, whatever provider was behind the proxy. That is a
  real benefit. It is also an internal contract, and PC2 permits one only where
  no published standard is sufficient.

  RFC 9068 fixes the shape, and RFC 8707 and RFC 9700 restrict the audience.
  RFC 8693 covers the exchange, in which the authorization server mints the
  token. RFC 10017, which AU1 adopts whole, describes the provider's access
  token and no other (AU2).
- **The transaction-tokens draft, as the standard that would have permitted
  minting.** `draft-ietf-oauth-transaction-tokens` is the one document that
  describes an internal token minted at the edge. It is an Internet-Draft that
  has not reached the IESG, and it expires in January 2027. Even in that draft,
  a separate Transaction Token Service mints the token. The edge does not sign
  for itself. This is the candidate that PC2 asks a standard to name (AU2).
- **Plain injected headers, permitted where network isolation is enforced.**
  They are not permitted, and nothing takes their place. A header carries no
  signature, so a backend has nothing to verify. The guarantee would depend on
  a property of the network layout. Network isolation is that same property, so
  it does not reduce the risk (AU2).
- **An internal contract that describes the RFC 9068 token.** It would fix the
  optional claims that the rules in this repository read. A validator would
  then find a wrongly configured provider before a request did. It is also an
  internal contract for a shape that a published standard already fixes. PC2
  forbids that, and minting a token breaks PC2 in the same way on a larger
  scale. The provider checklist in the acceptable solutions list carries the
  verification instead (AU2).
- **The cost of adding nothing to the token.** A provider emits `roles` or
  `groups` where somebody configured it to do so. The token is well formed with
  them present. No schema can refuse a claim that the RFC permits. The
  prohibition on reading them is therefore a rule, and it is tested as
  behaviour (AU2).
- **A switch at the gateway that marks a route as public or not.** It works
  until a product has routes that are neither. A share link and a webhook
  signature are credentials. If those routes are called public, they are
  grouped with the one case that has no credential. A gateway that is told a
  route is public then removes the header that carries the credential. Routing
  by hop keeps the distinction that the credentials already make (AU9).
- **The application performs the login redirect.** The gateway would forward
  everything, and an application that answered `401` would trigger the relying
  party's redirect. That puts the application in the authentication chain,
  which AU1 forbids. The answer is to route the path to the proxy (AU9).
- **A shared CI gate that checks whether the table and the services agree.** A
  disagreement fails at first use, and the operator sees it. A gate would have
  to read routes to decide what a service enforces, which would break PC4. The
  checks that are worth a gate are specific to one application, and each
  repository contains its own (AU9).
- **A shared user directory in the proxy.** The proxy would resolve each person
  to a shared user id before it minted a token. That would hide the provider
  from applications completely. The proxy would then have to own a user
  directory. That is much more than a proxy, and it is the beginning of the
  framework that PC1 forbids.
- **A subject without its issuer, as the argument of AU4's operations.** The
  signature appears shorter. It contradicts AU3, which is the rule immediately
  before AU4. It also leaves an adapter unable to refuse a reference from a
  provider that it does not serve (AU4).
- **`ensureIdentity` returns only the pair.** The caller then cannot tell
  whether it created the account. An invitation that requires `set_password` on
  an account that another application owns resets a working credential (AU4).
- **A revocation that reports a fault when the provider holds nothing.** It
  appears to be the accurate answer to a 404. It stops the removal before the
  local record, and leaves the broken link that the operation exists to clear.
  A result that carries "nothing was held" is equally accurate and does not
  cause that damage (AU4).
- **A third tenancy for a product with no tenants.** It gives the case a name.
  It also resolves in the same way as `single_host` in every implementation, so
  no code reads it. A declared value that no code reads can differ from what
  the product believes it declared (AU8).
- **Membership of a shared resource as a grant at a scope.** It fits the shape
  of RB5. It gives a person one grant for each group, and RB6 gives a session
  one active grant. A person then has to choose a grant to see their own list.
  The membership is an access list on the row, and the check is RB10's
  ownership case (AU8).
- **Ignoring a body member that the activation does not read.** It is the more
  compatible answer, and it is the wrong one. A client that sends `subject` or
  `session` believes that it chose one. If the server ignores the member, the
  client keeps that belief until some code reads the member (AU8).
- **Two reasons for having no grant, with the HTTP binding deriving the host
  cases.** It keeps the resolver smaller. Every binding then has to derive the
  two host answers of 092 TH3 from what the resolver did not state. Two
  bindings can derive them differently (AU8).
