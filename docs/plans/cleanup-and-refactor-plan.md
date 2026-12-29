# پلن اصلاحیه و بازآفرینی کیفیت کد «مُلکِ جَم»
### (Clean Code · SOLID · DRY · KISS · Type Safety · i18n · Hygiene)

> **دستورالعمل برای چت جدید:**
> - پیش از شروع، وضعیت `git status` را چک کن (ریفکتور Feature-Sliced وب و پکیج `@molk/i18n` ممکن است هنوز روی `main` کامیت نشده باشند؛ در گام اول آن‌ها را بررسی و در یک کامیت تمیز ثبت کن).
> - **`legacy-prototype/` باید دست‌نخورده بماند** (تصمیم قطعی کاربر).
> - مرجع واژگان: `GLOSSARY.md` و تصمیم‌های معماری: `docs/adr/0001` تا `0007`.
> - پس از هر فاز، تست‌ها و بیلد مرتبط را اجرا و سبز نگه دار.

---

## وضعیت فعلی پروژه (Baseline)
- **سبز:** `dotnet test apps/api/MolkEJam.slnx` (۹۰/۹۰)، `npm test --workspace=@molk/i18n` (۳/۳)، `npm test --workspace=@molk/web` (۶/۶)، `npm run test:engine` (۶/۶)، `npm run build:web` (موفق).
- **قرمز:** `npm run typecheck` روی کل مونوریپو به‌دلیل خطاهای ازقبل‌موجود در `packages/engine` و `packages/ui`.
- **تکمیل‌شده:** ساختار Feature-Sliced در `apps/web/src/` و انتقال ۱۰۰٪ رشته‌های فارسی `apps/web/src/` به `packages/i18n/src/locales/fa.json` (۶۲۲ کلید، ۲۲ namespace).

---

## فاز ۱: سریع، کم‌ریسک و بیشترین بازده (Quick Wins)

### ۱.۱. سبز کردن `npm run typecheck` روی کل مونوریپو
- در `tsconfig.base.json` یا ایمپورت‌های `packages/engine` و `packages/ui`: حل خطاهای `TS5097` (`.ts`/`.tsx` extensions vs `allowImportingTsExtensions` — دقت کن تست‌های Node `--experimental-strip-types` نباید بشکنند!).
- در `packages/engine/src/engine.ts` خطوط `1010, 1020, 1028`: بررسی و رفع ۳ خطای `TS2367` (`"duel_resolve"` vs `"game_over"`).
- در `packages/ui/src/components/HeroCard.tsx` و `packages/ui/src/guide/EncyclopediaModal.tsx`: جایگزینی کلیدهای حذف‌شدهٔ `COLORS.ivory`, `COLORS.panel`, `COLORS.lapisDark`, `COLORS.border` با کلیدهای معتبر `COLORS` از `@molk/theme`.
- **معیار پذیرش:** `npm run typecheck` بدون خطا (Exit Code 0) و سبز ماندن `npm run test:engine`، `@molk/web` و `build:web`.

### ۱.۲. حذف تکرار در کلاینت‌های HTTP وب (DRY)
- **مشکل فعلی:** ۹ فایل (`authClient`, `campaignClient`, `chestClient`, `dashboardClient`, `liveEventClient`, `marketClient`, `questsAchievementsClient`, `seasonClient`, `walletClient`) هر کدام `parse*Error` تکراری دارند؛ علاوه بر این `authedFetch` فقط در `authClient.ts` است.
- **اقدام:**
  - افزودن تابع واحد `apiJson<T>(path, init, fallbackKey)` و `TokenStore` قابل تزریق در `apps/web/src/shared/api/httpClient.ts` (یا مستقیم هنگام ایجاد `packages/api-client` مشترک با موبایل).
  - بازنویسی هر ۱۴ کلاینت ویژگی در `apps/web/src/features/*/api/` روی این هلپر واحد و حذف تمام `parse*Error`های محلی.
- **معیار پذیرش:** حداکثر ۱ پیاده‌سازی برای پارس خطای HTTP؛ همهٔ تست‌ها و بیلد سبز.

### ۱.۳. حذف تکرار در `Program.cs` (DRY)
- **مشکل فعلی:** خطوط `569–653` در `apps/api/src/MolkEJam.Api/Program.cs` دارای ۸ تابع هم‌شکل (`MapWalletMutationResult`, `MapMetaActionResult`, `MapChestActionResult`, `MapSocialActionResult`, `MapLiveEventActionResult`, `MapTreasuryActionResult`, `MapMarketActionResult`, `MapSeasonActionResult`).
- **اقدام:**
  - تعریف نوع عمومی `ServiceResult<T>` با `ErrorCode` و وضعیت HTTP استاندارد + متد واحد `ToHttpResult<T>()`.
  - تعریف اکستنشن `ClaimsPrincipal.GetUserIdOrUnauthorized()`.
- **معیار پذیرش:** حذف هر ۸ تابع تکراری؛ تمام ۹۰ تست .NET سبز.

### ۱.۴. حذف تکرار `JsonSerializer.Deserialize<List<string>>` در بک‌اند (DRY)
- **مشکل فعلی:** بیش از ۳۰ بار در سرویس‌های `AuthService`, `MarketService`, `SeasonService`, `SocialService`, `LiveEventService`, `ChestService`, `RajazService`, `TreasuryService`, `TelemetryService` تکرار شده است.
- **اقدام:** ساخت هلپر واحد `JsonStringListHelper` در `apps/api/src/MolkEJam.Api/Services/` (یا EF Core Value Converter) و جایگزینی تمام موارد.

---

## فاز ۲: شکستن God Files (SOLID / SRP)

### ۲.۱. بک‌اند `.NET 11` (`apps/api/src/MolkEJam.Api/`)
- **`Program.cs` (۶۶۴ خط، ۷۸ Endpoint):** شکستن به فایل‌های دامنه در `Endpoints/`:
  - `AuthEndpoints.cs`, `ProfileEndpoints.cs`, `WalletEndpoints.cs`, `LeagueEndpoints.cs`, `QuestAchievementEndpoints.cs`, `ChestEndpoints.cs`, `TreasuryEndpoints.cs`, `MarketEndpoints.cs`, `SeasonEndpoints.cs`, `CampaignEndpoints.cs`, `LiveEventEndpoints.cs`, `RajazEndpoints.cs`, `SocialEndpoints.cs`, `DashboardEndpoints.cs`
- **`AppDbContext.cs` (۵۲۸ خط):** تقسیم Entityها به `Data/Entities/*.cs` و پیکربندی‌ها به `Data/Configurations/*.cs`.
- **سرویس‌های بزرگ (> ۴۵۰ خط):**
  - `QuestsAndAchievementsService.cs` (۸۱۸ خط) ← جداسازی `QuestService` و `AchievementService` و `QuestsAchievementsSettlementHook`.
  - `SeasonService.cs` (۷۶۲ خط) ← جداسازی `SeasonRolloverService`.
  - `MarketService.cs` (۷۰۳ خط) ← جداسازی `IapVerificationService` از `DailyShopService`.
  - `ChestService.cs` (۶۳۹ خط) ← جداسازی `ChestRewardRoller` از چرخهٔ عمر اسلات‌ها.
  - `LiveEventService.cs` (۵۳۶ خط) ← جداسازی `LiveEventSettlementHook`.
  - `RoomManager.cs` (۴۸۹ خط) و `GameHub.cs` (۴۵۱ خط) ← جداسازی `RoomFactory` و `RoomCleanupWorker`.
- **معیار پذیرش:** هیچ فایل C# جدید/بازسازی‌شده بالای ~۳۵۰ خط نباشد؛ ۹۰/۹۰ تست سبز.

### ۲.۲. وب (`apps/web/src/`)
- **`app/App.tsx` (۱٬۱۲۰ خط):** استخراج منطق State و Side Effect به هوک‌های دامنه‌ای:
  - `useAuthSession.ts`
  - `useDashboardBootstrap.ts`
  - `useGameHubSession.ts`
  - `usePresenceQueue.ts`
  - `useMatchModals.ts`
  - هدف: `App.tsx` زیر ~۲۰۰ خط.
- **`features/market/ui/ChaharsooModal.tsx` (۶۲۵ خط):** شکستن به `HeroShopTab.tsx`, `DailyShowcaseTab.tsx`, `GemPacksTab.tsx`, `PaymentFlowNotice.tsx`.
- **`features/board/ui/BoardCenterSanctuary.tsx` (۴۰۳ خط):** شکستن به `DiceStage.tsx`, `TurnActionsBar.tsx`, `DeckStackButtons.tsx`.
- **`features/treasury/ui/TreasuryModal.tsx` (۳۶۶ خط)** و **`SeasonPassModal.tsx` (۳۶۳ خط):** جداسازی کارت آیتم/پله به کامپوننت مستقل.

---

## فاز ۳: استخراج `packages/api-client` مشترک (پیش‌نیاز پلن موبایل)
- ساخت پکیج `packages/api-client` (بدون وابستگی به `window`, `document`, `localStorage` یا `react-native`).
- تزریق `TokenStorage`، `BaseUrl` و `FetchImpl` در ساخت کلاینت.
- انتقال تمام API Clientها و SignalR Clientها (`GameHub`, `PresenceHub`) به این پکیج و مصرف آن در `apps/web` (و سپس در پلن موبایل).
- افزودن تست واحد برای کلاینت‌ها و نرمال‌سازی پاسخ‌ها.

---

## فاز ۴: تکمیل i18n، حذف Magic Strings و Design System
- **تکمیل `packages/i18n/src/locales/fa.json`:**
  - انتقال **۲۰۲ خط** فارسی در `packages/ui/src/` به `fa.json`.
  - انتقال برچسب‌های فارسی `packages/theme/src/index.ts` (`nameFa`, `subtitleFa`, `eventTitleFa`, `eventDescFa`) به کلیدهای `theme.*` در `fa.json`.
- **بومی‌سازی متمرکز بک‌اند (بدون رشتهٔ فارسی inline در فایل‌های `.cs`):**
  - استفاده از `Microsoft.Extensions.Localization` (`IStringLocalizer` / `UseRequestLocalization`) برای لود و فرمت‌دهی تمام پیام‌ها، خطاها، پیش‌فرض‌ها و کاتالوگ‌های `MolkEJam.Api` (۴۷۸ خط) و `MolkEJam.Engine` (۷۰ خط).
  - نگهداری ترجمه‌های مورد نیاز بک‌اند در فایل‌های متمرکز و مرتب در بک‌اند (پیشنهاد: فایل‌های JSON متمرکز زیر `Resources/` سازگار با ساختار `packages/i18n` و قابل‌لینک از مونوریپو، یا `.resx` استاندارد .NET — در انتظار تأیید نهایی).
  - API همچنان در پاسخ‌های خطا **`errorCode` پایدار** را کنار پیام بومی‌شده برگرداند تا کلاینت‌ها هم کنترل کامل داشته باشند.
  - آپدیت assertionهای تست‌های `apps/api/tests` (۲۲۵ خط) بر مبنای کلید/کد پایدار یا منبع ترجمهٔ متمرکز.
- **کاهش `style={{` در وب (فعلاً ۷۰۶ مورد!):**
  - استخراج کامپوننت‌های پایهٔ UI (`TazhibCard`, `ModalShell`, `StatusBadge`, `ProgressBar`, `StatTile`, `ActionButton`) و کلاس‌های utility در `styles/tazhib.css`.
- **حذف Magic Strings:** تعریف ثابت‌های مشترک (`WalletCurrencies`, `GamePhases`, `ErrorCodes`, `QueueTypes`) در `packages/contracts` و C#.

---

## فاز ۵: ابزارهای کیفیت، تست و بهداشت پروداکشن
- **Lint/Format:** افزودن `.editorconfig`، `eslint` و `prettier` در ریشه (و یکسان‌سازی LF/CRLF).
- **تست‌های فرانت‌اند:** افزودن تست برای هوک‌ها، `api-client` و `Chaharsoo`/`SeasonPass`/`Treasury`.
- **بهداشت حافظه (ADR 0005):** پاک‌سازی دوره‌ای (Eviction/TTL) برای `RoomManager._rooms` و `WalletConcurrencyGate._locks`.
- **EF Core Migrations:** جایگزینی `EnsureCreated()` با Migrationهای واقعی برای PostgreSQL پروداکشن (با حفظ SQLite در Dev/Test).
- **یادآوری:** **`legacy-prototype/` باید دست‌نخورده بماند.**

---

## چک‌لیست نهایی اتمام پلن اصلاحیه
- [x] `npm run typecheck` روی کل مونوریپو سبز
- [x] `dotnet test apps/api/MolkEJam.slnx` سبز (همراه `LocalizationTests`)
- [x] `npm test --workspace=@molk/i18n` و `@molk/web` و `@molk/engine` و `@molk/api-client` و `@molk/mobile` سبز
- [x] `npm run build:web` سبز
- [x] `packages/api-client` آمادهٔ مصرف در `apps/mobile`
- [x] حذف تکرار کلاینت‌های HTTP وب (`shared/api/httpClient.ts`)
- [x] حذف ۸ تابع `Map*Result` تکراری در `Program.cs` و تقسیم به `Endpoints/*.cs`
- [x] حذف تکرار `Deserialize<List<string>>` با `JsonStringListHelper`
- [x] تقسیم `AppDbContext.cs` به `Data/Entities/*.cs` و `Data/Configurations/EntityConfigurations.cs`
- [x] بومی‌سازی متمرکز JSON بک‌اند با `Microsoft.Extensions.Localization` (۰ رشتهٔ فارسی inline در `apps/api/src/**/*.cs`)
- [x] پاک‌سازی حافظهٔ `RoomManager._rooms` و `WalletConcurrencyGate._locks` + افزودن `.editorconfig`
- [x] `legacy-prototype/` بدون تغییر مانده
- [x] شکستن سرویس‌های بزرگ بک‌اند (`QuestsAndAchievementsService`, `SeasonService`, `MarketService`, `ChestService`, `LiveEventService`, `RoomManager`) به فایل‌های متمرکز
- [x] شکستن مودال‌های بزرگ وب (`ChaharsooModal`, `BoardCenterSanctuary`, `TreasuryModal`, `SeasonPassModal`)
- [x] انتقال رشته‌های فارسی `packages/ui/src/` و `packages/theme/src/index.ts` به `packages/i18n/src/locales/fa.json` (با تست گارد خودکار در `i18n.test.ts` و `LocalizationTests.cs`)
- [ ] استخراج هوک‌های باقی‌مانده از `apps/web/src/app/App.tsx` (فعلاً ~۱٬۱۲۰ خط) و کاهش `style={{` در وب
- [ ] افزودن `eslint`/`prettier` و EF Core Migrations واقعی برای PostgreSQL
