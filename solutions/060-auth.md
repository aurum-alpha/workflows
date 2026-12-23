# Acceptable Solutions: Authentication

This is the acceptable solutions list for
[`standards/060-auth.md`](../standards/060-auth.md). The solutions here were
checked against it on 2026-09-18.

060 specifies the arrangement (AU1, AU7). It leaves two choices to the
platform: the module that the proxy uses, and the identity provider.

## The Default Solution

A repository that has no reason to choose another solution uses this one.

| Choice | The default | Why |
|---|---|---|
| The edge | **nginx**, with **oauth2-proxy** behind `auth_request` | One routing table serves the static files, a client development server and a backend in any language. The relying party has one task behind that table. To add a second backend, a team adds an upstream. It does not write a second implementation of authentication. |
| The token | The provider's RFC 9068 access token, with an audience that is limited to the backend | AU2 admits one form. The proxy obtains the token and forwards it. Nothing at the edge signs anything. |

The *relying party* is the component that relies on the identity provider to
authenticate a person. Here, it is oauth2-proxy. `auth_request` is the nginx
directive that sends a subrequest to another service before nginx forwards the
original request.

This edge is the `oauth2-proxy` row in the table below, in one specific
arrangement. The proxy is behind nginx's `auth_request`, and not in front of
the API. The routing table of nginx remains the only one, and oauth2-proxy
answers the subrequest.

**With this solution, each backend must verify the signature of the token**.
Each backend performs AU2's five checks against the provider's JWKS, which is
its published set of public keys. The checks cover the `typ` header, the
issuer, the audience, the signature and the expiry. A backend that decodes the
token without verifying it is an unauthenticated service.

**The access token reaches the backend in three steps:**

1. nginx asks oauth2-proxy whether a session exists.
2. oauth2-proxy answers `202`. The answer has the session's access token in the
   `X-Auth-Request-Access-Token` response header. The settings
   `pass_access_token` and `set_xauthrequest` together produce that header.
3. The edge reads that header with `auth_request_set` and puts the token in
   `Authorization`. The request that it forwards then has `Authorization:
   Bearer <access token>`.

The backend therefore reads AU2's token from the header that RFC 6750 defines.
It names no other header in its **Conventions**.

**The ID token is never emitted, because `set_authorization_header` is off.**
An ID token tells a client who authenticated. A backend refuses it because of
its `typ` (RFC 9068 section 4).

The *devkit* is the set of configuration templates under `devkit/` in this
repository. Its files `edge.conf` and `oauth2-proxy.cfg` are the only
implementation of this arrangement. If a rendered copy forwards anything else,
the defect is in the devkit, and it is corrected there. A product never works
around it.

**The default solution serves the tenant subdomains of a product, and it does
not implement the handle of 092 TH5**. That *handle* is a random value that can
be used once. It lets a session move from a shared callback host to the
tenant's host. oauth2-proxy cannot redeem such a handle. It therefore cannot
establish a session on a host that the provider's redirect list does not name.

This is sufficient for a product whose tenants are all under its own zone. TH5
admits one redirect URI for each tenant subdomain. The *control plane* is the
part of the application that calls the provider to manage identities. It writes
the URI from the tenant table. The proxy derives the redirect from the host of
the request.

A product that lets a customer use the customer's own domain needs a relying
party that implements the handle. That is a different solution from this one.
It is added to this list when a product needs it.

**In development, the provider has two addresses, and discovery does not work
with two**. The browser reaches the provider at one host. A backend inside the
network reaches the provider's JWKS at another host. This is called a
*split-horizon* configuration. *Discovery* is the mechanism by which a program
reads the provider's settings from one address. It would use one of the two
hosts, and give the backend an issuer string that does not match the token.

For this reason, discovery is off. The issuer string is configured, and it is
compared byte for byte. The JWKS URL is set explicitly. The two hosts belong to
one provider, and only the configuration states that.

## The Proxy's OIDC Module (AU1, AU7 Topology B1)

These modules implement AU1's authentication at the edge, and the repository
writes no code of its own for it.

| Module | Where it runs | Notes against 060 |
|---|---|---|
| `mod_auth_openidc` | Apache httpd | It is the oldest of these modules. It is an OpenID Connect relying party, in the form of an Apache module. |
| `lua-resty-openidc` | OpenResty, or nginx built with the Lua module | **Verify the build first.** The standard open-source nginx does not run it. A platform that uses plain nginx everywhere needs a different row, and not this one. |
| `oauth2-proxy` | Its own process, in front of the API | It is a separate proxy, and not a module. It suits a platform whose edge is neither of the two above. It still follows AU7's topology B1. The OAuth client is at the edge, and the API server cannot be reached from the internet. |
| The OIDC filter that is built into an edge proxy | The service mesh or the ingress | Verify that it holds the tokens. Verify also that it forwards the provider's access token, with an audience that is limited to the backend. AU2 refuses a filter that forwards the ID token to an API. |

## The Identity Provider (AU3, AU4, AU6)

The platform chooses the identity provider. This page therefore contains a list
of points to verify, and it does not rank the providers.

These providers were checked: **Keycloak**, **Auth0**, **Okta**, **Microsoft
Entra ID**, **AWS Cognito**, **Ory Hydra**, **Authentik** and **Zitadel**. Each
is an OIDC provider. OIDC is the interface that 060 requires, and the rules do
not distinguish between these providers.

Verify these points for any of them, in this order:

1. **The type of the subject identifier is `public`, and `sub` is stable.** The
   value `sub` identifies the person in the token. AU3 uses it as the key of
   the application's link. Two behaviours of a provider break the link, and no
   error is reported. One is a configuration that uses pairwise subjects. The
   other is a new `sub` when an account is created again. The application then
   sees the unknown subject of AU6.
2. **Whether `sub` stays the same when the connection changes.** A *connection*
   is a way to sign in, such as a password or a social login. This is the same
   failure with a different cause, and the providers checked here differ in
   this point.
   - In Keycloak, the subject is that of its own user record. When Keycloak
     brokers an upstream provider, which means that it lets a person sign in
     through that provider, the subject does not change.
   - **In Auth0, the subject contains the connection**. Two examples are
     `google-oauth2|1234` and `auth0|5678`. Suppose that a person first signs
     in with a password and later with a social login. That person then has a
     second subject and a second account.
   - Auth0 links accounts only through a deliberate API call, never
     automatically. A product that admits more than one connection for each
     person plans for this before the first duplicate occurs.
3. **Which fields the provider masters, and which fields it lets the
   application write** (AU10). To *master* a field is to be the one system that
   decides its value. A brokered upstream provider masters every field that its
   mapper copies. When a mapper is set to overwrite the fields at every login,
   a value that the application wrote disappears at the next sign-in.
   Keycloak's identity-provider mappers have a sync mode for this, and `force`
   is the mode that overwrites.
4. **The provider enforces uniqueness on the verified email address, and you
   know where to set it.** In Keycloak, it is the realm's duplicate-emails
   setting. Other providers have an equivalent setting under another name, and
   it is frequently *off* by default. AU4 depends on it.
5. **Whether the vendor itself supplies SCIM provisioning, or an extension
   does.** SCIM is a protocol for creating and updating user accounts.
   Providers differ greatly here, and this is the point that people most often
   assume and do not check. It matters only for AU4's provider-is-source mode.
   In that mode, a human resources system or an identity-governance system
   controls the accounts of the workforce, and creates them in the provider.
6. **Whether the provider can issue a JWT access token at all**. AU2 does not
   admit a provider that issues only opaque tokens, which carry no data that a
   backend can read. To read one, the backend must call the provider on every
   request, and AU1 forbids that. This point decides whether a provider can be
   chosen, so check it before the others.
7. **Whether the provider emits RFC 9068 access tokens, and how that is turned
   on**. AU2 fixes the `typ` header to `at+jwt`, and a resource server rejects
   any other value. In Keycloak, this is the client setting *Use 'at+jwt' as
   access token header type*. It is **off by default**, for backward
   compatibility.
8. **Whether the provider restricts the audience, and by which mechanism.** AU2
   requires the backend's resource indicator in `aud`. Either RFC 8707's
   `resource` parameter or an audience mapper of the provider achieves this.
   Keycloak uses an Audience protocol mapper on the client.
9. **Whether `sid` reaches the access token.** `sid` identifies the login
   session. This point matters only when the product lets a person hold more
   than one grant in one tenant. RFC 9068 defines no `sid`. AU8 also admits the
   relying party's own session identifier. A provider that does not send `sid`
   therefore removes one source, and the product can still follow the rule.
10. **Whether the provider supports back-channel logout.** This is a message
    from the provider to the relying party that ends a session. AU5 uses it so
    that revocation does not wait for the session to expire.
    - **The default solution above does not support it**, whatever the provider
      offers. oauth2-proxy has no back-channel logout endpoint to which a
      provider can post.
    - With that solution, AU5's revocation relies on the short lifetime of the
      token. AU5 names that lifetime as the backstop for exactly this case.

## Refused Solutions, and the Rule That Refuses Each

| Solution | Refused by |
|---|---|
| An OIDC library that is linked into the application and performs the authentication | **AU1**. It admits a BFF in application code only where the repository states the reason in **Conventions** and accepts the costs that AU7 describes. |
| A token that the backend decodes and does not verify | **AU2**. It requires a check of the `typ` header, the issuer, the audience, the signature and the expiry. Parsing a token is no check at all. |
| The provider's ID token, forwarded to an API as a bearer token | **AU2** and RFC 9068 section 4. An ID token tells a client who authenticated. It has no audience for the backend, and it is rejected because of its `typ`. |
| A custom identity token that the proxy creates for the internal connection to the backend | **PC2**. RFC 9068 defines the token's shape. RFC 8707 and RFC 9700 restrict the audience. In RFC 8693, the authorization server creates the token. |
| Plain injected headers, with or without network isolation | **AU2**, which admits one form. An unsigned header makes authentication depend on a property of the network that nobody documents. |
| Roles or groups that are read from the provider's token to decide access | **070 RB1**, and the boundary that 060 itself defines. The provider supplies identity, never authorization. |
| The email address, used as the application's key for a person | **AU3**. The link is on `sub`. A change of email address must require no other change. |
