#!/usr/bin/env node
/**
 * Standardized local & CI verification loop for logseq-style-tasks.
 *
 * Modes:
 *   --mode fast   version check, diff check, prettier --check (changed files),
 *                 eslint (--max-warnings=0), build, UTC unit tests, coverage floor.
 *   --mode full   everything in fast, plus real Obsidian Playwright E2E regression set.
 *   --all-e2e     with --mode full, run the entire integration suite instead of the core set.
 *   --only version  run only the manifest/package/lockfile/versions consistency check.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = new Set(process.argv.slice(2));
const modeArgIndex = process.argv.indexOf('--mode');
const mode = modeArgIndex >= 0 ? process.argv[modeArgIndex + 1] : 'fast';
const onlyArgIndex = process.argv.indexOf('--only');
const only = onlyArgIndex >= 0 ? process.argv[onlyArgIndex + 1] : null;
const allE2e = args.has('--all-e2e');

const CORE_E2E_SPECS = [
  'tests/integration/smoke.test.ts',
  'tests/integration/date-operations.test.ts',
  'tests/integration/task-metadata-and-compact-timestamps.test.ts',
  'tests/integration/logseq-style-workflows.test.ts',
];

const PRETTIER_EXTS = new Set([
  '.ts',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.css',
]);

const results = [];

function record(name, ok, ms, detail = '') {
  results.push({ name, ok, ms, detail });
  const badge = ok ? 'PASS' : 'FAIL';
  const suffix = detail ? ` — ${detail}` : '';
  console.log(`\n[${badge}] ${name} (${(ms / 1000).toFixed(2)}s)${suffix}`);
}

function runCommand(name, command, commandArgs, options = {}) {
  const start = Date.now();
  const res = spawnSync(command, commandArgs, {
    stdio: 'inherit',
    env: options.env ?? process.env,
    shell: options.shell ?? false,
  });
  const ok = !res.error && res.status === 0;
  record(
    name,
    ok,
    Date.now() - start,
    res.error ? res.error.message : ok ? '' : `exit ${res.status ?? 1}`,
  );
  return ok;
}

function checkVersionConsistency() {
  const start = Date.now();
  const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
  const manifest = readJson('manifest.json');
  const pkg = readJson('package.json');
  const lock = readJson('package-lock.json');
  const versions = readJson('versions.json');

  const lockRootVersion = lock.packages?.['']?.version;
  const checks = [
    ['manifest.json.version', manifest.version],
    ['package.json.version', pkg.version],
    ['package-lock.json.version', lock.version],
    ['package-lock.json.packages[""].version', lockRootVersion],
  ];

  const expected = manifest.version;
  const errors = [];
  for (const [label, value] of checks) {
    if (value !== expected) {
      errors.push(`${label} is "${value}", expected "${expected}"`);
    }
  }
  if (!Object.prototype.hasOwnProperty.call(versions, expected)) {
    errors.push(`versions.json is missing key "${expected}"`);
  } else if (versions[expected] !== manifest.minAppVersion) {
    errors.push(
      `versions.json["${expected}"] is "${versions[expected]}", expected minAppVersion "${manifest.minAppVersion}"`,
    );
  }

  if (errors.length > 0) {
    for (const err of errors) console.error(`  - ${err}`);
    record('version consistency', false, Date.now() - start, errors[0]);
    return false;
  }
  record(
    'version consistency',
    true,
    Date.now() - start,
    `v${expected} (minAppVersion ${manifest.minAppVersion})`,
  );
  return true;
}

function getChangedFormattableFiles() {
  const res = spawnSync('git', ['status', '--porcelain', '-z', '--untracked-files=all'], {
    encoding: 'utf8',
  });
  if (res.status !== 0 || !res.stdout) return [];

  const entries = res.stdout.split('\0').filter(Boolean);
  const files = new Set();
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const status = entry.slice(0, 2);
    let filePath = entry.slice(3);
    if (status.includes('R') || status.includes('C')) {
      // In porcelain -z rename/copy records, the destination path precedes source.
      i += 1;
    }
    if (status.includes('D')) continue;
    filePath = filePath.trim();
    if (!filePath || !fs.existsSync(filePath)) continue;
    if (!PRETTIER_EXTS.has(path.extname(filePath))) continue;
    if (
      filePath.startsWith('plans/') ||
      filePath.startsWith('.freebuff/') ||
      filePath.startsWith('coverage/') ||
      filePath.startsWith('test-results/') ||
      filePath.startsWith('node_modules/') ||
      filePath === 'main.js' ||
      filePath === 'styles.css' ||
      filePath === 'package-lock.json'
    ) {
      continue;
    }
    files.add(filePath);
  }
  return Array.from(files).sort();
}

function checkPrettierChangedFiles() {
  const start = Date.now();
  const files = getChangedFormattableFiles();
  if (files.length === 0) {
    record('prettier (changed files)', true, Date.now() - start, 'no changed files');
    return true;
  }
  const res = spawnSync('npx', ['prettier', '--check', ...files], {
    stdio: 'inherit',
  });
  const ok = !res.error && res.status === 0;
  record(
    'prettier (changed files)',
    ok,
    Date.now() - start,
    `${files.length} file(s)`,
  );
  return ok;
}

function printSummary() {
  console.log('\n=== Verify Loop Summary ===');
  for (const r of results) {
    const badge = r.ok ? 'PASS' : 'FAIL';
    const tail = r.detail ? ` (${r.detail})` : '';
    console.log(`  ${badge.padEnd(4)}  ${r.name}  [${(r.ms / 1000).toFixed(2)}s]${tail}`);
  }
  const failed = results.filter((r) => !r.ok);
  console.log(
    failed.length === 0
      ? `\nAll ${results.length} check(s) passed.`
      : `\n${failed.length}/${results.length} check(s) failed.`,
  );
  process.exit(failed.length === 0 ? 0 : 1);
}

if (only === 'version') {
  checkVersionConsistency();
  printSummary();
}

if (mode !== 'fast' && mode !== 'full') {
  console.error(`Unknown --mode "${mode}". Use "fast" or "full".`);
  process.exit(2);
}

const steps = [
  () => checkVersionConsistency(),
  () => runCommand('git diff --check', 'git', ['diff', '--check']),
  () => checkPrettierChangedFiles(),
  () => runCommand('eslint (0 warnings)', 'npx', ['eslint', '.', '--max-warnings=0']),
  () => runCommand('build', 'npm', ['run', 'build']),
  () => runCommand('unit tests (UTC)', 'npm', ['test']),
  () => runCommand('coverage floor', process.execPath, ['scripts/coverage-floor.mjs']),
];

if (mode === 'full') {
  const e2eEnv = {
    ...process.env,
    NODE_OPTIONS: [process.env.NODE_OPTIONS, '--disable-warning=DEP0205']
      .filter(Boolean)
      .join(' '),
  };
  if (allE2e) {
    steps.push(() =>
      runCommand(
        'playwright E2E (all)',
        'npx',
        ['playwright', 'test', '--config=tests/integration/playwright.config.ts'],
        { env: e2eEnv },
      ),
    );
  } else {
    steps.push(() =>
      runCommand(
        'playwright E2E (core)',
        'npx',
        [
          'playwright',
          'test',
          '--config=tests/integration/playwright.config.ts',
          ...CORE_E2E_SPECS,
        ],
        { env: e2eEnv },
      ),
    );
  }
}

for (const step of steps) {
  if (!step()) {
    printSummary();
  }
}

printSummary();
