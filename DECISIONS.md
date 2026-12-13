# DECISIONS.md

Verification log and architectural decisions. Every external claim in `Tilawiq_Research_and_Build_Plan.md`
that the build depends on was checked against the live source on **13 Dec 2026** before being used.
Where the plan was wrong or out of date, the change is recorded here.

## 1. Verified vs. plan

| Plan claim | What I found | Decision |
|---|---|---|
| `api.quran.com` deprecated 1 Dec 2026, still online | **Confirmed** (QF migration page: `Deprecation: @1796083200`, "no sunset date announced"). Replacement: `https://apis.quran.foundation/content/api/v4/...` with OAuth2 client-credentials (`{auth}/oauth2/token`, `x-auth-token` + `x-client-id` headers). Token lifetime 3600 s, no refresh token. Production content-read scope is granted immediately to a *Backend app* in the Developer Console. | Needs a server-side secret that I do not have. **Not used in the hackathon build.** Quran text + 2 translations are bundled offline; the QF proxy is the documented production path (README "Production notes"). The tafsir panel uses the CDN described below. |
| Tanzil text + metadata downloadable | **Confirmed.** `https://tanzil.net/pub/download/index.php?quranType=uthmani&outType=txt-2&agree=true` (6,236 lines), `https://tanzil.net/trans/?transID=en.sahih&type=txt-2`, `...transID=ur.jalandhry...`, and `https://tanzil.net/res/text/metadata/quran-data.xml` (114 suras, 30 juz, 556 rukus, 604 pages, 15 sajdas). | Raw files are checked in under `data-src/` (verbatim, headers intact). `scripts/build-quran-data.mts` validates counts and emits `public/quran/*.json`. |
| Tanzil licence permits bundling | Quran **text**: verbatim copies allowed, must credit Tanzil + link to tanzil.net, notice must be kept. **Translations: "non-commercial purposes only"** (tanzil.net/trans). The plan only said "check the terms". | Fine for the hackathon (non-commercial). Credits page shows source/licence for every edition. **Before charging for Premium, swap translations to QF-licensed editions or get permission** (recorded in README). |
| Tanzil bismillah | Tanzil `txt-2` prepends the 4-word Bismillah to ayah 1 of every surah except 1 and 9 (surahs 95 and 97 spell it with a different diacritic order). The plan did not mention it. | Text is stored **unaltered**; the reader splits the first 4 words off at render time and shows them as a header. Time weights ignore nothing (it is recited). |
| `spa5k/tafsir_api` on jsDelivr | **Works** (`cdn.jsdelivr.net/gh/spa5k/tafsir_api@<sha>/tafsir/<slug>/<n>.json`). Differences from the plan: (a) JSON shape differs per edition (`{ayahs:[...]}` vs a bare array); (b) jsDelivr returned a **transient 403** on one file; (c) slug typos exist upstream (`en-tafisr-ibn-kathir`). | Pinned to commit `311a038b…` (not `@main`). A server route `/api/tafsir/...` normalises both shapes, retries, and falls back to `raw.githubusercontent.com`, with long edge caching. |
| Groq free tier: Llama 3.1 8B at 14,400 RPD; "caps drop 14 Dec" | **Outdated.** The official rate-limit table on console.groq.com shows free/base limits of **1K RPD, 30 RPM** for `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`; Llama 3.1 8B is "Enterprise / contact sales" only. The "100/day from 14 Dec" claim is **unverified** (third-party blog only). | Groq fallback model = `openai/gpt-oss-20b` (configurable via `GROQ_MODEL`). Code treats every provider as rate-limited and falls through to a deterministic rule-based parser. |
| Which LLM for routine parsing | Gemini was dropped: Groq is the only provider, for free and paid users alike. Groq's "structured output" support differs per model (some models ignore `json_schema`), so we do not rely on it: the model is told to reply with JSON only and we validate with Zod ourselves, retrying once, then moving to the next model (`gpt-oss-120b` → `gpt-oss-20b` → `llama-3.3-70b-versatile`). | A rule-based reader always runs first: it is the offline fallback, a hint in the prompt, and a cross-check. `check.ts` removes any model block whose start and end times do not appear in what the person wrote, and any block for a prayer/Sehri/Iftar. Only schedule text is sent (no name/email). |
| Vercel AI SDK `generateObject` | **Removed in AI SDK 7** (`ai@7.1.5`). Structured output is now `generateText({ output: Output.object({ schema }) })`. | Implemented with the v7 API. |
| Next.js 16 | `next@16.5.1`. `create-next-app` enabled `cacheComponents` + `partialPrefetching`; `middleware` is now `proxy`. | Disabled `cacheComponents` (this is a client-state app; it adds Suspense friction for no gain). |
| Package versions | adhan 4.4.6, zod 4.6.7, supabase-js 2.120, @supabase/ssr 0.12.7, web-push 4.0.0, vitest 5.1.2 | Used as installed. |
| Hanafi Asr / Karachi method in `adhan` | `CalculationMethod.Karachi()` + `Madhab.Hanafi` — verified in unit tests (Karachi Asr is later than Shafi Asr). | Defaults as specified. |

## 2. Architecture decisions

1. **Local-first.** All app state lives in a persisted client store (localStorage). Supabase is *optional*: when
   `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` are present, sign-in + cloud sync + push storage turn on.
   Reason: the hackathon demo must not depend on a network or a free-tier project that pauses, and judges must be able to
   try the app instantly. The **seeded demo account is a local profile** (one tap on the welcome screen); the SQL seed for a
   real Supabase demo user is in `supabase/seed.sql`.
2. **The scheduler is pure TypeScript** in `src/lib/engine/` with no I/O, no React and no clock access; the planner takes
   data in and returns a plan. 100 % of the maths is here and unit-tested. The LLM never sees or produces a number that
   ends up in the schedule.
3. **Atoms are ayahs.** Daily cuts are made over the ordered list of *remaining* ayahs with per-ayah minute weights, then
   snapped to natural boundaries (ruku end > page end > ayah end) inside ±10 % of the day's target. "By page" vs "by ruku"
   only changes which boundaries are preferred. This makes re-planning from an arbitrary completed set (e.g. someone who
   marked Para 5 from a physical Mushaf) trivial.
4. **Time model.** Per the plan: usable minutes = window length × quality × focus (0.8). Session clock length is derived
   back from reading minutes so the UI shows honest clock times.
5. **Reading speed per goal mode** is derived from word counts, not hard-coded multipliers:
   recitation = Arabic letters × (min/letter calibrated to 2.5 min/page at "medium"); + translation words ÷ wpm (EN 150,
   UR 160 effective — comprehension pace); + tafsir words ÷ 280 wpm (skim pace over English Al-Mukhtasar, 318 k words).
   This gives ≈ ×1.7 for tarjuma and ≈ ×2.5 for tafsir, matching the plan's table. Detailed tafsir is deliberately **not**
   a goal mode; the feasibility panel suggests the hybrid instead.
6. **Web Worker**: skipped. `plan()` runs in a few ms for 6,236 atoms; a worker adds build/bundler risk for no benefit.
7. **Service worker is hand-written** (`public/sw.js`): push handler + stale-while-revalidate for `/quran/*`. No Serwist/next-pwa
   dependency, because both lag behind Next 16 bundling changes.
8. **Reminders:** Web Push (VAPID) subscription + a `/api/push/send` route (cron-secret protected) and an `.ics` export with
   `VALARM` alarms as the always-works fallback. Vercel Hobby cron is daily-only, so the production scheduler is
   Supabase pg_cron → Edge Function, as in the plan; the SQL is in `supabase/migrations`.
9. **Disk:** the dev machine's C: drive was full during the build, so the npm cache and temp dir are redirected to
   `E:\BuildGood_Hackathon\.npm-cache` / `.tmp` (git-ignored, project-level `.npmrc`).
10. **Scope cuts** (see README "What is not done"): IndoPak Mushaf page layout, audio recitation, Google Calendar sync,
    chat re-planning (premium flag exists, UI is a stub that explains it).
