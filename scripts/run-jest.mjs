#!/usr/bin/env node
/**
 * Cross-platform Jest runner that pins `TZ=UTC` so local UTC+8 (or other
 * non-UTC) hosts match GitHub Actions CI without failing date-formatting tests.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const jestBin = path.resolve('node_modules', '.bin', 'jest');
const args = ['--no-warnings', jestBin, '--silent', ...process.argv.slice(2)];

const result = spawnSync(process.execPath, args, {
  stdio: 'inherit',
  env: {
    ...process.env,
    TZ: 'UTC',
  },
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
process.exit(result.status ?? 1);
