# Acceptable Solutions: Billing

This is the acceptable solutions list for
[`standards/075-billing.md`](../standards/075-billing.md).

## What Adopting a Solution Does and Does Not Do for You

A billing provider is the service that collects the money. Four of the ten
rules get nothing from it. For the other rules, it supplies only what happens
on its own side of a call.

| Rule | What an adopted solution supplies | What the repository must still do |
|---|---|---|
| BL1 | An API that creates products and prices, and archives them. The job `catalog.provision` can then create them at the provider from the file. **Not every provider offers this API**, and the table below states which providers did when checked. A provider without it cannot satisfy BL1 in any way. | Write the product catalog file and validate it in CI. Write the provisioning job. Store the mapping of ids that the job writes back. |
| BL2 | Nothing. | All of it (BL2). The *ledger* is the append-only record of every change to a subscription. The *projection* is the subscription's current state, which is derived from the ledger. The work also includes the closed sets and the one pending change. |
| BL3 | Nothing. | All of it (BL3), including the refusal of any entitlement for an individual user. |
| BL4 | Nothing on the request path (BL4). | All of it (BL4): the pure function, the check, the cache with `valid_until`, and the `/me` block. |
| BL5 | The provider's side of the adapter. This includes a customer portal, invoices, and hosted checkout or tokenised fields. *Tokenised fields* are payment fields in the page that belong to the provider, so the product receives a token and never a card number. It also includes plan changes with proration and `cancel_at_period_end`, and promotion codes. *Proration* is the adjustment of a charge when a plan changes during a period. The provider's key for the browser is designed to be public. It reaches the page through the runtime configuration document (090 WC2). | Write the adapter for 075's interface, and select it from configuration (030 SC3). Keep the SDK out of domain code, and keep the credential out of the image. |
| BL6 | Signed webhooks for every event that 075's `verify` maps, with an event id and redelivery. In every row below, the **signing scheme** is the provider's own. When checked, no provider documented signing by the Standard Webhooks specification. The function `verify` therefore implements the provider's scheme inside the adapter. The provider also supplies a read API, which the reconciliation job can read page by page. | Write the AM8 endpoint, the event consumer and `billing.reconcile`. |
| BL7 | Proration when a plan is upgraded, and changes that are scheduled for the end of a period. Each policy is then one call to the adapter. | Define the policies and the rule for a tenant above its quota. Make every change in the product. |
| BL8 | A trial period on the provider's subscription, and a webhook when the trial converts or ends. | Implement the `trialing` status, `trial_end`, `trial.expire`, the notifications and the declared policy. |
| BL9 | An idempotent call that creates a customer. The product can then retry that call with the tenant's id. | Write the one transaction, in the correct order. |
| BL10 | Nothing. | All of it (BL10): the audit event, the inventory entries, and the retention treatment. |

## The Column That Decides Most

**The first question is whether the provider is the merchant of record.** The
*merchant of record* is the legal seller. Such a provider calculates sales tax
and VAT, collects them, and pays them to the authorities in every jurisdiction
into which it sells. It is liable for them, and it issues the invoice in its
own name.

A provider that only processes payments does none of that. The business is the
seller, and tax is the obligation of the business. Some of these providers
calculate the tax, but none is liable for it. The invoice is the invoice of the
business.

**The second open choice is between a hosted solution and a self-hosted one**,
and this list recommends neither. A self-hosted solution keeps the subscription
data inside the network, and the team has to operate it. With a hosted
solution, the provider does that work and holds the data. The table below
contains both.

## The List of Solutions

The webhook schemes, and what each API can do with a product catalog, are the
facts on this page that change fastest. Confirm both in the provider's
reference documentation before you let a row decide your choice.

| Option | Merchant of record | Payment capture (BL5) | Product catalog by API (BL1) | Webhooks (BL6) | Metered usage (BL3 allowances) | Notes against 075 |
|---|---|---|---|---|---|---|
| **Stripe** | No. It offers a calculation of tax. The business remains liable. | Hosted checkout and tokenised fields. | Yes: the API creates and archives products and prices. A price cannot be changed after it is created, which is exactly BL1's model. | Its own scheme: an HMAC over the timestamp and the raw body, with event ids and redelivery. | Yes, through metered prices and meter events. | Scheduled plan changes and `cancel_at_period_end` each correspond to one call for BL7. |
| **Paddle** | Yes. | Hosted checkout and overlay checkout. | Yes: products and prices by API. | Its own scheme: an HMAC over the timestamp and the raw body. | Verify. Usage-based pricing existed when checked. Confirm that its events have the shape that your allowance metric needs. | It is a merchant of record with a complete API for the product catalog. When checked, the other merchant of record in this table did not have both. |
| **Lemon Squeezy** | Yes. | Hosted checkout and overlay checkout. | **Verify.** When checked, the API could read products and variants, and could not create them. `catalog.provision` could therefore not create them at the provider. The job can still compare the two sides. A solution that cannot satisfy BL1 in any way does not comply with BL1. | Its own scheme: an HMAC over the raw body. | Yes, through usage records. | The vendor of the first row acquired this product before the check. Check again that the API and the roadmap named here are still those of this product. |
| **Chargebee** | No. | Hosted pages and tokenised fields, over a separate payment gateway. | Yes: plans, items and prices by API. | Verify. When checked, the documented authentication was a credential on the endpoint, and not a signature over the body. AM8 verifies a signature over the raw body. Confirm that such a scheme is offered before you adopt this option. | Yes, through usage records and metered items. | It manages subscriptions, and it does not process payments. The gateway beneath it is a second vendor, and the adapter wraps that vendor too. BL5 requires one adapter. It does not require one vendor. |
| **Recurly** | No. | Hosted pages and tokenised fields, over a gateway. | Yes: plans and add-ons by API. | Verify. When checked, the same question about the endpoint credential applied as in the row above. | Yes, through usage-based add-ons. | As in the row above, it manages subscriptions over a gateway. |
| **Orb** | No. | None of its own. It issues invoices over a payment processor, which the adapter also wraps. | Yes: plans and prices by API. | Its own scheme: an HMAC over the raw body. | **This is its main purpose**: it receives usage events and measures consumption. | It suits a product that bills its allowances by consumption and does not cap them. A product with no metered feature has no allowances (BL3), and so has no reason to choose it. |
| **Lago** | No. | None of its own. It issues invoices over a payment processor, which the adapter also wraps. | Yes: plans and billable metrics by API. | Its own scheme: a signature header over the body. | **This is its main purpose**, as in the row above. | It is open source and can be self-hosted. Self-hosting keeps the subscription data inside the network, and the team has to operate the service. |

"Verify" in a column means that nobody confirmed the claim for that option when
it was checked. It does not mean that the option lacks the feature. Check this
before you let it decide your choice.

## Solutions That 075 Refuses, and the Rule That Refuses Each

| Solution | Refused by |
|---|---|
| Card fields on the product's own page, which post to the product's own server | **BL5**. Only hosted checkout or tokenised fields are permitted, and card data never reaches the product's servers. |
| A product catalog that is written in the provider's dashboard, and that the product reads back | **BL1**. The product catalog is a file in the repository, and it is provisioned into the provider. |
| A plan that is changed in the provider's dashboard | **BL7**. **BL6** reports the change as a finding. |
| A call to the provider's entitlements or features API on the request path | **BL4**. The provider is never on the request path. |
| An entitlement that is stored as a toggle in the dashboard of a flag vendor | **BL3** and **BL4**. 038 has no kind of flag for an entitlement. |
| The provider's SDK, imported and called by domain code | **BL5**. A vendor's SDK is only ever behind the adapter. |
| A webhook from a subscription-management product that is accepted only because of an endpoint credential, with no signature over the body | **BL6**, through 055 AM8. A webhook is verified over the raw body, then recorded, then processed. |
| A reconciliation job that writes rows in the ledger to make the two sides agree | **BL6**. A disagreement is a finding, never a silent write. |

## Choosing, in Order

1. **Must the provider be the merchant of record?** The business answers this
   question once. It is not a technical question, and a repository does not
   decide it. Remove every row that does not match the answer.
2. **Can `catalog.provision` create the products and prices at the provider?**
   BL1 requires an API that creates and archives them. Remove a row that has no
   such API, whatever else it offers.
3. **Does the provider sign its webhooks over the raw body?** BL6 is possible
   only when AM8's first step is possible. An endpoint credential is not a
   signature.
4. **Does it offer hosted checkout or tokenised fields for every payment method
   that the product accepts?** BL5 requires this.
5. **Does the product have allowances that are billed by consumption?**
   Metering affects the choice only in that case. A capped allowance is
   compared with the domain's own record, and it needs nothing from the
   provider.
6. **Where is the subscription data stored?** A self-hosted solution keeps it
   inside the network, and a hosted solution does not.
