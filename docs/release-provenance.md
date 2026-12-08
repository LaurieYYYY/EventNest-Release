# EventNest release provenance

| Original development revision | Commit |
| --- | --- |
| Application baseline accepted in cloud testing | `bf6a7a5b64c012f0be819e9bf402157fcdce591a` |
| Original repository HEAD at snapshot preparation | `2bbc035101559d8b697602d60a525b994d68cf92` |

The [testing summary](final-testing-summary.md), [browser test record](test-results.md) and [original licence audit](third-party-assets.md) retain their original commit references. Those hashes identify revisions in the separate private development repository. The snapshot was copied from the reviewed working tree. The runtime source, database schema and migrations, seed scripts, automated tests, dependency manifests, configuration examples and bundled assets are byte-identical to both original revisions above.

## Snapshot differences

| File | Compared with the application baseline | Compared with the original HEAD |
| --- | --- | --- |
| `.gitignore` | Modified | Modified |
| `README.md` | Modified | Modified |
| `ai-use.md` | Modified | Modified |
| `docs/EventNest_Design_System.md` | Modified | Identical |
| `docs/api-contract.md` | Modified | Identical |
| `docs/final-testing-summary.md` | Modified | Modified |
| `docs/test-results.md` | Modified | Modified |
| `docs/third-party-assets.md` | Added | Identical |
| `docs/release-provenance.md` | Added | Added |

The differences consist of documentation and ignore rules. The snapshot includes no file deletions relative to either revision.

## Showcase cover licence follow-up

An anonymous read of all pages of the Railway events API on 8 December 2026 matched the four CDN paths from the original audit against public event covers. The standard `npm run db:seed` fixture assigns no cover images. The optional [Showcase seed](../scripts/seed-showcase.js) and [Showcase v3 updater](../scripts/update-showcase-v3.js) retain the following external URL references. The source snapshot bundles no Showcase photo files.

| Unverified CDN photo ID | Optional Showcase seed | Showcase v3 updater | Railway public listing |
| --- | --- | --- | --- |
| `photo-1533174072545-7a2bca8d7c4e` | Initial cover for International Cultural Festival | Expected original for the festival and fallback candidate for Language Exchange Café | Absent. The festival uses the verified photo by [Pablo Heimplatz](https://unsplash.com/de/fotos/menschen-die-mit-konfetti-feiern-ZODcBkEohk8). |
| `photo-1559027615-cd4628902d4a` | Initial cover for Community Care Day | Original for Community Care Day and alternate for Charity Book Donation Drive | Active on Community Care Day. |
| `photo-1507842217343-583bb7270b66` | Initial cover for Charity Book Donation Drive | Original for Charity Book Donation Drive and alternate for Community Care Day | Active on Charity Book Donation Drive. |
| `photo-1552664730-d307ca884978` | Initial cover for Campus Entrepreneurship Challenge | Original for Campus Entrepreneurship Challenge and alternate for Business Case Competition | Active on Campus Entrepreneurship Challenge. |

For each active reference, confirm the exact CDN photo against its original photo page and record the photographer and licence tier. If the source remains unverified, the application’s built-in placeholder is an available replacement. A team-approved update would address both originals and alternates so a fresh Showcase seed or later update cannot restore an unresolved URL. For the retired festival URL, use the verified festival cover in fresh seeds and remove the retired URL as a café fallback. Retain recognition of the old festival URL where needed to migrate existing seeded data. Verify the fresh seed and upgrade paths on a disposable SQLite database before any production change.

These are proposed changes for team review. The original licence record and all application and seed files are preserved in the snapshot.

## Local snapshot verification

On 8 December 2026, the snapshot passed `npm ci`, `npm run db:init`, `npm run db:seed`, `npm start` and all 25 tests from `npm test` using Node.js 24.18.0 and npm 11.16.0 on macOS arm64. The smoke check used a disposable SQLite file outside the snapshot. The homepage and health endpoint responded with HTTP 200. The test confirmed four local seeded events, both fictional fixture accounts, an unknown-event HTTP 404 and a guest bookmark HTTP 401.
