# Performance over time: production is the record, benchmarks guard the hot paths, profilers diagnose

## Why this exists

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

## The rules

### PF1. Production telemetry is the record of performance over time

Kind: **convention**

**An HTTP service emits `http.server.request.duration`.** It is a histogram in
seconds. Its attributes are the ones the OpenTelemetry HTTP semantic
conventions name: `http.request.method`, `http.route` and
`http.response.status_code`. It leaves the process over OTLP, per
[`040-observability.md`](040-observability.md) OC3.

**`http.route` is the route template, never the path a client sent.** A path
carries ids, so every request would be its own series. The template keeps one
series per route, which is the unit a regression is found in.

**Every point carries the `service.version` resource attribute.** It names the
version [`010-ci.md`](010-ci.md) Principle 14 stamps on the build. A product
without a version uses the commit SHA that Principle 13 bakes in. A release
boundary is then visible on every graph, and two releases compare directly.

The measures are p50, p95 and p99 per route. The median says what a typical
user sees. The tail says what the unlucky user sees, and a regression in the
tail is often the first one to appear.

**The per-route percentiles are kept for at least 400 days.** Their resolution
is one hour or finer. That covers a year with room for a release cycle. This
week then compares with the same week last year. Raw traces follow the
collector's own retention and are not part of this floor.

A worker or a job whose duration a user waits on emits its own duration
histogram, named for the operation.
[`058-notifications.md`](058-notifications.md) NF3's
`notification.send.duration` is the shape. The same retention floor applies.

### PF2. A product names its hot paths, and each one has a benchmark

Kind: **convention**

**A hot path is a code path whose cost a user feels on every request that
reaches it.** A product names its own. Typical ones are a request's
authorization check, a serializer on a list endpoint, and the query builder
behind a search.

Each named path has a benchmark in its ecosystem's own tool:

| Language | Tool | Comparison |
|---|---|---|
| PHP | phpbench | its own `--ref` comparison against a stored run |
| Go | `go test -bench`, with `-count` | benchstat |
| TypeScript | vitest bench | its own `--compare` against a stored run |

A benchmark measures one path in isolation. It runs without a network, a
database or a clock it does not control. A dependency is replaced with a fixed
stand-in, so the benchmark measures the path and not the neighbour.

**The baseline is a committed file in the repository, beside the benchmarks.**
It records the runner class it was taken on. A baseline is valid only for that
class, because a number from different hardware means something else.

**A baseline moves only in a pull request that says why.** A deliberate trade
is a reason: a slower path that is now correct. "The number went up" is
not. The reviewer approves the move like any other change, and the
history of the file is the history of the product's accepted costs.

### PF3. Benchmarks run on a schedule, on a quiet runner

Kind: **convention**

**A quiet runner runs one job at a time, on hardware it does not share.** Its
CPU frequency is fixed where the host allows it. Every run lands on the same
machine class. `vars.RUNNER_BENCH` names it, following the
[`010-ci.md`](010-ci.md) Principle 4 pattern for runner variables.

**The benchmark job runs nightly on the default branch.** It lives in `ci.yml`
(010 Principle 18). A `schedule` trigger runs it, and `workflow_dispatch` runs
it on demand. It does not run on a pull request.

Each benchmark takes at least ten samples. A regression is a median above the
baseline's median by more than that benchmark's threshold. The default
threshold is 10%. A benchmark with a different threshold states it beside the
benchmark, with the reason.

The benchmark job is a catalog job. Where the catalog has none for a language,
a product's own job fills the gap [`010-ci.md`](010-ci.md) Principle 19
describes.

### PF4. A benchmark regression opens an issue, and does not block a merge

Kind: **convention**

The nightly run that finds a regression opens one issue per regressed
benchmark. The issue goes to the work queue the repository's `AGENTS.md`
names. A second night with the same regression updates that issue and does not
open another.

The issue states the benchmark, the baseline median, the new median, the
threshold, and the commit range since the last run within the threshold. A
benchmark tool's own profile output, such as `go test -cpuprofile`, is allowed
as an attachment. It is evidence for the diagnosis. It is never compared or
trended.

The issue closes when a change brings the median back within the threshold, or
when a pull request moves the baseline under PF2.

### PF5. The e2e stack catches gross regressions, against generous ceilings

Kind: **convention**

Where a product runs its full stack in CI, the e2e suite times a small set of
named requests. Each one has a ceiling: an absolute duration, set at about
five times its observed median on the CI runner.

**A request over its ceiling fails the e2e job.** The ceiling is wide enough
that runner noise does not cross it. A lost index, an N+1 query or a new wait
on a timeout does cross it. Those are the regressions it exists for. It does
not detect a 5% drift, and nothing asks it to.

The ceilings sit in the e2e suite beside the requests they time. A ceiling
moves in a pull request that says why, like a PF2 baseline.

### PF6. A profiler diagnoses one request and tracks nothing

Kind: **convention**

A profiler answers why one request is slow. SPX, pprof and a browser's
performance panel are profilers. **A profiler is a local opt-in tool**, turned
on with `./dx profile` under
[`016-local-development.md`](016-local-development.md) LD10, and it is absent
from every CI image.

A profile is not a metric. It is not stored as a baseline, compared between
runs, or graphed over time. Its numbers depend on the machine, the load and
the profiler's own overhead, so a trend built from them means nothing.

## What a product declares

- The `http.server.request.duration` histogram, with `service.version` on
  every point (PF1).
- Its hot paths, each with a benchmark and a committed baseline that names
  its runner class (PF2).
- A nightly benchmark job on `vars.RUNNER_BENCH` (PF3).
- Where it runs its full stack in CI, its timed requests and their ceilings
  (PF5).

## Decisions

- **Benchmarks on every pull request, on the shared runners.** Feedback would
  come before merge, where a fix is cheapest. It is refused because the
  timings on those runners vary by more than the regressions being looked
  for. A gate that fails at random teaches everyone to re-run it, and then
  it gates nothing. PF5's wide ceilings are the part of that feedback a
  shared runner can give honestly.
- **A benchmark regression blocks the merge.** The nightly run tests the
  default branch, after the merge, so there is nothing left to block. A
  quiet runner per pull request would cost a dedicated machine per open
  change. An issue in the named work queue reaches the same person, with
  the commit range that narrows the cause.
- **The baseline is the previous run.** It needs no committed file and no
  review. It is refused because it moves with every run. A path that loses
  3% a week never crosses a 10% threshold against last night. It loses half
  its speed in a year without one finding. A committed baseline moves only
  when a person says so.
- **The baseline lives in an artifact store outside the repository.** Each
  run could write it without a commit. It is refused because the move would
  then have no review and no history beside the code that caused it.
- **SPX, or another profiler, in CI images to track performance over time.**
  A profiler in every CI run would give a profile for every build. It is
  refused for PF6's reason: profile numbers are not comparable across runs.
  The profiler's overhead would also slow every test job for a number
  nobody can trend.
- **A load test as the record.** A load tool such as k6 answers how much
  traffic a deploy takes before it fails. That is a capacity question, and
  its synthetic load matches no real user. Production telemetry answers the
  question this standard asks. A product that needs a capacity answer runs a
  load test for it, outside this standard.
- **No retention floor, leaving it to the telemetry vendor.** It is refused
  because a default retention of a few weeks makes a year-over-year
  comparison impossible. That loss is found only when someone needs it.
  400 days is the floor; a longer retention is allowed.
