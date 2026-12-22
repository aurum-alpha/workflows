<!-- The home page's introduction, for a reader who is not an engineer
(designs/999-standards-site.md, "The pages"). It is the site's own content:
no standard carries it, and it states no rule and no count. -->

# Most software decisions have already been made

Building software means making thousands of choices. How people log in. Who can see what. How an error gets reported. How a change travels from a laptop to the live product. Each one is a trade-off, and most have nothing to do with what the product is for.

Many of those choices are arbitrary: neither option is better for the product. And most were settled years ago. RFCs and other public standards record how software engineering solved logins, access control, keys, identifiers and shipping code safely. Following a standard costs one thing, the effort of complying with it. What comes back is software that is more secure, scales better and breaks less.

Yet teams decide these things again, in the moment, without that history. That's short-sighted. A choice that looks small today sets what it costs to change later. Call it "technical debt" if you like. What's really there is the cost of change, and the decision made today sets it.

So here's the rule: when no real product or technical reason favours one option, take the one the field already chose. The part that makes a product worth buying deserves its own decisions. Access control, security, keys, identifiers and the way code is built and shipped rarely do, so they rest on a standard.

Standards keep the future cheap, too. Code written to a standard can swap one tool or supplier for another later, with far less rework.

## This site writes those decisions down, and shows which ones are checked

Aurum Alpha writes the settled decisions down as rules, each with its reason and the standard behind it. This site shows every rule, and whether a machine checks it on every change or a person still has to. The full list of rules, each with how it is checked, is the ledger. It is built from the rules themselves, at one exact version, so it can't say something they don't.

## How to read this site

- **Gated:** a machine checks the rule on every change, and a change that breaks it can't go in.
- **Mixed:** a machine checks part of the rule, and a person checks the rest.
- **Audit only:** a machine reports on the rule but doesn't stop a change.
- **Review only:** a person checks the rule in review, and no machine does yet.
