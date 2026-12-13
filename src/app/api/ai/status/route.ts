import { NextResponse } from "next/server";
import { providerChain, premiumEnabled } from "@/lib/ai/providers";

/** Which AI providers are configured (booleans only - never the keys). */
export async function GET() {
  return NextResponse.json({ providers: providerChain("premium").map((p) => p.name), premiumFlag: premiumEnabled(), fallback: "rules" });
}
