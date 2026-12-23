# Workers: The Form, Packaging, and Deployment of What Runs Jobs

## Why This Exists

Some work does not run inside a request, such as a nightly cleanup or a large
import. That work must run somewhere, and where it runs is a packaging
decision. When nobody makes that decision deliberately, one of three problems
follows:

- A timer runs inside a service, and nobody knows that it exists.
- A container image holds a credential that it does not need.
- A queue cannot be scaled without scaling the server as well.

This standard makes the decision once. A worker takes one of two forms: a pool
that runs continuously, or a one-shot that runs once and exits. Each form is
deployed separately, built with the service, and given the version of the
repository. The platform specifies how a one-shot is started, and existing
runners satisfy that specification.

The runner's behaviour comes from published standards:

- **OCI image and run semantics** define the interface of a one-shot: its
  image, arguments, environment and exit code. A one-shot is stopped with
  `SIGTERM`, then with `SIGKILL` after a grace period.
- **POSIX cron** defines the format of a schedule.
- **Kubernetes `batch/v1`** Job and CronJob define the vocabulary for the seven
  verbs in WK5.
- **[Factor XII](https://12factor.net/admin-processes)** defines the one-shot
  itself. It is an administrative process that runs once, from the same release
  as the long-running processes.

## The Rules

### WK1. A Worker Has Two Forms, and the Trigger Decides Which One Runs

Kind: **trade-off**

A worker takes one of two forms:

1. **The pool.** The pool is a long-running process that consumes the service's
   queue. It runs one per-event job for each message. A *per-event job* is a
   job that a message triggers. The pool is scaled by adding replicas when the
   backlog of waiting messages grows.
2. **The one-shot.** The one-shot is a short-running process that runs one job
   and exits. Its exit code states the outcome. It starts on a tick, at a
   deployment step, or when an operator starts it.

The trigger decides which form runs the job. Only messages arrive as a stream,
and a stream of triggers goes to the pool. A single invocation goes to a
one-shot. A tick, a deployment step and an operator's command are each a single
invocation.

**The pool** connects to the service's transport
([`055-messaging.md`](055-messaging.md) AM2). Each message has a `type`, and
the pool sends the message to the per-event job for that `type`. The number of
replicas is set from the size of the backlog.

The pool is ready when it is connected to the transport. It shuts down as the
service standard requires ([`030-service.md`](030-service.md) SC4). The pool is
the worker that 055 AM6 requires. This standard calls it a pool to describe
what it runs.

**The outbox relay is a job that the pool runs, and the server never runs it.**
055 AM4 describes an *outbox*. The producer writes its event to this table in
the same transaction as the change of state. Afterwards, a *relay* reads the
table and publishes the event to the transport.

The relay is a per-event job named `outbox.relay`. It processes the events of
one key serially, which means one at a time. If the relay publishes an event
twice, the inbox of the receiving consumer absorbs the duplicate (055 AM3). The
relay is therefore idempotent.

The relay has the service's dependency closure, credential and configuration.
The *dependency closure* is the complete set of packages that the code needs.
Under WK2, the relay therefore shares the service's pool image. The outbox
table is a second source that the pool empties, beside the transport's queue. A
service with an outbox therefore does not need an additional deployable
artifact.

A relay that is built from another repository is not permitted, because WK2
requires one repository. The same applies when such a relay reads the
database's change stream.

Sometimes the transport is a queue table in the service's own database. The
outbox and the queue are then the same row (055 AM4), so no relay is necessary.
A relay thread in the server is not permitted (055 AM6).

**The one-shot** builds the invocation for one job from its arguments (WK4). It
opens the run record, runs that job, and closes the record. It then maps the
outcome to an exit code and exits. The runner (WK5) starts a one-shot on a
tick. The deployment starts it at a deployment step, or an operator starts it.
The migrate step of the structured data standard
([`025-structured-data.md`](025-structured-data.md) SD3) is a one-shot.

**Three other forms are not permitted:**

- **The timer loop.** It combines a scheduler and a job in one process.
- **The worker inside the server.** 055 AM6 already forbids it.
- **Work that runs when a server starts.** That work runs once for each
  replica, and not once in total. For the same reason, 025 SD3 does not permit
  a migration to run when a server starts.

### WK2. A Worker Is Packaged as the Platform Packages Everything, and a Job Is Not an Image

Kind: **convention**

A worker is a container image. It is built in the same build run as the
service, and it has the version of the repository. Principles 7 and 15 of the
CI standard ([`010-ci.md`](010-ci.md)) apply to it. The image is therefore
built once in each run, has the repository's version, and is tested together
with every other artifact of that run.

The job that the worker runs is code, and [`057-jobs.md`](057-jobs.md) states
its contract. A job is packaged only by being inside a worker.

**Three criteria decide which jobs share a worker image.**
[`010-ci.md`](010-ci.md) Principle 15 defines them. They are the dependency
closure, the credential and the configuration surface. The *configuration
surface* is the set of values that a process reads.

When all three are the same, jobs share an image. When one differs, the jobs
are in separate images. The criteria have these results for workers:

- **The migrate step** is a subcommand of the service image, or an image of its
  own, `<service>-migrate`. 025 SD3 states when each option fits. In both cases
  it runs with the migration credential, and no other job is permitted to have
  that credential.
- **The recovery image**, `<service>-recovery`, is always separate. It is the
  only image that has the restore credential
  ([`028-backup-and-recovery.md`](028-backup-and-recovery.md) BR3).
- **The ordinary one-shot jobs** of a service share one one-shot image,
  `<service>-jobs`. An argument selects the job. These jobs use the service's
  data, its runtime credential and its dependency closure.
- **A one-shot job with a dependency of its own** has its own image, because
  its dependency closure differs. Examples of such a dependency are a rendering
  engine, a large model, or a driver that the rest of the service does not
  include.
- **The pool**, `<service>-pool`, is one image for each queue. WK3 states that
  a service has one queue by default.

The shared one-shot image is different from the image with several entry points
that these standards do not permit. That image combines a server, a consumer
and a migrator. These are three forms of process, with three dependency
closures and three ways of scaling. A one-shot image has one form of process,
one dependency closure and one credential. It has no number of replicas.

A service is stored in exactly one repository (025 SD13). When several services
share a repository, each service therefore has its own pool, jobs and migrate
images. They are built in the same run, at the same version. No image receives
a credential to another service's state.

**Some runtimes cannot run a separate image.** The one-shot is then a command
in the server image, and the runner runs it to completion. It has the same
interface and the same exit codes as any other one-shot. It is never a request
handler, and it never runs as part of the server's start.

The repository records in its own decisions that it uses this form. Without
this option, a legacy runtime could not adopt the standard, and the standard
would be ignored there. The migrate step does not need such a record, because
025 SD3 permits it in the server image on any runtime.

### WK3. One Pool per Service by Default; Partitioning Is a Measured Optimisation

Kind: **trade-off**

A pool is scaled according to its workload. The workload consists of the number
of messages that arrive, the time that each message takes, and the size of the
backlog. When a backlog grows, the solution is more replicas. A service
therefore has one pool image. The pool empties the service's queue and, when
the transport is external, the service's outbox.

One exception applies. A service can measure two workloads on its queue and
find that their scaling needs conflict. The needs conflict when a slow job
prevents a fast job from running. They also conflict when a burst of one type
of message delays every other type.

The service then partitions the work. It changes the job's declaration, which
moves the job to its own queue and its own pool. It records the reason in its
own decisions.

### WK4. The One-Shot's Interface Is One Command, and It Constructs the Invocation

Kind: **convention**

```
docker run --env-file <env> <service>-jobs:<version> <job.name> [--at <tick>] [--key <key>] [args...]
docker run --env-file <env> <service>:<version> migrate
```

The one-shot reads the job's declaration (057 JB3), and it refuses to run a job
that has none. It validates the arguments against the job's `args_schema`. It
then builds the *invocation* (057 JB1), which is the input that describes this
run. The invocation contains these values:

- An `id`, which is a UUIDv7.
- The service, as the `source`.
- The kind of trigger.
- The `time`.
- A `traceparent`. The one-shot starts a new trace, or it receives the value in
  its environment.
- The job key, which identifies the work. The rule for the trigger states how
  to derive it.

The job key depends on the trigger:

- **For a tick**, the key is the job name and the value of `--at`. The runner
  supplies `--at` from the schedule. If the runner starts one tick twice, both
  starts therefore have the same key and count as one run.
- **For a deployment**, the key is the job name and the release version.
- **For an operator**, the key is the value of `--key`, if the operator gives
  one. Otherwise the one-shot creates a key and prints it. The operator can
  then run the same work again, or deliberately start new work.

The one-shot then opens the run record, runs the job, closes the record with
the outcome, and exits. The file
[`exit-codes.json`](../contracts/workers/exit-codes.json) states the exit code
for each outcome:

| Exit | Outcome or condition | Why this code |
|---|---|---|
| `0` | `succeeded`, `skipped` | The work is complete, or another run is doing it. A deployment that waits for a blocking job continues. |
| `1` | `failed` | This is the conventional code for a general failure. A deployment stops. |
| `2` | `unknown` | The code differs from the code for a failure because the response is different. Reconcile the work, and do not run it again without checking. |
| `3` | `expired` | The code is separate because the response is a decision about what the work means. The response is not a retry. |
| `64` | bad arguments or unknown job | This is `EX_USAGE` from `sysexits.h`. Shells and runners already recognise it. |
| `78` | missing or invalid configuration | This is `EX_CONFIG`. In the same condition, 030 SC3 requires a server to refuse to serve. |

The one-shot never continues to run in the background, and it never waits for a
next tick.

**Very long work can take one of two forms, and whoever starts the work
decides.**

- **A one-shot that blocks.** Use it when a deployment must wait for the work.
  An exit code is the only outcome that a pipeline can wait for.
- **A per-event job that continues itself**, under 057 JB10. Use it when the
  work is operational and large, such as a backfill over a large table.

The second form runs in batches. The job processes one batch and records a
checkpoint. It then produces the message for the next batch, and the pool runs
that batch. If a replica stops unexpectedly, only one batch is lost, and not
the whole run.

### WK5. The Runtime Supplies the Runner, and the Runner Satisfies Seven Verbs

Kind: **convention**

When a tick is due, a component has to start the one-shot. That component is
the *runner*, and the runtime includes it. This standard does not name a
runner, and the platform does not build one. A runner built here would be a
less capable copy of the Kubernetes CronJob, and somebody would have to
maintain it.

Instead, the standard states what the runner must do. The file
[`runner-contract.json`](../contracts/workers/runner-contract.json) contains
the same statement as data. The contract has seven *verbs*, which are the
operations that a runner must perform:

1. **Run an image**, or a command in an image, to completion with the given
   arguments and environment. Expose the exit code.
2. **Deliver `SIGTERM`**, and wait for the declared grace period before
   `SIGKILL`.
3. **Enforce the declared deadline.**
4. **Start a job on a five-field cron schedule in UTC**, and pass the tick as
   `--at`.
5. **Never start a second run of one schedule** while one is running.
6. **Never retry a failed run.** The next tick is the retry. If the runner also
   retried, two runs would compete for one lock.
7. **Handle a missed tick by the declared policy.** The policy is to run late
   within the window, or to skip the tick.

A runtime satisfies the contract only when its runner satisfies every verb. A
runtime without one of the verbs does not count as a runner. A repository
conforms on any runtime that satisfies the contract. **The list of components
that satisfy each verb, with the necessary settings, is
[`solutions/035-workers.md`](../solutions/035-workers.md).**

Two of the verbs repeat guarantees that the job already has:

- The runner forbids overlapping runs, and the job also takes a lock (057 JB6).
- The runner does not retry, and 057 JB8 detects a job that fails at every
  tick.

The settings of a runner are configuration, and anyone can change them without
reading the declaration. The guarantees of the job are part of tested code.
This standard therefore relies only on the guarantees of the job.

### WK6. The Declaration Is Rendered to the Runner at Deployment, and the Rendered Form Is an Artifact

Kind: **convention**

The job's declaration (057 JB3) states the schedule, the deadline, the grace
period and the policy for a missed tick. It is stored once, in the repository.
Each runner has its own configuration format, so the declaration must be
converted for the runner that a deployment uses.

At deployment, a platform tool converts the declaration of every periodic job
into the native format of the target runtime. This conversion is called
*rendering*. The rendered form is a CronJob manifest, a timer and service unit
pair, or a scheduler rule.

The rendered form is an artifact of the release. It has the same version as the
image that it starts, and nobody ever edits it by hand. To change a schedule,
change the declaration. The change is reviewed as code, and the rendered form
follows it. This is Principle 1 of [`010-ci.md`](010-ci.md), which requires one
source of truth for each pin.

The other two triggers are the deployment pipeline and the operator, and they
need no rendering. The pipeline runs the jobs of the deployment step in their
declared order, with the migrate image first. It waits for the exit code of
each one. The operator runs the command in WK4.

### WK7. A Worker Exposes What Scales It and What Stops It

Kind: **convention**

A pool exposes two measurements, in the format of the observability standard
([`040-observability.md`](040-observability.md)). They are the depth of its
queue and the age of its oldest unacknowledged message. The number of replicas
is adjusted according to these two numbers. An operator also reads them when a
pool falls behind. Each runtime has its own way to turn the numbers into
replicas, and the repository records it in its own decisions.

A pool also exposes the endpoints of 030 SC1. The pool is ready when it is
connected to the transport and can receive messages.

A one-shot exposes only its logs, its run record and its exit code. It has no
port, because it answers no requests.

Both forms include `job.name` and `job.run_id` in every log line and in the
trace attributes of the run. A reader can therefore start from the worker or
from the job and find the same span, which is one timed operation in a trace.

### WK8. A Worker's Configuration and Credential Are the Least Its Jobs Need

Kind: **requirement**

A worker receives its configuration as 030 SC3 requires. Its configuration
surface contains every value that at least one of its jobs declares, and
nothing else. This surface is one of the three criteria that WK2 uses to
separate images.

Each image has only the credentials that its jobs need:

- **The pool and the ordinary one-shot image** have the service's runtime
  credential.
- **The migrate step** receives the migration credentials and no runtime
  credential, whichever image runs it. One migration credential is for the
  relational database. When
  [`027-json-document-storage.md`](027-json-document-storage.md) admits a JSON
  document store, the other is that store's declaration credential (027 DS7).
- **The recovery image** has the restore credential, and the runtime credential
  for its run record. No other image has the restore credential
  ([`028-backup-and-recovery.md`](028-backup-and-recovery.md) BR3).

No worker image has a credential for a database that its service does not own.
Under 057 JB9, a job has no reason to have one.

## The Artifacts

As PC3 requires, these files are under
[`contracts/workers/`](../contracts/workers/):

- **`runner-contract.json`** contains the seven verbs of WK5 as data. It also
  contains the settings that satisfy each verb in each runner.
- **`exit-codes.json`** contains the table in WK4.
- **`corpus.json`** contains test cases for the behaviour of a one-shot. They
  are run against a repository's one-shot image.

## Decisions

- **A tick delivered as a message was rejected.** The scheduler would have to
  write to the service's transport, and 025 SD13 makes that transport private.
  To start a one-shot, a runner needs only the image and the schedule.
  Sometimes the work of a tick is a fan-out, which means that one job creates
  many messages. The job then produces those messages through its own outbox.
