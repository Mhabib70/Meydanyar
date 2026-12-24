import crypto from 'node:crypto';
import path from 'node:path';
import type { ContestItem } from '../src/types/hamnava.ts';

export const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const DIGIT_MAP: Record<string, string> = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

export function normalizePhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let normalized = raw
    .trim()
    .replace(/[۰-۹٠-٩]/g, (ch) => DIGIT_MAP[ch] ?? ch)
    .replace(/[\s\-()]/g, '');
  if (normalized.startsWith('+98')) {
    normalized = `0${normalized.slice(3)}`;
  } else if (normalized.startsWith('0098')) {
    normalized = `0${normalized.slice(4)}`;
  } else if (normalized.startsWith('98') && normalized.length === 12) {
    normalized = `0${normalized.slice(2)}`;
  }
  return normalized.replace(/\D/g, '');
}

export function isValidIranPhone(phone: string): boolean {
  return /^09\d{9}$/.test(phone);
}

const VIDEO_EXT_RE = /\.(mp4|mov|webm|mkv|avi|flv|wmv|m4v|3gp)(\?|#|$)/i;

export function isVideoContent(input: unknown): boolean {
  if (typeof input !== 'string') return false;
  const trimmed = input.trim().toLowerCase();
  return trimmed.startsWith('data:video/') || VIDEO_EXT_RE.test(trimmed);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, keyBuf.length);
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_PERIOD_SECONDS = 30;

function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
      value &= (1 << bits) - 1;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function base32Decode(value: string): Buffer {
  const normalized = value.toUpperCase().replace(/[\s=-]/g, '');
  const bytes: number[] = [];
  let bits = 0;
  let buffer = 0;
  for (const char of normalized) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) throw new Error('Invalid base32 secret');
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >>> bits) & 0xff);
      buffer &= (1 << bits) - 1;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

function totpAtCounter(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', key).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function generateTotpCode(secret: string, timestamp = Date.now()): string {
  return totpAtCounter(secret, Math.floor(timestamp / 1000 / TOTP_PERIOD_SECONDS));
}

export function verifyTotpCode(secret: string, code: string, timestamp = Date.now(), window = 1): boolean {
  const normalized = code
    .trim()
    .replace(/[۰-۹]/g, (char) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(char)))
    .replace(/[٠-٩]/g, (char) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(char)))
    .replace(/\s/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  const counter = Math.floor(timestamp / 1000 / TOTP_PERIOD_SECONDS);
  try {
    for (let offset = -window; offset <= window; offset += 1) {
      const candidateCounter = counter + offset;
      if (candidateCounter < 0) continue;
      if (timingSafeStringEqual(normalized, totpAtCounter(secret, candidateCounter))) return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function totpOAuthUrl(secret: string, accountName: string): string {
  const issuer = 'MeydanYar';
  const label = encodeURIComponent(`${issuer}:${accountName}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function safeResolveInside(baseDir: string, targetName: string): string | null {
  const cleanName = path.basename(targetName);
  const resolvedBase = path.resolve(baseDir);
  const resolved = path.resolve(resolvedBase, cleanName);
  if (!resolved.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolved;
}

export function detectImageExtensionFromMagic(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  // GIF: GIF87a / GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
    return 'gif';
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

export function sanitizeContestForClient(
  contest: ContestItem,
  opts: { isAdmin: boolean; userId?: string | null }
): ContestItem {
  const now = Date.now();
  const remainingSeconds = contest.status === 'scheduled' && contest.startsAt
    ? Math.max(0, Math.floor((contest.startsAt - now) / 1000))
    : contest.endsAt
      ? Math.max(0, Math.floor((contest.endsAt - now) / 1000))
      : contest.remainingSeconds;

  const hideKey =
    !opts.isAdmin &&
    contest.status !== 'completed' &&
    contest.hideAnswerWhileActive;
  const publishWinners = opts.isAdmin || contest.autoPublishWinners;

  const myEntry = opts.userId
    ? contest.entries.find((e) => e.userId === opts.userId)
    : undefined;

  return {
    ...contest,
    remainingSeconds,
    correctOptionId: hideKey ? undefined : contest.correctOptionId,
    winners: publishWinners ? contest.winners : [],
    drawSeed: publishWinners ? contest.drawSeed : undefined,
    drawSeedHash: publishWinners ? contest.drawSeedHash : undefined,
    drawProof: publishWinners ? contest.drawProof : undefined,
    // Hide individual tracking codes & descriptive answers of other users from public clients
    entries: opts.isAdmin
      ? contest.entries
      : contest.entries.slice(0, 6).map((entry) => ({
          id: entry.id,
          userId: entry.userId,
          userName: entry.userName,
          userCity: entry.userCity,
          submittedAt: entry.submittedAt,
          trackingCode: entry.userId === opts.userId ? entry.trackingCode : '••••',
          isCorrect: hideKey ? null : entry.isCorrect,
        })),
    userSubmitted: myEntry
      ? {
          trackingCode: myEntry.trackingCode,
          selectedOptionId: myEntry.selectedOptionId,
          descriptiveAnswer: myEntry.descriptiveAnswer,
          submittedAt: myEntry.submittedAt,
        }
      : null,
  };
}

function drawCommitment(seed: string, entryId: string): string {
  return crypto.createHash('sha256').update(`${seed}:${entryId}`).digest('hex');
}

function compareDrawEntries(a: { id: string; commitment: string }, b: { id: string; commitment: string }): number {
  if (a.commitment !== b.commitment) return a.commitment < b.commitment ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function drawWinnersCrypto(
  contest: ContestItem,
  winnerCount: number
): {
  winners: ContestItem['winners'];
  drawSeed: string;
  drawSeedHash: string;
  drawProof: NonNullable<ContestItem['drawProof']>;
} {
  const eligible = contest.entries
    .filter((entry) => entry.isCorrect === true)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const count = Math.min(Math.max(1, winnerCount), eligible.length);
  const drawSeed = crypto.randomBytes(32).toString('hex');
  const drawSeedHash = crypto.createHash('sha256').update(drawSeed).digest('hex');
  const entries = eligible
    .map((entry) => ({ id: entry.id, commitment: drawCommitment(drawSeed, entry.id) }))
    .sort(compareDrawEntries);
  const selected = entries.slice(0, count);
  const winners: ContestItem['winners'] = selected.map((item, index) => {
    const picked = eligible.find((entry) => entry.id === item.id)!;
    return {
      id: `win-${contest.cycleNumber}-${index + 1}`,
      entryId: picked.id,
      name: picked.userName,
      city: picked.userCity,
      prize: contest.prizeAmountLabel,
      trackingCode: picked.trackingCode,
    };
  });
  const drawProof: NonNullable<ContestItem['drawProof']> = {
    algorithm: 'sha256-seed-entry-v1',
    seedHash: drawSeedHash,
    entries,
    winnerEntryIds: selected.map((item) => item.id),
  };
  return { winners, drawSeed, drawSeedHash, drawProof };
}

export function verifyContestDraw(contest: ContestItem): boolean {
  const proof = contest.drawProof;
  if (!contest.drawSeed || !contest.drawSeedHash || !proof || proof.algorithm !== 'sha256-seed-entry-v1') return false;
  const seedHash = crypto.createHash('sha256').update(contest.drawSeed).digest('hex');
  if (seedHash !== contest.drawSeedHash || seedHash !== proof.seedHash) return false;
  const entries = proof.entries.map((entry) => ({
    id: entry.id,
    commitment: drawCommitment(contest.drawSeed!, entry.id),
  })).sort(compareDrawEntries);
  if (entries.some((entry, index) => entry.commitment !== proof.entries[index]?.commitment || entry.id !== proof.entries[index]?.id)) return false;
  const expectedWinners = entries.slice(0, proof.winnerEntryIds.length).map((entry) => entry.id);
  if (expectedWinners.length !== proof.winnerEntryIds.length) return false;
  const winnerEntryIds = contest.winners.map((winner) => winner.entryId).filter((id): id is string => Boolean(id));
  return (
    expectedWinners.every((id, index) => id === proof.winnerEntryIds[index]) &&
    winnerEntryIds.length === proof.winnerEntryIds.length &&
    winnerEntryIds.every((id, index) => id === proof.winnerEntryIds[index])
  );
}

export function sanitizeTextInput(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLength);
}

export function isSafeImageUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/api/files/') || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  return undefined;
}
