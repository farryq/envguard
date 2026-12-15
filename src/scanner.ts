import fs from 'node:fs';
import path from 'node:path';

export interface EnvAuditReport {
  rootDir: string;
  scannedCodeFiles: number;
  referencedInCode: string[];
  declaredInExample: string[];
  missingFromExample: string[];
  orphanedInExample: string[];
  leakedSecretsInExample: Array<{ key: string; line: number; reason: string }>;
  healthy: boolean;
}

const CODE_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.go', '.rs', '.rb', '.php', '.java']);
const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.venv', 'venv', '__pycache__', '.next', 'target']);

const ENV_REF_PATTERNS = [
  /process\.env\.([A-Z][A-Z0-9_]{2,})\b/g,
  /process\.env\[['"]([A-Z][A-Z0-9_]{2,})['"]\]/g,
  /import\.meta\.env\.([A-Z][A-Z0-9_]{2,})\b/g,
  /os\.environ\.get\(\s*['"]([A-Z][A-Z0-9_]{2,})['"]/g,
  /os\.environ\[\s*['"]([A-Z][A-Z0-9_]{2,})['"]\s*\]/g,
  /os\.getenv\(\s*['"]([A-Z][A-Z0-9_]{2,})['"]/g,
  /os\.Getenv\(\s*['"]([A-Z][A-Z0-9_]{2,})['"]/g,
  /env::var\(\s*['"]([A-Z][A-Z0-9_]{2,})['"]/g,
  /ENV\[\s*['"]([A-Z][A-Z0-9_]{2,})['"]\s*\]/g,
  /System\.getenv\(\s*['"]([A-Z][A-Z0-9_]{2,})['"]/g,
  /\$_ENV\[\s*['"]([A-Z][A-Z0-9_]{2,})['"]\s*\]/g,
  /\bgetenv\(\s*['"]([A-Z][A-Z0-9_]{2,})['"]/g,
];

const IGNORE_BUILTIN_VARS = new Set(['NODE_ENV', 'PATH', 'HOME', 'USER', 'PWD', 'CI', 'TZ', 'LANG', 'SHELL', 'APPDATA']);

const REAL_SECRET_PATTERNS: Array<{ reason: string; re: RegExp }> = [
  { reason: 'OpenAI/Anthropic-style API key', re: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { reason: 'Stripe live secret key', re: /\bsk_live_[A-Za-z0-9]{16,}\b/ },
  { reason: 'GitHub PAT', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { reason: 'AWS Access Key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { reason: 'Google API Key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { reason: 'Slack token', re: /\bxox[baprs]-[A-Za-z0-9-]{12,}\b/ },
];

export function parseDotEnvKeys(content: string): {
  keys: string[];
  leaks: Array<{ key: string; line: number; reason: string }>;
} {
  const keys: string[] = [];
  const leaks: Array<{ key: string; line: number; reason: string }> = [];
  const lines = content.split(/\r?\n/);

  lines.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) return;
    const key = trimmed.slice(0, eq).replace(/^export\s+/, '').trim();
    const val = trimmed.slice(eq + 1).trim();
    if (/^[A-Z][A-Z0-9_]*$/.test(key)) {
      if (!keys.includes(key)) keys.push(key);
      for (const pat of REAL_SECRET_PATTERNS) {
        if (pat.re.test(val)) {
          leaks.push({ key, line: idx + 1, reason: pat.reason });
        }
      }
    }
  });
  return { keys: keys.sort(), leaks };
}

export function scanEnvContract(rootDir: string, exampleName = '.env.example'): EnvAuditReport {
  const root = path.resolve(rootDir);
  const refs = new Set<string>();
  let scannedCodeFiles = 0;

  function walk(dir: string, depth: number): void {
    if (depth > 5 || !fs.existsSync(dir)) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (IGNORE_DIRS.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        walk(full, depth + 1);
      } else if (e.isFile() && CODE_EXTS.has(path.extname(e.name))) {
        scannedCodeFiles += 1;
        const code = fs.readFileSync(full, 'utf8');
        for (const re of ENV_REF_PATTERNS) {
          re.lastIndex = 0;
          let m: RegExpExecArray | null;
          while ((m = re.exec(code)) !== null) {
            const v = m[1];
            if (!IGNORE_BUILTIN_VARS.has(v)) refs.add(v);
          }
        }
      }
    }
  }

  walk(root, 0);

  const examplePath = path.join(root, exampleName);
  const { keys: declared, leaks } = fs.existsSync(examplePath)
    ? parseDotEnvKeys(fs.readFileSync(examplePath, 'utf8'))
    : { keys: [], leaks: [] };

  const referencedInCode = [...refs].sort();
  const declaredSet = new Set(declared);
  const refSet = new Set(referencedInCode);

  const missingFromExample = referencedInCode.filter((k) => !declaredSet.has(k));
  const orphanedInExample = declared.filter((k) => !refSet.has(k));
  const healthy = missingFromExample.length === 0 && leaks.length === 0;

  return {
    rootDir: root,
    scannedCodeFiles,
    referencedInCode,
    declaredInExample: declared,
    missingFromExample,
    orphanedInExample,
    leakedSecretsInExample: leaks,
    healthy,
  };
}

export function detectDuplicateDotEnvKeys(content: string): Array<{ key: string; lines: number[] }> {
  const seen = new Map<string, number[]>();
  content.split(/\r?\n/).forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) return;
    const key = trimmed.slice(0, eq).replace(/^export\s+/, '').trim();
    if (/^[A-Z][A-Z0-9_]*$/.test(key)) {
      const list = seen.get(key) ?? [];
      list.push(idx + 1);
      seen.set(key, list);
    }
  });
  return [...seen.entries()]
    .filter(([, lines]) => lines.length > 1)
    .map(([key, lines]) => ({ key, lines }));
}

export function syncEnvExample(rootDir: string, report: EnvAuditReport, exampleName = '.env.example'): string {
  const dest = path.join(path.resolve(rootDir), exampleName);
  const existing = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8').trimEnd() : '# Environment Variables';
  const additions = report.missingFromExample.map((k) => `${k}=YOUR_${k}`);
  const next = additions.length > 0 ? `${existing}\n${additions.join('\n')}\n` : `${existing}\n`;
  fs.writeFileSync(dest, next, 'utf8');
  return dest;
}

const SAFE_DEFAULT_KEY_RE = /^(?:PORT|HOST|NODE_ENV|LOG_LEVEL|TZ|DEBUG|APP_NAME|APP_ENV|NEXT_PUBLIC_APP_NAME|VITE_APP_NAME)$/i;

export function redactDotEnvToExample(envContent: string): string {
  return envContent
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return line;
      const m = line.match(/^(\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=)(.*)$/);
      if (!m) return line;
      const [, prefix, key, rawVal] = m;
      const val = rawVal.trim().replace(/^['"]|['"]$/g, '');
      if (SAFE_DEFAULT_KEY_RE.test(key) && val.length <= 32 && !/:\/\/|sk-|ghp_|AKIA/i.test(val)) {
        return `${prefix}${rawVal}`;
      }
      return `${prefix}`;
    })
    .join('\n');
}

export function buildDemoReport(): EnvAuditReport {
  return {
    rootDir: '/demo/app',
    scannedCodeFiles: 14,
    referencedInCode: ['DATABASE_URL', 'OPENAI_API_KEY', 'REDIS_URL', 'STRIPE_WEBHOOK_SECRET'],
    declaredInExample: ['DATABASE_URL', 'LEGACY_DEBUG_FLAG', 'OPENAI_API_KEY'],
    missingFromExample: ['REDIS_URL', 'STRIPE_WEBHOOK_SECRET'],
    orphanedInExample: ['LEGACY_DEBUG_FLAG'],
    leakedSecretsInExample: [{ key: 'OPENAI_API_KEY', line: 3, reason: 'OpenAI/Anthropic-style API key' }],
    healthy: false,
  };
}
