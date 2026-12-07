import { describe, expect, it } from "vitest";
import { applyEnvFallbacks } from "@/lib/env-fallbacks.mjs";

describe("applyEnvFallbacks", () => {
  it("takes the migration URL from the Neon integration's names", () => {
    expect(applyEnvFallbacks({ DATABASE_URL_UNPOOLED: "direct" }).DIRECT_URL).toBe("direct");
    expect(applyEnvFallbacks({ POSTGRES_URL_NON_POOLING: "direct2" }).DIRECT_URL).toBe("direct2");
  });

  it("never overrides values that are set", () => {
    const env = applyEnvFallbacks({
      DIRECT_URL: "mine",
      DATABASE_URL_UNPOOLED: "theirs",
      NEXTAUTH_URL: "https://custom.example",
      VERCEL_ENV: "production",
      VERCEL_PROJECT_PRODUCTION_URL: "app.vercel.app",
    });
    expect(env.DIRECT_URL).toBe("mine");
    expect(env.NEXTAUTH_URL).toBe("https://custom.example");
  });

  it("uses the production domain for sign-in on Vercel production only", () => {
    expect(applyEnvFallbacks({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "app.vercel.app" }).NEXTAUTH_URL).toBe(
      "https://app.vercel.app"
    );
    expect(applyEnvFallbacks({ VERCEL_ENV: "preview", VERCEL_PROJECT_PRODUCTION_URL: "app.vercel.app" })).not.toHaveProperty("NEXTAUTH_URL");
  });

  it("leaves names unset rather than writing 'undefined'", () => {
    expect(applyEnvFallbacks({})).toEqual({});
  });
});
