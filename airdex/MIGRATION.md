# AirDex migration proposal and audit

Supabase MCP preflight on project AirDex (celscvafzijivkoelnsc, PostgreSQL 17, eu-west-1) found zero public tables, columns, indexes, routines, public/storage policies, buckets, migration records, Edge Functions and Auth accounts. Sources were list_tables(verbose), pg_indexes, information_schema.columns and routines, pg_policies, storage.buckets, list_migrations, list_edge_functions and a count of auth.users. No private records were exported.

## Proposed changes

1. Add the eleven domain tables and two private buckets. Use explicit grants and RLS. Keep reviewer assignments in a private schema. Existing iOS files stay intact. Seed a starter airport and type catalog plus rotating UTC challenges.
2. Add internal restricted functions for transitions, reviews, weekly scoring, social actions and authorized card exports. Expose invoker wrappers only. Only a trusted ingestion service can submit evidence. Use server-side locks, unique constraints and append-only review history. No client can insert a catch, edit scores or assign roles.
3. Deploy the ingest function after local checks. Require authenticated users and private images. Never pass a privileged key to a browser. Use the actual project API URL and publishable key.

## Rollback

First stop new submissions by disabling ingest and revoking execute on the AirDex RPCs from authenticated and service_role. Keep storage private. Redeploy a prior web version if needed. Export and verify a database backup including catch_reviews, and copy both buckets via the Storage API before any destructive cleanup. For an unused installation, withdraw only AirDex policies and functions, remove exports, progress, reviews, social links and catches before their referenced tables, then the private AirDex schema and empty buckets. Preserve auth accounts. Never drop public, auth or storage. For active users use forward corrections and the audited reversal procedure instead of deleting history.

## Addendum before ingestion deployment

Use a private prediction table keyed by exact file digest with a service-only invoker lookup, plus a private per-user request counter. The detector must run in a trusted environment. No browser uploads are forwarded to a detector endpoint. Revoke the service lookup and stop ingest before retiring these two tables. Preserve prediction provenance for disputed catches.

## Follow-up proposal

Add indexes to cover four foreign keys identified by the performance advisor. Add a private administrative expiry function (manual invocation, default 30 days), and an authenticated, owner-only reply endpoint for open information requests. Replies stay pending and cannot affect scoring. Restrict photo reads so reviewers see only metadata-free thumbnails until the owner elects to share an original outside the app. A rollback should revoke the reply endpoint and retire the administrative function, preserving reply data. Retain the narrower storage policy and indexes.

## Applied and verified

All four migrations were applied via MCP, with local filenames aligned to remote history. The deployed ingest function is version 2. Live checks returned 11 RLS-protected public tables, 14 policies including storage, two private buckets, 12 airports, 20 aircraft types, three weekly challenges and zero user accounts, reviewers or detector scores. Browser roles lack catch insert, XP update and detector lookup privileges. Unauthenticated POST to ingest returned HTTP 401. Email signup and confirmation are enabled. The security advisor returned zero findings. The performance advisor listed [unused indexes](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index) on this new project. Reassess after representative traffic.

| Version | Migration |
| --- | --- |
| 20261222160744 | airdex_core |
| 20261222160752 | airdex_api |
| 20261222161009 | airdex_private_predictions |
| 20261222162106 | airdex_review_followup |

Tests run on isolated PostgreSQL with synthetic auth and storage schemas cover repeated migration, RLS visibility, reviewer permissions, overlapping approvals, points, progress, duplicate submissions, expiry, reversal, rejection, exports and boards. Deno fixtures replace Auth, Storage and the RPC transport. No live accounts or test sightings were created.
