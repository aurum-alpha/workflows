# The Web Estate: Three Surface Classes, the Front Door, and the Connections Between Them

## Why This Exists

A product business operates three kinds of web surface. Anyone can open the
public site, customers sign in to the product, and staff use internal tools.
The surfaces differ in who visits them, what identity they hold, whether a
server process runs, and how often they change.

A surface that combines two of these kinds can expose the credentials of one to
the visitors of the other. **A marketing page that can set a session cookie is
a product surface with none of the product's controls**. A staff tool under the
product's domain can receive a customer's session because of one incorrect
cookie attribute.

This standard assigns every surface to one of three classes, and it specifies
how the classes are permitted to connect. The public site is called the *front
door*, and its rules depend on the other two classes. One document therefore
covers all three, which together are called the *web estate*.

## The Rules

### WE1. A Surface Belongs to One of Three Classes, and the Class Fixes Its Identity Posture

Kind: **convention**

A product business operates three kinds of web surface, and the kinds differ in
the ways that the table shows. **A surface is in one class only**. The
*identity posture* of a class states which kind of identity its surfaces hold
and accept.

| Class | Who arrives | Identity posture | Has a process | Changes |
|---|---|---|---|---|
| **Front door** | Anyone, anonymously | None. It has no session and no credential, so it has nothing to leak | No. It is a built directory, served by an origin | Often, and by people who do not deploy services |
| **Product** | Customers, on the default entry and on every tenant host | Tenant-scoped identity under [`060-auth.md`](060-auth.md), with authorization under [`070-rbac.md`](070-rbac.md) | Yes, under [`030-service.md`](030-service.md) | On release |
| **Internal** | Staff, and automated actors as workload identities (WE7) | Workforce identity under 060, and never a tenant's identity | Yes, under 030 | Continuously |

*Workforce identity* is the identity of a member of staff. *Tenant-scoped
identity* is the identity of a person inside one customer's tenant. Because of
the identity posture, this rule is more than a way to name surfaces. Each class
holds exactly one kind of identity, and each kind is dangerous on the other two
surfaces:

- **A front door that holds any identity is a product surface without the
  product's controls**. When it sets a cookie or calls an authenticated API, it
  is immediately inside the product's security boundary. However, the front
  door has no rate limits, no audit, no readiness check and no release process.
  It needed none of them while it was anonymous.
- **A product surface that accepts workforce identity gives staff a customer's
  view of a customer's data**. The audit record then shows the actions of staff
  as the actions of a customer. Staff act on a tenant through the internal
  surface, and through the connection that WE6 names. There, the actor is a
  member of staff, and the audit event says so under
  [`080-audit.md`](080-audit.md) AE2.
- **An internal surface that accepts tenant identity is reachable by a
  customer**. This is true whatever authorization the surface performs.

The front door has no process, so the service contract and its live checks do
not apply to it. WE3 and WE4 govern it instead.

### WE2. The Host Convention Is the Class Boundary, and the Class Is Decidable From the Name

Kind: **convention**

**The host name alone decides which class a host is in**. The *apex* is the
registered domain itself, with no subdomain. The apex and `www` are the front
door. The default entry (`app.`) and every tenant host are the product.
Internal tools are in a zone for which the product never sets a cookie. A host
that is in no class does not exist, and the edge answers it accordingly
([`092-tenant-hostnames.md`](092-tenant-hostnames.md) TH3).

| Zone | Hosts | Terminates at | Cookie |
|---|---|---|---|
| **Front door** | the apex; `www`, which redirects to it; campaign hosts under the apex (WE8) | a static origin, never the product | none, ever |
| **Product** | the default entry `app.`; tenant subdomains; customer domains that point to the product | the product's edge | sent only to the host that set it, with `Domain=` never set (092 TH4) |
| **Internal** | a zone of its own, never under the product's registrable domain | the internal edge, behind the workforce identity provider | the internal surface's own; never one that the product set |

The cookie column shows why this is a security boundary, and more than a tidy
naming scheme. The host that sets a session cookie, and the attributes of that
cookie, decide which hosts receive it. The [authentication
standard](060-auth.md) AU7 permits one topology in which the cookie carries
`Domain=`. That cookie reaches every subdomain of the registrable domain, which
is the part of a name that an organisation registers.

**In that topology, a product session cookie can reach any host that shares the
product's registrable domain**. It is therefore not sufficient that the front
door sets no cookie. The internal surface has to be where no product cookie can
arrive. That place is a zone for which the product never sets a cookie. In
practice, it is a different registrable domain.

The boundary is practical to operate only because the name decides the class.
If an edge has to look inside a request to know which class it serves, it has
already served part of that request. If a reviewer has to read a deployment
manifest to know whether a host is public or internal, the reviewer will not do
so.

The name carries the class, so every check can be made without any other
source. Those checks are the edge's routing, the cookie rules, the certificate
allowlist of 092 TH7, and a reviewer's own reading of the name.

Under white-label, a customer offers the product under the customer's own
brand. The customer's marketing then belongs to the customer, on the customer's
domain, and the product's front door never reaches it. A customer domain that
points to the product is a product host (092), and not a front door.

### WE3. The Front Door Is a Built Directory, Not a Service, and It Has Environments

Kind: **convention**

**The front door is a directory of files that a build produces and an origin
serves**. It holds no session and no credential, and it makes no call to an
authenticated API. It has no process of its own. Nothing therefore has to
report its health, write logs, shut down gracefully or prove which build is
running. For that reason, the service contract does not apply to it.

**A front door has environments**: development, staging where the product has
one, and production. It has them for the same reason that a service does,
because some values on the page differ between them. Examples are a booking
link, a form endpoint, and the origin to which the sign-up link points. If a
development deployment carries the production value, a test goes through the
production sales process.

The [web client standard](090-web-client.md) WC2 already states how a browser
surface learns such values without compiling them into its files. It applies
here unchanged. **The origin that serves the directory renders the bootstrap
document from its own environment**. The document has the shape that
[`contracts/web-client/runtime-config.schema.json`](../contracts/web-client/runtime-config.schema.json)
defines. Its path and its caching are the ones that WC2 fixes.

The front door's document carries the values that are specific to that surface.
They are in the member that WC2 supplies for them, and each repository declares
them. The document carries no API origin and no login path. Under this rule,
the front door has no API to call and nobody to log in.

Two consequences follow from rules that already exist:

- **The build produces one artifact, identical in every environment**. The
  values of the environment are added at the origin.
  [`090-web-client.md`](090-web-client.md) WC2 gives the full argument.
- **A host that can only serve files cannot host a front door**. This is the
  property that WC2 requires of the origin. It is stated as a property, and it
  does not judge any particular hosting arrangement.
  [`solutions/091-web-estate.md`](../solutions/091-web-estate.md) states which
  static hosts and generators satisfy it.

The front door has no credential, and this decides what the directory is not
permitted to contain. It contains nothing that would be a finding under
[`032-secrets.md`](032-secrets.md) SE4 in a repository. The directory is served
to every visitor, so it is more public than any repository. The front door uses
a third-party service only when that service accepts an anonymous request or a
key that is intended to be published.

### WE4. Content Is Data in the Repository, and Nothing Is Live Without a Build and a Record

Kind: **convention**

**The text of the site is stored in content files, and components render those
files**. A heading, a paragraph that describes the product, a description of a
plan and a testimonial are all data in the repository. Their format is one that
a person reads as prose. A change to a sentence is then a small diff, and a
reviewer reads it as a sentence and not as markup. Components render content,
and they do not contain it.

**The site is rebuilt from the repository, and every change to the live site
has a record**. A content change arrives as a pull request, the gates run, and
a person reads the diff. A build then produces the directory that WE3 serves.

The usual pressure on a front door is in the other direction. It is towards an
editor that publishes immediately, with no build and nothing to review. **When
content goes live with no build and no record, nobody can reproduce it, roll it
back or account for it**. The front door is also the one surface on which every
word is a public statement by the business.

**A content management system (CMS) is permitted only as a declared source**.
The declaration is in the repository. It states which system is used, which
content types it supplies, and which credential name it uses under 032 SE2. The
content from the system enters the repository as content files before the build
reads it. The pull that brings the content in is itself a change like any
other. The build reads the repository and nothing else.

The rule does not permit *the build fetches from the CMS*, for two reasons:

- **A build that fetches content while it runs is not reproducible**. Two
  builds of the same commit, one hour apart, produce two different sites.
  Neither the release nor the record then says which words were published.
  Under factor V, a release is a build plus configuration. Content that is
  fetched during the build is neither of these.
- **A pull that enters the repository is a diff that a person can read**. That
  is the only form of review that this rule accepts.

Content that the system publishes on its own is live without a build, and it is
refused. Three forms are a hosted preview that is served publicly, a page that
is rendered when requested, and a script that fetches text at load.

**A pricing page renders from the product catalog that
[`075-billing.md`](075-billing.md) BL1 governs**. The product catalog is pulled
into the repository as a declared source. Prices are never typed into a content
file.

### WE5. Every Surface Is Maintainable From Its Repository Alone

Kind: **convention**

This rule asks for separation of concerns and for minimal dependencies. It
states them as a test and not as a value, because a test can fail and a value
cannot:

> Give the repository to a person or an agent with no other access, and ask
> for a change to the text. If the result is a reviewable pull request that
> passes the repository's gates, the surface is maintainable from its
> repository. If it is not, the surface depends on something outside its
> repository, and **that dependency is the defect**.

The test uses the repository as it is. It starts from a clean checkout, with
the credentials that `.env.example` names under
[`032-secrets.md`](032-secrets.md) SE9. The gates can be run locally, as the
second principle of the [CI standard](010-ci.md) requires.

A surface that fails the test has a dependency that nobody documented. These
are the forms that such a dependency takes:

- A build needs a credential that nobody in the repository can name.
- Content is stored in a place that the repository does not declare.
- A gate runs only in one person's environment.
- A deployment needs a manual step in a console.

When a repository builds alone, it can also be reviewed, transferred to a new
owner and recovered alone. This remains true after the person who knew the
missing piece has left.

**The front door has its own repository and is deployed on its own**. If it is
a directory in the product's repository, every change to its text waits for a
test suite that the change cannot affect. A front door changes weekly, and the
people who change it do not deploy services. When it ships with the product, a
release of the product can break it, and it can break a release. An owner's
public site and that owner's product are also separated more often than they
stay together.

### WE6. The Connections Between Classes Are Existing Contracts, Named Here, and No Other Route Is Permitted

Kind: **convention**

The three classes connect at four points, and **each connection is a contract
that another standard already states**. This rule names the four connections
and closes the set. Any other route between surfaces crosses a class boundary
without a contract, and it is refused.

| Connection | What crosses it | The contract |
|---|---|---|
| **Front door → product** | The sign-up link | A link to the product's entry. Its query parameters carry only context that is not personal: the plan that was chosen, the campaign source, a promotional code. Sign-up itself runs on the product, where the application creates the tenant, its first administrator and the identity ([`060-auth.md`](060-auth.md) AU4). |
| **Front door → internal** | Lead capture, which collects the contact details of a possible customer | A form that posts to a declared external processor, or to a declared public intake endpoint. That endpoint is rate limited ([`085-security-baseline.md`](085-security-baseline.md) SB5) and validates its input by schema (SB6), and it is not the product's API. What arrives is delivered to the internal surface; the front door stores nothing. |
| **Product → internal** | The lifecycle of tenants and accounts | Events under [`055-messaging.md`](055-messaging.md): a tenant is created, a trial starts, a plan changes. Each one is a CloudEvent that is produced through the outbox. |
| **Internal → product** | Operations on behalf of a customer | Calls over [`050-http.md`](050-http.md). Each call is authorized by a [`070-rbac.md`](070-rbac.md) permission that the member of staff holds. Each one is also an [`080-audit.md`](080-audit.md) event that names the member of staff as the actor and the tenant as the target. A borrowed customer session is never used. |

**The first two connections are everything that the front door is permitted to
do with what a visitor asks for**. **Together they keep the front door
anonymous**. The sign-up link carries nothing personal, because the front door
has no place for anything personal. It has no session to attach the data to, no
store to keep it in, and no authenticated call to send it through. Lead capture
is the one form that is permitted, because people have to be able to contact a
business. The front door keeps nothing of what passes through that form.

Across these connections, each class has a separate role:

- **The front door displays and links.**
- **The product carries out transactions.**
- **Internal tools override and observe.**

**One product catalog is the source of truth that all of them share**.
[`075-billing.md`](075-billing.md) governs everything that takes money or
changes what a tenant is entitled to.

### WE7. An Automated Actor on Any Surface Is a Workload Identity

Kind: **requirement**

**When a pipeline, a bot or an agent acts on a surface, it acts under an
identity that was issued to the workload**. A *workload identity* belongs to a
program and not to a person. The mechanism is OIDC federation from the pipeline
to the platform or the host, as [`032-secrets.md`](032-secrets.md) SE9 prefers.
With federation, the pipeline proves its identity and receives a credential for
one run.

The identity is never a long-lived key in a secret store, and never a
credential borrowed from a person. On the internal surface, the workload is a
subject in its own right under [`070-rbac.md`](070-rbac.md), and it holds its
own grants. The audit record shows its actions under its own name
([`080-audit.md`](080-audit.md) AE2).

**When automation borrows a person's session, the person becomes the actor of
record**. Every action is then audited as that person's. Nobody can revoke the
automation's access without revoking the person's.

**A long-lived key is a credential with no expiry, in the place with the most
exposure**. The credential that deploys the front door can change every public
word of the business. With federation, that credential exists for one pipeline
run, and it is bound to one repository and one environment.

**On the product, automation acts through the connection from the internal
surface** (WE6), and never as a customer. An automated actor that holds a
tenant's identity has the access of a customer, and nobody is accountable for
it. WE1 refuses that identity posture.

### WE8. Campaign Pages Are Hosted in the Front Door's Zone

Kind: **convention**

A campaign page is a page for a launch, an event or an experiment, and it
exists for some weeks. It is a front door surface: anonymous, built, and served
by a static origin. **It is a path or a subdomain of the apex, and never in the
product's zone**. A campaign page can be temporary. The zone is not negotiable.

The reason is the one that WE2 gives. In the permitted topology with `Domain=`,
a product session cookie can reach a campaign host under the product's zone. A
person who reads the name will also class the host as product.

Under the apex, the campaign page receives no cookie and no credential. It has
a build and a record (WE4), and deleting a directory retires it.

## The Artifacts

This standard adds no artifact. The front door's runtime document is
[`090-web-client.md`](090-web-client.md) WC2's schema under
[`contracts/web-client/`](../contracts/web-client/).
