import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { diffActualEnvAgainstExample, loadConfig } from '../src/config_drift.js';

describe('envguard v0.3.0 config & .env drift', () => {
  it('loads .envguardrc.json and diffs .env against .env.example', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'envguard-v3-'));
    fs.writeFileSync(path.join(tmp, '.envguardrc.json'), JSON.stringify({ ignoreVars: ['DEBUG'] }), 'utf8');
    expect(loadConfig(tmp).ignoreVars).toEqual(['DEBUG']);
    fs.rmSync(tmp, { recursive: true, force: true });

    const drift = diffActualEnvAgainstExample('DATABASE_URL=\nREDIS_URL=\n', 'DATABASE_URL=pg\nEXTRA=1\n');
    expect(drift.missingInActual).toEqual(['REDIS_URL']);
    expect(drift.extraInActual).toEqual(['EXTRA']);
  });
});
