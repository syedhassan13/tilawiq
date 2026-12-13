# Contributing

Thanks for helping make Tilawiq better.

## Setup

```bash
npm install
cp .env.example .env.local   # all keys optional
npm run dev
```

## Before opening a PR

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

## Ground rules

- **The scheduler stays deterministic.** All planning maths lives in `src/lib/engine/` (pure TypeScript, no I/O, no clock,
  no React). Any change there needs unit tests. LLMs may turn text into structured data or explain options, but they never produce
  numbers that end up in a schedule.
- **Quran text is never edited.** It is regenerated from the verbatim Tanzil files with `npm run data`.
- Keep commits focused and use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `ci:`).
- Record non-obvious decisions in `DECISIONS.md`.
