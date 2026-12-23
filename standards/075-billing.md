# Billing: The Product Catalog, the Subscription Ledger, and the Entitlement Check

## Why This Exists

A product asks three questions that each have a yes or no answer, and the
similarity causes confusion:

- Is this code path live?
- Did this tenant's plan buy this?
- Is this person permitted to do this here?

The answers have different owners, different lifetimes and different places of
declaration. A product has a defect when it answers the second question with a
feature flag or a permission. A test that uses one tenant does not detect that
defect.

**To identify the question, ask who changes the answer.** An engineer changes a
feature flag. A payment changes an *entitlement*, which is a capability that a
tenant's plan includes. A tenant administrator changes a permission for one
person by granting a role.

This standard specifies entitlements: the *product catalog*, which lists what a
product sells, the ledger of each tenant's subscription, and the check that
reads them. The table compares the three answers.

| | Feature flag ([`038-feature-flags.md`](038-feature-flags.md)) | Capability entitlement (this document) | Permission ([`070-rbac.md`](070-rbac.md)) |
|---|---|---|---|
| The question | Is this code path live right now? | Did this tenant's plan buy this? | Is this person permitted to do this here? |
| What it is attached to | The deployment | The tenant's subscription | A user, through a role, within a scope |
| Who or what changes it | An engineer or an operator | Money: a plan change, or an administrator's override | A tenant administrator, by granting a role |
| Lifetime | Limited: the flag expires or is reviewed, and is then removed | As long as the product sells it | As long as the product has the function |
| Where it is declared | In the flag declaration | In the product catalog | In the permission set in code |
| Name | `area.flag`, with one dot | `snake_case`, with no dot | `resource.action`, with one dot |
| How it is read | Through the evaluation API | Through the entitlement check | Through the authorization check |
| Response when denied | `404`: the function does not exist | `403` with the `entitlement-required` problem type | `403` with the standard error format |

## The Rules

### BL1. The Product Catalog Is a File in the Repository, and the Provider Is Provisioned From It

Kind: **convention**

The *billing provider* is the external service that collects payments. A price
that exists only in the provider's console has not been reviewed in any pull
request. A price that is typed into a page is a second source for the same
fact. It then disagrees with the first source at the moment when the difference
matters.

**One versioned file in the repository declares everything that the product
sells.** This file is the product catalog. It contains every plan, price,
interval, currency, trial length and entitlement. CI validates the file against
[`catalog.schema.json`](../contracts/billing/catalog.schema.json), and the
build includes the file in the image.

A job creates the billing provider's products and prices *from* that file. This
is called *provisioning*. The provider gives each price an id. The product
stores that id against the plan, the interval and the currency in the product
catalog.

The product catalog contains four closed sets and then the plans. A *closed
set* is a complete list, so a value outside it is an error. The four sets are
the capabilities, the quotas, the allowances and the settings, which BL3
defines. The `metrics` section contains both the quotas and the allowances.

| Section | What it contains |
|---|---|
| `capabilities` | Every capability that the product can restrict by plan, each with an id and a description. A capability can be in no plan. It is still declared here, because the code that checks it exists even when no plan sells it yet. |
| `metrics` | Every quota and allowance metric, each with a kind, a unit and a description. |
| `settings` | Every value that a plan fixes and that the code reads as configuration. |
| `plans` | The prices for each interval and currency, as money in the format of [`020-identifiers.md`](020-identifiers.md) IP5; the trial length; the capabilities that the plan includes; a value for **every** declared metric and setting; and the terms that are only displayed. |

The file also states the two policies that BL4 reads. The first is the grace
period in days for a payment that is past due. The second is the **suspended
set**, which lists the capabilities that remain when a plan no longer
contributes any. When a policy is stated only in code, nobody reviews a change
to it as a change of policy.

**Provisioning is a deployment job named `catalog.provision`.** It follows
[`057-jobs.md`](057-jobs.md), and its key is the release version (JB2). The job
has these properties:

- It is `idempotent`, so a second run with the same key has no further effect.
- It is `single_flight`, so only one run is active at a time.
- It is blocking, so the deployment waits for its outcome.

The job creates what the provider does not have, and it archives what the
product catalog no longer contains. It never deletes or edits a live price. A
price cannot change after a customer has been charged. A changed amount is
therefore a new price object and a new version of the product catalog. The job
writes the mapping of ids into the service's own database (025 SD13), and the
adapter of BL5 reads the mapping there.

**Prices are grandfathered, and entitlements are current.** *Grandfathered*
means that a tenant keeps the price at which it signed until it changes plan.
This has two causes. The provider's subscription refers to the price object
that the tenant bought. The ledger row records the version of the product
catalog that set the tenant's price (BL2).

What the plan *entitles* the tenant to is always defined by the present version
of the product catalog. The tenant is served by the current code, which can
supply only the capabilities that it has. If each version had its own set of
entitlements, the function of BL4 would need every product catalog that was
ever released.

A public surface that shows prices renders them from the product catalog, and
never from content of its own. It reads the product catalog as a declared build
source, or from a public, cacheable route that needs no authentication. The
product's OpenAPI document names that route ([`050-http.md`](050-http.md) HA2).

### BL2. The Subscription Is a Projection of an Append-Only Ledger

Kind: **convention**

A product has to know the present state of a tenant's subscription, and also
how it reached that state. The *ledger* is a table that records every change to
a subscription. It is the authority. A *projection* is a row that is calculated
from the ledger and that states the current answer. A request then reads one
row, and does not have to replay the whole history.

**Each tenant has one subscription, which is a projection.** The product writes
it only by applying a ledger row.
[`subscription.schema.json`](../contracts/billing/subscription.schema.json)
defines the shape of both.

| Structure | How many | What it contains |
|---|---|---|
| Subscription | One for each tenant | The plan; the status; the start and the end of the current period; the end of the trial; the provider's customer id and subscription id; the version of the product catalog that sets the tenant's price; and **at most one pending change**. |
| Ledger row | Many for each tenant, append-only | When it was recorded and when it takes effect; the plan before and after; the status before and after; the kind of change; the actor; the provider event that caused it, when one did; and the version of the product catalog that set the price. |
| Override | Zero or more for each tenant | One capability, quota, allowance or setting; the value; the reason; who granted it; and when it expires. Only an internal administrator writes an override, with a permission, and always as a ledger row of kind `override_granted`. |

Three sets are closed. A transition that uses a value outside them fails schema
validation and does not become a new row:

- **Status:** `trialing` · `active` · `past_due` · `cancelled`.
- **Ledger kind:** `trial_started` · `trial_converted` · `trial_expired` ·
  `upgraded` · `downgraded` · `cancelled` · `reactivated` · `payment_failed` ·
  `payment_recovered` · `override_granted` · `override_revoked`. When a tenant
  signs up for a paid plan with no trial, the kind is `upgraded`, from no plan.
  An expired trial is a cancellation by a tenant that never paid.
- **Actor:** `user` · `internal_admin` · `provider_webhook` · `job`.

**Every row has a recorded time and an effective time.** With these two times,
one mechanism handles both the history and the scheduled changes. When a row's
effective time is later than its recorded time, the row is the subscription's
pending change. It is a downgrade or a cancellation that takes effect at the
end of the period. A pending change has *no other* form.

Rows are applied in the order in which they were recorded. When a row is
recorded while another row is still pending, the new row supersedes the pending
one. The superseded row never takes effect. It stays in the ledger, because the
ledger keeps every row, and the row that superseded it explains why.

The projection therefore has at most one pending change, and it does not need a
second table. The function of BL4 can also answer for any instant, in the past
or in the future.

**Append-only means that rows are added and never changed or deleted.**
[`080-audit.md`](080-audit.md) AE6 gives the term this meaning. The service's
database grant on the ledger contains `INSERT` and `SELECT`, and the code has
no path that updates or deletes. A correction is a new row with a reason.

The ledger is a financial record. It is therefore one of the tables that a
product names under the retention exception of
[`025-structured-data.md`](025-structured-data.md) SD12. The product states the
ledger's retention period there.

The start and the end of the period are the only fields that the projection
takes from the provider and not from a row. The provider decides when it
charges, so it is the authority for the period. A renewal changes neither the
plan nor the status. The new dates arrive in the provider's events under BL6,
and the projection copies them.

### BL3. An Entitlement Is One of Four Kinds, and Nothing Is per User

Kind: **convention**

**What the code does with the value separates the kinds.** The code does four
different things. The set is therefore closed, and it has four kinds.

| Kind | Value | What the code does with it | Response when denied |
|---|---|---|---|
| **capability** | Yes or no | It decides whether a function is available to the tenant. | `403 entitlement-required`. |
| **quota** | A limit on how many can **exist at once** | When something is created, the code compares the limit with the domain's own count. | `403 entitlement-required`, only when something is created. |
| **allowance** | A limit on how much can be **consumed in a billing period** | The code compares the limit with a usage record that the domain writes. That record resets when a new period starts. | `403 entitlement-required`, or a charge for the excess when the plan sells it. |
| **setting** | A value that the plan fixes | The code reads it as configuration and never checks it. | None, because nothing can be denied. |

**A quota and an allowance look similar, but they behave differently.** A quota
limits things that continue to exist. For example, seats exist until somebody
removes them. A tenant can therefore downgrade to a limit that is below its
count, and that case needs a policy, which BL7 states.

An allowance limits things that are consumed. It resets in each period, and it
needs a usage record that the domain writes. It is the only kind that can be
connected to metered billing, in which the customer pays for the amount used. A
product with no metered feature has no allowances, and that kind stays empty.

**Nothing is per user.** What one person can do inside a tenant is a permission
under [`070-rbac.md`](070-rbac.md). A price for each seat is a quota on the
number of seats. An entitlement for one user would affect authorization without
being a permission. It would be edited outside the process that grants roles,
and `permissionsFor` would not show it. RB4 describes the same failure for role
names, and here a price is attached to it.

**Terms** are statements such as a level of support or a service level
agreement (SLA). They are in the product catalog so that a pricing page can
show them, and no code checks them.

**Ids are `snake_case` with no dot.** Each id matches `^[a-z][a-z0-9_]*$`. It
is unique across the capabilities, metrics and settings of one product catalog.
A permission always has exactly one dot (RB2). A flag name always has one dot
(038 FF2), and a capability never has one. A reader or a linter therefore
cannot mistake an identifier for one of the wrong kind. A refusal can name what
was missing without stating its kind.

This rule refuses three designs. Each one makes the same mistake in a different
table:

- **A role named after a plan.** An upgrade would then require a new role for
  every user in the tenant.
- **A permission that represents a plan.** The permission set states what the
  product *can* do. The product catalog states what a tenant *bought*.
- **A flag that stays on because a customer pays for it.** A flag has a limited
  life, and an engineer changes it. This flag would never expire, and a payment
  would change it. It is therefore an entitlement with the name of a flag, and
  038 has no kind of flag for it.

### BL4. The Check Is a Pure Function, Run in a Fixed Order, and Its Decision Carries a Reason

Kind: **convention**

```
entitlementsFor(catalog, subscription, ledger[], overrides[], at) → EntitlementSet
```

**A pure function calculates the set of entitlements.** A *pure function*
always gives the same result for the same arguments. The same product catalog,
ledger, overrides and instant therefore always give the same set.
[`070-rbac.md`](070-rbac.md) RB7 has the same design for permissions. The
function reads nothing that is not an argument. It does not read the clock, a
session or the provider.

This property makes it possible to write the conformance test cases of this
document, and it makes a cache safe. It is also the reason that BL2 requires
effective times, because the function can be asked about any instant.

#### The Operations

| Operation | What it does |
|---|---|
| `entitled(tenant, capability, at) → Decision` | The basic operation for capabilities. |
| `quotaFor(tenant, metric, at) → { value, source }` | Returns the limit, or states that no limit applies. |
| `allowanceFor(tenant, metric, at) → { value, period_start, period_end, source }` | Returns the limit and the period on which it resets. |
| `settingFor(tenant, setting, at) → { value, source }` | Returns the value, which the code reads as configuration. |
| `withinQuota(tenant, metric, current, at) → Decision` | Allows the request when one more fits. `current` is the domain's own count, which the caller passes in. |
| `withinAllowance(tenant, metric, used, at) → Decision` | Allows the request when `used` is below the limit. `used` is the domain's usage record, which the caller passes in. |
| `entitlementsFor(tenant, at) → EntitlementSet` | Returns the true and complete calculated set, with the source of each value. The `/me` document uses it. |
| `override(tenant, kind, id, value, reason, expires_at)` / `revokeOverride(tenant, override_id)` | Administrative operations. Both write ledger rows, and both are audited events. |

When the caller gives no value for `at`, the value is the present time. A check
can name a capability, metric or setting that the product catalog does not
declare. That check is an **error and not a denial**, for the reason that RB1
gives. A denial would look the same as a correct refusal, and nobody would ever
find the spelling mistake.

**The domain counts its own usage.** `withinQuota` and `withinAllowance` take
the count as an argument, because the check keeps no counter of its own. A
second counter would be a second source for one fact, and the two would start
to differ. The domain already has to know how many seats exist, because it
shows them on a page.

#### Status Decides What the Plan Contributes

| Status | What the plan contributes |
|---|---|
| `trialing`, `active` | The full plan. |
| `past_due` | The full plan during the grace period that the product catalog states. The grace period starts at the effective time of the `payment_failed` row. After it, the **suspended set**. |
| `cancelled` | The `cancelled` row takes effect at the end of the period. The full plan applies until then, and the suspended set applies from then. An expired trial is `cancelled` from the moment at which it expires. |

**The suspended set contains only the capabilities that the product catalog
names for it.** Every quota and every allowance is zero. Nothing new is
therefore created. Every setting keeps the plan's value. For example, a setting
can state how long history is kept, and that value still has to apply to a
tenant that has stopped paying.

A tenant can still read what exists and open the billing settings. Those are
ordinary routes under permissions, and they are not capabilities. A product
that has made either of them a capability names it in the suspended set.

**The status policy does not apply to an override.** An override is not part of
what the plan contributes. It applies from the time when it is granted until it
expires or is revoked, at any status. A named administrator granted it
deliberately, with a stated expiry. If the function discarded it without a
message, the administrator's screen would show something untrue. An
administrator who wants to end an override revokes it. When an override and the
plan both give a value, the override wins.

#### The Order of Checks

Some handlers need more than one of the checks below. Every such handler makes
the checks in this order, and each check answers only its own question:

1. **Is the caller authenticated?** If not, the response is `401`, as
   [`060-auth.md`](060-auth.md) states.
2. **Is the release flag on?** If not, the response is `404`, because the
   function does not exist (038 FF5). A caller who tries many routes then
   cannot discover a feature that is not released.
3. **Does the caller hold the permission?** If not, the response is `403` with
   the standard error format, and the service logs the reason (070 RB8).
4. **Has the tenant bought the capability?** If not, the response is `403` with
   the `entitlement-required` problem type below.
5. **Does the domain operation succeed?** The operation compares a quota or an
   allowance with the domain's own count. It refuses with the same problem
   type.

The permission check runs before the capability check. The answer about the
permission concerns the person, and it reveals nothing about the tenant's plan.
In the opposite order, a person can see a prompt to upgrade for a function that
the person still could not use after the upgrade. That answer appears helpful,
but it is wrong. The tenant's administrators also decide who can see
information about the plan.

#### The Denial

A refused entitlement is a `403` with a distinct problem type under
[`050-http.md`](050-http.md) HA3. The type is the product's base followed by
the slug `entitlement-required`. The response contains the members that the
standard error format requires, and two extension members.
`subscription.schema.json` defines the shape of both:

- `entitlement` contains the kind and the id. For a quota or an allowance, it
  also contains the limit.
- `plan` contains the tenant's current plan.

A client can then show the message *this needs the business plan* without a
second request. The two members describe the tenant and not the person. They
can therefore be sent to the caller, although the reason of RB8 cannot.

**The status is never `402`.** RFC 9110 reserves `402 Payment Required` for
future use and defines no semantics for it. Intermediaries and client libraries
handle it inconsistently. Some treat it as a general failure, and some retry
the request. `403` states exactly what is true, which is that the server
understood the request and refused it. Under HA3, a client already decides what
to do from `type` and not from the status code.

#### The Cache, the Client, and the Provider

**The key of a cached set has three parts.** They are the tenant, the version
of the product catalog, and the subscription's last ledger row. The cached set
also contains a fourth value, which is the instant at which it stops being
valid. The three parts of the key cover every input of the function that a row
or a deployment can change. Every ledger row and every release of the product
catalog therefore changes the key, which invalidates the cached set. RB9
requires the same of a permission cache.

The fourth value is necessary because this function also depends on time. A
grace period, a billing period or a trial ends, an override expires, or a
pending row takes effect. No new row announces any of these. The set therefore
states `valid_until`, which is the earliest of these instants, and the cache
obeys it. A time limit on every cache entry (TTL) is an additional protection,
and it is not the main mechanism.

**The `/me` document has an `entitlements` block beside `permissions`.**
[`060-auth.md`](060-auth.md) AU6 defines that document, and the block has the
`EntitlementSet` shape. The client uses the block to decide what to show and
what to hide. The block is advisory, exactly as `permissions` is. The server
makes the check on every request. When the client receives a `403`, it fetches
the document again once.

**The provider is never on the request path.** The product never asks the
billing provider to decide an entitlement. The ledger is the authority for
entitlements, and the provider is the authority for money. If every request
asked the provider, the product's availability would depend on the provider's
availability. The provider's answer would also be the answer to a different
question.

### BL5. One Provider Adapter, Chosen by Configuration

Kind: **convention**

**Every billing provider is an *adapter* behind one interface.** An adapter is
the only code that knows how one provider works. An environment variable
selects the adapter under [`030-service.md`](030-service.md) SC3. Domain code
imports no software development kit (SDK) of a vendor. No server image contains
a provider credential, unless the pool and jobs images need that credential
more.

[`058-notifications.md`](058-notifications.md) NF11 gives a notification
provider the same design, for the same reasons. A change of vendor is then a
change of configuration. The domain can also be tested against an interface and
not against a network.
[`solutions/075-billing.md`](../solutions/075-billing.md) lists the providers
that are known to satisfy this rule.

```
provisionCatalog(catalog)                       -> { plan, interval, currency -> provider price id }
createCheckout(tenant, plan, interval, promo?)  -> { redirect_url } | PromoInvalid
changePlan(subscription, plan, interval, when)  -> { effective_at }        when: now | period_end
cancel(subscription, when) / reactivate(subscription)
portalUrl(customer)                             -> { url }
invoices(customer, cursor)                      -> page of { id, issued_at, total, status, document }
verify(raw_body, headers)                       -> ProviderEvent { id, kind, occurred_at,
                                                    customer_id, subscription_id, detail }
   kind: trial_converted | payment_failed | payment_recovered | subscription_cancelled
       | period_renewed | subscription_changed
```

**Card data never reaches the product's servers.** The provider collects the
payment in one of two ways. It hosts the checkout page, or its tokenised fields
are shown in the browser. A *tokenised field* is an input that the provider
controls, and it replaces the card number with a token. The product receives a
token or a redirect, and never a card number.

This decides whether a product is in scope for card-handling compliance, so a
repository cannot choose otherwise. The provider also handles tax, invoices and
revenue recognition, behind the adapter. It decides when to send reminders and
retry after a failed payment, which is called the *dunning* cadence.

When tokenised fields need the provider's key for the browser, that key is
public by the provider's design. It reaches the page through the runtime
configuration of [`090-web-client.md`](090-web-client.md) WC2, and it is never
compiled into the bundle.

A **promotion code** is not personal data. A public surface is therefore
permitted to include one when it sends a visitor to sign-up. The product
decides at checkout whether the code is valid, and nowhere earlier. The product
reads invoices and the billing portal through the adapter, and it serves them
itself.

### BL6. Provider Events Arrive as Webhooks and Are Reconciled by a Job

Kind: **requirement**

**Everything that the provider tells the product arrives as a webhook.** The
product handles it as [`055-messaging.md`](055-messaging.md) AM8 states, in
this order:

1. The adapter verifies the signature over the raw body.
2. The endpoint puts the payload in a new message envelope, with the provider's
   event id.
3. The endpoint records the message durably.
4. The endpoint acknowledges it, and only then does the product process it.

The consumer converts each `ProviderEvent` to a ledger row. The row has the
actor `provider_webhook` and the provider's event id. When the provider
delivers an event again, the event is a repeat under AM3 and never a second
row. A renewal of the period updates the period fields of the projection and
writes no row (BL2).

**A periodic job named `billing.reconcile` compares the two systems.** It is
declared under [`057-jobs.md`](057-jobs.md) JB3 with `stale_after` (JB8), and
it is `single_flight`, `idempotent` and `short`. For every subscription, it
compares the projection with the provider's record. It compares the plan and
the price, the status, the period, and whether a cancellation is scheduled.

**A difference is a finding, and never a silent write.** The job records what
it found on its run record (JB5) and sends an alert. It does not write a ledger
row to make the two agree, because somebody has to judge which side is wrong. A
person decides. The correction is a ledger row by an `internal_admin`, with a
reason.

Only this job polls the provider.

### BL7. Plan Changes Are Made in the Product, Under Stated Policies

Kind: **convention**

**A plan changes through the product's own routes, and never in the provider's
dashboard.** This also applies to an internal tool. It calls those routes over
[`050-http.md`](050-http.md), with a [`070-rbac.md`](070-rbac.md) permission. A
change that is made at the provider changes what the customer pays, but not
what the tenant is entitled to. The job of BL6 then reports it as a finding.

This rule states the policies once, so that no product decides them separately
in each place that changes a plan. In the table, *proration* means that the
provider adjusts the charge for the part of the period that remains.

| Change | When it takes effect | Ledger |
|---|---|---|
| **Upgrade** | Immediately, with proration by the provider. The entitlements change at the moment when the row is applied. | `upgraded`, effective when it is recorded. |
| **Downgrade** | At the end of the period. The tenant keeps what it paid for until then. | `downgraded`, effective at the end of the period. This is the pending change. |
| **Cancellation** | At the end of the period. The suspended set applies after that. | `cancelled`, effective at the end of the period. This is the pending change to no plan. |
| **Reactivation** | Immediately. | `reactivated`, effective when it is recorded. It supersedes a pending row. |
| **On a customer's behalf** | As above. An `internal_admin` makes the change, and the row states the reason. | The same kinds. Only the actor differs. |

**Above a new quota, nothing is deleted and nothing new is created.** For
example, a tenant with seven seats downgrades to three. It keeps the seven. The
product refuses an eighth seat until the count is below the limit. To delete a
customer's data so that it fits a plan is a destructive action that nobody
requested. To refuse a new seat is a state that the interface can explain.

A complimentary service, a discount or a manual extension is an override or a
plan change. The staff member is the actor, the row states the reason, and the
change is audited under BL10. Staff never act through a customer's session.

### BL8. A Trial Is a Subscription State With an End Date

Kind: **convention**

**A trial is a status with an end date.** The projection has the status
`trialing` and a `trial_end`. The ledger has a `trial_started` row. A trial is
part of the domain's state. It is neither a flag nor a timer. The banner reads
the projection. The entitlement function treats `trialing` as the full plan,
and it already knows the instant at which the trial ends.

**A job named `trial.expire` ends or converts the trial.** It is periodic under
057, with `stale_after`, and it is `single_flight` and `idempotent`. For every
`trialing` subscription whose `trial_end` has passed, it writes one of two
rows:

- **`trial_converted`**, when the provider has taken payment. The provider's
  webhook has usually written this row already, and the job then has nothing to
  do.
- **`trial_expired`** in every other case. The subscription is then
  `cancelled`, with no plan, from that instant.

The warnings before the end are [`058-notifications.md`](058-notifications.md)
notifications in a declared category. The outbox (055 AM4) announces the change
to other systems, as it does for every other ledger row. An example of such a
system is one that manages customer relationships (CRM).

**Each product declares whether it has a free tier, a trial or both.** The two
are different. A free tier is a plan in the product catalog with a price of
zero and no trial. A trial is a value of `trial_days` on a paid plan. A product
can have either or both. It states which in its **Conventions**. The answer is
written once, in the product catalog, where the pricing page and the sign-up
flow both read it.

### BL9. Sign-Up Creates the Tenant, Its First Administrator and Its Subscription in One Transaction

Kind: **requirement**

**Sign-up takes place in the product.** A public surface shows the plans and
sends the visitor to the product, with nothing except non-personal context.
That context is the plan and a campaign source as query parameters, and at most
a promotion code. The public surface never shows a form that collects a name or
an email address for sign-up.

In the product, one transaction writes all of these:

- The tenant.
- The tenant's first user, with the administrative grant.
- The subscription projection and its first ledger row. The row is
  `trial_started` when the plan has a trial, and otherwise `upgraded` from no
  plan.
- The outbox events that announce the tenant.
- The audit events.

The application creates the identity at the identity provider, as
[`060-auth.md`](060-auth.md) AU4 states, through the idempotent
`ensureIdentity`. The adapter of BL5 creates the customer at the billing
provider, with the tenant's public id as the idempotency key. The provider's
ids are absent from the projection until the provider confirms them.

Both calls go to another system with a key that the product chose. The local
transaction can therefore be retried without creating a second tenant. Without
one transaction, a failure can leave incomplete data. The entitlement function
cannot answer for a tenant that has no subscription. A subscription that has no
tenant is a row with no owner.

### BL10. Money Events Are Audit Events, and Billing History Is Exportable

Kind: **convention**

**Every ledger row emits an audit event in the same transaction (AE8).**
[`080-audit.md`](080-audit.md) defines the event, and its fields have these
values:

- **The action** is the product's declared `subscription.*` permission that
  authorizes that kind of change (AE3).
- **The actor** follows AE2. It is the user or the staff member for `user` and
  `internal_admin` rows. It is `service` for `provider_webhook` rows and
  `system` for `job` rows.
- **The target** is the tenant.

AE5 states the minimum list of actions that must produce an audit event.
Cancellation and refund are already on that list, as destructive writes. This
rule extends the list to every ledger row, because people ask *who changed this
tenant's plan and why*.

The audit event is a consequence of the ledger, and never its source. The
ledger row is the fact in the domain, and the audit event records that the fact
occurred.

**A tenant's billing history is part of its export.**
[`082-data-subject-rights.md`](082-data-subject-rights.md) DR3 defines the
export. The ledger and the overrides are entries in the inventory of personal
data (DR1), and they are exported. The provider's ids are left out, because
they are identifiers of another system.

After a cancellation, three questions remain. They are what is kept, for how
long, and how the subject gets the data back or has it erased.
[`028-backup-and-recovery.md`](028-backup-and-recovery.md) and 082 answer them.
The ledger has the `retain` treatment, with a named basis and an expiry (DR5).
Everything else follows the product's stated retention. The product tells the
tenant about the retention in advance.

## The Artifacts

As PC3 requires, these files are under
[`contracts/billing/`](../contracts/billing/):

- **`catalog.schema.json`** defines the file of BL1. It contains the closed
  sets, the shape of a plan, the grace period and the suspended set.
- **`subscription.schema.json`** defines the projection, the ledger row and the
  override of BL2. It also defines the decision and the entitlement set of BL4,
  and the extension members of `entitlement-required`.
- **`entitlements.json`** contains the conformance test cases. It has a product
  catalog, subscriptions, a ledger, overrides and a fixed `now`. It also has
  checks, with the decisions that an implementation must reproduce.

## Decisions

- **An `entitlement` flag kind in 038, instead of a separate check in this
  document.** This alternative was rejected. A flag returns a value and a
  reason from a closed list. It cannot state which plan refused, contain a
  limit with a period, or answer for a past date. A payment changes an
  entitlement, and an engineer changes a flag. A flag that answers the same
  question would be a second way to read one fact.
