# Acceptable Solutions: Feature Flags

This is the acceptable solutions list for
[`standards/038-feature-flags.md`](../standards/038-feature-flags.md).

## What Adopting a Solution Does and Does Not Do for You

A flag system implements one rule, and part of two others. The remaining eight
rules are the repository's own work, whichever solution it adopts.

A *provider* is the component that connects the flag system to OpenFeature, the
evaluation API that FF1 requires.

| Rule | What an adopted solution supplies | What the repository must still do |
|---|---|---|
| FF1 | The **OpenFeature SDK for the language** supplies almost everything. It has the typed calls, the `Details` result, the unmodified lists of reasons and errors, and the hook mechanism. It also has the no-op provider, which FF1 makes the default when nothing is configured. A **provider** supplies only the connection to the state of the flags. | Select the provider from configuration (SC3). Write the startup line. Register the platform's set of hooks. Report `degraded` on the readiness endpoint when the provider is down. |
| FF2 | Nothing. A provider's format for flag definitions describes **state**, never the declaration. | Write the declaration file and validate it. Write the `FLAG_NOT_FOUND` hook. Keep the names of flags different from the names of permissions. |
| FF3 | Nothing. No provider has three kinds of flag with a lifetime field. | All of it. |
| FF4 | The default argument of the SDK returns the declared default on every failure path. The repository therefore gets the fail-closed part without work. The exception is an evaluation boundary that intercepts errors and returns its own answer. | Follow the `false` rule and the naming rule. Make the default at the call site equal to the default in the declaration. |
| FF5 | Nothing. An adopted system makes this rule easier to break. After one refactoring, a dashboard's targeting of individual users can become the only thing that stops a request. | Run the 070 check and the 075 entitlement check in every guarded handler. |
| FF6 | The SDK supplies the shape of the context. The place where the provider runs decides which data leaves your network. The solutions in the list below differ in that risk. | Define the closed vocabulary. Write the guard hook. Judge each new attribute. |
| FF7 | A **server-side** SDK. The set of evaluated flags reaches the browser through the configuration route that the web client already fetches. | Evaluate the set and give it the required shape. Keep every provider credential out of the browser. |
| FF8 | The OpenFeature contrib repositories contain OpenTelemetry hooks for several languages. The hooks emit the semantic conventions that FF8 adopts. Verify that a hook exists for your language, at the version that you pin. | Register the hook. Write no log line for each evaluation. |
| FF9 | The service that FF9 requires. | Name the service in **Conventions**. Attach to it with the service's own credential. |
| FF10 | A percentage rollout. It is **admitted only if assignment is a hash of the flag name and the targeting key**. Check which input the vendor uses for assignment. When a provider assigns at random again for each evaluation, the results cannot be analysed. The OpenFeature tracking API is the call that records an exposure. | Send the exposure event through the outbox, once for each subject. Make the decision when the experiment expires. |
| FF11 | Nothing. A vendor's dashboard of stale flags is a second inventory. It is not the sweep. | Write the `flags.sweep` job and the CI check over the declaration. Remove a flag in one change. |
| FF12 | A flag service that keeps a history of changes supplies the record of who changed a flag and when. Verify that the history exists, and how long the service keeps it. | Write the tests that run every path of each flag. Keep the state of a removed flag for one more release. Never declare a removed name again. |

## The Two Ways to Satisfy FF1, and Why One Is Preferred

**Route A: a provider package for each language.** The vendor publishes an
adapter, and you configure it. Before you adopt one, verify that a provider
exists for *every* language that the repository uses. It must run on the server
side, at the version of the SDK specification that you pin.

Verify also who maintains the provider. When volunteers maintain a provider, it
depends on a small number of people, who can stop. When it is behind the
version of the specification, that delay becomes a defect in your product.

**Route B: OFREP, the OpenFeature Remote Evaluation Protocol.** The flag
service implements a standard HTTP contract. An OFREP provider from the
community connects to it. Such a provider exists for several of the languages
that have an SDK, so confirm that yours is one of them. The product then
depends on no vendor's adapter at all.

**Prefer this route wherever the solution supports it.** It is the only route
that makes FF1's statement "the provider is configuration" literally true. To
change the vendor, a team changes a URL and a credential. It does not replace a
package in every service. This route also removes all the verification that
Route A needs, and those facts become out of date faster than any others.

## The Default Solution

**When a product needs feature flags, it uses an existing flag service, and it
does not build one.** This is the complete default. This list only states which
services are known to work.

A team can be tempted to start small, with values in a file and overrides. FF9
refuses this. It is a flag system that the team writes itself, and all the work
of specifying it still has to be done.

A repository therefore does not decide how small its first version can be. It
decides first whether it needs flags, and two answers are possible:

- **This product does not need flags.** Most products do not. Such a product
  has configuration under SC3. It says so and stops, and nothing on this page
  applies to it.
- **This product needs flags.** It then runs a flag service from the table
  below.

**One choice remains open, between a self-hosted service and a hosted one.**
This list recommends neither. A self-hosted service keeps the evaluation
context of FF6 inside the network. A hosted service has a dashboard that people
who are not engineers can use, and somebody else operates it. The table
contains both.

## The List of Solutions

The languages that each provider supports are the facts on this page that
change fastest. Before you adopt a solution, check the [list of the OpenFeature
ecosystem](https://openfeature.dev/ecosystem/) for the languages that you use.

| Option | FF9 shape | OFREP | Provider maintained by | Notes against 038 |
|---|---|---|---|---|
| **flagd** | Flag service | Yes | The OpenFeature project itself | This is the project's own flag daemon, which is a program that runs continuously in the background. It develops together with the specification. Its state comes from files or over gRPC, and it is a running service in both cases. The file is what the operator gives to the daemon. It never contains flag values that are shipped inside a release, which FF9 refuses. |
| **GO Feature Flag** | Flag service | Yes | Vendor | A self-hosted relay. When checked, the vendor itself maintained providers for many languages. |
| **Flipt** | Flag service | Yes | Vendor | Self-hosted or hosted. It implemented OFREP early. |
| **Flagsmith** | Flag service | Verify | Vendor | It can be self-hosted or hosted. The vendor is a founding member of OpenFeature, so it is unlikely to neglect the provider. |
| **GrowthBook** | Flag service | Verify | Vendor | It can be self-hosted. The reason to choose it is experimentation (FF10), and not flags alone. |
| **Unleash** | Flag service | Verify | **Community** | It can be self-hosted. When checked, this vendor had the weakest commitment to a provider of its own in this list. The community maintains the providers, so this entry can become out of date sooner than the others. |
| **LaunchDarkly** | Flag service (hosted) | Verify | Vendor | The providers support considerably fewer languages than the vendor's own SDKs, and most of them are for the server side. Verify your languages first. FF7 means that the missing provider for the browser costs you nothing. |
| **ConfigCat** | Flag service (hosted) | Verify | Vendor | The vendor took over the maintenance of the providers from the community before the check. |
| **DevCycle** | Flag service (hosted) | Yes | Vendor | It supports the server, the client and OFREP. |
| **Split** | Flag service (hosted) | Verify | Vendor | It has providers for several languages. Verify yours. |

"Verify" in the OFREP column means that nobody confirmed the protocol for that
option when it was checked. It does not mean that the option lacks the
protocol. Check this before you let it decide your choice.

## Solutions That 038 Refuses, and the Rule That Refuses Each

| Solution | Refused by |
|---|---|
| A vendor's client-side SDK that evaluates targeting rules in the browser | **FF7**, because the browser receives values, never rules. **090 WC1** also refuses it, because it puts a provider credential in the bundle. |
| A vendor's SDK that domain code imports and calls | **FF1**. A vendor's SDK is only ever a provider, behind the evaluation API. |
| A flag that exists in the vendor's dashboard and in no declaration | **FF2**. The evaluation returns the declared default with `FLAG_NOT_FOUND` and reports it, whatever value the provider has. |
| A vendor's targeting of individual users that decides whether a subject is permitted to do something | **FF5**. The 070 check runs, whatever the flag returned. |
| An email address or a name that is sent as a targeting attribute, to make a rule easier to read | **FF6**. The context is closed, and the schema rejects the attribute. |
| The stale-flag dashboard of an adopted system, in place of the sweep | **FF11**. The finding must reach the owner and the repository's tracker. It must come from the declaration that the release was built with. |
| A flag, in any provider, that represents what a tenant has bought | **FF3**, and the [billing standard](../standards/075-billing.md) BL3. A payment changes an entitlement, and an engineer does not. An entitlement therefore has no flag lifetime. The operation of the billing standard checks it, beside the permission. |

## Choosing, in Order

1. **Does the solution support OFREP?** If it does, use Route B. Questions 2
   and 3 are then mostly unnecessary.
2. **Does a server-side provider exist for every language that this repository
   uses?** FF7 removes the browser from this question. The browser is where the
   fewest providers exist.
3. **Who maintains that provider, and for which version of the specification?**
4. **Where does the evaluation context go?** A self-hosted service keeps the
   data of FF6 inside the network. A hosted service does not, so the review of
   each attribute becomes more important.
5. **What input does the assignment hash?** This question applies only when the
   product uses FF10. When a rollout assigns at random again for each
   evaluation, its results cannot be analysed.
