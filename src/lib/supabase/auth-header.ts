import { getSupabase } from "./client";

/** JSON headers for our own API routes, plus the signed-in user's token when there is one (the server checks it itself). */
export async function authHeaders(): Promise<Record<string, string>> {
  const h: Record<string, string> = { "content-type": "application/json" };
  try {
    const { data } = (await getSupabase()?.auth.getSession()) ?? { data: null };
    if (data?.session) h.authorization = `Bearer ${data.session.access_token}`;
  } catch {
    /* signed out or offline: the request goes without a token and is treated as free */
  }
  return h;
}
