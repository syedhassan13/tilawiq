-- The demo account that judges can use on a Supabase-backed deployment is created by:
--   npm run seed:demo        (scripts/seed-demo-user.mts, needs SUPABASE_SERVICE_ROLE_KEY)
-- That script creates demo@tilawiq.app and uploads the same seeded state as the in-app "Try the demo" button.
-- (auth.users rows cannot be created safely with plain SQL, so there is intentionally no INSERT here.)
select 1;
