import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cliPath = fileURLToPath(new URL('../dist/index.js', import.meta.url));

function runCli(args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cliPath, ...args], {
      env: {
        ...process.env,
        ...options.env,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('close', (exitCode) => {
      resolve({ exitCode, stdout, stderr });
    });
  });
}

test('preserves quoted eval code when running the wrapped command', async () => {
  const result = await runCli([
    'node',
    '-e',
    "console.error('boom'); process.exit(2)",
  ], {
    env: {
      OPENAI_API_KEY: '',
    },
  });

  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /boom/);
  assert.match(result.stderr, /OPENAI_API_KEY is not set/);
});

test('preserves argument boundaries for values containing spaces', async () => {
  const result = await runCli([
    'node',
    '-e',
    "if (process.argv[1] !== 'two words') process.exit(3)",
    'two words',
  ]);

  assert.equal(result.exitCode, 0);
});
