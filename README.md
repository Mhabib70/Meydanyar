# میدان‌یار

وب‌اپ شبکه اجتماعی، گروه‌ها، پیام‌رسانی و مسابقات میدان‌یار با React، Express و Prisma.

## اجرا محلی

```bash
bun install
bunx prisma generate
bun run dev
```

سرور به‌صورت پیش‌فرض روی `127.0.0.1:3000` گوش می‌دهد. برای استفاده از PostgreSQL، `DATABASE_URL` را در محیط تنظیم کنید و سپس:

```bash
bunx prisma migrate deploy
```

برای توسعه محلی نیز می‌توانید از `bunx prisma db push` استفاده کنید. migration نسخه‌شده در `prisma/migrations/000_init` قرار دارد. اگر دیتابیس قدیمی با جدول `AppState` دارید، ابتدا `bunx prisma db push` را اجرا کنید و سپس `bunx prisma migrate resolve --applied 000_init` را برای baseline زدن اجرا کنید؛ داده موجود حفظ می‌شود.

بدون `DATABASE_URL`، داده در `DATA_DIR/hamnava-db.json` ذخیره می‌شود. با PostgreSQL، رکوردهای رابطه‌ای برای entityهای اصلی استفاده می‌شوند و `AppState` فقط برای سازگاری و migration داده قدیمی نگه داشته می‌شود؛ nested payloadها JSON هستند.

## سرویس‌های اختیاری

همه سرویس‌ها بدون credentials غیرفعال هستند و هرگز با داده ساختگی موفقیت نشان نمی‌دهند.

- **SMS OTP:** `SMS_PROVIDER_SID`, `SMS_PROVIDER_TOKEN`, `SMS_PROVIDER_FROM` را تنظیم کنید. provider باید API سازگار با Twilio Messages باشد؛ `SMS_PROVIDER_BASE_URL` برای providerهای دیگر قابل تغییر است.
- **Web Push:** `PUSH_VAPID_PUBLIC`, `PUSH_VAPID_PRIVATE` و `PUSH_VAPID_SUBJECT` را تنظیم کنید. اشتراک از تنظیمات اعلان‌ها در مرورگر ثبت می‌شود.
- **S3:** `S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` و `AWS_REGION` را تنظیم کنید. برای S3-compatible storage می‌توانید `S3_ENDPOINT` و `S3_FORCE_PATH_STYLE` را نیز مقدار دهید. تصاویر از `/api/files/:filename` سرو می‌شوند.

نمونه همه متغیرها در `.env.example` است. secrets را در git commit نکنید.

## بررسی

```bash
bun run lint
bun test
bun run build
```

تست PostgreSQL فقط با `TEST_DATABASE_URL` روی آدرس loopback اجرا می‌شود. تست‌های SMS و S3 از سرورهای mock محلی استفاده می‌کنند و به سرویس خارجی نیاز ندارند.
