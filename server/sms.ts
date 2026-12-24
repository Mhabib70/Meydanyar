export interface SmsProviderConfig {
  sid: string;
  token: string;
  from: string;
  baseUrl: string;
}

export function getSmsProviderConfig(): SmsProviderConfig | null {
  const sid = process.env.SMS_PROVIDER_SID?.trim();
  const token = process.env.SMS_PROVIDER_TOKEN?.trim();
  const from = process.env.SMS_PROVIDER_FROM?.trim();
  if (!sid || !token || !from) return null;
  return {
    sid,
    token,
    from,
    baseUrl: process.env.SMS_PROVIDER_BASE_URL?.trim() || 'https://api.twilio.com',
  };
}

export function isSmsConfigured(): boolean {
  return getSmsProviderConfig() !== null;
}

export function toE164Phone(phone: string): string {
  const normalized = phone.replace(/\D/g, '');
  if (/^09\d{9}$/.test(normalized)) return `+98${normalized.slice(1)}`;
  if (normalized.startsWith('98') && normalized.length === 12) return `+${normalized}`;
  return normalized.startsWith('+') ? normalized : `+${normalized}`;
}

export async function sendSmsOtp(phone: string, code: string): Promise<void> {
  const config = getSmsProviderConfig();
  if (!config) throw new Error('SMS provider is not configured');
  const baseUrl = config.baseUrl.replace(/\/$/, '');
  const response = await fetch(`${baseUrl}/2010-04-01/Accounts/${encodeURIComponent(config.sid)}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.sid}:${config.token}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      To: toE164Phone(phone),
      From: config.from,
      Body: `کد ورود میدان‌یار: ${code}. این کد تا ۵ دقیقه معتبر است.`,
    }),
  });
  if (!response.ok) throw new Error(`SMS provider returned ${response.status}`);
}
