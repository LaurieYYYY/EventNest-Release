# EventNest Browser Test Cases and Results

The commit references in this record identify revisions in the original private development repository. [Release provenance](release-provenance.md)

Follow the [local setup](../README.md#requirements-and-local-setup) to seed a disposable database. Use separate browser contexts for an event creator, the Attendee account and a signed-out visitor. Use a disposable account for the profile deletion case. To check restart persistence, set a stable `SESSION_SECRET` and keep the same `DB_PATH` and `UPLOAD_DIR` across restarts.

## Core application

The core browser checks were recorded on 17 November 2026 on `daf4388`, with Node.js 24.18.0, Chrome 157 and desktop Safari 18.6. The automated status-boundary tests ran alongside the browser checks.

| Case | Steps | Recorded outcome |
| --- | --- | --- |
| Discovery | As a visitor, combine a keyword with Academic and Upcoming filters. Open Campus Data Science Talk and read its announcement. Return to Explore and search for a phrase with no match. | The event and announcement loaded. Returning preserved the filters, and a query with no match showed the empty state. Loading and network-error feedback also appeared under simulated failures. |
| Registration and sign-in | Submit invalid registration fields, then register with valid data. Attempt a duplicate registration. Sign out, visit My Events, and try an incorrect password followed by the correct one. | Invalid fields and duplicate registration produced errors. The incorrect password was rejected. Successful sign-in returned to My Events. |
| Event management | Create and edit an event as the creator. Refresh My Events. As the attendee, try the direct edit page and a direct update request. As the creator, cancel deletion and then confirm it. | Edits persisted on refresh. The attendee could not edit and the API returned HTTP 403. Confirmed deletion removed the event, its announcements and related bookmarks. |
| Announcements | As the creator, publish and edit an announcement. Read it as a visitor and as the attendee. Try an attendee update, then delete the announcement as the creator. | Public reads worked. The attendee update returned HTTP 403. The creator could delete the announcement, and the empty state appeared after the last announcement was removed. |
| Bookmarks and private notes | As the attendee, bookmark an event, edit its note and check the public count. View the event and bookmark list as the creator. Cancel removal and then confirm it as the attendee. | The note stayed accessible only to the attendee. Editing it preserved the count. Cancelling preserved the bookmark, and removing it decreased the count. |
| Profile and account deletion | Sign in to the disposable account from two browser contexts. Change the username and refresh. Cancel deletion, try an incorrect password, then confirm with the correct password. Reload both contexts. | The username change persisted. The incorrect password left the account active. Confirmed deletion revoked both sessions and removed related records. Unrelated records remained. |
| Status and input validation | Check the exact start and end boundaries with the automated tests. Try an end time before the start and a non-HTTPS participation link. Enter text containing HTML syntax in a description, announcement and note. | The status changed at the expected boundaries. Invalid time and link submissions were rejected, and HTML-like input displayed as text. |
| Local restart | Save an event, announcement, bookmark note and profile change. Restart Express with the same database and secret, then check the records and sessions. | Records and sessions survived the restart. |
| Responsive layouts and keyboard use | Open all eight views in Chrome at 360, 768 and 1440 px. Use keyboard navigation for filters and delete dialogs. In desktop Safari, check the sign-in return from an event and verify that the event editor loads the saved date. | Layouts fit the tested widths and keyboard focus was visible. Both Safari checks passed. |

## Event covers

Cover management was checked on 4 December 2026 on `62c3f77`, and the cover viewer was checked on 5 December 2026. Chrome checks covered 360 and 1440 px.

| Case | Steps | Recorded outcome |
| --- | --- | --- |
| Upload and display | Upload a cover on an event you own. Open Explore and Event Details as a visitor. Reload both views after restarting the local server. | The thumbnail and full-width cover appeared and the upload survived restart. |
| Edit and remove | Edit event details with **Keep current cover** selected. Replace the file, switch to a valid HTTPS URL, then remove the cover. | Keeping the cover preserved it. Replacement and removal updated the public views. Missing and broken images used the placeholder. |
| Retry | Create an event with an invalid cover file. Select a valid image and retry from the editor. | The event remained saved and the retry attached the cover to the same event. |
| Permissions | Attempt to update an event's cover as a visitor and as a different signed-in account. | The visitor received HTTP 401 and the second account received HTTP 403. |
| Viewer and focus | Open the cover viewer by click or keyboard. Close it with the close button or Escape. | The viewer opened with focus on the close button and returned focus to the cover when dismissed. |

## Final repository regression

On 8 December 2026, a clean export of commit `2bbc035101559d8b697602d60a525b994d68cf92` passed `npm ci`, `npm run db:init`, `npm run db:seed`, `npm start` and **25 of 25** tests via `npm test` on macOS arm64 with Node.js 24.18.0 and npm 11.16.0. The export used its own SQLite file. The runtime, application source and tests match the [cloud-accepted application revision](final-testing-summary.md#en09-cloud-deployment-acceptance).

The Codex-assisted HTTP smoke check confirmed the homepage and `/health` returned HTTP 200, all four seeded events appeared, and both fictional local accounts could sign in and read their own session. An unknown event returned HTTP 404 and a guest bookmark request returned HTTP 401. The separate Railway homepage and health checks were read-only and both returned HTTP 200.

[Automated and Railway results](final-testing-summary.md)
