import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";
import type { PrayerMinutes } from "./engine/types";

export interface City {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  tz: string;
}

export const CITIES: City[] = [
  { id: "karachi", name: "Karachi", country: "Pakistan", lat: 24.8607, lng: 67.0011, tz: "Asia/Karachi" },
  { id: "lahore", name: "Lahore", country: "Pakistan", lat: 31.5204, lng: 74.3587, tz: "Asia/Karachi" },
  { id: "islamabad", name: "Islamabad", country: "Pakistan", lat: 33.6844, lng: 73.0479, tz: "Asia/Karachi" },
  { id: "peshawar", name: "Peshawar", country: "Pakistan", lat: 34.0151, lng: 71.5249, tz: "Asia/Karachi" },
  { id: "quetta", name: "Quetta", country: "Pakistan", lat: 30.1798, lng: 66.975, tz: "Asia/Karachi" },
  { id: "faisalabad", name: "Faisalabad", country: "Pakistan", lat: 31.4504, lng: 73.135, tz: "Asia/Karachi" },
  { id: "multan", name: "Multan", country: "Pakistan", lat: 30.1575, lng: 71.5249, tz: "Asia/Karachi" },
  { id: "dhaka", name: "Dhaka", country: "Bangladesh", lat: 23.8103, lng: 90.4125, tz: "Asia/Dhaka" },
  { id: "delhi", name: "Delhi", country: "India", lat: 28.6139, lng: 77.209, tz: "Asia/Kolkata" },
  { id: "dubai", name: "Dubai", country: "UAE", lat: 25.2048, lng: 55.2708, tz: "Asia/Dubai" },
  { id: "riyadh", name: "Riyadh", country: "Saudi Arabia", lat: 24.7136, lng: 46.6753, tz: "Asia/Riyadh" },
  { id: "london", name: "London", country: "UK", lat: 51.5074, lng: -0.1278, tz: "Europe/London" },
  { id: "toronto", name: "Toronto", country: "Canada", lat: 43.6532, lng: -79.3832, tz: "America/Toronto" },
  { id: "newyork", name: "New York", country: "USA", lat: 40.7128, lng: -74.006, tz: "America/New_York" },
];

export type PrayerName = "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";
export type PrayerAdjust = Partial<Record<PrayerName, number>>;

export interface PrayerOptions {
  method?: "Karachi" | "MuslimWorldLeague" | "UmmAlQura" | "Egyptian" | "NorthAmerica" | "Dubai";
  madhab?: "Hanafi" | "Shafi";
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
  params.madhab = (opts.madhab ?? "Hanafi") === "Hanafi" ? Madhab.Hanafi : Madhab.Shafi;
  if (opts.adjust) Object.assign(params.adjustments, opts.adjust);
  const t = new PrayerTimes(new Coordinates(city.lat, city.lng), new Date(y, m - 1, d), params);
  const z = (x: Date) => minutesInZone(x, city.tz);
  return { fajr: z(t.fajr), sunrise: z(t.sunrise), dhuhr: z(t.dhuhr), asr: z(t.asr), maghrib: z(t.maghrib), isha: z(t.isha) };
}

export const cityById = (id: string) => CITIES.find((c) => c.id === id) ?? CITIES[0];
