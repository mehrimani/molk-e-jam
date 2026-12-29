# پلن آماده‌سازی بک‌اند «مُلکِ جَم» برای آنلاین و Production
### (PostgreSQL · Redis & Caching · Real Providers · Security · Runtime Reliability · Observability · Deploy)

> **دستورالعمل برای اجرا و ادامهٔ کار:**
> - این سند نقشهٔ اجرایی تولیدی (Production Readiness) برای `apps/api/src/MolkEJam.Api` و `apps/api/src/MolkEJam.ServiceDefaults` (.NET 11 + EF Core + SignalR) است.
> - مرجع معماری: `docs/adr/0005-single-node-postgres-redis-architecture.md` (سرور تک‌نود معتبر با **PostgreSQL + Redis** در پروداکشن و حفظ SQLite/In-Memory در Dev/Test) و `docs/adr/0007-server-only-meta-campaign-and-liveops.md`.
> - **`legacy-prototype/` باید دست‌نخورده بماند.**
> - این نسخه پس از ممیزی مستقیم کدبیس به‌روزرسانی شده و شامل مسیر فایل‌ها، نام کلاس‌ها/ستون‌های واقعی و باگ‌های کشف‌شدهٔ اضافه است.

---

## وضعیت واقعی فعلی (Baseline ممیزی‌شده از کدبیس)

### مواردی که قبلاً پیاده‌سازی شده‌اند ✅
- جداسازی مسیرهای API به `Endpoints/` و ساختار بومی‌سازی `Localization/` (`JsonLocalizationStore`).
- انتخاب خودکار/صریح Provider در `apps/api/src/MolkEJam.Api/Services/InfrastructureExtensions.cs` (`Npgsql.EntityFrameworkCore.PostgreSQL` 11.0.0 و `StackExchange.Redis` 3.6.0، با `AbortOnConnectFail = false` و `NormalizePostgresConnectionString`).
- آداپتورهای Redis برای `ILeaderboardStore`, `IMatchmakingQueueStore`, `IPresenceStore`, `IRateLimitStore` در `Services/RedisStores.cs` (با Lua script اتمیک برای Dequeue مچ‌میکینگ و Sliding Window ریت‌لیمیت).
- پاک‌سازی کلیدهای بیکار در `WalletConcurrencyGate._locks` (`PruneIdle` با TTL ۳۰ دقیقه و هر ۲۵۶ عملیات) در `Services/WalletLedgerService.cs:100-138`.
- پاک‌سازی دوره‌ای اتاق‌های تمام‌شده و لابی‌های بیکار (`RoomManager.PruneStaleRooms` با TTL ۳۰ دقیقه برای `Settled` و ۲ ساعت برای لابی بیکار) داخل `DisconnectBotMonitor` در `Services/RoomManager.cs:401-443`.
- اتصال **جزئی** `IRateLimitStore` روی:
  - `otp:req:{phone}` (۳ درخواست در ۱ دقیقه) و `otp:verify:{phone}` (۵ درخواست در ۵ دقیقه) در `Services/AuthService.cs:259,290`
  - `rajaz:{rateKey}` (۱ درخواست در Cooldown) در `Services/RajazService.cs:185`
- غیرفعال‌سازی Endpointهای Dev (`enableDevEndpoints`) روی `MapWalletEndpoints` و `MapTreasuryEndpoints` خارج از `Development`/`Testing` در `Program.cs:142-150`.
- پایهٔ OpenTelemetry (`Metrics` + `Tracing` + `OTLP` مشروط به `OTEL_EXPORTER_OTLP_ENDPOINT`) و Health Check پایه (`self`) در `MolkEJam.ServiceDefaults/Extensions.cs`.
- اغلب ایندکس‌های پایه و Unique در `Data/Configurations/EntityConfigurations.cs` (ستون تاریخ در کد `TehranDate` است).

---

### شکاف‌ها و باگ‌های بحرانی قبل از Go-Live 🔴

#### دسته A — بحرانی / Blocker (قبل از هر Deploy آنلاین)
1. **`EnsureCreated()` به‌جای Migrations (`Program.cs:111-116`):** با وجود کلید `Database:AutoMigrateOnStartup` هنوز `db.Database.EnsureCreated()` اجرا می‌شود، پکیج `Microsoft.EntityFrameworkCore.Design` در `MolkEJam.Api.csproj` وجود ندارد و هیچ EF Core Migrationای برای PostgreSQL ساخته نشده است.
2. **باگ `null` در `ProductionSecurityGuard` (`Services/ProductionSecurityGuard.cs:26-42`):** در `Program.cs:28-33` پیاده‌سازی‌های Dev فقط وقتی `IsDevOrTest` برقرار است ثبت می‌شوند، اما `ValidateOrThrow` فقط `is Dev*` را بررسی می‌کند. در نتیجه در Production اگر `otpProvider` / `oauthVerifier` / `paymentGateway` برابر **`null`** باشند، سرور بدون خطا بالا می‌آید و هنگام درخواست کاربر کرش می‌کند!
3. **نبود آداپتورهای واقعی Production (`Services/AuthProviders.cs`, `Services/PaymentGateway.cs`):** هنوز کلاینت واقعی برای **OTP پیامکی**، **تأیید OAuth (Google/Apple)** و **درگاه‌های پرداخت (`zarinpal`, `cafebazaar`, `myket`, `google_play`, `apple_storekit`)** پیاده‌سازی نشده است.
4. **CORS باز و نبود سخت‌سازی HTTP (`Program.cs:99-100`, `appsettings.json:8`):**
   - `SetIsOriginAllowed(_ => true).AllowCredentials()` در Production فعال است.
   - `AllowedHosts` برابر `"*"` است و `appsettings.Production.json` وجود ندارد.
   - `ForwardedHeaders`، `HSTS`، هدرهای امنیتی و `AddServerHeader = false` تنظیم نشده‌اند.
   - `ServeUnknownFileTypes = true` روی `UseStaticFiles` در `Program.cs:134-139` فعال است (ریسک امنیتی).
5. **Health Checks خاموش در Production و ناقص (`MolkEJam.ServiceDefaults/Extensions.cs:100-126`):** مسیرهای `/health` و `/alive` فقط در `IsDevelopment()` نگاشت می‌شوند و چک واقعی **PostgreSQL** و **Redis** ندارند.
6. **نبود Dockerfile / `docker-compose.prod.yml` / CI-CD Deploy.**

#### دسته B — پایداری داده، Redis و حافظه (باگ‌های کشف‌شده در ممیزی)
7. **نبود Fallback و مدیریت خطا در تمام آداپتورهای Redis (`Services/RedisStores.cs`):** هیچ `try/catch` دور فراخوانی‌های `redis.GetDatabase()` یا `ScriptEvaluateAsync` وجود ندارد. اگرچه `AbortOnConnectFail = false` جلوی کرش موقع Startup را می‌گیرد، در زمان قطعی لحظه‌ای Redis تمام درخواست‌های لیدربورد، حضور، صف مچ‌میکینگ و ریت‌لیمیت استثنا می‌دهند و خطای ۵۰۰ تولید می‌کنند.
8. **بلعیدن بی‌صدای خطاها و fire-and-forget در `RoomManager` (`Services/RoomManager.cs`):**
   - `PersistRoomAsync` (`خط 328-331`) و `ResolvePublicCosmeticsSync` (`خط 389-392`) دارای `catch {}` بدون هیچ لاگی هستند.
   - متدهای `CreateRoom` (`خط 75`)، `CreateRankedRoom` (`خط 121`) و `CreateQuickMatchRoom` (`خط 167`) از `_ = PersistRoomAsync(room)` بدون مشاهدهٔ خطا استفاده می‌کنند.
   - `PruneStaleRooms` (`خط 401-418`) قبل از حذف اتاق، `room.Gate` را قفل نمی‌کند و از ذخیرهٔ نهایی Snapshot مطمئن نمی‌شود.
9. **نبود Graceful Shutdown Flush و بازیابی اتاق از DB:** هنگام ریستارت/Deploy روی `SIGTERM`، وضعیت اتاق‌های فعال در حافظه flush نمی‌شود و هنگام Startup اتاق‌های ناتمام از `Rooms` (`RoomSnapshotEntity`) بازیابی نمی‌شوند.
10. **از بین رفتن خاموش جوایز در `MatchSettlementService` (`Services/MatchSettlementService.cs:84-122`):** `room.Settled = true` و ذخیرهٔ `MatchHistory` قبل از اجرای هوک‌ها انجام می‌شود؛ اگر یکی از `IMatchSettlementHook`ها خطا بدهد فقط لاگ می‌شود و بدون Outbox/Retry آن جایزه/امتیاز دائماً از دست می‌رود.
11. **نشت حافظه در `InMemoryRateLimitStore` (`Services/RateLimitStore.cs:31`):** دیکشنری `_buckets` هیچ‌گاه کلیدهای منقضی را پاک‌سازی نمی‌کند (در Dev/Test یا در حالت fallback بدون Redis).

#### دسته C — عملکرد، کش، ریت‌لیمیت و SignalR
12. **نبود کامل لایهٔ کش (`IMemoryCache` / `IDistributedCache` / `HybridCache`):** هیچ کشی برای کاتالوگ‌ها، `LiveEvent`، `Season`، `DailyShowcase` و `Dashboard` وجود ندارد.
13. **سنگین بودن `GET /api/dashboard` (`Services/DashboardService.cs:61-100+`):** به‌صورت سریالی بیش از ۱۳ کوئری/سرویس مختلف را اجرا می‌کند و حتی در مسیر خواندن (GET) عملیات نوشتن/Upsert دارد (`GetLeagueMeAsync` → `leaderboardStore.UpsertScoreAsync` و seed شرطی رویداد/فصل).
14. **نبود Rate Limiting سراسری و بر اساس IP:** محدودسازی فعلی فقط روی `(phone)` در OTP و `rajaz` است؛ روی `/api/auth/guest`، `/api/market/iap/*`، نرخ عمومی HTTP و فراخوانی‌های SignalR و کلید `(IP + Phone)` هیچ محدودیتی نیست.
15. **نبود محدودیت‌های امنیتی SignalR (`Program.cs:49`, `Hubs/GameHub.cs:57`):**
    - `MaximumReceiveMessageSize`، `KeepAliveInterval` و `ClientTimeoutInterval` تنظیم نشده‌اند.
    - در `GameHub.JoinRoom` (`خط 57`)، `room.Gate.WaitAsync()` بدون `Context.ConnectionAborted` صدا زده می‌شود.
    - `?access_token=` در لاگ‌های Proxy/Access Log فیلتر نشده است.
16. **عدم انتقال `packages/assets/pack` به CDN / Object Storage.**

---

## فاز ۱: دیتابیس PostgreSQL، Migrations و پایداری داده (اولویت بحرانی)

### ۱.۱. راه‌اندازی EF Core Migrations واقعی
- افزودن پکیج `Microsoft.EntityFrameworkCore.Design` (نسخهٔ هم‌تراز با EF Core 11.0.1) به `apps/api/src/MolkEJam.Api/MolkEJam.Api.csproj`.
- تولید Migration اولیه برای PostgreSQL و بررسی دقیق سازگاری طرح‌واره:
  - نگاشت صحیح `DateTime` به `timestamptz` (اطمینان از `DateTimeKind.Utc` در کل سرویس‌ها و entityها؛ در صورت نیاز استفاده از `ValueConverter` یا `Npgsql` convention).
  - بررسی محدودیت طول رشته‌ها (`HasMaxLength`) روی کلیدها و ستون‌های ایندکس‌شده (`UserId`, `PhoneNumber`, `IdempotencyKey`, `ExternalReceiptId`, `RoomCode`, `TehranDate`, ...).
  - بررسی **`WalletEntity.RowVersion`** (`EconomyEntities.cs:8` / `EntityConfigurations.cs:54`): فعلاً یک `long` دستی با `IsConcurrencyToken()` است (نه `xmin` بومی Postgres). تا زمانی که همهٔ آپدیت‌ها آن را increment می‌کنند سالم کار می‌کند؛ باید با تست هم‌زمانی روی PostgreSQL واقعی تأیید شود (یا در صورت نیاز به `xmin` مهاجرت شود).
  - بررسی رفتار `UNIQUE` روی ستون‌های nullable در PostgreSQL (`DeviceId`, `PhoneNumber`, `OAuthProvider + OAuthSubject`).
- جایگزینی `db.Database.EnsureCreated()` در `Program.cs:111-116`:
  - در `IsDevOrTest` (SQLite): حفظ `EnsureCreated()` یا Migration خودکار.
  - در `Production` (PostgreSQL): استفاده از `await db.Database.MigrateAsync()` **یا** ترجیحاً اجرای Migration در یک Job/Step مستقل CI/CD پیش از شروع کانتینر جدید (با `Database:AutoMigrateOnStartup = false` در `appsettings.Production.json`).
- **تنظیم Resilience و Connection Pooling در `InfrastructureExtensions.cs:80`:**
  - افزودن `EnableRetryOnFailure(maxRetryCount: 3, maxRetryDelay: TimeSpan.FromSeconds(5), errorCodesToAdd: null)` در `UseNpgsql(...)`.
  - تنظیم `Max Pool Size`, `Min Pool Size`, `Command Timeout`, `Timeout` و `SSL Mode=Require` در Connection String پروداکشن.
  - افزودن `NormalizePostgresConnectionString` برای حفظ پارامترهای Query String در آدرس‌های `postgres://...?sslmode=require` (در کد فعلی query string نادیده گرفته می‌شود!).
  - اطمینان از `AsNoTracking()` در تمام کوئری‌های فقط‌خواندنی داشبورد، کاتالوگ‌ها و گزارش‌ها.

### ۱.۲. تکمیل ایندکس‌های جاافتاده و پاک‌سازی دوره‌ای DB
> بسیاری از ایندکس‌ها در `Data/Configurations/EntityConfigurations.cs` از قبل موجودند (نام ستون تاریخ در کد **`TehranDate`** است). موارد زیر باید اضافه/اصلاح شوند:
- **`PlayerChests`:** ارتقای ایندکس `(UserId, Status)` به مرکب `(UserId, Status, UnlocksAtUtc)` (برای کوئری صندوق‌های در حال باز شدن/آماده).
- **`Notifications`:** افزودن ایندکس مرکب `(UserId, IsRead, CreatedAtUtc)` (فعلاً دو ایندکس جداگانه دارد).
- **`MatchHistory`:** افزودن ایندکس روی `CompletedAtUtc` (ایندکس Unique روی `MatchId` موجود است).
- **`RefreshTokens`:** بررسی افزودن ایندکس روی `ExpiresAtUtc` برای پاک‌سازی سریع.
- **`OtpChallenges`:** افزودن ایندکس مرکب `(PhoneNumber, CreatedAtUtc)` و `ExpiresAtUtc`.
- **`Rooms` (`RoomSnapshotEntity`):** افزودن ایندکس روی `(Started, UpdatedAtUtc)` برای پاک‌سازی و بازیابی سریع.
- افزودن **`DatabaseCleanupWorker` (`BackgroundService`)** برای پاک‌سازی/آرشیو دوره‌ای (مثلاً هر ۶ ساعت با `ExecuteDeleteAsync` دسته‌ای):
  - `RefreshTokens` منقضی یا ابطال‌شده (مثلاً قدیمی‌تر از ۷ روز پس از انقضا/Revoke).
  - `OtpChallenges` مصرف‌شده یا منقضی (قدیمی‌تر از ۲۴ ساعت).
  - `Notifications` خوانده‌شده قدیمی‌تر از ۳۰ روز.
  - Snapshot اتاق‌های تمام‌شده یا متروکهٔ قدیمی در `Rooms` (نگهداری خلاصه در `MatchHistory`).

### ۱.۳. بکاپ و بازیابی (Backup & DR)
- بکاپ خودکار روزانه `pg_dump` (یا Managed Postgres PITR — Point-in-Time Recovery) + نگهداری رمزنگاری‌شده در Object Storage جداگانه با سیاست retention (۷ روزانه، ۴ هفتگی).
- تست بازیابی (Restore Drill) حداقل یک‌بار پیش از لانچ عمومی و سپس ماهانه.

---

## فاز ۲: استراتژی کش (Redis + L1 Memory Cache) و پایداری Redis

> از .NET `HybridCache` (ترکیب **L1 درون‌حافظه** + **L2 Redis**) یا `IMemoryCache` + `IDistributedCache` (`StackExchange.Redis`) با **Key Prefix** اختصاصی (`molk:v1:`) استفاده کن.

### ۲.۱. جدول سیاست کش به تفکیک داده

| داده / Endpoint | لایه | TTL | استراتژی ابطال (Invalidation) |
| :--- | :--- | :--- | :--- |
| کاتالوگ‌های ثابت (`rajaz`, `treasury` catalog, `season` tiers, `achievements` catalog) | L1 (`IMemoryCache`) | ۲۴ ساعت (یا تا Deploy) | تغییر نسخه / ریستارت |
| رویداد زندهٔ فعال (`LiveEvent`) | L1 + L2 (Redis) | ۵ دقیقه | ابطال صریح هنگام تغییر رویداد توسط ادمین |
| فصل جاری (`SeasonEntity`) | L1 + L2 (Redis) | ۱۰ دقیقه | ابطال هنگام Rollover فصل |
| جدول **ردهٔ پهلوانان** Top 100 (`GET /api/leaderboard`) | Redis Sorted Set (`ZREVRANGE`) + L1 snapshot | ۱۵ ثانیه | به‌روزرسانی مستقیم در `RankedSettlementHook` |
| خلاصهٔ ویترین روزانهٔ **چارسو** (`DailyShowcase`) | L2 (Redis) کلیدشده با `TehranDate` | تا پایان روز (`00:00 IRST`) | انقضای طبیعی بر اساس کلید روز |
| `GET /api/dashboard` (بخش‌های کم‌تغییر مثل `league`, `weeklyFarrah`, `activeEvent`) | L1+L2 کوتاه | ۱۵–۳۰ ثانیه | ابطال با `UserId` بعد از `MatchSettled` / `Claim` / `Purchase` |
| **موجودی کیف پول (`Wallets`) و پرداخت (`IAP`)** | **هرگز کش نشود!** | — | همیشه خواندن و نوشتن ACID از PostgreSQL |

### ۲.۲. بهینه‌سازی `DashboardService` و حذف نوشتن از مسیر GET
- حذف فراخوانی `EnsureDefaultEventSeededAsync` و `EnsureActiveSeasonAsync` از مسیر داغ هر درخواست (انجام seed اولیه در Startup / Worker و خواندن از کش).
- انتقال `leaderboardStore.UpsertScoreAsync` از مسیر خواندن `GetLeagueMeAsync` به رویدادهای نوشتن (`RankedSettlementHook`، تغییر نام پروفایل و یک job همگام‌سازی اولیه هنگام Startup).
- در بخش‌های مستقل داشبورد که دادهٔ کاربرمحور دارند، کاهش round-trip با کوئری‌های ترکیبی یا `AsNoTracking()` (بدون اشتراک هم‌زمان یک `AppDbContext` بین چند Task موازی).

### ۲.۳. سخت‌سازی آداپتورهای Redis و Fallback امن
- **اضافه کردن Fallback و مدیریت خطا در `Services/RedisStores.cs`:**
  - `RedisLeaderboardStore`: در `RedisException` / `RedisTimeoutException` لاگ هشدار + fallback خواندن مستقیم Top/Rank از PostgreSQL (`PlayerProfiles` با `AsNoTracking()`).
  - `RedisPresenceStore`: در خطای موقت Redis، بازگرداندن وضعیت fallback بدون کرش کردن Hub/API (و ثبت متریک خطا).
  - `RedisRateLimitStore`: تعریف صریح سیاست **fail-closed** برای مسیرهای حساس (`otp:req`, `otp:verify`, `iap`) با fallback به `InMemoryRateLimitStore`، و **fail-open** یا fallback محلی برای مسیرهای غیربحرانی (مثل `rajaz`).
  - `RedisMatchmakingQueueStore`: در خطای Redis لاگ خطا + بازگرداندن خطای موقت قابل مدیریت به کاربر به‌جای کرش Worker.
- **پاک‌سازی `InMemoryRateLimitStore` (`Services/RateLimitStore.cs`):** افزودن `PruneIdle` مشابه `WalletConcurrencyGate` (حذف bucketهای خالی/منقضی) تا نشت حافظه نداشته باشد.
- **پیکربندی سرور Redis:**
  - فعال‌سازی **AOF (`appendonly yes`, `appendfsync everysec`)**.
  - مانیتورینگ `used_memory`, `evicted_keys`, `connected_clients` و hit-rate کش.
  - جداسازی کلیدهای صف مچ‌میکینگ / Rate-Limit از کلیدهای کش (`allkeys-lru`) روی instance یا logical DB جداگانه (مثلاً `db 0` برای state/queue/rate-limit با `noeviction` و `db 1` برای کش با `allkeys-lru` یا دو instance در مراحل بزرگ‌تر).
- **آینده‌نگری Horizontal Scaling:** هرگاه از ۱ نود فراتر رفتی، `Microsoft.AspNetCore.SignalR.StackExchangeRedis` (Backplane) + Sticky Sessions در Load Balancer (یا تفکیک Room Workerها) اضافه شود.

---

## فاز ۳: آداپتورهای واقعی و سخت‌سازی کامل امنیت

### ۳.۱. بستن باگ `ProductionSecurityGuard` و ساخت Providerهای واقعی
- اصلاح `Services/ProductionSecurityGuard.cs:26-42`:
  ```csharp
  if (otpProvider is null or DevConsoleOtpProvider) throw ...;
  if (oauthVerifier is null or DevOAuthTokenVerifier) throw ...;
  if (paymentGateway is null or DevPaymentGateway) throw ...;
  ```
  همراه با افزودن unit test برای هر سه حالت `null` در محیط Production.
- پیاده‌سازی آداپتورهای واقعی پشت اینترفیس‌های موجود (همگی با `HttpClientFactory` و `Timeout` صریح و `StandardResilienceHandler` یا سیاست Retry کنترل‌شده — **بدون Retry کور روی عملیات غیرایدمپوتنت پرداخت**):
  - **`IOtpProvider`:** سرویس پیامکی (کاوه‌نگار / SMS.ir / ملی‌پیامک) با تایم‌اوت ۵ ثانیه، Retry کنترل‌شده و لاگ بدون افشای کد OTP یا شمارهٔ کامل (masking).
  - **`IOAuthTokenVerifier`:** تأیید واقعی امضای **Google ID Token** (`Google.Apis.Auth` یا JWKS + چک `aud`, `iss`, `exp`) و **Apple Sign-In** (JWKS + چک `aud`, `iss`, `exp`).
  - **`IPaymentGateway`:** پیاده‌سازی الگوی Strategy/Composite برای مسیریابی بر اساس `provider` و Server-to-Server verify واقعی:
    - وب ایران: `ZarinpalPaymentGateway`
    - اندروید ایران: `CafeBazaarPaymentGateway` و `MyketPaymentGateway`
    - بین‌الملل: `GooglePlayBillingGateway` و `AppleStoreKitGateway`
  - تأیید تطابق `Amount`, `Currency`, `SkuId` و عدم تکرار `ExternalReceiptId` (Unique Index موجود است).
  - تمام کلیدها، رمزها و Service Accountها فقط از **Environment Variables / Secret Manager** خوانده شوند (نه `appsettings.json` در Git).

### ۳.۲. امنیت HTTP، Network و Reverse Proxy
- **CORS محدود (`Program.cs:99-100`):** خواندن لیست دامنه‌های مجاز از `Cors:AllowedOrigins` در Production (در Dev مجاز بودن localhost).
- **`AllowedHosts`:** محدودسازی به دامنه‌های واقعی API در `appsettings.Production.json` (به‌جای `"*"`).
- **Reverse Proxy (`ForwardedHeaders`):** فعال‌سازی `UseForwardedHeaders` با `KnownNetworks` / `KnownProxies` مشخص‌شده از کانفیگ، پیش از `UseCors` / `UseRateLimiter` / `UseAuthentication` تا IP واقعی کاربر و پروتکل `https` صحیح ثبت شود.
- **حذف `ServeUnknownFileTypes = true` (`Program.cs:138`):** استفاده از `FileExtensionContentTypeProvider` استاندارد فقط برای فرمت‌های مجاز (`.webp`, `.png`, `.json`, `.woff2`, ...) یا حذف کامل بعد از انتقال به CDN.
- **هدرهای امنیتی:** فعال‌سازی `UseHsts()` در Production، افزودن `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` و تنظیم `Kestrel.AddServerHeader = false`.
- **حذف `?access_token=` از لاگ‌ها:** فیلتر کردن Query String مسیر `/hubs/*` در لاگ‌های Reverse Proxy (Caddy/Nginx) و Logging middleware سرور.

### ۳.۳. Rate Limiting سراسری و SignalR
- افزودن `AddRateLimiter` (یا Middleware متصل به `IRateLimitStore` مبتنی بر Redis برای تداوم روی ریستارت و کلیدهای ترکیبی):
  - `/api/auth/otp/request`: مثلاً ۵ درخواست در ۱۰ دقیقه روی **`IP + Phone`** (علاوه بر محدودیت فعلی `otp:req:{phone}` در `AuthService`).
  - `/api/auth/otp/verify`: محدودیت روی **`IP + Phone`** (علاوه بر `otp:verify:{phone}` فعلی).
  - `/api/auth/guest`: محدودیت بر اساس `IP` (جلوگیری از ساخت انبوه اکانت مهمان).
  - `/api/market/iap/*`: محدودیت بر اساس `UserId + IP`.
  - نرخ عمومی API: مثلاً ۱۲۰ درخواست در دقیقه per `UserId` (یا `IP` برای مسیرهای بدون احراز هویت) با خروجی `429` و هدر `Retry-After`.
- **سخت‌سازی SignalR (`Program.cs:49`, `Hubs/GameHub.cs`):**
  - تنظیم `MaximumReceiveMessageSize` (مثلاً `32 * 1024` بایت = 32 KB)، `KeepAliveInterval` (مثلاً ۱۵ ثانیه) و `ClientTimeoutInterval` (مثلاً ۳۰–۴۵ ثانیه).
  - پاس دادن `Context.ConnectionAborted` به `room.Gate.WaitAsync(Context.ConnectionAborted)` در `GameHub.JoinRoom` (`خط 57`) و سایر متدهای Hub.
  - محدودسازی نرخ پیام‌های پرتکرار در Hub (مثلاً چت/رجز/اکشن‌های بازی) با `IRateLimitStore`.

---

## فاز ۴: پایداری Runtime، Graceful Shutdown و Outbox تسویه

1. **اصلاح `RoomManager` (`Services/RoomManager.cs`):**
   - تزریق `ILogger<RoomManager>` و جایگزینی تمام بلوک‌های `catch {}` بی‌صدا در `PersistRoomAsync` و `ResolvePublicCosmeticsSync` با لاگ ساختاریافته (به‌همراه `RoomCode` و متریک خطا).
   - مدیریت صحیح `PersistRoomAsync` به‌جای fire-and-forget خام `_ = PersistRoomAsync(room)` (حداقل wrapper با logging/exception handling یا صف پس‌زمینهٔ ذخیره).
   - قفل کردن `room.Gate` (یا استفاده از `WaitAsync(0)`) در `PruneStaleRooms` قبل از حذف اتاق تا با عملیات هم‌زمان تداخل نکند و در صورت تغییرنشده بودن ذخیرهٔ نهایی، پیش از eviction snapshot گرفته شود.
   - تایمر `ActiveTurnTimer` در اتاق‌های `Evict`شده نیز به‌طور ایمن `Dispose` شود (قبلاً موجود است؛ حفظ شود).
2. **Graceful Shutdown روی `SIGTERM` و بازیابی در Startup:**
   - تنظیم `HostOptions.ShutdownTimeout` (مثلاً ۳۰ ثانیه).
   - در `IHostApplicationLifetime.ApplicationStopping` (یا `StopAsync` یک HostedService): متوقف کردن ساخت اتاق جدید، انتظار کوتاه برای درخواست‌های در حال اجرا و **Flush کردن Snapshot تمام اتاق‌های فعال به PostgreSQL**.
   - بررسی و پیاده‌سازی بازیابی اتاق‌های ناتمام (`Started = true`) از `RoomSnapshotEntity` هنگام Startup تا بازیکنان پس از ریستارت بتوانند Reconnect کنند (نکته: اطلاعات متای اعضای اتاق مانند `MatchId`, `IsRanked`, `CampaignChapter`, `LiveEventId`, `Members` نیز باید در Snapshot ذخیره شوند؛ در `RoomSnapshotEntity` فعلی فقط `StateJson` ذخیره می‌شود!).
3. **الگوی Outbox / Retry برای `IMatchSettlementHook` (`Services/MatchSettlementService.cs`):**
   - افزودن جدول `SettlementOutbox` (با ستون‌های `Id`, `MatchId`, `HookName`, `PayloadJson`, `Status`, `Attempts`, `NextRetryAtUtc`, `LastError`, `CreatedAtUtc`).
   - هنگام تسویهٔ بازی، ثبت `MatchHistory` + رکوردهای Outbox هوک‌ها **در یک تراکنش واحد** انجام شود.
   - یک `SettlementOutboxWorker` (`BackgroundService`) با backoff نمایی هوک‌های ناموفق را دوباره اجرا کند تا در خطای لحظه‌ای DB یا Redis، جایزه/امتیاز دست از بین نرود (تمام هوک‌ها باید idempotent باشند).

---

## فاز ۵: Asset Pack / CDN و استقرار (Deployment & CI/CD)

1. **CDN / Object Storage برای `packages/assets/pack`:**
   - انتقال فایل‌های `.webp` و `manifest.json` از `UseStaticFiles` دیسک سرور به Object Storage (S3 / ArvanCloud / Cloudflare R2) پشت CDN.
   - تنظیم `Cache-Control: public, max-age=31536000, immutable` روی فایل‌های دارای Hash/Version و TTL کوتاه (`60s`) روی `manifest.json`.
   - غیرفعال کردن سرویس استاتیک محلی در Production (یا نگه‌داشتن صرفاً با `ContentTypeProvider` محدود برای محیط Dev/Test).
2. **کانتینرسازی (`Dockerfile` + `docker-compose.prod.yml`):**
   - Multi-stage `Dockerfile` بر پایهٔ `mcr.microsoft.com/dotnet/sdk:11.0` و `mcr.microsoft.com/dotnet/aspnet:11.0` با **کاربر غیر root** (`USER app`).
   - افزودن `.dockerignore` (حذف `bin/`, `obj/`, `*.db`, `legacy-prototype/`, `node_modules/`).
   - `docker-compose.prod.yml` شامل `api`, `postgres`, `redis` (با AOF و volume پایدار), `caddy` یا `nginx` (HTTPS خودکار + پشتیبانی WebSocket روی `/hubs/*` + حذف `access_token` از access log).
   - ساخت `appsettings.Production.json` با تنظیمات امن (`AutoMigrateOnStartup: false`, `AllowedHosts` واقعی، سطح لاگ JSON، بدون هیچ secret در فایل).
3. **CI/CD Pipeline (GitHub Actions):**
   - مرحلهٔ 1: `dotnet test` + `npm test` + `typecheck`.
   - مرحلهٔ 2: Build & Push ایمیج Docker با تگ SHA.
   - مرحلهٔ 3: بکاپ پیش از Migration + اجرای EF Migration Bundle روی PostgreSQL.
   - مرحلهٔ 4: Rolling Deploy + بررسی Readiness endpoint پیش از هدایت ترافیک.

---

## فاز ۶: Observability، مانیتورینگ و Alerting

1. **Health Checks واقعی در Production (`MolkEJam.ServiceDefaults/Extensions.cs`):**
   - افزودن پکیج‌های `AspNetCore.HealthChecks.NpgSql` و `AspNetCore.HealthChecks.Redis` (و ثبت شرطی بر اساس فعال بودن Postgres/Redis در `InfrastructureExtensions`).
   - یکسان‌سازی و مستندسازی مسیرها (پیشنهاد: نگاشت `/health/live` و `/health/ready` در تمام محیط‌ها، با حفظ alias `/alive` و `/health` برای سازگاری با Aspire):
     - `/health/live` (تگ `live`): فقط زنده بودن پروسه.
     - `/health/ready` (تگ `ready`): بررسی واقعی اتصال PostgreSQL و Redis (محدود به شبکهٔ داخلی در Reverse Proxy و بدون افشای متن exception/connection string در پاسخ).
2. **Logging ساختاریافته (JSON):**
   - خروجی JSON (تنظیم `AddJsonConsole` یا Serilog / OpenTelemetry Logs) به‌همراه `CorrelationId` / `TraceId` / `UserId` / `MatchId` / `RoomCode`.
   - **قانون حریم خصوصی:** هرگز `JWT`, `RefreshToken`, `OtpCode`, `PaymentReceipt` خام، شمارهٔ موبایل کامل یا کل `ConnectionString` را لاگ نکن.
3. **Metrics & Tracing (OpenTelemetry + Prometheus/Grafana یا Seq/Sentry):**
   - فعال‌سازی `OTEL_EXPORTER_OTLP_ENDPOINT` (قبلاً در `ServiceDefaults` آماده است).
   - افزودن `Meter` اختصاصی بازی (`MolkEJam.Api`) برای KPIهای کلیدی:
     - تعداد اتاق‌های فعال، کاربران آنلاین (`PresenceHub`)، طول صف مچ‌میکینگ و زمان انتظار.
     - نرخ خطای `5xx`، Latency روی `p50/p95/p99`، نرخ شکست `IAP` و `OTP`.
     - خطای `DbUpdateConcurrencyException`، خطای `IMatchSettlementHook` / طول صف `SettlementOutbox`، خطاهای fallback در Redis و وضعیت حافظهٔ Redis / Pool PostgreSQL.
4. **Alerts فوری (Telegram/Slack/Pager):**
   - `/health/ready` ناموفق > ۱ دقیقه
   - نرخ خطای `5xx` > ۲٪
   - خطای تسویهٔ پرداخت (`IAP`) یا انباشت `SettlementOutbox`
   - قطعی یا fallback شدن مداوم Redis
   - مصرف دیسک PostgreSQL > ۸۰٪ یا مصرف حافظهٔ Redis > ۸۰٪

---

## فاز ۷: تست بار و چک‌لیست Go-Live

- **تست بار (k6 / Bombardier):** شبیه‌سازی هم‌زمان:
  - ورود ۵۰۰–۱٬۰۰۰ کاربر به `PresenceHub` و `GET /api/dashboard`
  - ۱۰۰ اتاق فعال ۴ نفره روی `GameHub` با پرتاب تاس، تایمر و رجزخوانی
  - درخواست‌های هم‌زمان روی `WalletLedgerService` (تأیید رفتار `RowVersion` روی Postgres) و `POST /api/market/iap/verify`
  - تست قطعی مصنوعی Redis وسط بار (تأیید fallback بدون کرش و برگشت خودکار)
  - تست `SIGTERM` وسط بازی فعال (تأیید Flush و Reconnect پس از ریستارت)
- **چک‌لیست نهایی پیش از لانچ عمومی:**
  - [ ] `Database:Provider = Postgres` + Migrations واقعی اعمال‌شده + `EnableRetryOnFailure` + `NormalizePostgresConnectionString` با query string + تست هم‌زمانی `WalletEntity.RowVersion`
  - [ ] ایندکس‌های مرکب جاافتاده (`PlayerChests`, `Notifications`, `MatchHistory`, `OtpChallenges`, `RefreshTokens`, `Rooms`) و `DatabaseCleanupWorker` فعال
  - [ ] بکاپ خودکار روزانه و Restore Drill تست‌شده
  - [ ] Redis فعال با AOF، کلیدهای کش/صف جداگانه، Fallback امن در `RedisStores.cs`، `HybridCache`/`IMemoryCache` فعال و `InMemoryRateLimitStore` دارای پاک‌سازی
  - [ ] `DashboardService` بدون write در مسیر GET و کوئری‌های خواندنی با `AsNoTracking()`
  - [ ] `Jwt:SigningKey` تصادفی ≥ ۶۴ بایت در Secret Manager
  - [ ] `IOtpProvider`, `IOAuthTokenVerifier`, `IPaymentGateway` واقعی متصل و `ProductionSecurityGuard` در برابر `null` تست‌شده
  - [ ] `Cors:AllowedOrigins` و `AllowedHosts` محدود، `UseForwardedHeaders`, `HSTS`, هدرهای امنیتی، `AddServerHeader = false` و حذف `ServeUnknownFileTypes = true`
  - [ ] Rate Limiting سراسری و `(IP + Phone)` روی OTP/Guest/IAP/SignalR و حذف `?access_token=` از لاگ‌ها
  - [ ] `MaximumReceiveMessageSize` و `ConnectionAborted` در `GameHub` تنظیم‌شده
  - [ ] لاگ‌گذاری خطاهای `RoomManager`، `PruneStaleRooms` امن، Graceful Shutdown + بازیابی اتاق (به‌همراه metadata اتاق) و `SettlementOutbox` تست‌شده
  - [ ] `/health/live` و `/health/ready` سبز (با چک واقعی Postgres و Redis) و محدود به شبکهٔ داخلی
  - [ ] `Dockerfile` غیر root، `docker-compose.prod.yml`، `appsettings.Production.json` و CI/CD آماده
  - [ ] Asset Pack روی CDN و `manifest.json` تست‌شده
  - [ ] OpenTelemetry، لاگ JSON بدون PII و Alertها فعال و تست‌شده
  - [ ] `legacy-prototype/` دست‌نخورده
