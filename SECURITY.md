# Security policy

If you find a vulnerability, please **do not open a public issue**. Use GitHub's
[private vulnerability reporting](../../security/advisories/new) on this repository and include steps to reproduce.
You will get a response within a few days.

Notes for operators:

- Secrets (`SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`, LLM keys) belong in `.env.local` or the host's
  environment settings and are never committed. Only `NEXT_PUBLIC_*` variables reach the browser.
- Prompts sent to LLM providers contain only routine text the user typed; names and emails are stripped.
