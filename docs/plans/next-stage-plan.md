# پلن مرحلهٔ بعد «مُلکِ جَم» (پس از تکمیل اسکلت موبایل و `@molk/api-client`)

> **وضعیت فعلی (روی `origin/main`، کامیت `28bff69`):**
> - سبز: `@molk/i18n` (۴/۴)، `@molk/api-client` (۴/۴)، `@molk/engine` (۶/۶)، `@molk/mobile` (۶/۶)، `npm run typecheck` روی ۵ پکیج (۰ خطا)، `npm run build:web` (موفق).
> - آماده: پکیج مشترک `@molk/api-client`، ساختار کامل `apps/mobile` (۵ تب، میدان نبرد ۴۰خانه‌ای با Zoom/Pan، ۵ مودال، تمرین آفلاین و تست نگهبان معماری).
> - **`legacy-prototype/` همچنان باید دست‌نخورده بماند.**

---

## فاز ۱: یکپارچه‌سازی API، i18n و قرارداد خطای واحد *(سریع‌ترین بازده)*
1. **مصرف `@molk/api-client` در وب (`apps/web`):**
   - تزریق آداپتور `localStorage` به‌عنوان `TokenStorage` و بازنویسی تمام ۱۴ کلاینت در `apps/web/src/features/*/api/*` روی `@molk/api-client`.
   - حذف تمام توابع `parse*Error` تکراری و `apps/web/src/shared/api/httpClient.ts`.
   - **معیار پذیرش:** یک منبع واحد API/SignalR بین وب و موبایل؛ صفر `fetch` مستقیم در فیچرهای وب.
2. **تکمیل i18n در پکیج‌های مشترک و بک‌اند:**
   - انتقال رشته‌های فارسی `packages/ui/src/` و برچسب‌های `packages/theme/src/index.ts` به `packages/i18n/src/locales/fa.json`.
   - گسترش تست نگهبان [i18n.test.ts](../../packages/i18n/tests/i18n.test.ts) برای اسکن `packages/ui/src`.
   - بازگرداندن `errorCode` پایدار از بک‌اند (هم‌تراز با `ErrorCodes` در `@molk/contracts`) و حذف پیام‌های خطای خام فارسی از `MolkEJam.Api`.

---

## فاز ۲: شکستن God Files و بهداشت پروداکشن *(بک‌اند و وب)*
1. **بک‌اند (`apps/api/src/MolkEJam.Api/`):**
   - `Program.cs` (۶۶۴ خط) ← تعریف `ServiceResult<T>` واحد و `ToHttpResult<T>()` + شکستن به `Endpoints/*.cs`.
   - `AppDbContext.cs` (۵۲۸ خط) ← جداسازی `Data/Entities/*.cs` و `Data/Configurations/*.cs`.
   - شکستن سرویس‌های بزرگ: `QuestsAndAchievementsService.cs` (۸۱۸)، `SeasonService.cs` (۷۶۲)، `MarketService.cs` (۷۰۳)، `ChestService.cs` (۶۳۹)، `LiveEventService.cs` (۵۳۶)، `RoomManager.cs` (۴۸۹).
   - **بهداشت حافظه (ADR 0005):** TTL/Eviction دوره‌ای برای `RoomManager._rooms` و `WalletConcurrencyGate._locks`.
   - **EF Core Migrations:** جایگزینی `EnsureCreated()` با Migrationهای واقعی برای PostgreSQL (با حفظ SQLite در Dev/Test).
   - **معیار پذیرش:** همه فایل‌های جدید/بازسازی‌شده ≤ ۳۵۰ خط؛ ۹۰/۹۰ تست `.NET` سبز.
2. **وب (`apps/web/src/`):**
   - `app/App.tsx` (۱٬۱۲۰ خط) ← استخراج هوک‌های `useAuthSession`, `useDashboardBootstrap`, `useGameHubSession`, `usePresenceQueue`, `useMatchModals` (هدف: ≤ ۲۰۰ خط).
   - شکستن `ChaharsooModal.tsx` (۶۲۵)، `BoardCenterSanctuary.tsx` (۴۰۳)، `TreasuryModal.tsx` (۳۶۶)، `SeasonPassModal.tsx` (۳۶۳)، `RajazBrowserModal.tsx` (۳۳۹)، `RajazMatchPanel.tsx` (۳۳۱) و `TradeAndPactModal.tsx` (۳۱۸).

---

## فاز ۳: تکمیل بصری و انتشار موبایل (`apps/mobile`) *(آماده‌سازی Android / iOS)*
1. **تجربهٔ بصری و Asset Pack (ADR 0003):**
   - اتصال واقعی تصاویر کش‌شده از `assetCache.ts` روی `BoardGrid`، `HeroPickerCard`، `HeroTelemetryCard`، `Campaign` و `Chaharsoo`.
   - افزودن فایل‌های فونت `.ttf` خانوادهٔ `Vazirmatn` (لود با `expo-font`) و افکت‌های صوتی کوتاه (تاس، سکه، طبل، پیروزی) از طریق `configureSoundMap(...)`.
2. **تکمیل مکانیک‌های باقی‌ماندهٔ میدان نبرد موبایل:**
   - افزودن `CardDrawnModal`، `PeekDeckModal` (جامِ جَم) و `TradeAndPactModal` (معامله و درفشِ صلح و پیمان).
   - نمایش و ارسال ۳ بیت سنجاق‌شدهٔ رجزخوانی از بک‌اند داخل تب رجز `BoardBottomSheet`.
   - تایمر زندهٔ ثانیه‌به‌ثانیه روی `CountdownRing` (بر مبنای `turnTimer.endsAtUtc` سرور).
3. **بومی‌سازی انتشار (Android/iOS):**
   - اتصال SDKهای واقعی پرداخت از طریق `registerBazaarBridge`، `registerMyketBridge` و `registerPlatformStoreBridge` (با تأیید ۱۰۰٪ سرورمحور رسید).
   - ثبت Push Token واقعی دستگاه در بک‌اند برای اعلان آماده شدن صندوق، دعوت اتاق و جایزه فصل.
   - پیکربندی `eas.json`، تست روی شبیه‌ساز/دستگاه واقعی، بررسی مصرف باتری/حافظه و ساخت اولین بیلد پیش‌نمایش (`EAS Build`).

---

## فاز ۴: خودکارسازی کیفیت و CI
- افزودن `.editorconfig` (یکسان‌سازی `LF` برای رفع هشدارهای CRLF)، `ESLint` و `Prettier` در ریشه.
- راه‌اندازی workflow در `.github/workflows/ci.yml` برای اجرای خودکار `typecheck`، تست‌های `@molk/i18n`, `@molk/api-client`, `@molk/engine`, `@molk/mobile`, `@molk/web`، `build:web` و `dotnet test`.
- بازبینی چک‌لیست پذیرش قبل از هر Merge روی `main`.
