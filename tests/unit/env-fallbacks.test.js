import { describe, expect, it } from "vitest";
import { applyEnvFallbacks, tidyUrl, tidyValue, urlOptions } from "@/lib/env-fallbacks.mjs";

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

describe("pasted values", () => {
  it("strips quotes and spaces left over from a .env line", () => {
    expect(tidyValue('"postgresql://u:p@host/db?sslmode=require"')).toBe("postgresql://u:p@host/db?sslmode=require");
    expect(tidyValue("  'abc'  ")).toBe("abc");
    expect(tidyValue('postgresql://u:p@host/db?connect_timeout=15"')).toBe("postgresql://u:p@host/db?connect_timeout=15");
    expect(tidyValue("already-clean")).toBe("already-clean");
  });

  it("tidies the database and sign-in settings", () => {
    const env = applyEnvFallbacks({ DATABASE_URL: ' "pg://a" ', DIRECT_URL: '"pg://b"', NEXTAUTH_SECRET: ' "s3cret" ' });
    expect(env).toMatchObject({ DATABASE_URL: "pg://a", DIRECT_URL: "pg://b", NEXTAUTH_SECRET: "s3cret" });
  });
});

describe("tidyUrl", () => {
  const base = "postgresql://u:p@ep-x.neon.tech/oneflow";
  it("drops debris after a quote, space or line break", () => {
    expect(tidyUrl(`${base}?sslmode=require&connect_timeout=15"\r\nDIRECT_URL="x"`)).toBe(`${base}?sslmode=require&connect_timeout=15`);
    expect(tidyUrl(`"${base}?sslmode=require" `)).toBe(`${base}?sslmode=require`);
  });

  it("repairs or removes broken numeric options", () => {
    expect(tidyUrl(`${base}?sslmode=require&connect_timeout=`)).toBe(`${base}?sslmode=require`);
    expect(tidyUrl(`${base}?connect_timeout=15abc&sslmode=require`)).toBe(`${base}?connect_timeout=15&sslmode=require`);
    expect(tidyUrl(`${base}?connect_timeout=`)).toBe(base);
  });

  it("leaves good URLs untouched", () => {
    const good = `${base}?sslmode=require&pgbouncer=true&connect_timeout=15`;
    expect(tidyUrl(good)).toBe(good);
    expect(tidyUrl(base)).toBe(base);
  });

  it("describes options without the password", () => {
    expect(urlOptions(`${base}?sslmode=require`)).toBe('"sslmode=require"');
    expect(urlOptions(base)).toBe("(none)");
  });
});
