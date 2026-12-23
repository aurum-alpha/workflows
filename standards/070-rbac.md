# Authorization: the RBAC model, its operations, and its decision corpus

## Why this exists

Authorization decides what a person is permitted to do. In role-based access
control (RBAC), a *role* is a named set of permissions, and a person receives
permissions through the roles that they are granted.

RBAC systems that are built independently **agree on more than they differ**.
Permissions are a closed set of `resource` and `action` pairs that are declared
in code. Each grant of a role applies within one organisational unit. The
systems differ on a few choices, such as whether roles are stored in code or in
the database, and whether wildcard permissions are allowed. Without a standard,
each new product makes those choices arbitrarily.

This standard records the common design, makes the remaining choices, and
states the failure that each rule prevents. A product can implement it in any
language, and one set of test cases verifies every implementation.

## The rules

### RB1. Permissions are a closed set, declared in code

Kind: **convention**

Every permission an application recognises is declared in one place in source.
That place is an enum, a constant set, or whatever the language offers, and
that declaration is the complete list. **A permission that is not in the set
does not exist**, and a check against an undeclared permission is an error
rather than a denial.

The property it buys is that *what can be granted* is answerable from the
repository, reviewable in a diff, and impossible to typo into existence.

The distinction that matters and is easy to lose: **the set of permissions is
standard in its shape and application-specific in its contents**. An
invoicing product has `invoice.approve` and a recruiting product does not. What
this standard fixes is the shape, the semantics and the operations, not the
vocabulary.

#### Why the set is code and cannot be data

The root reason, from which the rest follow: **a permission is one half of a
pair, and the other half is a line of code**. `invoice.approve` means nothing
unless somewhere a handler is guarded by
`check(subject, "invoice.approve", scope)`. The declaration and the call site are
the same fact written twice. **You cannot add a permission at runtime because
you cannot add the code that honours it at runtime**.

Three consequences, each a failure that only appears when the set is data:

- **The declaration and the call site drift apart, silently**. A permission
  added without its call site is inert: an administrator grants it and
  nothing changes, with no error to see. Code that checks a permission the
  database has not got denies everyone. When the set is compiled in, the
  check and the declaration ship as one artifact and cannot disagree.
- **A typo becomes a denial rather than a build failure**. A language enum
  is the form that catches it. `Permission.INVOICE_APPROVE` misspelled does
  not compile. `'invoice.aprove'`
  in a row fails at check time and looks identical to a correct refusal. A
  code symbol can also be found by search, so an auditor sees every call
  site and every permission declared and never checked.
- **A new permission is a new capability, and that is a security review event**.
  Adding one expands what the system can be instructed to do. As a diff, someone
  approves it. As an `INSERT`, nobody does. The set of things a system can
  authorize must not be editable by anyone holding database access or an admin
  screen.

#### A permission is a type, and a program names it by symbol

**A permission has its own type in every language, and a call site names it by
a symbol**. An application declares each permission once, in one file, in the
form its language offers:

| Language | The declaration | A call site |
|---|---|---|
| Go | `const InvoiceVoid rbac.Permission = "invoice.void"` | `permission.InvoiceVoid` |
| TypeScript | an `as const` object, whose values are the permission union | `permission.InvoiceVoid` |
| PHP | a string-backed enum that implements the module's interface | `Permission::InvoiceVoid` |

- **The platform module takes that type, and never a plain string**. This
  covers a guard, a check, a role and a store.
- **Text becomes a permission only where it enters the program**: a request
  body, a database column, or a framework that passes text. The conversion
  there refuses text that is not RB2's shape.
- **The set answers whether a permission exists**, and it lists every one. A
  conversion checks the shape, and the shape does not prove that the
  application declares the name. So text from outside is checked against the
  set as well.
- **A permission's text appears in the declaration and nowhere else**. Some
  type systems accept a string literal where the type is expected. There, a
  check in CI reports the literal.

A string argument accepts any string, so a misspelling reaches the check at
runtime. A symbol makes it a build failure, and a search for the symbol finds
every call site.

### RB2. A permission is `resource.action`

Kind: **convention**

Lowercase, `snake_case` within each segment, a single dot between them:
`invoice.approve`, `candidate_process.advance`, `purchase_order.void`. A name
matches `^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$`.

**The dot rather than a colon, for a reason that is not taste**. Scope
references in RB5 are `type:id`, such as `tenant:acme` and `job:8fK2mQ`. Using
a colon in both would give one separator two meanings in one system, and the
first ambiguous string is the one nobody notices. Reserving `:` for scope and
`.` for permission keeps every identifier parseable on sight.

Two segments, never three. A three-part permission is a resource that has not
been named: `system.dashboard.view` is `system_dashboard.view`. Writing it the
second way keeps the check a simple equality rather than a prefix question.

**The resource names the object the act is done to**. `lead.review` is an
act done to a lead, so a lead is the object its check is decided against.
It is also the object a condition of RB11 is evaluated on. A permission named
after a process rather than its object is renamed before it takes a
condition. A conflict a CRM sync raises is reconciled on a lead, so the
permission is `lead.reconcile_crm` and not `crm_sync.reconcile`.

### RB3. A role is a named set of permissions, and every permission in it is real

Kind: **trade-off**; only declared permissions: **requirement**

Roles can be **declared in code** or **stored as data**. Code means a closed
enum, reviewable in a diff, with no migration to change. Data means a tenant
can define its own. Both are admitted. A repository states which in its **Conventions**, and most
products want some of each.

Whichever it is, one rule holds: **a role can contain only permissions from
RB1's declared set, and that is validated at write time**. A stored role with a
typo'd permission grants nothing and says nothing. The failure surfaces later
as a person who cannot do something everyone believes they can.

**Roles do not nest and do not inherit**. A role that needs what another role
has lists the same permissions. Inheritance turns *what can this person do*
into a graph traversal, and the answer stops being readable from the role's own
definition. The duplication it would remove is duplication a reviewer can see.

#### A role entry is a permission, with or without conditions

A role entry is a permission, held unconditionally or with conditions. The
conditions are any-of groups of all-of conditions, and RB11 defines them.
`queue_item.act when (owner) or (assigned)` is one entry with two groups.
`lead.review when (owner and recent(P5D))` is one entry with one group of two
conditions. An entry with no conditions is unconditional.

**A role holds a permission once**: unconditionally, or with its groups. Two
entries for one permission would make the decision depend on which entry was
read. That is the evaluation-order problem RB6 refuses negative grants for.

The write-time validation covers the conditions too, and anything else is
refused:

- **A condition is declared on the permission's resource** (RB11). A
  condition on another resource names a property the object does not carry.
- **A parameter fits its operator**. `within` takes one ISO 8601 duration,
  and the other operators take none.
- **A permission appears in the role once**.

A stored role that broke one of these would decide nothing the way its author
read it.

#### Why data is safe here when it was not for permissions

**A role introduces no capability. It composes capabilities that already
exist and are already enforced**. So the blast radius of a role invented at
runtime is bounded, exactly and by construction, by the permission set. **It
is RB1 that does the bounding. The code-defined permission set is precisely
what makes runtime roles safe**. Relax RB1 and this rule becomes indefensible
with it.

- **Multi-tenancy makes code-only roles impossible, not merely awkward**. Tenant
  A's roles are not tenant B's, and roles are the customer's organisational
  structure. The alternatives are a source enum holding the union of every
  customer's org chart, or a build per tenant. Neither is a real option.

#### Which roles still belong in code, and why

Some roles are declared in source, and **the reason is seeding, never checking**.
RB4 forbids code from consulting a role name at all. A product declares system
roles so that it ships working and can be recovered, not so that anything can
branch on them.

- **Bootstrap and recovery**. A fresh database has no roles and no
  administrators, and something must grant the first person their access. If
  every administrative role is data, deleting or misconfiguring them locks
  everyone out. A code-declared role is a floor nobody can remove.
- **A sane default**. A product ships with a small set of workable roles rather
  than an empty list and an instruction to invent one.
- **Roles that cross tenants**. A platform administrator or a support engineer
  belongs to no tenant, so no tenant is permitted to define or edit them. Code
  is where a tenant administrator cannot reach.

Two rules follow, and both are enforceable:

- **A role's origin is `system` or `tenant`, spelled that way everywhere**: in
  a stored role, in the corpus and in every implementation. A system role is
  the one declared in code.
- **A system role is not editable or deletable by a tenant**. It is the recovery
  floor, and a floor a tenant can remove is not one.
- **A tenant-defined role is not permitted to take the name of a system role**.
  Otherwise a lookup by name stops having one answer, and seeding, migration
  and display all do look roles up by name.

### RB4. Code never branches on a role name

Kind: **requirement**

**The authorization system does not know what roles are called and must not
learn**. No conditional, no route guard, no feature check, no report filter asks
*is this subject an administrator*. Every one of them asks
`check(subject, permission, scope)`.

A role name appears in code in exactly two places, and neither is a decision.
They are the **seed definition** of a system role, and **display**, showing a
person what they are. Anywhere else, the name has become an authorization input
and RB1 through RB3 have been routed around.

`if role == "admin"` is the shortest thing to type and it works on the day it
is written. Three things it breaks:

- **It asks the wrong question, and denies people who plainly qualify**. A
  role is a bundle of capabilities, not a capability; the code only ever needs
  to know whether the subject holds the permission. A tenant defines its own
  role carrying every permission the operation needs, and the branch refuses
  it anyway, because the name does not match.
- **It makes editing a role's permissions do nothing**. The whole point of a
  role as a set is that changing the set changes what its holders can do. A
  name branch is not reading the set. So an administrator edits the role, sees
  the change saved, and the behaviour does not move.
- **It makes `permissionsFor` untrue, exactly as a wildcard does, and the
  corpus cannot see it**. A gate that is not a permission gate does not appear
  in the list. So the `/me` document of [`060-auth.md`](060-auth.md) AU6
  describes a subject who can do more or less than it says.
  [`decisions.json`](../contracts/rbac/decisions.json) evaluates `check`, and
  a role-name branch is an authorization decision it cannot judge.

And where roles are tenant-editable data, a name branch is **code depending on a
row a customer can rename or delete**.

#### The cases that look like exceptions

A feature flag is not one of them. A flag decides whether a capability is
wired or shown, never whether a subject is allowed
([`038-feature-flags.md`](038-feature-flags.md) FF5).

*"But I need to notify the billing contact."* That is not a role check.
Treating it as one is how the anti-pattern arrives wearing a reasonable face.
It is one of two things:

- A **permission**, `billing.receive_notices`, if any number of people can
  hold it, or
- an **explicit assignment** on the tenant record, a `billing_contact` field
  naming one user, if exactly one person holds it.

Both are better than a role lookup, and the second is better than inventing a
permission for a singleton. The test is whether you are asking *is this person
permitted to do X* (a permission) or *who is our X* (a field).

### RB5. A grant binds a subject to a role within a scope

Kind: **convention**

```
Grant { subject, role, scope }
```

**Scope is `global`, or a `type:id` pair**: `tenant:acme`, `company:8fK2mQ`,
`job:V1StGX`. The application declares which scope types exist and how they
contain one another. The standard fixes the shape and the containment
*algorithm*, not the hierarchy.

That split is deliberate. A product serving one organisation at a time has a
two-level scope (system, organisation). A platform serving agencies that each
hold companies has three (platform, agency, company), with agencies containing
companies. A standard that named the levels would fit one and force a fiction
on the other.

**A session acts in one grant, and that grant fixes the scope**. The session's
active grant names a role and a scope. Every check in that session is decided
against that one grant. The active grant travels with the subject as an
argument to `check`, never as ambient state.

**Containment: the active grant at a containing scope satisfies a check at a
contained one**. An active grant at `tenant:acme` satisfies a check at
`job:V1StGX` when the application declares that job as within that tenant.
`global` contains everything. A route is permitted to name a scope the active
grant contains, and never one outside it.

Two things are product choices, declared in a repository's **Conventions**. The
first is whether a subject holds more than one grant. The second is whether the
active grant changes inside a login session. A subject holding several grants
acts in one of them at a time. [`060-auth.md`](060-auth.md) AU8 states what a
change of the active grant does to the session record.

### RB6. Deny by default, one grant at a time, and no permission means "everything"

Kind: **requirement**

**Deny by default**. No grant means deny. There is no "allow unless denied."

**A session acts in one grant, and the effective permission set is that grant's
role's set**. Grants are never combined. A subject holding several grants acts
in one of them, and changes which one by an act of their own.
`permissionsFor` returns that one role's complete enumerated set.

Three properties follow, and together they are the reason for the rule:

- **What a subject can do right now is readable from one role definition**. A
  computation over a set of grants has its result in no reviewable place.
- **An act names the capacity it was done in**. The decision of RB8 names one
  grant and one role, so an audit row can state which capacity the person used.
  The row carries it in its `decision` member ([`080-audit.md`](080-audit.md)
  AE2).
- **A person acting in two capacities at once is refused by construction**. An
  auditor grant and an administrator grant in one request is the combination a
  separation of duties exists to prevent.

**There are no negative grants**. Deny rules make the outcome depend on
evaluation order, which makes two correct-looking implementations disagree.
They also make the corpus below impossible to write, since there would be no
single right answer to compare against.

To remove access, remove the grant.

**No wildcard is expanded at check time, and no permission grants any other**.
The failure has a recognisable shape: a check that short-circuits on
`system.admin`, on `system.*` and on `*`, tested in three places with slightly
different conditions. That is three ways to say "everything", any one of which
silently defeats every other rule in this document.

The cost of that is not only the bypass. It makes `permissionsFor` **lie**: a
subject holding `*` has every permission and the list enumerates none of them.
So the `/me` document of [`060-auth.md`](060-auth.md) AU6 tells the client
something untrue, and the interface renders the wrong screen.

A role that needs everything **enumerates everything**. A `SUPER_ADMIN` role
written this way runs to many lines, listing every permission it holds. That
is verbose and it is honest. The
verbosity is a feature: adding a permission to the system does not silently add
it to the superuser.

**A wildcard is not a valid permission string anywhere**. Not in a declaration,
not in a stored role, not as an argument to `check`, and not as authoring
shorthand a tool expands later. There is no place in the system where `*`,
`system.*` or `invoice.*` is accepted.

Authoring shorthand is the tempting exception. A role authored as "every
permission on `invoice`" has two possible behaviours. Either it re-expands on
load, and silently gains whatever was added to the code since, which is the
superuser problem returned by another door. Or it freezes at definition and
quietly stops meaning what it says. **A rule that admits an implicit form has
an implicit form**, and the only version of this rule that holds is the flat
one.

### RB7. `check` is a pure function of its arguments

Kind: **convention**

```
check(subject, permission, scope) → Decision
```

**The scope is an argument, never ambient state**. The active grant is an
argument in the same way, carried with the subject. The same subject, active
grant, permission and scope produce the same decision every time.

The failure it prevents has a shape: a check that reads an *active context*
from session state rather than taking it as an argument. That context is the
organisation the user last selected. Two consequences follow, and both are the
kind that survive a long time:

- **The answer depends on where the user last clicked**. The same call, for the
  same user and permission, returns differently depending on session state that
  the caller did not pass and cannot see.
- **The permission cache keys on `userId` and the permission alone**, with no
  scope in the key. A permission cached as allowed in one organisation is
  returned as allowed in the next. That is a cross-tenant authorization result,
  produced by a cache key. No test that exercises one tenant at a time will
  ever show it.

A pure `check` makes the second impossible by construction. It also makes the
[`decisions.json`](../contracts/rbac/decisions.json) corpus writable at all.
*Given these grants, this check returns deny* has no meaning if the answer also
depends on state the case cannot state.

**A permission held with conditions is checked against an object**. The
object check is `check(subject, permission, scope, object, now)`. It stays a
pure function, because the object and the instant are arguments like the
rest. It reads no clock and no store. The same arguments give the same
decision every time, which is why the corpus can state `now`.

#### The operations

| Operation | Semantics |
|---|---|
| `check(subject, permission, scope) → Decision` | The primitive. Deny by default. A permission held with conditions is refused with `object_required`. |
| `check(subject, permission, scope, object, now) → Decision` | The object check. Everything the primitive decides, then the object's tenant and the role entry's groups (RB11). The one authority on an object. |
| `constraint(subject, permission, scope, now) → Constraint` | Optional. The same conditions as a predicate a store applies to a list that pages or counts: unconditional, an OR-of-ANDs over declared properties, or deny. A query optimization that agrees with the object check, never part of the decision (RB11). |
| `checkAny(subject, permissions[], scope) → Decision` | Allowed if any one is. |
| `checkAll(subject, permissions[], scope) → Decision` | Allowed only if every one is. |
| `permissionsFor(subject, scope) → permission[]` | The active grant's role's set, complete and enumerated, with each conditional permission's groups reported beside it. Feeds `/me`. |
| `rolesFor(subject, scope) → role[]` | For display, and for an admin screen. |
| `grant(subject, role, scope)` / `revoke(subject, role, scope)` | Administrative. Both are audited events. |

`checkAny` and `checkAll` exist because a codebase without them writes the
loop by hand and gets it wrong somewhere.

**Both refuse an empty list**, with the denial reason `no_permissions_requested`.
Every permission in an empty list is held, so `checkAll([])` written naively
allows. A guard that allows everything it is put in front of is not a guard.
The empty list is a call site that forgot to say what it was checking. The
answer to that is a refusal it can see, never a pass it cannot.

### RB8. A decision carries its reason

Kind: **convention**

`check` returns a **Decision**, not a boolean. It carries the outcome, and
*why*: which grant and which role satisfied it, or that none did.

A denial that cannot say why is the reason-giving failure of
[`030-service.md`](030-service.md) SC2, on the surface where it matters most. It
is also the difference between an audit trail worth keeping and a log of the
word `false`.

The reason is what an application logs and what an administrator reads on a
support call. It is never returned to an unauthorised caller. The audit row
of a refused act carries it in `decision.denial`
([`080-audit.md`](080-audit.md) AE3). The
[`050-http.md`](050-http.md) HA3 envelope that reaches the client says the
request was refused, and the reason stays in the log.

**A denial carries one of eight reasons**, and every implementation names them
the same way. An allowance carries the grant and the role that satisfied it.

| Reason | The denial |
|---|---|
| `no_active_grant` | The session acts in no grant, so nothing can be held. |
| `invalid_scope` | The scope asked about is not `global` and not `type:id`. |
| `scope_not_contained` | The active grant's scope does not contain the scope asked about (RB5). |
| `permission_not_held` | The active grant's role does not carry the permission. |
| `undeclared_permission` | The permission is not in RB1's set. |
| `no_permissions_requested` | `checkAny` or `checkAll` was asked about an empty list (RB7). |
| `condition_not_met` | The role holds the permission with conditions, and no group holds for the object (RB11). |
| `object_required` | The role holds the permission with conditions, and the check named no object. It fails closed (RB11). |

Two of them are also errors. RB1 makes a check against an undeclared
permission an error rather than a denial. A scope that is not a scope is the
same kind of mistake. So those two calls return an error, and the decision
returned beside it carries the matching reason. A caller that reads only the
error learns it asked a malformed question; a log that reads the decision
learns which. Neither is a denial a person can be told about, because neither
is about the person.

The reasons are listed in the vocabulary contract with each language's
spelling, and [`decisions.json`](../contracts/rbac/decisions.json) states the
reason every denied check expects.

### RB9. A cached decision is keyed by everything the decision depends on

Kind: **requirement**

Caching authorization is normal and often necessary. Two rules make it safe.

**The cache key includes the subject, its active grant, the permission and the
scope**, which is every argument of RB7's function. A key missing one of them
returns another subject's, another capacity's or another tenant's answer. This is the failure RB7 describes, stated
as a rule so it is caught in review rather than in production.

**Every path that changes a grant invalidates**. Granting, revoking, editing a
role's permissions, deactivating a subject. The invalidation surface has three
entry points: per subject, per role, and global with the reason recorded for
audit. A role's permission list changing affects every subject holding it, and
there is no cheaper correct answer.

A stated maximum TTL bounds what invalidation misses. It is a backstop, not the
mechanism.

### RB10. The scope of a request comes from the authenticated session, never from the request

Kind: **requirement**

RB7 makes scope an argument. This rule says where the argument comes from.
**The tenant a request is checked against is read from the authenticated
identity, and never from anything the client sent**. That identity is the
session, which the [authentication standard](060-auth.md) binds to exactly one
tenant through its active grant (AU8). Not a header, not a query parameter, not a body field, and not
the hostname the request arrived on. The rule is stated that generally so that
the next plausible-looking source is already refused.

The reason is that every one of those is the caller's to choose. A scope taken
from a header is a scope the caller selected. A `check` whose scope argument
the subject supplies is a check the subject can pass. They name a tenant they
hold a grant in and a resource they do not. The session's tenant is the one
value the caller cannot pick after authenticating, which is what makes it fit
to be the argument.

Three things remain legitimate and are not exceptions:

- **A resource's own tenant is compared against the session's**. A request
  for `/invoices/inv_42` resolves the invoice's tenant from the row and
  refuses when it differs from the session's, per 025's isolation rule. That
  is the scope being *checked*, not *chosen*.
- **A resource's own owner or membership is compared against the principal**,
  after the permission check. A product with no tenants holds one grant per
  account at `global` ([`060-auth.md`](060-auth.md) AU8). Whether this
  account acts on this row is answered by the row: its owner, or a membership
  table beside it. That is the tenant comparison one level down, and it is
  never a scope. A group with members is a row with an access list, not a
  scope with grants.
- **A narrower scope inside the tenant can come from the path**. A project
  under a tenant is named by the route, and RB5's containment decides whether
  the active grant covers it. The path is permitted to narrow the scope
  the session fixed. It is never permitted to widen it or change the tenant.

Where a product gives tenants their own hostnames, the hostname's role stops
at routing and at an agreement check. The
[tenant hostnames standard](092-tenant-hostnames.md) says so. The scope still
comes from here.

### RB11. A role's permission can be conditional on the object, and the library decides it

Kind: **convention**

Products authorize on a property of the object, and the answer often differs
by role. A setter reconciles a CRM conflict only on leads they own, and an
administrator on any lead. A setter acts on a queue item they own or are
assigned, and an operator on any item. Without this rule there are three ways
to say that, and each is refused or unshared:

- **A role-name branch**, which RB4 forbids.
- **A second permission that widens the first**, which is a permission
  granting another (RB6).
- **An ownership check written by hand in each handler**. That is RB10's
  second case, repeated per handler and judged by no corpus.

A condition puts the restriction in the role, beside the permission it
restricts, and the library decides it.

#### Where the line is

**A check that gives the same answer for every caller is a domain rule, not
authorization**. It lives in the handler or the store, and it refuses with
409 or 422, never 403. A disposed lead, a do-not-contact flag, a cooldown, a
decision already recorded and "no lead is reviewed after 5 days" are domain
rules.

**A check whose answer depends on the role is a condition on that role's
permission**. The role holds the permission with the condition or without it.
"Setters on leads they own, administrators on any" is a condition. So is
"setters within 5 days of a lead's creation, administrators any time".

#### Conditions are declared in code, per resource

A condition is declared in code on one resource, as RB1 declares a
permission. It names one property of that resource's object and one operator.
`lead.owner`, `queue_item.assigned` and `lead.recent` are declarations. A role
entry on a permission of that resource names the condition by its name alone:
`owner`, `assigned`, `recent`. The declaration is code for RB1's reason. The
property is read by the code that fetches the object, so the two ship
together.

#### The operators are closed

This standard fixes the operators, and no product adds one:

- **`equals_subject`**: the property is the caller's id.
- **`contains_subject`**: the caller's id is in the property, which is a set.
  The set is an array, or a membership table beside the row, as RB10 admits.
- **`within`**: the property is a timestamp no older than a duration before
  `now`. The duration is the one parameter a role entry can give, as an ISO
  8601 duration such as `P5D`. A timestamp exactly that duration before
  `now` is inside the window.

**A property that is empty fails every operator**. A lead nobody owns is no
setter's lead, and an empty set contains nobody.

**A role entry is OR-of-ANDs, and nothing more**. The entry holds for an
object when every condition in at least one group holds. There is no NOT,
because RB6 has no negative grants. There is no nesting and no expression,
because a role is read at a glance or it is not reviewed.

#### Access control is the object check, and data retrieval is separate

**The object check is the whole of access control on a conditional
permission, and it is correct on its own**. Fetching data is a separate act.
It decides what is loaded, never what is allowed. No query predicate is part
of authorization, for one object or for a list.

The decision is made in two steps, and the library makes both:

1. **The route fails early**. The platform module's guard asks whether the
   active grant's role holds the permission in any form, at the session's
   scope. A role that holds it in no form is refused there with
   `permission_not_held`. For an unconditional entry this is the whole
   decision. For a conditional entry a request that passes is allowed nothing
   yet. The next section states the guard.
2. **The handler checks the object**. The object check makes every decision
   the primitive makes. Then it compares the object's tenant with the
   session's (RB10). Then it evaluates the role entry's groups against the
   object.

**The object carries what the conditions read**. The handler fetches the
object by its id, with whatever joins it wants. The query selects the
properties the declared conditions read, and the handler passes the object to
the check. A condition never becomes a `WHERE` clause on that path. A list
fetches its rows the same way and checks each row, keeping the rows the check
allows.

**A conditional permission checked without an object is refused** with
`object_required`. A check that has not seen the object cannot say a
condition holds for it, so it fails closed. An unconditional entry answers
the primitive exactly as it does without conditions.

#### The route step is a guard, declared on the route

**A route declares its permission on the route, and the platform module's
guard checks it**. The route names one permission, any of several, or all of
several. The guard runs after authentication, on every route that declares
one. A product writes no route step of its own. A check written by hand in
each handler picks its own scope and its own refusal, and no corpus judges
it.

**The guard decides at the active grant's scope, and it takes no scope
option** (RB10). A route that names a scope decides it in the handler, under
RB5's containment. That scope is a narrower one from the path, a row's own
tenant, or `global` for a route over everything. That decision is the object
step, not the guard's. A scope option on the guard lets a declaration widen
what the session holds.

**The guard hands its decision to the handler**. The handler does not make
the route step again. For an unconditional entry that decision is the whole
answer. For a conditional entry the handler makes the object check of step 2,
on the object it fetched.

**A refusal has one answer in every binding**. The guard answers `403`
problem+json with the type `forbidden` ([`050-http.md`](050-http.md) HA3).
The body says the request was refused, and it names no permission, role or
denial (RB8). Before it answers, the guard records one refusal event under
the permission that refused it. When it cannot record that event, it answers
`500` with the type `audit-failed` ([`080-audit.md`](080-audit.md) AE3,
AE8).

The same case gets the same status, headers, body and event from every
binding. [`guard.json`](../contracts/rbac/guard.json) states each case, and
each binding's suite runs every case by its id.

**A product can change a refusal's answer, through one hook**. Every binding
has the hook and documents it beside the guard. The hook receives the request
and the decision. It returns an answer, or it returns nothing and the guard's
own answer stands. An answer is a status from `400` to `599`, with the type,
title and detail of its problem. The guard writes that answer under its own
headers and request id, so a product can answer `404` to hide that a record
exists.

The hook changes the answer and nothing else:

- **The request stays refused**. The handler does not run.
- **The event is already recorded**, with the denial it was refused for,
  whatever status the hook returns.
- **A refusal the guard could not record is never handed to the hook**. Its
  answer stays `500` `audit-failed`.
- **The answer names no permission, role or denial** (RB8). The decision is
  handed over for the log.

A hook that fails answers `500` with the type `internal-error`. The refusal it
was handed stays recorded.

**A requirement that can never be right fails before a request meets it**. Two
are: a permission the set does not declare, and a requirement that names no
permission. A binding that can refuse one at build time or at start-up does,
and its test for that corpus case proves the refusal there. In every binding,
the coverage function below also names the route.

A guard that still meets an undeclared permission answers `500` with the type
`internal-error`. It records no refusal and asks no hook. That is a defect,
and RB1 makes it an error, never a denial. A guard that still meets an empty
requirement refuses the request (RB7).

**Each binding exports a coverage function, and a product's suite calls
it**. The function names every authenticated route that declares no
permission. A requirement that names no permission declares none, and the
guard refuses every request to it (RB7). The function leaves out the routes
the module mounts itself: `/me`, `/me/grants` and `/me/active`
([`060-auth.md`](060-auth.md) AU6, AU8). It also leaves out an allow-list the
product passes, and each entry on that list carries its reason.

The corpus judges a guard that runs. A route with no guard is a route the
corpus never sees, and the coverage function is what names it. The reason on
each allow-list entry puts the exception in front of a reviewer.

#### `constraint` is a query optimization and nothing else

A list that pages or counts has one problem the object check does not solve.
Checking rows after fetching them leaves short pages and wrong totals. So
`constraint(subject, permission, scope, now)` returns the same conditions as
a predicate a store can apply in the query. Its answer is unconditional, an
OR-of-ANDs over declared properties, or deny.

**The predicate is an optimization, never a rule**. The permission check is
correct without it, on one object and on a list. A list that applies it still
checks each row it returns, and the predicate only fills the page and makes
the count true. It agrees with the object check on every row, and the corpus
holds the two equal. It is never a second rule, and it never widens a filter
the caller supplied.

#### The client is told the conditions

`permissionsFor` and the `/me` document of [`060-auth.md`](060-auth.md) AU6
report the conditions beside the flat list. The list itself is unchanged, and
it still names every permission held in any form. A client then never draws an
action the server will refuse. The conditions are advisory like the list:

```json
{
  "permissions": ["lead.read", "lead.reconcile_crm", "queue_item.act"],
  "conditions": {
    "lead.reconcile_crm": [["owner"]],
    "queue_item.act": [["owner"], ["assigned"]]
  }
}
```

#### The tenant stays a scope

The tenant comes from the session (RB10). Conditions narrow inside it and
never widen it. An object in another tenant is refused with
`scope_not_contained`, whatever its conditions say. A list's own tenant
filter is unchanged by this rule.

## The artifacts

Per PC3, under [`contracts/rbac/`](../contracts/rbac/):

- **`model.schema.json`**: permission, role, condition, grant and scope
  shapes.
- **`decisions.json`**: a set of grants, declared conditions, objects and a
  fixed `now`, then a list of checks. Each check names the grant it is made
  in and the decision it expects. One corpus judges every implementation,
  which is why RB7 requires a pure function.
- **`guard.json`**: the route guard's corpus (RB11). Each case names a
  requirement, a session and a recorder that works or fails. It then states
  the answer every binding gives. That answer is the decision the handler
  receives, or the status, headers, problem and audit event of the refusal.
- **`guard.schema.json`**: the shape of `guard.json`, which the contract
  check holds the file to.

## Decisions

- **A subject's permissions as the union of every grant that applies**. The
  union spares a person the choice of a capacity, and it is what an additive
  model computes. It loses the two properties RB6 rests on. No single grant
  authorizes an act, so the decision of RB8 cannot name one and an audit row
  cannot state the capacity. It also puts an auditor's read and an
  administrator's write in one request, which is the combination a separation
  of duties exists to prevent.
- **A shared resource's membership as a scope, with a grant per membership**.
  A group, a shared list or a document with collaborators fits RB5's `type:id`
  shape, and containment would run over it. It also gives a person one grant
  per group they belong to. RB6 makes a session act in one grant at a time,
  so the person picks a capacity to see their own groups. Membership is an
  access list on the row, checked as RB10's ownership case after the
  permission (RB10).
- **`checkAll([])` as vacuous truth**. It is what the loop computes and what
  a language's `every` returns. It is also a guard that passes whatever it is
  put in front of. The call site that wrote it forgot to name a permission.
  Both operations refuse the empty list with a reason the caller can read
  (RB7).
- **Ownership as a grant scope**. A grant per person's set of records would
  make ownership a scope. RB6 gives a session one grant, so a setter scoped to
  their own records would lose sight of everything else. RB10 already places
  ownership on the row, and RB11 decides it there.
- **A permission that waives another's restriction**, such as
  `lead.act_any`. A permission never grants or widens another (RB6), and this
  one would exist only to do that.
- **An expression language**, such as CEL or OPA. A role is read at a glance
  or it is not reviewed. A closed operator set with OR-of-ANDs covers
  ownership, assignment, membership and time windows that differ by role
  (RB11).
- **NOT in a condition group**. RB6 has no negative grants, and a negated
  condition is a negative grant inside a role.
- **A scope option on the route guard**. It would let a route check a scope
  from its path in one declaration. It is also a scope the request chose, on
  the one step every route runs, and nothing stops it being wider than the
  session's. A route that names a scope decides it in the handler, under RB5's
  containment (RB11).
- **A refusal hook that writes the response itself**. It gives the product the
  whole response, and each language then fails its own way. A hook that only
  logs and writes nothing sends an empty `200` in Go, and leaves the request
  open in Express. A hook that returns its answer cannot do either (RB11).
- **A `403` for a guard wired with an undeclared permission**. It keeps the
  request refused. It also looks exactly like a correct refusal, so the wiring
  fault hides, and the event names an action that is not a permission. The
  guard answers it as an error (RB1, RB11).
- **Every list filtered in the query, as the rule**. A query predicate is data
  retrieval, and access control is the object check alone. The object check
  is correct without any predicate, and most lists are bounded and check each
  row. `constraint` is an optional optimization for the lists that page or
  count, and it agrees with the object check (RB11).
