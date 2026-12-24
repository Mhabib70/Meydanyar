import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateTotpCode } from './security.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tsxPath = path.join(root, 'node_modules/tsx/dist/cli.mjs');
const serverPath = path.join(root, 'server.ts');

async function getFreePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const port = address.port;
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function api(
  port: number,
  route: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const response = await fetch(`http://127.0.0.1:${port}${route}`, {
    method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
    headers: {
      ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: response.status, data, headers: response.headers };
}

test('authentication and per-user isolation integration', async () => {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'meydanyar-test-'));
  const port = await getFreePort();
  const child = spawn(process.execPath, [tsxPath, serverPath, '--host', '127.0.0.1', '--port', String(port)], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      DISABLE_HMR: 'true',
      ADMIN_PASSCODE: 'test-admin-passcode-123',
      DATA_DIR: dataDir,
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
        if (response.ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.equal(ready, true, `Server did not start:\n${logs}`);

    const status = await api(port, '/api/admin/status');
    assert.equal(status.status, 200);
    assert.equal(status.data.envConfigured, true);
    assert.equal(status.data.setupRequired, false);

    const claim = await api(port, '/api/admin/claim', { method: 'POST', body: { password: 'claim-attempt-123' } });
    assert.equal(claim.status, 404);

    const registerA = await api(port, '/api/auth/register', {
      method: 'POST',
      body: { name: 'کاربر آزمون یک', phone: '09000000001', handle: 'testusera', password: 'password-a-123' },
    });
    assert.equal(registerA.status, 201);
    const tokenA = registerA.data.token as string;

    const registerB = await api(port, '/api/auth/register', {
      method: 'POST',
      body: { name: 'کاربر آزمون دو', phone: '09000000002', handle: 'testuserb', password: 'password-b-123' },
    });
    assert.equal(registerB.status, 201);
    const tokenB = registerB.data.token as string;

    const registerC = await api(port, '/api/auth/register', {
      method: 'POST',
      body: { name: 'کاربر handle ویژه', phone: '09000000003', handle: 'mhabib70', password: 'password-c-123' },
    });
    assert.equal(registerC.status, 201);
    const tokenC = registerC.data.token as string;

    const bootstrapC = await api(port, '/api/bootstrap', { token: tokenC });
    assert.equal(bootstrapC.data.auth.isAdmin, false);
    const forbiddenAdmin = await api(port, '/api/admin/system/backup', { token: tokenC });
    assert.equal(forbiddenAdmin.status, 403);

    const conversationAB = await api(port, '/api/conversations', {
      method: 'POST',
      token: tokenA,
      body: { handle: '@testuserb' },
    });
    assert.equal(conversationAB.status, 201);
    const conversationABId = conversationAB.data.id as string;

    const conversationAAmir = await api(port, '/api/conversations', {
      method: 'POST',
      token: tokenA,
      body: { handle: '@amirhossein' },
    });
    assert.equal(conversationAAmir.status, 201);
    const conversationAAmirId = conversationAAmir.data.id as string;

    const bootstrapB = await api(port, '/api/bootstrap', { token: tokenB });
    assert.equal(bootstrapB.data.conversations.some((item: any) => item.id === conversationABId), true);
    assert.equal(bootstrapB.data.conversations.some((item: any) => item.id === conversationAAmirId), false);
    assert.equal(bootstrapB.data.conversations.some((item: any) => item.id === 'conv-1'), false);
    assert.equal(bootstrapB.data.notifications.some((item: any) => item.id === 'n-1'), false);
    assert.equal(bootstrapB.data.friendRequests.length, 0);
    assert.equal(bootstrapB.data.sessions.length, 1);
    assert.equal(bootstrapB.data.sessions[0].isCurrent, true);

    const sendForbidden = await api(port, `/api/conversations/${conversationAAmirId}/messages`, {
      method: 'POST',
      token: tokenB,
      body: { text: 'این پیام نباید ارسال شود' },
    });
    assert.equal(sendForbidden.status, 404);

    const readForbidden = await api(port, `/api/conversations/${conversationAAmirId}/read`, {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(readForbidden.status, 404);

    const notificationForbidden = await api(port, '/api/notifications/n-1/read', {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(notificationForbidden.status, 404);

    const friendForbidden = await api(port, '/api/friends/fr-1/respond', {
      method: 'POST',
      token: tokenB,
      body: { accept: true },
    });
    assert.equal(friendForbidden.status, 404);

    const message = await api(port, `/api/conversations/${conversationABId}/messages`, {
      method: 'POST',
      token: tokenB,
      body: { text: 'پیام آزمون بین دو کاربر' },
    });
    assert.equal(message.status, 201);

    const bootstrapA = await api(port, '/api/bootstrap', { token: tokenA });
    const sharedConversation = bootstrapA.data.conversations.find((item: any) => item.id === conversationABId);
    assert(sharedConversation);
    const storedMessage = sharedConversation.messages.find((item: any) => item.id === message.data.id);
    assert(storedMessage);
    assert.equal(storedMessage.isMine, false);

    const bootstrapBWithMessage = await api(port, '/api/bootstrap', { token: tokenB });
    const sharedConversationB = bootstrapBWithMessage.data.conversations.find((item: any) => item.id === conversationABId);
    const messageB = sharedConversationB.messages.find((item: any) => item.id === message.data.id);
    assert.equal(messageB.isMine, true);

    const notificationPost = await api(port, '/api/posts', {
      method: 'POST',
      token: tokenA,
      body: { content: 'پست آزمون اعلان واقعی' },
    });
    assert.equal(notificationPost.status, 201);
    const likeForNotification = await api(port, `/api/posts/${notificationPost.data.id}/like`, {
      method: 'POST',
      token: tokenB,
    });
    assert.equal(likeForNotification.status, 200);
    const bootstrapAWithNotification = await api(port, '/api/bootstrap', { token: tokenA });
    assert.equal(
      bootstrapAWithNotification.data.notifications.some(
        (notification: any) => notification.type === 'like' && notification.targetPostId === notificationPost.data.id
      ),
      true
    );

    const adminLogin = await api(port, '/api/admin/login', {
      method: 'POST',
      body: { password: 'test-admin-passcode-123' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.token as string;
    const adminBootstrap = await api(port, '/api/bootstrap', { token: adminToken });
    assert.equal(adminBootstrap.data.auth.isAdmin, true);
    const backup = await api(port, '/api/admin/system/backup', { token: adminToken });
    assert.equal(backup.status, 200);
    assert.equal(backup.data.credentials, '[REDACTED]');
    assert.equal(backup.data.authSessions, '[REDACTED]');
    assert.equal(backup.data.totpByUser, '[REDACTED]');
    assert.equal(backup.data.pushSubscriptions, '[REDACTED]');

    const rateLimited = [];
    for (let attempt = 0; attempt < 5; attempt += 1) {
      rateLimited.push(await api(port, '/api/admin/login', {
        method: 'POST',
        body: { password: 'wrong-admin-password' },
      }));
    }
    assert.deepEqual(rateLimited.map((result) => result.status), [401, 401, 401, 401, 429]);
    assert(rateLimited[4].headers.get('retry-after'));

    const totpSetup = await api(port, '/api/auth/totp/setup', { method: 'POST', token: tokenA, body: {} });
    assert.equal(totpSetup.status, 200);
    const totpSecret = totpSetup.data.secret as string;
    const totpEnabled = await api(port, '/api/auth/totp/enable', {
      method: 'POST',
      token: tokenA,
      body: { code: generateTotpCode(totpSecret) },
    });
    assert.equal(totpEnabled.status, 200);

    const challengedLogin = await api(port, '/api/auth/login', {
      method: 'POST',
      body: { identifier: '@testusera', password: 'password-a-123' },
    });
    assert.equal(challengedLogin.status, 200);
    assert.equal(challengedLogin.data.requiresTotp, true);
    assert.equal(challengedLogin.data.token, undefined);
    const challengeToken = challengedLogin.data.challengeToken as string;

    const rejectedTotp = await api(port, '/api/auth/login/totp', {
      method: 'POST',
      body: { challengeToken, code: '000000' },
    });
    assert.equal(rejectedTotp.status, 401);
    const acceptedTotp = await api(port, '/api/auth/login/totp', {
      method: 'POST',
      body: { challengeToken, code: generateTotpCode(totpSecret) },
    });
    assert.equal(acceptedTotp.status, 200);
    const totpToken = acceptedTotp.data.token as string;

    const passwordChanged = await api(port, '/api/auth/password', {
      method: 'PATCH',
      token: totpToken,
      body: { currentPassword: 'password-a-123', newPassword: 'password-a-456' },
    });
    assert.equal(passwordChanged.status, 200);
    const oldPasswordLogin = await api(port, '/api/auth/login', {
      method: 'POST',
      body: { identifier: '@testusera', password: 'password-a-123' },
    });
    assert.equal(oldPasswordLogin.status, 401);
    const newPasswordLogin = await api(port, '/api/auth/login', {
      method: 'POST',
      body: { identifier: '@testusera', password: 'password-a-456' },
    });
    assert.equal(newPasswordLogin.data.requiresTotp, true);
    const newPasswordTotp = await api(port, '/api/auth/login/totp', {
      method: 'POST',
      body: { challengeToken: newPasswordLogin.data.challengeToken, code: generateTotpCode(totpSecret) },
    });
    assert.equal(newPasswordTotp.status, 200);
    const newTotpToken = newPasswordTotp.data.token as string;

    const totpDisabled = await api(port, '/api/auth/totp/disable', {
      method: 'POST',
      token: newTotpToken,
      body: { code: generateTotpCode(totpSecret) },
    });
    assert.equal(totpDisabled.status, 200);
    const finalLogin = await api(port, '/api/auth/login', {
      method: 'POST',
      body: { identifier: '@testusera', password: 'password-a-456' },
    });
    assert.equal(finalLogin.status, 200);
    assert.equal(finalLogin.data.requiresTotp, undefined);
  } finally {
    child.kill('SIGTERM');
    await rm(dataDir, { recursive: true, force: true });
  }
});
