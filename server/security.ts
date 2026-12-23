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

export const ADMIN_PHONE = normalizePhone(process.env.ADMIN_PHONE || '09105912852');

export function isAdminPhone(phone: unknown): boolean {
  const normalized = normalizePhone(phone);
  return Boolean(normalized && normalized === ADMIN_PHONE);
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
  const remainingSeconds = contest.endsAt
    ? Math.max(0, Math.floor((contest.endsAt - now) / 1000))
    : contest.remainingSeconds;

  const hideKey =
    !opts.isAdmin &&
    contest.status === 'active' &&
    contest.hideAnswerWhileActive;

  const myEntry = opts.userId
    ? contest.entries.find((e) => e.userId === opts.userId)
    : undefined;

  return {
    ...contest,
    remainingSeconds,
    correctOptionId: hideKey ? undefined : contest.correctOptionId,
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

export function drawWinnersCrypto(
  contest: ContestItem,
  winnerCount: number
): { winners: ContestItem['winners']; drawSeed: string } {
  const eligible = contest.entries.filter((entry) => entry.isCorrect === true);
  const pool = [...eligible];
  const count = Math.min(Math.max(1, winnerCount), pool.length);
  const drawSeed = crypto.randomBytes(8).toString('hex');
  const winners: ContestItem['winners'] = [];

  for (let i = 0; i < count; i++) {
    const idx = crypto.randomInt(0, pool.length);
    const [picked] = pool.splice(idx, 1);
    if (!picked) break;
    winners.push({
      id: `win-${contest.cycleNumber}-${i + 1}`,
      name: picked.userName,
      city: picked.userCity,
      prize: contest.prizeAmountLabel,
      trackingCode: picked.trackingCode,
    });
  }

  return { winners, drawSeed };
}

export function sanitizeTextInput(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLength);
}

export function isSafeImageUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  return undefined;
}
