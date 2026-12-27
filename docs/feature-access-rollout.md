# Roll out per-account feature access

The previous release allowed every signed-in user to open House construction and AI Assist. **Active regular users lose both unless an admin grants them.** Arrange retention decisions before opening the new release to users.

## Access rules

| Account | Missing House setting | Missing AI setting | Explicit setting |
| --- | --- | --- | --- |
| User, existing or new | Off | Off | Each switch applies independently |
| Admin, existing or new | On | On | Each switch applies independently |
| Root admin | On | On | Always on and protected against edits |

Disabled or deleted accounts cannot use these endpoints. Only an active admin can change someone else's settings. An admin cannot edit their own feature access. Giving someone House or AI access leaves their role and access to admin tools unchanged. A role change recalculates only missing defaults. Review both switches before saving a role change.

The optional account field `featureAccess` stores individual boolean overrides. Reads leave legacy records untouched. No migration, bulk update or backfill is needed. For instance, a PATCH to `/api/admin/users/{id}` with `{"featureAccess":{"houseConstruction":true}}` preserves AI, unknown stored keys and unrelated fields. Unknown input keys and non-boolean settings are rejected. The login and current-user responses report effective settings. Admin user responses also include explicit overrides.

The API checks current status, role and grants on every protected admin, House and AI request, including receipt downloads and old sessions. The client refreshes on navigation, focus, access denial and every minute while visible. Revocation prevents the next request. It cannot retract data already downloaded or cancel a request already in progress. Enabling House again restores access to the same private history.

## Before rollout

1. Assign an owner to review access and an operator to verify backups. Confirm that release automation is gated. Keep an independent maintenance gate over the app **and API**, including any old instances, during cutover.
2. Capture a consistent encrypted backup with a restore point. Rehearse restoring it into a disposable, network-isolated environment with separate credentials. Block outbound AI traffic and background jobs. Confirm the proposed release can read legacy accounts, recognize root and load owner-scoped history there. Never put backups, exports or preview output in source control, logs, tickets or chat.
3. Have an authorized operator prepare a restricted JSON array from the snapshot with only the fields shown below. Include all accounts. Exclude IDs, names other than username, emails, hashes, credentials and financial records. Omit missing optional fields. Check the count against the snapshot.
4. Build in a trusted workspace and run the offline preview locally. It reads standard input only and uses the release's default rules. Keep the output private. Invalid or unexpected input fails the preview. Resolve discrepancies before continuing.

```json
[
  {"username":"owner","role":"admin","status":"active","isRootAdmin":true},
  {"username":"friend","role":"user","status":"active"},
  {"username":"builder","role":"user","status":"active","featureAccess":{"houseConstruction":true}}
]
```

```sh
cd backend
npm run build
node dist/scripts/preview-access.js < /secure/location/projected-accounts.json
```

The example reviews three accounts. It lists both features for friend and only AI Assist for builder. The report compares active accounts against the old universal policy. It estimates access loss, regardless of actual feature usage. Disabled accounts are counted but excluded from the impact list. Review their switches before any future reactivation.

5. Record an explicit keep or remove decision for each affected account and feature. Check existing House owners in particular. Obtain approval for the final list and explain external AI processing to users.
6. Record read-only baselines per owner at the restore point. Compare account counts and roles, daily expense counts and totals in paise, category/tag and journal associations, project IDs, budgets, stages, bill counts and amounts, payment IDs and amounts, unpaid balances, and receipt IDs, sizes and checksums. Count a split bill once. Verify the same results after rehearsal, including revoke and re-enable on disposable test fixtures.

## Controlled release

- Pause writes and refresh the backup, baseline and preview for any changes since rehearsal. Reconcile additions or role changes before proceeding.
- With public traffic gated, bring up the new API and matching UI for authorized admins only. Drain old instances. Confirm the correct database target, quota configuration and TTL index on `ai_daily_usage.expiresAt`. Keep request bodies, authorization headers, AI requests and responses out of proxy and tracing logs. Restrict access to legacy logs and apply the approved retention policy.
- In **Users → Edit user → Feature access**, apply approved grants individually before reopening traffic. Keep regular users in the User role. Check the effective settings against the decisions and repeat the offline preview. Remaining losses should be intentional. Reading accounts never grants access.
- Compare histories to the frozen baseline. Only approved account settings and accompanying update timestamps should change from those edits. Verify root access, protected routes, ordinary expense access and navigation using designated test accounts. Keep AI mocked in rehearsal. Stop on missing history, an unexpected permission or any exposure of sensitive content.
- Reopen only after sign-off. Monitor denial rates, quota responses and provider status codes without logging personal content. Dispose of temporary projections and rehearsal copies according to the backup policy.

## Rollback

**The old API reopens both features and may log private AI content.** Close the independent gate first. Prefer a corrected release with the new guards intact. If reverting, keep House and AI blocked at ingress, disable outbound AI and protect admin routes until access checks are restored. UI rollback alone provides no protection. Preserve feature overrides and any new writes. Reverting application code does not require restoring the database. For suspected corruption, freeze writes, retain a fresh snapshot, rehearse recovery and reconcile post-backup changes before any authorized restore.
