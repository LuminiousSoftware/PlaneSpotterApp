# AirDex

Mobile-first plane spotting in React, TypeScript, Vite, Supabase Auth, Postgres, private Storage and a Deno Edge Function. See [the audit, proposal and rollback procedure](MIGRATION.md). The existing native iPhone project is separate. Its local log is never uploaded.

## Run

Use Node 24, then run these commands from this directory.

```sh
npm ci
npm run dev
# or serve the release build on port 3000
npm run build
npm run preview
```

Open **Explore sample binder** to try filtering, reviewing fictional records, flipping cards and printing watermarked samples. No sample uploads or awards are written to Supabase. Sign out to return to email sign-in. Registration requires email confirmation and a unique handle. Set the Supabase Auth Site URL and allowlist for a permanent deployment so confirmation emails return to that host. Print QR codes on a stable host. Codes contain the catch ID and require the owner's login.

The browser uses only the project URL and a publishable key in src/client.ts. For a different project, update those values, run the four SQL migrations in order on a clean Supabase database and deploy supabase/functions/ingest using its deno.json import map. The handler authenticates the bearer token via Supabase Auth getUser before parsing images or making privileged calls. Gateway JWT validation is disabled for compatibility with asymmetric signing keys. No service credentials belong in the web build. Deploy dist/ to an HTTPS static host for mobile camera capture. Do not put database credentials or private keys in Vite environment variables.

## Operations

No reviewer is granted automatically. Once an operator has verified a real account and its UUID in Auth, an administrator can use the SQL editor. Replace the placeholders with confirmed UUIDs. Reviewer access includes pending photo crops, metadata and evidence across the project. Club roles never grant reviewer privileges.

```sql
insert into airdex.reviewers(id) values ('<reviewer UUID>') on conflict do nothing;
-- Admin-only correction. Requires a separate reviewer and an explanation.
select airdex.reverse_decision('<catch UUID>','<reviewer UUID>','Wrong airframe confirmed');
-- Optional maintenance. No cron job is installed.
select airdex.expire(30);
```

Reopening removes previous XP and recalculates the affected week before committing. It appends a reversal row, preserves prior decisions and returns the catch for a fresh decision. Expiry counts from submission or the last reply, whichever is later. It retains the photo. Rejected and verified actions cannot otherwise be changed by clients. Signed photo URLs last ten minutes. Already downloaded files cannot be recalled.

### Evidence and scoring

* Select the airport, confirm the local clock reading and upload an RGB JPEG or 8-bit RGB PNG, at least 100 px per side, up to 8 MiB and 14 MP. The form suggests the file modification time and explicitly handles repeated or nonexistent DST hours. The server independently checks original EXIF, offset, GPS, content and file limits. Exact photo coordinates stay in the private original. Reviewers receive a metadata-free center crop.
* Requests use only the selected airport center with ADSB.lol and adsb.fi. Up to three plausible unique aircraft within 12 km and ±45 seconds of capture are retained. Historical ADS-B is not available. Old, missing or ambiguous observations require review. Verify data licensing and attribution before wider distribution, including [ADSB.lol ODbL](https://www.adsb.lol/) and [adsb.fi](https://adsb.fi/).
* Only a trusted backend may preload a detector result into airdex.predictions keyed by the exact lowercase SHA-256 of the original bytes. Columns are fingerprint, aircraft_icao, confidence (0–1), ambiguous and model_version. Results must exist before ingest. No trained weights, inference service or external photo forwarding are configured. New uploads therefore queue by default. Never fill this table from browser input. Missing predictions keep a zero storage sentinel. The UI distinguishes an unavailable model from a measured score.
* Auto-verification requires an unambiguous detector result at least 0.95 matching the type, an EXIF position within 8 km of the airport, agreeing capture times within 30 seconds, age within 90 seconds, and a single consistent telemetry match. Unavailable or conflicting details fail closed. Automatic reviews have a null reviewer UUID and an explicit system reason. Camera metadata is evidence, not proof of authenticity.
* Submission allows ten inspection attempts and six new catches per user per minute. An identical photo or similar crop (64-bit difference hash within five bits and 90 seconds of capture) returns the existing receipt. Review decisions lock the row and allow 20 actions per reviewer per minute. Self-review is blocked. Approvals confirm aircraft type. An optional ADS-B match supplies tracking data when available. Requests for information leave the catch pending, and the owner can answer from In review.
* Pending, rejected and expired items receive zero XP and cannot be exported or contribute to completion. Only verified catches score. Common, Rare, Epic and Legendary award 50, 90, 150 and 250 XP. Ranks start at 0, 300, 1,000 and 2,500. Challenges use Monday 00:00 UTC inclusive to the next Monday exclusive, by capture time. Progress is recomputed in the approval transaction. Leaderboards order by XP, verified count, earliest verification, then handle. Friend requests need acceptance. Club invite codes are private to members.
* Card Studio exports the displayed side to 756 × 1056 PNG, or two mirrored long-edge duplex PDF pages. One selected catch repeats nine times. Two to nine selections fill separate slots with the remaining spaces blank. Trim to 63 × 88 mm at 100% scale with 2 mm bleed and crop marks. Letter has narrow margins, so check printer limits. The asset bucket is private. Export records are a history, not tamper-proof certificates.

## Verification

```sh
npm test
npm run test:edge
# Start npm run preview separately first. Set CHROMIUM to a browser executable.
APP_URL=http://localhost:3000 CHROMIUM=/usr/bin/chromium npm run test:ui
# Empty disposable local PostgreSQL only. Requires permission to create roles.
createdb airtest
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/airtest npm run test:db
```

The database tests create role and schema fixtures in tests/local.sql. Never run these fixtures against hosted Supabase. Only supabase/migrations belongs in the live project. Sample aircraft photos from the SpotterLog repository retain their [Unsplash license](https://unsplash.com/license) and are excluded from the software license. [Jet](https://images.unsplash.com/photo-1512289984044-071903207f5e) · [Airliner](https://images.unsplash.com/photo-1529074963764-98f45c47344b) · [Runway](https://images.unsplash.com/photo-1556388158-158ea5ccacbd).

## iPhone build

On macOS with Xcode, Node 24 and Python 3, run `ios/build.sh` from this directory. The script creates and checks `AirDex-unsigned.ipa` for arm64 iPhones running iOS 17 or later. Sign a copy with your own provisioning profile before installing it. The app bundles the production web UI. Supabase still requires a network connection. The native share sheet handles card exports. Card QR links use `airdex://catch/<uuid>` and require the owning account and an installed app.

For release testing, launch on a signed device, test the camera and library, cancel and complete a share, open a real verified card link from cold launch and while active, then reopen after backgrounding. Browser checks support `WEBKIT=1 APP_URL=http://localhost:3000 npm run test:ui` with Playwright WebKit installed and the preview running.

The production build embeds the scripts, styles, fonts and sample images in a single HTML file. The iPhone shell opens that file directly with WKWebView. After building and installing Playwright WebKit, run `node tests/offline.mjs` to test startup without a server. Pass the extracted www/index.html path as the first argument to check a packaged build. This test simulates the iOS share handler.

## Content updates from Supabase

From iOS 1.0.3 onward, publish a badge in reward_packs and optionally add recognition cards in reward_cards. Assign a pack to a profile by inserting its user_id and pack_id in user_rewards through an administrator connection. Remove that assignment to revoke it. The legacy founding_pack flag remains for old builds. The sample binder uses offline fixtures.

Signed-in clients read their own rewards on refresh, when returning to the app and each minute while visible. Existing catalog and challenge formats also come from Supabase. Keep executable code, new features and bug fixes in versioned releases. Run node tests/rewards.mjs after building to exercise grants and revocations with WebKit and mock responses.

## Friends and badges

The Ranks page displays assigned reward titles from the authenticated home response plus milestones based on verified catches. Friends accepts exact handles with or without @. Incoming and sent requests are separate, and accepting requires a pending incoming request. The friends list includes users with zero XP.

Run `node tests/social.mjs` with Playwright WebKit and the same disposable TEST_DATABASE_URL used for test:db. It uses two isolated browser sessions, simulated Auth and HTTP transport, and real migrated PostgreSQL functions under the authenticated role.

## 1.1 gameplay and identification

The 100-type catalog powers ten themed photo sets. Pending observations count provisionally in the field log and Sets. XP, exports and competitive scoring require verified photos. Flight School runs five questions per round and prioritizes missed types, followed by new types. Practice stars and best rounds are local to the account and device.

The iPhone capture form scans selected photos locally with Apple Vision. Recognized strings are filtered by registration patterns and require confirmation. Only the submitted registration is included in metadata. The user can also choose the camera timestamp. For fresh photos the server deduplicates ADS-B observations and keeps unknown types as potential competitors. Four checks summarize time, location, photo and telemetry agreement. Their count is not a probability. A registration suggestion does not constitute a trusted model result.

Run node tests/school.mjs after building for offline WebKit gameplay, persistence and simulated registration input. Test actual Apple Vision on signed iOS hardware.
