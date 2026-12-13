/**
 * Vocabulary for the rule-based routine reader: English, Roman Urdu and Urdu script, with common misspellings.
 * Words are mapped to "concepts"; unknown words of 5+ letters are matched to the closest known word (typo tolerance).
 */
export type Concept =
  | "sleep" | "wake" | "tahajjud" | "sehri" | "iftar" | "fajr" | "dhuhr" | "asr" | "maghrib" | "isha" | "taraweeh" | "prayer" | "quran"
  | "uni" | "work" | "business" | "commute" | "depart" | "arrive" | "meal" | "family" | "gym" | "busy" | "sunrise" | "off";

const RAW: Record<Concept, string> = {
  sleep: "sleep sleeping slept sleeps asleep bed bedtime nap napping naps rest resting siesta qailula qaylula sona sota soti sote sonay soney sonaa soon neend nind سونا سوتا سوتی سوتے نیند آرام قیلولہ لیٹنا",
  wake: "wakeup wake woke woken waking awake awaken uthna uthta uthti uthte utha uthi uthun uthoon uthungi uthunga jagna jagta jagti jaagna jaagta jaagti jag jaag اٹھنا اٹھتا اٹھتی اٹھتے جاگنا جاگتا جاگتی",
  tahajjud: "tahajjud tahajud tahajjad tahajood tahajud tahujjud tahajjut tahaj tahajd tehajjud tehajud qiyam qiyaam qiyamullail تہجد قیام",
  sehri: "sehri sehar seher seheri sehry sahri sahar sehr sahoor suhoor suhur suhoor sehari sehree sahur سحری سحر",
  iftar: "iftar iftaar iftari iftaari aftar aftari aftaar iftaar افطار افطاری",
  fajr: "fajr fajar fajer fajir fajar fujr fajr faajr fazr fajaar فجر",
  dhuhr: "dhuhr zuhr zuhar zohar zohr duhr dhur dhohr zuhur zuhrr ظہر ظھر",
  asr: "asr asar assr asarr عصر",
  maghrib: "maghrib magrib maghreb magreb mughrib maghrab magribb مغرب",
  isha: "isha esha ishaa isha'a ishaa'a eshaa isa عشاء عشا عشاء",
  taraweeh: "taraweeh tarawih taraveeh traweeh taravi tarawi taraweh tarawee tarawehh تراویح",
  prayer: "namaz namaaz salah salat salaah prayer prayers pray prayed praying praya prayr nimaz نماز",
  quran: "quran qur'an koran quraan qoran tilawat tilawah tilaawat recite reciting recitation hifz قرآن قران تلاوت",
  uni: "uni university class classes lecture lectures college school campus padhai exam exams tuition tuitions tution academy madrasa madrassa madrasah study studies studying course lab labs semester یونیورسٹی کلاس کلاسز کالج اسکول پڑھائی ٹیوشن مدرسہ پڑھنا",
  business: "business shop dukan dukaan store market karobar karobaar bazaar bazar کاروبار دکان بازار",
  work: "work working works worked teach teaching teacher tutor tutoring job jobs office duty shift shifts kaam naukri nokri employment internship wfh دفتر نوکری ملازمت کام ڈیوٹی",
  commute: "commute commuting travel travelling traveling drive driving bus metro train rickshaw safar سفر",
  depart: "leave leaving depart departing nikalta nikalti nikalna nikalte nikal rawana روانہ نکلنا نکلتا",
  arrive: "reach reached arrive arrived arriving pahunch pahunchta pahunchti pohnch pohanch pahuncha pahunchna پہنچ پہنچنا پہنچتا",
  meal: "lunch dinner breakfast meal meals eat eating ate khana khata khati khaana khate nashta nashtah snack tea chai کھانا کھاتا کھاتی ناشتہ ناشتا چائے",
  family: "family kids children child bachay bachon bachey bachay parents cook cooking ghar home housework chores wife husband mom mother dad father ammi abbu گھر بچوں بچے خاندان امی ابو",
  gym: "gym workout exercise exercising walk walking jog jogging yoga cycling ورزش جم",
  busy: "errands errand shopping meeting meetings appointment doctor hospital visit visiting guests guest mehman mulaqat appointment ملاقات مہمان",
  sunrise: "sunrise ishraq ishraaq chasht duha اشراق چاشت",
  off: "off holiday leave-day chutti chhutti چھٹی",
};

const MAP = new Map<string, Concept>();
for (const [c, words] of Object.entries(RAW) as [Concept, string][]) for (const w of words.split(/\s+/)) if (w && !MAP.has(w)) MAP.set(w, c);
// ambiguous English words stay with their most common routine meaning
MAP.set("leave", "depart");

/** Words that must never be "corrected" into a vocabulary word. */
const NO_FUZZY = new Set(
  "while after before going start today hours about around other every night there where would could should these those their then than when what which where whose with from until till tomorrow morning evening afternoon weekday weekdays weekend weekends monday tuesday wednesday thursday friday saturday sunday daily start starts started ending ends early earlier later usually always sometimes minutes minute hour half quarter past noon midnight midday first second third again also teach teacher teaching beach sweep sheep steep shirt short clean learn phone bread break house hours people place places things thing which while".split(" "),
);

/** Optimal-string-alignment distance (insert, delete, substitute, swap neighbours), with an early exit. */
function osa(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

const FUZZY_KEYS = [...MAP.keys()].filter((k) => /^[a-z']+$/.test(k) && k.length >= 5);

const cache = new Map<string, Concept | null>();
export function conceptOf(token: string): Concept | null {
  const hit = MAP.get(token);
  if (hit) return hit;
  if (cache.has(token)) return cache.get(token)!;
  let out: Concept | null = null;
  if (/^[a-z']+$/.test(token) && token.length >= 5 && !NO_FUZZY.has(token)) {
    const max = token.length >= 8 ? 2 : 1;
    let best = max + 1;
    for (const k of FUZZY_KEYS) {
      const dist = osa(token, k, max);
      if (dist < best) {
        best = dist;
        out = MAP.get(k)!;
        if (dist === 0) break;
      }
    }
  }
  cache.set(token, out);
  return out;
}

/** Number words (English + Roman Urdu) used in clock times, e.g. "four thirty", "char baje". */
export const NUM_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  ek: 1, aik: 1, do: 2, teen: 3, char: 4, chaar: 4, panch: 5, paanch: 5, chhe: 6, che: 6, chay: 6, chah: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, bara: 12,
  ایک: 1, دو: 2, تین: 3, چار: 4, پانچ: 5, چھ: 6, سات: 7, آٹھ: 8, نو: 9, دس: 10, گیارہ: 11, بارہ: 12,
};
export const MIN_WORDS: Record<string, number> = { five: 5, ten: 10, fifteen: 15, twenty: 20, "twenty five": 25, thirty: 30, "thirty five": 35, forty: 40, "forty five": 45, fifty: 50, "fifty five": 55, "oh five": 5 };
