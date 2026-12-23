# Performance Over Time: Production Is the Record, Benchmarks Guard the Hot Paths, Profilers Diagnose

## Why This Exists

A product usually becomes slower one change at a time. No single change appears
to be the cause, and nobody notices until a user does. This standard specifies
how a product detects the problem first: in a pull request, between releases
and in production.

Each method is used only for what it measures reliably:

- **Production telemetry is the record (PF1).** Only production traffic matches
  the load that users create.
- **Benchmarks protect the critical code paths (PF2 to PF4).** A benchmark
  measures one named code path under controlled conditions.
- **End-to-end tests detect large regressions (PF5).** Timings from a full
  stack in CI vary too much to reveal a small one.
- **A profiler explains one slow request (PF6).** It does not track performance
  over time.

**A shared CI runner does not produce a usable measurement.** Other jobs on its
machine affect a timing more than most code changes do. A trend built from
those timings shows the load on the runner.

## The Rules

### PF1. Production Telemetry Is the Record of Performance Over Time

Kind: **convention**

**An HTTP service emits the metric `http.server.request.duration`.** It is a
histogram, which counts the requests in each range of durations, and its unit
is seconds. Its attributes are the ones that the OpenTelemetry HTTP semantic
conventions name: `http.request.method`, `http.route` and
`http.response.status_code`. The metric leaves the process over OTLP, as
[`040-observability.md`](040-observability.md) OC3 requires.

**`http.route` is the route template, never the path that a client sent.** A
path contains ids. If the metric used the path, every request would create its
own time series. With the template, each route has one series. A regression is
found by route, so the series matches the unit that people examine.

**Every data point has the `service.version` resource attribute.** The
attribute contains the version that is stamped on the build
([`010-ci.md`](010-ci.md) Principle 14). A product that has no version uses the
commit SHA that Principle 13 records in the build. Every graph then shows where
one release ends and the next begins, and two releases can be compared
directly.

The measures are p50, p95 and p99 for each route. These are *percentiles*: for
example, 95% of requests are at least as fast as p95. The median (p50) shows
what a typical user experiences. The high percentiles, called the *tail*, show
what the least fortunate users experience. A regression often appears in the
tail first.

**The percentiles of each route are kept for at least 400 days.** Their
resolution is one hour or finer. This period covers a year, with additional
time for a release cycle. The current week can then be compared with the same
week of the previous year. Raw traces follow the retention period of the
collector, and this minimum does not apply to them.

A user sometimes waits for a worker or a job to finish. Such a worker or job
emits its own duration histogram, which is named for the operation. An example
of the form is `notification.send.duration` in
[`058-notifications.md`](058-notifications.md) NF3. The same minimum retention
applies.

### PF2. A Product Names Its Hot Paths, and Each One Has a Benchmark

Kind: **convention**

**A *hot path* is a code path whose cost a user notices on every request that
reaches it.** Each product names its own. Typical examples are the
authorization check of a request, the serializer of a list endpoint, and the
query builder of a search.

Each named path has a benchmark, written in the standard tool of its
programming language:

| Language | Tool | Comparison |
|---|---|---|
| PHP | phpbench | Its own `--ref` option compares a run with a stored run. |
| Go | `go test -bench`, with `-count` | The benchstat tool compares the results. |
| TypeScript | vitest bench | Its own `--compare` option compares a run with a stored run. |

A benchmark measures one path in isolation. It runs without a network, a
database, or a clock that it does not control. A fixed substitute replaces each
dependency. The benchmark then measures the path itself, and not the code or
the service that the path calls.

**The *baseline* is the stored result with which later runs are compared.** It
is a committed file in the repository, beside the benchmarks. It records the
class of runner that produced it. A baseline is valid only for that class,
because a number from different hardware has a different meaning.

**A baseline changes only in a pull request that states the reason.** A
deliberate trade-off is a reason. For example, a path is slower because it is
now correct. "The number went up" is not a reason. The reviewer approves the
new baseline like any other change. The history of the file is therefore the
history of the performance costs that the product has accepted.

### PF3. Benchmarks Run on a Schedule, on a Quiet Runner

Kind: **convention**

**A *quiet runner* is a CI runner that runs one job at a time on unshared
hardware.** Every run uses the same class of machine. The CPU frequency of the
machine is fixed, when the host permits this. The variable `vars.RUNNER_BENCH`
names the class, and it follows the pattern of [`010-ci.md`](010-ci.md)
Principle 4 for runner variables.

**The benchmark job runs every night on the default branch.** It is part of
`ci.yml` (010 Principle 18). A `schedule` trigger starts it, and
`workflow_dispatch` starts it on demand. It does not run on a pull request.

Each benchmark takes at least ten samples. A regression exists when the new
median is higher than the median of the baseline by more than the threshold of
that benchmark. The default threshold is 10%. When a benchmark has a different
threshold, the threshold and its reason are stated beside the benchmark.

The benchmark job is a shared CI job. When no shared CI job exists for a
language, the product writes its own job. That job fills the gap that
[`010-ci.md`](010-ci.md) Principle 19 describes.

### PF4. A Benchmark Regression Opens an Issue, and Does Not Block a Merge

Kind: **convention**

When the nightly run finds regressions, it opens one issue for each benchmark
that regressed. The issue goes to the work queue that the repository's
`AGENTS.md` names. When the same regression appears on a second night, the run
updates that issue and does not open another.

The issue states the benchmark, the median of the baseline, the new median and
the threshold. It also states the range of commits since the last run that was
within the threshold. A benchmark tool can produce a profile of its own, such
as the output of `go test -cpuprofile`. That profile is permitted as an
attachment, because it is evidence for the diagnosis. It is never compared, and
it is never used to show a trend.

The issue is closed when a change brings the median back within the threshold.
It is also closed when a pull request changes the baseline under PF2.

### PF5. The E2E Stack Catches Gross Regressions, Against Generous Ceilings

Kind: **convention**

Some products run their full stack in CI. There, the end-to-end (e2e) test
suite measures the duration of a small set of named requests. Each request has
a *ceiling*, which is an absolute limit on its duration. The ceiling is about
five times the median duration that was observed on the CI runner.

**A request that takes longer than its ceiling fails the e2e job.** Normal
variation on the runner does not reach the ceiling. A lost index, an N+1 query
or a new wait for a timeout does exceed it. (An *N+1 query* is a separate
database query for each row of a list.) The ceilings exist to find regressions
of that size. They do not detect a slowdown of 5%, and nothing requires them
to.

The ceilings are stored in the e2e suite, beside the requests that they apply
to. A ceiling changes only in a pull request that states the reason, like a
baseline under PF2.

### PF6. A Profiler Diagnoses One Request and Tracks Nothing

Kind: **convention**

A *profiler* is a tool that shows why one request is slow. Examples are SPX,
pprof and the performance panel of a browser. **A profiler is a local tool that
a developer turns on when it is needed.** The command is `./dx profile`, as
[`016-local-development.md`](016-local-development.md) LD10 specifies. No CI
image contains a profiler.

A profile is not a metric. It is not stored as a baseline, compared between
runs, or shown in a graph over time. Its numbers depend on the machine, on the
load, and on the time that the profiler itself uses. A trend built from those
numbers therefore has no meaning.

## What a Product Declares

- The `http.server.request.duration` histogram, with `service.version` on every
  data point (PF1).
- Its hot paths. Each one has a benchmark and a committed baseline that names
  its class of runner (PF2).
- A nightly benchmark job on `vars.RUNNER_BENCH` (PF3).
- Its timed requests and their ceilings, when the product runs its full stack
  in CI (PF5).

## Decisions

Each entry names an alternative that was considered, and the reason that it was
refused.

- **Run the benchmarks on every pull request, on the shared runners.** The
  result would arrive before the merge, when a correction costs the least. This
  is refused because the timings on those runners vary by more than the
  regressions that the benchmarks look for. When a gate fails at random, people
  learn to run it again until it passes. It then no longer stops anything. The
  high ceilings of PF5 give the part of this feedback that a shared runner can
  give reliably.
- **Let a benchmark regression block the merge.** The nightly run tests the
  default branch after the merge, so no merge remains to be blocked. A quiet
  runner for each pull request would require a dedicated machine for each open
  change. An issue in the named work queue reaches the same person. It also
  states the range of commits, which makes the cause easier to find.
- **Use the previous run as the baseline.** This needs no committed file and no
  review. It is refused because the baseline would then change with every run.
  Suppose that a path becomes 3% slower every week. Compared with the previous
  night, it never exceeds a threshold of 10%. It loses half its speed in a
  year, and no finding reports it. A committed baseline changes only when a
  person decides to change it.
- **Store the baseline in an artifact store outside the repository.** Each run
  could then write the baseline without a commit. This is refused because the
  change would have no review. It would also have no history beside the code
  that caused it.
- **Put SPX, or another profiler, in the CI images to track performance over
  time.** Every build would then have a profile. This is refused for the reason
  in PF6: the numbers in two profiles cannot be compared. The profiler would
  also make every test job slower, and nobody could use its numbers to show a
  trend.
- **Use a load test as the record.** A load tool such as k6 shows how much
  traffic a deployment accepts before it fails. That is a question about
  capacity, and the artificial load does not match any real user. Production
  telemetry answers the question of this standard. A product that needs to know
  its capacity runs a load test for that purpose, outside this standard.
- **Set no minimum retention, and leave it to the telemetry vendor.** This is
  refused because a default retention can be only a few weeks. A comparison
  with the previous year is then impossible, and the team discovers the loss
  only when somebody needs the data. The minimum is 400 days, and a longer
  retention is permitted.
