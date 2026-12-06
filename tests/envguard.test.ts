import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { renderHtmlReport, renderMarkdownReport } from '../src/reporter.js';
import { buildDemoReport, scanEnvContract, syncEnvExample } from '../src/scanner.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'envguard-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('envguard', () => {
  it('scans JS/TS/Python/Go code for env vars, catches missing/orphaned/leaks, and syncs .env.example', () => {
    const root = makeTempDir();
    fs.writeFileSync(path.join(root, 'app.ts'), 'const a = process.env.DATABASE_URL;\nconst b = process.env.REDIS_URL;\n', 'utf8');
    fs.writeFileSync(path.join(root, 'worker.py'), 'import os\nK = os.getenv("STRIPE_SECRET")\n', 'utf8');
    fs.writeFileSync(
      path.join(root, '.env.example'),
      'DATABASE_URL=postgres://localhost/db\nORPHAN_VAR=1\nBAD_KEY=sk-testABCDEFGHIJKLMNOPQRSTUV\n',
      'utf8'
    );

    const rep = scanEnvContract(root);
    expect(rep.missingFromExample).toEqual(['REDIS_URL', 'STRIPE_SECRET']);
    expect(rep.orphanedInExample).toEqual(['BAD_KEY', 'ORPHAN_VAR']);
    expect(rep.leakedSecretsInExample).toHaveLength(1);
    expect(rep.healthy).toBe(false);

    syncEnvExample(root, rep);
    const updated = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
    expect(updated).toContain('REDIS_URL=YOUR_REDIS_URL');
    expect(updated).toContain('STRIPE_SECRET=YOUR_STRIPE_SECRET');
  });

  it('builds demo report and renders markdown/html cleanly', () => {
    const rep = buildDemoReport();
    expect(rep.healthy).toBe(false);
    expect(renderMarkdownReport(rep)).toContain('envguard Environment Contract Report');
    expect(renderHtmlReport(rep)).toContain('<!doctype html>');
  });
});
