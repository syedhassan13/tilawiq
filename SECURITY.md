# Security policy

If you find a vulnerability, please **do not open a public issue**. Use GitHub's
[private vulnerability reporting](../../security/advisories/new) on this repository and include steps to reproduce.
You will get a response within a few days.

Notes for operators:

- Secrets (`SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`, LLM keys) belong in `.env.local` or the host's
  environment settings and are never committed. Only `NEXT_PUBLIC_*` variables reach the browser.
- Prompts sent to LLM providers contain only routine text the user typed; names and emails are stripped.

## What is in place

- **Database:** Row Level Security on every table (`user_id = auth.uid()`, with a matching `with check`); users cannot change their own plan or usage counters (`supabase/migrations/0002_security_hardening.sql`).
- **Server routes:** inputs validated with Zod; the plan (free or premium) is read from the verified account, never from the request; reminder and account routes check the caller's own session token; the cron route needs a secret and compares it in constant time.
- **Push:** subscription endpoints must belong to the browsers' real push services, so the server cannot be aimed at another address.
- **Abuse limits:** per-address and site-wide rate limits on the AI and push routes, a cap on input size and on model output.
- **Redirects:** the login callback only follows paths inside the app.
- **AI:** only the routine text is sent (emails and numbers removed); model output is validated and cross-checked before use and never executed.
- **Headers:** `nosniff`, clickjacking protection (`frame-ancestors 'none'`), referrer and permissions policies, HSTS, and a Content-Security-Policy in report-only mode.
- **Privacy:** people can delete their account and all cloud data from Settings.
- **Dependencies:** `npm audit` is clean, the lockfile is committed and Dependabot is on.
