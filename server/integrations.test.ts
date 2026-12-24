import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toE164Phone } from './sms.ts';
import { isPushConfigured, validatePushSubscription } from './push.ts';
import { getS3Object, putS3Object } from './storage.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tsxPath = path.join(root, 'node_modules/tsx/dist/cli.mjs');
const serverPath = path.join(root, 'server.ts');

async function getFreePort(): Promise<number> {
  const server = createNetServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const port = address.port;
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function api(port: number, route: string, options: { method?: string; token?: string; body?: unknown } = {}) {
  const response = await fetch(`http://127.0.0.1:${port}${route}`, {
    method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
    headers: {
      ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  return { status: response.status, data: await response.json() };
}

test('SMS login sends a real provider request and verifies the one-time code', async () => {
  const smsRequests: { body: string; authorization?: string }[] = [];
  const smsServer = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += String(chunk); });
    req.on('end', () => {
      smsRequests.push({ body, authorization: req.headers.authorization });
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ sid: 'SM_test' }));
    });
  });
  await new Promise<void>((resolve) => smsServer.listen(0, '127.0.0.1', resolve));
  const smsAddress = smsServer.address();
  assert(smsAddress && typeof smsAddress === 'object');
  const smsPort = smsAddress.port;
  const dataDir = await mkdtemp(path.join(tmpdir(), 'meydanyar-sms-test-'));
  const port = await getFreePort();
  const child = spawn(process.execPath, [tsxPath, serverPath, '--host', '127.0.0.1', '--port', String(port)], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      DISABLE_HMR: 'true',
      ADMIN_PASSCODE: 'test-admin-passcode-123',
      DATA_DIR: dataDir,
      DATABASE_URL: '',
      SMS_PROVIDER_SID: 'AC_test',
      SMS_PROVIDER_TOKEN: 'test-token',
      SMS_PROVIDER_FROM: '+15551234567',
      SMS_PROVIDER_BASE_URL: `http://127.0.0.1:${smsPort}`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (chunk) => { logs += String(chunk); });
  child.stderr.on('data', (chunk) => { logs += String(chunk); });

  try {
    let ready = false;
    for (let attempt = 0; attempt < 200; attempt += 1) {
      if (child.exitCode !== null) throw new Error(`Server exited early:\n${logs}`);
      try {
        const response = await fetch(`http://127.0.0.1:${port}/api/admin/status`);
        if (response.ok) { ready = true; break; }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.equal(ready, true, logs);

    const registration = await api(port, '/api/auth/register', {
      method: 'POST',
      body: { name: 'کاربر آزمون SMS', phone: '09000000011', handle: 'sms_test_user', password: 'password-sms-123' },
    });
    assert.equal(registration.status, 201);
    const login = await api(port, '/api/auth/login', {
      method: 'POST',
      body: { identifier: '@sms_test_user', password: 'password-sms-123' },
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.requiresSms, true);
    assert.equal(smsRequests.length, 1);
    assert(smsRequests[0].authorization?.startsWith('Basic '));
    const params = new URLSearchParams(smsRequests[0].body);
    assert.equal(params.get('To'), '+989000000011');
    const code = params.get('Body')?.match(/(\d{6})/)?.[1];
    assert(code);
    const challengeToken = login.data.challengeToken as string;

    const rejected = await api(port, '/api/auth/login/sms', {
      method: 'POST', body: { challengeToken, code: code === '000000' ? '000001' : '000000' },
    });
    assert.equal(rejected.status, 401);
    const accepted = await api(port, '/api/auth/login/sms', {
      method: 'POST', body: { challengeToken, code },
    });
    assert.equal(accepted.status, 200);
    assert.equal(typeof accepted.data.token, 'string');
  } finally {
    if (child.exitCode === null) child.kill('SIGTERM');
    await new Promise<void>((resolve) => smsServer.close(() => resolve()));
    await rm(dataDir, { recursive: true, force: true });
  }
});

test('S3 client stores and retrieves an object through a loopback endpoint', async () => {
  const keys = ['S3_BUCKET', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION', 'S3_ENDPOINT', 'S3_FORCE_PATH_STYLE'] as const;
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  let stored = Buffer.alloc(0);
  const server = createServer((req, res) => {
    if (req.method === 'PUT') {
      const chunks: Buffer[] = [];
      req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      req.on('end', () => {
        stored = Buffer.concat(chunks);
        res.writeHead(200, { ETag: '"test-etag"' });
        res.end();
      });
      return;
    }
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(stored);
      return;
    }
    res.writeHead(405); res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  process.env.S3_BUCKET = 'test-bucket';
  process.env.AWS_ACCESS_KEY_ID = 'test-access';
  process.env.AWS_SECRET_ACCESS_KEY = 'test-secret';
  process.env.AWS_REGION = 'us-east-1';
  process.env.S3_ENDPOINT = `http://127.0.0.1:${address.port}`;
  process.env.S3_FORCE_PATH_STYLE = 'true';
  try {
    const input = Buffer.from([137, 80, 78, 71, 1, 2, 3]);
    await putS3Object('uploads/test.png', input, 'image/png');
    assert.deepEqual(stored, input);
    const result = await getS3Object('uploads/test.png');
    assert.deepEqual(result.body, input);
    assert.equal(result.contentType, 'image/png');
  } finally {
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('push validation and phone normalization reject unsafe values', () => {
  const keys = ['PUSH_VAPID_PUBLIC', 'PUSH_VAPID_PRIVATE', 'PUSH_VAPID_SUBJECT'] as const;
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) delete process.env[key];
  try {
    assert.equal(toE164Phone('09123456789'), '+989123456789');
    assert.equal(validatePushSubscription({ endpoint: 'http://insecure.example', p256dh: 'key', auth: 'auth' }), null);
    assert.equal(validatePushSubscription({ endpoint: 'https://push.example/subscription', p256dh: 'key', auth: 'auth' })?.endpoint, 'https://push.example/subscription');
    assert.equal(isPushConfigured(), false);
  } finally {
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
