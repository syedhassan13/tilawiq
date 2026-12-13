import { describe, expect, it } from "vitest";
import { bearer, clientIp, isAllowedPushEndpoint, safeEqual, safeNextPath } from "@/lib/security";
import { isPushSub } from "@/lib/push";

const req = (h: Record<string, string>) => new Request("https://x.test/", { headers: h });

describe("redirect target after login", () => {
  it("keeps the app's own paths", () => {
    expect(safeNextPath("/today")).toBe("/today");
    expect(safeNextPath("/plan?day=3")).toBe("/plan?day=3");
  });
  it("refuses other websites in every disguise", () => {
    for (const bad of ["https://evil.com", "//evil.com", "/" + String.fromCharCode(92) + "evil.com", "javascript:alert(1)", "evil.com", "/ok" + String.fromCharCode(10) + "Header: x", "http://localhost"]) {
      expect(safeNextPath(bad)).toBe("/today");
    }
    expect(safeNextPath(null, "/login")).toBe("/login");
    expect(safeNextPath("/" + "a".repeat(300))).toBe("/today");
  });
});

describe("push endpoints (the server posts to them, so only real push services)", () => {
  it("allows the browsers' push services", () => {
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://web.push.apple.com/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=abc")).toBe(true);
  });
  it("refuses anything that could point the server somewhere else", () => {
    for (const bad of [
      "http://fcm.googleapis.com/x",
      "https://169.254.169.254/latest/meta-data",
      "https://localhost/x",
      "https://127.0.0.1/x",
      "https://evil.com/fcm.googleapis.com",
      "https://fcm.googleapis.com.evil.com/x",
      "https://user:pw@fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "not a url",
    ]) {
      expect(isAllowedPushEndpoint(bad)).toBe(false);
    }
  });
  it("a subscription needs an allowed endpoint", () => {
    const keys = { p256dh: "a", auth: "b" };
    expect(isPushSub({ endpoint: "https://fcm.googleapis.com/x", keys })).toBe(true);
    expect(isPushSub({ endpoint: "https://internal.example/x", keys })).toBe(false);
  });
});

describe("request helpers", () => {
  it("reads the platform's client address, not a value the caller can add", () => {
    expect(clientIp(req({ "x-vercel-forwarded-for": "1.2.3.4", "x-forwarded-for": "9.9.9.9, 1.2.3.4" }))).toBe("1.2.3.4");
    expect(clientIp(req({ "x-forwarded-for": "9.9.9.9, 1.2.3.4" }))).toBe("1.2.3.4"); // the proxy appends the real one last
    expect(clientIp(req({}))).toBe("local");
  });
  it("compares secrets safely", () => {
    expect(safeEqual("Bearer abc", "Bearer abc")).toBe(true);
    expect(safeEqual("Bearer abc", "Bearer abd")).toBe(false);
    expect(safeEqual("short", "longer value")).toBe(false);
  });
  it("reads a bearer token", () => {
    expect(bearer(req({ authorization: "Bearer tok123" }))).toBe("tok123");
    expect(bearer(req({ authorization: "Basic xyz" }))).toBeNull();
    expect(bearer(req({}))).toBeNull();
  });
});
