// Creates the shared demo account on a Supabase project:  demo@tilawiq.app / password from DEMO_PASSWORD (default below).
// Usage: SUPABASE_SERVICE_ROLE_KEY=... NEXT_PUBLIC_SUPABASE_URL=... npm run seed:demo
// The account starts empty; the first sign-in shows the "Load demo data" button which seeds the same state as "Try the demo".
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}
const email = process.env.DEMO_EMAIL ?? "demo@tilawiq.app";
const password = process.env.DEMO_PASSWORD ?? "TilawiqDemo2027!";
const admin = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: "Demo (Ayesha)" } });
if (error && !/already/i.test(error.message)) {
  console.error(error.message);
  process.exit(1);
}
console.log(error ? "demo user already exists" : `created ${data.user?.email}`);
console.log(`Sign in with ${email} / ${password}`);
