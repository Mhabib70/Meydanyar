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

test('user posts, reactions and privacy integration', async () => {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'meydanyar-user-test-'));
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
    const userBId = registerB.data.user.id as string;

    const publicPost = await api(port, '/api/posts', {
      method: 'POST',
      token: tokenA,
      body: { content: 'پست عمومی آزمون', audience: 'public' },
    });
    assert.equal(publicPost.status, 201);
    const publicPostId = publicPost.data.id as string;

    const bootstrapA = await api(port, '/api/bootstrap', { token: tokenA });
    const ownPostA = bootstrapA.data.posts.find((post: any) => post.id === publicPostId);
    assert.equal(ownPostA.likedByMe, true);

    const bootstrapB = await api(port, '/api/bootstrap', { token: tokenB });
    const ownPostB = bootstrapB.data.posts.find((post: any) => post.id === publicPostId);
    assert.equal(ownPostB.likedByMe, false);

    const likeB = await api(port, `/api/posts/${publicPostId}/like`, { method: 'POST', token: tokenB });
    assert.equal(likeB.status, 200);
    const bootstrapBAfterLike = await api(port, '/api/bootstrap', { token: tokenB });
    assert.equal(bootstrapBAfterLike.data.posts.find((post: any) => post.id === publicPostId).likedByMe, true);
    const bootstrapAAfterBLike = await api(port, '/api/bootstrap', { token: tokenA });
    assert.equal(bootstrapAAfterBLike.data.posts.find((post: any) => post.id === publicPostId).likedByMe, true);

    const unlikeA = await api(port, `/api/posts/${publicPostId}/like`, { method: 'POST', token: tokenA });
    assert.equal(unlikeA.status, 200);
    const bootstrapAAfterUnlike = await api(port, '/api/bootstrap', { token: tokenA });
    assert.equal(bootstrapAAfterUnlike.data.posts.find((post: any) => post.id === publicPostId).likedByMe, false);
    const bootstrapBAfterAUnlike = await api(port, '/api/bootstrap', { token: tokenB });
    assert.equal(bootstrapBAfterAUnlike.data.posts.find((post: any) => post.id === publicPostId).likedByMe, true);

    const invalidPoll = await api(port, '/api/posts', {
      method: 'POST',
      token: tokenA,
      body: {
        content: 'نظرسنجی نامعتبر',
        poll: { question: 'سوال', options: [{ text: 'فقط یک گزینه' }] },
      },
    });
    assert.equal(invalidPoll.status, 400);

    const pollPost = await api(port, '/api/posts', {
      method: 'POST',
      token: tokenA,
      body: {
        content: 'نظرسنجی آزمون',
        poll: { question: 'کدام گزینه؟', options: [{ text: 'اول' }, { text: 'دوم' }] },
      },
    });
    assert.equal(pollPost.status, 201);
    const pollPostId = pollPost.data.id as string;
    const pollOptionId = pollPost.data.poll.options[0].id as string;

    const vote = await api(port, `/api/posts/${pollPostId}/vote`, {
      method: 'POST',
      token: tokenB,
      body: { optionId: pollOptionId },
    });
    assert.equal(vote.status, 200);
    const voteAgain = await api(port, `/api/posts/${pollPostId}/vote`, {
      method: 'POST',
      token: tokenB,
      body: { optionId: pollOptionId },
    });
    assert.equal(voteAgain.status, 409);

    const bootstrapAPoll = await api(port, '/api/bootstrap', { token: tokenA });
    assert.equal(bootstrapAPoll.data.posts.find((post: any) => post.id === pollPostId).poll.votedOptionId, null);
    const bootstrapBPoll = await api(port, '/api/bootstrap', { token: tokenB });
    assert.equal(bootstrapBPoll.data.posts.find((post: any) => post.id === pollPostId).poll.votedOptionId, pollOptionId);

    const joinGroup = await api(port, '/api/groups/grp-rasht/membership', {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(joinGroup.status, 200);
    assert.equal(joinGroup.data.isMember, true);

    const groupPost = await api(port, '/api/posts', {
      method: 'POST',
      token: tokenA,
      body: { content: 'پست گروه رشت', audience: 'group', groupId: 'grp-rasht' },
    });
    assert.equal(groupPost.status, 201);
    const groupPostId = groupPost.data.id as string;
    const bootstrapAGroup = await api(port, '/api/bootstrap', { token: tokenA });
    assert.equal(bootstrapAGroup.data.posts.some((post: any) => post.id === groupPostId), true);
    const bootstrapBGroup = await api(port, '/api/bootstrap', { token: tokenB });
    assert.equal(bootstrapBGroup.data.posts.some((post: any) => post.id === groupPostId), false);

    const forbiddenGroupPost = await api(port, '/api/posts', {
      method: 'POST',
      token: tokenB,
      body: { content: 'پست غیرمجاز گروه', audience: 'group', groupId: 'grp-rasht' },
    });
    assert.equal(forbiddenGroupPost.status, 400);

    const followersPost = await api(port, '/api/posts', {
      method: 'POST',
      token: tokenA,
      body: { content: 'پست فقط دنبال‌کنندگان', audience: 'followers' },
    });
    assert.equal(followersPost.status, 201);
    const followersPostId = followersPost.data.id as string;
    const bootstrapBFollowers = await api(port, '/api/bootstrap', { token: tokenB });
    assert.equal(bootstrapBFollowers.data.posts.some((post: any) => post.id === followersPostId), false);

    const comment = await api(port, `/api/posts/${publicPostId}/comments`, {
      method: 'POST',
      token: tokenA,
      body: { content: 'دیدگاه آزمون' },
    });
    assert.equal(comment.status, 201);
    const commentId = comment.data.id as string;
    const commentLike = await api(port, `/api/comments/${commentId}/like`, { method: 'POST', token: tokenB });
    assert.equal(commentLike.status, 200);
    const bootstrapAComment = await api(port, '/api/bootstrap', { token: tokenA });
    assert.equal(bootstrapAComment.data.comments.find((item: any) => item.id === commentId).likedByMe, false);
    const bootstrapBComment = await api(port, '/api/bootstrap', { token: tokenB });
    assert.equal(bootstrapBComment.data.comments.find((item: any) => item.id === commentId).likedByMe, true);

    const privateAccount = await api(port, '/api/settings/privacy', {
      method: 'PATCH',
      token: tokenA,
      body: { key: 'privateAccount' },
    });
    assert.equal(privateAccount.status, 200);
    assert.equal(privateAccount.data.privateAccount, true);
    const bootstrapBPrivate = await api(port, '/api/bootstrap', { token: tokenB });
    assert.equal(bootstrapBPrivate.data.posts.some((post: any) => post.authorId === userAId), false);
    const bootstrapAPrivate = await api(port, '/api/bootstrap', { token: tokenA });
    assert.equal(bootstrapAPrivate.data.posts.some((post: any) => post.id === publicPostId), true);

    const hideOnline = await api(port, '/api/settings/privacy', {
      method: 'PATCH',
      token: tokenA,
      body: { key: 'showOnlineStatus' },
    });
    assert.equal(hideOnline.status, 200);
    assert.equal(hideOnline.data.showOnlineStatus, false);
    const bootstrapBOnline = await api(port, '/api/bootstrap', { token: tokenB });
    assert.equal(bootstrapBOnline.data.users.find((user: any) => user.id === userAId).isOnline, false);
    const bootstrapAOnline = await api(port, '/api/bootstrap', { token: tokenA });
    assert.equal(bootstrapAOnline.data.users.find((user: any) => user.id === userAId).isOnline, true);

    const follow = await api(port, `/api/users/${userAId}/follow`, { method: 'POST', token: tokenB });
    assert.equal(follow.status, 200);
    assert.equal(follow.data.isFollowing, true);
    const bootstrapBFollow = await api(port, '/api/bootstrap', { token: tokenB });
    assert.equal(bootstrapBFollow.data.users.find((user: any) => user.id === userAId).isFollowing, true);
    const unfollow = await api(port, `/api/users/${userAId}/follow`, { method: 'POST', token: tokenB });
    assert.equal(unfollow.status, 200);
    assert.equal(unfollow.data.isFollowing, false);

    const sessionsA = await api(port, '/api/bootstrap', { token: tokenA });
    assert.equal(sessionsA.data.sessions.length, 1);
    assert.equal(sessionsA.data.sessions[0].isCurrent, true);
    assert.equal(sessionsA.data.sessions[0].userId, userAId);
    assert.notEqual(userBId, userAId);
  } finally {
    child.kill('SIGTERM');
    await rm(dataDir, { recursive: true, force: true });
  }
});
