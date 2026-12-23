# Secrets: How a Secret Reaches a Process, What Never Enters a Repository, and What Happens When One Leaks

## Why This Exists

Nearly every service needs secrets, such as a database password, an API key or
a signing key. A secret must reach the processes that use it, and it must not
be stored anywhere else. Source code and container images are copied widely and
retained for a long time. A secret stored in either one is exposed to everyone
who can read a copy.

This mistake is difficult to detect, because a service with a misplaced secret
still works correctly. Removing the secret from the current code does not
correct the mistake, because the repository's history retains it. When a
repository changes owner, the new owner receives its history as well (SE8).

This standard specifies how a service receives its secrets, how each secret is
named and declared, and where a secret must never appear. It also specifies
when a secret must be replaced, which is called rotation, and how to respond
when a secret leaks. Each repository declares only the secrets that its own
service needs.

## The Rules

### SE1. A Secret Reaches a Process as Configuration Does, and Never Through a Vendor SDK

Kind: **convention**

**A secret reaches a process in its environment, and the hosting platform
delivers it before the process starts.** Application code never fetches a
secret.

The *hosting platform* is the system that runs the service's processes,
together with the components that deliver configuration to them. It can include
an orchestrator, a managed container service or virtual machines.

This delivery is [factor III](https://12factor.net/config), unchanged. The OCI
runtime offers exactly two channels into a container that exist before the
process does. They are environment variables and mounted files. The declaration
(SE2) states which channel each secret uses:

| Delivery | The variable holds | Used for |
|---|---|---|
| `env` | The value. | This is the default. It is used for any value that is one line, such as a password, a token, an API key, a connection string, or a symmetric key as base64. |
| `file` | An absolute path, which is identical in every environment. The hosting platform has mounted the secret's content at that path. The variable's name ends in `_FILE`. | It is used for a private key or any multi-line PEM. Some tools that read environment variables corrupt a multi-line value, and others print it. It is also used for a token that the hosting platform mounts as a file and renews in place. |

A process reads its secrets when it starts, with the rest of its configuration
(standard 030, rule SC3). A `file` secret whose rotation mode is `reissue` is
different. The process reads that file again on each use, because the hosting
platform renews the file while the process runs.

A declared secret that is absent or invalid at start is a missing required
variable under SC3. The server reports `fail` on `/readyz`, names the secret,
and serves no traffic. A one-shot worker exits with code `78` (standard 035,
rule WK4).

**Application code contains no vendor SDK for secrets, no vault client and no
code that fetches a secret.**

The hosting platform's secret store holds the values at rest, and a process
sees only the variable. Fetching a secret in application code causes four
problems:

- **It adds a dependency.** The store's client library becomes a runtime
  dependency of every process (PC1).
- **It needs another credential.** The process needs a credential to the store,
  and no rule states how that credential is delivered.
- **It delays the start.** The process makes a network call before it serves,
  which SC6 does not permit.
- **It reveals the environment.** The code knows which store it is connected
  to. That is environment detection under SC3.

A *secrets operator* is a program that runs in an orchestrator and copies
secrets from the store. It, or a volume driver, can *render* the store into the
environment, which means that it puts the store's values there. Such a
component is part of the hosting platform's mechanism. The application sees
only the variable that the mechanism sets.

### SE2. Every Secret Is Declared, and the Declaration Is the Source of Truth

Kind: **convention**

**A service has a declaration of every secret that any of its processes
reads.** Each service has one such file, `secret-declaration.json`. It is
stored at the root of the directory that contains the service, and it is
validated against
[`secret-declaration.schema.json`](../contracts/secrets/secret-declaration.schema.json).

When a repository contains one service, that root is the root of the
repository. A process reads many configuration variables (030 SC3), and some of
them are secrets. The file lists only the variables that are secrets, and marks
each one as a secret:

| Field | Values | What it decides |
|---|---|---|
| `id` | A UUIDv7 (020 IP2), generated once | The target that an audit event names when the secret is rotated (SE8). It stays the same when the variable is renamed. |
| `name` | A name in the grammar of SE3 | The variable that the process reads. |
| `kind` | `password` · `secret` · `token` · `api_key` · `connection_string` · `signing_key` · `encryption_key` · `private_key` | The suffix of the name, the delivery, and which values the redactor looks for. |
| `delivery`, `path` | `env` · `file`, with the mount path | The channel through which the secret is delivered (SE1). |
| `purpose` | One sentence | It lets a reviewer ask whether each image that carries the secret needs it. |
| `backing_service` | A logical name, or `self` | The service that the secret gives access to. The one-credential rule of SE6 is counted over this field. |
| `owner` | A team or a role | Who rotates the secret and is responsible for it (SE7, SE8). |
| `issued_by` | `platform` · `static` | Whether the hosting platform renews the secret or a person must (SE6). |
| `max_age_days` | 1–365, required for `static` | The rotation policy (SE7). |
| `rotation` | `mode` (`restart` · `dual_window` · `reissue`) and `procedure` | How the secret is rotated without a code change, and where that procedure is documented (SE7). |
| `images` | A subset of `server` · `pool` · `jobs` · `migrate` | Which images carry the secret. `migrate` shares a secret with no other image (SE6). |

The declaration makes four checks mechanical:

- **An undeclared secret in the environment of a process is a finding.**
  Nothing that was tested reads it.
- **A declared secret that is absent at start prevents the process from
  serving.** The code reads it as a required variable (SE1, SC3).
- **The declared values are the values that the redactor recognises** (SE5).
- **The declared images are what the set of images is checked against** (SE6).

The declaration is a committed file, so it carries no value. The schema permits
only the listed properties, so nobody can add a `value` field.

**The declaration is documentation with a schema, and never configuration.** A
person reads it, and a gate reads it. No process of the service opens it, in
any image, at start or later. Deleting the file changes nothing that a running
process does. Only the gate that reads the file then fails.

A process learns its secrets in the same way as the rest of its configuration.
It reads named variables from its environment, per [factor
III](https://12factor.net/config) and SE1. The hosting platform's store renders
those variables (SE10), whichever store that is.

The declaration is not an input to that store, and it is not the mapping that
SE10 describes. The code names the variables that it reads. The declaration
records that list for people and for gates.

These people and checks read the declaration:

- **A reviewer.** The file answers two review questions. The first is whether
  each image needs each secret (SE6). The second is whether the owner and the
  age of a static secret are right (SE7).
- **The schema gate.** It validates the file against the schema on every change
  that affects the file.
- **The comparison gates.** They compare three things with the names in the
  file: `.env.example` (SE9), the mapping (SE10) and the environment of each
  image. A name that is on one side and not on the other is a finding.
- **The freshness check.** It compares the store's rotation dates with the
  `max_age_days` of each static secret (SE7).
- **An operator.** The operator uses this list for a rotation (SE7). The
  operator also uses it to rotate every secret when the repository leaves the
  organisation that owns it (SE8).

### SE3. A Secret's Name States Its Subject and Its Kind

Kind: **convention**

**The name of the variable is `<SUBJECT>_<KIND>`.** The subject is the backing
service's logical name in `SCREAMING_SNAKE_CASE`. It is identical in every
environment. The kind is one of a closed set, and it comes last:

| Kind suffix | The material | Delivery |
|---|---|---|
| `_PASSWORD` | A password to a backing service. | `env` |
| `_SECRET` | A shared secret that authenticates the other side, such as a webhook signing secret (055 AM7, AM8) or an OIDC client secret. | `env` |
| `_TOKEN`, `_TOKEN_FILE` | A bearer credential, which gives access to whoever presents it. | `env`; `file` when the hosting platform mounts it as a file |
| `_API_KEY` | A key that a provider issued. | `env` |
| `_URL`, `_DSN` | A connection string that contains a credential. | `env` |
| `_SIGNING_KEY`, `_ENCRYPTION_KEY` | Symmetric key material that the service itself holds. The subject is what the key signs or encrypts, and `backing_service` is `self`. | `env` |
| `_PRIVATE_KEY_FILE` | Asymmetric private key material. | `file`, always |

Correct names are `DATABASE_URL`, `SMTP_PASSWORD` and `STRIPE_WEBHOOK_SECRET`.
Names such as `PASSWORD`, `DB_PASS` and `SECRET_KEY` are never used. A kind
without a subject does not state what the password gives access to. An
abbreviation is a kind that a scanner does not recognise.

Three readers have to agree on which variables are secrets. They are a
Dockerfile scanner (SE5), the `.env.example` check (SE4) and a reviewer. The
closed set of suffixes lets them agree without reading the declaration.

**The name of an environment is never the first segment.** A name such as
`PROD_DATABASE_URL` means that the code knows that it runs in production. That
is the environment detection that SC3 forbids, expressed as a variable name.
Per [factor III](https://12factor.net/config), deployments differ in the value
under one name, and never in which name the code reads.

### SE4. No Secret Value Enters the Repository, at Any Point in Its History

Kind: **requirement**

**No file in the repository ever contains a secret value, in any commit.**

The rule covers the history and not only the current files, because a
repository is copied as a whole. Every clone, every fork, every pipeline
checkout and every copy that a new owner receives contains every commit.
Removing a secret in a later commit does not remove it from any of those
copies.

- **`.env` and `.env.*` are ignored by name, with one exception.** The file
  `.env.example` is committed, and it contains only names and placeholders. A
  placeholder has one of three forms. It is an empty value, or `<a description
  of where the value comes from>`, or a development URL whose password
  component is such a placeholder (SE9).
- **A secret scanner runs on every push and blocks a push that contains a
  secret.** It matches known credential shapes. It also matches high-entropy
  strings, which are strings that look random. In `.env.example`, it checks the
  placeholder grammar on each line whose name has a secret kind (SE3). It
  refuses the push in CI, as a gate. Where the Git host offers push protection,
  it also refuses the push there.
- **`job-secret-scan` is that gate** ([`010-ci.md`](010-ci.md)). The scanner
  must first pass this standard's conformance test cases, and only then does
  the job judge a repository. Push protection is an organisation setting and
  not a workflow. An owner of the organisation enables it under the
  organisation's code security settings.
- **The allow-list belongs to the shared CI job, and a repository adds nothing
  to it.** Each entry has a reason and a stated path. Two reasons are
  permitted: the development credential of SE9, and a conformance test case
  under `contracts/` that exists to be found. The same file also excludes a
  match that is not a value at all, such as an image reference that the scanner
  mistakes for one. An allow-list in the repository, an ignore file or an
  inline marker is a finding.
- **A secret that is found in history has leaked, even when a later commit
  removed it.** Rotate it first, as SE8 states. Rewriting history removes the
  value from one copy of a repository that has many copies. It also destroys
  the evidence of when the value arrived.

### SE5. A Secret Is Never in an Image, a Log Line, a URL or an Error Body, and It Is Recognised by Declaration

Kind: **requirement**

**A secret is never in an image.** No secret is present when the image is
built, because the secret reaches the process at start (SE1). A Dockerfile
`ENV` or `ARG` that names a variable in the grammar of SE3 is a finding,
whether or not a value follows. The image's history records a build argument,
and an environment default is stored in a layer ([`010-ci.md`](010-ci.md),
Principles 8 and 15). When a build needs a registry credential, the credential
is a build-time mount that leaves no layer. It is never a `COPY`.

**A secret is never in a log line, and the redactor recognises it by its
declaration.**

The *redactor* is the part of the log emitter that replaces a secret with a
marker. It does so at the boundary, before the line leaves the process, per
[`redaction.json`](../contracts/secrets/redaction.json). It has three layers,
and an earlier layer has more authority than a later one:

1. **By declared value.** At start, the process gives the emitter the value of
   every secret variable that its code reads. These are the declared secrets
   (SE2). The emitter then searches every string, at any depth, of the object
   that it is about to write. It replaces each occurrence of a declared value
   with `[redacted:<NAME>]`.
2. **By field name.** `redaction.json` contains a closed list of field names,
   and the whole value of such a field is replaced with `[redacted]`. The list
   contains the credential headers of [RFC
   9110](https://www.rfc-editor.org/rfc/rfc9110) and [RFC
   6265](https://www.rfc-editor.org/rfc/rfc6265). It also contains the token
   fields of [RFC 6749](https://www.rfc-editor.org/rfc/rfc6749). This layer is
   necessary because the service cannot declare every secret that it receives.
   Examples are an inbound `Authorization` header and a caller's password.
3. **By shape.** This third layer is a best effort only. It uses a regex for a
   known key prefix, or an entropy threshold. It is an additional protection,
   and never the main mechanism.

The strings that the first layer searches include a message, a nested error, a
stack, an argument vector and a query string. The marker tells a reader which
secret reached a log line, and it does not disclose the secret. For a
connection string, the redactor looks for the password component as well as the
whole value. A driver can quote the password without the URL around it.

The order of the layers is part of the rule. Suppose that a redactor consults
the shape *before* it applies the declaration. To avoid false positives, it
then reduces the declared set to the values that look like secrets. Such a
redactor does not redact a passphrase of four words, but it passes every test
whose secret looks like a key. One conformance test case contains such a
passphrase, to detect this error.

A declared value is a secret because it is declared. This rule states the
mechanism for the principle in SC2, *name the key, never its value*.

**A secret is never in a URL, and never in an error body.**

A credential in a query string appears in the access log of every proxy, load
balancer and browser on the path. None of them redacts it. Credentials travel
in headers or in bodies. Signed URLs are not an exception, because
[`026-blob-storage.md`](026-blob-storage.md) BS5 issues none.

The `detail` member of an error under [`050-http.md`](050-http.md) HA3 is never
a secret, a connection string or a stack. The redactor of layer 1 runs before
the problem+json serializer as well as before the log emitter. It is needed in
both places, because a driver's error message is the same string in both.

### SE6. One Credential per Backing Service per Service, the Least per Image, and Platform-Issued Before Static

Kind: **requirement**

**A service has one credential for each backing service that it uses.** The
Terms section of standard 000 defines *credential*. A second key to the same
provider is a second secret that must be rotated and that can leak. It also
makes it unclear which credential identifies the service.

The migration credential is the one designed exception. It has a stronger role
on the same database ([`025-structured-data.md`](025-structured-data.md) SD3),
and it is declared with a subject of its own.

**Each image carries only the credentials that its jobs declare**
([`035-workers.md`](035-workers.md) WK8). The server, the pool and the jobs
image carry the runtime credential. The migrate step receives the migration
credential and nothing else, and no other process receives that credential.
When the migrate step runs the server image, the server process still never
receives it.

No image carries a credential to a backing service that another service owns.
SD13 states the same boundary between services, from the side of the database.
The `images` field of the declaration records which images carry each secret.
The schema does not permit a secret whose images include `migrate` to include
any other image.

**A credential that the hosting platform issues is preferred to a static one.**
Some backing services accept an identity that the hosting platform asserts. For
a pipeline, the CI system asserts it. The service then uses that identity, and
declares it as `issued_by: platform` with the rotation mode `reissue`. Examples
are workload identity, an IAM role that is bound to the process, and OIDC
federation from a pipeline to a cloud or a registry. Such an identity has these
properties:

- It is short-lived.
- It is never in a store that a person reads, and it is never in history,
  because no person ever held it.
- It is valid only for the workload that presents it.
- It is renewed without any action by a person.

A *static* credential is a long-lived value that a person must rotate. It is
the fallback for a backing service that offers nothing better. Examples are a
mail relay, most payment providers, and a database without identity
integration. It is declared as `issued_by: static`, and it must then have a
maximum age (SE7).

A static credential is the second choice, and it is not forbidden. Many backing
services cannot meet a rule that forbids it, and the rule would be ignored for
those services.

### SE7. Every Secret Has an Owner and a Maximum Age, and Rotation Never Needs a Code Change

Kind: **requirement**

**Every static secret declares who owns it and how old it can become.** The
default is ninety days, and the upper limit is a year. By the time a credential
is older than that, the people who knew where it was used have left.

The hosting platform's secret store records the date of the last rotation.
Nothing reports an error when a rotation does not happen, so the check compares
two dates. 057 JB8 uses the same reasoning for periodic jobs. A static secret
is a finding when it was last rotated longer ago than `max_age_days`, or when
it was never rotated.

**Rotation is a change of value and a restart, and never a change of code.** A
process reads its secrets at start (SE1). Rotating a static secret therefore
means delivering the new value and restarting the processes. The declaration
names one of two modes:

| Mode | Sequence | When |
|---|---|---|
| `restart` | Change the value at the backing service. Deliver the new value. Restart the processes. | The backing service accepts only one credential at a time. Authentication fails between the change and the last restart, and the procedure states how long that period is. |
| `dual_window` | Issue a second credential. Deliver it. Restart the processes. Revoke the first credential. | The backing service accepts two credentials at once, as most do. No process ever holds an invalid credential. 055 AM7 uses the same overlap for webhook secrets. |

The third mode, `reissue`, is the hosting platform's mode for the credentials
that it issues. It needs no procedure from the service.

The procedure for a static secret is in the repository's operations
documentation, at the path that the declaration names. Rule 3 of AGENTS.md puts
every procedure that a person runs in that place. **The rotation itself
exercises the procedure.** The check that detects a stale secret therefore also
detects a procedure that nobody ran.

### SE8. A Leak Is Answered by Rotation First, Investigation Second, and an Audit Event, and Never by Rewriting History

Kind: **requirement**

**When a secret is known or suspected to have left its declared places, the
first action is to rotate it.**

The first action is not to find out how the secret leaked, or to assess whether
anybody saw it. The exposure of a leaked value ends only when the value stops
working. The value stays valid for every minute that is spent on an
investigation first.

The sequence is therefore fixed:

1. Rotate the secret, or revoke it when nothing needs a replacement yet.
2. Investigate how the secret leaked.
3. Correct whatever put the secret in the wrong place.

**The rotation is audited**, under [`080-audit.md`](080-audit.md). The audit
event names the secret by its declaration, and never by its value. Its fields
are:

- **`action`** is a permission that the product declares, `secret.rotate` or
  `secret.revoke`, per AE3. The `auth.*` namespace belongs to standard 080, and
  it is not extended for this purpose.
- **`target`** is `{ type: "secret", id: <the declaration's id>, display: <the
  variable name> }`. This is the reason that the declaration contains an id.
- **`actor`** is the operator, or `system` when the hosting platform rotated
  the secret automatically.
- **`changes`**, when present, contains `{ field: "value", redacted: true }`
  and no value on either side (AE4).

A rotation event that contains the new value is itself a leak. The audit store
retains it for longer than any other store retains a record. The event is valid
against the audit schema, but the conformance test cases reject it.

**History is not rewritten.** A secret in a commit is in every clone, including
clones that the owner of the repository cannot see. Rewriting the branch
removes the secret from one copy. It also destroys the record of when the
secret arrived, and of who was able to copy it since. After the rotation, the
value no longer works, and the commit is evidence.

**When a repository leaves the organisation that owns it, every secret that it
ever referenced is rotated.** The declaration is the list of those secrets.
Every value that was ever delivered for that list, in any environment, is
rotated at that point. From that day, the organisation that it left does not
control the repository's history, its pipelines or the people who work on it.
The same duty applies when a repository arrives from another organisation.

### SE9. Local Development and the Pipeline Use Their Own Secrets, and `.env.example` Is the Contract

Kind: **requirement**

**A developer's machine never holds a production secret, and neither does a
pipeline that is not deploying.**

Development uses development backing services, such as a database, a cache, a
mail sink and a mock provider. The repository's own tooling starts them on the
developer's machine.

The file that starts such a backing service also creates its credential. That
file is a compose file, and it sets the container's password and the service's
connection string in one place. The credential gives access to nothing that
exists anywhere else. That one file is therefore permitted to contain that one
literal value, and the scanner's allow rule applies only to that file. The same
literal value anywhere else is a finding under SE4.

**`.env.example` names every variable that a process reads, including secrets,
with placeholders.** The gate that reads the declaration also reads this file.
A declared secret that is missing from `.env.example` is a finding. A variable
in `.env.example` that is missing from the declaration is also a finding.

A developer copies the file to `.env`, which is ignored (SE4), and replaces the
placeholders. The developer then runs the one-shot worker as 035 WK4 states,
with `--env-file .env`. A provider's sandbox key belongs to one developer and
is never shared.

**The CI system holds the pipeline's credentials** in its own secret store.
They are scoped per repository and per environment. They are granted under the
least-privilege `permissions:` that [`010-ci.md`](010-ci.md) requires. OIDC
federation to a cloud or a registry is preferred to a static key (SE6).

A pipeline never prints a credential and never writes one to an artifact. It
never passes one into an image build, except as a build-time mount (SE5).

Some runs read a different or an empty secret store, such as a run from a fork
or from a dependency bot. Such a run fails for that reason, and the failure is
visible. It fails in a job that only uploads or publishes, because standard 010
keeps those jobs separate from the others.

### SE10. The Store Renders Into the Environment Through the Runtime's Own Mechanism, and There Is One Store per Hosting Platform

Kind: **convention**

SE1 states that a process sees a variable and never fetches a secret. This rule
states how the variable gets its value. It names the class of mechanism for
each runtime, and the properties that every implementation of that mechanism
must have. A repository then does not invent another class of mechanism.

**Each hosting platform has one secret store. The hosting platform determines
which store it is, and the repository does not.**

A store is a running service with three properties that the declaration (SE2)
relies on:

- **Every value is versioned.** A rotation creates a new version. The previous
  version still exists for the `dual_window` mode (SE7).
- **An access log records every read and write, and names the principal.** The
  *principal* is the person or the program that made the request. An
  investigation of a leak (SE8) can therefore consult the log.
- **Access is scoped per environment and per service.** The production workload
  and the named owner can read the production value, and nothing else can.

The hosting platform's own manager meets these properties. It can be the
hosting provider's manager, a hosted manager or a self-hosted one. A repository
does not choose a different one because its author prefers it, for the reason
that [`000-platform.md`](000-platform.md) PC1 gives. The document
[`solutions/032-secrets.md`](../solutions/032-secrets.md) lists the
implementations that meet the properties.

**A file of encrypted values that is committed to the repository is not a
store, and this rule has no exception.**

It covers values that are encrypted in place inside a committed configuration
file. It also covers the *sealed* form, in which a controller in the cluster
holds the private key. Each of these three reasons is sufficient on its own:

1. **A repository's history is permanent, and the repository can change
   owner.** Deleting the file does not remove it from any clone or fork. When a
   repository changes owner, it carries every version of every value that it
   ever held. When the key is compromised, every value in the whole history is
   compromised with it. A store is different, because its old versions can be
   destroyed.
2. **It keeps the delivery step and adds a second path beside it.** The
   encrypted values are useless without a key. That key reaches the running
   system through the mechanism that this rule already specifies. The benefit
   is one delivery instead of many. The cost is a master key whose compromise
   exposes everything. [`010-ci.md`](010-ci.md) Principle 12 and PC1 do not
   permit a second mechanism for the same delivery.
3. **A required value is never in the repository** (SC3). A secret is required
   by definition, because a process without it does not serve. No form of its
   value therefore belongs in code, whether it is encrypted or not. The
   repository contains the mapping that is described below, and nothing else.

The sealed form fails for the same three reasons, and it also breaks SE7. A
rotation becomes a commit that looks the same as any other edit. When a
rotation does not happen, nothing detects it.

**The store renders into the environment through the runtime's mechanism, and a
repository contains only the mapping.**

The hosting platform performs that step, before the application reads the
variable. The *mapping* is a deployment manifest. For each declared secret, it
names the path in the store and the form that the secret takes, and never a
value. It is committed beside the deployment configuration, with one mapping
per environment. The names in the declaration are checked against it (SE2):

| Runtime | Mechanism class | `env` | `file` | Notes |
|---|---|---|---|---|
| An orchestrator with a native secret object | One option is a secrets operator that copies the store into the orchestrator's native secret objects and keeps them current. The workload reads those objects as variables or as a projected volume. The other option is a driver that mounts the store directly as files. It also copies to a native object where variables are needed. | The orchestrator's per-variable reference to the synchronised object | A projected volume at the declared `path`. The driver rotates it in place, which is what `reissue` needs. | When a person or a pipeline writes a native secret object, it is a copy that nobody rotates. The secrets operator owns the object. Sealed or encrypted secrets in the repository are the committed file of encrypted values that is described above. |
| Managed container services | The service's task or revision definition refers to the store entry by its identifier, and the hosting platform injects the value at start. | Native | Native where the hosting platform mounts secrets as files. Otherwise, the process receives the material in `env` and writes it to its declared path itself, at start and before it serves. | Every major provider's container service does this for its own secret manager. A hosted manager reaches the service by synchronising into that native store. |
| Virtual machines and init-system units | An agent renders the store into the unit's environment file or its credential directory before the unit starts. It uses the identity that the hosting platform gives to the machine. | An environment file that the agent renders, with mode `0600`, owned by the service user | The init system's credential directory. The declared path is a symlink to that directory, or the path itself. | The agent runs as its own unit, with its own credential to the store. The service unit has no such credential. |
| The developer's machine | `.env` per SE9, completed from `.env.example`. | `--env-file .env` | A path under the repository's ignored directory | It never holds a production value. A hosted manager's development configuration for each developer is permitted as the source of that `.env`. The process is still not a client of that manager. |
| The pipeline | The CI system's own secret store, per SE9. OIDC federation to the cloud is preferred. | Native | A job step writes the material to the runner's temporary directory and removes it. | The pipeline's secrets are for building and publishing. A job that deploys gives the hosting platform a reference, and never a value. |

**Every mechanism in the table has the four properties below.** A mechanism
outside the table is disqualified when it lacks one of them:

1. The environment of the process is complete before the process starts (SE1).
2. The component that holds the store credential belongs to the hosting
   platform. It runs with its own identity, and it is not the application
   process.
3. A rotation is a new version in the store. The processes receive it when it
   is rendered again and they restart (`restart`, `dual_window`), or in place
   (`reissue`). No code changes (SE7).
4. The store's access log records that the hosting platform's component read a
   value, and never that an application process did.

In some mechanisms, the application holds a store credential, fetches at start,
or caches values on a disk that it manages. The table does not contain such a
mechanism. It is the vendor SDK that SE1 forbids, even when it is called a
secrets operator.

**Rotation goes through the store.** Write the new version, and let the
mechanism render it. Then restart the processes or not, as the mode in SE7
states. The procedure that a person runs is in the repository's operations
documentation. It names the path in the store and the mechanism, and never the
value.

## What Is a Secret

The definition of *Secret* in the Terms section
([`000-platform.md`](000-platform.md#terms)) gives the test. A value is a
secret when its disclosure grants access, or lets somebody forge something that
this service trusts.

| Value | Secret? | Kind and delivery | Why |
|---|---|---|---|
| Database connection string with a password | yes | `connection_string`, `env` | The password inside it grants access. The whole string is declared and redacted, and so is its password component. |
| Migration connection string | yes | `connection_string`, `env`, `migrate` only | It has a stronger role. It is a second credential by design (SD3). |
| Webhook signing secret, either direction (055 AM7, AM8) | yes | `secret`, `env` | A person who has it can forge deliveries. The service uses it to verify them. |
| Session cookie signing key; field-level encryption key | yes | `signing_key` / `encryption_key`, `env`, `self` | The first can forge sessions. The second can read the data that it protects. |
| A CA bundle, a TLS certificate, an OIDC client id | no | configuration | These values are public. The private key that belongs to a certificate is a secret, and so is the client secret that belongs to a client id. |

## The Artifacts

Per PC3, these files are under [`contracts/secrets/`](../contracts/secrets/):

- **`secret-declaration.schema.json`** is the schema of the declaration in SE2.
  It contains the name grammar of SE3 as a `$defs` pattern, and the conditional
  rules that this document states in prose.
- **`redaction.json`** states the mechanism of SE5 as data. It contains the
  forms of the marker, the substring and connection-string rules for declared
  values, and the closed list of field names.
- **`corpus.json`** contains the conformance test cases in six parts: `names`,
  `declarations`, `redaction`, `forbidden_locations`, `rotation` and
  `leak_response`.

## Decisions

Each item names an alternative that this standard does not use, and states the
reason.

- **`secrets.json` as the name of the file.** This name is shorter. However, a
  reader, a scanner and an ignore rule all interpret it as a file of values.
  The chosen name states what the file is, which is a declaration. It also
  matches the name of the schema that validates the file (SE2).
- **The file under a deployment directory, beside the mapping.** Each
  environment has its own mapping, but each service has only one declaration. A
  reader expects a directory of deployment manifests to contain references to
  values. The declaration is not deployment configuration (SE2).
- **A process that reads the declaration at start.** A committed file would
  then be a runtime input, which is configuration outside the environment
  (factor III). The process would also have a second list of what it reads,
  beside its own code, and the two lists would start to differ. A flag
  declaration ([`038-feature-flags.md`](038-feature-flags.md) FF2) is
  different. It is built into the image, because the process evaluates flags by
  name from it. A process does not evaluate a secret, but reads a variable that
  its code names (SE2).
- **An allow-list in the repository.** gitleaks reads a `.gitleaks.toml`, a
  `.gitleaksignore` and a `gitleaks:allow` marker from the files that it scans.
  Each one is an exemption that nobody outside that repository reviews. The
  shared CI job makes all three ineffective and reports them. The only
  allow-list belongs to the shared job, where each entry is a reviewed change
  (SE4).
- **The scanner's own GitHub Action.** It needs a licence key for an
  organisation, and it reads the repository's own allow-list. The shared CI job
  runs the published image, pinned by digest, and contains the allow-list
  itself (SE4).
