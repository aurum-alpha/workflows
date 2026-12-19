# Designs

A design says how the fleet builds one shared function across repositories.
Most are built in the platform modules and used by the products. The rule is
the agent standard's rule 3, in [`AGENTS.md`](../AGENTS.md). This page says
what a design carries.

A design is named `<number>-<slug>.md`. The number is the standard it chiefly
serves. Two designs can share a number.

## What every design carries

Each design has these headings, in this order.

1. **Status.** One line: `planned`, `building` or `built`. A design names no
   repository and no release that implements it. Each implementation names
   the design it implements.
2. **What it answers.** The rule ids it serves, and the RFCs and drafts it
   relies on, each with what it takes from them. A design states no rule of
   its own. Where a standard needs a new rule, that change lands under
   `standards/` first.
3. **How it works.** The shape every implementation shares: the types, the
   wire values, the stores, the failure behaviour. Names come from
   `contracts/platform/vocabulary.json`.
4. **Decisions.** Each alternative weighed and not taken, and why.
5. **Per language.** Where the shape sits in each language, and any departure
   the language forces, with the reason.
6. **Open questions.** Only while the status is `planned` or `building`. A
   built design has none.

## Keeping it true

A design changes with the standard or contract it depends on. After that, it
changes in a pull request here that the implementation links. A
design that disagrees with shipped code is corrected, and the wrong sentence
is replaced. It carries no history of its own drafting, as every document
here does.
