# Jobs: The Unit of Work, Its Key, and What It Declares

## Why This Exists

Products accumulate work that does not run inside a request, such as imports,
reports and cleanups. A simple implementation runs that work without defining
what one unit of it is. Three questions then have no answer:

- What happens when the work runs twice.
- How a failure is reported.
- How anyone learns that the work did not run.

This standard defines a *job* as one unit of that work. It specifies how a job
is identified, how it handles a duplicate, what record it leaves, and how a
missing run is detected. Each repository supplies only the code that the job
runs.

## The Rules

### JB1. A Job Is a Function From an Input to an Outcome

Kind: **convention**

A job has a name, and the name is a stable identifier. Its form is
`resource.verb`, with the verb in the imperative: `invoice.send`,
`retention.purge`, `schema.migrate`, `ledger.reconcile`. The name of a job
differs from the type of the event that can trigger it. For example,
`invoice.issued` is a fact, and `invoice.send` is the work that the fact
causes.

The interface is stated here without reference to a programming language:

```
run(input, ctx) -> outcome

input   an Event (055 AM1) for a per-event job, or an Invocation
        (contracts/jobs/invocation.schema.json) for a tick, deployment,
        or operator trigger. Either carries: key, trigger, time,
        traceparent, and the payload or arguments validated against the
        job's declared schema.

ctx     run_id (UUIDv7), the checkpoint store, the run record writer,
        and the deadline as an instant. Nothing else.

outcome one of: succeeded | failed | skipped | unknown | expired (JB4)
```

The input of a per-event job is the event that
[`055-messaging.md`](055-messaging.md) AM1 defines, unchanged. A *per-event
job* is a job that a message triggers.

**The input of an invoked job is not a CloudEvent.** An *invoked job* is one
that a tick, a deployment step or an operator starts. A CloudEvent is a fact
about an entity. Its type is in the past tense, and its subject is a public id.
A tick, a deployment step and an operator's command are not facts about an
entity. In a CloudEvents envelope, their type would not be in the past tense
and their subject would not be an id.

The input of an invoked job therefore has its own schema,
[`invocation.schema.json`](../contracts/jobs/invocation.schema.json). Its
fields follow the CloudEvents attributes as closely as their meaning permits.
It contains an `id`, a `source`, a `time`, a `traceparent`, the name of the job
and the kind of trigger. It also contains the arguments that the job's own
schema permits.

A job **ends**. It contains no loop, it does not sleep until its next turn, and
it does not know what started it. The same job body runs unchanged in each of
these cases:

- A pool dispatches a message to it.
- A one-shot runs it for a tick.
- An engineer runs it from a laptop against a development database.

The declaration in JB3 lets a worker construct the input for any trigger. If a
job can distinguish one trigger from another, it has read something that it is
not permitted to read.

Each job names a JSON Schema, and its payload or arguments are validated
against that schema before the body runs. For a per-event job, the schema is
the event's `dataschema`. For an invoked job, it is the `args_schema` in the
declaration. A job never contains its own code to parse its input.

### JB2. Every Job Has a Key and a Declared Duplicate Policy, and No Run Repeats an Effect Silently

Kind: **requirement**; which policy: **trade-off**

**The key identifies the work, and not the delivery.** Each trigger has its own
rule for the key:

- **A per-event job.** The key is the event's `(source, id)`.
- **A periodic job.** The key is the job name and the scheduled tick. Two
  firings of one tick therefore share a key. A late firing of a different tick
  has a different key.
- **A deployment job.** The key is the job name and the release version.
- **A job that an operator triggers.** The key is the job name and an id. The
  operator supplies the id, or the worker creates it. The operator is told
  which id is used.

The inbox row of 055 AM3 removes a duplicate *delivery*, and the job key
removes duplicate *work*. The two are the same only for a per-event job.

**A second run of the same key happens.** It has several ordinary causes:

- 055 delivers each message at least once.
- A scheduler can fire one tick twice.
- A person can run a command twice.
- A worker can stop unexpectedly after the effect and before the record.

The *duplicate policy* states what the job promises when this happens. Exactly
three policies exist, because an effect can have exactly three positions
relative to the transaction that records it.

| Policy | A second run of the same key | Mechanism | Which triggers can run it |
|---|---|---|---|
| `idempotent` | It has no effect, and it reports the outcome of the first run. | The key is checked and written in the same transaction as the effect. When the effect crosses a boundary, the other system removes the duplicate in one of three ways. It accepts an idempotency key, it recognises a natural key that the job chooses, or the operation is idempotent by nature. | Any. |
| `at_most_once` | It has no effect. If the first run crashed between the action and the record, the second run reports `unknown` and passes the work to reconciliation. | The job claims the work first. It writes its intent under the key and commits. It then performs the action and records the completion. A duplicate finds the claim and stops. The interval between the action and the record cannot be removed, so it is made visible. | Any, including a message. The redelivered message finds the claim. |
| `at_least_once` | It can repeat the effect. The declaration accepts this, because a lost effect costs more than a repeated one. | The job performs the action and then records it. It makes no claim. The declaration is the consent to a repeat. | Any, because the declaration states that duplicates are acceptable. |

**`idempotent` is the default, and most jobs use it.** It can always be
achieved when the effect is in the service's own database. The key and the
effect are then committed together. Across a boundary, it can be achieved when
the other system offers a way to remove duplicates, and only then. Sometimes
the other system offers none, and the effect is not idempotent by nature.
Exactly-once is then impossible, and the job declares which failure it prefers.

An `at_most_once` job can lose an effect in a crash, and it reports this. An
`at_least_once` job can repeat an effect, and its declaration states in advance
that this is acceptable.

A declaration is wrong when it states `idempotent` but the effect crosses a
boundary that has no way to remove duplicates. A reviewer checks this first.

**A key can have a validity window.** Some work is idempotent by key, but it is
still wrong when it is repeated late. Examples are an order at a price, a bid,
and an offer that expires. The declaration states `valid_for`. When the key of
a run is older than that period, the run ends as `expired`. It is neither
treated as a duplicate nor repeated.

Two cases look like exceptions to these policies, but they are not:

- **Destruction that cannot be reversed**, such as a wipe, a deletion or a
  revocation. It is idempotent, because the second run changes nothing.
- **Randomness.** It is idempotent after the first run stores its result under
  the key.

An idempotency key at a provider usually has a time limit. The run record, and
not the provider, therefore stops a job from calling the provider again after
it has succeeded.

### JB3. Every Job Declares Its Class Beside Its Code

Kind: **convention**

A job has a declaration, `job-declaration.json`, in the job's own directory
([`000-platform.md`](000-platform.md) PC7). It is validated against
[`declaration.schema.json`](../contracts/jobs/declaration.schema.json). The
declaration states the job's *class*, which is the set of properties that
decides how the job runs.

The declaration has three readers:

- **The worker** reads it to construct the input and to enforce the class.
- **The deployment** renders it into the configuration of whatever runs
  one-shots ([`035-workers.md`](035-workers.md) WK6).
- **The alerting** reads it to detect a job that has not succeeded recently
  enough (JB8).

**A job with no declaration does not run.** The worker refuses to load it. This
refusal is the part of the rule that a machine enforces.

| Field | Values | What it decides |
|---|---|---|
| `name` | `resource.verb` | The identity of the job, the name of its lock, and the `job_name` in the run record. |
| `recurrence` | `once_ever` · `per_event` · `periodic` · `on_demand` | The trigger. Only `per_event` means a stream, and it therefore needs a pool. The other three are invocations, and they therefore need one-shots. |
| `concurrency` | `single_flight` · `serial_per_key` · `parallel` | Whether the job takes the lock in JB6, and how a pool can distribute the work. |
| `duration` | `short` · `long` | A short job finishes within the redelivery window of the transport. A long job records checkpoints and resumes (JB7). |
| `blocking` | `true` · `false` | Whether the program that starts the job waits for its outcome. Only a deployment waits, and a blocking job must be a one-shot. |
| `duplicate_policy` | `idempotent` · `at_most_once` · `at_least_once` | The policy in JB2. The field is required. A declaration without this value counts as a missing declaration. |
| `input` | `{ "event": <dataschema URI> }` or `{ "args_schema": <URI> }` | What the body receives. It is validated before the body runs. |
| `valid_for` | ISO 8601 duration, optional | The validity window of the key. After it, a run ends as `expired`. |
| `deadline` | ISO 8601 duration | The longest time that a run can take before the worker is killed (JB7). |
| `grace` | ISO 8601 duration | The time between `SIGTERM` and `SIGKILL`. A long job records its checkpoint in this time. |
| `schedule` | `cron` (five fields, UTC) · `missed`: `run_late` or `skip` · `window` | Periodic jobs only. The schedule is rendered to the runner, and the job never reads it. |
| `stale_after` | ISO 8601 duration, periodic only, default twice the cadence | The limit in JB8. It is beside `schedule`, so a person who changes one also sees the other. |
| `reconcile` | the job or role that resolves `unknown`, `at_most_once` only | Who resolves an `unknown` outcome (JB4). An `at_most_once` declaration is wrong when it names nobody to do this. |

### JB4. A Run Ends in One of Five Outcomes, and Each Has an Owner

Kind: **convention**

The table states what each outcome means and who must respond to it:

| Outcome | Meaning | Who acts |
|---|---|---|
| `succeeded` | The effect is complete and recorded. | Nobody. |
| `failed` | The body raised an error or returned a failure before the effect was recorded. Under `idempotent` and `at_most_once`, no effect happened, or the claim remains. Under `at_least_once`, an effect might have happened. | A per-event job is delivered again under 055 AM5. A periodic job waits for its next tick. A deployment job blocks the deployment. The operator runs an operator's job again. |
| `skipped` | A single-flight job found that a live run had its lock, or an idempotent job found that its key was already complete. | Nobody, for the skipped run itself. A lock that is still held means that a run is taking longer than the interval between ticks. That overrun causes the alert. |
| `unknown` | An `at_most_once` job has a claim with no completion, and the run that made the claim no longer exists. The effect might or might not have happened. | The reconciliation job or role in the declaration's `reconcile` field. An `unknown` outcome is never left unresolved until it is forgotten. |
| `expired` | The key was older than `valid_for` when the run started. | The person or team that owns the meaning of the work decides whether to issue a new key. The platform never reissues a key. |

A one-shot whose run is `skipped` exits with the code for success. Another run
is doing the work, and that is not a failure of this run. If a failure exists,
it is the overrun, and JB8 detects it.

### JB5. Every Run Leaves a Record, and the Record Is the Authority

Kind: **convention**

Each run has one row in the service's own database
([`025-structured-data.md`](025-structured-data.md) SD13). The worker writes
the row around the job body. It opens the row when the run starts, and closes
it with the outcome. The file
[`run-record.json`](../contracts/jobs/run-record.json) defines the columns. It
is a storage profile of the same kind as those in 025, which state the column
type for each database engine:

```
job_runs
  run_id        uuidv7      primary key
  job_name      text        the declaration's name
  job_key       text        JB2's key; unique with job_name for
                            idempotent and at_most_once jobs
  trigger       text        message | tick | deployment | operator
  worker        text        pool | one_shot
  started_at    instant     025 storage profile: millisecond, UTC
  finished_at   instant     null while running
  outcome       text        JB4, null while running
  claimed_at    instant     at_most_once only: the claim, JB2
  touched       integer     rows, messages, items: the job's own count
  checkpoint    json        long jobs: where to resume, JB7
  trace_id      text        040 OC1, the run's trace
```

The row is the mechanism for three other rules, and not only a report about
them:

- The claim in JB2 is the row with `claimed_at` set and `finished_at` null.
- The lock in JB6 is taken against the row.
- The freshness check in JB8 is a query over the rows.

Logs state *what happened*. They cannot answer *when did this last succeed*
unless a query engine reads them. The runtime that starts the worker can keep
its own history of runs. That history is a convenience, and the run record
remains the authority.

Every log line that a run writes includes `job.name` and `job.run_id` in the
context block of [`040-observability.md`](040-observability.md) OC4. A *span*
is one timed operation in a trace. Two sets of OpenTelemetry conventions apply
to the spans of a run:

- **The [FaaS semantic
  conventions](https://opentelemetry.io/docs/specs/semconv/faas/faas-spans/)**
  describe the span of the run. `faas.trigger` is `pubsub` for a message,
  `timer` for a tick, and `other` for a deployment or an operator.
  `faas.invocation_id` is the run id. `faas.cron` and `faas.time` describe a
  timer trigger.
- **The [messaging
  conventions](https://opentelemetry.io/docs/specs/semconv/messaging/messaging-spans/)**
  name the span in which a per-event job processes its message.

A person can therefore find a run with a query, a log filter or a trace, and
all three agree.

### JB6. Single-Flight Is Enforced by the Job, Whatever Runs It

Kind: **requirement**

A *single-flight* job is one that never has two runs at the same time. A job
that declares `single_flight` takes an advisory lock before it does anything
else. An *advisory lock* is a named lock that the database manages. The lock is
in the service's database, and it has the name of the job. The job releases the
lock when the run ends. If another run already has the lock, the new run ends
as `skipped`.

A job that declares `serial_per_key` does the same for each partition of the
key. The partition is typically the tenant or the aggregate, and its name is
part of the name of the lock. An *aggregate* is an entity together with
everything that belongs to it.

The runner can forbid overlapping runs, and a queue can be limited to one
consumer. Both are configuration, and a person who has not read the declaration
can change them. The lock is part of the code that was tested. It is the only
guarantee that this standard counts. 025 SD11 already requires this lock for
the migrate step. JB6 applies the same rule to every job that needs it.

### JB7. Every Job Has a Deadline, Honours Cancellation, and a Long Job Resumes

Kind: **requirement**

Whatever runs a job kills a run that exceeds its declared `deadline`. The job
is written on the assumption that this will happen.

The worker delivers `SIGTERM` to the job. Within the `grace` period, a `short`
job either finishes or abandons its work. If it abandons the work, its
duplicate policy decides what a second run means.

A `long` job records a checkpoint at least once for each unit of work. On
cancellation, it records its last checkpoint and exits within `grace`. A second
run of the same key reads the checkpoint and continues from there. It does not
start from the beginning, and it does not refuse to run. This applies
[`030-service.md`](030-service.md) SC4 to a process that was going to exit in
any case. As a result, a deployment can safely interrupt a long job.

For a long job over a table, the unit of work is a keyset batch on the UUIDv7
key (025 SD1). A *keyset batch* is a group of rows that starts after the last
key of the previous group. Each batch is one transaction, and a checkpoint
follows it.

A long job that holds one transaction for its whole run has declared `long` but
behaves as `short`. It then holds the lock that the next migration is waiting
for.

### JB8. For a Periodic Job, Absence Is the Failure

Kind: **requirement**

When a per-event job no longer runs, its queue grows, and that is visible. When
a periodic job no longer runs, nothing is visible. A run that never started
produces no error, no log line and no failed run.

A periodic job therefore declares `stale_after` beside its schedule. The
platform sends an alert when the newest `succeeded` row for that job is older
than this limit. The default is twice the cadence, which is the interval
between ticks. A weekly job might need a shorter limit, and a job that runs
every minute might need a longer one. The schedule and the limit are declared
together, so a reader sees them together.

The signal is *success*, and not attempts. A job that runs every night and
fails every night is stale under this rule.

### JB9. A Job Produces Through the Outbox and Reads Only Its Own Service's Database

Kind: **requirement**

Sometimes a job has information that another service needs. The job sends it as
a message under 055 AM4. It writes the message to the outbox in the same
transaction as the effect. The messages that a job creates are therefore
exactly as reliable as its work.

A job reaches anything that another service owns through that service's
interface or its messages. It never reads or writes the other service's state
directly (025 SD13). Work that reconciles two services is therefore two jobs
and a queue.

Sometimes a job can start only after another job has finished. The first job
then produces a message, and the next job consumes it. That message is the only
orchestration that this standard permits. A workflow engine is not permitted.

### JB10. A Backfill Is a Long, Single-Flight, On-Demand, Idempotent Job, and Never a Migration

Kind: **convention**

Sometimes a schema change needs new values in rows that already exist. Such a
change ships as an expand migration (025 SD4), followed by a backfill job. An
*expand migration* adds new structure and removes nothing. The migration never
fills in the rows itself. A migration runs inside the deployment window, and a
backfill runs for as long as the data needs.

The backfill has the properties in JB7 and one more. Its rate is limited, so
that the service continues to serve requests while the backfill runs. The
backfill is run again until it reports that nothing is left. Each run
converges, which means that it moves the data closer to the same final state.

Sometimes a backfill is too large to trust to one process. It is then written
as a per-event job that continues itself. 035 WK4 states how to choose between
the two forms.

## Classifying a Job

Each row classifies one example job with the fields of JB3 and gives the
reason. The arrow in the fourth column connects the trigger to the form of
worker that it starts.

| Job | Class | Duplicate policy | Trigger → worker | Why |
|---|---|---|---|---|
| `invoice.send`, via a provider with an idempotency key | `per_event` · `parallel` · `short` | `idempotent` | message → pool | The provider removes duplicates by the job key. |
| `invoice.send`, via plain SMTP | `per_event` · `parallel` · `short` | `at_most_once` | message → pool | The job is the same, but the receiving system is different. The job claims the work first. A crash between the send and the record is `unknown`, and a person decides. |
| `schema.migrate` | `once_ever` · `single_flight` · `short` · blocking | `idempotent` | deployment → one-shot | It converges under SD2. SD3 states the details. |
| `retention.purge` | `periodic` · `single_flight` · `long` | `idempotent` | tick → one-shot | Deleting something that no longer exists changes nothing. The job uses keyset batches, with a checkpoint for each batch. |
| `digest.schedule`, then `digest.send` | `periodic` · `single_flight` · `short`, then `per_event` · `parallel` · `short` | `idempotent`, then the policy that the sender needs | tick → one-shot, then message → pool | The job for the tick only writes one message for each tenant to the outbox, with the job and the tick as its key. Because each tenant has its own message in the queue, a failure for one tenant causes a retry for that tenant only. |
| `partner.poll` | `periodic` · `single_flight` · `short` | `idempotent` | tick → one-shot | Reading is idempotent. Each finding becomes a message, and the ids that the partner assigned are the keys. This job converts a scheduled time into events. |
| `card.charge` | `per_event` · `serial_per_key` · `short` | `idempotent` | message → pool | The job key is the provider's idempotency key. The job is serial for each customer, so that two charges cannot race. |
| `payments.submit_file`, to a payment system with no idempotency key | `periodic` · `single_flight` · `short` | `at_most_once` | tick → one-shot | The job claims the work first. A reconciliation job resolves `unknown` by checking the payment system's acknowledgement. |
| `device.dispense` | `per_event` · `serial_per_key` · `short` | `at_most_once` | message → pool | A second command is a second dose. The command includes the job key. If the device records command ids, it can remove duplicates, and this row changes to `idempotent`. |
| `order.place` | `per_event` · `serial_per_key` · `short` · `valid_for` | `at_most_once` | message → pool | Even if the order were idempotent by key, it would have the wrong meaning a minute later. A late retry ends as `expired`. |
| `reminder.push` | `per_event` · `parallel` · `short` | `at_least_once` | message → pool | A second reminder costs less than a missed one, and the declaration states this. |
| `column.backfill` | `on_demand` · `single_flight` · `long` | `idempotent` | deployment or operator → one-shot | Each batch converges, and the checkpoint lets a second run resume. The job never runs inside the migration. |
| `outbox.relay` | `per_event` · `serial_per_key` · `short` | `idempotent` | message → pool | The committed row is the event. If the relay publishes it twice, the consumer's inbox in AM3 absorbs the duplicate. |
| `deadletter.replay` | `on_demand` · `single_flight` · `short` | `idempotent` | operator → one-shot | The job produces the messages again under their original ids. The consumers' inboxes therefore absorb a second replay. |
| `cache.warm` | once per deployment · `single_flight` · `short` | `at_least_once` | deployment → one-shot | Work "on server start" is really work for a deployment. Work that runs when a server starts runs once for each replica, and not once in total. |
| "process pending exports nightly" | not permitted | — | — | This is a per-event job with a periodic trigger. The request for an export is a message, and the exporter is a pool. |

## The Artifacts

As PC3 requires, these files are under [`contracts/jobs/`](../contracts/jobs/):

- **`declaration.schema.json`** contains the declaration in JB3, with its
  conditional requirements:
  - A periodic job has a schedule and a staleness threshold.
  - An `at_most_once` job names its reconciler.
  - The input of a per-event job is an event, and the input of any other job is
    an args schema.
  - Only a `once_ever` or `on_demand` job can block.
- **`invocation.schema.json`** contains the input of an invoked job in JB1. Its
  `id`, `time` and `traceparent` are `$ref`s to the identifiers contract and
  the observability contract. It also contains the field that each kind of
  trigger must have.
- **`run-record.json`** contains the table in JB5 for each engine, in the form
  of the storage profiles in 025. It includes the list of outcomes and the
  uniqueness rule for the key.
- **`corpus.json`** contains the conformance test cases, in three parts:
  - `declarations` contains declarations that the schema must accept or reject.
    Each rejection names the rule.
  - `keys` contains, for each kind of trigger, the input and the key that JB2
    derives from it.
  - `policies` contains sequences of runs with the points at which they crash.
    It also contains the effects and outcomes that each duplicate policy must
    produce.
