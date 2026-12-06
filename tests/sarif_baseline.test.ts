import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildDemoReport,
  filterReportWithBaseline,
  loadBaseline,
  renderSarifReport,
  saveBaseline,
} from '../src/index.js';

describe('envguard v0.2.0 SARIF & baseline', () => {
  it('emits valid SARIF 2.1.0 and filters baseline / ignored vars', () => {
    const demo = buildDemoReport();
    const sarif = JSON.parse(renderSarifReport(demo));
    expect(sarif.version).toBe('2.1.0');
    expect(sarif.runs[0].tool.driver.name).toBe('envguard');
    expect(sarif.runs[0].results.length).toBeGreaterThanOrEqual(1);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'envguard-v2-'));
    const bl = path.join(tmp, 'baseline.json');
    saveBaseline(bl, demo);
    const filtered = filterReportWithBaseline(demo, loadBaseline(bl));
    expect(filtered.missingFromExample).toHaveLength(0);
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});
