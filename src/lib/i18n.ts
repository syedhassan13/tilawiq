"use client";
import { useStore } from "./store";

type Dict = Record<string, string>;
const en: Dict = {
  today: "Today", plan: "Plan", reader: "Reader", progress: "Progress", more: "More", namaz: "Namaz", routine: "Routine",
  next_session: "Next session", start_reading: "Start reading", read_in_mushaf: "I read in my Mushaf",
  today_target: "Today's target", pages: "pages", min: "min", day: "Day", of30: "of 30",
  behind: "You're behind", catch_up: "Catch up", busy_day: "Busy day?", streak: "Streak", days: "days",
  khatm_map: "Khatm map", badges: "Badges", goal: "Goal", routines: "Routines", settings: "Settings",
  mark_read: "Mark as read", feasibility: "Feasibility", load: "Load", on_track: "On track",
  start: "Start", tagline: "Your Quran, Your Routine, Your Journey.", try_demo: "Try the demo", get_started: "Get started",
  reminders: "Reminders", export_cal: "Add to calendar (.ics)", language: "Language", welcome: "As-salamu alaykum",
};
const ur: Dict = {
  today: "آج", plan: "منصوبہ", reader: "قرآن", progress: "پیش رفت", more: "مزید", namaz: "نماز", routine: "معمول",
  next_session: "اگلی نشست", start_reading: "تلاوت شروع کریں", read_in_mushaf: "میں نے اپنے مصحف سے پڑھا",
  today_target: "آج کا ہدف", pages: "صفحات", min: "منٹ", day: "دن", of30: "از ۳۰",
  behind: "آپ پیچھے ہیں", catch_up: "پورا کریں", busy_day: "مصروف دن؟", streak: "تسلسل", days: "دن",
  khatm_map: "ختم کا نقشہ", badges: "اعزازات", goal: "ہدف", routines: "معمولات", settings: "ترتیبات",
  mark_read: "پڑھا ہوا نشان زد کریں", feasibility: "قابلِ عمل ہونا", load: "بوجھ", on_track: "درست رفتار",
  start: "شروع", tagline: "آپ کا قرآن، آپ کا معمول، آپ کا سفر۔", try_demo: "ڈیمو آزمائیں", get_started: "شروع کریں",
  reminders: "یاد دہانی", export_cal: "کیلنڈر میں شامل کریں (.ics)", language: "زبان", welcome: "السلام علیکم",
};

export const dicts = { en, ur };
export function useT() {
  const lang = useStore((s) => s.profile.uiLang);
  return (k: keyof typeof en | string) => (dicts[lang] as Dict)[k] ?? en[k] ?? k;
}
export const useUiLang = () => useStore((s) => s.profile.uiLang);
