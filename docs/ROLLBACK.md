# Rollback Instructions

1. **Git Rollback**:
   - Identify last known-good commit (`git log -n 5 --oneline`).
   - Revert safely without force-pushing: `git revert <commit-sha>` and push to `origin`/`backend` (and `git subtree push --prefix=apps/web frontend main` if frontend changed).
2. **Database Rollback**:
   - Migrations `0011` and `0012` are additive (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`). Existing user accounts, API keys, wallets, subscriptions, and request logs remain 100% intact if application code is rolled back.
3. **Provider Rollback**:
   - Re-enable or switch provider priorities/statuses via `PATCH /admin/providers/:id` or `PUT /admin/aliases/:alias` in the Admin Console without redeploying.
