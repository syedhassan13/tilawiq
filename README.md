<div align="center">

<img src="public/brand/tilawiq-mark.svg" alt="Tilawiq logo" width="120" height="120">

# Tilawiq

**Your Quran, your routine, your journey.**

A Ramadan planner that fits a full khatm into your real day, and re-plans when life gets in the way.

[**Live demo**](https://tilawiq.vercel.app) · [Features](#features) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Decisions](DECISIONS.md)

[![CI](https://github.com/syedhassan13/tilawiq/actions/workflows/ci.yml/badge.svg)](https://github.com/syedhassan13/tilawiq/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-D4A24C.svg)](LICENSE)
![Next.js 16](https://img.shields.io/badge/Next.js-16-1F3B73)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-1F3B73)
![PWA](https://img.shields.io/badge/PWA-offline%20ready-1F3B73)
![AI](https://img.shields.io/badge/AI-Groq-D4A24C)

<img src="docs/hero.png" alt="Tilawiq screens: welcome, today, 30-day plan, reader, routines" width="900">

</div>

## What it does

Tilawiq fits a full khatm into your *real* routine (Sehri, sleep, work or class, the five prayers, Taraweeh), tells you exactly what to read and when, and **re-plans automatically** when you miss a target or the day is disrupted, while still finishing by day 30.

## Features

- **Plan built around your day.** Real prayer times for any city in the world, a Hanafi or Shafi'i Asr choice, and free reading windows found between your commitments.
- **Describe your day in your own words.** Type or paste something like *"I sleep at 12, woke at 4:30, pray tahajjud, sehri at 5, fajr at 5:40, then uni 9 to 2"* in English, اردو or Roman Urdu. A rule-based reader works offline; the optional **Smart AI (Groq)** switch adds a language model whose answer is checked against your text.
- **Catch-up that stays kind.** Fell behind? Three honest options show the extra minutes per day and the day you finish.
- **Reader.** Uthmani text, English and Urdu translation, tafsir, and "I read in my Mushaf" (Para and Ruku) marking.
- **Namaz page, weekly timetable and PDF**, 30-day khatm calendar, progress and badges.
- **Installable PWA**, mobile first, works offline: the Quran text and the Saheeh International and Jalandhry translations are bundled.
- **Local-first.** Your data stays on your device; Supabase sign-in and sync are optional.
- **Deterministic scheduler** in pure TypeScript (`src/lib/engine`, unit-tested). The AI never does scheduling maths.

| Today | 30-day plan | Reader | Routines |
|---|---|---|---|
| <img src="docs/screenshots/today.png" width="180"> | <img src="docs/screenshots/plan.png" width="180"> | <img src="docs/screenshots/reader.png" width="180"> | <img src="docs/screenshots/routines.png" width="180"> |

**Live demo:** https://tilawiq.vercel.app (tap “Try the demo”, no sign-up needed)

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Zustand · adhan (prayer times) · Supabase (optional auth and sync) · Groq via the Vercel AI SDK · Zod · Vitest · Playwright · Vercel

## Quick start

```bash
npm install
cp .env.example .env.local     # every key is optional, see below
npm run dev                    # http://localhost:3000
npm test                       # unit tests (engine, prayer times, routine parser, AI checks)
npm run build && npm start
```

Tap **Try the demo** on the welcome screen: a Day-12 student who is slightly behind. No sign-up is needed.

## Environment variables

Everything works with **no keys at all** (rule-based routine parser, local storage, in-app + `.ics` reminders).

| Variable | Purpose |
|---|---|
| `GROQ_API_KEY`, `GROQ_MODEL` | Free LLM on Groq (default `openai/gpt-oss-120b`, then `gpt-oss-20b`, then `qwen/qwen3.8-27b`) for routine text → JSON and explaining catch-up options. Used for every user, free or not |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional sign-in + cloud sync |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only.** Push cron route + `npm run seed:demo` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push (`npx web-push generate-vapid-keys`) |
| `CRON_SECRET` | Bearer secret for `/api/push/cron` |
| `PREMIUM_ENABLED`, `NEXT_PUBLIC_PREMIUM_ENABLED`, `PREMIUM_AI_MODEL`, `AI_GATEWAY_API_KEY` | Premium-tier feature flag (paid model via the AI Gateway). No billing is wired up |

Never commit `.env.local`. Only `NEXT_PUBLIC_*` values reach the browser.

### Supabase (optional)

1. Create a project, run `supabase/migrations/0001_init.sql` in the SQL editor (schema + RLS).
2. Put the URL, anon key and service-role key in `.env.local`.
3. `npm run seed:demo` creates `demo@tilawiq.app` (the password is printed by the script). Signing in with it loads the demo plan.
4. For server-sent reminders, schedule `GET /api/push/cron` every minute (pg_cron snippet is at the bottom of the migration;
   Vercel Hobby cron is daily-only) with `Authorization: Bearer $CRON_SECRET`.

### Deploy to Vercel

```bash
npx vercel login
npx vercel            # preview
npx vercel --prod
```

Set the env vars above in the project settings (all optional). Set `VAPID_SUBJECT` to your deployed URL.

## 2-minute demo script

1. **Welcome (10 s)** — "Your Quran, Your Routine, Your Journey." Tap **Try the demo**.
2. **Today (20 s)** — Ayesha is on Day 12, a few pages behind. Show today's target, next session time
   (sits in the gap after Fajr, around her classes) and the streak with a grace day.
3. **Catch up (30 s)** — Tap **Catch up**. Three options (spread over the remaining days, use the buffer days, weekend sprint /
   lighter mode), each with exact extra minutes per day and the day she finishes. AI explains them in plain words; the numbers come from the engine.
4. **Mark in my Mushaf (15 s)** — "I read in my Mushaf" → Para + Ruku → mark. Plan re-flows.
5. **Reader (20 s)** — Open Reader: Uthmani text, English/Urdu translation, tafsir panel; switch to Urdu.
6. **Routine from text (15 s)** — Routines → "Describe your day": *"mai university jata hun 9 se 3, raat 12 baje se subah 5 baje tak sota hun"* → structured routine.
7. **Plan & Progress (10 s)** — 30-day Khatm calendar, feasibility meter, paras completed, badges. Settings → Export `.ics` / enable reminders.

Use **Demo: skip to the next day** on Today to show a missed day triggering the re-plan.

## How it works

- `src/lib/engine/` — time windows from the routine + prayer times (`adhan`, Karachi / Hanafi default), per-ayah minute weights
  (recitation / +tarjuma / +tafseer), water-filling allocation over the 30 days, snapping to ruku/page ends, session packing, and the re-planner. See `DECISIONS.md`.
- `src/lib/ai/` — Groq models → rule-based fallback. The rule-based reader (`heuristic.ts`, `timeparse.ts`, `lexicon.ts`) reads the day as a story (events in order, am/pm from context, typos, Roman Urdu/Urdu) and also cross-checks the model (`check.ts` drops blocks whose times are not in the text). Output is validated with Zod; only schedule text is sent, never names or emails.
- `public/quran/*.json` — generated from verbatim Tanzil files in `data-src/` by `npm run data` (counts are validated: 6236 / 114 / 30 / 556 / 604).

`DECISIONS.md` lists every place where the build plan was verified or found out of date (QF API migration, Groq limits, AI SDK 7, …).

## Production notes

- **Quran Foundation API:** `api.quran.com` is deprecated (1 Dec 2026). A production build should proxy
  `apis.quran.foundation/content/api/v4` with OAuth2 client credentials on the server. Not needed here because the text is bundled.
- **Translation licence:** Tanzil translations are *non-commercial only*. Swap to licensed editions before charging for Premium.
- Tafsir is fetched from the `spa5k/tafsir_api` dataset (pinned commit) via `/api/tafsir`, cached at the edge.
- iOS push needs the app added to the Home Screen; the `.ics` export works everywhere.

## What is not done

Madani-mushaf page-image layout, audio recitation, Google Calendar sync, chat re-planning (premium flag + stub only),
real billing. See `DECISIONS.md` §2.10.

## Contributing, security and licences

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Code is MIT ([LICENSE](LICENSE)); the bundled Quran text and
translations keep their own terms ([NOTICE.md](NOTICE.md)).

## Credits

Quran text and translations: Tanzil Project (tanzil.net). Tafsir: Al-Mukhtasar and others via spa5k/tafsir_api. Full list on the in-app `/credits` page.
