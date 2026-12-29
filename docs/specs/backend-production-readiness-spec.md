# Spec: آماده‌سازی تولیدی (Production Readiness) بک‌اند «مُلکِ جَم»

> **برچسب پیشنهادی:** `ready-for-agent`  
> *(Issue Tracker پروژه هنوز تنظیم نشده است؛ برای انتشار مستقیم به‌عنوان Issue با برچسب `ready-for-agent` می‌توانید `/setup-matt-pocock-skills` را اجرا کنید.)*

## Problem Statement

بک‌اند «مُلکِ جَم» هم‌اکنون در محیط توسعه و تست روی SQLite و فروشگاه‌های درون‌حافظه به‌خوبی کار می‌کند و اسکلت اولیهٔ آداپتورهای PostgreSQL و Redis و OpenTelemetry نیز شکل گرفته است؛ اما چندین شکاف حیاتی مانع از راه‌اندازی امن، پایدار و قابل‌مقیاس نسخهٔ آنلاین در پروداکشن می‌شود:

- **تکامل ناامن پایگاه‌داده:** طرح پایگاه‌داده در زمان بالا آمدن سرور همچنان با ایجاد اولیهٔ خودکار ساخته می‌شود، هیچ Migration نسخه‌بندی‌شده‌ای برای PostgreSQL وجود ندارد، سیاست تلاش مجدد در خطاهای موقت پایگاه‌داده و پارامترهای اتصال امن تنظیم نشده‌اند، برخی ایندکس‌های مرکب پرتکرار جا افتاده‌اند و داده‌های منقضی (توکن‌ها، چالش‌های OTP، اعلان‌های خوانده‌شده و اسنپ‌شات اتاق‌های قدیمی) هیچ پاک‌سازی دوره‌ای ندارند.
- **نقص در گارد امنیتی و نبود سرویس‌دهندگان واقعی:** در محیط پروداکشن پیاده‌سازی‌های توسعه ثبت نمی‌شوند، اما گارد شروع سرور فقط کلاس‌های توسعه را رد می‌کند و مقدار نبودن (null) پیاده‌سازی‌ها را مسدود نمی‌کند؛ در نتیجه سرور بدون پیاده‌سازی واقعی پیامک OTP، تأیید هویت OAuth و درگاه‌های پرداخت بالا می‌آید و هنگام درخواست بازیکن دچار خطای زمان اجرا می‌شود.
- **آسیب‌پذیری‌های HTTP، شبکه و SignalR:** سیاست CORS در پروداکشن باز است، فهرست میزبان‌های مجاز محدود نشده، هدرهای Proxy برای تشخیص IP واقعی و HTTPS فعال نیستند، هدرهای امنیتی و محدودیت اندازهٔ پیام SignalR تنظیم نشده‌اند، سرو فایل‌های ناشناس فعال است، نرخ‌گذاری سراسری و IPمحور وجود ندارد و توکن دسترسی در Query String هاب در لاگ‌های Proxy محافظت نشده است.
- **شکنندگی در برابر خطای Redis و نبود کش:** هیچ لایهٔ کشی برای کاتالوگ‌ها، رویداد زنده، فصل جاری، ویترین روزانه و بخش‌های کم‌تغییر داشبورد وجود ندارد؛ داشبورد در مسیر خواندن چندین عملیات زنجیره‌ای و حتی نوشتن/بذرپاشی انجام می‌دهد؛ آداپتورهای Redis در قطعی لحظه‌ای بدون Fallback خطای ۵۰۰ تولید می‌کنند و نرخ‌گذار درون‌حافظه نیز سطل‌های منقضی را پاک‌سازی نمی‌کند.
- **خطر از دست رفتن وضعیت بازی و جوایز در Runtime:** خطاهای ذخیره‌سازی اسنپ‌شات اتاق و خواندن اقلام ظاهری به‌صورت خاموش بلعیده می‌شوند و ذخیرهٔ اولیهٔ اتاق به‌صورت رهاشده اجرا می‌شود؛ حذف اتاق‌های منقضی با قفل اتاق هماهنگ نیست؛ هنگام ریستارت سرور اسنپ‌شات اتاق‌های فعال تخلیه و سپس بازیابی نمی‌شوند؛ و شکست لحظه‌ای هوک‌های تسویهٔ مسابقه باعث از دست رفتن دائمی جوایز و امتیازها می‌شود.
- **نبود دیدپذیری و بستهٔ استقرار:** مسیرهای سلامت در پروداکشن خاموش‌اند و اتصال واقعی PostgreSQL و Redis را بررسی نمی‌کنند؛ لاگ ساختاریافته با حذف اطلاعات حساس، متریک‌های اختصاصی بازی، هشدارها، کانتینر غیرریشه، فایل تنظیمات پروداکشن، پایپ‌لاین استقرار و انتقال بستهٔ دارایی‌ها به CDN هنوز آماده نشده‌اند.

## Solution

تبدیل بک‌اند تک‌نود معتبر «مُلکِ جَم» (مطابق تصمیم‌های معماری ADR 0005 و ADR 0007) به یک سرویس آمادهٔ پروداکشن در هفت محور هماهنگ، با حفظ کامل مسیر سبک SQLite/In-Memory در توسعه و تست و بدون هیچ تغییری در نمونهٔ اولیهٔ قدیمی:

1. **PostgreSQL نسخه‌بندی‌شده و بهداشت داده:** افزودن Migrationهای واقعی PostgreSQL، تلاش مجدد و تنظیمات اتصال امن، تکمیل ایندکس‌های مرکب جاافتاده، کارگر پاک‌سازی دوره‌ای داده‌های منقضی و روال بکاپ و تمرین بازیابی.
2. **لایهٔ کش چندسطحی و Redis تاب‌آور:** افزودن کش L1/L2 برای داده‌های خواندنی و ثابت (با ممنوعیت مطلق کش کردن کیف پول و پرداخت)، خارج کردن نوشتن و بذرپاشی از مسیر خواندن داشبورد، افزودن Fallback امن و کنترل خطا در تمام آداپتورهای Redis، پاک‌سازی سطل‌های منقضی نرخ‌گذار درون‌حافظه، و جداسازی فضای کلید/سیاست eviction کش از صف و نرخ‌گذاری.
3. **گارد امنیتی سخت‌گیر و سرویس‌دهندگان واقعی:** مسدود کردن مقدار null در گارد شروع پروداکشن و پیاده‌سازی آداپتورهای واقعی پیامک OTP، تأیید امضای Google/Apple OAuth و تأیید سروربه‌سرور پرداخت برای وب ایران، اندروید ایران و فروشگاه‌های بین‌المللی، تماماً با مدیریت امن رازها از متغیرهای محیطی / Secret Manager.
4. **سخت‌سازی HTTP، SignalR و Rate Limiting:** محدودسازی CORS و میزبان‌های مجاز، فعال‌سازی ForwardedHeaders و هدرهای امنیتی، حذف سرو فایل‌های ناشناس، پالایش توکن از لاگ‌ها، محدودسازی اندازه و تایم‌اوت پیام‌های SignalR و لغو ایمن انتظار قفل‌ها، و اعمال نرخ‌گذاری سراسری و ترکیبی `(IP + شماره)` / `(UserId + IP)` روی احراز هویت، پرداخت و تعاملات زنده.
5. **پایداری Runtime و تسویهٔ قابل‌اطمینان:** ثبت لاگ و متریک برای خطاهای ذخیره‌سازی اتاق و حذف فراخوانی‌های رهاشده، هماهنگی پاک‌سازی اتاق با قفل هم‌زمانی، تخلیهٔ اسنپ‌شات اتاق‌های فعال هنگام خاموشی کنترل‌شده و بازیابی آن‌ها پس از راه‌اندازی مجدد، و تضمین تحویل جوایز هوک‌های تسویه از طریق الگوی Outbox با تلاش مجدد idempotent.
6. **استقرار و CDN:** انتقال بستهٔ دارایی‌های تصویری به Object Storage/CDN، آماده‌سازی ایمیج کانتینر غیرریشه، فایل Compose پروداکشن، تنظیمات امن پروداکشن و پایپ‌لاین خودکار تست، بکاپ، Migration و استقرار.
7. **دیدپذیری و آمادگی Go-Live:** فعال‌سازی مسیرهای سلامت زنده بودن و آمادگی واقعی (PostgreSQL و Redis) در پروداکشن، لاگ JSON بدون افشای داده‌های حساس، متریک‌ها و هشدارهای اختصاصی بازی، و راستی‌آزمایی نهایی با تست بار و شبیه‌سازی قطعی Redis و ریستارت حین مسابقه.

## User Stories

### پایگاه‌داده و پایداری داده
1. As an operator deploying a new backend release, I want database schema changes applied through versioned PostgreSQL migrations instead of ad-hoc schema creation, so that all player accounts, **زرِ خزانه**, **گوهرِ فَرّه**, **گنجینه**, **گذرنامهٔ فصلی**, and **کارزارِ هفت‌خوان** records remain intact across upgrades.
2. As an operator running migrations in CI/CD, I want startup auto-migration disabled in production by default and an automatic backup taken before migrating, so that schema updates are predictable and reversible.
3. As a backend developer running local development or automated integration tests, I want SQLite and in-memory stores to keep working seamlessly without requiring external PostgreSQL or Redis instances, so that iteration and tests stay fast.
4. As an operator connecting to managed PostgreSQL over the public or private network, I want connection URI query parameters (such as SSL mode) preserved, connection pooling tuned, and transient failures retried automatically, so that brief network blips do not fail player actions.
5. As a player opening **صندوقِ گنج‌نامه**, notifications, or match history, I want composite indexes covering my active queries, so that response times stay fast as player and match counts grow.
6. As a player making concurrent **زرِ خزانه** or **گوهرِ فَرّه** transactions, I want optimistic concurrency checks on the wallet row verified against real PostgreSQL, so that balances can never go negative or double-spend under race conditions.
7. As a system operator, I want expired refresh tokens, consumed OTP challenges, old read notifications, and stale room snapshots purged automatically in batches, so that PostgreSQL storage and indexes stay compact and healthy.
8. As a system operator, I want automated daily encrypted PostgreSQL backups stored separately with regular restore drills, so that catastrophic failure does not wipe player progression.

### کش و تاب‌آوری Redis
9. As a player opening the dashboard, **چارسویِ کاروان**, **گذرنامهٔ فصلی**, **رجزخوانی**, or active live events, I want stable catalogs and low-churn metadata served from layered memory and Redis caches, so that pages load rapidly under peak traffic.
10. As a player checking my **زرِ خزانه**, **گوهرِ فَرّه**, or purchase verification status, I want balances and payment state read and written strictly from PostgreSQL without ever being cached, so that I always see exact authoritative balances.
11. As a player updating my profile or completing a match, I want my cached dashboard slice invalidated promptly, so that I never see stale league standing, rewards, or event progress.
12. As a player competing in **لیگِ شاهنشاهی**, I want leaderboard reads served fast from Redis with a safe automatic fallback to PostgreSQL if Redis temporarily disconnects, so that a short Redis outage does not break competitive views.
13. As a player viewing friends' online status or queuing for **لیگِ شاهنشاهی**, I want Redis connection errors handled gracefully without crashing worker loops or exposing unhandled server errors, so that the game degrades cleanly during infrastructure hiccups.
14. As a backend developer executing read-only dashboard requests, I want read paths free of side-effect writes and redundant seeding calls, so that dashboard latency drops and concurrent reads scale cleanly.
15. As a system operator running Redis in production, I want append-only persistence enabled and cache eviction policies isolated from matchmaking queues and rate-limit keys, so that high cache pressure never evicts active players from a queue or resets abuse counters.
16. As a system operator running in environments without Redis, I want the in-memory rate-limit store to periodically prune expired buckets, so that memory usage stays bounded over long uptimes.

### امنیت، هویت و پرداخت واقعی
17. As a release engineer deploying to production, I want startup blocked immediately if any of the OTP provider, OAuth verifier, or payment gateway is missing (null) or set to a development stub, so that a misconfigured server can never accept traffic.
18. As a release engineer deploying to production, I want startup blocked if the JWT signing key is missing, too short, or equal to the default development key, so that authentication tokens cannot be forged.
19. As a player verifying my phone number, I want OTP codes delivered via a real SMS provider with strict timeouts, controlled retries, and masked logs that never leak the OTP code or full phone number, so that account linking is reliable and private.
20. As a player linking a Google or Apple account, I want the server to cryptographically verify the ID token's signature, issuer, audience, and expiration against the provider's official keys, so that attackers cannot hijack accounts with forged tokens.
21. As a player purchasing **گوهرِ فَرّه** packs, **پیمانِ شاهی**, or non-starter heroes via web or app stores (Zarinpal, CafeBazaar, Myket, Google Play, Apple StoreKit), I want receipts verified strictly server-to-server against the exact expected SKU, currency, and amount with duplicate-receipt protection, so that purchases are secure and idempotent.
22. As a player making a payment request, I want non-idempotent gateway calls protected against blind automatic retries, so that payment initiation is not duplicated by transient network timeouts.
23. As a security engineer, I want all provider credentials and signing keys loaded exclusively from environment variables or a secret manager, never committed to repository config files, so that secrets remain protected.
24. As a player connecting from the official web or mobile client, I want CORS and allowed hosts locked down strictly to authorized domains in production, so that untrusted origins cannot make credentialed cross-origin requests.
25. As a player sitting behind a reverse proxy or CDN, I want forwarded client IP and HTTPS scheme respected strictly from configured trusted proxies, so that rate limiting, audit logs, and secure redirects operate on the real client identity.
26. As a security engineer, I want HSTS, standard security headers, disabled server-banner headers, and strict static-file MIME allowlisting enforced in production, so that common HTTP attack surfaces are minimized.
27. As an operator inspecting reverse proxy or application logs, I want real-time hub access tokens redacted from logged query strings, so that bearer tokens never leak into log storage.

### محدودسازی نرخ و امنیت SignalR
28. As a player or operator, I want global HTTP rate limiting plus strict composite limits on OTP request/verify `(IP + Phone)`, guest account creation `(IP)`, and IAP endpoints `(UserId + IP)` returning standard 429 responses with retry guidance, so that SMS abuse, account flooding, and payment probing are blocked.
29. As a player connected to an active match hub, I want incoming message sizes capped, keep-alive and client timeouts configured, and chat/**رجزخوانی** actions rate-limited, so that abusive clients cannot exhaust server memory or bandwidth.
30. As a player disconnecting while joining a room, I want room-gate waits to honor connection cancellation tokens, so that cancelled connections do not tie up concurrency slots.

### پایداری Runtime، خاموشی کنترل‌شده و تسویه
31. As an operator diagnosing live room issues, I want room snapshot persistence failures and cosmetic lookup errors logged with structured context (including room code) and metrics instead of swallowed silently, so that data persistence problems are visible immediately.
32. As a player creating a ranked, quick, or private room, I want initial room persistence errors observed and tracked safely rather than fired and forgotten, so that failures do not go unnoticed.
33. As an operator evicting stale rooms, I want room eviction coordinated safely with the room's concurrency gate and backed by a final persisted snapshot, so that active mutations never race against cleanup.
34. As a player in an ongoing match during a server deploy or restart, I want active rooms flushed to PostgreSQL on graceful shutdown (SIGTERM) and restored with full room metadata on startup, so that I can reconnect and finish my match without losing progress.
35. As a player finishing a match when a database or Redis hiccup occurs, I want every settlement hook (quests, achievements, **صندوقِ گنج‌نامه**, **لیگِ شاهنشاهی**, **گذرنامهٔ فصلی**, live events, campaign, telemetry) recorded in a transactional settlement outbox and retried idempotently with exponential backoff, so that no match reward or rating update is ever lost.

### استقرار، CDN و دیدپذیری
36. As a player on web or mobile downloading board and hero illustrations, I want the Asset Pack served from object storage behind a CDN with long immutable caching for versioned assets and short caching for the manifest, so that loads are fast and the API server is freed from serving static binaries.
37. As a release engineer operating the production stack, I want a multi-stage non-root container image, a clean dockerignore, a production compose topology (API, PostgreSQL, Redis, HTTPS/WebSocket reverse proxy), and a dedicated production configuration file, so that deployments are repeatable and least-privileged.
38. As a developer pushing changes, I want automated CI/CD to run all .NET and JS tests plus typechecking, build and push SHA-tagged images, back up and migrate PostgreSQL, and perform a rolling deploy gated on readiness health checks, so that faulty builds never receive traffic.
39. As an operator or load balancer monitoring the API, I want separate liveness and readiness health endpoints enabled in production (with readiness actively checking PostgreSQL and Redis without leaking sensitive internals, and restricted to internal networks), so that unhealthy nodes are removed from rotation automatically.
40. As an on-call engineer investigating incidents, I want structured JSON logs with trace/correlation/user/match/room identifiers and zero sensitive PII/secrets, alongside custom game metrics (active rooms, online players, queue length/wait, IAP/OTP failures, settlement outbox depth, Redis fallbacks, concurrency conflicts), so that bottlenecks and regressions are caught quickly.
41. As an on-call engineer, I want automated alerts triggered when readiness fails, 5xx rate spikes, IAP/settlement outbox errors accumulate, Redis falls back continuously, or PostgreSQL/Redis storage crosses threshold, so that incidents are addressed before widespread player impact.

### راستی‌آزمایی پیش از لانچ
42. As a release engineer preparing public launch, I want load tests covering 500–1,000 concurrent presence/dashboard users, 100 active four-player match rooms, concurrent wallet/IAP operations, simulated Redis outages, and mid-match restarts, so that production behavior is validated under realistic stress before Go-Live.

## Implementation Decisions

### Seams پیشنهادی برای تست (برای تأیید کاربر)
- **Seam 1 — میزبان HTTP و SignalR بک‌اند (`WebApplicationFactory` یکپارچه — بالاترین Seam موجود):** حفظ و گسترش فکتوری تست یکپارچه برای سنجش رفتارهای قابل‌مشاهدهٔ خارجی از طریق HTTP و SignalR (گارد امنیتی شروع پروداکشن و رد مقدار null، CORS/هدرهای امنیتی، Rate Limiting با `429` و `Retry-After`، مسیرهای سلامت liveness/readiness، کش و عدم کش کیف پول، Fallback خطای Redis، پاک‌سازی اتاق/ریستارت با بازیابی متادیتای اتاق، Outbox تسویه و کدهای خطای پایدار) با تزریق `Fake*` برای OTP/OAuth/پرداخت/زمان و امکان جایگزینی آداپتورهای حافظه‌ای با شبیه‌ساز خطای Redis.
- **Seam 2 — قرارداد آداپتورهای بیرونی (OTP / OAuth / Payment):** تست رفتار آداپتورهای واقعی در مرز HTTP با handler تزریق‌شده (بدون تماس با شبکهٔ واقعی) برای تأیید نگاشت صحیح پاسخ‌های موفق/ناموفق، تایم‌اوت، تطابق مبلغ/ارز/SKU، masking در لاگ و نبود retry کور روی پرداخت.
- **Seam 3 — راستی‌آزمایی PostgreSQL واقعی و استقرار (Integration / Smoke):** تست‌های دود/یکپارچگی مخصوص PostgreSQL (اعمال تمیز Migrationها از صفر، رفتار `RowVersion` در هم‌زمانی کیف پول، صحت ایندکس‌های مرکب و رفتار `EnableRetryOnFailure`) و اسکریپت‌های تست بار و شبیه‌سازی قطعی Redis و SIGTERM پیش از Go-Live.

### تصمیم‌های معماری و پیاده‌سازی
- **پایگاه‌داده و Migration (مطابق ADR 0005):** حفظ انتخاب هوشمند Provider (SQLite برای Dev/Test، PostgreSQL برای Production)، افزودن ابزار طراحی EF Core برای تولید Migrationهای PostgreSQL، تبدیل تمام `DateTime`ها به UTC سازگار با `timestamptz`، حفظ query string در نرمال‌سازی URIهای اتصال Postgres، افزودن `EnableRetryOnFailure` و تنظیم pool/timeout، غیرفعال‌سازی `AutoMigrateOnStartup` در تنظیمات پروداکشن و اجرای Migration در مرحلهٔ مجزای CI/CD.
- **تأیید هم‌زمانی کیف پول:** `RowVersion` فعلی به‌عنوان token عددی دستی حفظ و روی PostgreSQL واقعی تحت بار هم‌زمان راستی‌آزمایی می‌شود؛ تنها در صورت مشاهدهٔ ناسازگاری یا نیاز به ساده‌سازی، به مکانیزم بومی PostgreSQL منتقل می‌شود.
- **تکمیل ایندکس‌ها و کارگر پاک‌سازی DB:** ستون تاریخ واقعی در طرح فعلی `TehranDate` است؛ ایندکس‌های مرکب جاافتاده روی `PlayerChests`, `Notifications`, `MatchHistory`, `RefreshTokens`, `OtpChallenges` و `Rooms` اضافه می‌شوند و یک کارگر پس‌زمینهٔ دوره‌ای پاک‌سازی دسته‌ای را انجام می‌دهد.
- **سیاست کش چندسطحی:** استفاده از `HybridCache` (یا ترکیب `IMemoryCache` + `IDistributedCache` با پیشوند کلید نسخه‌بندی‌شده) طبق ماتریس: کاتالوگ‌های ثابت در L1 (۲۴ ساعت)، رویداد زنده و فصل جاری در L1+L2 (۵ و ۱۰ دقیقه با ابطال صریح)، لیدربورد Top 100 از Sorted Set و L1 کوتاه (۱۵ ثانیه)، ویترین روزانهٔ چارسو کلیدشده با `TehranDate` تا نیمه‌شب تهران، بخش‌های کم‌تغییر داشبورد در L1+L2 کوتاه (۱۵–۳۰ ثانیه با ابطال کاربرمحور). کیف پول و پرداخت تحت هیچ شرایطی کش نمی‌شوند.
- **داشبورد بدون عارضهٔ جانبی:** بذرپاشی اولیهٔ فصل و رویداد به Startup/Worker منتقل می‌شود و به‌روزرسانی امتیاز لیدربورد از مسیر خواندن داشبورد به رویدادهای نوشتن (تسویهٔ رنکد، تغییر نام و همگام‌سازی اولیه) منتقل می‌شود. همچنین از اجرای هم‌زمان چند کوئری روی یک instance مشترک `AppDbContext` پرهیز می‌شود.
- **تاب‌آوری Redis:** افزودن مدیریت خطای صریح در تمام فروشگاه‌های Redis: Fallback خواندنی لیدربورد از PostgreSQL، مدیریت بی‌خطر وضعیت حضور و صف مچ‌میکینگ، سیاست fail-closed با fallback محلی برای نرخ‌گذاری مسیرهای حساس (OTP/IAP) و fail-open/fallback محلی برای مسیرهای غیربحرانی. جداسازی سیاست `noeviction` صف/نرخ‌گذاری از `allkeys-lru` کش، و فعال‌سازی AOF.
- **بهداشت نرخ‌گذار درون‌حافظه:** افزودن پاک‌سازی دوره‌ای سطل‌های منقضی/خالی (هم‌الگو با `WalletConcurrencyGate` که از قبل پاک‌سازی دارد).
- **گارد امنیتی و آداپتورهای واقعی:** مسدودسازی هم‌زمان مقدار `null` و پیاده‌سازی‌های `Dev*` برای OTP، OAuth و پرداخت در خارج از Dev/Test. طراحی Composite/Strategy برای درگاه‌های پرداخت (`zarinpal`, `cafebazaar`, `myket`, `google_play`, `apple_storekit`) با بررسی دقیق مبلغ، ارز، SKU و یکتایی رسید؛ تأیید امضای JWKS برای Google و Apple؛ و استفاده از کلاینت HTTP با تایم‌اوت صریح و بدون retry کور روی پرداخت‌های غیرایدمپوتنت.
- **سخت‌سازی شبکه و HTTP:** لیست مجاز CORS از پیکربندی، محدودسازی `AllowedHosts`، فعال‌سازی `ForwardedHeaders` فقط از پراکسی‌های مورداعتماد، HSTS و هدرهای امنیتی استاندارد، حذف هدر Server، حذف سرو فایل‌های ناشناس در فایل‌های استاتیک، و پالایش `access_token` از لاگ‌های Reverse Proxy و سرور.
- **سخت‌سازی SignalR و Rate Limiting:** محدودسازی اندازهٔ پیام ورودی (۳۲ کیلوبایت)، تنظیم KeepAlive/ClientTimeout، ارسال `ConnectionAborted` به انتظار قفل اتاق در Hub، و اعمال نرخ‌گذاری سراسری و ترکیبی روی احراز هویت، مهمان، پرداخت و پیام‌های پرتکرار Hub.
- **پایداری اتاق و Outbox تسویه:** جایگزینی تمام `catch`های بی‌صدا و فراخوانی‌های رهاشدهٔ ذخیره‌سازی اتاق با لاگ ساختاریافته و متریک خطا؛ هماهنگی پاک‌سازی اتاق‌های منقضی با قفل اتاق و ذخیرهٔ نهایی؛ غنی‌سازی اسنپ‌شات اتاق با متادیتای کامل اعضا و حالت بازی (`MatchId`, `IsRanked`, `CampaignChapter`, `LiveEventId`, `Members`) جهت بازیابی صحیح پس از ریستارت روی `SIGTERM`؛ و پیاده‌سازی جدول و کارگر `SettlementOutbox` در یک تراکنش با `MatchHistory` همراه با تلاش مجدد با backoff نمایی و هوک‌های idempotent.
- **سلامت، لاگ، متریک و استقرار:** نگاشت مسیرهای `/health/live` و `/health/ready` در تمام محیط‌ها (با حفظ aliasهای `/alive` و `/health` برای سازگاری با Aspire)، افزودن چک واقعی PostgreSQL و Redis بدون افشای جزئیات حساس و محدودسازی دسترسی به شبکهٔ داخلی؛ لاگ JSON با فیلتر سخت‌گیرانهٔ حریم خصوصی؛ `Meter` اختصاصی بازی متصل به OTLP؛ انتقال بستهٔ دارایی‌ها به Object Storage/CDN؛ ایمیج چندمرحله‌ای غیرریشه، فایل Compose پروداکشن، تنظیمات پروداکشن و پایپ‌لاین CI/CD.

## Testing Decisions

- **چه چیزی یک تست خوب است:** تست‌ها باید رفتار قابل‌مشاهدهٔ خارجی را راستی‌آزمایی کنند (کد وضعیت HTTP، ساختار و کد خطای پاسخ، تغییرات پایگاه‌داده و کیف پول، عدم نشت دادهٔ حساس در لاگ، بازیابی حالت اتاق پس از ریستارت، بازپخش idempotent جوایز، رفتار تحت خطای مصنوعی Redis و سلامت پاسخ‌ها)، نه جزئیات خصوصی پیاده‌سازی.
- **ماژول‌های تحت تست:**
  - گارد امنیتی شروع پروداکشن (حالت‌های `null`، `Dev*` و کلید JWT نامعتبر/کوتاه/پیش‌فرض).
  - تمام نقاط پایانی HTTP و Hub تحت سیاست‌های جدید CORS، `ForwardedHeaders`، هدرهای امنیتی، Rate Limiting (`429`)، محدودیت اندازهٔ پیام SignalR و لغو اتصال.
  - سرویس داشبورد و لایهٔ کش (تأیید ابطال پس از تغییر، عدم وجود side-effect نوشتن در GET و عدم کش شدن کیف پول/پرداخت).
  - فروشگاه‌های Redis و نرخ‌گذار درون‌حافظه (رفتار fallback روی خطای مصنوعی Redis و پاک‌سازی سطل‌های منقضی).
  - آداپتورهای واقعی OTP، OAuth و درگاه‌های پرداخت (قرارداد درخواست/پاسخ، تایم‌اوت، رد رسید دست‌کاری‌شده یا با مبلغ/SKU مغایر، و masking لاگ).
  - چرخهٔ عمر اتاق و `SettlementOutbox` (ذخیره هنگام خاموشی کنترل‌شده، بازیابی کامل متادیتا پس از ریستارت، ایمنی پاک‌سازی در برابر رقابت، و بازیابی جایزه پس از شکست موقت یک هوک بدون دوباره‌پرداخت).
  - مسیرهای سلامت `/health/live` و `/health/ready` (سبز/قرمز شدن واقعی بر اساس وضعیت وابستگی‌ها و عدم افشای رشتهٔ اتصال).
  - تست یکپارچگی PostgreSQL واقعی (Migration، هم‌زمانی `RowVersion` کیف پول و ایندکس‌ها) و تست بار/هرج‌ومرج پیش از لانچ.
- **الگوی پیشین (Prior Art):** تست‌های یکپارچهٔ موجود بک‌اند که با `WebApplicationFactory` و SQLite در حافظه و تزریق `FakeOtpProvider`، `FakePaymentGateway` و `ControllableTimeProvider` نوشته شده‌اند الگوی اصلی هستند؛ به‌علاوه تست‌های واحد مستقل برای منطق خالص و نگهبان‌های پیکربندی.

## Out of Scope

- مهاجرت به معماری چندنود توزیع‌شده (SignalR Redis Backplane، Sticky Sessions و Room Workerهای جداگانه) — طبق ADR 0005 برای فاز پس از مقیاس‌گیری بالاتر نگه داشته می‌شود.
- تغییر در قوانین هسته‌ای بازی، تعادل **هفت‌خوان** یا مکانیک‌های میدان نبرد (هم‌ترازی موتور بازی حفظ می‌شود).
- تغییرات رابط کاربری وب یا موبایل (به‌جز انطباق احتمالی با URL جدید CDN دارایی‌ها و هدر/کد خطای `429` که از قبل جزو قرارداد است).
- هرگونه تغییر در دایرکتوری نمونهٔ اولیهٔ قدیمی (`legacy-prototype/`).
- ساخت یا بازنویسی خودکار پنل ادمین جدید برای مدیریت رویدادها/پرداخت‌ها (تنها قرارداد ابطال کش در صورت تغییر رویداد لحاظ می‌شود).

## Further Notes

- مرجع تفصیلی چک‌لیست اجرایی، جدول زمان‌بندی فازها و جزئیات دقیق کدبیس در سند برنامهٔ آماده‌سازی تولیدی بک‌اند نگهداری می‌شود.
- دو اصلاح قبلاً در کدبیس تکمیل شده‌اند و نیازی به بازنویسی ندارند (فقط باید حفظ و از نظر ایمنی هماهنگ شوند): پاک‌سازی کلیدهای بیکار `WalletConcurrencyGate` و پاک‌سازی دوره‌ای اولیهٔ اتاق‌های تمام‌شده/لابی‌های بیکار (`PruneStaleRooms` — که نیاز به هماهنگی با قفل اتاق و ذخیرهٔ نهایی دارد).
- برای انتشار این Spec در Issue Tracker با برچسب `ready-for-agent`، اجرای یک‌بارهٔ `/setup-matt-pocock-skills` مورد نیاز است.
