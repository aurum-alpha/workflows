# AGENTS.md: The Agent Standard

This file is the standard for how coding agents work in a repository. A *coding
agent* is an AI tool that reads and changes the code of a repository. A
repository that adopts this standard has its own `AGENTS.md`, which follows
this document. The repository's own file refers to this one for every rule that
it does not need to restate. It contains only what is local to that repository.

An agent that works in a repository that adopts this standard follows this
document, whether or not that repository restates it. This file is also the
agent guidance for the repository that contains it.

## Why This Exists

The instructions that a coding agent receives are an input to the codebase,
with the same standing as a lockfile. They therefore have one source of truth,
which is versioned and reviewed. Each new agent tool brings its own rules
directory. A second copy of the guidance then begins to differ from the first,
and nothing fails.

## The Format Is AGENTS.md, an Open Format

`AGENTS.md` is an open format, published at <https://agents.md/> and maintained
by the Agentic AI Foundation at the Linux Foundation. The file is a README that
is written for a coding agent and not for a person. When a repository uses this
format, an agent can read its guidance even if nobody configured that agent for
the repository.

The format fixes four things. Each one is a rule in this standard, and not a
preference:

- **The filename and the location.** The file is named `AGENTS.md`, and it is
  at the root of the repository.
- **The syntax.** The file is written in Markdown, and it has no required
  fields. An agent reads the headings and the prose that it finds.
- **The scope.** A *subtree* is a directory and everything below it. A subtree
  can have its own `AGENTS.md`, and the file nearest to the edited code takes
  precedence. A file further up still governs whatever the nearer file does not
  mention.
- **The precedence.** An instruction that is typed into a session takes
  precedence over every file. An agent that is told to work in another way
  states which rule it is setting aside. It still stops where rule 5 requires
  it to stop.

**This standard adds the six required sections that are described below.** The
format does not require any of them. A file that conforms to this standard
therefore answers six questions that the format does not ask.

**When a tool requires its own filename, give it a symbolic link, and never a
copy:**

```sh
ln -s AGENTS.md AGENT.md
```

A link always has the same content as its target. A copy differs from the
target as soon as somebody edits one of the two, and no check fails when that
happens. `CLAUDE.md` is the one file in this standard that is not a link, and
rule 1 states the reason.

## Adoption, and What Happens When a Repository Changes Owner

Every repository that adopts this standard has an `AGENTS.md` at its root. The
file is short. It answers the six required sections below with what is true *of
that repository*. For everything else, it refers to this document:

```markdown
This repository follows the agent standard:
https://github.com/aurum-alpha/workflows/blob/main/AGENTS.md
Rules below are additional to it, or state where this repository differs.
Nothing below restates it: a paragraph that could be pasted unchanged into
another repository belongs in the standard, not here.
```

The last two lines are part of the block. They are the only statement about
restatement that a repository's file contains. The rule itself is therefore
written once, in this document.

**When a repository changes owner, copy this file into it.** The copy replaces
the link. The *owner* of a repository is the team or organisation that is
responsible for it. Copy this document to `docs/agent-standard.md` in that
repository, and refer to the copy in its `AGENTS.md`.

This repository is public under the MIT License, so the new owner and its
agents can still read this document here. However, this repository continues to
change, and the new owner does not control it. The new owner can decide to stop
using it, and must still be able to follow every rule.

The copy is the version that the software was built to, and it stays with the
code. It does not receive later updates. That is correct, because the new owner
decides what changes.

An agent does not need access to this repository while it works. Every rule
below is stated so that a reader outside this repository can follow it.

## The Six Required Sections

A repository's `AGENTS.md` answers all six sections. Where the answer in this
standard is right for the repository, the section states that in one line. The
section must still be present. When a section is absent, a reader cannot tell
whether the default applies or whether nobody considered the question.

| Section | Answers |
|---|---|
| **Source of Truth** | Which documents govern the repository, and which document takes precedence when they disagree |
| **Work Queue** | Where work comes from, and where it does not come from |
| **Commands** | How to build, test, lint and run the software, with each command stated verbatim |
| **Quality Gates** | What must pass before a commit, and what must pass before a push |
| **Approval** | What an agent is permitted to do unattended, and where it stops |
| **Conventions** | What the repository does differently from the standard |

## The Rules

### 1. One Source of Agent Guidance

`AGENTS.md` at the root of the repository is the source of agent guidance, and
it has no second copy. Where a subtree needs its own `AGENTS.md`, that file
contains what is local to the subtree. It contains nothing that a file above it
already states.

**This standard supports two agent tools: Cursor and Claude Code.** The set is
closed. That is the reason that this rule can be enforced at all. Every
additional tool brings a directory, and every directory acquires a copy of the
guidance. Nothing reports that the copy exists. To add a third tool, somebody
must argue for it, and this document records the decision. A third tool is
never a directory that appears in a repository and is discovered later.

Cursor reads `AGENTS.md` directly and needs nothing else.

Claude Code reads `CLAUDE.md`, and it does not read `AGENTS.md`. A repository
therefore has a `CLAUDE.md`, and the first line of that file imports the
source:

```markdown
@AGENTS.md
```

**The `@` character is required.** It is Claude Code's import syntax. When a
session starts, Claude Code replaces that line with the content of `AGENTS.md`
in the agent's context. The *context* is the text that an agent has available
during a session.

A markdown link, `See [AGENTS.md](AGENTS.md)`, is *not* an import. With such a
link, Claude Code loads a file whose entire content tells the agent to read
another file. The agent does not read that other file.

Lines that apply only to Claude can follow the import. A restatement of
anything that the import already contains is not permitted there.

Do not create parallel rule trees. A *rule tree* is a file or a directory that
holds agent guidance in the form that one tool reads. Do not create
`.clinerules/`, `.kiro/steering/`, `.rulesync/`, `.roo/`, `.windsurfrules`,
`.github/copilot-instructions.md`, `.cursor/rules/` or `WARP.md`. Not one of
these belongs to a supported tool. When nobody runs a tool, nobody maintains
its rule tree, and agents can still read the outdated guidance.

**Do not create path-scoped rules for one tool.** A *path-scoped rule* applies
only when an agent works on files in a stated path. Claude Code has its own
mechanism for this, `.claude/rules/`, and a rule written there applies to
Claude Code alone. Cursor never reads it, so the next session in Cursor breaks
a rule that it was never shown. The pair of files described below meets the
same need and reaches both tools.

**Guidance that belongs to one subtree is stored in that subtree, in another
`AGENTS.md`.** This is the format's own mechanism, and it has two effects. A
rule about one package reaches an agent that works in that package. The rule
also stays out of the context of every other session. The size of the context
is the reason that this matters. Agents follow the guidance less reliably when
one file is longer than roughly 200 lines.

A nested `AGENTS.md` has the same pair of files as the root, for the same
reason:

```text
src/server/api/AGENTS.md    the guidance
src/server/api/CLAUDE.md    one line, @AGENTS.md
```

Claude Code loads a directory's `CLAUDE.md` when it reads a file in that
directory. It does not look for a nested `AGENTS.md`. Without the second file,
the guidance reaches one supported tool and not the other.

**A nested file contains only what is local to its subtree.** The root file has
the same relationship to this document, one level higher. A paragraph that is
true of the whole repository belongs in the root file. A paragraph that is also
true of another repository belongs in this document.

**A rule for several sibling subtrees is stored where its subject is.** A table
in the root file records what else the rule governs. Three copies in three
directories are the failure that rule 1 exists to prevent. An agent reads the
root file in every session. One line there therefore reaches an agent that
works in any of the subtrees.

**When a dependency's source is vendored, its agent guidance is removed.** To
*vendor* a dependency is to copy its source code into the repository. A copied
`AGENTS.md` contains the instructions of another repository. The nearest file
takes precedence, so an agent that edits the copied source follows those
instructions. They name a work queue, a gate and an approval path that do not
belong to the repository that holds the copy.

The copied source is never edited in the repository that holds it. A correction
changes the pin, which is the recorded version of the dependency, and copies
the source again. The tool that vendors the tree excludes the guidance files in
the same way that it excludes git metadata.

*A tool-specific configuration file is not guidance, and this rule does not
apply to it. Examples are an MCP server list, a model selection and an editor
setting. The rule governs prose that tells an agent how to work.*

### 2. The Named Work Queue Is the Only Work Queue

Each repository names exactly one tracker in its **Work Queue** section. A
*tracker* is the tool that lists the work, such as GitHub Issues or Linear. The
section also states explicitly which trackers are *not* in use. When an issue
is filed in an unused tracker, nobody who works from the real one can see it.
That is worse than an issue that nobody filed, because the problem appears to
be handled.

**Implement one issue at a time.** Do not derive parallel workstreams from a
plan document. A plan states the order in which the work happens. The tracker
states what is being worked on now.

**One pull request covers one issue.** Each branch name contains the issue
reference. Link the issue in the body of the pull request. A *closing keyword*
makes GitHub close the issue when the pull request merges. Use one only when
the pull request completes the work.

**The title of every pull request starts with the issue identifier.** One short
sentence follows, and it states what the change does. The tracker decides the
form of the identifier:

| Tracker | Title |
|---|---|
| Linear | `XXX-NN Show the reason beside each failed import` |
| GitHub Issues in the same repository | `#NN Show the reason beside each failed import` |
| GitHub Issues in another repository | `owner/repository#NN Show the reason beside each failed import` |

The identifier comes first, with no brackets around it and no colon after it.
It is never at the end. A list of pull requests is then readable as a list of
issues. The sentence is brief, because the body has room for the detail. In
the last form, a bare `#NN` would link to a different issue.

A release pull request follows the same rule. A pull request that a bot or a
workflow opens has no issue, and it keeps the title that the tool gives it.

**The subject of the commit is the title of the pull request.** A pull
request can have one commit only. GitHub then uses its subject for the
squashed commit. Give the subject with `git commit -m`. In an editor, git reads
a line that starts with `#` as a comment and removes it.

**The code and the documents name no issue.** The branch, the commit message
and the pull request carry the issue reference. `git blame` leads from a line
to its commit, and the commit leads to its pull request and its issue. Code,
comments, tests, log messages, schemas, API descriptions and documents
therefore contain no issue number and no pull request number.

A number does not state the reason for the code, so the reader has to leave
the repository to understand one line. The number also breaks. Work can move
to another tracker, and a copy of the repository can go to a new owner. In
both cases the number refers to a different issue, or to nothing.

**A comment states its own reason.** It names the rule, the constraint, the
case that the code guards, or the alternative that failed. A reader understands
the line without opening the tracker. A comment that only cites an issue
explains nothing, and a reviewer refuses it.

A reference that is already in a file is removed when the code around it
changes. A change never adds one. A changelog keeps its references, because a
changelog is history. An applied migration keeps them too, because nobody edits
an applied migration.

### 3. The Docs Win, and a Correction Lands in the Docs

When the code and the governing documents disagree, **the documents are right
and the code is a defect**. This remains true until somebody changes the
documents. That change is made separately, and it states that it changes the
documents.

An agent that discovers an error in a document updates the document. It does
not make the correction only in the code, because the next agent will not find
it there. It does not leave the correction only in a chat transcript, a pull
request comment or an issue thread.

**This rule matters most for operational procedures.** An operational procedure
is one that a person has to run. A new or altered procedure is documented in
the repository's operations documentation. That documentation is part of the
*same* change as the code that introduced the procedure. Without it, the
procedure does not exist.

**A document contains no history of its own drafting.** It states the rule and
the reason. When an alternative was considered and not chosen, the document
states the alternative and the reason under Decisions. It does not state what
the text said before, when a sentence changed, or which incident led to the
rule. The pull request and the commit message record that history. A correction
replaces the wrong sentence and does not annotate it.

`tools/check-doc-style` detects the phrases that usually introduce history.

**A design that several repositories implement is documented in this
repository, under `designs/`.** Some functions are shared. A shared function is
built once in each platform module, and every product uses it. A *platform
module* is a library that contains the shared functions in one programming
language. A rate limiter is one example of a shared function. Such a function
needs one document that states how every repository builds it. The code
comments of a single module cannot do that.

The platform modules implement the design, so the design is stored beside the
standards that it serves. It cites the rule ids and the RFCs that justify each
choice.

**Before the function is built, its design is the plan. After it is built, the
design describes the code.** The status line of the design states which of the
two applies. When an implementation is merged, the design is updated to match
it. A pull request in this repository makes that update, and the
implementation's own pull request links to it. A design that disagrees with
shipped code is corrected in the same way as any document: the wrong sentence
is replaced.

**A design does not name a repository or a release that implements it.** Each
implementation names the design that it implements. The design therefore
contains no information about who builds it. When an implementation is added or
retired, nothing changes in this repository. `tools/check-doc-style` detects
the name of a repository in a design.

**A design ranks below the standards and the contracts, and it states no
rule.** If a design were deleted, every rule would still apply. When built code
departs from a design and complies with every standard, the design is the
defect. When the code breaks a standard, the code is the defect, whatever the
design says.

The README and the code comments of a module state what that module does. They
also state any departure that the programming language forces. For everything
else they refer to the design, and they never restate it.

### 4. Gates Pass Before Commit, and Hooks Are Never Skipped

A *gate* is a required CI check, and an agent runs the same check locally
first. Every gate in the repository's **Quality Gates** section passes before a
commit, and again before a push. Do not leave a failing gate for CI to
discover.

**The `--no-verify` option is not permitted.** It makes git skip the *hooks*,
which are the checks that run automatically before a commit or a push. It is
also not permitted to disable a check, skip a test, or narrow a lint rule to
make a change pass. If a gate is wrong, correct the gate in its own change and
state the reason. Silencing a gate to merge a change is the one action that
makes every other rule here unenforceable.

The commands themselves are in the repository's **Commands** section. They are
stated verbatim, and they can be run as written. An agent never has to
reconstruct a command from a CI workflow file. Principle 2 of the CI standard
applies here. When a developer cannot reproduce a gate locally with one
command, the gate has a defect.

**An out-of-date passing result is not a pass.** *Branch protection* is a
GitHub setting. It requires a branch to be up to date with the default branch
before the branch can merge. When a pull request passed and then fell behind
the default branch, it is updated, and CI runs again. The code that was tested
is then the same code that is merged.
[`standards/010-ci.md`](standards/010-ci.md) states what this costs in
throughput.

**Bring the branch up to date by rebasing it onto the default branch. Merging
the default branch into it is also acceptable.** Squash is the merge method. It
turns a pull request into one commit on the default branch. The history of the
branch is therefore discarded in both cases. A rebase leaves a series of
commits that contain the change and nothing else. Merging adds a merge commit
for each update.

A rebase rewrites history that was already pushed, so it needs a force-push.
That affects nobody else when one person or one agent works on the branch. When
a branch is shared, merge instead. Never rewrite the history of a branch that
belongs to somebody else.

**Do not report a pull request as merged, or as ready to merge, while it cannot
merge.** It cannot merge in three cases. Its required checks are failing,
GitHub reports merge conflicts, or it is not mergeable for some other reason.

The merge process, which is outside the agent, updates each branch from the
default branch. That satisfies GitHub's requirement that each branch is up to
date. The agent corrects failed checks and merge conflicts when they appear.

When several pull requests are open in one repository, each merge leaves the
others out of date. The agent keeps its pull requests mergeable. It does not
choose the merge order, and it does not merge.

### 5. Approval

**An agent does not merge, deploy, or close an issue on its own verification.**

**Merging happens outside the agent.** Keeping each branch up to date with the
default branch, as GitHub requires, also happens outside the agent. The owner
of the repository decides how both are done. The agent never merges a pull
request, never enables merging, and never chooses the merge order.

**The agent monitors each open pull request that it opened or is actively
working on.** It stops when the pull request merges or is closed. On that pull
request, the agent corrects CI failures and merge conflicts only, because the
merge happens outside the agent. A pull request is *mergeable* when its
required checks pass and it has no merge conflicts. A *handoff* is the agent's
report that the implementation is complete. The agent keeps the pull request
mergeable after the handoff as well.

**The control is the pull request, and not the push.** Every change reaches the
default branch through a pull request. As soon as the work is coherent, an
agent commits, pushes, and opens or updates a pull request. It does not wait
for an instruction to do so. Without explicit instruction, it does not merge,
deploy, or close the tracked issue.

Holding a push until somebody asks for it adds no safety, because the pull
request is the safety control. It also delays the earliest signal that is
available. When nobody has built a branch, nobody knows whether it is broken.
After an early push, a failure appears in CI on the pull request, and not after
the merge.

A repository is permitted to set an *additional* gate earlier, for a named
class of change. Examples are a change to workflow files that publish images,
and a plan that must be agreed before implementation. The repository states the
gate in its own **Approval** section. Such a gate holds specific work only. It
is never a reason to delay an ordinary change.

An agent posts a handoff when the implementation is complete. The agent
continues to monitor its open pull requests for CI failures and merge conflicts
until each one merges or is closed. The handoff contains three things, every
time, and nobody has to ask for them:

- **What changed**, in one or two sentences.
- **The exact commands to run** to see the change.
- **What to look for**: the expected output, the log line, the field or the
  screen. The agent states this plainly and does not leave the reader to infer
  it.

An agent is permitted to comment on the tracked issue while it works. A comment
can report progress, report a blocker, or link to the pull request. The agent
never closes an issue on its own decision.

### 6. Scope Discipline

**Change only what the task requires.** Adjacent improvements, tempting
refactors and cleanups that are obviously correct are still out of scope. They
make the diff larger. They also hide the change that was requested among
changes that were not.

When an agent sees a real problem outside the task, it **reports the problem
and does not correct it**. The report is a line in the handoff, or an issue in
the named tracker.

**Prefer extending what exists to adding something parallel.** When a second
helper nearly duplicates the first, the codebase has two answers to one
question. The standards in this repository exist to prevent that same failure
on a larger scale.

**An error that another product would also raise belongs in the platform log
package.** This package is shared. It is the library that products use to write
their logs. Where that package exists in several programming languages, add the
error in all of them together.

Each error has one wire `type`, which is the exact text that identifies the
error in every language. It is listed in `contracts/platform/vocabulary.json`.
Add the type the first time that any product needs it. A type stays in one
product only when a second product would not log that failure.

Three kinds of name do not change. A token refusal keeps its existing name. A
denial reason keeps its existing name. A code from Keycloak, which is an
identity provider, keeps its existing name.

### 7. Agent Guidance Carries No Mutable State

*Mutable state* is a fact that changes while the document stays the same.
`AGENTS.md` states how to work in a repository. It never states what that
repository is currently failing.

**No count of lint findings, test failures, open violations or missing coverage
appears in agent guidance.**

The rule applies to a total and to a count for each directory, with or without
a date. It applies in the same way to `CLAUDE.md` and to anything under
`.claude/rules/`.

This rule has three reasons:

- **The number is out of date as soon as it is written.** A gate measures again
  on every run, and a document does not.
- **Nothing shows that the number is wrong.** A wrong command fails for the
  first person who runs it. A wrong count is read and believed, and nobody ever
  tests it.
- **An agent reads a measurement as a fact.** Guidance can say that a tree has
  hundreds of findings. The agent then plans for hundreds of findings.

State the standing rule instead, because it does not expire. Introduce no new
findings. Correct existing findings in the files that you are already editing.
Never silence a finding. **Run the gate to learn the number.**

A document is permitted to state that a job has `warn_only: true`. That is a
line in a file, and it changes only when somebody changes it.

### 8. These Standards Apply to Agent-Written Code

An agent that works in a repository that adopts these standards must follow the
same standards as a person. The CI standard in particular is binding, and it is
not background advice. It governs what a pipeline can look like, how versions
are pinned, what can publish, and what a job can contain. Read
[`standards/010-ci.md`](standards/010-ci.md) before you change anything under
`.github/`. In a repository that has changed owner, read the copy in that
repository.

### 9. Acceptance Criteria and the Definition of Done Are Checked Off on the Issue

A tracked issue describes one *story*, which is one piece of work, and it has
two lists. The *acceptance criteria* belong to that story alone, and they state
what this change must do. The *definition of done* is general, and it applies
to every story.

**The agent that works on the issue checks off both lists, on the issue, as the
work proceeds.**

The ticked boxes are the proof that the story is done, and the reviewer reads
them.

- The acceptance criteria become a checklist when the story starts. Before the
  agent writes code, it rewrites them in the issue description, with one
  checkbox for each criterion. The rewrite changes the form and nothing else.
  No criterion is dropped, merged, added or reworded.
- An item is ticked when it is verified, and not before. Verified means that
  the test ran, the command passed, or the behaviour was seen in the running
  software. An item is never ticked from the diff alone. The list is never
  ticked in one pass at the end.
- An item that fails is corrected and then ticked. It is not ticked, removed or
  reworded to match what was built.
- An item that only a person can check stays unticked. The agent names each
  such item in a comment on the issue, and states why it could not check the
  item. The reviewer checks those items during the review.

Before the issue moves to review, every item on both lists is ticked or is
named in that comment. The handoff in rule 5 waits for the same condition.

## Enforcement

`tools/check-agent-docs` is the gate. It is a *conformance checker*, which is a
program that reads a repository and reports each violation that it finds. It
runs from `job-ci-conformance.yml`, together with the other checkers. It proves
eight facts:

- `AGENTS.md` exists at the root of the repository.
- The six required sections are present.
- The file refers to this standard, or the repository contains a copy of it.
- No unsupported rule tree exists. This includes `.claude/rules/`.
- `CLAUDE.md` begins by importing `AGENTS.md`.
- Every nested `AGENTS.md` has a `CLAUDE.md` beside it that imports it. The
  guidance for a subtree therefore reaches both supported tools.
- No vendored tree contains agent guidance of its own.
- No guidance file, which is an `AGENTS.md` or the `CLAUDE.md` beside it,
  states a count of findings, errors, warnings or failures. The check looks for
  a number immediately before a noun for a defect that can be counted. A
  backlog that is described without a number passes.

The import check tests the action itself: *does this file import the source*?
It does not test the length of the file.

The checker cannot prove everything, so a reviewer has to answer the remaining
questions. The reviewer asks whether the work queue is honoured, whether the
approval gate is respected, and whether each correction was made in the
documents. The reviewer also asks whether a built design was updated to match
its code, and whether the change adds an issue or pull request number.

The gate runs in each repository's own CI, so a repository adopts it by calling
the job. A repository that still has violations states that through the job's
`warn_only` input, in its own `ci.yml`.
