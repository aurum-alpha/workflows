# Designs

A *design* is a document that describes how one shared function is built in
every repository that needs it. Most designs are implemented in the platform
modules, and products use those modules. A *platform module* is a library that
contains the shared functions in one programming language. Rule 3 of the agent
standard, in [`AGENTS.md`](../AGENTS.md), states the rules for designs. This
page states what a design contains.

A design file is named `<number>-<slug>.md`. The number is the number of the
standard that the design mainly serves. Two designs can have the same number.

## What Every Design Contains

Each design has these headings, in this order.

1. **Status.** This section is one line: `planned`, `building` or `built`. A
   design does not name a repository or a release that implements it. Each
   implementation names the design that it implements.
2. **What It Answers.** This section lists the rule ids that the design serves,
   and the RFCs and drafts that it relies on. For each RFC or draft, it states
   what the design takes from it. A design states no rule of its own. When a
   standard needs a new rule, that change is merged under `standards/` first.
3. **How It Works.** This section describes what every implementation has in
   common: the types, the wire values, the stores and the failure behaviour.
   The names come from `contracts/platform/vocabulary.json`.
4. **Decisions.** This section states each alternative that was considered and
   not chosen, and the reason.
5. **Per Language.** This section states where the design is implemented in
   each programming language. It also states any departure that the language
   forces, with the reason.
6. **Open Questions.** This section applies only while the status is `planned`
   or `building`. A built design has no open questions.

## Keeping a Design Correct

A design changes when the standard or the contract that it depends on changes.
After that, the design changes in a pull request in this repository, and the
implementation links to that pull request.

When a design disagrees with shipped code, the design is corrected, and the
wrong sentence is replaced. A design contains no history of its own drafting.
The same is true of every document in this repository.
