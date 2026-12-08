# EventNest: A Campus Event Finder

This repository contains the submission snapshot of EventNest for COMP3421. The original development history is retained separately. [Release provenance](docs/release-provenance.md)

EventNest is a full-stack campus event discovery and management web application developed for **COMP3421 Web Application Design and Development** at The Hong Kong Polytechnic University.

Visitors can browse campus events, search by keyword, filter by category or status, and read event details and participation instructions. Registered users can save events with private notes, manage events they create, publish event updates, and manage their profiles. The frontend and REST API are hosted by the same Express application; data is stored in SQLite.

## Main features

| Area | What the application supports |
| --- | --- |
| Event discovery | Public event listings and details, keyword search, category/status filters, pagination, dynamic `Upcoming` / `Ongoing` / `Ended` status and bookmark counts |
| Authentication | Registration, login, logout, SQLite-backed sessions and server-side authorization |
| Event CRUD | Publish, view, edit and delete events owned by the logged-in user |
| Event covers | Upload, replace or remove one optional cover per event, or use an HTTPS image URL |
| EventUpdate CRUD | Publish, read, edit and delete announcements for events owned by the creator |
| Bookmark CRUD | Save events, view My Bookmarks, edit a **private note**, and remove bookmarks |
| User CRUD | Register, view/edit own profile (username), and delete own account with password confirmation |
| Usability | Responsive pages, form validation, error handling and persistence across process restarts |

Participation methods include external registration links, walk-in attendance, first-come-first-served participation and email contact. EventNest **does not** implement an internal event-registration or payment system.

### Core data model

The four domain entities are **User**, **Event**, **Bookmark**, and **EventUpdate**. A User creates Events; a User can bookmark multiple Events, with one optional private note per bookmark; an Event has multiple EventUpdates. The schema enforces relationships and cascading deletion in SQLite. See [`database/schema.sql`](database/schema.sql) and [`docs/api-contract.md`](docs/api-contract.md).

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | Vanilla HTML, CSS and JavaScript (`fetch`, DOM APIs, ES modules) |
| Backend | Node.js **24.x**, Express **5.x**, REST APIs |
| Database | SQLite (`node:sqlite`); migration scripts and seeded fictional data |
| Authentication | `express-session`, SQLite-backed session store, `bcryptjs` password hashes |
| Deployment | Railway service with a persistent SQLite volume |
| Automated tests | Node.js built-in `node:test` runner (`npm test`) |

## Project structure

```text
client/           HTML pages, CSS, JavaScript and static assets
server/           Express app, API routes, authentication and database access
database/         Versioned SQLite schema and session migration
scripts/          Local database initialization and optional demo seeding
tests/            Automated database, API, authentication and CRUD tests
docs/             API contract, design notes and recorded test evidence
README.md         Setup, usage, testing and deployment guide
ai-use.md         AI assistance and human-review disclosure
```

There are eight primary page views: Explore, Event Details, Register, Login, My Bookmarks, My Events, Create/Edit Event, and Profile. Event announcement management is integrated into Event Details for the event owner.

## Requirements and local setup

Install **Node.js 24.x** and npm. The supported Node version is also recorded in [`.nvmrc`](.nvmrc). If you use nvm:

```sh
nvm install
nvm use
```

Clone the repository and run these commands from the project root.

```sh
git clone https://github.com/LaurieYYYY/EventNest-Release.git
cd EventNest-Release
npm ci
npm run db:init
npm run db:seed
npm start
```

Open **http://localhost:3000** to explore EventNest and **http://localhost:3000/health** to check database readiness.

- `npm ci` installs the pinned dependencies from `package-lock.json`.
- `npm run db:init` creates or migrates the SQLite database; the server also applies migrations at startup.
- `npm run db:seed` adds **optional fictional demo records** to a local database. Running it again does not overwrite edited records.
- `npm start` launches the Express app serving both static pages and API routes.

The app retains data when it restarts with the same SQLite file. To change settings, set these environment variables or copy [`.env.example`](.env.example) to a local `.env` file. To reuse signed-in sessions after restart, set a stable `SESSION_SECRET`.

| Variable | Local behavior |
| --- | --- |
| `PORT` | Defaults to `3000`. |
| `DB_PATH` | Defaults to `./data/eventnest.db`. Use a separate file for disposable test data. |
| `UPLOAD_DIR` | Defaults to `uploads` beside `DB_PATH` (`./data/uploads` by default). The app creates it on first upload. Use a dedicated writable directory outside `client/`. |
| `NODE_ENV` | Local setup uses `development`. `production` requires an HTTPS origin and a session secret. |
| `APP_ORIGIN` | Defaults to `http://localhost:<PORT>` in development. Match the browser's origin for write requests. |
| `SESSION_SECRET` | Set a stable secret of at least 32 UTF-8 bytes to retain sessions across restarts. Development generates a temporary secret when this setting is omitted. |

If port 3000 is occupied, set the following values and open `http://localhost:3001`.

```dotenv
PORT=3001
APP_ORIGIN=http://localhost:3001
DB_PATH=./data/eventnest.db
```

Generate a stable secret with the following command if you need logins to survive a process restart.

```sh
openssl rand -hex 32
```

Save the generated value as `SESSION_SECRET` in `.env` on your machine.

## Demo accounts — **local database only**

`npm run db:seed` provides fictional sample users, four events, one announcement, and one bookmark. Event times are relative to the **first** seed operation so they demonstrate event statuses. These credentials are intended exclusively for local development and assessment in a **non-public local environment**.

| Role | Email | Demo password |
| --- | --- | --- |
| Organizer | `organizer@eventnest.example` | `DemoOrganizer24!` |
| Attendee | `attendee@eventnest.example` | `DemoAttendee24!` |

For a public deployment, let the app initialize an empty schema and register fresh demo accounts with separate, unpublished passwords and fictional data. The fixed credentials in this README are for the local demo database.

To generate fresh sample event dates locally, point `DB_PATH` to a new local database file and run `npm run db:seed` there.

## Using the application

1. **Visitor:** Use Explore to search/filter events, open Event Details and read public announcements and participation instructions.
2. **Register / Sign in:** Create an account or log in. Protected pages redirect unsigned visitors to Login.
3. **Manage events:** In My Events, create an event. Edit or delete only events you own. Event times are entered in the browser's local time zone.
4. **Event updates:** On an event you created, publish, edit and delete announcements. Other users can read but cannot modify them.
5. **Bookmarks:** Save an event from Explore or Event Details. Use My Bookmarks to add/edit a private note of up to 500 characters or remove the saved event.
6. **Profile:** View your email and join date, update your username, or delete your account by confirming your password. Deletion revokes all of your sessions and removes your bookmarks and owned events, including the updates and bookmarks attached to those events.

### Event covers

In Create/Edit Event, choose **Upload image**, enter an **HTTPS image URL**, or leave the cover empty. On edit, **Keep current cover** is the default when a cover exists. Choose **Remove cover** and save to clear it. If the event saves and the upload fails, the form links to the saved event and lets you retry without creating a duplicate.

Uploads accept still JPEG, PNG and WebP files up to 2 MiB and 16 megapixels. The server uses Multer for the single-file request and Sharp to decode and convert it into a metadata-free WebP up to 1600 × 1600 and 1 MiB. Covers appear on Explore and Event Details. Unavailable images show the placeholder. External images load directly in the visitor's browser.

SQLite stores the uploaded cover's public path. Keep the database and upload directory together when backing up or moving a local instance. Replacing or removing a cover, deleting an event, and deleting its owner all trigger file cleanup after the database write.

## Testing

Run the automated suite with:

```sh
npm test
```

The local suite passed **25 of 25** tests with Node.js 24.18.0 and isolated SQLite databases. Browser checks covered the four CRUD flows, account isolation, restart persistence and responsive layouts. Use separate browser contexts for the two demo accounts and a disposable account to check deletion. [Test results](docs/final-testing-summary.md) · [Reproducible browser cases](docs/test-results.md)

Quick smoke checks after starting the server include the following commands.

```sh
curl -i http://localhost:3000/health
curl -i 'http://localhost:3000/api/events?category=Academic'
curl -i http://localhost:3000/api/events/1
curl -i http://localhost:3000/api/auth/me
```

A healthy server responds to `/health` with HTTP 200 and `{ "status": "ok" }`. The guest session check returns `{ "user": null }`. A missing event returns a JSON 404.

## Known limitations

- Participation ends at the displayed external link, walk-in instructions, capacity information or organizer email. The app manages event discovery and bookmarks. Registration and payment take place outside EventNest.
- The seeded `.example` URLs and email addresses illustrate participation options and are placeholders.
- Case-insensitive keyword matching covers ASCII letters.

## Railway deployment

One Express service serves the pages and API from the same HTTPS origin. A persistent volume stores the SQLite database, sessions and uploaded covers. [Public Railway deployment](https://eventnest-production-5a2edb5e.up.railway.app/) · [Deployment verification](docs/final-testing-summary.md#en09-cloud-deployment-acceptance)

1. Connect the GitHub repository to a Railway service. Select **Node.js 24.x** and use `npm start` as the start command.
2. Attach a persistent volume at **`/data`**. Set `DB_PATH=/data/eventnest.db`; do not put the production DB in the service's ephemeral filesystem.
3. Configure production environment variables in Railway (never commit their values):

   | Variable | Production value |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `DB_PATH` | `/data/eventnest.db` |
   | `UPLOAD_DIR` | `/data/uploads` on the same volume |
   | `APP_ORIGIN` | The **exact** public HTTPS origin, e.g. `https://<your-domain>` (no trailing path) |
   | `SESSION_SECRET` | Random secret at least 32 UTF-8 bytes; keep stable across restarts |
   | `PORT` | Use the port supplied by Railway; the app listens on `0.0.0.0` |

4. Set the health check path to `/health`. The server applies migrations on startup.

## Contributors and AI use

| Team member | Responsibility | Relevant project files |
| --- | --- | --- |
| Rong Yi | Frontend Lead, 50%. Covers Explore and Event Details, account and event forms, bookmark and profile interactions, responsive layouts and UI feedback. | [Frontend pages, styles and browser modules](client/) · [Design system](docs/EventNest_Design_System.md) |
| YUAN Ruoyun | Backend Lead, 50%. Covers the SQLite schema and seed, Express APIs, validation, sessions, ownership checks and persistent storage. | [Server and routes](server/) · [Schema](database/) · [Seed and initialization](scripts/) · [API contract](docs/api-contract.md) |
| Both members | Joint integration, testing, documentation and presentation. | [Automated suite](tests/) · [Testing summary](docs/final-testing-summary.md) |

The project follows the AI-assisted coding route. [AI use disclosure](ai-use.md)

## UI and assets

The interface follows the EventNest design system. The app bundles Inter v4.1 under the SIL Open Font License. [Design system](docs/EventNest_Design_System.md) · [Inter v4.1](https://github.com/rsms/inter/tree/v4.1) · [Bundled font license](client/assets/fonts/OFL-Inter.txt)

Direct runtime dependencies are Express, express-session and Multer under MIT, bcrypt.js under BSD-3-Clause, and Sharp under Apache-2.0. The lockfile records the installed versions. [Dependency manifest](package.json) · [Lockfile](package-lock.json)

The standard local seed supplies events without cover photos. The Railway showcase data references external images from Unsplash. [Third-party assets and licence audit](docs/third-party-assets.md) · [Unsplash license](https://unsplash.com/license)
