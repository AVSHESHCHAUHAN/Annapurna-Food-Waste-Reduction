import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

/**
 * The npm scripts are run by people, against the real database, so a
 * typecheck is not enough: a file can typecheck and still refuse to start
 * (top-level await in this CommonJS package did exactly that). Each script
 * is started here in a way that needs no database: no arguments, or no
 * MONGODB_URI.
 */
function run(script: string, args: string[] = [], env: Record<string, string> = {}) {
  return spawnSync(process.execPath, ['--import', 'tsx', script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, MONGODB_URI: '', NODE_ENV: 'development', ...env },
    timeout: 60_000,
  });
}

describe('npm scripts start', () => {
  test('admin:grant without an email prints how to use it', () => {
    const result = run('scripts/admin-grant.ts');
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /Usage: npm run admin:grant/);
  });

  test('admin:grant without a database refuses before touching anything', () => {
    const result = run('scripts/admin-grant.ts', ['someone@example.com']);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /MONGODB_URI is not set/);
  });
});
