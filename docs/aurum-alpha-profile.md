# How Aurum Alpha Applies These Standards

The standards in this repository name no organisation, because any team can
adopt them. Some rules tell each organisation to choose a value. This document
records the values that Aurum Alpha chose for its own repositories. It is not a
standard, and the standards site does not publish it. A team in another
organisation can ignore it.

## Which Repositories Adopt the Standards

Every repository that Aurum Alpha owns adopts all of the standards that apply
to its software. This includes a repository that Aurum Alpha builds for a
customer, until that repository changes owner. Its `AGENTS.md` links to
[`AGENTS.md`](../AGENTS.md) in this repository, as that document describes.

## The Base of a Problem Type

[`050`](../standards/050-http.md) HA3 lets each organisation choose the base of
its problem types. Aurum Alpha uses these bases:

| Product | Base |
|---|---|
| A product of Aurum Alpha | `https://errors.aurumalpha.com/<product>` |
| A product that only Aurum Alpha's own people use | The base above, or `https://errors.aurumalpha.dev/<product>` |
| A product that is built for a customer | A base on the customer's domain |

Each product makes this choice, so the library takes the base as a setting.

## Runners

[`010`](../standards/010-ci.md) Principle 4 selects a runner through a
variable. Aurum Alpha sets these variables:

| Variable | Names |
|---|---|
| `RUNNER` | The self-hosted runners. Each repository sets it. |
| `RUNNER_LARGE` | The runners with more processor cores, for Go unit tests. The organisation sets it, with a list of the repositories that can use it. |
| `RUNNER_ARM64` | The arm64 runners, for image builds. |
| `RUNNER_MACOS` | The macOS runners, which run each job in a macOS sandbox. Each repository that builds on macOS sets it. |

The self-hosted runners have a cache store on the local network, which
Principle 21 uses. The runner controller gives a job the address of the store
while the store answers.

## Private Packages

[`010`](../standards/010-ci.md) Principle 11 describes how a job reads a
private package. Aurum Alpha uses these names:

- **The npm scope** is `@aurum-alpha`, on GitHub Packages.
- **The Go setting** is `GOPRIVATE=github.com/aurum-alpha/*`.
- **The organisation secret** is `AURUM_READ_TOKEN`. An image build receives it
  as the BuildKit secret `aurum_read_token`.

The shared CI jobs and `tools/check-dependency-versions` contain these names.
