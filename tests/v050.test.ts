import { describe, expect, it } from 'vitest';
import { detectDuplicateDotEnvKeys } from '../src/scanner.js';

describe('envguard v0.5.0 duplicate key detection', () => {
  it('catches duplicate env keys silently overriding earlier definitions', () => {
    const dups = detectDuplicateDotEnvKeys('API_KEY=first\nPORT=3000\nAPI_KEY=second\n');
    expect(dups).toEqual([{ key: 'API_KEY', lines: [1, 3] }]);
  });
});
