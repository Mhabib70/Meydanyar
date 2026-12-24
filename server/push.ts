import * as webpush from 'web-push';
import type { ServerDatabase, StoredPushSubscription } from './db.ts';

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export function getPushPublicKey(): string | null {
  return process.env.PUSH_VAPID_PUBLIC?.trim() || null;
}

export function isPushConfigured(): boolean {
  return Boolean(
    getPushPublicKey() &&
    process.env.PUSH_VAPID_PRIVATE?.trim() &&
    process.env.PUSH_VAPID_SUBJECT?.trim()
  );
}

export function validatePushSubscription(input: unknown): Pick<StoredPushSubscription, 'endpoint' | 'p256dh' | 'auth'> | null {
  if (!input || typeof input !== 'object') return null;
  const value = input as Record<string, unknown>;
  const endpoint = typeof value.endpoint === 'string' ? value.endpoint.trim() : '';
  const p256dh = typeof value.p256dh === 'string' ? value.p256dh.trim() : '';
  const auth = typeof value.auth === 'string' ? value.auth.trim() : '';
  if (!endpoint || !p256dh || !auth || endpoint.length > 2048 || p256dh.length > 512 || auth.length > 512) return null;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
  } catch {
    return null;
  }
  return { endpoint, p256dh, auth };
}

export async function deliverPushNotification(
  db: ServerDatabase,
  userId: string,
  payload: PushPayload
): Promise<{ sent: number; failed: number }> {
  if (!isPushConfigured()) return { sent: 0, failed: 0 };
  const subscriptions = db.pushSubscriptions.filter((subscription) => subscription.userId === userId);
  try {
    webpush.setVapidDetails(
      process.env.PUSH_VAPID_SUBJECT!.trim(),
      getPushPublicKey()!,
      process.env.PUSH_VAPID_PRIVATE!.trim()
    );
  } catch {
    return { sent: 0, failed: subscriptions.length };
  }
  const invalidEndpoints: string[] = [];
  let sent = 0;
  let failed = 0;
  await Promise.all(subscriptions.map(async (subscription) => {
    try {
      await webpush.sendNotification(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        JSON.stringify(payload),
        { TTL: 24 * 60 * 60 }
      );
      sent += 1;
    } catch (error) {
      failed += 1;
      const statusCode = (error as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) invalidEndpoints.push(subscription.endpoint);
    }
  }));
  if (invalidEndpoints.length > 0) {
    db.pushSubscriptions = db.pushSubscriptions.filter(
      (subscription) => !invalidEndpoints.includes(subscription.endpoint)
    );
  }
  return { sent, failed };
}
