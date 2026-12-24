import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tsxPath = path.join(root, 'node_modules/tsx/dist/cli.mjs');
const serverPath = path.join(root, 'server.ts');
const databaseUrl = process.env.TEST_DATABASE_URL;
const isLoopbackDatabaseUrl = (value?: string): boolean => {
  if (!value) return false;
  try {
    return ['127.0.0.1', 'localhost', '::1'].includes(new URL(value).hostname);
  } catch {
    return false;
  }
};

async function getFreePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const port = address.port;
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function waitForServer(port: number, child: ReturnType<typeof spawn>, logs: () => string): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`Server exited early:\n${logs()}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/admin/status`);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Server did not start:\n${logs()}`);
}

async function stopServer(child: ReturnType<typeof spawn>): Promise<void> {
  if (child.exitCode !== null) return;
  await new Promise<void>((resolve) => {
    child.once('exit', () => resolve());
    child.kill('SIGTERM');
  });
}

async function api(port: number, route: string, body?: unknown) {
  const response = await fetch(`http://127.0.0.1:${port}${route}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

test('Prisma migrates AppState to relational records and persists across restarts', { skip: !isLoopbackDatabaseUrl(databaseUrl) }, async () => {
  assert(databaseUrl);
  const dataDir = await mkdtemp(path.join(tmpdir(), 'meydanyar-prisma-test-'));
  const port = await getFreePort();
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  const clearDatabase = () => prisma.$transaction([
    prisma.appState.deleteMany(),
    prisma.userRecord.deleteMany(),
    prisma.postRecord.deleteMany(),
    prisma.commentRecord.deleteMany(),
    prisma.conversationRecord.deleteMany(),
    prisma.notificationRecord.deleteMany(),
    prisma.friendRequestRecord.deleteMany(),
    prisma.groupRecord.deleteMany(),
    prisma.eventRecord.deleteMany(),
    prisma.contestRecord.deleteMany(),
    prisma.moderationCaseRecord.deleteMany(),
    prisma.groupReportRecord.deleteMany(),
    prisma.verificationRequestRecord.deleteMany(),
    prisma.auditLogRecord.deleteMany(),
    prisma.credentialRecord.deleteMany(),
    prisma.authSessionRecord.deleteMany(),
    prisma.totpRecord.deleteMany(),
    prisma.authChallengeRecord.deleteMany(),
    prisma.pushSubscriptionRecord.deleteMany(),
    prisma.keyValueRecord.deleteMany(),
    prisma.metadataRecord.deleteMany(),
  ]);
  let child: ReturnType<typeof spawn> | undefined;
  let logs = '';
  const env = {
    ...process.env,
    NODE_ENV: 'development',
    DISABLE_HMR: 'true',
    ADMIN_PASSCODE: 'test-admin-passcode-123',
    DATA_DIR: dataDir,
    DATABASE_URL: databaseUrl,
  };
  const startServer = async () => {
    logs = '';
    const server = spawn(process.execPath, [tsxPath, serverPath, '--host', '127.0.0.1', '--port', String(port)], {
      cwd: root,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child = server;
    server.stdout?.on('data', (chunk) => { logs += String(chunk); });
    server.stderr?.on('data', (chunk) => { logs += String(chunk); });
    await waitForServer(port, server, () => logs);
    return server;
  };

  try {
    await clearDatabase();
    const { createSeedDatabase } = await import('./db.ts');
    const seed = createSeedDatabase();
    await prisma.appState.create({
      data: { id: 1, data: JSON.parse(JSON.stringify(seed)) },
    });
    const firstServer = await startServer();
    const registration = await api(port, '/api/auth/register', {
      name: 'کاربر آزمون Prisma',
      phone: '09000000099',
      handle: 'prisma_test_user',
      password: 'password-prisma-123',
    });
    assert.equal(registration.status, 201);
    assert((await prisma.userRecord.count()) > 0);
    assert.equal(await prisma.appState.count(), 1);
    await stopServer(firstServer);
    child = undefined;
    await prisma.appState.deleteMany();

    await startServer();
    const login = await api(port, '/api/auth/login', {
      identifier: '@prisma_test_user',
      password: 'password-prisma-123',
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.handle, '@prisma_test_user');
  } finally {
    if (child) await stopServer(child);
    await clearDatabase();
    await prisma.$disconnect();
    await rm(dataDir, { recursive: true, force: true });
  }
});
