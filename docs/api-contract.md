# EventNest API Contract v1

This contract describes the REST endpoints, request and response formats, and access rules for EventNest. See the [README](../README.md) for features and setup.

## General conventions

- The same Express service hosts the frontend and API. The client uses relative URLs. API routes use the `/api` prefix, and the health endpoint is `/health`.
- Requests and responses use JSON by default. Cover upload and media responses are described below. The tables show the success response wrappers. A `204` response has no body. Responses include the listed fields, and only explicitly nullable fields may be `null`. Clients ignore fields they do not use.
- Resource IDs are positive JavaScript safe integers. Route parameters must be positive decimal integers. Input timestamps must be ISO 8601 with a time zone. Storage and responses normalize them to UTC `YYYY-MM-DDTHH:mm:ss.sssZ`. The server obtains the user's identity from the session.
- Write requests accept only the fields listed for the endpoint. Use `null` to clear explicitly nullable fields. A PATCH retains omitted fields. The server supplies IDs, ownership, timestamps and derived fields.
- Responses involving sessions, private data or data that varies by signed-in user use `Cache-Control: no-store`.

| Status | Error `code` | Condition |
| --- | --- | --- |
| 400 | `BAD_REQUEST` | Invalid JSON, request shape, route ID or query parameters |
| 401 | `AUTH_REQUIRED` / `INVALID_CREDENTIALS` | Unauthenticated or expired session / incorrect credentials |
| 403 | `FORBIDDEN` / `INVALID_ORIGIN` | No permission to write a public resource / failed write-request origin check |
| 404 | `NOT_FOUND` | Resource or route missing, including a bookmark absent from the current user's collection |
| 409 | `CONFLICT` | Duplicate username, email or bookmark |
| 413 | `PAYLOAD_TOO_LARGE` | Cover exceeds 2 MiB or multipart request exceeds its size limit |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Cover upload is not multipart or the file format is unsupported |
| 422 | `VALIDATION_ERROR` | Missing required field or invalid field value |
| 500 | `INTERNAL_ERROR` | Unexpected server error |
| 503 | `SERVICE_UNAVAILABLE` | Failed health check or concurrent cover upload limit reached |

```json
{"error":{"code":"VALIDATION_ERROR","message":"Please check the form.","fields":{"end_at":"End time must be later than start time."}}}
```

The optional `fields` object maps field names to displayable messages. Error messages may change. Clients branch only on the status and `code`. Responses omit exception stacks and database paths.

## Health check

Public `GET /health` runs a query on the application's SQLite connection. After successful migrations and a successful query, it returns `200 {"status":"ok"}`. If the query fails while the app is running, it returns `503 {"error":{"code":"SERVICE_UNAVAILABLE","message":"Service unavailable."}}`. If a migration fails at startup, the process exits with a nonzero status. Health responses are uncached.

## Users and sessions

`User` contains `user_id`, `username`, `email`, `created_at` and `updated_at`. Only the account owner receives this object. Serialization omits `password_hash`.

| Method and path | Access | Request JSON | Success |
| --- | --- | --- | --- |
| `POST /api/auth/register` | Public | `{username,email,password}` | 201 `{user}`, starts a session |
| `POST /api/auth/login` | Public | `{email,password}` | 200 `{user}`, starts a session |
| `POST /api/auth/logout` | Signed-in user | None | 204, destroys the current session |
| `GET /api/auth/me` | Public | None | 200 `{user}` or `{"user":null}` for a guest |
| `GET /api/users/me` | Signed-in user | None | 200 `{user}` |
| `PATCH /api/users/me` | Signed-in user | `{username}` | 200 `{user}` |
| `DELETE /api/users/me` | Signed-in user | `{password}` | 204, verifies the password, deletes the account and related data, and invalidates its old sessions |

A username must be unique and 3–30 characters after trimming. The server trims and lowercases email addresses and validates their format. Passwords must be at least 8 Unicode characters and at most 72 UTF-8 bytes. The server preserves password whitespace and hashes passwords with bcrypt. Failed logins return `401 INVALID_CREDENTIALS`. Email is read-only in Profile. Before account deletion, the UI explains the cascade, asks for confirmation and requires the password again.

Sessions live in SQLite, and successful login rotates the session ID. Production cookies use `HttpOnly`, `SameSite=Lax` and `Secure`, with reverse proxy trust configured for HTTPS. The server checks that the `Origin` of every write request equals the configured `APP_ORIGIN`, including registration, login and requests with no body. A missing, mismatched or invalid origin returns `403 INVALID_ORIGIN`. Pages and the API use the same origin.

## Events

`EventSummary` contains `event_id`, `creator_id`, `title`, `category`, `location`, `organizer_name`, `start_at`, `end_at`, `cover_image_url`, `status`, `bookmark_count` and `is_bookmarked`. The full `Event` also contains `description`, `join_method`, `join_url`, `join_email`, `capacity`, `join_notes`, `created_at` and `updated_at`.

| Method and path | Access | Query or request JSON | Success |
| --- | --- | --- | --- |
| `GET /api/events` | Public | Optional `q`, `category`, `status`, `page` | 200 `{events: EventSummary[],page,page_size,total}` |
| `GET /api/events/:eventId` | Public | None | 200 `{event: Event}` |
| `GET /api/my/events` | Signed-in user | None | 200 `{events: EventSummary[]}`, limited to events the user created |
| `POST /api/events` | Signed-in user | Fields listed below | 201 `{event: Event}` |
| `PATCH /api/events/:eventId` | Event creator | Nonempty subset of the fields listed below | 200 `{event: Event}` |
| `DELETE /api/events/:eventId` | Event creator | None | 204, cascades to bookmarks and announcements |

| Field | Creation rules |
| --- | --- |
| `title`, `location`, `organizer_name` | Required strings, 1–120 characters after trimming |
| `description` | Required string, 1–5000 characters |
| `category` | Required, one of `Academic`, `Career`, `Workshop`, `Club`, `Sports`, `Other` |
| `start_at`, `end_at` | Required, end must be later than start |
| `join_method` | Required, one of `external_link`, `walk_in`, `first_come_first_served`, `email` |
| `join_url`, `join_email` | Nullable. An HTTPS URL is required for `external_link`, and a valid address is required for `email`. Inapplicable fields are normalized to `null`. |
| `capacity` | Nullable. When provided, it must be a positive safe integer. Applies only to `first_come_first_served`. |
| `join_notes` | Nullable string, up to 500 characters |
| `cover_image_url` | JSON writes accept a valid HTTPS URL or `null`. Responses can also contain a path of the form `/media/<filename>.webp` generated by the cover upload endpoint. PATCH preserves the current value if omitted. |

```json
{"title":"Campus Data Science Talk","category":"Academic","description":"A practical introduction to machine learning.","location":"Campus Hall","organizer_name":"Demo Society","start_at":"2026-12-05T06:00:00.000Z","end_at":"2026-12-05T08:00:00.000Z","join_method":"walk_in"}
```

PATCH merges the request with the existing record and validates the result. Changing the participation method clears fields that no longer apply. `status` is `Upcoming` (now < start), `Ongoing` (start ≤ now < end) or `Ended` (now ≥ end). `bookmark_count` totals bookmarks across users. `is_bookmarked` reflects the current user's bookmark and is `false` for guests.

`q` is a literal substring search across title, description, location and organizer, with case-insensitive matching for ASCII letters. It accepts up to 100 characters after trimming. An empty keyword is treated as omitted. When supplied, category and status must match the listed values. Each query parameter may appear once. Pages start at 1 and contain up to 12 events. `total` counts all matching events. A page beyond the end returns an empty list. Events that have yet to end are ordered by start time ascending, followed by ended events ordered by end time descending. Event ID ascending breaks ties. The list uses one current time per request to compute status.

### Event covers

| Method and path | Access | Request | Success |
| --- | --- | --- | --- |
| `POST /api/events/:eventId/cover` | Event creator | `multipart/form-data` with exactly one file named `cover` | 200 `{event: Event}` after uploading or replacing the cover |
| `DELETE /api/events/:eventId/cover` | Event creator | None | 200 `{event: Event}` with `cover_image_url` set to `null`. Returns the current event if it already has no cover. |
| `GET /media/:name` | Public | Filename of 32 lowercase hexadecimal characters followed by `.webp` | 200 `image/webp` with `X-Content-Type-Options: nosniff`. Returns 404 if the file is missing or no event references it. |

Write endpoints use the same session and `Origin` checks. Uploads accept still JPEG, PNG or WebP files up to 2 MiB and 16 megapixels. Decoding failure, animation, excess pixels or converted output larger than 1 MiB returns 422. The server generates the WebP path. JSON requests cannot reference `/media/`, and the browser loads external HTTPS images directly. When a cover is replaced or cleared, or an event is deleted directly or through account deletion, the server cleans up the old file after a successful database write. Storage errors return 500.

## Bookmarks and private notes

`Bookmark` contains `event_id`, `note` and `saved_at`. Users can read and modify only their own bookmarks. Public event and announcement responses omit notes.

| Method and path | Access | Request JSON | Success |
| --- | --- | --- | --- |
| `GET /api/bookmarks` | Signed-in user | None | 200 `{bookmarks}`, with the bookmark fields and a nested `event: EventSummary` on each item |
| `POST /api/events/:eventId/bookmark` | Signed-in user | `{note?}` or no body | 201 `{bookmark: Bookmark}` |
| `PATCH /api/bookmarks/:eventId` | Signed-in user | `{note}` | 200 `{bookmark: Bookmark}` |
| `DELETE /api/events/:eventId/bookmark` | Signed-in user | None | 204 |

Notes may contain up to 500 characters. An omitted note on creation defaults to `""`. Send `""` to clear a note. The API rejects `null`. Editing a note preserves `saved_at` and the total bookmark count. The list sorts by `saved_at` descending and then `event_id` ascending. Creating a duplicate bookmark returns 409.

## Announcements

`EventUpdate` contains `update_id`, `event_id`, `author_id`, `title`, `content`, `created_at` and `updated_at`. On creation, title must be 1–120 characters and content must be 1–5000 characters after trimming. PATCH requires at least one of the two fields.

| Method and path | Access | Request JSON | Success |
| --- | --- | --- | --- |
| `GET /api/events/:eventId/updates` | Public | None | 200 `{updates: EventUpdate[]}` |
| `POST /api/events/:eventId/updates` | Event creator | `{title,content}` | 201 `{update: EventUpdate}` |
| `PATCH /api/updates/:updateId` | Parent event creator | `{title?,content?}` | 200 `{update: EventUpdate}` |
| `DELETE /api/updates/:updateId` | Parent event creator | None | 204 |

Announcements sort by `created_at` descending and then `update_id` descending. An existing event with no announcements returns an empty list. A missing event returns 404. The server obtains `author_id` from the session on creation and checks ownership against the announcement's parent event.
