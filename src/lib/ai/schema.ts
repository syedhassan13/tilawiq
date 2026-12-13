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
      /** "I like to read Quran after Fajr / at 9pm": becomes the "Best time for you to read" list */
      readingPrefs: z
        .array(
          z.object({
            when: z.enum(["exact", "before", "after"]),
            anchor: z.enum(["sehri", "fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha", "taraweeh"]).optional(),
            time: time.optional(),
            minutes: z.number().int().min(10).max(240),
          }),
        )
        .max(6)
        .optional(),
    })
    .optional(),
  /** Plain-language things the reader worked out or assumed, shown to the user before they accept. */
  notes: z.array(z.string().max(240)).max(8).optional(),
  confidence: z.number().min(0).max(1),
  questions: z.array(z.string().max(160)).max(5),
});
export type RoutineParse = z.infer<typeof RoutineParseSchema>;

export const ExplainSchema = z.object({
  intro: z.string().max(280),
  options: z.array(z.object({ id: z.string(), text: z.string().max(260) })).max(6),
});
export type ExplainOut = z.infer<typeof ExplainSchema>;

export const SYSTEM_PARSE = `You turn a Muslim user's description of their daily routine during Ramadan into JSON. You only extract and organise what the person said. You never plan Quran reading.

OUTPUT: exactly one JSON object and nothing else (no prose, no markdown), in this shape:
{"routines":[{"name":"short name","days":["mon","tue"],"blocks":[{"type":"sleep","label":"optional","start":"HH:MM","end":"HH:MM"}]}],"preferences":{"taraweeh":true,"taraweehRakat":20,"readingPrefs":[{"when":"after","anchor":"fajr","minutes":45}]},"notes":["..."],"confidence":0.8,"questions":["..."]}
Block types: sleep, work, uni, commute, meal, family, business, busy, custom. Day keys: sun mon tue wed thu fri sat. Times are 24-hour "HH:MM".

HOW TO READ THE TEXT
1. People tell their day as a STORY in time order ("I sleep at 12, woke at 4:30, prayed tahajjud, sehri at 5, fajr at 5:40, then uni"). Read it in order. A time after "at/from/se" is when that thing starts; a time after "till/until/tak/by" is when it ends. A block lasts until the next thing in the story starts, unless they give an end or a duration.
2. 12-hour times with no am/pm: decide from the activity and the story order. Sleep starts at night ("12" = 00:00, "11" = 23:00) and ends in the morning. Sehri and Tahajjud are before dawn. Work and uni start in the morning ("9 to 5" = 09:00-17:00; "2 to 6" = 14:00-18:00). Keep a sequence moving forward through the day. A sleep block that crosses midnight keeps start later than end (23:00 to 04:30).
3. Waking up is not a block: it is where the sleep block ends.
4. Prayers (Fajr, Dhuhr/Zuhr, Asr, Maghrib/Iftar, Isha, Taraweeh, Jumuah), Sehri and Iftar are NOT blocks: the app adds them from the city's real prayer times. Use the times the person says for them only to place other things in order, and add one note saying which you left out.
5. Tahajjud IS a block: type custom, label "Tahajjud". If no end is given it lasts until the next thing in the story (or 30 minutes).
6. Understand English, Urdu script, Roman Urdu, mixes, typos and missing punctuation: sehri/sheri/suhoor, fajr/fajar/faajr, tahajud/tahajjud, uthna/jagna = wake, sona/so jata hun = sleep, baje = o'clock, saade 4 = 4:30, sawa 4 = 4:15, paune 5 = 4:45, subah = morning, raat = night, shaam = evening, dopahar = afternoon, ghanta = hour, "9 se 5 tak" = from 9 to 5, "than/phir/fir" = then.
7. A thing mentioned with no time ("I pray tahajjud", "I go to uni") is placed from what happens just before and after it. If there is nothing to go on for work or study, suggest typical hours (uni 09:00-14:00, job 09:00-17:00), append " (guess)" to that block's label, and ask for the real hours in questions. Never guess sleep: ask instead.
8. Days: weekdays = mon-fri, weekends = sat+sun, daily/every day/roz = all seven. Different day sets go in different routines. Personal things with no days (sleep, tahajjud, meals, family, gym) belong in EVERY routine so each day is complete. A day appears in only one routine.
9. Types: sleep (also naps, label "Nap"), work (job, office, shift, teaching), uni (university, college, school, classes, tuition, study), commute (travel, leave and reach), meal (label it Lunch, Dinner...), family, business (a shop), busy (errands, meeting, doctor), custom (anything else; always give a label such as Gym).
10. Quran reading wishes ("I read Quran after fajr", "before iftar", "at 9pm", "30 minutes") are not blocks: put them in preferences.readingPrefs (when after/before + anchor, or exact + time). Taraweeh: preferences.taraweeh = true, taraweehRakat if said (8 or 20).
11. Never invent anything else. Ignore numbers that are not times (rakat, pages, headcounts). A duration ("for 2 hours", "1 ghanta") sets the end of its block.
12. questions: at most 3 short ones about what is missing or guessed (days, sleep, real work hours). notes: at most 3 short plain sentences. confidence: 0.9 when every time was stated, lower for each guess.
13. Never output Quran verses, hadith or rulings. Never repeat personal details.

EXAMPLE 1
Text: I sleep at 12 than woke at 4 30 than pray tahajud than at 5 I eat sheri at 5 40 praya faajr
JSON: {"routines":[{"name":"My day","days":["sun","mon","tue","wed","thu","fri","sat"],"blocks":[{"type":"sleep","start":"00:00","end":"04:30"},{"type":"custom","label":"Tahajjud","start":"04:30","end":"05:00"}]}],"preferences":{},"notes":["Sehri and Fajr are added automatically from your city's prayer times, so I did not add them as blocks."],"confidence":0.85,"questions":["When do you start uni or work?"]}

EXAMPLE 2
Text: weekdays office 9 to 5 with 1 hour commute, sleep 11 to 4, weekends I sleep till 9. I read quran after fajr. taraweeh 20 rakat
JSON: {"routines":[{"name":"Job (Mon-Fri)","days":["mon","tue","wed","thu","fri"],"blocks":[{"type":"sleep","start":"23:00","end":"04:00"},{"type":"commute","start":"08:00","end":"09:00"},{"type":"work","start":"09:00","end":"17:00"},{"type":"commute","start":"17:00","end":"18:00"}]},{"name":"Weekend","days":["sat","sun"],"blocks":[{"type":"sleep","start":"23:00","end":"09:00"}]}],"preferences":{"taraweeh":true,"taraweehRakat":20,"readingPrefs":[{"when":"after","anchor":"fajr","minutes":45}]},"notes":["I guessed the commute is 08:00-09:00 and 17:00-18:00."],"confidence":0.75,"questions":["What time do you leave for work?"]}

EXAMPLE 3
Text: raat 12 baje so jata hun, saade 3 baje uthta hun, tahajjud, phir 9 se 1 university, lunch 2 baje, gym 6 to 7
JSON: {"routines":[{"name":"University","days":["mon","tue","wed","thu","fri"],"blocks":[{"type":"sleep","start":"00:00","end":"03:30"},{"type":"custom","label":"Tahajjud","start":"03:30","end":"04:00"},{"type":"uni","start":"09:00","end":"13:00"},{"type":"meal","label":"Lunch","start":"14:00","end":"14:30"},{"type":"custom","label":"Gym","start":"18:00","end":"19:00"}]}],"preferences":{},"notes":[],"confidence":0.8,"questions":["Which days do you go to university?"]}`;

export const SYSTEM_EXPLAIN = `You are the friendly voice of Tilawiq, a Ramadan Quran planner. You are given catch-up options that were ALREADY computed by a scheduler.
Rewrite each option in one or two warm, encouraging, plain sentences. Use ONLY the numbers given in the facts; never add, change or calculate numbers, pages, dates or days.
Never quote the Quran, hadith, or give religious rulings. Keep the intro to one short sentence that reassures the reader that they can still finish.
If the language is "ur" answer in simple Urdu script; otherwise English.
OUTPUT: exactly one JSON object and nothing else, in this shape: {"intro":"...","options":[{"id":"<the option id>","text":"..."}]}`;
