import { describe, expect, it } from "vitest";
import { redactDotEnvToExample } from "../src/scanner.js";

describe("envguard v0.6.0 redactDotEnvToExample", () => {
  it("preserves comments and safe defaults while stripping secrets and URLs", () => {
    const raw = [
      "# App config",
      "PORT=3000",
      "NODE_ENV=production",
      "OPENAI_API_KEY=sk-proj-superSecretValue1234567890",
      "DATABASE_URL=postgres://admin:secret@db.internal:5432/app",
      "STRIPE_WEBHOOK_SECRET=whsec_abcdef1234567890",
    ].join("\n");

    const out = redactDotEnvToExample(raw);
    expect(out).toContain("# App config");
    expect(out).toContain("PORT=3000");
    expect(out).toContain("NODE_ENV=production");
    expect(out).toContain("OPENAI_API_KEY=");
    expect(out).not.toContain("sk-proj-superSecretValue");
    expect(out).not.toContain("admin:secret");
    expect(out).not.toContain("whsec_abcdef");
  });
});
