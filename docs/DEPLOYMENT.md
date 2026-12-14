# Deployment Guide

1. **Database**: Ensure `DATABASE_URL` points to PostgreSQL. Startup migrations (`0000`–`0012`) run automatically before `app.listen()` (set `SKIP_STARTUP_MIGRATIONS=true` on the 2-minute Render payment-reconciler cron).
2. **Backend (Render)**:
   - Build: `npm ci && npm run build`
   - Start API: `npm run start:api`
   - Start Cron: `npm run reconcile:payments:prod`
   - Set distinct `AUTH_SECRET` (>=32 chars), `ENCRYPTION_KEY` (>=32 chars, `!== AUTH_SECRET`), `CORS_ALLOWED_ORIGINS`, `RAZORPAY_WEBHOOK_SECRET`, and verified provider URLs (`PROVIDER_OVH_BASE_URL`, `PROVIDER_BLOCKRUN_BASE_URL`, `PROVIDER_AIHORDE_BASE_URL`, `PROVIDER_AIHORDE_API_KEY=0000000000`).
3. **Frontend (Vercel)**:
   - Root: `apps/web`
   - Set `API_BASE_URL`, `NEXT_PUBLIC_API_URL`, and `SESSION_SECRET`.
   - Deploy `main` (`origin`/`backend`) and subtree `apps/web` (`frontend`).
