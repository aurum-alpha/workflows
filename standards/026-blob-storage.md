# Blob Storage: The S3 Profile, What a Stored Object Is, and How It Is Served Through the Service

## Why This Exists

Most products need to store files eventually, and the need arrives one feature
at a time. The quickest solutions store the file in a database table or on a
server's disk. Others record a file's URL in the database, or trust the file
type that the client declares. Each of these works for one feature and fails as
a general design.

A *blob* is a stored file: a sequence of bytes that the storage system does not
interpret. No existing standard covers the relationship between a blob and the
application's data, so this document defines it. It adopts the S3 API as the
storage protocol. It then specifies who owns a bucket, how a blob is named and
referenced, and which component performs every read, write and delete.

## The Rules

### BS1. The S3 API Is the Storage Protocol, Behind a Boundary Module

Kind: **convention**

**Every object that a service stores is stored through the S3 API**, under this
profile. The S3 API is a de facto standard. It has many independent server
implementations and a client library for each language. It already defines what
this document would otherwise have to invent:

- An object consists of a key, bytes and a content type.
- A read can be streamed, and it can request a range of bytes.
- A large object can be uploaded in parts (multipart upload).
- The store verifies a checksum when it writes an object.
- The store can encrypt every object by default.
- Lifecycle rules can delete or expire objects automatically.

Two alternatives were considered. A filesystem abstraction has no verified
checksum and no lifecycle rules. The object model of a vendor's software
development kit (SDK) has the framework problem that
[`000-platform.md`](000-platform.md) PC1 describes.

A statement that a repository "uses S3" is not sufficient, because each
repository could then use the API in a different way. This profile therefore
fixes what the API leaves open:

| Choice the API leaves open | What this profile requires |
|---|---|
| Signing | Signature Version 4, in request headers, by the service's own processes. A *presigned URL* contains its signature in the query string, so anyone who has the URL can use it. **No query-string signature (a presigned URL) is ever produced**, for any operation, for any lifetime. |
| Addressing | The endpoint, region, bucket and addressing style are configuration under [`030-service.md`](030-service.md) SC3 (`BLOB_ENDPOINT`, `BLOB_REGION`, `BLOB_BUCKET`). They appear in no code, no row and no response. |
| Operations used | `PutObject`, `HeadObject`, `GetObject` (with ranges), `DeleteObject`, the multipart operations, and `ListObjectsV2` for the purge job alone. |
| Checksums | SHA-256. The client declares the checksum with the upload. The server sends it on the `PutObject` as `x-amz-checksum-sha256`, so the store refuses a write that does not match. The server also computes it again over the stream (BS6). |
| Consistency | The backing service is required to give strong read-after-write consistency for a `HeadObject` that follows a `PutObject`, because BS6's verification depends on it. |
| Bucket configuration | The platform sets default encryption (BS9), lifecycle rules (BS8) and the public-access block (BS2) on the bucket. The application never sets them in a request. |
| Not used | Presigned URLs, access control lists (ACLs), policies for anonymous reads, static website hosting, object tagging or `x-amz-meta-*` as a source of truth, and any operation that is not listed above. |

**Each service has one boundary module that contains the client library, and a
vendor type never appears in a domain signature**. A *boundary module* is the
only code in the service that uses the S3 client. The domain code asks the
module for one of four operations. It can store a stream, read an object's
metadata, read a stream with an optional range, or delete an object. The module
translates each request into S3 operations.

The module has no operation that returns a URL. Domain code therefore cannot
issue a presigned URL by accident. This is how PC1's rule, *a contract, never a
tool*, applies to storage. To replace the vendor, a team changes the
configuration and one module.

### BS2. One Bucket per Service per Environment, Private, Reachable From the Service Alone

Kind: **requirement**

**A bucket is a backing service** in the sense of [factor
IV](https://12factor.net/backing-services) and
[`000-platform.md`](000-platform.md#terms). It is attached by configuration,
and exactly one service owns it. It is reached with a credential that is
present in the deployed images of no other service. A bucket that two services
write to has the same problem as a database table that two services share
([`025-structured-data.md`](025-structured-data.md) SD13).

When two services need the same bytes, they exchange a message that contains an
object id. The consumer requests the object from the API of the owning service
(BS5).

**Each environment has its own bucket.** Environments differ only in
configuration ([factor X](https://12factor.net/dev-prod-parity)). If staging
and production shared a bucket, a purge in staging could delete a production
object. The configuration value `BLOB_BUCKET` names the bucket. The key (BS3)
never states the environment.

**The images that hold the credential** follow
[`035-workers.md`](035-workers.md) WK8. The server holds it, because it serves
reads and receives uploads. The pool holds it, because it runs the scan, delete
and purge jobs. The migrate image never holds it.

**The store is reachable from the processes of the service and from nothing
else**. The public-access block is on, and no ACL or policy permits an
anonymous read. Website hosting is off, and the endpoint accepts only the
service's credential. A client never receives anything with which it could
connect to the store. Every read and write is a request that the server answers
(BS5, BS6).

A file that a product serves without an authorization check is a release
artifact, and [`010-ci.md`](010-ci.md) governs it. It is not an object under
this standard. Examples are the product's browser bundle and its marketing
images.

### BS3. The Key Is Tenant, Entity and Object Id, and Carries Nothing Else

Kind: **convention**

The grammar of a key is defined in
[`key.schema.json`](../contracts/blob-storage/key.schema.json): `<tenant public
id>/<entity>/<object public id>`.

| Segment | Form | Why |
|---|---|---|
| tenant | The tenant's public id, in any [`020-identifiers.md`](020-identifiers.md) IP2 format | Lifecycle rules and the purge job operate on one tenant at a time. When a tenant leaves, its objects are all under one prefix. The segment and its slash are omitted only where the service has no tenant level in its SD5 declaration. |
| entity | A `snake_case` noun in the form that [`025-structured-data.md`](025-structured-data.md) SD10 requires for table names, for example `invoice_attachments` | One spelling names both the upload policy entry that governs the object (BS6) and the table that owns it. |
| object id | A UUIDv7 as IP2 defines it, generated by the server when the upload begins | The keys of one entity sort by creation time. The purge job can therefore read them in key order and continue after the last key that it read. This is the paging method of SD1, applied to the listing of a bucket. |

**A key contains no filename, no extension, no date path and no personal
data**. Each of these has a specific problem:

- **Filename.** The name that the uploader gave the file is stored as
  `original_filename` on the reference (BS4). The server uses it to build
  `Content-Disposition` when it serves a read (BS5). In a key, a filename would
  put bytes that the user chose into a storage address. A filename is usually
  personal data, and it is often not unique. A file can also be renamed, but a
  key cannot change.
- **Extension.** An extension is a second statement of the content type, and
  nobody has verified it.
- **Date path.** The UUIDv7 already sorts the objects by time, so a date path
  repeats that information.

**The key never appears in an API**. The object id does, and IP3 applies to it.
Only the server can translate one into the other.

### BS4. The Application Stores a Reference, and the Row Is the Source of Truth

Kind: **convention**

**A service records an object as an *object reference*. It stores the reference
in a row of its own database, and that row owns the object**. The schema
[`object-reference.schema.json`](../contracts/blob-storage/object-reference.schema.json)
defines the reference. The schema is closed, which means that it refuses every
field that it does not list. A URL, a bucket name or an endpoint therefore
cannot be added under any name. The reference has these fields:

- `id` is the public id of the object. It is equal to the last segment of the
  key.
- `key` and `tenant_id` identify the location and the tenant. The value of
  `tenant_id` is equal to the first segment of the key, and it is the SD5
  isolation column.
- `content_type` is one verified media type.
- `size_bytes` and `checksum` are the values that the server verified. The
  checksum is `sha256:<hex>`, or the multipart composite `sha256-<n>:<hex>`.
- `original_filename` is metadata for display and the source of
  `Content-Disposition`. It is absent for an object that the service generated.
- `status` is `pending` and then `stored`.
- `scan` is one of `not_required`, `pending`, `clean` and `infected` (BS7).
- `created_at` and `stored_at` are timestamps. The second is present exactly
  when the status is `stored`.

**The reference never contains a URL.** No row, response or log line contains a
URL for an object. Outside the server, an object is identified only by its
object id, which has no meaning without the row. This indirection is the
security property of the design.

**The row is the source of truth.** An object that has no row is an orphan, and
BS8 removes it. A row whose object is absent has one of two causes. The upload
is still in progress, or the row is a defect that the purge job reports. No
code reads the bucket to find out what a tenant has. It reads the table.

The key does not name a bucket, for the same reason. When a database is
restored beside a copied bucket, every reference still resolves, and no row has
to be rewritten. [`028-backup-and-recovery.md`](028-backup-and-recovery.md)
needs this property.

The repository chooses whether the reference is one `objects` table or a set of
columns on the owning row. Two points are not a choice. Deleting the owner
deletes the object (BS8), and the reference is stored in the service's own
database (SD13).

### BS5. Reads Are Served by the Server, by Object Id, After the Authorization Check

Kind: **requirement**

**A client reads an object by its object id, from the endpoint of the entity
that owns it, under [`050-http.md`](050-http.md). The server answers with the
bytes**. On every request, the server performs these steps in this order:

1. The server finds the row for the public id in the service's own database.
   When an id has no row, the answer is `404`.
2. It compares the row's `tenant_id` with the tenant context of the request. It
   refuses the request when the two differ or when the context is missing
   (BS10).
3. It runs `check(subject, permission, scope)` on the owning entity
   ([`070-rbac.md`](070-rbac.md) RB7).
4. It refuses a row that is not `stored`, and a row whose scan is `pending` or
   `infected` (BS7). Each refusal is an HA3 problem response that names the
   cause.
5. Only then does it call `GetObject` with the row's key, and stream the body
   to the response.

**The response contains the bytes. Its status is `200`, or `206` for a
satisfied `Range`**. The response is never a `302` redirect, and it is never a
JSON body that contains a location. It never contains anything that a client
could use to reach the store without the server.

A presigned URL, however short its lifetime, is a bearer credential: anyone who
has it can use it. It can be revoked only by waiting until it expires, and
nobody can detect that it has leaked. It also discloses the hostname of the
store on the internet.

**The server streams the object and does not buffer it.** It sends the object
body from the store to the response as the bytes arrive. A read of one gigabyte
therefore uses one connection of the server, and does not use one gigabyte of
memory. The server passes a `Range` header to `GetObject` and returns the
store's `Content-Range`. A client needs this to resume a download or to move to
another position in a video.

**The server sets the response headers from the row, and never from a value
that the store guessed**. `Content-Type` is the verified type in the row.
`Content-Length` is the size in the row, or the size of the range.

`Content-Disposition` is built as RFC 6266 defines. It is `attachment` by
default. It is `inline` only where the upload policy declares it, for types
that a browser displays without executing them. The `filename` parameter is an
ASCII fallback, in which non-ASCII characters, quotation marks and backslashes
are replaced. The `filename*` parameter has the form that RFC 8187 defines.
Where no filename exists, the server uses the object id.

`Cache-Control` is `private, no-store`. The response was authorized for this
subject at this moment, and a shared cache would serve it to the next subject.
A cache in front of the product's own API belongs to the product and obeys
`no-store`. A cache never sits in front of the bucket.

**The server sees every read**. The check runs at the moment of the read. When
a grant is revoked, the next request is therefore refused, without waiting for
a timer. Because the server issues no URL, no URL can leak, and the request log
contains the object id and the subject.

An ordinary read is not audited ([`080-audit.md`](080-audit.md) AE5). A bulk
export that is delivered as an object is in AE5's list of actions that must be
audited. The key never appears in a log line, an audit event or a response.

**Another service reads an object in the same way**. A consumer that received
an object id in a message (BS2) requests the object from the API of the owning
service. It uses the authentication that this API requires. It never receives a
credential, a key or a URL.

### BS6. Uploads Pass Through the Server, Which Verifies What the Client Declared

Kind: **requirement**

**An upload is one request to the endpoint of the entity that owns the object.
The server itself writes the bytes to the store**. The request contains the
declared `content_type`, `size_bytes`, `checksum` and `original_filename` with
the bytes. A client never writes to the store, for the same reason that it
never reads from the store. The client cannot reach the store at all.

The upload policy is `upload-policy.json` at the service's root
([`000-platform.md`](000-platform.md) PC7), validated against
[`upload-policy.schema.json`](../contracts/blob-storage/upload-policy.schema.json).
It states the tenant scoping and the upload lifetime for the whole service, and
it has one entry for each entity.

1. **Before the first byte of the body**. The server runs the create check
   under 070 and reads the entity's entry in the upload policy. It answers with
   an HA3 problem when the type is not admitted, or when the declared size is
   above `max_size_bytes`. At that point nothing has been written, and no row
   exists.

   The server then generates the object id and commits the `pending` row in a
   transaction of its own. The row therefore exists before any byte reaches the
   store, and it is the source of truth from the first byte.
2. **As the body streams.** The server forwards the bytes to `PutObject` under
   the row's key. Above `multipart_threshold_bytes`, it sends them as parts of
   a multipart upload. At the same time, it computes the SHA-256, counts the
   bytes, and inspects the first bytes to detect the type (*sniffing*). The
   declared checksum is sent as `x-amz-checksum-sha256`, so the store is a
   second verifier.

   When a stream passes `max_size_bytes` or the declared size, the server stops
   it at that point. The server deletes the partial object or the multipart
   upload, and it refuses the request. The body limit of the endpoint is the
   entity's `max_size_bytes`, and not the default of a framework.
3. **At the end of the body.** The size, the checksum and the sniffed type must
   each equal the declared value.

   When they agree, the server sets `stored` and `stored_at`. Where the policy
   requires a scan, it writes `object.stored` to the outbox in the same
   transaction. The response is `201` with the public fields of the reference:
   id, content type, size, filename, status and scan. The response does not
   contain the key.

   When they disagree, the server deletes the object and the pending row. It
   answers `422` with a `type` that names the value that did not match. The
   client uploads again, and that upload is a new object. A request that is
   repeated with the same `Idempotency-Key` ([`050-http.md`](050-http.md) HA6)
   receives the answer of the first request.

**A body that is too large for one request arrives in ranges, at the same
server**. Some clients cannot keep one request open for the whole body. The two
cases are a mobile client and a firmware image of several gigabytes. Such a
client sends the body as ordered ranges to the upload endpoint. The server
appends each range as a multipart part under the same `pending` row. A final
request completes the upload, and step 3 then runs over the whole object.

The row stays `pending` between ranges. If the client never finishes, the purge
job (BS8) removes the row. The parts reach the store only from the server.

**The server sniffs the content, and it never trusts the declared type.** Every
later reader uses the declared type, because it becomes the `Content-Type`. If
a PDF is declared as an image, every viewer receives a false type and acts on
it. HTML that is declared as any other type is script that the product serves
from its own origin.

A text type is admitted only where the bytes decode as text and match no binary
signature. SVG and HTML never pass through an entity whose policy names image
types. When the declared type and the sniffed type disagree, the server refuses
the upload. It never corrects the type silently, because the client did not
intend to send the corrected object.

**The limits are declared for each entity in a file that
[`upload-policy.schema.json`](../contracts/blob-storage/upload-policy.schema.json)
defines**. The file is committed, CI validates it, and the service reads it
when it starts. An entity that is absent from the file accepts no uploads. The
set of types does not admit wildcards, for the reason that
[`070-rbac.md`](070-rbac.md) RB6 gives.

**This design has a deliberate cost.** The server keeps the connection open for
the whole upload. It also transfers each byte twice, once in and once out. In
return, every byte that the product stores has passed through a process that
the product controls. The policy is enforced on the actual bytes, and not on a
promise from the client. When the volume of uploads makes the server the
bottleneck, the product scales the server. The server is stateless, so it
scales by adding replicas ([`030-service.md`](030-service.md)).

### BS7. What One Person Uploads for Another Is Scanned Before It Is Served

Kind: **requirement**

A file that one person uploads can carry malware to the person who downloads
it. **An entity whose audience is `others` declares `scan: true`, and its
objects are served only after the verdict is `clean`**. The policy schema
enforces this, because `others` without `scan` does not validate. The decision
is therefore a fact in the repository, and it does not depend on anybody's
habit.

An entity that only its uploader reads is permitted to decline the scan. For
example, a profile photo that is shown only to its owner cannot carry malware
to anybody else.

**A job and a status perform the scan.** The final transaction of the upload
writes `object.stored` to the outbox (BS6). `object.scan` is a per-event,
idempotent job that the pool runs ([`057-jobs.md`](057-jobs.md) JB2, JB3). It
streams the object to the scanner, and it writes `clean` or `infected` on the
row.

The scanner is a backing service or a library in the pool image, and the
repository chooses which. The scanner does not belong in the server image,
because of its dependencies ([`035-workers.md`](035-workers.md) WK2). An
`infected` verdict deletes the object and keeps the row, so a later read is
refused for that reason.

The uploader is informed through the notifications standard,
[`058-notifications.md`](058-notifications.md). When the scanner is
unavailable, the job fails and is retried under
[`055-messaging.md`](055-messaging.md) AM5. The object's scan stays `pending`.
The verdict is never advisory. A service that serves the file first and
quarantines it later has already served the file.

### BS8. Deleting the Row Deletes the Object, and the Purge Job Catches What Remains

Kind: **requirement**

**Hard delete is the default**, as it is for the row under
[`025-structured-data.md`](025-structured-data.md) SD12. A product states that
it holds no data after the owner of the data asked for its removal. That
statement must be true of the bytes. It is not enough that the statement is
true of the row that referred to them.

**The outbox connects the two deletions.** The transaction that deletes the
owning row writes `object.deleted` with the key to the outbox
([`055-messaging.md`](055-messaging.md) AM4). `object.delete` is a per-event,
idempotent job that the pool runs. A second deletion of the same object has no
effect, which is the exception that JB2 names.

The call to the store is not made inside the transaction, because SD11 forbids
a network call there. Without the outbox, every order of the two steps can
fail:

- **The object is deleted first.** If the commit then fails, a row remains that
  refers to an object that no longer exists.
- **The row is deleted first.** If the process stops before it deletes the
  object, an orphan remains.

The outbox is the one design in which the deletion of the row and the intent to
delete the object cannot be separated.

**Keeping an object after a deletion is the exception that SD12 admits for soft
delete, on the same terms**. The entity's policy entry states `retention` with
a reason and a period. The row then stays in the table. It remains scoped to
its tenant, and it can be erased under the data subject rights standard,
[`082-data-subject-rights.md`](082-data-subject-rights.md). Object lock, which
prevents deletion, is never enabled on the working bucket, because this rule
must be able to run.

**`object.purge` is a periodic job**. It is `single_flight`, `long` and
`idempotent`, and it declares `stale_after` beside its schedule (JB8). The job
discovers what to examine and does not use a prepared list. It reads the bucket
by prefix in key order, and it reads the pending rows by `created_at`. It acts
on four findings:

| Finding | Action |
|---|---|
| A `pending` row is older than `upload_ttl` | The client never finished the upload, or a server stopped during the stream. Delete the object, or abort the multipart upload, if one exists. Then delete the row. |
| An object has a well-formed key and no row | Delete the object and count it. A write reached the store although its row transaction never committed. This is a defect in the order of the writer's steps (BS6 step 1). |
| A row has a key prefix that is not its `tenant_id` | Report the row and change nothing. This is a defect in the writer, and a job cannot guess the correct value. |
| An incomplete multipart upload has no row | `ListObjectsV2` does not show such an upload, so the job cannot find it. A lifecycle rule on the bucket aborts it after one day. This is the one cleanup that the job cannot do. |

### BS9. Encryption at Rest Is On, and Versioning Follows the Store's Role

Kind: **requirement**

**Every bucket has default encryption enabled**, with keys that the platform
manages. The application therefore sets no encryption header, and it cannot
exempt an object. **Every connection to the endpoint uses TLS**, as SD9
requires for the database.

**Versioning follows the role of the store under
[`028-backup-and-recovery.md`](028-backup-and-recovery.md)**. With versioning,
the store keeps the prior version of an object when it is overwritten or
deleted. A primary store has versioning on, because BR2 uses it as the backup
mechanism. A derived store has versioning off, because a job can rebuild its
objects.

Two consequences apply in both cases:

- **The application reads only the current version.** It never exposes a
  version id.
- **A deletion on a versioned bucket is not complete at once.** A
  `DeleteObject` there leaves a delete marker, and the versions remain behind
  the marker. The hard delete of BS8 is therefore complete only when the
  retention window of the backup standard has passed. BR5 limits that window by
  the erasure horizon.

### BS10. The Key Prefix Is a Convenience; the Row and the Check Are the Boundary

Kind: **requirement**

**The tenant boundary of an object is a behaviour, and it is proven as
[`025-structured-data.md`](025-structured-data.md) SD6 proves it for rows**. A
read that is requested in the context of one tenant is never served for an
object whose row belongs to another tenant. This is true whatever the subject's
grants elsewhere state.

The server reads `tenant_id` from the row and compares it with the context of
the request. It refuses the request when the two differ or when the context is
missing. It does this before it runs the permission check. A flag that marks a
platform operator never bypasses the comparison. Support access uses
impersonation, for which consent is given and time is limited. The
impersonation is recorded as [`080-audit.md`](080-audit.md) AE2 requires.

The key prefix is not that boundary. It lets the lifecycle rules and the purge
job operate on one tenant at a time. It also lets a service remove everything
of a departing tenant under one prefix. A condition on the prefix in the
store's credential is an additional protection, in the way that SD6 admits
row-level security. It is never the contract. A bucket for each tenant is
admitted where a product isolates tenants by one database per tenant, with the
same costs.

The gate tests every combination. It requests the objects of every tenant in
the context of every other tenant, and every request must be refused.

## The Artifacts

As PC3 requires, these files are stored under
[`contracts/blob-storage/`](../contracts/blob-storage/):

- **`key.schema.json`** contains BS3's grammar as `$defs`: the entity segment,
  the object id, the form with a tenant, the form without a tenant, and their
  union.
- **`object-reference.schema.json`** contains BS4's reference. The schema is
  closed. It also contains the conditional rules of the reference and the
  grammars of the media type and the checksum.
- **`upload-policy.schema.json`** contains BS6's declaration for each entity.
  It also contains the tenant scoping, the upload lifetime and the multipart
  threshold for the whole service.
- **`corpus.json`** contains the conformance test cases in five parts: `keys`,
  `policies`, `references`, `uploads` and `reads`. Every read that is served
  expects the bytes in the response. An implementation that answers with a
  redirect therefore fails all of those cases.
