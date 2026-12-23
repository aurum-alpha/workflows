# The standards site

The standards, the enforcement ledger and the contracts of this repository, rendered as a
static site at one commit. [`designs/999-standards-site.md`](../designs/999-standards-site.md)
is the design. The site states no rule: the Markdown and JSON it renders are
the source, and every check on them runs without it.

## Building it

```sh
cd site
pnpm install --frozen-lockfile
pnpm build
```

The output is `site/dist/`, built for the root of
`https://standards.aurumalpha.com`. Set `SITE_BASE=/workflows` to build for
the GitHub Pages address instead.

**The install needs a GitHub token.** The site takes its brand from the
design system's package, which GitHub Packages serves only to the
organisation. Put a token with `read:packages` in your user-level
`~/.npmrc`, as for any unit that installs an `@aurum-alpha/*` package:

```text
//npm.pkg.github.com/:_authToken=<token>
```

The project `.npmrc` routes the scope and carries no credential (010-ci.md,
Principle 11). In CI the workflow token reads the package.

**A pull request from a fork does not build the site.** A fork's token
cannot read the package. Every other check in `ci.yml` still runs on the
pull request.

## The introduction

The site root is `src/introduction.md`, the Introduction tab, written for a reader who is
not an engineer. It is the site's own content, so no standard carries it, and
it states no rule and no count. `tools/check-doc-style` reads it with the
documents.

## Analytics

`src/lib/analytics.mjs` holds the GA4 measurement ID. `SITE_GA_MEASUREMENT_ID`
overrides it for one build, and an empty value turns analytics off. With an ID,
every page carries the consent banner and a footer link that reopens it. The
banner's script acts only on the hostname of the configured site URL, so a
build served anywhere else, `localhost` included, loads nothing. To see the
banner locally, build with `SITE_URL` set to a hostname that resolves to your
machine.

## What the build adds

Copied from the installed package:

- `brand/logo/`: the logo lockups the header and footer load.
- `brand/favicon/`: the favicons every page links.
- `brand/social/`: the image every page names as its `og:image`.
- `licenses/`: the OFL texts of the two typefaces the stylesheet bundles.

No brand file is committed here, and the repository's licence covers none of
them.
