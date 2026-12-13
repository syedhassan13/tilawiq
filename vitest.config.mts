import { defineConfig, loadEnv } from "vite";
import path from "node:path";

export default defineConfig(({ mode }) => ({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // .env.local is read so the optional Supabase integration test can run locally; CI has no keys and skips it
    env: loadEnv(mode, process.cwd(), ""),
  },
}));
