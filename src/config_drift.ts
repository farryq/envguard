import fs from 'node:fs';
import path from 'node:path';
import { parseDotEnvKeys } from './scanner.js';

export interface EnvguardConfig {
  example?: string;
  ignoreVars?: string[];
  strict?: boolean;
  baseline?: string;
}

export function loadConfig(baseDir: string, explicitPath?: string): EnvguardConfig {
  const candidate = explicitPath
    ? path.resolve(explicitPath)
    : path.join(path.resolve(baseDir), '.envguardrc.json');
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) return {};
  return JSON.parse(fs.readFileSync(candidate, 'utf8')) as EnvguardConfig;
}

export function diffActualEnvAgainstExample(
  exampleContent: string,
  actualEnvContent: string
): { missingInActual: string[]; extraInActual: string[] } {
  const ex = new Set(parseDotEnvKeys(exampleContent).keys);
  const act = new Set(parseDotEnvKeys(actualEnvContent).keys);
  const missingInActual = Array.from(ex).filter((k) => !act.has(k)).sort();
  const extraInActual = Array.from(act).filter((k) => !ex.has(k)).sort();
  return { missingInActual, extraInActual };
}
