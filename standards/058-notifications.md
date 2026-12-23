# Notifications: The Record, the Pipeline, Consent, and the Provider at the Boundary

## Why This Exists

Most products send messages to people, such as a receipt, a password reset link
or a warning about a sign-in from a new device. The simplest implementation
calls a mail library while it handles the request. The request then waits for
the mail vendor, and a timeout can cause the message to be sent twice. The only
record of what was sent is in the vendor's dashboard.

This standard specifies the record of each notification, the pipeline that
sends it, the consent that it requires, and the interface to the vendor. Each
repository defines only the categories that it sends and the templates that it
renders.

The messages in the pipeline are CloudEvents, as
[`055-messaging.md`](055-messaging.md) AM1 requires. They carry the event that
caused the notification, the request to send it, and the status reports from
the vendor. The jobs follow [`057-jobs.md`](057-jobs.md) and run in the worker
pool of [`035-workers.md`](035-workers.md).

## The Rules

### NF1. A Notification Is a Message to a Person, Through a Channel, About an Event

Kind: **convention**

**The recipient is a person who has an identity record.** The notification
addresses the person by the user's public id. It uses one of five channels, and
its cause is an event as 055 defines it.

A recipient is never an address, a role or a list:

- **An address** is found from the person (NF4).
- **A role** is first converted to the people who hold it. 070 does this before
  the decision about what to send.
- **A list** is a feature of the product, which it builds from people.

A notification is the consequence of a recorded fact. It is never a side effect
of the code that handles a request.

| Channel | The address | Who delivers | Receipts that the provider reports |
|---|---|---|---|
| `email` | A verified email address on the identity record | A provider adapter | Delivered, bounced, complained |
| `sms` | A verified E.164 number | A provider adapter | Delivered, failed |
| `push` | A device token for each device, which the client registers | An adapter: Web Push for browsers, and the vendor's service for native applications | Failed, when the token no longer exists |
| `in_app` | None. The record is the delivery (NF12). | The service | Read, by the recipient |
| `chat` | A webhook destination that the person or the tenant configured | A provider adapter | None. A `2xx` response means that the message was sent. |

Chat is a kind of webhook. It has a configured address, an adapter makes an
HTTP call to it, and no receipt is returned. **Alerts to operators are not
notifications.** An alert about a failing job goes to the people who are on
call, through the alerting of 040.

### NF2. The Pipeline Is Three Jobs and Two Messages, Under 055 and 057

Kind: **convention**

```
domain event (055 AM1)
   ▼
notify.decide          per_event · idempotent · key = event (source, id)
   │  one transaction: one record per recipient per channel (NF3),
   │  one notification.requested per queued record via the outbox (AM4)
   ▼
notify.send.<channel>  per_event · idempotent | at_most_once (JB2)
   │  resolves the address (NF4), checks authorization (NF9), renders
   │  (NF8), calls the adapter (NF11), writes sent + provider message id
   ▼
provider status webhook ──AM8──▶ notification.delivered | bounced |
                                 complained | failed ──▶ the record
```

**`notify.decide`** decides what to send. It reads the category declaration
(NF5) and finds the recipients that the event names. For each recipient and
each declared channel, it applies three checks in this order:

1. **The address**: whether the address can be used (NF4, NF7).
2. **Consent**: whether the recipient permits the message (NF5, NF6). This
   check is not applied to the *security floor*, the category of notices that
   no preference can stop.
3. **Volume and time**: the collapse of repeats, the rate limit and the quiet
   hours (NF10).

The job writes a row for every channel that it considered, and a message for
every row that is queued. It writes all of them in one transaction, whose key
is the event's `(source, id)`. If the event is delivered again, as 055 AM3
allows, no second row is created. For a person whose data was erased, the job
writes nothing (NF7).

**`notify.send.<channel>`** sends the message. Each channel has one such job,
and `data.channel` selects the job. The job reads the record and not the
message, so the payload is transmitted only once. Its duplicate policy follows
057 JB2:

- **`idempotent`** applies when the provider accepts an idempotency key. The
  key is the notification id.
- **`at_most_once`** applies in every other case, such as plain SMTP or a
  gateway that accepts no key. The job then declares `notification.reconcile`,
  which resolves an unknown outcome.
- **`at_least_once`** is permitted only for an optional channel, when the
  product states that a repeated message costs less than a missing one. It is
  never permitted for a transactional notification.

**Status webhooks** are the reports that a provider sends. They enter the
service as 055 AM8 requires, and they become the four events in
[`status-events.json`](../contracts/notifications/status-events.json). In each
event, the adapter is the `source`, the provider's event id is the `id`, and
the notification id is the `subject`. The consumer applies the status
transitions that the file lists. It ignores all others, because providers send
reports more than once and in a different order.

Two periodic jobs under 057 JB8 complete the pipeline:

- **`notification.release`** produces the message for each deferred row whose
  `not_before` time has passed. It checks consent and suppression again first.
  It runs every five minutes as `single_flight`, and its `stale_after` is
  fifteen minutes.
- **`notification.purge`** deletes each row that is older than the retention
  period of its category.

All of these jobs run in the pool image or the jobs image (035 WK1). No server
image holds the credential for the provider (035 WK8).

### NF3. The Record Is the Source of Truth for Whether a Person Was Told, and It Is the Service's

Kind: **convention**

**The notification record is the source of truth for whether a person was
told.** The service owns the record. Its own database contains one row for each
recipient, each channel and each notified event.
[`notification.schema.json`](../contracts/notifications/notification.schema.json)
defines the shape of the row. The row contains this information:

- The recipient's public id, and the identity of the event that caused the
  notification.
- The id and the version of the template, the locale and the time zone.
- The payload, after the authorization check of NF9.
- The status, the adapter, and the provider's message id.
- The instant of each transition, and the trace id of the run.

The row never contains the address (NF4) or the rendered body (NF8). The schema
permits no other properties, so neither one can be stored.

The provider's dashboard cannot replace this record. It is searched by address
and not by person. The vendor decides how long it keeps the data, and the data
is lost when the vendor changes. The dashboard also does not show what was
*not* sent.

In the service's record, a channel that was suppressed has a row with a reason.
The question *why did this person not receive it?* is then answered by a query.
Only a person whose data was erased has no row.

Each status is written by one part of the pipeline:

- **`notify.decide`** writes `queued`, `deferred` (with `not_before`),
  `suppressed` (with a reason) and `collapsed`.
- **`notify.send`** writes `sent` and `unknown`. `unknown` means that an
  `at_most_once` job stopped between the call to the provider and the update of
  the row.
- **The provider's reports** cause `delivered`, `bounced`, `complained` and
  `failed`.

Each category declares its retention period. The default is one year for
transactional and ninety days for optional. `notification.purge` deletes each
row at the end of that period, under
[`025-structured-data.md`](025-structured-data.md) SD12. An erasure deletes the
row before that, under
[`082-data-subject-rights.md`](082-data-subject-rights.md).

**The record is not an audit event.** The event of 080 AE5 records the action.
This row records that the person was told about it.

Every log line that the pipeline writes contains `notification.id`, `.channel`
and `.template` in the context block of 040 OC4. It never contains the body or
the address. The pool exposes three metrics:

- `notification.send.duration`, by channel, provider and outcome.
- `notification.delivery.latency`, from `created_at` to `delivered_at`.
- `notification.outcomes`, by status.

A transactional row causes an alert when it reaches `failed` or `bounced`. It
also causes an alert when it reaches `suppressed` and the recipient has no
channel left.

### NF4. The Recipient Is a Public Id, and the Address Is Resolved at Send Time

Kind: **convention**

**A notification names a person by the user's public id.** `notify.send` finds
the address at the moment of sending. It reads the address for the channel from
the identity record.

The address belongs to the identity record. 060 AU3 uses it there as a matching
key and as an attribute for display.

A copy of the address in the notification row would cause three problems:

- It would be out of date after the next change of address.
- It would add personal data to a table that never needed it.
- It would still exist after an erasure had removed the original.

Sometimes a notification must reach an address other than the current one. The
record then contains the public id of that address. This case is the previous
address when a contact detail changes (NF6).

**An address is verified before optional notifications use it.** The
verification message is itself transactional, and it contains a token that
works once (NF9). Transactional notifications must therefore be able to reach
an address that is not verified. Otherwise no address could ever become
verified. Optional notifications never go to such an address. If nobody has
proved that they own it, it could belong to somebody else.

The channel address on the identity record contains the address id, whether the
address is verified, and whether it is suppressed (NF7). `channelAddress` in
[`preference.schema.json`](../contracts/notifications/preference.schema.json)
defines this shape.

### NF5. Two Classes, Declared Categories, and Consent per Category per Channel

Kind: **requirement**

**Every notification is `transactional` or `optional`.** It belongs to a
category that the repository declares. An optional notification is sent only
when a preference permits it for that category on that channel.

- **Transactional** notifications are the messages without which the product's
  relationship with the person cannot operate. Examples are receipts,
  credential resets, address verification, security notices (NF6) and legal
  notices. The test is whether the person could hold the product responsible
  for not sending the message.
- **Optional** notifications are all the others. *Marketing* is optional by
  definition, and the person must opt in to it.

Without the two classes, a product would have only a flat list of topics. A
preference could then stop the email that resets a password.

**The categories are declared** in `category-declaration.json` at the service's
root ([`000-platform.md`](000-platform.md) PC7). The file is validated against
[`category-declaration.schema.json`](../contracts/notifications/category-declaration.schema.json).
For each category, it states the class, the channels in order, the default
consent for each channel, the collapse window and the retention period.

Two category names are reserved. `security` is reserved for the security floor.
It is required, and it is transactional. `marketing` is optional, and its
default is false on every channel. A category that is not declared is refused,
for the reason that 070 RB1 gives for permissions. Because the set is closed,
the settings screen, the unsubscribe page and `notify.decide` all use the same
categories.

**A preference** is one row for each recipient, category and channel. It
contains `allowed`, and it states how that value was set. When no row exists,
the declared default applies. For an optional category, every preference is
followed.

For a transactional category, a preference only turns a channel on or off. It
is followed only while one channel remains usable. A transactional category is
one from which a person *cannot be unsubscribed*. That is true only if
following every preference cannot make the person unreachable. For the security
floor, no preference is read (NF6).

*Pause everything* is stored as a preference on every optional category. It is
never a separate flag, because such a flag could also stop the security floor.

**Every optional email supports one-click unsubscribe, as [RFC
8058](https://www.rfc-editor.org/rfc/rfc8058) defines it.** The email has two
headers:

- `List-Unsubscribe` from [RFC 2369](https://www.rfc-editor.org/rfc/rfc2369),
  with an HTTPS URI. A `mailto:` URI can accompany it.
- `List-Unsubscribe-Post: List-Unsubscribe=One-Click`.

Large mailbox providers filter the email of bulk senders that offer no
one-click unsubscribe. When complaints pass a threshold, such a provider also
limits the sender's email to all its recipients at once.

The unsubscribe endpoint withdraws consent for that category on that channel.
It does so when it receives a `POST` whose body is
`List-Unsubscribe=One-Click`, without a login and without a confirmation. A
`GET` changes nothing. It returns a page on which the person finishes the
action with a button. This is necessary because mail gateways fetch every link
before the recipient sees the email.

The token in the link identifies one recipient, one category and one channel,
and it gives no other access. It remains valid for as long as the email can
stay in an inbox. Its only effect is to reduce what the product sends.

A transactional email has neither of these two headers. Every notification
email has the header `Auto-Submitted: auto-generated` ([RFC
3834](https://www.rfc-editor.org/rfc/rfc3834)).

### NF6. The Security Floor Notifies Regardless of Preference

Kind: **requirement**

**The account holder is told about some actions, whatever preferences they have
set.** These notices are the *security floor*. An actor can be authorized to
perform an action and still not be the account holder. In that case, telling
the person is the only way to detect the action.

The notices are in the category `security`, and they are transactional. They
are sent on every channel that the declaration lists. Preferences, quiet hours
and rate limits are not consulted. 080 AE5 records the action itself.

Preferences are ignored for a reason. The channel that the person stopped could
be the one that reaches the account holder and not the intruder. Rate limits
are ignored because an attacker can cause enough messages to reach a limit. The
limit would then suppress the security notice.

| Action | Who is told | Also audited under 080 AE5 |
|---|---|---|
| A sign-in from a new device or location | The account holder | `auth.login` |
| A change of a credential: the password, a passkey, a second factor that is enrolled or removed, or recovery codes that are generated again | The account holder | Items 1 and 5 |
| A change of an email address or a phone number | **The previous and the new address** | Item 3 |
| The grant of a privileged role, which is a role that the product declares privileged | The person who receives the role | Item 2 |
| A request to export personal data | The account holder | Item 6 |
| A request to delete the account, and the cancellation of that request | The account holder | Item 4 |

A change of contact details is also sent to the previous address. The person
who can read the new address could be the one who made the change, and not the
account holder. The row for that notice refers to the previous address by its
id (NF4). A hard bounce still stops a channel, and it causes an alert (NF3).

### NF7. Suppression Is a State on the Address, and Erasure Leaves Nothing

Kind: **requirement**

**A hard bounce suppresses the address for every class.** A complaint
suppresses optional notifications to that address. An erasure removes the
person from the pipeline. *Suppression* means that the pipeline stops sending
to an address. It is a state of the channel address on the identity record
(NF4). The `notification.bounced` and `notification.complained` events set it,
and `notify.decide` and `notification.release` read it.

- **A hard bounce** means that the address does not exist. If the product sends
  to it again, the sender's reputation becomes worse, which affects every other
  recipient.
- **A complaint** means that the person asked the product to stop the messages
  that they did not need. The transactional messages of the relationship
  continue.
- **A soft bounce** is a temporary failure. It is retried under 055 AM5, and it
  suppresses nothing.

Suppression ends only when the address is verified again.

An erasure under [`082-data-subject-rights.md`](082-data-subject-rights.md)
deletes the person's records and preferences. The addresses are deleted with
the identity (060 AU4), so `notify.decide` finds no recipient.

No address is kept for the purpose of not writing to it later, because keeping
it means holding personal data. It is also unnecessary, because marketing is
opt-in by default. A person who returns has a new identity, and the consent for
optional notifications starts at the declared defaults.

### NF8. Templates Are Files in the Repository, Rendered at Send Time in the Recipient's Locale and Zone

Kind: **convention**

**A template is a set of files in the repository, versioned with the code.** It
has one file per template id, locale and channel part. A *channel part* is one
part of a channel's message, such as the text part of an email. `notify.send`
renders the template from five values in the record: the template id, the
version, the locale, the zone and the payload.

The rendering is deterministic, which means that the same values always give
the same result. The message that was sent can therefore be reproduced without
storing it. A change to the text is a reviewed commit, and the template in the
release is the one that was tested. The `version` is increased when the meaning
of a template changes.

The repository chooses the format of its templates. Unicode MessageFormat 2
(LDML, part 9) is recommended, and it is not required. The rule applies to the
template, whatever its format. A template makes no network call and fetches no
data. It makes no decision that depends on anything except the payload.

The locale is a [BCP 47](https://www.rfc-editor.org/info/bcp47) tag from the
preference that the recipient has stored. When no template exists for the full
tag, a more general one is used: `de-AT`, then `de`, then the default of the
product. The zone is a name from the [IANA time zone
database](https://www.iana.org/time-zones), and it comes from the same place.
Both belong to the recipient. They are never the server's, and they are never
inferred from an IP address, as 090 WC4 requires.

The renderer is the presentation layer for these channels, because it formats
values for one viewer. It therefore applies two specific rules of WC4. Money is
formatted with the exponent of its currency. An instant is shown in the
recipient's zone, and the zone is named. The record keeps the base
representations, so the rule of 020 is also followed.

| Channel | Limit that the renderer enforces | Why that number |
|---|---|---|
| `email` | The subject has at most 78 characters. The text part and the HTML part are both present. | RFC 5322 recommends this line length. A mail program that shows only plain text uses the text part. |
| `sms` | One segment by default, which is 160 GSM-7 characters or 70 UCS-2 characters. The maximum is three segments. | Every segment is charged for, and the segments are joined again on arrival. After three, their order is no longer reliable. |
| `push` | The title has at most 50 characters, the body 150 characters, and the payload 4 096 bytes. | Web Push and the native services share this maximum for the payload. |
| `in_app` | The title has at most 120 characters, and the body 500 characters. | It is a row in an inbox, and not a page. |
| `chat` | 2 000 characters, or the limit of the adapter. | It is the smallest limit that is common to the services. |

A message that exceeds its limit fails in CI. There, every template is rendered
with a test payload in every supported locale, and a missing locale fails the
build.

An attachment is a reference to an object in the object store, under
[`026-blob-storage.md`](026-blob-storage.md). It is never inline content. The
send job reads the object with the service's credential.

### NF9. Authorization Is Checked at Render Time, and Links Require Authentication

Kind: **requirement**

**A notification contains no data that the recipient could not read at the
moment when it is sent.** `notify.send` checks this before rendering. It runs
`check(recipient, permission, scope)`, the operation of 070, against the
subject of the event. The template declares two kinds of permission. One
controls the whole notification, and the others each control one field.

- When the check on the subject fails, the row becomes `suppressed` with the
  reason `unauthorized`.
- When the check on a field fails, the field is removed.
- When the check on a required field fails, the notification is not sent.

The check runs at the time of sending, because it is normal for a grant to be
revoked after `notify.decide` has run.

A link leads to a route that requires authentication under 060. It contains
only public ids, and it never contains a credential. A token in a link works
once and is valid for a short time. The default is one hour, and the maximum is
one day.

Some links authenticate the person themselves, such as a password reset, a
verification or a magic link. Such a link expires within one hour, and 060
specifies everything else about it. The unsubscribe token is the exception that
NF5 states.

A notification contains no secrets, and nothing more than the recipient already
has. For example, it can show the last four digits of a card, and never the
card number.

### NF10. Repeats Collapse, Optional Is Rate-Limited, and Quiet Hours Are the Recipient's

Kind: **convention**

**A *collapse key* on the event names the thing that the event reports.** The
key combines repeated notifications. Repeats of one key to one recipient on one
channel produce one message, when they occur within the window of the category.
The later rows are `collapsed`. The default window is `PT15M`, which is fifteen
minutes.

**A rate limit applies to optional notifications.** It limits how many one
recipient receives on one channel in a rolling day. The defaults are email 10,
SMS 3, push 20 and chat 20, and `in_app` has no limit. A row that exceeds the
limit is `suppressed` with the reason `rate_limited`. Transactional
notifications are exempt, because the limit exists to stop a product from
sending too many unnecessary messages.

**Quiet hours** are 22:00 to 08:00 by default. They are evaluated in the
recipient's zone, for email, SMS, push and chat. An optional notification
inside them is `deferred`. Its `not_before` is the end of the window in that
zone, and `notification.release` releases it. Two types of notification are
never deferred. An `in_app` notification makes no sound, and a transactional
notification is wanted even at midnight.

A **digest** is one notification that summarises several others. It belongs to
an optional category of its own. A periodic job produces it in the recipient's
zone, as 057 classifies `digest.schedule`. The categories that it summarises
declare only `in_app` for immediate delivery.

### NF11. The Provider Is Behind One Adapter, and a Vendor Swap Is Configuration

Kind: **convention**

**Every provider is an adapter behind one interface for each channel, and
configuration selects it.** Domain code imports no vendor SDK. No server image
holds a credential for a provider.

```
send(record, rendered)     -> { provider_message_id }
                             | PermanentFailure | TransientFailure
verify(raw_body, headers)  -> ProviderEvent { id, kind, provider_message_id,
                                              occurred_at, detail }
   kind: delivered | bounced(hard|soft) | complained | failed
```

`send` passes the notification id as the provider's idempotency key, when the
provider accepts one. `attempts` counts every call, including the retries of
055 AM5. After a `PermanentFailure`, the row ends as `failed`. After a
`TransientFailure`, the call is retried.

`verify` is the first step of 055 AM8. It uses Standard Webhooks when the
provider signs its messages in that way. Otherwise it uses the provider's own
scheme. This code is in the adapter and nowhere else. The server's webhook
endpoint uses it to perform the four steps of AM8.

One environment variable for each channel selects the adapter, under 030 SC3.
To change to another provider when one fails, a repository adds a second
adapter and a routing rule. Only the pool image and the jobs image have the
credential in their configuration (035 WK8).

The email adapter sets the headers of NF5. The platform is responsible for
DKIM, SPF and DMARC, the three methods that authenticate the sender of an
email. The `in_app` channel has no adapter. Push to a browser uses [RFC
8030](https://www.rfc-editor.org/rfc/rfc8030), [RFC
8291](https://www.rfc-editor.org/rfc/rfc8291) and [RFC
8292](https://www.rfc-editor.org/rfc/rfc8292). Push to a native application
uses the vendor's protocol, behind the adapter.

### NF12. The In-App Channel Is the Service's API, With Cursor Paging and SSE

Kind: **convention**

**In-app notifications are the recipient's own `in_app` records, and the
service returns them under [`050-http.md`](050-http.md).** When
`notify.send.in_app` writes the row, it marks it as `delivered`. It also
publishes to the live stream, as a hint that something is new. The API has
three routes:

- `GET /v1/notifications` returns the caller's records, with the newest first.
  It uses an opaque cursor (HA4) and includes an `unread_count`.
- `POST /v1/notifications/{id}/read` sets `read_at`.
- `GET /v1/notifications/stream` is an SSE stream of the caller's new records.
  SSE is chosen over a WebSocket under HA1. The stream is served over HTTP/2 to
  the process, and OpenAPI 3.2 describes it (HA2).

The stream is only a hint, and the list is the authority. A client that
reconnects therefore fetches the list.

The title and the body are rendered for each request, from the stored payload,
in the viewer's locale and zone. This follows 090 WC4, because each response is
for one viewer. The records are rows that belong to a tenant, under 025 SD5 and
SD6. The API returns only the rows of the caller, in the current tenant
context.

## The Artifacts

000 PC3 requires each contract to be stated in files. The files for this
standard are under [`contracts/notifications/`](../contracts/notifications/):

- **`notification.schema.json`** defines the record of NF3. It uses `$ref` to
  refer to the identifiers contract and the observability contract. It also
  contains the conditional rules. A suppressed row states its reason, and a
  deferred row states its `not_before`. A sent row names its provider id, and
  an `in_app` row names no provider. A `security` row never has a reason that
  relates to consent.
- **`preference.schema.json`** defines the consent row of NF5, which refuses
  `security`. It also contains the `channelAddress` definition that NF4 and NF7
  need.
- **`category-declaration.schema.json`** defines the declaration of NF5.
  `security` is required and transactional, and `marketing` is opt-in. It also
  covers the quiet hours and the rate limits.
- **`status-events.json`** defines the five message types of NF2, and the
  transitions between statuses.
- **`corpus.json`** contains the conformance test cases, in four parts:
  - `records`: the shapes that each schema accepts and rejects.
  - `decide`: the rows and the number of messages that `notify.decide`
    produces.
  - `unsubscribe`: sets of headers, checked against the profile of RFC 8058 and
    RFC 3834, and one-click requests.
  - `render_authorization`: the payload that the send job is permitted to
    render.
