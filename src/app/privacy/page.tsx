import Link from "next/link";

export const metadata = { title: "Privacy Policy · Tilawiq" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-10 text-sm leading-relaxed text-ink">
      <Link href="/" className="text-vermillion underline underline-offset-2">← Tilawiq</Link>
      <h1 className="font-display text-[27px] leading-[1.1]">Privacy Policy</h1>
      <p className="text-ink-muted">Last updated: 13 December 2026. Tilawiq is a free reading planner built for a hackathon; this page explains what it stores in plain language.</p>

      <h2 className="font-display text-xl">What we store</h2>
      <ul className="list-disc space-y-1 ps-5">
        <li><b>Without an account:</b> everything (your routine, plan, reading progress, settings) stays in this browser&apos;s storage. Nothing is sent to us.</li>
        <li><b>With an account:</b> your email address, display name, routines, reading plan, reading progress, settings and reminder preferences are stored in our database (Supabase) so they follow you across devices. Each row is protected so that only you can read it.</li>
        <li><b>Reminders:</b> if you turn on push notifications, your browser&apos;s push subscription (an anonymous endpoint address) is stored to deliver them.</li>
      </ul>

      <h2 className="font-display text-xl">AI features</h2>
      <p>If you use “describe my routine”, the text you type is sent to a language-model provider (Groq) to turn it into a structured routine. We remove your name and email first and never send reading history. If no provider is available, a built-in parser handles it on our server instead. The AI never decides your schedule; that is plain calculation.</p>

      <h2 className="font-display text-xl">What we do not do</h2>
      <p>We do not sell data, show ads, or track you across other sites. We do not collect your location: prayer times are calculated on your device from the city you choose.</p>

      <h2 className="font-display text-xl">Third parties</h2>
      <p>Hosting: Vercel. Database and sign-in: Supabase. Optional AI: Groq. Tafsir text is fetched from a public GitHub dataset through our server. Quran text and translations come from the Tanzil Project.</p>

      <h2 className="font-display text-xl">Your choices</h2>
      <p>You can erase this device&apos;s data in Settings → Data, sign out to clear the local copy, and delete your account and everything linked to it yourself in Settings → Data → “Delete my account and cloud data”. That erases your plans, routines, progress and reminders from our database straight away. To report a security problem, see /.well-known/security.txt.</p>
    </main>
  );
}
