# Developer Commands

## Why This Exists

A *gate* is a check that stops a change when it fails. A gate runs in two
places: in the CI pipeline and in a developer's terminal. The shared CI jobs
specify what the pipeline runs. This standard specifies what the developer
runs, so that both run the same command.

Two defects occur without it. When a command is missing and nobody reads the
error, the result looks the same as a gate that passed. When a command exists
but runs a different check, the result is worse. The developer reads a passing
result, but the gate did not run.

## The Rules

The commands in this standard are scripts in a package's `package.json` file. A
*script* has a name, such as `lint`, and a body, which is the command that the
name runs.

### DC1. A Command Name Means the Same Thing in Every Repository

Kind: **convention**

A developer moves between repositories. If each repository named its commands
differently, the developer would have to learn a new vocabulary in each one. A
command name therefore has one meaning everywhere.

For example, `dev:client` starts the client's development server. It does so in
a repository whose backend is Express, in one whose backend is Go, and in one
whose backend is PHP. The name states what the command does. It does not
describe what else the repository contains.

`dev` means *start the whole local stack*, which is every process that the
product needs on a developer's computer. A package that contains only a client
does **not** use the name `dev` for its development server. The fact that the
client is the only process there is not a reason to do so. A package with one
process has no stack to start.

In some repositories, Docker Compose or a Makefile starts the whole stack. The
stack is then outside the scope of `package.json`, and no `dev` script is
defined.

### DC2. A Script's Body Is the Invocation Its Gate Runs

Kind: **convention**

A script contains the same command that its gate runs in CI. A command that is
only equivalent does not comply. A command that checks more, or one that is
easier to use, does not comply either. The only difference is the `pnpm exec`
prefix, which a script does not need. The package manager has already added
`node_modules/.bin` to `PATH`.

The shared CI job remains the single definition of the command
([`010-ci.md`](010-ci.md) Principle 2). The script is derived from that
definition and is not a second definition. Its purpose is to let a developer
run the defined command from a terminal.

A flag is part of the command. For example, `--deny-warnings` stays in a `lint`
script even when the lint job runs with `warn_only`. The `warn_only` input is a
property of the *job*, and it decides whether a finding fails the build. It is
not a property of the command. If the local command omitted the flag, it would
report a different set of findings from the set that the repository is
correcting.

**The one declared exception is `test:unit`.** The job
`job-test-unit-js-vitest` generates a list of coverage exclusions for each
unit, such as the client or the server. Its full command line therefore cannot
be a fixed string. The script reproduces the *verdict*, which is whether the
tests pass. It does not reproduce the *telemetry*, which is the coverage
measurement.

Two flags produce the verdict. `--dir` decides which tests run, and
`--passWithNoTests` decides whether an empty unit passes. The generated
exclusions change only the denominator of the coverage percentage. The job
never compares that percentage with a threshold.

### DC3. The Repository's Shape Decides Which Commands Exist

Kind: **convention**

The commands in this standard are not a fixed list that every package must
have. A package has the commands that match what it contains:

- A package that builds a client has `build`.
- A server has `build:server`.
- A TypeScript library has `build:lib`.
- A package with a Node server has `start`, `dev:server` and a `dev` script
  that starts the other development scripts.
- A package that uses drizzle has `db:push`.

A package that contains none of these has none of the commands, and it complies
with this rule.

**The rule applies in both directions.** A canonical command is one that the
table in [The Commands](#the-commands) defines, with the condition for its
presence. A missing command is wrong when its condition is true. A command that
is present when its condition is false is equally wrong. The most common way
for a command to become out of date is to remain after its reason has gone. A
gate that only requires commands to be added cannot detect this.

The repository's own `ci.yml` shows its shape. It states which shared CI jobs
the repository calls, and the `workdir` and `dir` of each call. When a script
runs a shared CI job's command and no job in `ci.yml` requires it, the script
has remained after its gate was removed. The rule does not affect a script that
DC6 permits. For example, a repository's own `format:write` runs
`prettier --write`, which no gate runs.

### DC4. No Second Name for a Command That Already Has One

Kind: **convention**

When two names run the same command, both continue to work, so nothing fails
and nobody notices. The repository then has two answers to one question. When a
name is wrong, rename the command. Do not add the correct name beside the wrong
one.

### DC5. A Script Never Reaches a Local Binary Through the Package Manager

Kind: **convention**

A script calls an installed program by its own name. It does not call the
program through the package manager. Examples of the incorrect form are
`pnpm vitest`, `npx drizzle-kit`, and `npm run build` inside another script.
The program is already on `PATH`. The prefix starts an additional process, and
it makes one command look like two.

A script is permitted to use the package manager in one case, which is to call
*another script*. No other way to call a script exists. For example, the `dev`
script correctly runs `pnpm dev:client` and `pnpm dev:server`.

### DC6. A Repository Is Permitted to Add Commands, Under the Same Rules

Kind: **convention**

This standard does not forbid a script that is specific to one repository. For
example, `generate-erd` can be useful work that belongs to one repository only.
Such a script has three limits:

- It cannot use a canonical name for a different purpose.
- It cannot duplicate a canonical command under a different name.
- It cannot call an installed program through the package manager.

### DC7. A Document Naming a Command Names One That Exists

Kind: **convention**

An `AGENTS.md`, a `README`, a comment in a Dockerfile and an operations runbook
all contain commands. A reader runs the command as the document states it, so
the command must exist.

When the command is canonical, the document gives the name of the script and
not the underlying tool. The document then remains correct when the flags of
the tool change.

## The Commands

| Command | Body | Present when |
|---|---|---|
| `dev` | `concurrently -k -n client,server -c cyan,magenta "pnpm dev:client" "pnpm dev:server"` | The package is responsible for the whole local stack. |
| `dev:client` | `vite dev` | The package builds a client. |
| `dev:server` | `NODE_ENV=development tsx watch server/index.ts` | The package has a Node server. |
| `build` | `vite build` | The repository calls `job-build-js-vite`. |
| `build` | `astro build` | The repository calls `job-build-js-astro`, for a static site. |
| `build:server` | `esbuild server/index.ts --platform=node --bundle --packages=external --format=esm --define:process.env.NODE_ENV='"production"' --outfile=dist/index.js` | The repository calls `job-build-js-esbuild`. |
| `build:lib` | `tsc -b tsconfig.build.json` | The repository calls `job-build-ts-lib`. |
| `start` | `NODE_ENV=production node dist/index.js` | The package has a Node server. |
| `typecheck` | `tsc -b --noEmit` | The repository calls `job-typecheck-ts-tsc`. |
| `lint` / `lint:<target>` | `oxlint <dir> --type-aware --deny-warnings` | The repository calls `job-lint-js-oxlint`. Each call has one script. |
| `format` / `format:<target>` | `prettier --check <dir>` | The repository calls `job-fmt-js-prettier`. Each call has one script. |
| `test:unit` / `test:unit:<unit>` | `vitest run [--dir <unit>] --passWithNoTests --coverage` | The repository calls `job-test-unit-js-vitest`. Each call has one script. |
| `test:watch` | `vitest` | The package has tests. |
| `db:push` | `drizzle-kit push` | The package has drizzle-kit as a dependency. |

**`dev:server` contains no port number.** The server reads the variable `PORT`.
When the variable is not set, the server uses a constant in its code
([`016-local-development.md`](016-local-development.md) LD1). A person who
needs a specific port sets the variable.

**`format` only checks the files, and the command that corrects them is not
canonical.** The gate reads the result of `--check`. `--write` is a different
command, and no job runs it. A person who needs it can type
`prettier --write <dir>`, or the repository can add its own script under DC6.
If this table contained that command, it would be a canonical command that no
gate runs.

**A name has a suffix only when the package has several of the same thing.**
One lint target is named `lint`. Three lint targets are named `lint:client`,
`lint:server` and `lint:shared`. If a script named `lint` checked only one of
three directory trees, its name would be misleading.

**`db:push` is a convenience for local development, and it never runs against a
deployed database** ([`025-structured-data.md`](025-structured-data.md) SD2). A
schema change reaches a deployed database through a migration.
