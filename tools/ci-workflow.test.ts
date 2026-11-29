// The real CI file: it passes the rules of section 11 and its browser cache key follows the
// installed Playwright version.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkWorkflow } from './repo/ci-rules.mjs';
import { PROJECT } from './testing/temp-repo';

const WORKFLOW = readFileSync(join(PROJECT, '.github', 'workflows', 'ci.yml'), 'utf8');

describe('.github/workflows/ci.yml', () => {
  it('passes the CI rules', () => {
    expect(checkWorkflow(WORKFLOW)).toEqual([]);
  });

  it('names the installed Playwright version in the browser cache key', () => {
    const lock = JSON.parse(readFileSync(join(PROJECT, 'package-lock.json'), 'utf8')) as {
      packages: Record<string, { version?: string }>;
    };
    const version = lock.packages['node_modules/playwright-core']?.version ?? 'missing';
    expect(WORKFLOW).toContain(`key: playwright-${version}-chromium-webkit-ubuntu-24.04`);
  });
});
