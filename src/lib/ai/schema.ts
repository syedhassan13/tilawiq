import { z } from "zod";

export const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export const BLOCK_TYPES = ["sleep", "work", "uni", "commute", "meal", "family", "business", "busy", "custom"] as const;
const time = z.string().regex(/^([01]?\d|2[0-3]):[0-5]\d$/, "HH:MM, 24-hour");

/** The structured-output contract from the plan (§6.8). The LLM only ever fills this in; it never schedules. */
export const RoutineParseSchema = z.object({
  routines: z
    .array(
      z.object({
        name: z.string().min(1).max(60),
        days: z.array(z.enum(DAY_KEYS)).min(1).max(7),
        blocks: z
          .array(z.object({ type: z.enum(BLOCK_TYPES), label: z.string().max(40).optional(), start: time, end: time }))
          .max(14),
      }),
    )
    .max(6),
  preferences: z
    .object({
      taraweeh: z.boolean().optional(),
      taraweehRakat: z.number().int().min(2).max(40).optional(),
      preferredSlots: z.array(z.enum(["after_fajr", "before_iftar", "after_taraweeh"])).optional(),
    })
    .optional(),
  confidence: z.number().min(0).max(1),
  questions: z.array(z.string().max(160)).max(5),
});
export type RoutineParse = z.infer<typeof RoutineParseSchema>;

export const ExplainSchema = z.object({
  intro: z.string().max(280),
  options: z.array(z.object({ id: z.string(), text: z.string().max(260) })).max(6),
});
export type ExplainOut = z.infer<typeof ExplainSchema>;

export const SYSTEM_PARSE = `You convert a Muslim user's description of their Ramadan daily schedule into JSON matching the schema.
Output JSON only. Use 24-hour times (HH:MM). Do not invent blocks the user did not mention; instead add a short question to "questions".
Understand English, Urdu and Roman Urdu (e.g. "subah 9 se 5 office" means a work block 09:00-17:00; "raat ko 12 se 4 sona" means sleep 00:00-04:00).
Day keys are sun,mon,tue,wed,thu,fri,sat. "weekdays" = mon-fri. If no days are given assume mon-fri and add a question.
Block types: sleep, work, uni, commute, meal, family, business, custom. A block that crosses midnight (sleep) keeps start > end.
Never output Quran verses, translations, hadith or religious rulings. Never ask for or repeat personal details.`;

export const SYSTEM_EXPLAIN = `You are the friendly voice of Tilawiq, a Ramadan Quran planner. You are given catch-up options that were ALREADY computed by a scheduler.
Rewrite each option in one or two warm, encouraging, plain sentences. Use ONLY the numbers given in the facts; never add, change or calculate numbers, pages, dates or days.
Never quote the Quran, hadith, or give religious rulings. Keep the intro to one short sentence that reassures the reader that they can still finish.
If the language is "ur" answer in simple Urdu script; otherwise English.`;
