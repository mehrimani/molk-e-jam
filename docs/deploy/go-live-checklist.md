# چک‌لیست حیاتی پیش از Go-Live بک‌اند «مُلکِ جَم»

> تمام تغییرات کدی آماده‌سازی پروداکشن انجام و با تست‌ها تأیید شده‌اند (`108/108 Passed`).
> این سند فقط **موارد عملیاتی، رازها و زیرساخت‌های بیرونی** را نگه می‌دارد که در زمان Deploy واقعی باید تکمیل شوند.

---

## ۱. متغیرهای محیطی و رازها (Secret Manager / `.env.prod`)
> هیچ‌کدام از این مقادیر نباید در Git ذخیره شوند.

- [ ] **`JWT_SIGNING_KEY`:** رشتهٔ تصادفی رمزنگاری‌شده با طول حداقل ۶۴ بایت (نه کلید پیش‌فرض Dev).
- [ ] **`POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD`**
- [ ] **`DATABASE_CONNECTION_STRING`:** شامل `SSL Mode=Require`، `Max Pool Size` و `Command Timeout` مناسب.
- [ ] **`CORS_ALLOWED_ORIGIN`:** فقط دامنه‌های واقعی وب/کلاینت مجاز.
- [ ] **`AllowedHosts`:** محدود به دامنه‌های واقعی API در `appsettings.Production.json` / env.
- [ ] **`ForwardedHeaders__KnownProxies` / `KnownNetworks`:** IP پراکسی/Caddy مورداعتماد برای ثبت IP واقعی کاربر در Rate Limit و لاگ.
- [ ] **پیامک OTP واقعی:** `SMS_ENDPOINT_URL`, `SMS_API_KEY`, `Sms__Sender`, `Sms__Template`.
- [ ] **تأیید هویت OAuth واقعی:** `GOOGLE_CLIENT_ID` (و در صورت فعال بودن Apple: `APPLE_CLIENT_ID`).
- [ ] **درگاه‌های پرداخت واقعی (حداقل یکی برای عبور از `ProductionSecurityGuard`):**
  - وب ایران: `ZARINPAL_MERCHANT_ID`, `ZARINPAL_CALLBACK_URL`
  - اندروید ایران: `Payment__AndroidPackageName`, `Payment__CafeBazaarAccessToken`, `Payment__MyketAccessToken`
  - بین‌الملل: `Payment__GooglePlayPackageName`, `Payment__GooglePlayAccessToken`, `Payment__AppleBearerToken`
- [ ] **Observability:** `OTEL_EXPORTER_OTLP_ENDPOINT` (اتصال به Grafana/Tempo/Prometheus/Seq یا Sentry).

---

## ۲. پایگاه‌داده PostgreSQL و Migration
- [ ] راه‌اندازی PostgreSQL 17 (Managed یا کانتینر `docker-compose.prod.yml`).
- [ ] گرفتن **بکاپ اولیه** قبل از اعمال Migration.
- [ ] اعمال Migration واقعی (یکی از دو روش):
  - اجرای اسکریپت ایجپوتنت [initial-postgres.sql](../../apps/api/src/MolkEJam.Api/Data/Migrations/Postgres/initial-postgres.sql)
  - یا `dotnet ef database update` روی `DATABASE_CONNECTION_STRING` واقعی.
- [ ] تأیید کارکرد `Database__AutoMigrateOnStartup = false` در پروداکشن.
- [ ] فعال‌سازی **بکاپ خودکار روزانه رمزنگاری‌شده** (خارج از سرور اصلی) با retention حداقل ۷ روزانه / ۴ هفتگی.
- [ ] اجرای **تمرین بازیابی (Restore Drill)** حداقل یک‌بار پیش از لانچ عمومی و سپس ماهانه.
- [ ] تست هم‌زمانی واقعی روی `WalletEntity.RowVersion` در PostgreSQL.

---

## ۳. Redis و پایداری کش/صف
- [ ] تأیید فعال بودن **AOF (`appendonly yes`, `appendfsync everysec`)** و volume پایدار.
- [ ] در صورت فشار حافظه یا رشد ترافیک: جداسازی Redis صف/ریت‌لیمیت (`noeviction`) از Redis کش (`allkeys-lru`).
- [ ] مانیتورینگ `used_memory`, `evicted_keys`, `connected_clients` و متریک `molk.redis.fallbacks`.
- [ ] تست قطع مصنوعی Redis وسط اجرا (تأیید اینکه لیدربورد از PostgreSQL پاسخ می‌دهد و سرور کرش نمی‌کند).

---

## ۴. دامنه، TLS، Reverse Proxy و Asset Pack / CDN
- [ ] تنظیم رکورد DNS دامنهٔ API و مقدار `API_DOMAIN` در [Caddyfile](../../deploy/Caddyfile).
- [ ] تأیید مسدود بودن عمومی مسیرهای `/health*` و `/alive` از بیرون (فقط شبکهٔ داخلی) و پالایش `?access_token=` از لاگ‌های Caddy.
- [ ] انتقال `packages/assets/pack` به Object Storage (ArvanCloud / S3 / Cloudflare R2) پشت CDN:
  - فایل‌های `.webp` / نسخه‌دار: `Cache-Control: public, max-age=31536000, immutable`
  - `manifest.json`: TTL کوتاه (`60s`)
- [ ] به‌روزرسانی آدرس پایهٔ Asset Pack در کلاینت وب و موبایل به URL شبکهٔ CDN.
- [ ] تأیید `Assets__ServeLocalPack = false` در پروداکشن.

---

## ۵. تست بار، Alerting و راستی‌آزمایی نهایی Go-Live
- [ ] اجرای تست بار (`k6` یا `Bombardier`):
  - ۵۰۰ تا ۱٬۰۰۰ کاربر هم‌زمان روی `PresenceHub` و `GET /api/dashboard`
  - ۱۰۰ اتاق فعال ۴ نفره روی `GameHub` با پرتاب تاس، تایمر و رجزخوانی
  - درخواست‌های هم‌زمان روی `WalletLedgerService` و `POST /api/market/iap/verify`
- [ ] تست `SIGTERM` / Restart وسط یک مسابقهٔ فعال (تأیید Flush شدن اسنپ‌شات و Reconnect سالم بازیکن).
- [ ] راه‌اندازی Alertهای فوری (Telegram/Slack/Pager):
  - `/health/ready` ناموفق > ۱ دقیقه
  - نرخ خطای `5xx` > ۲٪
  - خطای پرداخت (`molk.iap.failures`) یا OTP (`molk.otp.failures`)
  - انباشت یا `dead_letter` شدن `SettlementOutbox` (`molk.settlement.hook_failures`)
  - fallback مداوم Redis (`molk.redis.fallbacks`)
  - مصرف دیسک PostgreSQL > ۸۰٪ یا حافظهٔ Redis > ۸۰٪
- [ ] تأیید سبز بودن پایپ‌لاین CI ([backend-ci.yml](../../.github/workflows/backend-ci.yml)).
- [ ] تأیید دست‌نخورده بودن `legacy-prototype/`.

---

## مراجع مرتبط
- پلن تفصیلی: [backend-production-readiness-plan.md](../plans/backend-production-readiness-plan.md)
- اسپک اجرایی: [backend-production-readiness-spec.md](../specs/backend-production-readiness-spec.md)
- معماری: [ADR 0005](../adr/0005-single-node-postgres-redis-architecture.md) · [ADR 0007](../adr/0007-server-only-meta-campaign-and-liveops.md)
