#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import chalk from 'chalk';
import { Command } from 'commander';
import { renderHtmlReport, renderMarkdownReport, renderTerminalReport } from './reporter.js';
import { buildDemoReport, scanEnvContract, syncEnvExample } from './scanner.js';
import {
  filterReportWithBaseline,
  loadBaseline,
  renderSarifReport,
  saveBaseline,
} from './sarif_baseline.js';

const program = new Command();

program
  .name('envguard')
  .description(
    '1-second .env.example & codebase env-var contract checker — catches missing keys, orphans, and leaked secrets.'
  )
  .version('0.2.0')
  .argument('[dir]', 'Workspace directory to scan', '.')
  .option('--example <file>', 'Example env filename', '.env.example')
  .option('--sync', 'Append all missing referenced env vars into .env.example with safe placeholders', false)
  .option('--ignore-var <list>', 'Comma-separated env var names to ignore')
  .option('--save-baseline <path>', 'Save current missing env vars as baseline JSON')
  .option('--baseline <path>', 'Filter out missing env vars present in baseline JSON')
  .option('--strict', 'Exit with code 1 if any variable is missing or any secret is leaked', false)
  .option('-f, --format <type>', 'Output format: table | json | markdown | html | sarif', 'table')
  .option('-o, --out <path>', 'Write report to file')
  .option('--demo', 'Run with built-in demo findings', false)
  .action((dir: string, opts) => {
    try {
      let report = opts.demo ? buildDemoReport() : scanEnvContract(dir, String(opts.example));

      if (!opts.demo && opts.saveBaseline) {
        const saved = saveBaseline(path.resolve(String(opts.saveBaseline)), report);
        console.log(chalk.green(`✓ Baseline saved (${saved.missingVars.length} var(s))`));
      }

      const ignoreVars = new Set(
        opts.ignoreVar
          ? String(opts.ignoreVar)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : []
      );
      const baselineSet =
        !opts.demo && opts.baseline && fs.existsSync(String(opts.baseline))
          ? loadBaseline(String(opts.baseline))
          : new Set<string>();

      if (ignoreVars.size > 0 || baselineSet.size > 0) {
        report = filterReportWithBaseline(report, baselineSet, ignoreVars);
      }

      if (opts.sync && !opts.demo) {
        const dest = syncEnvExample(dir, report, String(opts.example));
        console.log(chalk.green(`✓ Synced ${report.missingFromExample.length} missing variable(s) into ${dest}`));
        return;
      }

      const fmt = String(opts.format).toLowerCase();
      let output: string;
      if (fmt === 'json') output = JSON.stringify(report, null, 2);
      else if (fmt === 'markdown') output = renderMarkdownReport(report);
      else if (fmt === 'html') output = renderHtmlReport(report);
      else if (fmt === 'sarif') output = renderSarifReport(report);
      else output = renderTerminalReport(report);

      if (opts.out) {
        const dest = path.resolve(String(opts.out));
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, output, 'utf8');
        console.log(chalk.green(`✓ Report written to ${dest}`));
      } else {
        console.log(output);
      }

      if (!opts.demo && opts.strict && !report.healthy) {
        process.exitCode = 1;
      }
    } catch (err) {
      console.error(chalk.red(`Error: ${err instanceof Error ? err.message : String(err)}`));
      process.exitCode = 2;
    }
  });

program.parse();
