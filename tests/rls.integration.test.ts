import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Proves Row Level Security isolates users. Runs only when Supabase keys are present
 * (`npm run test:rls`); it creates two throw-away users and deletes them afterwards.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const enabled = !!(url && anon && service);

describe.skipIf(!enabled)("row level security", () => {
  const admin = enabled ? createClient(url!, service!, { auth: { persistSession: false } }) : (null as unknown as SupabaseClient);
  const stamp = Date.now();
  const users: { id: string; client: SupabaseClient }[] = [];

  beforeAll(async () => {
    for (const n of ["a", "b"]) {
      const email = `rls-${n}-${stamp}@example.test`;
      const password = `Pw-${stamp}-${n}!!`;
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw error;
      const client = createClient(url!, anon!, { auth: { persistSession: false } });
      const { error: e2 } = await client.auth.signInWithPassword({ email, password });
      if (e2) throw e2;
      users.push({ id: data.user.id, client });
    }
  });

  afterAll(async () => {
    for (const u of users) await admin.auth.admin.deleteUser(u.id);
  });

  it("creates a profile row for every new user", async () => {
    const { data } = await admin.from("profiles").select("id").in("id", users.map((u) => u.id));
    expect(data?.length).toBe(2);
  });

  it("a user can write and read their own rows", async () => {
    const [a] = users;
    const ins = await a.client.from("routines").insert({ user_id: a.id, client_id: "r1", name: "Mine", days: [1] }).select();
    expect(ins.error).toBeNull();
    const sel = await a.client.from("routines").select("*");
    expect(sel.data?.map((r) => r.name)).toEqual(["Mine"]);
  });

  it("another user cannot read, update, delete or forge rows", async () => {
    const [a, b] = users;
    expect((await b.client.from("routines").select("*")).data).toEqual([]);
    expect((await b.client.from("routines").update({ name: "pwned" }).eq("user_id", a.id).select()).data).toEqual([]);
    expect((await b.client.from("routines").delete().eq("user_id", a.id).select()).data).toEqual([]);
    const forged = await b.client.from("routines").insert({ user_id: a.id, client_id: "x", name: "forged", days: [] });
    expect(forged.error).not.toBeNull();
    const { data } = await admin.from("routines").select("name").eq("user_id", a.id);
    expect(data?.map((r) => r.name)).toEqual(["Mine"]);
  });

  it("cannot read another user's profile or progress", async () => {
    const [a, b] = users;
    await a.client.from("progress_logs").insert({ user_id: a.id, client_id: "l1", from_ayah: "1:1", to_ayah: "1:7", source: "app" });
    expect((await b.client.from("progress_logs").select("*")).data).toEqual([]);
    expect((await b.client.from("profiles").select("id")).data?.map((p) => p.id)).toEqual([b.id]);
  });

  it("anonymous visitors see nothing", async () => {
    const anonClient = createClient(url!, anon!, { auth: { persistSession: false } });
    for (const t of ["profiles", "routines", "ramadan_plans", "progress_logs", "push_subscriptions"]) {
      expect((await anonClient.from(t).select("*")).data).toEqual([]);
    }
  });
});
