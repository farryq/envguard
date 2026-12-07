import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDotEnvKeys, scanEnvContract } from '../src/scanner.js';

describe('envguard v0.4.0 multi-language & secret rules', () => {
  it('scans Rust, Ruby, and Java env var references', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'envguard-v040-'));
    try {
      fs.writeFileSync(path.join(tmp, 'main.rs'), 'let k = std::env::var("RUST_DB_URL").unwrap();\n');
      fs.writeFileSync(path.join(tmp, 'app.rb'), 'token = ENV["RUBY_API_KEY"]\n');
      fs.writeFileSync(path.join(tmp, 'App.java'), 'String v = System.getenv("JAVA_CACHE_HOST");\n');
      fs.writeFileSync(path.join(tmp, '.env.example'), 'RUST_DB_URL=postgres://localhost\n');

      const report = scanEnvContract(tmp);
      expect(report.referencedInCode).toEqual(['JAVA_CACHE_HOST', 'RUBY_API_KEY', 'RUST_DB_URL']);
      expect(report.missingFromExample).toEqual(['JAVA_CACHE_HOST', 'RUBY_API_KEY']);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('detects Stripe live secret keys in .env.example', () => {
    const res = parseDotEnvKeys('STRIPE_KEY=sk_live_DemoKeyABCDEFGHIJKLMNOP\n');
    expect(res.leaks.some((l) => l.reason.includes('Stripe'))).toBe(true);
  });
});
