import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';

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

describe('production build', () => {
  // Azure runs `npm start` -> node dist/index.js. A build that writes its
  // output anywhere else (it once wrote dist/src/index.js) means a server
  // that never starts in production while every other check is green.
  test('npm run build produces a server that starts and answers /health', { timeout: 120_000 }, async () => {
    // Start clean, like a fresh deploy: a stale dist/index.js from an older
    // build would otherwise hide a build that writes somewhere else.
    rmSync('dist', { recursive: true, force: true });
    const build = spawnSync('npm', ['run', 'build'], { encoding: 'utf8', shell: process.platform === 'win32' });
    assert.equal(build.status, 0, build.stdout + build.stderr);

    const port = 4300 + Math.floor(Math.random() * 500);
    const server = spawn(process.execPath, ['dist/index.js'], {
      // Pinned so a developer's own .env (dotenv never overrides a variable
      // that is already set, even to '') cannot change what starts.
      env: { ...process.env, PORT: String(port), MONGODB_URI: '', NODE_ENV: 'development', EMAIL_PROVIDER: 'log', TRUST_PROXY: '0' },
      stdio: 'ignore',
    });
    try {
      let body: unknown = null;
      for (let i = 0; i < 60 && body === null; i += 1) {
        try {
          const res = await fetch(`http://127.0.0.1:${port}/health`);
          body = await res.json();
        } catch {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
      assert.deepEqual(body, { ok: true, store: 'memory', env: 'development' });
    } finally {
      server.kill();
    }
  });
});
