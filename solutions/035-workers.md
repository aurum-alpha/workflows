# Acceptable Solutions: Workers

This is the acceptable solutions list for
[`standards/035-workers.md`](../standards/035-workers.md).

WK5 names seven operations that a runner must perform, and it calls them
*verbs*. The file
[`runner-contract.json`](../contracts/workers/runner-contract.json) states them
in a form that a program can read. This page shows which setting of each
component performs each verb.

## How Each Component Performs the Verbs

| WK5 verb | Orchestrator `batch/v1` | Init-system timer and oneshot unit | Container CLI, by a pipeline or an operator | Managed schedulers |
|---|---|---|---|---|
| 1. Run an image until it finishes, and expose the exit code | `Job`, `restartPolicy: Never` | `Type=oneshot`, `ExecStart=` | `docker run` | ECS RunTask, Cloud Run Jobs, Nomad `batch` |
| 2. Send `SIGTERM`, then wait for the declared grace period | `terminationGracePeriodSeconds` | `TimeoutStopSec=` | `docker stop -t` | The stop timeout of the task |
| 3. Enforce the deadline | `activeDeadlineSeconds` | `RuntimeMaxSec=` | `timeout` around the run | The timeout of the task |
| 4. Start a job on a five-field cron schedule in UTC, and pass the tick as `--at` | `schedule`, `timeZone: Etc/UTC` | `OnCalendar=`, translated from cron | **It is not a scheduler** | EventBridge Scheduler, Cloud Scheduler, Nomad `periodic` |
| 5. Never start a second run of one schedule while one is running | `concurrencyPolicy: Forbid` | A timer never starts a unit that is active | **—** | `prohibit_overlap` and equivalents |
| 6. Never retry a failed run | `backoffLimit: 0` | No `Restart=` | **—** | A retry count of zero |
| 7. Handle a missed tick by the declared policy | `startingDeadlineSeconds` | `Persistent=` | **—** | Catch-up settings, for missed runs |

The container CLI only runs one-shots (WK4). It is not a runner for a periodic
job.

## What to Verify Before Adopting One

1. **Whether the runtime performs all seven verbs, or which four it lacks.** A
   runtime with three verbs runs one-shots and does not run periodic jobs. If a
   repository puts a periodic job on it, nothing enforces the schedule of that
   job.
2. **That the runtime reads the schedule in UTC.** Verb 4 is the one that a
   runtime most often performs only *nearly*. A scheduler whose default is a
   local time zone starts the right expression at the wrong time. Nobody can
   see the failure until the clocks change.
3. **That the runner forbids overlapping runs, and not only the job.** WK5
   deliberately repeats a guarantee that 057 JB6 also gives. When the overlap
   setting of a runtime is only advisory, the lock in the job is the only
   protection. The standard chose not to rely on that lock alone.
