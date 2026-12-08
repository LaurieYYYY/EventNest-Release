# EventNest release provenance

| Original development revision | Commit |
| --- | --- |
| Application baseline accepted in cloud testing | `bf6a7a5b64c012f0be819e9bf402157fcdce591a` |
| Original repository HEAD at snapshot preparation | `2bbc035101559d8b697602d60a525b994d68cf92` |

The [testing summary](final-testing-summary.md), [browser test record](test-results.md) and [original licence audit](third-party-assets.md) retain their original commit references. Those hashes identify revisions in the separate private development repository. The snapshot was copied from the reviewed working tree. The runtime source, database schema and migrations, automated tests, dependency manifests, configuration examples and bundled assets are byte-identical to both original revisions above. The final release changes the optional Showcase seed and updater only to handle demonstration cover references.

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
| `scripts/seed-showcase.js` | Modified | Modified |
| `scripts/update-showcase-v3.js` | Modified | Modified |

The differences consist of documentation, ignore rules and the two Showcase scripts. There are no file deletions relative to either revision.

## Showcase cover licence follow-up

An anonymous read of all pages of the Railway events API on 8 December 2026 matched the four CDN paths from the original audit against public event covers. The standard `npm run db:seed` fixture assigns no cover images. The table records the historical assignments before the source release changes. The source snapshot bundles no Showcase photo files.

| Unverified CDN photo ID | Original Showcase seed | Original Showcase v3 updater | Railway public listing on 8 December |
| --- | --- | --- | --- |
| `photo-1533174072545-7a2bca8d7c4e` | Initial cover for International Cultural Festival | Expected original for the festival and fallback candidate for Language Exchange Café | Absent. The festival uses the verified photo by [Pablo Heimplatz](https://unsplash.com/de/fotos/menschen-die-mit-konfetti-feiern-ZODcBkEohk8). |
| `photo-1559027615-cd4628902d4a` | Initial cover for Community Care Day | Original for Community Care Day and alternate for Charity Book Donation Drive | Active on Community Care Day. |
| `photo-1507842217343-583bb7270b66` | Initial cover for Charity Book Donation Drive | Original for Charity Book Donation Drive and alternate for Community Care Day | Active on Charity Book Donation Drive. |
| `photo-1552664730-d307ca884978` | Initial cover for Campus Entrepreneurship Challenge | Original for Campus Entrepreneurship Challenge and alternate for Business Case Competition | Active on Campus Entrepreneurship Challenge. |

The release [Showcase seed](../scripts/seed-showcase.js) writes a null cover for the four affected seed events. The release [Showcase v3 updater](../scripts/update-showcase-v3.js) uses null in place of the retired candidates and clears the four retired CDN paths from previously seeded Showcase records. The application displays its built-in placeholder for null covers. Existing unrelated covers are preserved. The retired photo IDs remain available to identify previously seeded values and are never fetched by the updater.

The [original licence audit](third-party-assets.md) remains intact. The three unverified covers observed in the live Railway listing remain a separate materials task. Confirm each original photo page and licence tier, or replace the cover with a verified photo or placeholder. This release does not apply the Showcase scripts to production data.

## Local snapshot verification

On 8 December 2026, the snapshot passed `npm ci`, `npm run db:init`, `npm run db:seed`, `npm start` and all 25 tests from `npm test` using Node.js 24.18.0 and npm 11.16.0 on macOS arm64. The smoke check used a disposable SQLite file outside the snapshot. The homepage and health endpoint responded with HTTP 200. The test confirmed four local seeded events, both fictional fixture accounts, an unknown-event HTTP 404 and a guest bookmark HTTP 401.

After the final Showcase adjustment, the same clean setup, local smoke checks and 25-test suite passed again. A separate disposable Showcase database verified four fresh placeholders among 24 seeded events, six legacy original or fallback assignments cleared, preservation of unrelated covers and an idempotent updater rerun. The Showcase check used simulated responses for the retained photo URLs. The cloud acceptance record still describes the original application baseline.
