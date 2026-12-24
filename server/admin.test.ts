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

test('admin panel actions integration', async () => {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'meydanyar-admin-test-'));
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

    const registerA = await api(port, '/api/auth/register', {
      method: 'POST',
      body: { name: 'کاربر آزمون یک', phone: '09000000001', handle: 'testusera', password: 'password-a-123' },
    });
    assert.equal(registerA.status, 201);
    const tokenA = registerA.data.token as string;
    const userAId = registerA.data.user.id as string;

    const registerB = await api(port, '/api/auth/register', {
      method: 'POST',
      body: { name: 'کاربر آزمون دو', phone: '09000000002', handle: 'testuserb', password: 'password-b-123' },
    });
    assert.equal(registerB.status, 201);
    const tokenB = registerB.data.token as string;

    const adminLogin = await api(port, '/api/admin/login', {
      method: 'POST',
      body: { password: 'test-admin-passcode-123' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.token as string;
    const adminUserId = adminLogin.data.user.id as string;

    const promote = await api(port, `/api/admin/users/${userAId}/role`, {
      method: 'POST',
      token: adminToken,
      body: { role: 'moderator' },
    });
    assert.equal(promote.status, 200);
    assert.equal(promote.data.role, 'moderator');

    const assignSuperAdmin = await api(port, `/api/admin/users/${userAId}/role`, {
      method: 'POST',
      token: adminToken,
      body: { role: 'super_admin' },
    });
    assert.equal(assignSuperAdmin.status, 400);

    const changeSelfRole = await api(port, `/api/admin/users/${adminUserId}/role`, {
      method: 'POST',
      token: adminToken,
      body: { role: 'user' },
    });
    assert.equal(changeSelfRole.status, 403);

    const verification = await api(port, '/api/admin/verifications/vr-1', {
      method: 'POST',
      token: adminToken,
      body: { approved: true },
    });
    assert.equal(verification.status, 200);
    const usersBootstrap = await api(port, '/api/bootstrap', { token: adminToken });
    const verifiedUser = usersBootstrap.data.users.find((user: any) => user.id === 'u-zahra');
    assert.equal(verifiedUser.verified, true);

    const updateGroup = await api(port, '/api/admin/groups/grp-isfahan', {
      method: 'PATCH',
      token: adminToken,
      body: { name: 'تالار اصفهان به‌روز', description: 'توضیح به‌روز', city: 'اصفهان' },
    });
    assert.equal(updateGroup.status, 200);
    assert.equal(updateGroup.data.name, 'تالار اصفهان به‌روز');

    const descriptiveContest = await api(port, '/api/admin/contests', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'مسابقه تشریحی آزمون',
        questionText: 'پاسخ تشریحی خود را بنویسید.',
        questionType: 'descriptive',
        prizeCount: 1,
        prizeAmountLabel: 'جایزه',
        options: [],
        correctIndex: 0,
        imageUrl: '/src/assets/images/rasht_square_night_1797999897641.jpg',
      },
    });
    assert.equal(descriptiveContest.status, 201);
    assert.equal(descriptiveContest.data.options.length, 0);
    assert.equal(descriptiveContest.data.correctOptionId, undefined);

    const invalidMcq = await api(port, '/api/admin/contests', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'مسابقه نامعتبر',
        questionText: 'این مسابقه باید رد شود.',
        questionType: 'mcq',
        prizeCount: 1,
        prizeAmountLabel: 'جایزه',
        options: ['فقط یک گزینه'],
        correctIndex: 0,
        imageUrl: '/src/assets/images/rasht_square_night_1797999897641.jpg',
      },
    });
    assert.equal(invalidMcq.status, 400);

    const mcqContest = await api(port, '/api/admin/contests', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'مسابقه چهارگزینه‌ای آزمون',
        questionText: 'کدام گزینه درست است؟',
        questionType: 'mcq',
        prizeCount: 1,
        prizeAmountLabel: 'جایزه',
        options: ['گزینه درست', 'گزینه غلط'],
        correctIndex: 0,
        imageUrl: '/src/assets/images/rasht_square_night_1797999897641.jpg',
      },
    });
    assert.equal(mcqContest.status, 201);
    const contestId = mcqContest.data.id as string;
    const correctOptionId = mcqContest.data.correctOptionId as string;

    const editContest = await api(port, `/api/admin/contests/${contestId}`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        title: 'مسابقه چهارگزینه‌ای ویرایش‌شده',
        questionText: mcqContest.data.questionText,
        questionType: 'mcq',
        prizeCount: 2,
        prizeAmountLabel: 'جایزه',
        options: [],
        correctIndex: 0,
        imageUrl: mcqContest.data.imageUrl,
      },
    });
    assert.equal(editContest.status, 200);
    assert.equal(editContest.data.title, 'مسابقه چهارگزینه‌ای ویرایش‌شده');
    assert.equal(editContest.data.prizeCount, 2);

    const submission = await api(port, `/api/contests/${contestId}/submit`, {
      method: 'POST',
      token: tokenA,
      body: { selectedOptionId: correctOptionId },
    });
    assert.equal(submission.status, 201);

    const draw = await api(port, `/api/admin/contests/${contestId}/draw`, {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(draw.status, 200);
    assert.equal(draw.data.winners.length, 1);

    const drawAgain = await api(port, `/api/admin/contests/${contestId}/draw`, {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(drawAgain.status, 400);

    const hideWinners = await api(port, `/api/admin/contests/${contestId}/toggle`, {
      method: 'POST',
      token: adminToken,
      body: { key: 'autoPublishWinners' },
    });
    assert.equal(hideWinners.status, 200);
    const privateBootstrap = await api(port, '/api/bootstrap', { token: tokenA });
    const privateContest = privateBootstrap.data.contests.find((contest: any) => contest.id === contestId);
    assert.equal(privateContest.winners.length, 0);
    assert.equal(privateContest.drawSeed, undefined);

    const showWinners = await api(port, `/api/admin/contests/${contestId}/toggle`, {
      method: 'POST',
      token: adminToken,
      body: { key: 'autoPublishWinners' },
    });
    assert.equal(showWinners.status, 200);
    const publicBootstrap = await api(port, '/api/bootstrap', { token: tokenA });
    const publicContest = publicBootstrap.data.contests.find((contest: any) => contest.id === contestId);
    assert.equal(publicContest.winners.length, 1);
    assert.equal(publicContest.drawProof.algorithm, 'sha256-seed-entry-v1');
    const drawVerification = await api(port, `/api/contests/${contestId}/draw-verification`);
    assert.equal(drawVerification.status, 200);
    assert.equal(drawVerification.data.available, true);
    assert.equal(drawVerification.data.verified, true);

    const scheduledContest = await api(port, '/api/admin/contests', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'مسابقه زمان‌بندی‌شده آزمون',
        questionText: 'این مسابقه بعداً آغاز می‌شود.',
        questionType: 'descriptive',
        prizeCount: 1,
        prizeAmountLabel: 'جایزه',
        options: [],
        correctIndex: 0,
        startsAt: new Date(Date.now() + 60_000).toISOString(),
        endsAt: new Date(Date.now() + 3_600_000).toISOString(),
      },
    });
    assert.equal(scheduledContest.status, 201);
    assert.equal(scheduledContest.data.status, 'scheduled');
    const scheduledId = scheduledContest.data.id as string;
    const activateScheduled = await api(port, `/api/admin/contests/${scheduledId}`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        title: 'مسابقه زمان‌بندی‌شده آزمون',
        questionText: 'این مسابقه بعداً آغاز می‌شود.',
        questionType: 'descriptive',
        prizeCount: 1,
        prizeAmountLabel: 'جایزه',
        options: [],
        correctIndex: 0,
        startsAt: new Date(Date.now() - 1_000).toISOString(),
        endsAt: new Date(Date.now() + 3_600_000).toISOString(),
      },
    });
    assert.equal(activateScheduled.status, 200);
    assert.equal(activateScheduled.data.status, 'active');

    const spamPost = await api(port, '/api/posts', {
      method: 'POST',
      token: tokenA,
      body: { content: 'https://example.com https://example.org' },
    });
    assert.equal(spamPost.status, 400);

    const postForReport = await api(port, '/api/posts', {
      method: 'POST',
      token: tokenA,
      body: { content: 'پست برای گزارش نظارتی' },
    });
    assert.equal(postForReport.status, 201);
    const reportedPostId = postForReport.data.id as string;
    const report = await api(port, `/api/posts/${reportedPostId}/report`, {
      method: 'POST',
      token: tokenB,
      body: { reason: 'گزارش آزمون' },
    });
    assert.equal(report.status, 201);

    const casesBootstrap = await api(port, '/api/bootstrap', { token: adminToken });
    const reportedCase = casesBootstrap.data.cases.find(
      (moderationCase: any) => moderationCase.postId === reportedPostId && moderationCase.accusedHandle === '@testusera'
    );
    assert(reportedCase);
    const muteVerdict = await api(port, `/api/admin/cases/${reportedCase.id}/verdict`, {
      method: 'POST',
      token: adminToken,
      body: { verdict: 'mute_24h', auditNote: 'سکوت آزمایشی' },
    });
    assert.equal(muteVerdict.status, 200);
    const mutedPost = await api(port, '/api/posts', {
      method: 'POST',
      token: tokenA,
      body: { content: 'این پست نباید ثبت شود' },
    });
    assert.equal(mutedPost.status, 403);

    const deleteVerdict = await api(port, '/api/admin/cases/case-1/verdict', {
      method: 'POST',
      token: adminToken,
      body: { verdict: 'delete_warn', auditNote: 'حذف کامنت آزمایشی' },
    });
    assert.equal(deleteVerdict.status, 200);
    const afterDeleteBootstrap = await api(port, '/api/bootstrap', { token: adminToken });
    assert.equal(afterDeleteBootstrap.data.comments.some((comment: any) => comment.id === 'comment-1'), false);
    assert.equal(afterDeleteBootstrap.data.posts.some((post: any) => post.id === 'post-1'), true);

    const enableMaintenance = await api(port, '/api/admin/system/toggle', {
      method: 'POST',
      token: adminToken,
      body: { key: 'maintenanceMode' },
    });
    assert.equal(enableMaintenance.status, 200);
    assert.equal(enableMaintenance.data.maintenanceMode, true);
    const userDuringMaintenance = await api(port, '/api/bootstrap', { token: tokenB });
    assert.equal(userDuringMaintenance.status, 503);
    const adminDuringMaintenance = await api(port, '/api/bootstrap', { token: adminToken });
    assert.equal(adminDuringMaintenance.status, 200);
    const disableMaintenance = await api(port, '/api/admin/system/toggle', {
      method: 'POST',
      token: adminToken,
      body: { key: 'maintenanceMode' },
    });
    assert.equal(disableMaintenance.status, 200);
    assert.equal(disableMaintenance.data.maintenanceMode, false);

    const clearCache = await api(port, '/api/admin/system/clear-cache', {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(clearCache.status, 200);
    assert.equal(clearCache.data.cacheSizeMb, 0);
    const afterClearCache = await api(port, '/api/bootstrap', { token: adminToken });
    assert.equal(afterClearCache.status, 200);
  } finally {
    child.kill('SIGTERM');
    await rm(dataDir, { recursive: true, force: true });
  }
});
