# Local Development: The Ports of a Development Stack, and Where Each Number Is Stated

## Why This Exists

A listen port is the number at which a server accepts connections. Four files
often state it separately: the client's build configuration, the server's
default value, the development script and the compose file. Each file can be
valid on its own while the four disagree, and no tool compares them.

The result is a development stack that appears to start correctly. The
container runs and its logs report that it is serving, but no process listens
on the published port. A request to that port fails, and nothing identifies the
configuration as the cause.

This standard requires each port number to be stated in one place, in the file
that holds the values that vary by deployment. It also specifies how ports are
assigned, how the development image is built, and how a new clone reaches a
working stack.

## The Rules

### LD1. A Process Reads Its Listen Port From the Environment, With a Default in Code

Kind: **convention**

The environment variable is `PORT`. When it is absent or empty, the process
listens on a default port, which is a constant in the code. No third source is
permitted. A configuration file can state a listen address only when the
environment overrides it. The value in the environment always takes precedence.

```ts
const port = parseInt(process.env.PORT || '5000', 10)
```

```go
port := os.Getenv("PORT")
if port == "" {
    port = "8080"
}
```

**A default is required.** A process that refuses to start without `PORT` does
not follow this rule. The [service standard](030-service.md) SC3 says that a
*required* variable has no default. That rule governs variables that have no
safe value, such as a database address or a signing key.

A listen port has a safe value, so there is no benefit in requiring an operator
to set it. An operator who wants a specific port sets the variable. An operator
who has no preference wants the process to start.

**The default is a constant, and it is not read from a file.** A file would be
a second place that states the number. It is also the place that nobody checks
when the number is wrong.

**This standard specifies the mechanism, and it does not specify the number.**
The tools of each programming language already assume a default port. A service
keeps the number that it started with. A change of number breaks the addresses
that people already use. It adds no benefit, because the mechanism already lets
an operator choose the port.

### LD2. A Container Binds Defaults, So a Development Compose File Sets No Port

Kind: **convention**

A process *binds* a port when it starts to listen on it. A *compose file* is
the Docker Compose file that lists the services of a stack.

In a development compose file, `PORT` is absent from the `environment:` block
of every service. Each process therefore binds its own default port. Under LD1,
a reader finds that default by reading one constant.

The compose file maps each port of the host to a port of a container. The
*host* is the computer that runs the containers. In each mapping, the number on
the left is the host port, which comes from the block that LD3 defines. The
number on the right is the default port in the container:

```yaml
ports:
  - "2900:5173"   # the client development server
  - "2901:5000"   # the API
  - "2902:5432"   # the database
```

**A deployment is the exception, and it is the reason for LD1.** With host
networking, a deployment has no port mapping. The process then listens directly
on a port of the host. The deployment sets `PORT`, and the process uses that
value. The same mechanism serves both cases, so a deployment needs no special
rule.

**A port from the block does not appear in application code.** A client's build
configuration that names such a port is a defect. A configuration that names a
container port outside the block is not a defect. LD3 states that a container
port is whatever the image binds. For example, a reverse proxy in front of a
development server names a container port in its own configuration. If that
port is wrong, the first request fails.

**No part of the stack detects where it is running**
([`030-service.md`](030-service.md) SC3). No variable announces that a process
is inside a container, and no code changes its behaviour because of such a
variable. The differences between a developer's computer and a deployment are
values.

### LD3. Host Bindings Come From One Aligned Block of Twenty

Kind: **convention**

Two development stacks cannot run on one computer at the same time when they
publish the same host port. Each stack therefore has its own block of ports.

Every host port that a development stack publishes is inside one block of
twenty consecutive ports. The first port of the block is called the *base*, and
it is a multiple of twenty. The block contains the ports from the base to the
base plus nineteen, inclusive.

**No host binding is privileged.** A privileged port is a port below 1024. No
service ever publishes one on the host. A container that serves TLS on 443
publishes it on the host at offset eight of the block.

**Each block is allocated to one project.** The allocations are recorded in
[`../ports.json`](../ports.json). A project that is not in that file has no
allocated block. It is never exempt from this rule.

**The ports inside a container are never part of the block.** A container port
is whatever port the image already binds. On the compose network, one service
reaches another at the container port, and it does not use the block.

### LD4. Offset Zero Is What a Person Opens in a Browser

Kind: **convention**

An *offset* is the position of a port in the block, counted from the base. The
offsets are fixed, so a person who moves between stacks learns one convention,
and does not learn a new one for each project.

| Offset | Role | Offset | Role |
|---|---|---|---|
| +0 | The edge, over HTTP | +8 | The edge, over TLS |
| +1 | The API, reached directly with a token | +9 | The debugger |
| +2 | The primary database | +10 / +11 | Mail: SMTP and its user interface |
| +3 | The user interface for database administration | +12 | The user interface for observability |
| +4 | The object storage API | +13 / +14 | Telemetry: gRPC and HTTP |
| +5 | The object storage console | +15 | The health check |
| +6 | The identity provider | +16 to +19 | Not assigned; each project can use them for its own purposes |
| +7 | The management and health port of the identity provider | | |

**Offset zero is the address that a person types into a browser**. Nothing else
defines it. In some stacks, a client development server hosts the pages and
forwards API requests to the backend. That server then has offset zero. In
other stacks, one process serves both the pages and the API. That process has
offset zero, and offset one is not used.

The backend does not have offset zero in the first kind of stack, although it
is the process that is deployed. If it had offset zero, the documented main
address would answer nothing in local development.

**Offset zero is the edge.** The *edge* is the one process that a browser
connects to, and it routes requests to all the others. When a stack has a
reverse proxy in front of it, that proxy has offset zero. The reason is the
same as for a client development server. In every stack, the edge is the
process that answers at the address that a person types.

**Offset one is the API.** It is published so that a developer can reach the
API directly with a token, and for no other reason. A browser connects to the
edge. A request that arrives at offset one has not passed through the edge, so
it has skipped everything that the edge does.

**A stack that runs without containers has no separate allocation.** A process
that runs *natively* runs directly on the host. Native processes and processes
in containers bind the same default ports. A person who runs two projects
natively sets `PORT` for one of them.

A client development server does not need the setting `strictPort`. That
setting stops the server when its port is in use. Without it, the server takes
the next free port and does not report an error. This could cause a failure if
that number was the default port of another server in the stack.

That failure cannot happen here, for two reasons. The default ports of the
different languages are not adjacent, and the proxy reads the port of its
target from `PORT`. Taking the next port is useful instead, because two client
servers can then run natively at the same time.

### LD5. The Development Image Says So in Its Name, and It Never Ships

Kind: **convention**; it never ships: **requirement**

A repository builds two kinds of image, and a reader must know which file
builds the image that is running. The file that builds the development image is
therefore always named `Dockerfile.dev`. The file that builds the shipped image
keeps the name `Dockerfile`. The shipped image is thin, which means that it
contains only what the service needs to run. [`010-ci.md`](010-ci.md) Principle
8 governs it.

The two images have opposite purposes, and they share nothing:

| | `Dockerfile` | `Dockerfile.dev` |
|---|---|---|
| Contents | A built artifact, copied into the image | The build tools, and no source code |
| Source code | Never present | Mounted from the host at run time |
| Dependencies | Only those that the service needs at run time | The full dependency tree, including the build tools |
| After a code change | CI builds the image again | The change is visible without a restart |

**Each service that `docker compose up` leaves running builds a development
image.** The name of the Dockerfile shows which of the two images a service
uses. A compose file can contain a long-running service that builds the shipped
image. That file then runs a deployment, whatever the file is called. The
contents of the compose file decide this, and its name does not.

**Two kinds of service are exceptions, and both are correct:**

- **A one-shot service.** It declares `restart: "no"`, runs one command and
  exits. Examples are a migration and a seed, which is a job that writes
  initial data. A one-shot has no source files to watch for changes. When it is
  built in the same way as the shipped image, `up` also tests the shipped
  artifact.
- **A service with a Compose profile.** A profile makes a service optional, so
  a plain `up` never starts it. A repository can offer its shipped image
  locally in this way, without making that image the default.

**A repository that contains several services has one `Dockerfile.dev` for each
service, under `services/<name>/`**. The layout section of
[`010-ci.md`](010-ci.md) defines that directory. The rule about the name
applies to each of these files. Two services in two languages cannot share one
image of build tools. A conformance checker that read only one file at the root
of the repository would find none of them. The checker therefore searches the
whole directory tree.

### LD6. The Development Image Installs From the Lockfile, With the Pinned Package Manager

Kind: **convention**

A *lockfile* records the exact version of every dependency. The repository also
declares, or *pins*, one version of its package manager. The development image
reads that pinned version when it is built. The version is never typed a second
time in the image.

```dockerfile
RUN npm i -g "pnpm@$(node -p "require('./package.json').packageManager.split('@')[1]")" \
    && pnpm install --frozen-lockfile
```

**A development image that resolves dependencies differently from CI proves
nothing.** A program that works in that image can still fail in CI. An
installation with a different package manager produces a dependency tree that
nobody else has. An installation from a lockfile that is not in the repository
has the same effect. Both hide exactly the kind of failure that a developer
most wants to find before a push.

**The image reads the pinned version and does not restate it.** A version that
is typed into the image is a second source of truth. The two versions then
become different, and nobody notices. This is [`010-ci.md`](010-ci.md)
Principle 1, applied inside a Dockerfile.

**The image does not use Corepack to install the package manager.** Corepack is
a tool that was distributed with Node.js to select a package manager. Node 25
and later do not include it, so `corepack enable` fails there. The npm command
above works on every Node version, on a host and in an image.

### LD7. The Dependency Tree Is a Named Volume the Container Populates

Kind: **convention**

The repository is mounted into the container from the host, which is called a
*bind mount*. A *named volume* is storage that Docker manages under a name. A
named volume is mounted over the dependency directory, so the container never
sees the host's copy of that directory. The container installs the dependencies
into the volume when it starts for the first time.

```yaml
volumes:
  - .:/app
  - app_node_modules:/app/node_modules
```

**The reason is architecture, and it is not speed.** A container often runs a
different operating system or processor architecture from its host. A
dependency tree that contains compiled binaries is valid only where it was
built.

If the container could see the host's dependency tree, it would find binaries
that it cannot execute. The error message would then name a module. It would
not name the mismatch between the host and the container, which is the cause.

**The volume is named, and it is not anonymous.** An anonymous volume also
works, but nobody can refer to it afterwards. Copies then accumulate. The
command that removes them is `docker compose down -v`, which never states what
it removed.

### LD8. A Clean Clone Reaches a Working Stack in One Command

Kind: **convention**

When somebody runs `docker compose up` in a new clone, the result is a stack
that serves requests. The person performs no manual step and creates no file
first. The person also does not have to run commands in a particular order.
Every setup step is idempotent, so running it again gives the same result. Each
step belongs to the service that owns the thing that the step creates.

**With `--wait`, a long-running service must depend on each one-shot service.**
The option `--wait` makes `up` wait until the services are ready. If no service
depends on a one-shot, `--wait` fails even when that one-shot exits with 0. For
this reason, the long-running service `server` depends on the one-shot `seed`,
in the same way that it depends on the one-shot `migrate`.

**`./dx up` is the command that a person runs.** `./dx` is a script in this
repository, and it runs the developer commands of a project. Each project
commits its own copy, so every clone contains it. The other scripts that it
needs are in `devtools/` in this repository. The project keeps a copy of them,
called the *cache*, in `tools/.dx/`.

`./dx up` performs these steps:

1. When `tools/.dx/` is missing, it copies the scripts into that directory from
   `../workflows`. That is a checkout of this repository, beside the project's
   own checkout.
2. It checks what the stack needs. It prepares the host and confirms that
   `docker compose` is available. When the project uses the devkit package that
   LD9 describes, it also writes the configuration files in `dev/`.
3. It runs `docker compose up --wait -d`.
4. It prints the *banner*, which is a text that the project chooses.

**`./dx reset` deletes the volumes of the project and starts the stack again.**
It performs step 2 before it deletes anything. If a check fails, the command
stops with an error, and the volumes are unchanged. In the opposite order, a
missing prerequisite would leave the developer with no data and no stack. The
checks do not build an image, so a build can still fail after the deletion.

**`devtools.json` contains the settings that belong to one repository.** These
are its contents:

- The modes in which the host is prepared: `go`, `npm` and `composer`.
- The options for Compose: `build`, `bake` and `profiles`.
- The banner.
- The commands that belong only to that repository.
- `token`. When it is true, `./dx up` refuses to start if `NODE_AUTH_TOKEN` is
  not set. The build of the development image uses that value as a BuildKit
  secret, which is a secret that is available only during the build.

The scripts under `tools/.dx/` are byte-identical in every repository. The
differences between products are stated only in `devtools.json`.

**Two commands update the copies.** `./dx sync` copies the scripts again. It
also records the commit of this repository that they came from, in
`tools/.dx/.sha`. `./dx update` replaces `./dx` itself, from the same checkout.
Git ignores the cache, but `./dx` is committed.

**An out-of-date copy does not stop a command.** The command prints one line
and still runs. It prints the line when the checkout in `../workflows` is at a
different commit. It does the same when the bytes of a cached file differ from
the recorded hash. `sync` restores the scripts, and `update` restores `./dx`.

**Some projects depend on private Go, npm or Composer packages.** The program
`workflows/tools/private-module-host` configures the credentials for them on
the host. `./dx host` runs that program from the checkout in `../workflows`,
once for each host mode that `devtools.json` names. When it names none,
`./dx host` does not need the program.

**When a repository changes owner, it takes a copy of the cache with it.** The
new owner can decide to stop using this repository. Without the checkout in
`../workflows`, `sync` and `update` do not work. At handover, `tools/.dx/` is
therefore copied into the tree, and that path is removed from `.gitignore`. The
agent standard is copied into the repository at the same time. `./dx` is
already in the tree.

The commands that need only the copied scripts then continue to work. Examples
are `./dx down`, `./dx logs` and `./dx ps`. When `devtools.json` names no host
mode, `./dx up`, `./dx host` and `./dx reset` also continue to work.

When it names a host mode, these three commands need `private-module-host`,
which is not in the cache. Without the checkout in `../workflows`, they stop
with an error that names the mode and the missing program. `./dx reset` stops
before it deletes a volume.

**A missing environment file stops the whole stack.** A compose file can name
an environment file that the repository does not contain. Compose then fails
before any service starts. When a stack needs local values, the repository
contains them as an example file. [`032-secrets.md`](032-secrets.md) SE9
already makes that file the contract. The compose file also tolerates the
absence of the real environment file.

**A source change is visible without a restart of the container.** When
containers run in a virtual machine, file events sometimes do not reach them.
Polling is then turned on, which means that the tool checks the files for
changes at intervals. A value in the compose file turns it on. The code never
tries to detect the need for it.

**The whole repository is mounted, and not a selected list of directories.** A
list becomes incomplete the first time that somebody adds a directory. The
container then cannot see a file, and the developer mistakes this for a caching
problem.

### LD9. The Local Session Cookie Drops `__Host-` and `Secure`

Kind: **convention**

The [authentication standard](060-auth.md) AU7 defines two cookie profiles. A
deployment uses the production profile, which is the default. The local profile
is the exception, because the development stack uses HTTP without TLS.

**The production cookie is `__Host-<repository>_session`.** Its attributes are
`Secure`, `HttpOnly` and `SameSite=Lax`. Its path is `/`, and it has no
`Domain=`. Two settings of oauth2-proxy, the program that holds the session,
control its lifetime and its refresh. `cookie_expire` is 604800 seconds, and
`cookie_refresh` is 240 seconds.

**The local cookie is `<repository>-session`.** It does not have the prefix
`__Host-` or the attribute `Secure`, for two reasons:

- Safari refuses a `__Host-` cookie on HTTP localhost.
- While the cookie is `Secure`, oauth2-proxy changes every callback address
  that it derives to `https`. No process in the development stack serves HTTPS.

**The renderer writes one profile or the other.** The *devkit* is the set of
configuration templates under `devkit/` in this repository. They configure the
login proxy and the identity provider of a development stack. It is also
published as a package. `tools/render-devkit` is the program that fills in the
templates for one repository.

- `tools/render-devkit --target` writes the local profile into `dev/`. The
  directory `dev/` is never deployed.
- `--profile prod` produces the production cookie. It writes to stdout, or to a
  path that is not `dev/`.

### LD10. A Debugger or Profiler Is Opt-In in the Development Image and Absent From Every CI Image

Kind: **convention**

A step debugger lets a developer stop a program and examine it. A profiler
measures where a program spends its time. Both tools intercept every function
call. When they are installed by default, they make every request in the
development stack slower. Every test run in CI also becomes slower, although
nobody connects to the tool there.

CI measures test coverage with a coverage driver, never with a debugger. A CI
image therefore installs neither tool. A development image installs them only
for a developer who asks for them.

**The developer asks through `./dx`.** Each tool has a *toggle*, which is a
setting that is either on or off. `./dx debug on` and `./dx profile on` record
the choice in `.dx.env` at the root of the repository. They then rebuild the
stack with `docker compose up --build --wait -d`. `off` reverses the choice.
Without an argument, the command prints whether the toggle is on, and it
changes nothing. Git ignores `.dx.env`, because the file records the choice of
one developer and nothing that the repository guarantees.

**Every Compose command that `./dx` runs carries `DX_DEBUG` and `DX_PROFILE`.**
The value of each is 0 or 1, and it is read from `.dx.env`. The development
compose file passes both to the image as build arguments, and the default is
off:

```yaml
build:
  args:
    INSTALL_XDEBUG: ${DX_DEBUG:-0}
    INSTALL_SPX: ${DX_PROFILE:-0}
```

A plain `docker compose up` outside `./dx` therefore builds an image without
either tool. The default is the fast image. `./dx` reads only these two names
from the file and ignores every other line. It never executes the file as a
shell script.

**A repository names each toggle that it offers in `devtools.json`.** The value
is the line that a developer sees when the toggle is turned on. For a debugger,
the line states the port. For a profiler, it states the URL of the profiler's
interface. In this example, Xdebug is a debugger for PHP and SPX is a profiler
for PHP:

```json
"toggles": {
  "debug": "Xdebug listens on host.docker.internal:9003. Start your editor's PHP debug listener.",
  "profile": "SPX: http://localhost:<base>/?SPX_UI_URI=/ (key: dev)"
}
```

When the file does not name a toggle, `./dx` refuses it with one line and
writes nothing. When a rebuild fails, `./dx` restores `.dx.env` to its earlier
content. The file therefore never states that the running image has a tool that
it does not have.

**The development image chooses the tool, and the toggle stays generic.** The
development Dockerfile chooses the debugger and the profiler for its language.
It also knows whether a stable release of each tool exists for the runtime.
When no stable release exists, the build stops with a message that says so. The
rebuild then fails, and the toggle stays off. The scripts under `tools/.dx/`
contain no knowledge of any language. This keeps them byte-identical in every
repository (LD8).

**A profiler is a diagnosis tool, which a person runs on a local stack.** It
does not track performance over time. A CI image does not contain a profiler
for that purpose either.
