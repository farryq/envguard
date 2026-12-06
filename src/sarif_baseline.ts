import fs from 'node:fs';
import type { EnvAuditReport } from './scanner.js';

export interface BaselineFile {
  version: 1;
  generatedAt: string;
  missingVars: string[];
}

export function saveBaseline(destPath: string, report: EnvAuditReport): BaselineFile {
  const payload: BaselineFile = {
    version: 1,
    generatedAt: new Date().toISOString(),
    missingVars: [...report.missingFromExample].sort(),
  };
  fs.writeFileSync(destPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return payload;
}

export function loadBaseline(srcPath: string): Set<string> {
  const raw = JSON.parse(fs.readFileSync(srcPath, 'utf8')) as BaselineFile;
  return new Set(Array.isArray(raw.missingVars) ? raw.missingVars : []);
}

export function filterReportWithBaseline(
  report: EnvAuditReport,
  baselineSet: Set<string>,
  ignoreVars: Set<string> = new Set()
): EnvAuditReport {
  const missingFromExample = report.missingFromExample.filter(
    (v) => !baselineSet.has(v) && !ignoreVars.has(v)
  );
  const orphanedInExample = report.orphanedInExample.filter((v) => !ignoreVars.has(v));
  return {
    ...report,
    missingFromExample,
    orphanedInExample,
    healthy: missingFromExample.length === 0 && report.leakedSecretsInExample.length === 0,
  };
}

export function renderSarifReport(report: EnvAuditReport): string {
  const results = [
    ...report.missingFromExample.map((key) => ({
      ruleId: 'ENV001-MISSING-IN-EXAMPLE',
      level: 'warning',
      message: { text: `Environment variable "${key}" is referenced in code but missing from .env.example.` },
      locations: [{ physicalLocation: { artifactLocation: { uri: '.env.example' }, region: { startLine: 1 } } }],
    })),
    ...report.leakedSecretsInExample.map((leak) => ({
      ruleId: 'ENV002-LEAKED-SECRET',
      level: 'error',
      message: { text: `Potential secret leaked in .env.example for "${leak.key}": ${leak.reason}.` },
      locations: [{ physicalLocation: { artifactLocation: { uri: '.env.example' }, region: { startLine: leak.line } } }],
    })),
  ];

  return JSON.stringify(
    {
      $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
      version: '2.1.0',
      runs: [
        {
          tool: {
            driver: {
              name: 'envguard',
              version: '0.2.0',
              informationUri: 'https://github.com/farryq/envguard',
            },
          },
          results,
        },
      ],
    },
    null,
    2
  );
}
