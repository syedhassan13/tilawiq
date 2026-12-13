import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from "adhan";
import type { PrayerMinutes } from "./engine/types";

export interface City {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  tz: string;
  /** State / province, to tell apart cities that share a name. */
  region?: string;
  /** ISO 3166-1 alpha-2 country code. */
  cc?: string;
}

export const CITIES: City[] = [
  { id: "karachi", name: "Karachi", country: "Pakistan", lat: 24.8607, lng: 67.0011, tz: "Asia/Karachi", cc: "PK" },
  { id: "lahore", name: "Lahore", country: "Pakistan", lat: 31.5204, lng: 74.3587, tz: "Asia/Karachi", cc: "PK" },
  { id: "islamabad", name: "Islamabad", country: "Pakistan", lat: 33.6844, lng: 73.0479, tz: "Asia/Karachi", cc: "PK" },
  { id: "peshawar", name: "Peshawar", country: "Pakistan", lat: 34.0151, lng: 71.5249, tz: "Asia/Karachi", cc: "PK" },
  { id: "quetta", name: "Quetta", country: "Pakistan", lat: 30.1798, lng: 66.975, tz: "Asia/Karachi", cc: "PK" },
  { id: "faisalabad", name: "Faisalabad", country: "Pakistan", lat: 31.4504, lng: 73.135, tz: "Asia/Karachi", cc: "PK" },
  { id: "multan", name: "Multan", country: "Pakistan", lat: 30.1575, lng: 71.5249, tz: "Asia/Karachi", cc: "PK" },
  { id: "dhaka", name: "Dhaka", country: "Bangladesh", lat: 23.8103, lng: 90.4125, tz: "Asia/Dhaka", cc: "BD" },
  { id: "delhi", name: "Delhi", country: "India", lat: 28.6139, lng: 77.209, tz: "Asia/Kolkata", cc: "IN" },
  { id: "dubai", name: "Dubai", country: "UAE", lat: 25.2048, lng: 55.2708, tz: "Asia/Dubai", cc: "AE" },
  { id: "riyadh", name: "Riyadh", country: "Saudi Arabia", lat: 24.7136, lng: 46.6753, tz: "Asia/Riyadh", cc: "SA" },
  { id: "london", name: "London", country: "UK", lat: 51.5074, lng: -0.1278, tz: "Europe/London", cc: "GB" },
  { id: "toronto", name: "Toronto", country: "Canada", lat: 43.6532, lng: -79.3832, tz: "America/Toronto", cc: "CA" },
  { id: "newyork", name: "New York", country: "USA", lat: 40.7128, lng: -74.006, tz: "America/New_York", cc: "US" },
];

export type PrayerName = "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";
export type PrayerAdjust = Partial<Record<PrayerName, number>>;

export type CalcMethod = "Karachi" | "MuslimWorldLeague" | "UmmAlQura" | "Egyptian" | "NorthAmerica" | "Dubai" | "Kuwait" | "Qatar" | "Singapore" | "Turkey" | "Tehran" | "MoonsightingCommittee";
export type MadhabId = "Hanafi" | "Shafi";

export const METHOD_LABEL: Record<CalcMethod, string> = {
  Karachi: "Karachi (Univ. of Islamic Sciences)",
  MuslimWorldLeague: "Muslim World League",
  UmmAlQura: "Umm al-Qura (Makkah)",
  Egyptian: "Egyptian General Authority",
  NorthAmerica: "ISNA (North America)",
  Dubai: "Dubai",
  Kuwait: "Kuwait",
  Qatar: "Qatar",
  Singapore: "Singapore / Malaysia / Indonesia",
  Turkey: "Diyanet (Turkey)",
  Tehran: "Tehran (Univ. of Geophysics)",
  MoonsightingCommittee: "Moonsighting Committee",
};
export const METHODS = Object.keys(METHOD_LABEL) as CalcMethod[];

const M = (m: CalcMethod, ...cc: string[]) => cc.map((c) => [c, m] as const);
const METHOD_BY_COUNTRY = new Map<string, CalcMethod>([
  ...M("Karachi", "PK", "IN", "BD", "AF", "LK", "NP"),
  ...M("UmmAlQura", "SA", "BH", "OM", "YE"),
  ...M("Dubai", "AE"),
  ...M("Kuwait", "KW"),
  ...M("Qatar", "QA"),
  ...M("Egyptian", "EG", "SD", "SY", "IQ", "LB", "JO", "PS", "LY"),
  ...M("Turkey", "TR"),
  ...M("Tehran", "IR"),
  ...M("Singapore", "SG", "MY", "ID", "BN"),
  ...M("NorthAmerica", "US", "CA"),
]);
const HANAFI_COUNTRIES = new Set(["PK", "IN", "BD", "AF", "LK", "NP", "TR", "UZ", "TJ", "KG", "KZ", "TM", "AZ"]);

/** Sensible defaults for a country: calculation method and Asr (the person can always change both). */
export const defaultsForCountry = (cc?: string): { method: CalcMethod; madhab: MadhabId } => ({
  method: (cc && METHOD_BY_COUNTRY.get(cc)) || "MuslimWorldLeague",
  madhab: cc && HANAFI_COUNTRIES.has(cc) ? "Hanafi" : "Shafi",
});

export interface PrayerOptions {
  method?: CalcMethod;
  madhab?: MadhabId;
  adjust?: PrayerAdjust;
}

function minutesInZone(d: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour")!.value);
  const m = Number(parts.find((p) => p.type === "minute")!.value);
  return h * 60 + m;
}

/** On-device prayer times (adhan, no network). Defaults: Karachi method, Hanafi Asr. Minutes since local midnight in the city's zone. */
export function prayerMinutes(isoDate: string, city: City, opts: PrayerOptions = {}): PrayerMinutes {
  const [y, m, d] = isoDate.split("-").map(Number);
  const params = CalculationMethod[opts.method ?? "Karachi"]();
  const coords = new Coordinates(city.lat, city.lng);
  params.highLatitudeRule = HighLatitudeRule.recommended(coords);
  params.madhab = (opts.madhab ?? "Hanafi") === "Hanafi" ? Madhab.Hanafi : Madhab.Shafi;
  if (opts.adjust) Object.assign(params.adjustments, opts.adjust);
  const t = new PrayerTimes(coords, new Date(y, m - 1, d), params);
  const z = (x: Date) => minutesInZone(x, city.tz);
  return { fajr: z(t.fajr), sunrise: z(t.sunrise), dhuhr: z(t.dhuhr), asr: z(t.asr), maghrib: z(t.maghrib), isha: z(t.isha) };
}

export const cityById = (id: string) => CITIES.find((c) => c.id === id) ?? CITIES[0];
/** The person's city: the one picked from the world list, or a built-in one for older saved plans. */
export const cityOf = (p: { city?: City | null; cityId: string }): City => p.city ?? cityById(p.cityId);
export const cityLabel = (c: City) => [c.name, c.region && c.region !== c.name ? c.region : "", c.country].filter(Boolean).join(", ");

// ---------------------------------------------------------------- world city list (public/geo, built from GeoNames)
export interface Country {
  cc: string;
  name: string;
  count: number;
}
let countriesCache: Promise<Country[]> | null = null;
export function loadCountries(): Promise<Country[]> {
  countriesCache ??= fetch("/geo/countries.json")
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("countries"))))
    .then((l: { c: string; n: string; k: number }[]) => l.map((x) => ({ cc: x.c, name: x.n, count: x.k })))
    .catch((e) => {
      countriesCache = null;
      throw e;
    });
  return countriesCache;
}
const cityCache = new Map<string, Promise<City[]>>();
/** Cities (population 15,000+) of a country, biggest first. */
export function loadCities(country: Country): Promise<City[]> {
  let p = cityCache.get(country.cc);
  if (!p) {
    p = fetch(`/geo/${country.cc}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("cities"))))
      .then((d: { tz: string[]; c: [string, string, number, number, number][] }) =>
        d.c.map(([name, region, lat, lng, tz]) => ({ id: `${country.cc}-${name}-${lat.toFixed(2)}-${lng.toFixed(2)}`, name, region: region || undefined, country: country.name, cc: country.cc, lat, lng, tz: d.tz[tz] })),
      )
      .catch((e) => {
        cityCache.delete(country.cc);
        throw e;
      });
    cityCache.set(country.cc, p);
  }
  return p;
}

/** Sehri ends at Fajr and the fast is broken at Maghrib; this is the full day sheet used by the timetable views. */
export interface DayTimes extends PrayerMinutes {
  date: string;
  dayNo: number;
  weekday: number;
  /** = fajr: the last moment to finish the pre-dawn meal. */
  sehri: number;
  /** = maghrib: time to break the fast. */
  iftar: number;
}
export function ramadanTimes(startDate: string, city: City, opts: PrayerOptions, days = 30): DayTimes[] {
  const out: DayTimes[] = [];
  const base = new Date(`${startDate}T12:00:00Z`).getTime();
  for (let i = 0; i < days; i++) {
    const dt = new Date(base + i * 86400000);
    const date = dt.toISOString().slice(0, 10);
    const p = prayerMinutes(date, city, opts);
    out.push({ ...p, date, dayNo: i + 1, weekday: dt.getUTCDay(), sehri: p.fajr, iftar: p.maghrib });
  }
  return out;
}
