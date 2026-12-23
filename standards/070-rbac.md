# Authorization: The RBAC Model, Its Operations, and Its Conformance Test Cases

## Why This Exists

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

## The Rules

### RB1. Permissions Are a Closed Set, Declared in Code

Kind: **convention**

A *permission* names one thing that a subject can be allowed to do, such as
`invoice.approve`. A *subject* is the person or program whose access is
decided. Every permission that an application recognises is declared in one
place in its source code. That place is an enum, a constant set, or the
equivalent that the language offers. The declaration is the complete list. **A
permission that is not in the set does not exist**, and a check against an
undeclared permission is an error rather than a denial.

The benefit is that the repository itself answers the question of *what can be
granted*. A reviewer can see each change to the set in a diff, and nobody can
create a permission by a typing mistake.

One distinction is important and easy to miss. **The set of permissions has a
standard form, but its contents are specific to the application**. An invoicing
product has `invoice.approve`, and a recruiting product does not. This standard
fixes the form of a permission, its meaning and the operations on it. It does
not fix which permissions a product has.

#### Why the Set Is Code and Cannot Be Data

The other reasons follow from one main reason: **a permission is one half of a
pair, and the other half is a line of code**. `invoice.approve` has no meaning
unless a handler is guarded by `check(subject, "invoice.approve", scope)`. A
*handler* is the code that answers a request. The declaration and the call site
state the same fact in two places. **Nobody can add a permission at runtime,
because nobody can add the code that enforces it at runtime**.

Three failures follow when the set is data, such as rows in a database. None of
them can appear when the set is code:

- **The declaration and the call site stop matching, and nothing reports it**.
  A permission that is added without a call site has no effect. An
  administrator grants it, nothing changes, and no error appears. The opposite
  case is code that checks a permission that the database does not contain, and
  that check denies everyone. When the set is compiled into the program, the
  check and the declaration ship as one artifact and cannot disagree.
- **A typing mistake becomes a denial instead of a build failure**. An enum in
  the language detects the mistake. If `Permission.INVOICE_APPROVE` is
  misspelled, the program does not compile. If a database row contains
  `'invoice.aprove'`, the check fails at runtime, and the result looks the same
  as a correct refusal. A symbol in code can also be found by a search. An
  auditor can therefore see every call site, and every permission that is
  declared but never checked.
- **A new permission is a new capability, and it is added without a security
  review**. Adding a permission extends what the system can be instructed to
  do. When the addition is a diff, somebody approves it. When it is an `INSERT`
  statement, nobody does. Access to the database, or to an administration
  screen, must not be enough to edit the set of things that a system can
  authorize.

#### A Permission Is a Type, and a Program Names It by Symbol

An operation that accepts any string also accepts a misspelled permission, and
the mistake appears only at runtime. **A permission therefore has its own type
in every language, and a call site names it by a symbol**. An application
declares each permission once, in one file, in the form that its language
offers:

| Language | The declaration | A call site |
|---|---|---|
| Go | `const InvoiceVoid rbac.Permission = "invoice.void"` | `permission.InvoiceVoid` |
| TypeScript | an `as const` object, whose values form the union type of all permissions | `permission.InvoiceVoid` |
| PHP | a string-backed enum that implements the interface of the platform module | `Permission::InvoiceVoid` |

A *platform module* is a package that the platform publishes to implement a
contract in one language (PC5). These rules apply to the type:

- **The platform module accepts that type, and never a plain string**. This
  applies to a guard, a check, a role and a store.
- **Text becomes a permission only where it enters the program**. Such places
  are a request body, a database column, or a framework that passes text. The
  conversion there refuses text that does not have the form that RB2 defines.
- **The set answers whether a permission exists, and it lists every
  permission**. A conversion checks only the form of the text. A correct form
  does not prove that the application declares the name. Text from outside the
  program is therefore checked against the set as well.
- **The text of a permission appears in the declaration and nowhere else**.
  Some type systems accept a string literal where the type is expected. In
  those languages, a check in CI reports the literal.

With a symbol, a misspelling is a build failure, and a search for the symbol
finds every call site.

### RB2. A Permission Is `resource.action`

Kind: **convention**

A permission is written in lowercase. Each segment uses `snake_case`, and a
single dot separates the two segments. Examples are `invoice.approve`,
`candidate_process.advance` and `purchase_order.void`. A name matches
`^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$`.

**The separator is a dot and not a colon, for a practical reason**. The scope
references in RB5 have the form `type:id`, such as `tenant:acme` and
`job:8fK2mQ`. If both used a colon, one separator would have two meanings in
one system. The first ambiguous string would then be easy to miss. Because `:`
is reserved for a scope and `.` for a permission, a reader or a program can
identify each one immediately.

A permission has two segments, and never three. When a permission appears to
need three parts, its resource does not yet have a name of its own. For
example, `system.dashboard.view` becomes `system_dashboard.view`. With the
second form, the check remains a simple test of equality, and never a question
about prefixes.

**The resource names the object on which the action is performed**. For
example, in a sales product a *lead* is a possible customer. `lead.review` is
an action on a lead, so the check is decided against a lead. A condition under
RB11 is also evaluated on that lead.

If a permission is named after a process and not after its object, it is
renamed before it takes a condition. For example, a product synchronizes its
leads with a customer relationship management (CRM) system, and the
synchronization reports a conflict. A person reconciles that conflict on a
lead. The permission is therefore `lead.reconcile_crm` and not
`crm_sync.reconcile`.

### RB3. A Role Is a Named Set of Permissions, and Every Permission in It Is Real

Kind: **trade-off**; only declared permissions: **requirement**

Roles can be **declared in code** or **stored as data**, and both options are
permitted:

- **Declared in code** means a closed enum. A reviewer sees each change in a
  diff, and a change needs no migration.
- **Stored as data** means that a tenant can define its own roles. A *tenant*
  is one customer organisation whose data the product keeps separate from the
  data of the others.

A repository states its choice in its **Conventions**. Most products want some
roles of each kind.

One rule applies to both options. **A role can contain only permissions from
the set that RB1 declares, and this is validated when the role is written**. If
a stored role contains a misspelled permission, that entry grants nothing and
reports nothing. The failure appears later, when a person cannot do something
that everyone believes they can do.

**Roles do not nest and do not inherit**. When a role needs the permissions of
another role, it lists the same permissions. With inheritance, the question
*what can this person do* could be answered only by following a graph of roles.
The definition of a role would no longer show the answer. Inheritance would
remove some duplication, but a reviewer can see that duplication.

#### A Role Entry Is a Permission, With or Without Conditions

A role is a list of entries. Each entry is one permission, which the role holds
either unconditionally or with conditions. RB11 defines the conditions. They
are arranged in groups: the entry holds when every condition in any one of its
groups is true. These are two examples:

- `queue_item.act when (owner) or (assigned)` is one entry with two groups.
- `lead.review when (owner and recent(P5D))` is one entry with one group of two
  conditions.

An entry that has no conditions is unconditional.

**A role holds a permission once, either unconditionally or with its groups**.
If a role had two entries for one permission, the decision would depend on
which entry was read. That is the same problem of evaluation order for which
RB6 refuses negative grants.

The validation at write time also covers the conditions. These three rules
apply, and anything else is refused:

- **A condition is declared on the resource of the permission** (RB11). A
  condition on another resource names a property that the object does not have.
- **A parameter matches its operator**. `within` takes one ISO 8601 duration,
  and the other operators take no parameter.
- **A permission appears in the role once**.

If a stored role broke one of these rules, its decisions would differ from what
its author intended.

#### Why Roles Can Be Data When Permissions Cannot

**A role does not introduce a capability. It combines capabilities that already
exist and are already enforced**. A role that somebody creates at runtime can
therefore never do more than the permission set allows. **RB1 sets this limit.
Runtime roles are safe precisely because the permission set is defined in
code**. If RB1 were relaxed, this rule could no longer be justified.

- **With several tenants, roles that exist only in code are impossible, and not
  merely inconvenient**. The roles of tenant A are not the roles of tenant B,
  because roles describe the organisational structure of each customer. One
  alternative is an enum in the source code that contains the organisation
  chart of every customer. The other alternative is a separate build for each
  tenant. Neither is practical.

#### Which Roles Still Belong in Code, and Why

Some roles are declared in the source code. **The reason is always to create
initial roles, and never to check a role**. RB4 forbids code from using a role
name in a decision at all. A product declares system roles so that it works
when it is first installed and can be recovered later. It does not declare them
so that code can branch on them. Such roles have three uses:

- **First installation and recovery**. A new database has no roles and no
  administrators, and something must grant the first person their access. If
  every administrative role were data, somebody could delete or misconfigure
  those roles and lock everyone out. A role that is declared in code is a
  minimum that nobody can remove.
- **A workable default**. A product ships with a small set of usable roles.
  Without them, a customer would receive an empty list and an instruction to
  invent one.
- **Roles that apply across tenants**. A platform administrator or a support
  engineer belongs to no tenant. No tenant is therefore permitted to define or
  edit these roles. A tenant administrator cannot change a role that is in
  code.

The following rules result from this, and each of them can be enforced:

- **The origin of a role is `system` or `tenant`, and it is spelled that way
  everywhere**. This applies to a stored role, to the conformance test cases
  and to every implementation. A system role is a role that is declared in
  code.
- **A tenant cannot edit or delete a system role**. The system roles are the
  minimum from which a product is recovered. If a tenant could remove them,
  they would not serve that purpose.
- **A role that a tenant defines is not permitted to take the name of a system
  role**. Otherwise, a lookup by name could return more than one answer. The
  creation of initial roles, migrations and display all look roles up by name.

### RB4. Code Never Branches on a Role Name

Kind: **requirement**

**The authorization system does not know the names of roles, and it must not
learn them**. No conditional, route guard, feature check or report filter asks
*is this subject an administrator*. Every one of them asks `check(subject,
permission, scope)`.

A role name appears in code in exactly two places, and neither place makes a
decision:

- The **seed definition** of a system role, which creates the role in a new
  installation.
- **Display**, which shows a person which role they have.

If a role name appears anywhere else, it has become an input to authorization,
and that code avoids RB1, RB2 and RB3.

`if role == "admin"` is short to write, and it works on the day when it is
written. It causes three problems:

- **It asks the wrong question, and it denies people who clearly qualify**. A
  role is a set of capabilities, and not a capability itself. The code needs to
  know only whether the subject holds the permission. Suppose that a tenant
  defines its own role with every permission that the operation needs. The
  branch still refuses the holders of that role, because the name does not
  match.
- **It makes a change to a role's permissions ineffective**. A role is a set so
  that a change to the set changes what its holders can do. A branch on the
  name does not read the set. An administrator edits the role and sees that the
  change is saved, but the behaviour stays the same.
- **It makes the result of `permissionsFor` untrue, as a wildcard does, and the
  test cases cannot see it**. `permissionsFor` lists what a subject can do
  (RB7). A decision that does not use a permission does not appear in that
  list. The `/me` document of [`060-auth.md`](060-auth.md) AU6 tells a client
  who the user is and what the user can do. That document then describes a
  subject who can do more or less than it states.
  [`decisions.json`](../contracts/rbac/decisions.json) evaluates `check`, and
  it cannot judge an authorization decision that a branch on a role name makes.

When tenants can edit roles as data, a branch on a name has a further problem.
It is **code that depends on a row that a customer can rename or delete**.

#### The Cases That Look Like Exceptions

A feature flag is not an exception. A flag decides whether a capability is
connected or shown, and never whether a subject is allowed to use it
([`038-feature-flags.md`](038-feature-flags.md) FF5).

A developer can also object: *"But I need to notify the billing contact"*. This
need is not a role check, although a role check can appear to be a reasonable
answer. It is one of two things:

- A **permission**, `billing.receive_notices`, when any number of people can
  hold it.
- An **explicit assignment** on the tenant record, when exactly one person
  holds it. The assignment is a `billing_contact` field that names one user.

Both are better than a lookup by role. For a position that only one person
holds, the field is better than an invented permission. The question decides
which one applies. *Is this person permitted to do X* needs a permission.
*Which person is X* needs a field.

### RB5. A Grant Binds a Subject to a Role Within a Scope

Kind: **convention**

A *grant* gives one role to one subject. A *scope* is the part of the product
in which the grant applies. A grant therefore has three members:

```
Grant { subject, role, scope }
```

**A scope is `global`, or a pair of the form `type:id`**. Examples of a pair
are `tenant:acme`, `company:8fK2mQ` and `job:V1StGX`. The application declares
which scope types exist and which types contain others. The standard fixes the
form of a scope and the *algorithm* for containment. It does not fix the
hierarchy.

This division is deliberate, because products have different hierarchies. A
product that serves one organisation at a time has two levels of scope: system
and organisation. A platform that serves agencies, each of which has companies,
has three levels: platform, agency and company. There, an agency contains
companies. If a standard named the levels, it would suit only one of these
products. The other would have to declare levels that do not match its
structure.

**A session acts in one grant, and that grant fixes the scope**. That grant is
the session's *active grant*, and it names a role and a scope. Every check in
the session is decided against that one grant. The active grant is passed to
`check` with the subject, as an argument. It is never ambient state, which is a
value that the function reads from its surroundings and that the caller did not
pass.

**Containment means that an active grant at a containing scope satisfies a
check at a contained scope**. For example, an application can declare that the
job `job:V1StGX` is within the tenant `tenant:acme`. An active grant at
`tenant:acme` then satisfies a check at `job:V1StGX`. `global` contains
everything. A route is permitted to name a scope that the active grant
contains, and never one outside it.

Two things are choices of the product, and the repository declares them in its
**Conventions**:

- Whether a subject can hold more than one grant. A subject that holds several
  grants acts in one of them at a time.
- Whether the active grant can change during a login session.
  [`060-auth.md`](060-auth.md) AU8 states what a change of the active grant
  does to the session record.

### RB6. Deny by Default, One Grant at a Time, and No Permission That Means "Everything"

Kind: **requirement**

**The default is to deny**. When a subject has no grant, the answer is a
denial. No rule has the form "allow unless denied".

**A session acts in one grant, and its effective permission set is the set of
that grant's role**. Grants are never combined. A subject that holds several
grants acts in one of them, and changes to another by an action of their own.
`permissionsFor` returns the complete, enumerated set of that one role.

This has three results, which together are the reason for the rule:

- **One role definition shows what a subject can do at this moment**. If the
  permissions were computed from a set of grants, no place would show the
  result to a reviewer.
- **An action names the capacity in which it was done**. The *capacity* is the
  role and the scope in which the person acts. The decision under RB8 names one
  grant and one role, so an audit row can state which capacity the person used.
  The row stores it in its `decision` member ([`080-audit.md`](080-audit.md)
  AE2).
- **A person cannot act in two capacities at once**. The design refuses it. For
  example, one request cannot combine a grant as an auditor with a grant as an
  administrator. A separation of duties exists to prevent that combination.

**The model has no negative grants**. A negative grant is a rule that denies
something. With such rules, the result depends on the order of evaluation, so
two implementations that both look correct can disagree. The conformance test
cases below would also be impossible to write, because no single correct answer
would exist to compare with.

To remove access, remove the grant.

**No wildcard is expanded when a check runs, and no permission grants any other
permission**. The failure has a recognisable form. A check stops early and
allows the request when it finds `system.admin`, `system.*` or `*`. Three
places in the code test for these, with slightly different conditions. The
system then has three ways to say "everything", and any one of them defeats
every other rule in this document without a report.

The bypass is not the only cost. A wildcard also makes the result of
`permissionsFor` **false**. A subject that holds `*` has every permission, but
the list enumerates none of them. The `/me` document of
[`060-auth.md`](060-auth.md) AU6 then tells the client something untrue, and
the interface shows the wrong screen.

A role that needs everything **enumerates everything**. A `SUPER_ADMIN` role
that is written in this way has many lines, because it lists every permission
that it holds. The list is long, but it is accurate. The length also has a
benefit. When a permission is added to the system, the superuser does not
receive it without somebody noticing.

**A wildcard is not a valid permission string anywhere**. It is not valid in a
declaration, in a stored role or as an argument to `check`. It is also not
valid as a short form that an author writes and a tool expands later. No place
in the system accepts `*`, `system.*` or `invoice.*`.

The short form for authors is the exception that people are most likely to
want. Suppose that an author defines a role as "every permission on `invoice`".
The role can then behave in one of two ways:

- It is expanded again each time it is loaded. The role then gains every
  permission that was added to the code since, and nobody is told. This is the
  superuser problem again.
- It is fixed when it is defined. After a new permission is added, the role no
  longer means what its definition says, and nobody is told.

**A rule that permits an implicit form has an implicit form**. The only version
of this rule that works is therefore the one without exceptions.

### RB7. `check` Is a Pure Function of Its Arguments

Kind: **convention**

A *pure function* uses only its arguments, and the same arguments always give
the same result. The main operation of this standard is a pure function:

```
check(subject, permission, scope) → Decision
```

**The scope is an argument, and never ambient state**. The active grant is an
argument in the same way, and it is passed with the subject. The same subject,
active grant, permission and scope produce the same decision every time.

The rule prevents a specific failure. In that failure, a check reads an *active
context* from the session state and does not take it as an argument. That
context is the organisation that the user last selected. Two problems follow,
and both can stay undetected for a long time:

- **The answer depends on what the user last selected**. The same call, for the
  same user and permission, returns different answers. The answer depends on
  session state that the caller did not pass and cannot see.
- **The permission cache uses only `userId` and the permission as its key**.
  The key contains no scope. A permission that was cached as allowed in one
  organisation is then returned as allowed in the next organisation. The cache
  key has produced an authorization result that crosses tenants. A test that
  uses one tenant at a time will never show this.

With a pure `check`, the second problem is impossible by design. A pure `check`
also makes it possible to write the test cases in
[`decisions.json`](../contracts/rbac/decisions.json). *Given these grants, this
check returns deny* has no meaning if the answer also depends on state that the
test case cannot state.

**A permission that a role holds with conditions is checked against an
object**. The *object check* is `check(subject, permission, scope, object,
now)`. It is still a pure function, because the object and the instant `now`
are arguments like the others. It reads no clock and no store. The same
arguments give the same decision every time, which is why a test case can state
`now`.

#### The Operations

| Operation | Semantics |
|---|---|
| `check(subject, permission, scope) → Decision` | The basic operation, which this document calls the *primitive*. It denies by default. It refuses a permission that the role holds with conditions, with the reason `object_required`. |
| `check(subject, permission, scope, object, now) → Decision` | The object check. It decides everything that the primitive decides. It then checks the tenant of the object and the groups of the role entry (RB11). It is the only authority on an object. |
| `constraint(subject, permission, scope, now) → Constraint` | Optional. It returns the same conditions as a predicate, which a store applies to a list that is divided into pages or counted. The result is unconditional, an OR-of-ANDs over declared properties, or deny. It is a query optimization that agrees with the object check, and it is never part of the decision (RB11). |
| `checkAny(subject, permissions[], scope) → Decision` | Allows the request if any one of the permissions is allowed. |
| `checkAll(subject, permissions[], scope) → Decision` | Allows the request only if every one of the permissions is allowed. |
| `permissionsFor(subject, scope) → permission[]` | Returns the set of the active grant's role, complete and enumerated. The groups of each conditional permission are reported beside it. The `/me` document uses this result. |
| `rolesFor(subject, scope) → role[]` | For display, and for an administration screen. |
| `grant(subject, role, scope)` / `revoke(subject, role, scope)` | Administrative operations. Both are audited events. |

`checkAny` and `checkAll` exist because, without them, developers write the
loop by hand, and it is wrong in some places.

**Both operations refuse an empty list**, with the denial reason
`no_permissions_requested`. Every permission in an empty list is held, because
the list contains none. A simple implementation of `checkAll([])` therefore
allows the request. A guard that allows every request does not protect
anything. An empty list means that the call site did not state what it was
checking. The correct answer is a refusal that the call site can see, and never
an approval that hides the mistake.

### RB8. A Decision Carries Its Reason

Kind: **convention**

`check` returns a **Decision**, and not a boolean. The Decision contains the
result and the *reason* for it. The reason is the grant and the role that
satisfied the check, or the fact that none did.

A log line that reports a failure without its reason breaks
[`030-service.md`](030-service.md) SC2. A denial that cannot state its reason
has the same fault, in the place where the reason matters most. The reason also
gives an audit trail its value. Without it, the trail is only a log of the word
`false`.

The application logs the reason, and an administrator reads it during a support
call. The reason is never returned to an unauthorised caller. The audit row of
a refused action contains it in `decision.denial`
([`080-audit.md`](080-audit.md) AE3). The client receives an error in the
format that [`050-http.md`](050-http.md) HA3 defines. That error states that
the request was refused, and the reason stays in the log.

**A denial carries one of eight reasons**, and every implementation uses the
same names for them. A decision that allows the request carries the grant and
the role that satisfied it.

| Reason | The denial |
|---|---|
| `no_active_grant` | The session acts in no grant, so it can hold no permission. |
| `invalid_scope` | The scope that was asked about is not `global` and does not have the form `type:id`. |
| `scope_not_contained` | The scope of the active grant does not contain the scope that was asked about (RB5). |
| `permission_not_held` | The role of the active grant does not contain the permission. |
| `undeclared_permission` | The permission is not in the set that RB1 defines. |
| `no_permissions_requested` | `checkAny` or `checkAll` was called with an empty list (RB7). |
| `condition_not_met` | The role holds the permission with conditions, and no group is satisfied for the object (RB11). |
| `object_required` | The role holds the permission with conditions, and the check named no object. The check fails closed, which means that it denies when it cannot decide (RB11). |

Two of these reasons, `undeclared_permission` and `invalid_scope`, are also
errors. RB1 makes a check against an undeclared permission an error rather than
a denial. A scope with an invalid form is the same kind of mistake. These two
calls therefore return an error, and the decision that is returned beside it
carries the matching reason. A caller that reads only the error learns that its
question was malformed. A log that reads the decision learns which mistake it
was.

Neither of the two is a denial that a person can be told about, because neither
is about the person.

The vocabulary contract lists the reasons, with the spelling for each language.
[`decisions.json`](../contracts/rbac/decisions.json) states the reason that
every denied check expects.

### RB9. A Cached Decision Is Keyed by Everything the Decision Depends On

Kind: **requirement**

It is normal, and often necessary, to cache authorization decisions. Two rules
make it safe.

**The cache key contains the subject, its active grant, the permission and the
scope**. These are all the arguments of the function in RB7. If the key omits
one of them, the cache can return the answer for another subject, another
capacity or another tenant. RB7 describes this failure. It is stated here as a
rule so that a review finds it before it reaches production.

**Every path that changes a grant invalidates the cached decisions**. These
paths are granting a role, revoking a role, editing the permissions of a role
and deactivating a subject. Invalidation has three entry points:

- For one subject.
- For one role.
- For everything, with the reason recorded for audit.

A change to the permission list of a role affects every subject that holds the
role. No less expensive answer is correct.

A stated maximum time to live (TTL) limits how long a missed invalidation can
have an effect. The TTL is a second protection, and it does not replace
invalidation.

### RB10. The Scope of a Request Comes From the Authenticated Session, Never From the Request

Kind: **requirement**

RB7 makes the scope an argument. This rule states where that argument comes
from. **The tenant against which a request is checked is read from the
authenticated identity, and never from anything that the client sent**. That
identity is the session. The [authentication standard](060-auth.md) binds the
session to exactly one tenant, through its active grant (AU8).

The tenant does not come from a header, a query parameter, a body field, or the
hostname on which the request arrived. The rule is stated in general terms so
that it also refuses any similar source that somebody proposes later.

The reason is that the caller chooses every one of those values. If the scope
comes from a header, the caller selected the scope. If the subject supplies the
scope argument of `check`, the subject can make the check pass. The subject
names a tenant in which they hold a grant, together with a resource for which
they hold none. The tenant of the session is the one value that the caller
cannot choose after authentication. That is why it is suitable as the argument.

Three things are still permitted, and they are not exceptions to this rule:

- **The tenant of a resource is compared with the tenant of the session**. For
  example, a request for `/invoices/inv_42` reads the tenant of the invoice
  from its row. The request is refused when that tenant differs from the tenant
  of the session, as the isolation rule of
  [`025-structured-data.md`](025-structured-data.md) requires. Here the scope
  is *checked*, and not *chosen*.
- **The owner or the membership of a resource is compared with the
  authenticated identity**. This happens after the permission check. A product
  with no tenants holds one grant for each account, at `global`
  ([`060-auth.md`](060-auth.md) AU8). The row then answers whether this account
  can act on it, through its owner or through a membership table beside it.
  This is the comparison of tenants, one level lower, and it is never a scope.
  A group with members is a row with an access list, and not a scope with
  grants.
- **A narrower scope inside the tenant can come from the path**. For example,
  the route names a project that belongs to a tenant. The containment of RB5
  then decides whether the active grant covers that project. The path is
  permitted to narrow the scope that the session fixed. It is never permitted
  to widen that scope or to change the tenant.

Some products give each tenant its own hostname. The hostname then serves only
to route the request and to check that it agrees with the session. The [tenant
hostnames standard](092-tenant-hostnames.md) states this. The scope still comes
from the session, as this rule requires.

### RB11. A Role's Permission Can Be Conditional on the Object, and the Library Decides It

Kind: **convention**

Many decisions depend on a property of the object, and the answer often differs
by role. The examples in this rule come from a sales product. One of its roles
is *setter*. A person with that role can take some actions only on objects that
they own or that are assigned to them:

- A setter reconciles a CRM conflict only on leads that they own. An
  administrator reconciles one on any lead.
- A setter acts on a queue item that they own or that is assigned to them. An
  operator acts on any item.

Without this rule, a product could express such a restriction in three ways.
Other rules refuse the first two, and the third is not shared:

- **A branch on a role name**. RB4 forbids it.
- **A second permission that widens the first**. In that case one permission
  grants another, which RB6 forbids.
- **An ownership check that is written by hand in each handler**. This is the
  second case of RB10, repeated in every handler, and no test cases judge it.

A *condition* puts the restriction in the role, beside the permission that it
restricts. The library then decides it. The library is the implementation of
`check` that the application uses, such as a platform module.

#### The Difference Between a Domain Rule and a Condition

**A check that gives the same answer for every caller is a domain rule, and not
authorization**. It belongs in the handler or the store, and it refuses with
409 or 422, and never with 403. These are domain rules:

- A lead is already disposed of.
- A lead has a do-not-contact flag.
- A cooldown, which is a required waiting period, has not ended.
- A decision has already been recorded.
- "No lead is reviewed after 5 days."

**A check whose answer depends on the role is a condition on that role's
permission**. The role holds the permission with the condition or without it.
"Setters on leads they own, administrators on any" is a condition. "Setters
within 5 days of a lead's creation, administrators any time" is also a
condition.

#### Conditions Are Declared in Code, per Resource

A condition is declared in code on one resource, in the same way as RB1
declares a permission. It names one property of that resource's object and one
operator. `lead.owner`, `queue_item.assigned` and `lead.recent` are
declarations. A role entry on a permission of that resource uses only the name
of the condition: `owner`, `assigned` or `recent`.

The declaration is code for the same reason as in RB1. The code that fetches
the object reads the property, so the declaration and that code ship together.

#### The Set of Operators Is Closed

This standard fixes the operators, and no product adds one:

- **`equals_subject`**: the property is the id of the caller.
- **`contains_subject`**: the property is a set, and the id of the caller is in
  it. The set is an array, or a membership table beside the row, which RB10
  permits.
- **`within`**: the property is a timestamp that is no older than a stated
  duration before `now`. The duration is the only parameter that a role entry
  can give. It is an ISO 8601 duration, such as `P5D` for five days. A
  timestamp that is exactly that duration before `now` is inside the window.

**An empty property fails every operator**. A lead that nobody owns does not
belong to any setter, and an empty set contains nobody.

**A role entry is an OR-of-ANDs, and nothing more**. The entry holds for an
object when every condition in at least one group is true. The form has no NOT,
because RB6 has no negative grants. It also has no nesting and no expressions.
A reviewer must be able to read a role quickly, because otherwise nobody
reviews it.

#### Access Control Is the Object Check, and Data Retrieval Is Separate

**The object check is the whole of access control on a conditional permission,
and it is correct on its own**. Fetching data is a separate action. It decides
what is loaded, and never what is allowed. No query predicate is part of
authorization, for one object or for a list.

The decision is made in two steps, and the library makes both:

1. **The route refuses early**. The guard of the platform module, which the
   next section describes, works at the scope of the session. It asks whether
   the role of the active grant holds the permission in any form. If the role
   holds it in no form, the guard refuses the request with
   `permission_not_held`. For an unconditional entry, this step is the whole
   decision. For a conditional entry, a request that passes this step is not
   yet allowed to do anything.
2. **The handler checks the object**. The object check first makes every
   decision that the primitive makes. It then compares the tenant of the object
   with the tenant of the session (RB10). Finally, it evaluates the groups of
   the role entry against the object.

**The object contains the properties that the conditions read**. The handler
fetches the object by its id, with any joins that it needs. The query selects
the properties that the declared conditions read, and the handler passes the
object to the check. A condition never becomes a `WHERE` clause on that path. A
list fetches its rows in the same way. It then checks each row, and it keeps
the rows that the check allows.

**A conditional permission that is checked without an object is refused** with
`object_required`. A check that has not received the object cannot state that a
condition is true for it. The check therefore fails closed, and denies the
request. For an unconditional entry, the primitive gives the same answer as it
does when conditions do not exist.

#### The Route Step Is a Guard, Declared on the Route

If each handler contained its own check, written by hand, each one would choose
its own scope and its own refusal. No test cases would judge it. **A route
therefore declares its permission on the route, and the guard of the platform
module checks it**. The route names one permission, any one of several, or all
of several. The guard runs after authentication, on every route that declares a
permission. A product writes no route step of its own.

**The guard decides at the scope of the active grant, and it has no scope
option** (RB10). A scope option on the guard would let a declaration widen what
the session holds. When a route names a scope, the handler makes that decision,
under the containment of RB5. That scope is one of these:

- A narrower scope from the path.
- The tenant of the row itself.
- `global`, for a route that covers everything.

That decision belongs to the object step, and not to the guard.

**The guard passes its decision to the handler**. The handler does not repeat
the route step. For an unconditional entry, that decision is the whole answer.
For a conditional entry, the handler makes the object check of step 2 on the
object that it fetched.

**A refusal has one answer in every binding**. A *binding* is the part of a
platform module that connects the guard to one web framework. The guard answers
`403` with a problem+json body of the type `forbidden`
([`050-http.md`](050-http.md) HA3). The body states that the request was
refused, and it names no permission, role or denial (RB8). Before it answers,
the guard records one refusal event under the permission that refused the
request. When it cannot record that event, it answers `500` with the type
`audit-failed` ([`080-audit.md`](080-audit.md) AE3, AE8).

Every binding gives the same case the same status, headers, body and event.
[`guard.json`](../contracts/rbac/guard.json) states each case, and the test
suite of each binding runs every case by its id.

**A product can change the answer to a refusal, through one hook**. A *hook* is
a function that the product supplies and the guard calls. Every binding has the
hook and documents it beside the guard. The hook receives the request and the
decision. It returns an answer, or it returns nothing and the guard's own
answer is sent.

An answer is a status from `400` to `599`, with the type, title and detail of
its problem. The guard writes that answer under its own headers and request id.
A product can, for example, answer `404` to hide the fact that a record exists.

The hook changes the answer and nothing else:

- **The request stays refused**. The handler does not run.
- **The event is already recorded**, with the denial for which the request was
  refused, whatever status the hook returns.
- **A refusal that the guard could not record is never passed to the hook**.
  Its answer stays `500` `audit-failed`.
- **The answer names no permission, role or denial** (RB8). The hook receives
  the decision so that it can be logged.

When a hook fails, the answer is `500` with the type `internal-error`. The
refusal that the hook received stays recorded.

**A requirement that can never be right fails before a request reaches it**.
Here, a *requirement* is what a route declares to the guard. Two requirements
can never be right: a permission that the set does not declare, and a
requirement that names no permission. When a binding can refuse one of these at
build time or at start-up, it does so. The binding's test for that case then
proves the refusal at that point. In every binding, the coverage function that
is described below also names the route.

If a guard still receives an undeclared permission, it answers `500` with the
type `internal-error`. It records no refusal and does not call the hook. This
situation is a defect, and RB1 makes it an error, and never a denial. If a
guard still receives an empty requirement, it refuses the request (RB7).

**Each binding exports a coverage function, and the product's test suite calls
it**. The function names every authenticated route that declares no permission.
A requirement that names no permission counts as no declaration, and the guard
refuses every request to that route (RB7). The function omits two groups of
routes:

- The routes that the module mounts itself: `/me`, `/me/grants` and
  `/me/active` ([`060-auth.md`](060-auth.md) AU6, AU8).
- The routes on an allow-list that the product passes to it. Each entry on that
  list carries its reason.

The conformance test cases judge a guard that runs. They never see a route that
has no guard, and the coverage function is what names such a route. The reason
on each entry of the allow-list shows the exception to a reviewer.

#### `constraint` Is a Query Optimization and Nothing Else

A list that is divided into pages or counted has one problem that the object
check does not solve. When rows are checked after they are fetched, some pages
are too short and the totals are wrong. The operation `constraint(subject,
permission, scope, now)` therefore returns the same conditions as a predicate
that a store can apply in the query. Its answer is unconditional, an OR-of-ANDs
over declared properties, or deny.

**The predicate is an optimization, and never a rule**. The permission check is
correct without it, on one object and on a list. A list that applies the
predicate still checks each row that it returns. The predicate only fills the
page and makes the count correct. It agrees with the object check on every row,
and the conformance test cases verify that agreement. It is never a second
rule, and it never widens a filter that the caller supplied.

#### The Client Is Told the Conditions

`permissionsFor` and the `/me` document of [`060-auth.md`](060-auth.md) AU6
report the conditions beside the flat list of permissions. The list itself does
not change, and it still names every permission that the role holds in any
form. With the conditions, a client never shows an action that the server will
refuse. The conditions are advisory, as the list is:

```json
{
  "permissions": ["lead.read", "lead.reconcile_crm", "queue_item.act"],
  "conditions": {
    "lead.reconcile_crm": [["owner"]],
    "queue_item.act": [["owner"], ["assigned"]]
  }
}
```

#### The Tenant Stays a Scope

The tenant comes from the session (RB10). Conditions narrow what is allowed
inside the tenant, and they never widen it. An object in another tenant is
refused with `scope_not_contained`, whatever its conditions state. This rule
does not change the tenant filter that a list already has.

## The Artifacts

PC3 requires files for each contract. The files for this one are in
[`contracts/rbac/`](../contracts/rbac/):

- **`model.schema.json`**: the schemas for a permission, a role, a condition, a
  grant and a scope.
- **`decisions.json`**: the conformance test cases for decisions. It contains a
  set of grants, the declared conditions, objects and a fixed `now`, followed
  by a list of checks. Each check names the grant in which it is made and the
  decision that it expects. One set of test cases judges every implementation,
  which is why RB7 requires a pure function.
- **`guard.json`**: the conformance test cases for the route guard (RB11). Each
  case names a requirement, a session, and a recorder that works or fails. It
  then states the answer that every binding gives. That answer is the decision
  that the handler receives, or the status, headers, problem and audit event of
  the refusal.
- **`guard.schema.json`**: the schema of `guard.json`. The contract check
  validates the file against it.

## Decisions

- **The permissions of a subject as the union of every grant that applies**.
  With a union, a person does not have to choose a capacity, and an additive
  model computes exactly that. However, it loses two properties on which RB6
  depends. First, no single grant authorizes an action, so the decision of RB8
  cannot name one, and an audit row cannot state the capacity. Second, one
  request can combine an auditor's read with an administrator's write. A
  separation of duties exists to prevent that combination.
- **The membership of a shared resource as a scope, with one grant for each
  membership**. A group, a shared list or a document with collaborators fits
  the `type:id` form of RB5, and containment would work on it. However, a
  person would then have one grant for each group to which they belong. RB6
  makes a session act in one grant at a time, so the person would have to
  choose a capacity to see their own groups. Membership is an access list on
  the row. It is checked after the permission, as the ownership case of RB10 is
  (RB10).
- **`checkAll([])` as true, because an empty list contains no permission that
  fails**. This is what the loop computes, and what `every` returns in a
  programming language. It is also a guard that allows every request. The
  author of the call site forgot to name a permission. Both operations refuse
  the empty list, with a reason that the caller can read (RB7).
- **Ownership as the scope of a grant**. If each person had a grant for their
  own set of records, ownership would be a scope. RB6 gives a session one
  grant, so a setter with a grant for their own records could no longer see
  anything else. RB10 already places ownership on the row, and RB11 decides it
  there.
- **A permission that removes the restriction of another permission**, such as
  `lead.act_any`. A permission never grants or widens another permission (RB6),
  and this one would exist only to do that.
- **An expression language**, such as CEL or OPA. If a reviewer cannot read a
  role quickly, nobody reviews it. A closed set of operators with OR-of-ANDs
  covers ownership, assignment, membership and time windows that differ by role
  (RB11).
- **NOT in a group of conditions**. RB6 has no negative grants, and a negated
  condition is a negative grant inside a role.
- **A scope option on the route guard**. With this option, a route could check
  a scope from its path in one declaration. However, the request chose that
  scope, and the guard is the one step that every route runs. Nothing would
  prevent the scope from being wider than the scope of the session. When a
  route names a scope, the handler decides it, under the containment of RB5
  (RB11).
- **A refusal hook that writes the response itself**. The product would then
  control the whole response, and each language would fail in its own way. For
  example, a hook that only logs and writes nothing sends an empty `200` in Go,
  and it leaves the request open in Express. A hook that returns its answer
  cannot cause either failure (RB11).
- **A `403` when a guard is configured with an undeclared permission**. The
  request stays refused. However, the answer looks exactly like a correct
  refusal, so the configuration fault is hidden. The event would also name an
  action that is not a permission. The guard therefore answers with an error
  (RB1, RB11).
- **A rule that every list is filtered in the query**. A query predicate is
  data retrieval, and access control is the object check alone. The object
  check is correct without any predicate, and most lists are limited in size
  and check each row. `constraint` is an optional optimization for the lists
  that are divided into pages or counted, and it agrees with the object check
  (RB11).
