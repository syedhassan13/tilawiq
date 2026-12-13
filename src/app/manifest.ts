import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tilawiq — Ramadan Quran Planner",
    short_name: "Tilawiq",
    description: "Your Quran, Your Routine, Your Journey. A Ramadan Quran completion planner that fits your real day.",
    start_url: "/today",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F3EBDA",
    theme_color: "#1F3B73",
    categories: ["lifestyle", "education", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Today's reading", url: "/today" }, { name: "Reader", url: "/reader" }],
  };
}
