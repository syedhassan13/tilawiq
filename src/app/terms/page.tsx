import Link from "next/link";

export const metadata = { title: "Terms of Use · Tilawiq" };

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-10 text-sm leading-relaxed text-cream">
      <Link href="/" className="text-gold underline underline-offset-2">← Tilawiq</Link>
      <h1 className="font-display text-3xl">Terms of Use</h1>
      <p className="text-muted-foreground">Last updated: 13 December 2026.</p>
      <ul className="list-disc space-y-2 ps-5">
        <li>Tilawiq is a free planning aid for reading the Quran in Ramadan. It is provided “as is”, without warranty.</li>
        <li>Schedules and time estimates are suggestions based on what you tell us. Prayer times are calculated and may differ slightly from your local masjid; use the adjustment controls in Settings to match them.</li>
        <li>The Quran text is shown verbatim as supplied by the Tanzil Project. Translations and tafsir are third-party works and are provided for study, not as religious rulings.</li>
        <li>You are responsible for your account credentials. Please do not misuse the service or attempt to access other people&apos;s data.</li>
        <li>The source code is open under the MIT licence; the Quran content keeps its own terms (see the <Link href="/credits" className="text-gold underline">credits</Link>).</li>
      </ul>
    </main>
  );
}
