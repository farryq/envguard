import chalk from 'chalk';
import Table from 'cli-table3';
import type { EnvAuditReport } from './scanner.js';

export function renderTerminalReport(rep: EnvAuditReport): string {
  const lines: string[] = [];
  lines.push(chalk.bold.cyan('\n  envguard — .env.example Contract & Secret Hygiene Audit\n'));
  lines.push(
    `  Scanned ${rep.scannedCodeFiles} code file(s) · Referenced: ${rep.referencedInCode.length} · Declared: ${rep.declaredInExample.length}`
  );
  lines.push(
    `  Status : ${rep.healthy ? chalk.green.bold('HEALTHY') : chalk.red.bold('ISSUES FOUND')} ` +
      `(missing=${rep.missingFromExample.length}, orphaned=${rep.orphanedInExample.length}, leaked=${rep.leakedSecretsInExample.length})\n`
  );

  const table = new Table({
    head: ['Variable', 'Status', 'Detail'],
    style: { head: ['cyan'] },
  });
  for (const k of rep.missingFromExample) {
    table.push([k, chalk.red.bold('MISSING'), 'Referenced in code but absent from .env.example (run --sync)']);
  }
  for (const leak of rep.leakedSecretsInExample) {
    table.push([leak.key, chalk.red.bold('LEAKED SECRET'), `.env.example:${leak.line} — ${leak.reason}`]);
  }
  for (const k of rep.orphanedInExample) {
    table.push([k, chalk.yellow('ORPHANED'), 'Declared in .env.example but never referenced in code']);
  }
  if (table.length > 0) lines.push(table.toString());
  else lines.push(chalk.green('  ✓ .env.example matches 100% of referenced environment variables with 0 leaks.'));

  return `${lines.join('\n')}\n`;
}

export function renderMarkdownReport(rep: EnvAuditReport): string {
  return [
    '## envguard Environment Contract Report',
    '',
    `- **Code files scanned**: ${rep.scannedCodeFiles}`,
    `- **Missing from \`.env.example\`**: ${rep.missingFromExample.length ? rep.missingFromExample.map((k) => `\`${k}\``).join(', ') : 'None'}`,
    `- **Orphaned in \`.env.example\`**: ${rep.orphanedInExample.length ? rep.orphanedInExample.map((k) => `\`${k}\``).join(', ') : 'None'}`,
    `- **Leaked secrets**: ${rep.leakedSecretsInExample.length}`,
    '',
  ].join('\n');
}

export function renderHtmlReport(rep: EnvAuditReport): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rows = [
    ...rep.missingFromExample.map((k) => `<tr><td><code>${esc(k)}</code></td><td class="err">MISSING</td><td>Absent from .env.example</td></tr>`),
    ...rep.leakedSecretsInExample.map((l) => `<tr><td><code>${esc(l.key)}</code></td><td class="err">LEAKED</td><td>Line ${l.line}: ${esc(l.reason)}</td></tr>`),
    ...rep.orphanedInExample.map((k) => `<tr><td><code>${esc(k)}</code></td><td class="warn">ORPHANED</td><td>Unused in code</td></tr>`),
  ].join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>envguard Report</title><style>body{background:#0b1020;color:#e5e7eb;font-family:system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #1f2937;padding:.6rem;text-align:left}th{color:#38bdf8}.err{color:#f87171;font-weight:700}.warn{color:#fbbf24}</style></head><body><h1>envguard Environment Contract Report</h1><p>Scanned ${rep.scannedCodeFiles} file(s) &middot; Referenced: ${rep.referencedInCode.length} &middot; Declared: ${rep.declaredInExample.length}</p><table><thead><tr><th>Variable</th><th>Status</th><th>Detail</th></tr></thead><tbody>${rows || '<tr><td colspan="3">All clean.</td></tr>'}</tbody></table></body></html>`;
}
