# Tenant Hostnames: What a Hostname Decides, and What It Never Decides

## Why This Exists

Some products give each customer organisation, or *tenant*, its own hostname.
That hostname is then used for three purposes. The browser uses it to decide
which cookies to send. The certificate authority uses it to issue a
certificate. An application can also use it to decide what a request is
permitted to do.

The first two purposes are properties of the network. The third is a security
defect, because the client writes the `Host` header and can send any value.
This standard specifies what a hostname decides and what it must never decide.

## The Rules

### TH1. A Tenant Is an Authentication Boundary, and a Role Is an Authorization Boundary Within One

Kind: **requirement**

**A session is made for one tenant, so the tenant is the boundary of
authentication**. A person authenticates into one tenant, on one host, and
holds a session for that tenant and no other. A person who belongs to two
tenants authenticates twice. This is the rule of the [authentication
standard](060-auth.md): one session, one tenant. It applies to a product that
answers on one host as much as to a product that answers on a thousand.

**A role is the boundary inside a tenant**. After a person authenticates into a
tenant, a grant under [`070-rbac.md`](070-rbac.md) RB5 states what that person
can do. A grant consists of a subject, a role, and a scope within that tenant.
The check operation evaluates the grant on every request. The scope of that
check comes from the authenticated session (070 RB10). It does not come from a
header, and **it does not come from the hostname**.

The tenant is a boundary of authentication, and not of authorization, because
of containment. In authorization, a grant at a higher scope satisfies a check
at every scope that it contains. A tenant is not such a scope. It is the group
of people within which a session was issued.

If tenants were the top level of the scope hierarchy, a person with a `global`
grant could reach every tenant through one session. One compromised session
would then expose every customer's data. This standard prevents that by placing
the tenant one layer outside the hierarchy. To cross from one tenant to
another, a person has to authenticate again.

**A grant that is held above the tenant is therefore not a candidate on that
tenant's host**. A *candidate* is a grant under which a session on that host
can act. For this question, containment works in one direction only. The host's
scope has to contain the grant's scope, and never the reverse. For example, a
person who holds a `global` grant opens `acme.example.com`. That person acts
under the grants that the scope of the tenant acme contains, and not under the
`global` grant.

If a permanent `global` grant worked silently on every tenant's host, it would
create the access that this rule refuses. The access would come through the
session layer instead of the scope hierarchy. It would also take effect above
SQL, where an assertion about a row-level policy cannot detect it.

**This rule leaves nobody without access.** A product that names tenants by
hostname also serves a host that names no tenant. A grant at `global` is a
candidate there, so platform work is done on the platform's own surface.

When a person deliberately works inside one tenant, the method is impersonation
with consent and a time limit. The impersonation creates a real membership at
the tenant's scope, and that membership satisfies every check as an ordinary
grant does. The audit record shows it as impersonation, and it expires.

[`070-rbac.md`](070-rbac.md) RB3 describes a role that "belongs to no tenant",
and this rule follows that description exactly. The role acts across tenants on
the platform's surface. It acts inside one tenant only by becoming a member of
that tenant.

### TH2. Before Login the Hostname Chooses the Tenant; After Login It Only Agrees

Kind: **requirement**

A hostname has two functions, one before authentication and one after it.
Neither function is authorization.

**Before login, the hostname decides which tenant's entry page to show and
which tenant the new session belongs to**. A visitor on a tenant host sees that
tenant's branding and login. The visitor also gets that tenant's identity
provider configuration, where the product supports one for each tenant. When
authentication completes, the session is bound to that tenant.

The host has made the choice that the default entry would otherwise ask the
person to make. On the default entry, no host has chosen a tenant, so the
product asks. The session is still bound to exactly one tenant (TH3).

**After login, the hostname is only checked for agreement with the session's
tenant**. On every request, the edge resolves the host to a tenant, and the
application reads the tenant from the session. The two are then compared. When
they agree, the request proceeds under the session's tenant. When they
disagree, the request is refused (TH3).

**The tenant of a request is never derived from the `Host` header**. RB10
forbids it, and the agreement check makes it unnecessary. When a request
proceeds, its host agrees with its session, and the session's tenant is the one
that is used in any case.

The agreement check is a second layer of defence. Under TH4, a request on host
A cannot normally carry a session that was made on host B. The check exists for
the cases in which that normal behaviour has failed. Either the edge routes a
host incorrectly, or a host is mapped to two tenants by mistake. Each of these
is a fault, so the refusal is recorded as an audit event (TH3) and not only
returned.

### TH3. A Host That Names No Tenant Is `404` at the Edge, and the Four Invalid Cases Each Have One Answer

Kind: **convention**

Four combinations of host and identity are invalid, and **each has exactly one
answer**. No product then invents a second answer, and no reviewer has to ask
which one is correct.

| Case | The condition | The answer | Why that answer |
|---|---|---|---|
| **Unknown host** | The host names no tenant. It is not the default entry, not a subdomain in the tenant table, and not an `active` custom domain (TH6). | `404`, at the edge, before any cookie is read or any application code runs | Nothing exists at this address. A `403` would say that something exists and that the caller is not permitted to have it. That discloses that tenant hostnames exist, and it invites a caller to guess them one by one. The edge also has no identity to refuse, because the request was stopped before it could present one. |
| **Host and session disagree** | The host resolves to tenant A, and the request carries a session that is bound to tenant B. | `403`, and an audit event under [`080-audit.md`](080-audit.md) AE3's reserved `auth.access_denied`. The event carries the requested host and the session's tenant. | The session is valid for its own tenant, so it is not ended. The *request* is wrong. TH4 makes this condition almost impossible, so its occurrence is a fault that deserves a record. Without the record, a retry could hide the `403`. |
| **Identity in several tenants** | The authenticated identity has a user in more than one tenant, and it arrived on a tenant host. | The session is bound to the host's tenant at login. The other memberships are not consulted. | The host made the choice. The rule of one session and one tenant refuses a session that is bound to a set of tenants. A person who wants the other tenant authenticates on the other host. |
| **Identity with no grant here** | The authenticated identity has no user in the host's tenant. | The answer of [`060-auth.md`](060-auth.md) AU6: `403`, and the session ends | This is AU6's case of an unknown subject, applied to one tenant. It has AU6's answer for AU6's reason. A `401` would send the person back to the provider, which would sign them in again immediately, without end. |

**A wrong answer in the first case costs the most**. Suppose that the edge
serves the default entry for an unknown host. Any name that points to the edge
then shows the product's login page under that name. An attacker can use that
page for *phishing*, which is deceiving people into disclosing their
credentials. The product itself has then built the attacker's tool.

**The application has a named reason for each of the first two cases, and it
gives the same answers when a request reaches it**. The unknown host is
`host_names_no_tenant`, with the answer `404`. The session that disagrees is
`host_disagrees`, with the answer `403`, and the session is kept. These are two
of the four reasons that [`060-auth.md`](060-auth.md) AU8 gives for a session
that resolves to no active grant.

The reason decides the application's answer. A *binding*, which is the code
that turns the reason into an HTTP response, never derives the answer again for
itself. The edge answers the unknown host first as a second layer of defence.
That is not a reason for the application to have no answer of its own.

### TH4. The Session Cookie Is Host-Only, and `Domain=` Is Never Set

Kind: **requirement**

**A session cookie on a tenant host is set without a `Domain=` attribute**,
which makes it host-only. The browser returns a *host-only* cookie to the exact
host that set it, and to no other host. The cookie for `acme.example.com` never
reaches `globex.example.com`. It never reaches the default entry, or any other
host under the registrable domain.

The cookie therefore carries the `__Host-` prefix, with which the browser
itself enforces exactly this behaviour. The browser rejects a cookie with this
prefix unless the cookie is `Secure`, has no `Domain=`, and is set with the
path `/`. The [authentication standard](060-auth.md) AU7 already names the
prefix for its default topology.

This rule makes the host map of the [web estate standard](091-web-estate.md)
WE2 a security boundary, and more than a naming convention. Without this rule,
two tenants on one registrable domain share their cookies. The isolation
between them then depends on the agreement check of TH2 working every time, on
every route, and no test proves that. With this rule, a request on one tenant's
host arrives with no other tenant's session. The agreement check is then only a
second layer of defence.

**This rule also decides the topology, so the product does not decide it
separately**. The browser does not send a host-only cookie to a different host.
The page on a tenant host therefore has to reach its API through that same
tenant host, by path. This is AU7's default topology, with one origin for each
tenant host.

AU7 also permits a split topology, in which `Domain=` widens the cookie so that
it reaches a separate API host. This rule forbids that widening, because the
widened cookie also reaches every tenant's host. A product with tenant
hostnames runs the default topology on each host, and the default entry is
included. The session of the default entry does not follow a person to a tenant
host. The person authenticates there, which is TH1 applied to a move between
hosts.

### TH5. One Callback Host per Topology, and the Session Lands on the Tenant Host Without the Browser Holding a Token

Kind: **convention**

After a login, the identity provider sends the browser to a *redirect URI*, and
the host in that URI is the *callback host*. The provider holds a closed list
of these URIs. **For customers' own domains, that list names one callback host
for each deployment topology, and not one for each tenant**. A custom domain
that was verified this afternoon must not require a change at the provider.

A redirect URI for each custom domain would make onboarding depend on the
provider's timetable. A wildcard is an open redirect, which the specification
refuses. Both would put the tenant table in two places.

**A tenant subdomain under the product's own zone is the one host that the list
names for each tenant**. The product controls that zone, so a redirect URI
there never sends the browser to a place that the product does not serve. For
[`060-auth.md`](060-auth.md) AU4, the application already holds a credential
for the provider's administration interface, the *control plane*. When a tenant
is created, the application uses that credential for one more write, the
subdomain's redirect URI. The product does this at its own pace.

The list is still derived from the tenant table, and it does not become a
second copy of that table. TH7 treats the certificate allowlist in the same
way. Here, a subdomain is a redirect target because the table contains the
tenant.

None of this applies to a custom domain. Until TH6's state machine reaches
`verified`, the product does not know that the customer holds the name. A
redirect URI for a host that somebody else controls is the open redirect that
the specification refuses. The rest of this rule applies to every host that the
list does not name.

This creates a problem. Under TH4, the session cookie belongs only to the
tenant host, and the callback arrives at a different host. The rule solves the
problem in three steps:

- **The code exchange completes at the callback host**. It runs in the relying
  party tier that AU1 of the authentication standard describes. The *relying
  party* is the component that relies on the identity provider to authenticate
  people.
- **The browser returns to the tenant host with an opaque, single-use handle**.
  The handle is a random value that the relying party created. It is bound to
  the tenant host and to the state of this login. It can be redeemed once,
  within seconds, and only by the tier that created it.
- **The tenant host redeems the handle on the server**. It then establishes the
  session and sets its own host-only cookie.

Where one relying party tier serves every host, it redeems the handle by a
lookup in its session store. Otherwise, one server calls the other. In both
cases, the browser holds the handle for one redirect, and it holds the cookie
afterwards.

The handle is not a token, and this distinction keeps the rule consistent with
the [web client standard](090-web-client.md) WC1 and with 060 AU7. The handle
grants nothing at any API, and only its issuer can verify it. It is consumed on
first use, so a copy from a browser's history or from a log redeems nothing. It
is valid for seconds, because it has to survive only one redirect.

A token in the return URL would be a credential in the address bar. It would
also be in the browser's history, in the referrer, and in every log line that
records a URL. WC1 exists to refuse exactly that. The browser's part remains
the one that WC1 states: it is redirected, and it comes back with a cookie.

Where a product offers one identity provider configuration for each tenant, the
provider differs and the callback host does not. The configurations are tenant
data behind the relying party, and the browser never learns which one was used.

### TH6. Subdomains Are Covered by a Pre-Issued Wildcard, and a Custom Domain Follows a State Machine the Product Implements

Kind: **trade-off**; one tenant per hostname: **requirement**

A tenant host is a subdomain or a custom domain, and each has its own
certificate arrangement. The product declares which of them it offers (see
*What a Product Declares* below).

**One wildcard certificate covers all tenant subdomains, and it is issued in
advance for the product's own zone**. It is issued by DNS-01, the method that
proves control of a zone with a DNS record. The platform holds the certificate
as [`085-security-baseline.md`](085-security-baseline.md) SB4 requires, and
renews it on its own schedule.

Nothing is issued when a tenant is created, because the name is covered before
it exists. A certificate for each subdomain would use one issuance for every
sign-up. It would also publish every tenant's name in the public logs of issued
certificates (*certificate transparency* logs). It would add no property that
the wildcard lacks.

**A custom domain is a customer's own hostname that points to the product. It
follows a state machine that the product implements**, and a periodic job
drives that machine. The product owns the state machine for two reasons. The
tenant table is the product's, and the ownership of a hostname is a fact about
a customer.

```mermaid
stateDiagram-v2
    [*] --> pending: hostname claimed by one tenant, two DNS records shown
    pending --> pending: a record is absent, retried on the next tick
    pending --> verified: both records resolve to the product
    pending --> released: never verified within the claim window
    verified --> active: DNS-01 against the delegated zone succeeds, certificate installed
    verified --> broken: issuance fails past its deadline
    active --> active: renewed before expiry
    active --> broken: a record has drifted or renewal failed, tenant notified
    broken --> active: records restored, reissued on the next tick
    active --> retired: released by its tenant
    broken --> retired: released by its tenant
    released --> [*]
    retired --> [*]
```

Each part of this design has a reason:

- **One hostname belongs to one tenant, permanently**. From the moment that it
  is verified, a hostname belongs to that tenant. When the tenant releases it,
  it becomes `retired`, and no other tenant ever claims it. A certificate or a
  cookie that was issued for that name under one tenant must never be valid
  under another. A bookmark or a cached redirect from the first tenant must
  never take a person to the second.
- **Ownership begins at verification, and not at the claim**. Otherwise, a
  claim that was mistyped or abandoned would permanently block the name for its
  real owner. A claim that is never verified therefore becomes `released`, and
  not retired. Its ownership was never proven, and nothing was bound to the
  name.
- **Two DNS records are shown at onboarding**. The first is a `CNAME` from the
  hostname to the product's edge, and it routes traffic. The second is a
  `CNAME` from `_acme-challenge.<hostname>`. It points to a label that is
  unique to that hostname, under a validation zone that the product controls.
- **The second record delegates the DNS-01 challenge**. The product's job
  writes the challenge record in its own zone, and the certificate authority
  follows the delegation. The customer never gives anybody a DNS credential. By
  creating both records, the customer proves ownership. Because each hostname
  has its own label, one tenant's delegation cannot validate another tenant's
  name.
- **A periodic job moves each hostname through the state machine**. It is
  declared under [`057-jobs.md`](057-jobs.md) JB3 as `periodic` ·
  `single_flight` · `short` · `idempotent`, with `stale_after` as JB8 requires.
  On each tick, it resolves the records of `pending` hostnames and runs DNS-01
  for `verified` ones. It renews `active` hostnames that are close to expiry.
  It also resolves the records of `active` hostnames again, to detect a change.
- **The job is idempotent and single-flight for two reasons**. It is idempotent
  because every step compares the desired state with the observed state. It is
  single-flight because two ticks that attempt the same issuance use the rate
  limit twice.
- **The job detects a broken hostname, so that nobody has to find it by
  chance**. A hostname becomes `broken` when its records have changed or its
  renewal has failed. The tenant's administrators are told through a
  notification under [`058-notifications.md`](058-notifications.md) NF5, which
  names the record that is wrong. The notification is transactional, because a
  customer whose own domain has stopped serving can hold the product to account
  for not saying so. The hostname stays in the table. When the records are
  restored, the next tick restores the hostname.

### TH7. No Certificate Is Ever Requested for a Host the Tenant Table Does Not Hold

Kind: **requirement**

**The tenant table is the allowlist of the ACME client**. ACME is the protocol
by which a program requests a certificate. A certificate is requested for a
hostname because the state machine of TH6 reached `verified` for it, and for no
other reason.

Some edges issue a certificate the first time that they see a server name,
whatever name arrives in the TLS handshake. Such an edge is refused. The one
exception is an edge that consults the tenant table before it decides to issue.
In that case, the edge does TH6's job with a different trigger, and the table
is still the allowlist.

The rule has three reasons, and each is a property of the alternative:

- **Issuance is a shared resource with a rate limit**. If an edge issues for
  any name, anyone who can point a hostname at it can use up that limit. The
  tenant whose domain became `verified` this afternoon then waits a week,
  because a stranger's names used the limit first.
- **A certificate is a statement that the product serves this name**. For a
  name that the product never claimed, it is a false statement with a
  signature, recorded in the transparency logs. It also describes an address at
  which TH3 says that nothing exists.
- **The table already contains the answer**. A second list for the certificate
  client is a second answer to the question of *which hosts belong to the
  product*. The two lists disagree as soon as somebody edits one of them by
  hand.

The rule applies to every type of edge that issues certificates. Each type that
a product can declare either works from the table or issues on first sight.

### TH8. A Tenant Host Is `noindex`, on the Header and in the Document

Kind: **convention**

**Every response from a tenant host carries `X-Robots-Tag: noindex`, and every
HTML document that it serves carries the equivalent robots meta element**. Both
tell a search engine not to list the page. A tenant host is the product under
another name. It serves the product's login page, its application shell, and
whatever else it shows before authentication. A search engine has no reason to
list any page on it.

The rule has three reasons, and the third protects the customer:

- An indexed tenant host is a duplicate of the default entry under another
  name.
- An indexed set of tenant subdomains is the product's customer list. Anyone can
  find it with a search engine query that is limited to the product's domain.
- When a customer's own domain is indexed, a login page that the customer did
  not write appears in its search results. It appears beside the results for
  the customer's own marketing site. Under the [web estate
  standard](091-web-estate.md) WE2, a customer's marketing belongs to the
  customer, and a tenant host stays out of it.

Both the header and the element are required, because they reach different
readers. The header covers every response, including responses that are not
HTML. The element remains in a copy of the page that has lost its headers.

A `robots.txt` that disallows crawling does not replace either of them. A URL
that a crawler is not permitted to fetch can still be indexed from links to it.
Such a crawler also never sees the `noindex` that would have told it not to
index the page.

## What a Product Declares

This document deliberately leaves four things open. The product states each of
them in its **Conventions**:

| Declaration | The choices | Why it is the product's |
|---|---|---|
| **Which tenant hosts it offers** | subdomains only; custom domains only; both | A product that is sold to individuals has no use for custom domains. A product that is sold under each customer's own brand (*white-label*) has no use for anything else. TH6 applies to whichever is offered. |
| **Which type of edge issues certificates** | the product's own edge with an ACME client; the platform's certificate manager; a delivery network's custom hostname facility | Each satisfies SB4, and each can work from the tenant table (TH7). The place where the product is deployed decides which one fits. |
| **Whether a customer's apex is supported** | yes, with the stable address or record type that the product's edge offers; no, subdomains of the customer's domain only | An apex, which is a registered domain with no subdomain, cannot carry a `CNAME`. Support for one is a capability of the edge, and the product either has it or does not. |
| **How much of the product carries the tenant's branding** | the login page; the application shell; the notification templates under 058 NF8; the identity provider configuration for each tenant | Each layer is a feature with a cost. TH2 applies at every layer: the host chooses what is shown, and nothing that the host chooses is an authorization input. |

TH1 and TH4 apply to a single host, so they still apply to a product with one
host where people choose their tenant at login. Such a product has nothing to
which the other rules could apply. Its Conventions say so in one line.

## Decisions

Each entry names an alternative that was rejected, and states the reason.

- **Permitting a `global` grant on every tenant's host**. The case for it is an
  operator who is called at three in the morning and types the customer's
  hostname. [`070-rbac.md`](070-rbac.md) RB3 also puts the platform
  administrator in code, as a recovery role that no tenant can remove.

  The alternative is refused because a role that reaches a tenant's content
  from the customer's own host is a bypass role. A product that follows these
  standards explicitly forbids one. Where it has row-level policies, assertions
  over them enforce that. Such an assertion cannot detect access above SQL.
  TH1's two remaining paths cover the operator's case, and both record what was
  done.
- **Using one callback host for tenant subdomains as well, with the handle for
  every tenant host.** This is one rule with no second clause. It needs no
  extra work from a relying party that implements the handle. However, it
  excludes every other relying party, for hosts that the product itself
  controls and could have listed. The product can vouch for a redirect target
  that is a subdomain under its own zone. The application already has access to
  the control plane, and it writes the list from the tenant table. The handle
  stays the rule for a customer's own domain, where the product controls
  nothing (TH5).
- **Two reasons for a session with no grant, with the two host cases left to
  the binding**. The *resolver*, which is the code that finds the active grant,
  is then smaller. However, each binding would have to derive the unknown host
  and the disagreeing session from what the resolver did not say. Two bindings
  can derive them differently. The resolver therefore names the four answers in
  TH3 (TH3, 060 AU8).
