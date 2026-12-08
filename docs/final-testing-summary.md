# EventNest Testing Summary

The commit references in this record identify revisions in the original private development repository. [Release provenance](release-provenance.md)

## Test plan

The test suite covers database migrations and constraints, public event queries, authorization, field validation, the four CRUD flows, cover uploads and persistence. Automated tests use temporary SQLite databases. Browser checks use separate guest, event creator and attendee contexts. The [browser test cases](test-results.md) include reproduction steps and recorded outcomes.

## Local verification

| Check | Recorded result |
| --- | --- |
| Clean setup | On 5 December 2026, `19ff79c` passed `npm ci`, `npm run db:init`, `npm run db:seed` and `npm start`. Health responded with HTTP 200, four events appeared in the events API, and both seeded accounts signed in. |
| Automated regression | `npm test` passed **25 of 25** tests on `19ff79c` and on a local copy of the Railway source revision `bf6a7a5`, using Node.js 24.18.0 and npm 11.16.0. |
| Browser checks | The four CRUD flows, account isolation, restart persistence and responsive layouts were exercised in the recorded browser checks. Cover upload, replacement, removal and the keyboard-operated cover viewer were checked in Chrome at 360 and 1440 px. [Browser test cases](test-results.md) |

## EN09 Cloud Deployment Acceptance

On 5 December 2026, Railway Production acceptance tested source revision `bf6a7a5` in Chrome. The checks covered the four CRUD flows, account isolation, event covers and persistence after one same-revision redeploy. [Public Railway deployment](https://eventnest-production-5a2edb5e.up.railway.app/)

| Area | Planned | PASS | FAIL | BLOCKED | NOT_RUN |
| --- | ---: | ---: | ---: | ---: | ---: |
| Core application | 20 | 20 | 0 | 0 | 0 |
| Covers and deployment stability | 9 | 7 | 0 | 2 | 0 |
| **Total** | **29** | **27** | **0** | **2** | **0** |

The homepage, stylesheet and favicon loaded. Event Details displayed the full cover and supported fullscreen controls on desktop and at 360 px. JPEG, PNG and WebP uploads displayed publicly. Cover replacement survived an unrelated edit, and removal restored the placeholder. Oversized, non-image and malformed uploads returned HTTP 413, 415 and 422 respectively and preserved the existing cover.

The redeploy preserved the test records, uploaded cover bytes and existing browser sessions. The health endpoint returned HTTP 200 after rollout. Deletion tests passed for events, announcements, bookmarks and accounts. Unauthorized DELETE requests returned HTTP 403, and both sessions for the deleted test account returned HTTP 401.

## Limitations

Two cloud cases remain blocked pending direct verification on the volume. IMG-C03 covers physical cleanup of replaced and removed files. IMG-C05 covers residual files after rejected uploads. No application defect was reproduced in the completed checks. [User-facing limitations](../README.md#known-limitations)
