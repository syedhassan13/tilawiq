import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Reem_Kufi, Amiri, Amiri_Quran, Noto_Nastaliq_Urdu } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { AppProviders } from "@/components/app-providers";
import "./globals.css";

// Self-hosted at build time by next/font, so the app keeps its type offline.
const ui = Instrument_Sans({ variable: "--font-ui", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const head = Reem_Kufi({ variable: "--font-head", subsets: ["latin", "arabic"], weight: ["400", "500", "600", "700"] });
const amiri = Amiri({ variable: "--font-amiri", subsets: ["arabic", "latin"], weight: ["400", "700"] });
const quran = Amiri_Quran({ variable: "--font-quran", subsets: ["arabic"], weight: "400" });
const nastaliq = Noto_Nastaliq_Urdu({ variable: "--font-nastaliq", subsets: ["arabic"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "Tilawiq — Your Quran, Your Routine, Your Journey",
  description:
    "Tilawiq is an AI planner that fits a full Quran completion into your real Ramadan routine and re-plans automatically whenever life gets in the way.",
  applicationName: "Tilawiq",
  appleWebApp: { capable: true, title: "Tilawiq", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/brand/tilawiq-favicon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/icon-180.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#1F3B73",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${ui.variable} ${head.variable} ${amiri.variable} ${quran.variable} ${nastaliq.variable} h-full antialiased`}>
      <body className="min-h-full">
        <AppProviders>{children}</AppProviders>
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
