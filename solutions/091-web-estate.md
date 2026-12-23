# Acceptable Solutions: The Web Estate

This is the acceptable solutions list for
[`standards/091-web-estate.md`](../standards/091-web-estate.md).

This list covers the *front door*, which is the public site. It is the only
class of web surface that 091 specifies in full. The other two classes are the
product and the internal surfaces. Their processes are governed by other
standards, and the solutions for them belong to the lists of those standards.

## What Adopting a Solution Does and Does Not Do for You

A repository chooses an origin, a generator, a content source and a form
processor. The *origin* is the server or the host that serves the files. The
*generator* is the tool that builds the files. Five of the eight rules are the
repository's own work, whatever it adopts.

| Rule | What an adopted solution supplies | What the repository must still do |
|---|---|---|
| WE1 | Nothing. A team decides which class a surface belongs to. A static origin makes *no process* the default arrangement, but it does not enforce the rule. | Keep every session, credential and authenticated call off the front door. Keep the other two classes off it. |
| WE2 | Nothing. The zone of a host is DNS and edge configuration that the repository writes. | Write the host map. Set up the internal zone, which no product cookie reaches. |
| WE3 | **An origin that renders the bootstrap document for each environment** supplies the most important part. The *bootstrap document* is the file that gives the page its configuration when it loads. The static hosts in the table below differ in exactly this point. | Write the contents of the document and its `surface_settings` declaration. Produce a build artifact that is identical in every environment. |
| WE4 | **A generator with a content layer** makes *content is data* the default arrangement. The content files are in one place, the components are in another, and the build reads the content through the components. A content system supplies an interface for editing. | Declare every source. Pull the content into the repository. Review the differences in the content. Read the product catalog for the pricing page. |
| WE5 | Nothing. An adopted solution is the most common reason for breaking this rule. Examples are a build that needs a hosted account, and a content source whose credential nobody in the repository can name. | Run the test, on a clean checkout. |
| WE6 | A form processor supplies the receiving side of one connection, which is lead capture. The other three connections are between processes, and this list has no tool for them. | Declare the processor or the intake endpoint. Send nothing personal in a link that passes a visitor to the product. |
| WE7 | When checked, every static host in the table below accepted OIDC federation from the common CI systems as its deployment credential. Verify this for your host before you assume that a long-lived deploy token is the only way. | Configure federation, and not a token. |
| WE8 | Nothing. | Put the campaign page under the apex, which is the root domain of the public site. |

## The Property That Decides an Origin

WE3 requires the origin to serve a bootstrap document for each environment,
while the build stays the same. Every host in the first table of the list below
is assessed against that property. Three arrangements satisfy it:

- **A process at the origin renders the document when it starts**, from its
  environment. A static server in a container does this with a template and the
  environment. The image is built once, and it contains the directory.
- **The deployment step writes the document into the served directory.** It
  does so after the build and before the files are live. It takes the values
  from the environment of the deployment. The build never touches the document,
  so the artifact is identical. Only the deployment differs for each
  environment. This is exactly the separation that [factor
  V](https://12factor.net/build-release-run) requires.
- **An edge function at the origin serves the document's path.** This is a
  small program that the host runs when a request arrives. It reads the
  variables that the host holds for each environment. The host serves
  everything else in the directory as files.

WE3 refuses a host that can do none of these. The last table on this page
contains that refusal and names the rule.

## The Default Solution

**Keep the content in the repository, use no content system, and use the
generator that the repository's maintainers already know.** This is the
complete default. The argument for it comes from WE4 and WE5, and not from the
qualities of any tool.

Suppose that a site has a few dozen pages and one or two editors. The
repository is then where they edit, and WE5's test passes with nothing outside
the repository. Each content system below adds an interface for editing. In
return, it also adds a source, a pull, the name of a credential, and a second
place for content.

One of three things would change the default:

1. **Many editors who do not write markup and make routine changes.** A pull
   request for each change then delays them, without a useful review.
2. **A requirement to share structured content with another surface.** The
   schema of a content system is then worth its cost.
3. **A localisation process with translators who need a tool.**

In any of these cases, the repository uses a declared source. The list below
states which sources are known to satisfy WE4 in that role.

This page names no origin and no generator as the default. Every host in the
table that is not refused has WE3's property. The generators differ in matters
about which 091 states nothing. Examples are templates, the speed of a build,
and the framework that a team already uses.

## The List of Solutions

The way that each static host supplies values for an environment is the fact on
this page that changes fastest. Confirm it in the host's documentation before
you let a row decide your choice.

### Static Origins and Edges, Against WE3

| Option | How it renders the per-environment document | Prebuilt deployment | Notes against 091 |
|---|---|---|---|
| **A static server in a container** (nginx and its equivalents) | A process at the origin. It renders a template from the environment when the container starts. It serves the result at the document's path with `Cache-Control: no-store`. | The image *is* the artifact. It contains the directory and the server, and it is built once. | It satisfies WE3 without any feature that is specific to a host. The container is an origin, and the front door remains a directory. It is not a service under 030. A repository that chooses it states in its Conventions that the live checks of the service contract do not apply. TLS ends at the platform's edge (085 SB4). |
| **Cloudflare Pages** | An edge function at the document's path, which reads the project's variables for the environment. Alternatively, the deployment step writes the file into the directory before the upload. | Yes. Upload a built directory from the pipeline, and do not let the host build it. | When checked, the production and preview environments had separate variables. **Use the prebuilt upload.** The host's own build for each environment would produce one artifact for each environment, which WE3 refuses. |
| **Netlify** | An edge function or a serverless function at the document's path, which reads the variables of the deploy context. Alternatively, the deployment step writes the file. | Yes. Deploy a built directory from the pipeline. | When checked, the deploy contexts had separate variables. The same caution applies as in the row above. The host's build for each context produces a separate artifact for each environment, so deploy a prebuilt directory. |
| **Vercel, static output** | An edge function or a route at the document's path, which reads the variables of the deployment environment. Alternatively, the deployment step writes the file. | Yes. Use prebuilt deployments from the pipeline. | When checked, the production, preview and development environments had separate variables. Deploy a prebuilt directory, for the reason above. |
| **AWS S3 behind CloudFront, with a deployment step that writes the document** | For each environment, the deployment step renders the document from the pipeline's environment. It writes the document to the bucket after the build output. `Cache-Control: no-store` is set on that one object, or by a response headers policy on its path. | Yes, in every case, because the pipeline uploads the build output. | The deployment step is what satisfies WE3, and the object store does not. CloudFront supplies TLS on the front door's hostname, and the response headers that 085 SB3 requires. The bucket alone supplies neither. |

### Static-Site Generators, Against WE4

Every generator in this table builds a directory from files in the repository.
This is the form in which WE3 requires a front door to be served. The
generators differ in one point. In some, *content is data* is the default
arrangement. In others, the repository has to impose it.

| Option | Content layer | Output | Notes against 091 |
|---|---|---|---|
| **Astro** | Content collections, with a schema for each collection. It reads Markdown and MDX. | A static directory by default. It also has a server output mode, which is not suitable for a front door. | The typed content layer makes WE4's *components render content* the default. A collection is data, and a component is a template. When a content file does not match its schema, the build fails. |
| **Eleventy** | The data cascade: front matter, data files for a directory, and global data. It supports several template languages. | A static directory. | Content as data is the model of this tool. When checked, MDX was available through a plugin. The tool has few dependencies, which helps with WE5. |
| **Hugo** | A content directory of Markdown files with front matter, taxonomies, and data files. | A static directory. | It is a single binary with no package tree, so it has the fewest dependencies in this table for WE5. It does not support MDX. Components in content are shortcodes, which is a different way to write content and not a defect. |
| **Vite, multi-page** | None is built in. | A static directory with one HTML entry for each page. | It satisfies WE3 and WE4 only with discipline that the tool does not supply. Content is written into components unless the repository builds its own content layer. It is in this list because a repository that already uses Vite for a product can want to use it here too. It leaves more work to the repository than any other row. |
| **Next.js, static export** | None of its own. Markdown and MDX are available through other packages. | A static directory, when it is configured for export. The build fails when the site uses a feature that needs a server. This helps the repository to comply with WE3. | It has many dependencies for a front door, and its default output is a server. Only the export mode is included in this list. |

### Content Sources, Against WE4

| Option | Role under WE4 | How it lands in the repository | Notes against 091 |
|---|---|---|---|
| **Markdown or MDX in the repository** | The content itself. | It is already there. | This is the default solution above. WE5 passes, and nothing has to be declared. |
| **Contentful** | A declared source. | A pull through its delivery API, committed as content files. A webhook on publication can start the pull. | It has a hosted interface for editing, and the content model is defined in that system. The schema against which the build validates is therefore the repository's own restatement of the model. |
| **Sanity** | A declared source. | A pull through its query API, committed as content files. A webhook on publication can start the pull. | The content schema is code in the repository. This makes the difference between the system's model and the repository's declaration smaller. |
| **Payload** | A declared source. | A pull through its API, committed as content files. | It can be self-hosted, and the content schema is code in a repository. This list includes it only as a source for the build. As a server that renders pages when a request arrives, it would publish content without a build, which WE4 refuses. |
| **Notion, as a build source** | A declared source. | A pull through its API, committed as content files. | The schema of a database exists only in the tool's interface, and not in code. The pull therefore validates the content against a declaration in the repository. If somebody renames a property in the tool, the build fails, and the page does not silently show a blank. It suits text that people already write there. It is not suitable as the authoritative schema for any content. |

### Form and Lead Processors, Against WE6

*Lead capture* is the collection of a message or a meeting request from a
possible customer.

| Option | The connection it serves | Where its address is stated | Notes against 091 |
|---|---|---|---|
| **A booking tool** (a hosted scheduling page, linked or embedded) | Lead capture, where the lead is a meeting. | `surface_settings` in the bootstrap document, for each environment, so that development never books a real meeting. | The front door links to the tool or embeds its widget. The tool holds what the visitor submits, and the front door stores nothing. An embedded widget is a third-party script on the page. The repository accepts this knowingly and states it in its Conventions. |
| **A form service** (a hosted endpoint to which the form posts) | Lead capture, where the lead is a message. | `surface_settings`, for each environment. | It is the declared external processor of WE6. The service is responsible for spam control and delivery, and the front door keeps no copy. The submissions belong to somebody's inventory of personal data under 082. The receiving surface answers whose inventory it is. The declaration names the receiver, so that the question can be answered. |
| **The internal surface's public intake endpoint** | Lead capture that is delivered into the internal surface's own systems. | `surface_settings`, for each environment. | It is the declared public intake endpoint of WE6. It is unauthenticated, it is rate limited under 085 SB5, and its input is validated against a schema under SB6. It is not the product's API. The endpoint is a route on a process of the internal surface, and the rules for such a process govern it. The front door only posts to it. |

## Solutions That 091 Refuses, and the Rule That Refuses Each

| Solution | Refused by |
|---|---|
| An object store alone as the whole origin. The build output is copied into it, and the deployment writes nothing. | **WE3**. It has no document for each environment, so the environment enters the build. **090 WC2** and 085 SB4 also refuse it. |
| A static host's own build for each environment, which produces a different artifact for preview and for production | **WE3**, for the same reason: the environment entered at the build. Every host in the table accepts a prebuilt directory, and this list includes only that way of using it. |
| An API origin, a login path or a session on the front door | **WE3**. A front door that has any of them is a product surface without the product's controls (WE1). |
| Content that the page fetches from a content system when it loads, or that the build fetches from it | **WE4**. A pull puts the content into the repository. A fetch when the page loads or during the build does not. |
| A content system's own hosted preview or live rendering, when it serves the public | **WE4**. The content is live with no build and no record. |
| Prices that are typed into content files | **WE4**, in its clause on the product catalog. The page renders the offer and does not define it. |
| A sign-up form on the front door, or any form there that collects personal data for the product | **WE3** and **WE6**. Lead capture is the only form that is admitted. It posts to a declared processor or intake endpoint, never to the product. |
| A long-lived deploy token in the pipeline, where the host accepts federation | **WE7**, with **032 SE9**. |
| A campaign page under the product's zone | **WE8**. |

## Choosing, in Order

1. **Can the origin render the document for each environment, when the build
   does not know the environment?** If it cannot, stop, because WE3 refuses it.
   If it can, record which of the three arrangements it uses. The pipeline must
   implement that arrangement and not another.
2. **Does the host build the site, or accept a prebuilt directory?** Only a
   prebuilt directory keeps the artifact identical. Every host in the table can
   accept one. Check that the pipeline uses this feature.
3. **Does the generator keep content out of components by default?** A content
   layer decides this. With one, the repository follows WE4 by its structure.
   Without one, the reviewers have to enforce WE4 as a discipline.
4. **Is somebody available to operate a content system?** If nobody is, use the
   default solution. If somebody is, choose the row whose pull the repository
   can declare and commit as a change.
5. **Where does the one form post, and is the address in `surface_settings`**?
   An address that is compiled into the page breaks WE3 on a small scale.
6. **Does a clean checkout build and pass its gates with nothing else?** This
   is WE5's test. Run it once before the first deployment. After that, it costs
   little to repeat.
