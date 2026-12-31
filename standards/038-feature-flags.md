# Feature Flags: The Evaluation Contract, What a Flag Is Not, and Why Every Flag Expires

## Why This Exists

A feature flag separates the deployment of code from its release to users, and
most products adopt flags early. A simple implementation records only the
current value of a flag. It does not record an owner, a type, an expiry date or
a history of evaluations. Five problems follow:

- Old flags accumulate, because nothing states when a flag must be removed.
- Flags are used to decide what a person is permitted to do, which is the
  purpose of authorization.
- Personal data is sent to the flag provider.
- A flag can enable a function by mistake when the provider is unavailable.
- A flag change is trusted as if a previous release ran again.

This standard specifies how a flag is evaluated, declared and removed, and what
its default value is. It also specifies what information an evaluation can use,
and it separates flags from authorization.

**OpenFeature is adopted in full as the evaluation API (FF1).** The
[specification](https://openfeature.dev/specification/) defines the typed calls
and the evaluation context. It also defines the hooks that run around each
evaluation, and the provider interface that connects any flag system. The
OpenTelemetry semantic conventions for feature flags define the event that
records an evaluation (FF8).

## The Rules

### FF1. OpenFeature Is the Evaluation API, and the Provider Is Configuration

Kind: **convention**

**Application code evaluates a flag only through the OpenFeature evaluation
API.** The interface has three parts. They are the typed calls, the evaluation
context and the `Details` result. The *evaluation context* is the information
that the application sends with a call (FF6). The `Details` result contains the
value and the reason for it.

A *provider* is the component that connects the OpenFeature API to the system
that holds the flags. Configuration selects the provider (030 SC3), and the
process sets it once, when it starts. Domain code never imports the provider. A
vendor's software development kit (SDK) is used only as a provider.

The platform does not define its own interface with the same calls. If it did,
somebody would have to write an adapter for the SDK of every vendor. In
OpenFeature's provider model, the vendor supplies the adapter.

| Choice | What this profile requires |
|---|---|
| Provider selection | Configuration selects the provider at start, and the startup log line names it. When no provider is configured, the process runs the no-op provider, which holds no flags. Every flag then has its declared default, and the startup line says so. |
| Evaluation | Every evaluation is typed. When the provider returns a value of another type, the error is `TYPE_MISMATCH` and the evaluation returns the default (FF4). |
| Reasons and error codes | The specification's own lists of values are used without changes. The reasons are `STATIC`, `DEFAULT`, `TARGETING_MATCH`, `SPLIT`, `CACHED`, `DISABLED`, `STALE` and `ERROR`. The error codes are `PROVIDER_NOT_READY`, `FLAG_NOT_FOUND`, `TYPE_MISMATCH`, `TARGETING_KEY_MISSING`, `INVALID_CONTEXT`, `PARSE_ERROR`, `PROVIDER_FATAL` and `GENERAL`. |
| Readiness | The provider is a dependency that the service can operate without (030 SC1 `degraded`). When the provider is unavailable, flags return their defaults, and the service never answers `503` for that reason. |

A *hook* is a function that OpenFeature runs around each evaluation. The
process registers one set of platform hooks when it starts. The set contains
the declaration check (FF2), the context guard (FF6) and the telemetry hook
(FF8). Domain code registers no hooks. As the specification requires, an
evaluation never throws an exception.

### FF2. Every Flag Is Declared in the Repository, and the Declaration Says What Exists

Kind: **convention**

**A flag exists because a declaration for it is committed beside the code that
evaluates it.** One file contains the declarations. It is
`flag-declaration.json`, at the service's root
([`000-platform.md`](000-platform.md) PC7), and it contains an array. Each
entry is validated against
[`flag-declaration.schema.json`](../contracts/feature-flags/flag-declaration.schema.json).

The file is built into the image with the code (010, Build Once). The set of
flags that a release can evaluate is therefore fixed when the release is built.

| Field | Values | What it decides |
|---|---|---|
| `name` | `<area>.<flag>`: exactly two segments, in lowercase `snake_case` | The key that is passed to the evaluation API. It is also the `feature_flag.key` on the span, and the name in a finding of the sweep. The *sweep* is the job that finds overdue flags (FF11). |
| `type` | `boolean` · `string` · `number` · `object` | Which typed call evaluates the flag. |
| `default` | A value of `type` | FF4. What every evaluation returns when the provider does not answer. |
| `kind` | `release` · `operational` · `experiment` | FF3. Which lifetime fields are required, and how long the flag can exist. |
| `scope` | `global` · `tenant` · `user` | Which id is the *targeting key*, the id for which the provider chooses a value (FF6). When a tenant or user flag is evaluated without that id, it returns the default with `TARGETING_KEY_MISSING`. |
| `description` | Text | What `true` turns on, or what each variant turns on. |
| `owner` | The short name of a team or a role | Who is asked when the sweep finds that the flag is overdue. |
| `created` | RFC 3339 `full-date` (020 IP4) | The start of the lifetime that FF3 limits. |
| `expires` | `full-date` | Used only for `release` and `experiment`, and required for both. |
| `review_by` | `full-date` | Used only for `operational`, and required for it. |
| `removal` | Text | Used only for `release` and `experiment`, and required for both. It states the condition under which the flag and its call sites are deleted. |
| `variants` | A list of the permitted values | An `experiment` requires two or more. Any `string` or `number` flag is permitted to have the list. |
| `served_to_client` | Boolean, default `false` | FF7. Whether the set of values that the browser receives includes this flag. |

**The OpenFeature CLI's flag manifest contains only part of a declaration.**
The manifest contains the type, the default and the description of a flag. Code
generation needs those three fields, but they state nothing about the flag's
life cycle. The declaration has the same three fields, under the platform's
names. It adds the owner, the kind, the expiry and the removal condition.

A manifest can be derived from the declaration, so code generation still works.
A provider's own format for defining flags describes **state**, which means the
values that the flags have now. It is an input to the provider, and it is never
the declaration.

The name of a flag has the same form as a permission string (070 RB2), but it
is never a permission. The two sets of names have no member in common. A check
can compare the declaration file with the declared set of permissions. When a
name is in both, one of two errors exists. Either a flag is used as a
permission (FF5), or a dashboard can turn a permission on and off.

**The evaluation of an undeclared flag is a finding.** The platform hook (FF1)
detects a key that has no declaration. It returns the call's default with
`FLAG_NOT_FOUND`, and it reports the key once per process. It never asks the
provider for the value. If a flag exists only in a dashboard, nobody who reads
the repository can see its value.

### FF3. A Flag Has One of Three Kinds, and Every Kind Has an End

Kind: **convention**

| Kind | It is for | It exists until | Lifetime field | Removal |
|---|---|---|---|---|
| `release` | Deploying code while it is off, and turning it on later. Examples are a dark launch, which deploys code that no user can see yet, a rollout, and a preview for each tenant. | The function is on everywhere, or it is abandoned. | `expires`, required | The flag and the unused code path are both removed. The remaining path becomes the ordinary code. |
| `experiment` | Measuring. Two or more variants are assigned to subjects, and a decision is made at the end. | The decision is made. | `expires`, required | The winning variant becomes the code. The record of who saw each variant is kept. |
| `operational` | Changing how a running system behaves without a deployment. Examples are a kill switch, a degraded mode and a rate limit. | No operator could need it any longer. | `review_by`, required | At each review, the flag is kept with a new date, or it is removed. |

**What a tenant has bought is not a kind of flag.** Examples are a plan tier, a
contract term and a seat count. Each of these is an *entitlement*. It is
derived from the tenant's subscription, as the [billing
standard](075-billing.md) BL3 requires. That standard has its own operation
(BL4), which checks the entitlement beside the 070 permission.

One question separates the two: *who changes it?* An engineer or an operator
changes a flag. A payment changes an entitlement. If a flag stays on because a
customer pays for it, its lifetime has no limit. No engineer is permitted to
turn it off.

A flag evaluation returns a value, and a reason from a fixed list. It cannot
say *denied because the plan does not include this, upgrade to that plan*. It
also has no concept of a numeric limit for each billing period. This standard
therefore refuses an entitlement that is declared as a flag, and the billing
standard accepts it.

**`expires` is at most 180 days after `created`.** Some release flags are
planned to exist for longer. Such a flag is, in fact, an operational flag or a
configuration value, and the declaration states which. A repository can lower
this limit, and it can lower the 365-day limit below. It does so in the
**Conventions** section of its `AGENTS.md`. It is not permitted to raise either
limit.

A flag has exactly one kind. A flag that is a kill switch *and* a rollout would
have two lifetimes, and it would satisfy neither. It must therefore be two
flags.

**`review_by` is at most 365 days after the day on which the declaration is
read.** The two limits are deliberately measured from different dates:

- **`expires` is measured from `created`.** A release or an experiment has a
  **limited life**, because the purpose of such a flag is that it ends.
- **`review_by` is measured from *today*.** An operational flag can correctly
  exist for years. The rule therefore does not limit its life. It limits
  **neglect**: the longest time that the flag can exist without another review.

If the limit on `review_by` were measured from `created`, a flag would satisfy
it once and never again. When the limit is measured from the day of reading, a
date that is too distant fails every day. Every extension is then a reviewed
commit.

An annual review matches the way that recurring reviews are scheduled. If a
kill switch that works were reviewed more often, the review would become a
formality. The record would then show a review that nobody performed.

### FF4. Every Boolean Flag Defaults to `false`, and Evaluation Failure Returns the Default

Kind: **requirement**

**The default is the value for which the new function is absent.** For a
boolean flag, that value is always `false`. The name of the flag states what
`true` turns on. Examples are `invoicing.pdf_renderer_v2`,
`search.degraded_mode` and `payments.fraud_bypass`.

A kill switch is named for the intervention, and its default is off. When the
provider is unavailable, the system therefore stays in its normal state and
does not enter its emergency state.

For a `string` or `number` flag, the default is the variant that was released
with the code. A reviewer checks that part of the rule.

**The default at the call site is the declared default.** The evaluation API
requires a default argument in every call. That argument is a second copy of a
value that the declaration already contains. A repository prevents a difference
between the two copies in one of two ways, and both are permitted:

- It generates typed accessor functions from the declaration. The OpenFeature
  CLI generates them from the manifest that FF2 derives.
- A hook reports a mismatch as a finding.

**Every failure returns the declared default and says so.** Examples of a
failure are:

- The provider is not ready.
- The provider does not find the flag.
- The value has the wrong type.
- The targeting key is missing.

Each failure returns the default with `reason: ERROR` and the
specification's error code. The hook adds the span event with `error.type`.
The process logs the first failure of each flag at `warn`.

### FF5. A Flag Is Not Authorization

Kind: **requirement**

**A flag decides whether a function is shown to users or connected in the code.
It never decides whether a subject is permitted to use it.** Under 070, the
server's `check(subject, permission, scope)` runs on every request that reaches
a guarded handler. A *guarded handler* is server code that a permission
protects. The check runs whatever value any flag has.

A flag also does not decide what a tenant has bought. The entitlement check of
the [billing standard](075-billing.md) decides that, and it runs beside the
permission check (BL4).

A guarded handler asks its questions in a fixed order: the release flag, then
the permission, then the entitlement. Each one answers a different question,
and a denial must name the one that refused the request.

- **A flag never appears where a permission is expected.** It does not appear
  in a grant, in a role, or in an argument to `check`. It also does not appear
  in the `permissions` list of the `/me` document ([`060-auth.md`](060-auth.md)
  AU6). A flag in any of these places is an authorization input that is not a
  permission, which 070 RB4 refuses. The set of flag values that the browser
  receives (FF7) is a separate document from `/me`.
- **When the flag is `true` and the permission is denied, the request is
  refused.** Suppose that an implementation serves it because the flag is on. A
  flag dashboard has then become the access-control system. The conformance
  test cases include this case.
- **When the flag is `false` and the permission is allowed, the function is not
  connected.** The route answers `404`, as [`050-http.md`](050-http.md) HA3
  describes. The answer is the same as if the code were not deployed. A person
  who tries many routes then cannot discover a function that is still off.

### FF6. The Evaluation Context Is the Platform's Id Vocabulary, and Nothing Personal Travels in It

Kind: **requirement**

**The provider stores what an application sends to it as targeting context.**
The provider is a backing service with its own retention period. [Factor
IV](https://12factor.net/backing-services) defines a backing service. The
context is therefore closed, which means that only the keys below are
permitted.
[`evaluation-context.schema.json`](../contracts/feature-flags/evaluation-context.schema.json)
defines its shape:

| Key | Value | Role |
|---|---|---|
| `targeting_key` | The public id that the flag's `scope` names. It is the user's id for `user` and the tenant's id for `tenant`. It is absent for `global`. | It is OpenFeature's targeting key, and the `feature_flag.context.id` on the span. It is also the input to the assignment of an experiment. |
| `tenant_id` | The tenant's public id, as defined in 040 OC2. | Rules that apply to a tenant. |
| `user_id` | The user's public id, as defined in 020 IP1. | Rules that apply to a user. It is never an internal key. |
| `environment` | `development` · `test` · `staging` · `production`, spelled as in the document that 090 WC2 defines. | Rules that apply to an environment. They replace the detection of the environment in code, which 030 SC3 forbids. |
| `release_version` | The repository's SemVer version (010, Principle 15). | Rules that turn a flag on at a release. |
| `service` | The service's logical name. | Rules that apply to one service in a repository that contains several. |
| `attributes` | A flat map of attributes that are declared and not personal, such as a plan tier, a region code or a device class. Keys are in `snake_case`, and values are short scalars. | Any other information that a rule needs and that does not describe a person. |

**The context never contains an email address, a name, a phone number, an
address, an IP address, a date of birth, or free text.**

The schema rejects common spellings of keys for personal data, and any value
that contains `@`. For every new attribute, a reviewer still asks: *would this
attribute identify a person if the provider were breached?*

A rule that targets one person targets that person's public id. A public id
identifies nobody outside the service that created it (020 IP3).

The platform hook builds the context from the authenticated identity of the
request and the configuration of the process. Domain code adds attributes, and
it never constructs the ids. The mechanism of 070 establishes the tenant
context, and the hook copies it. The hook never reads the tenant from a header
that a caller controls.

### FF7. Flags Are Evaluated by the Server, and the Browser Receives an Evaluated Set

Kind: **requirement**

**A browser holds no credential for the provider and evaluates no targeting
rule.** It receives the values that the server decided for its session. This
*evaluated set* is the `flags` member of the application configuration, which
the browser fetches from `GET /api/config` when it loads. That configuration is
the third row of the table of sources in
[`090-web-client.md`](090-web-client.md) WC2.

[`evaluated-set.schema.json`](../contracts/feature-flags/evaluated-set.schema.json)
defines the shape of the set. It contains the name and the value of each flag,
and the instant of evaluation. The server evaluates the set with the session's
subject as the context. The set contains only the flags that are declared
`served_to_client`.

The bootstrap document of WC2 is anonymous, and it contains only global flags.
Its `features` map is rendered before a subject exists. The map therefore
contains booleans with `scope: global`, and no flag that has a tenant or user
scope.

When a flag changes during a session, the change takes effect at the next load.
It can also take effect at a refresh that the browser performs. The
repository's **Conventions** section states what triggers that refresh.

The server still enforces every flag that the browser reads. The route behind a
hidden button evaluates the same flag and runs the same permission check (FF5).
This is necessary because anybody can edit the evaluated set in their own
browser.

### FF8. Every Evaluation Is Observable on the Span, and None Is a Log Line at Volume

Kind: **convention**

**The platform hook records every evaluation on the span of the request or job
that evaluated the flag.** The record is the OpenTelemetry
[`feature_flag.evaluation`
event](https://opentelemetry.io/docs/specs/semconv/feature-flags/feature-flags-logs/).
The event contains these attributes:

- `feature_flag.key`.
- `feature_flag.provider.name`.
- `feature_flag.context.id`, which is the targeting key.
- `feature_flag.result.value`, for scalar types.
- `feature_flag.result.variant`, when the provider names a variant.
- `feature_flag.result.reason`.
- `error.type`, when the reason is `ERROR`.

The span already identifies the trace and the tenant (040 OC1, OC2). Each
decision can therefore be connected to its request without a second correlation
scheme.

**The process never writes a log line for each evaluation.** Such a line would
contain nothing that the span event does not contain. It would also cost
additional storage for every request that evaluates a flag. Only three things
are logged, and each log line has the flag's name in a field:

- The provider that was selected at start.
- The first failed evaluation of each flag in each process (FF4, at `warn`).
- A change of a flag's value that the provider pushes to the process.

The evaluation context is never logged. Evaluations are counted by
`feature_flag.key` and `feature_flag.result.reason`. When the provider is
unavailable, the count for `ERROR` therefore rises suddenly.

### FF9. Flag State Lives With the Provider, and the Provider Is Attached by Configuration

Kind: **convention**

**The provider holds the values of the flags. The declaration states which
flags exist (FF2).** Configuration names the provider, as factor IV requires.
The provider is **an off-the-shelf flag service**, which means an existing
product that the team does not write. It can be the owner's or a vendor's, and
it can be self-hosted or hosted. The repository's **Conventions** section names
it.

The flag service holds the state. A change takes effect at the service's
propagation interval, without a deployment. This arrangement suits every flag
that changes at run time: rollouts, experiments, kill switches and degraded
modes. The acceptable solutions list,
[`solutions/038-feature-flags.md`](../solutions/038-feature-flags.md), covers
the choice of provider.

**A flag whose value is part of the release is not permitted.** Custom code
that makes such a flag work is also not permitted. The usual form of this idea
stores the flag values in a committed file, and environment variables override
them in each environment. It is refused for three reasons:

- **A value that cannot change without a deployment is not a flag.** Flags
  exist to separate the deployment of code from its release. A value that needs
  a deployment to change is therefore configuration, and 030 SC3 already
  specifies configuration completely.
- **A team that builds it must also specify it.** The team has to define a file
  format and a syntax for overrides. It has to define an order of precedence
  and a rule for reloading. It also has to write a package of typed accessors
  for each language in use, and a test suite for all of these. Flag services
  that already exist solve this problem, and a new solution would be worse. 000
  PC1 refuses exactly this kind of work.
- **It is a second flag system.** Suppose that one service of a product reads a
  file and another uses a flag service. The product then has two answers to the
  question *where is the value of a flag stored?* FF1 exists to prevent that
  failure.

The first flag of a product therefore costs the product a backing service. A
product that does not accept this cost does not get a cheaper flag. It has
configuration, and it must use that name.

No process holds a provider credential that belongs to another service (000
Terms, *credential*). Several services can share one flag service in the same
way that they share a mail relay. Each service connects with its own
credential.

### FF10. An Experiment Assigns Deterministically, Records Exposure Once, and Ends With a Decision

Kind: **convention**

**The assignment of a variant depends only on the flag name and the targeting
key.** It is a hash of those two values only. The same subject therefore sees
the same variant on every evaluation, on every replica, and after every
deployment. If each evaluation chose a variant at random, the results could not
be analysed.

**Exposure is recorded once for each subject in each experiment.** *Exposure*
means that a subject was served a variant. It is recorded the first time that
this happens, and never for each evaluation. The record is an
`experiment.exposed` event, as [`055-messaging.md`](055-messaging.md) AM1
defines events. It is produced through the outbox, and it contains the
subject's public id and the variant. The code calls the OpenFeature tracking
API to record it, and the analysis store consumes the event.

**An experiment expires with a decision recorded in its `removal` field.** The
decision is a code change. The winning variant becomes the code, and the flag
and its `variants` are removed. To extend an experiment, write a new
declaration with a new `created` date. It is reviewed as a new declaration.

### FF11. A Flag Is Removed in One Change, and the Sweep That Finds an Overdue One Is a Job

Kind: **convention**

**A flag is complete when it has been removed.** The removal is one change. It
deletes the declaration, every call site, and the code path that can no longer
run. The repository then never contains a declaration that no code evaluates,
or a call site that has no declaration.

**The sweep is a periodic job named `flags.sweep`.** It is declared as
[`057-jobs.md`](057-jobs.md) JB3 requires, with the values `periodic` ·
`single_flight` · `short` · `idempotent`. It has a `stale_after` value, as JB8
requires, so a sweep that stops running is itself a finding. The job reads the
declaration file that the process was built with. It compares `expires` and
`review_by` with the current date.

The sweep reports each overdue flag with its name, its owner and its removal
condition. The report goes to the log at `warn`. It also goes to the
repository's issue tracker, when one is configured.

The same comparison runs as a CI check on every pull request that changes the
file. An overdue flag therefore fails a change that could have removed it.
Neither the sweep nor the CI check removes a flag. Without them, old flags
accumulate and nobody notices. With them, each overdue flag becomes a named
task for its owner.

### FF12. A Flag Change Is Not a Rollback, and Every Path of a Flag Is Tested

Kind: **requirement**; the record of state changes: **convention**

**A flag change does not run a previous release.** The current release
continues to run, and the flag selects another path in it.
[`029-rollback.md`](029-rollback.md) RK1 keeps the word *rollback* for a
deployment of the previous release. The difference is what has been proven. The
previous release ran in production with real data. The path that a flag selects
is code in the current release, and it has perhaps never run.

**While a flag is declared, the product's tests run every path that it
selects.** A boolean flag has two paths. A flag with variants has one path for
each variant. The tests are part of the product's own suite, so they run
against the current code and the current schema at every build.

An operational flag is the most important case. The emergency path of a kill
switch runs only during a failure. When no test runs that path, its first run
is in production, during an incident, on data that it has never processed.

**The provider keeps the state of a removed flag for one more release.** FF11
removes a flag from the repository in one change. The rollback target of that
release still evaluates the flag (029 RK2). Suppose that the provider deleted
the flag at the same time. The target then receives the default, `false`, and
it runs the path that the product had stopped using. The state is deleted from
the provider after the next release is deployed.

**A flag name is declared once.** After a flag is removed, its name is never
declared again with another purpose. A process that was built from an older
release would evaluate the new flag with the meaning of the old one.

**The provider records each flag change, with its author and its time.** An
operator reads this record beside the record of deployments (029 RK6). A flag
change takes effect in every instance within the provider's propagation
interval, and no pull request shows it. The provider's record is then the only
evidence that the change happened.

## Classifying a Flag

| Proposed flag | Kind | Scope | Why |
|---|---|---|---|
| Turn on the new PDF renderer for one tenant, and then for all | `release` | `tenant` | Two code paths exist until the old one is removed. The flag expires when the rollout ends. |
| Show the redesigned checkout to ten percent of users, and measure conversion | `experiment` | `user` | The variant is assigned by a hash of the user id. Exposure is recorded once. The flag expires with the decision. |
| Stop calling the fraud provider if its service degrades | `operational` | `global` | It is an operator's intervention. `payments.fraud_bypass` defaults to `false`, and it is reviewed every year. |
| Show the beta banner in staging only | `release` | `global` | The provider holds a rule on `environment`. That rule replaces `if (env === "staging")` in the code. |

## The Artifacts

000 PC3 requires each contract to be stated in files. The files for this
standard are under [`contracts/feature-flags/`](../contracts/feature-flags/):

- **`flag-declaration.schema.json`** defines the declaration of FF2, with the
  conditional requirements of FF3.
- **`evaluation-context.schema.json`** defines the closed context of FF6.
- **`evaluated-set.schema.json`** defines the document of FF7, which the
  browser receives.
- **`corpus.json`** contains the conformance test cases. Its parts are
  `declarations`, `contexts`, `evaluated_sets`, `evaluation`, `gating`,
  `experiments` and `expiry`.
