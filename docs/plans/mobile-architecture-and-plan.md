# پلن معماری و پیاده‌سازی اپلیکیشن موبایل «مُلکِ جَم» (`apps/mobile`)

> **دستورالعمل برای چت جدید:**
> - این سند مرجع طراحی، قوانین اجباری کدنویسی و فازبندی اجرای `apps/mobile` (Expo / React Native) است.
> - **پیش‌نیاز مهم:** اگر `packages/api-client` و `npm run typecheck` هنوز از پلن [cleanup-and-refactor-plan.md](./cleanup-and-refactor-plan.md) آماده نشده‌اند، ابتدا فاز ۱ و ۳ آن را تکمیل کن.
> - مرجع واژگان: `GLOSSARY.md` • تصمیم‌های معماری: `docs/adr/0001` تا `0007`.
> - **`legacy-prototype/` باید دست‌نخورده بماند.**

---

## ۱. قوانین مهندسی اجباری توسعهٔ موبایل (Non-Negotiable Rules)
*(برگرفته از درس‌آموخته‌های پلن اصلاحیه تا هیچ‌یک از مشکلات قبلی در موبایل تکرار نشوند)*

1. **ممنوعیت مطلق متن فارسی مستقیم (Zero Hardcoded Persian Strings):**
   - هیچ رشتهٔ فارسی UI نباید داخل فایل‌های `.ts/.tsx` موبایل یا `packages/ui` نوشته شود.
   - تمام متون صرفاً از **`@molk/i18n` (`packages/i18n/src/locales/fa.json`)** با `t(key, params)` / `td(...)` خوانده می‌شوند.
   - پیام خطاهای سرور از روی `errorCode` در `fa.json` نگاشت می‌شوند، نه رشتهٔ خام سرور.
   - تست نگهبان خودکار در `@molk/i18n` برای اسکن `apps/mobile/src` و `packages/ui/src` گسترش داده شود.
2. **ساختار Feature-Sliced + محدودیت اندازهٔ فایل (SRP / Clean Code):**
   - هر صفحه/ویجت/هوک فقط یک مسئولیت دارد.
   - **سقف نرم:** ۲۰۰ خط برای کامپوننت UI، ۲۵۰ خط برای هوک/سرویس، **سقف سخت:** ۳۰۰ خط (بزرگ‌تر از آن باید شکسته شود — تکرار `App.tsx` ۱٬۱۲۰ خطی و `DashboardView` ۱٬۷۵۹ خطی ممنوع!).
3. **DRY و منبع واحد API / SignalR:**
   - هیچ تماس `fetch(...)` یا `HubConnectionBuilder` مستقیمی داخل کامپوننت‌ها یا صفحات نوشته نمی‌شود.
   - تمام ارتباط با سرور فقط از طریق **`packages/api-client`** مشترک با وب (با تزریق `SecureStore` به‌عنوان `TokenStorage`) و یک هلپر خطای واحد (`apiJson<T>`) انجام می‌شود.
4. **صفر Style Soup (Design System First):**
   - نوشتن استایل‌های تکراری و طولانی به‌صورت inline (`style={{ ... }}`) ممنوع است؛ تمام استایل‌ها از `StyleSheet.create(...)` و توکن‌های `@molk/theme` و کامپوننت‌های پایهٔ `shared/ui/` (`TazhibCard`, `GoldButton`, `ModalSheet`, `Badge`, `ProgressBar`, `StatTile`, `CountdownRing`) استفاده می‌کنند.
5. **Type Safety و حذف Magic Strings:**
   - استفاده از `any` و `as never` ممنوع است.
   - `npm run typecheck` روی `apps/mobile` و پکیج‌های وابسته باید بعد از هر فاز **۰ خطا** باشد.
   - نام ارزها، فازها، صف‌ها و کدهای خطا فقط از ثابت‌های `@molk/contracts` خوانده می‌شوند.
6. **اصل صفر Pay-to-Win و هم‌ترازی سرورمحور (ADR 0004–0007):**
   - تمام امتیازات، تایمرها، کیف پول، صندوق‌ها، گذرنامهٔ فصلی، کارزار هفت‌خوان و LiveOps صرفاً سرورمحورند.
   - خرید ۶ پهلوان غیرآغازین منحصراً با پول واقعی (`cafebazaar` / `myket` / `google_play` / `apple_storekit`) و مشروط به اتصال اکانت مهمان است.
   - بازی آفلاین محلی (`@molk/engine`) کاملاً تمرینی است و هیچ اثری بر اکانت آنلاین ندارد.
7. **پشتیبانی کامل از RTL و اعداد فارسی:**
   - `I18nManager.forceRTL(true)` در بوت اولیه + استفاده از `formatFaBalance` / `formatCountdownFa` / فونت `Vazirmatn`.
8. **TDD و تست‌محوری از روز اول:**
   - منطق هوک‌ها، فرمت‌کننده‌ها، آداپتورهای پرداخت و استورها قبل از UI تست می‌شوند.
9. **KISS:**
   - هیچ انتزاع اضافه یا کتابخانهٔ سنگین بی‌دلیل اضافه نشود؛ استور سبک (`Zustand` یا `React Context` + `TanStack Query`) و ناوبری استاندارد (`Expo Router`).

---

## ۲. ساختار حرفه‌ای هدف برای `apps/mobile/src/`

```text
apps/mobile/src/
├── app/                                # مسیریابی فایل‌محور (Expo Router)
│   ├── _layout.tsx                     # Root Providers (Auth, Theme, Query, SignalR, RTL, Font)
│   ├── (auth)/
│   │   ├── onboarding.tsx              # پیش‌نمایش ۱۰ پهلوان + انتخاب دائمی ۴ پهلوان آغازین
│   │   └── link-account.tsx            # اتصال اکانت مهمان به OTP موبایل / Google / Apple
│   ├── (tabs)/                         # ناوبری پایینی (Bottom Tabs)
│   │   ├── _layout.tsx
│   │   ├── index.tsx                   # تالار فرماندهی (Bento اسکرول‌پذیر)
│   │   ├── campaign.tsx                # کارزارِ هفت‌خوان (۷ مرحله PvE)
│   │   ├── treasury.tsx                # گنجینه و تعویض تم شخصی
│   │   ├── leaderboard.tsx             # لیگِ شاهنشاهی (جهانی / دوستان)
│   │   └── chaharsoo.tsx               # چارسویِ کاروان (IAP بومی)
│   ├── match/
│   │   └── [roomCode].tsx              # میدان نبرد ۴۰خانه‌ای (تمام‌صفحه، Zoom/Pan + BottomSheet)
│   └── modals/
│       ├── season-pass.tsx             # گذرنامهٔ فصلی ۵۰ پله‌ای
│       ├── achievements.tsx            # نشان‌های افتخار (سنجاق ۳ نشان)
│       ├── rajaz-browser.tsx           # جستجو و سنجاق ۳ بیت رجزخوانی
│       ├── friends.tsx                 # دوستان، دعوت و ورود تماشاگر
│       └── notifications.tsx           # مرکز اعلان‌ها
├── features/                           # هر فیچر شامل ui/, hooks/, lib/ (فایل‌های ≤ ۲۰۰–۳۰۰ خط)
│   ├── auth/
│   ├── dashboard/
│   ├── board/                          # تخته ۴۰خانه‌ای ۱۱×۱۱، Zoom/Pan، BottomSheet سند، مدال‌های زنده
│   ├── league/
│   ├── quests/
│   ├── chests/
│   ├── campaign/
│   ├── events/
│   ├── treasury/
│   ├── market/                         # آداپتورهای پرداخت کافه‌بازار / مایکت / Play / StoreKit
│   ├── season/
│   ├── rajaz/
│   └── social/
├── platform/                           # آداپتورهای بومی دستگاه
│   ├── secureTokenStorage.ts           # expo-secure-store برای TokenStorage در api-client
│   ├── haptics.ts                      # بازخورد لرزشی (پرتاب تاس، رَزمِ پهلوانی، پیروزی)
│   ├── sound.ts                        # افکت صوتی (تاس، سکه، طبل، نوای شاهنامه‌ای)
│   ├── pushNotifications.ts            # اعلان صندوق آماده، دعوت اتاق، جایزه فصل
│   ├── payments/
│   │   ├── bazaarAdapter.ts
│   │   ├── myketAdapter.ts
│   │   └── storeAdapter.ts
│   └── assetCache.ts                   # کش محلی Asset Pack مطابق ADR 0003
├── shared/
│   ├── ui/                             # کامپوننت‌های پایه تذهیب (StyleSheet + @molk/theme)
│   │   ├── TazhibCard.tsx
│   │   ├── GoldButton.tsx
│   │   ├── ModalSheet.tsx
│   │   ├── Badge.tsx
│   │   ├── ProgressBar.tsx
│   │   ├── StatTile.tsx
│   │   └── CountdownRing.tsx
│   ├── theme/
│   │   └── ThemeProvider.tsx           # لاجورد و فیروزه / آتشکدهٔ فَرّه و عقیق
│   └── lib/
│       ├── persianFormat.ts
│       └── errorMapper.ts              # نگاشت errorCode سرور ← کلید @molk/i18n
└── store/                              # TanStack Query + Zustand (session, activeRoom, ui)
```

---

## ۳. فازبندی پیاده‌سازی موبایل

### فاز ۱: پایه، دیزاین سیستم و احراز هویت
- نصب و پیکربندی `expo-router`, `expo-secure-store`, `expo-haptics`, `@tanstack/react-query`, `zustand`, `@microsoft/signalr`, فونت `Vazirmatn` و RTL.
- اتصال به `packages/api-client`, `packages/i18n`, `packages/contracts`, `packages/theme`, `packages/assets` (و پیاده‌سازی کش محلی ADR 0003).
- ساخت کامپوننت‌های پایهٔ `shared/ui/` + `ThemeProvider`.
- پیاده‌سازی ورود مهمان خودکار، صفحهٔ `onboarding.tsx` (انتخاب دائمی ۴ پهلوان) و `link-account.tsx`.

### فاز ۲: تالار فرماندهی و ناوبری اصلی
- پیاده‌سازی ۵ تب پایین و هدر ثابت (`زرِ خزانه`, `گوهرِ فَرّه`, زنگولهٔ اعلان‌ها, آواتار).
- اتصال `index.tsx` به یک درخواست تجمیعی `GET /api/dashboard`.
- پیاده‌سازی ویجت‌های ریز: کارت پهلوان و ۵ ویژگی تله‌متری، ۳ خوان روزانه، روبان نشان‌ها، صندوق‌های زمان‌دار با تایمر زنده، لیگِ شاهنشاهی + صف `Ranked` و `Quick Match`، نمودار هفتگی، رویداد حماسی زنده.

### فاز ۳: میدان نبرد ۴۰خانه‌ای موبایل (`match/[roomCode].tsx`)
- طراحی ارگونومیک تختهٔ `۱۱×۱۱` در حالت عمودی (Portrait) با **Pinch-to-Zoom & Pan** (یا Auto-Focus روی مهرهٔ فعال هنگام حرکت).
- **BottomSheet** کشویی برای سند طاق‌دار سرزمین، املاک/ساخت، تاریخچهٔ وقایع و پنل **رجزخوانی** (پک ایموجی + ۳ بیت سنجاق‌شده + دکمهٔ Mute).
- مدال‌های هم‌زمان زنده: مزایده (۱۵ثانیه)، **رَزمِ پهلوانی** (توکن فَرّه)، معامله و **درفشِ صلح و پیمان**، بدهی، جام جم، پیروزی.
- حلقهٔ تایمر ۳۵/۱۵ ثانیه، نشانگر اتصال/بات جایگزین، دکمهٔ بازپس‌گیری کنترل و بنر حالت تماشاگر (تأخیر ۵ثانیه).
- بازخورد Haptics و افکت صوتی + مدیریت چرخهٔ عمر اپلیکیشن (`AppState`: Reconnect خودکار SignalR هنگام بازگشت از پس‌زمینه).

### فاز ۴: متاگیم، گنجینه و چارسویِ کاروان (IAP بومی)
- پیاده‌سازی `campaign.tsx` (۷ مرحله PvE سرورمحور)، `treasury.tsx` (۸۰ قلم، تعویض تم شخصی و پیش‌نمایش تاس/قاب)، `leaderboard.tsx` (جهانی / دوستان)، `season-pass.tsx` (۵۰ پله + `پیمانِ شاهی`)، `achievements.tsx`، `rajaz-browser.tsx` (جستجوی نرمال‌شده فارسی + سنجاق ۳ بیت)، `friends.tsx` و `notifications.tsx`.
- اتصال آداپتورهای پرداخت بومی (`cafebazaar`, `myket`, `google_play`, `apple_storekit`) به `POST /api/market/iap/initiate` و `verify` با الزام اتصال اکانت مهمان و تأیید رسید ۱۰۰٪ سرورمحور.

### فاز ۵: حالت آفلاین تمرینی، اعلان Push و تست نهایی
- حالت تمرین آفلاین متصل به `@molk/engine` (با برچسب واضح «بدون اثر بر اکانت آنلاین»).
- اتصال `expo-notifications` برای اعلان آماده شدن **صندوقِ گنج‌نامه** و دعوت به اتاق.
- تست روی دستگاه/شبیه‌ساز واقعی Android و iOS، بررسی مصرف حافظه/باتری، و انتشار بیلدهای `EAS Build`.

---

## ۴. چک‌لیست پذیرش قبل از اتمام هر فاز موبایل
- [ ] `tsc --noEmit` روی `apps/mobile` بدون خطا (۰ `any` / `as never`)
- [ ] تست نگهبان `@molk/i18n` روی `apps/mobile/src` بدون هیچ متن فارسی هاردکدشده
- [ ] تمام فایل‌های کامپوننت زیر سقف ۲۰۰–۳۰۰ خط
- [ ] بدون `fetch` یا `HubConnection` مستقیم داخل کامپوننت‌ها
- [ ] بدون inline `style={{` تکراری (فقط `StyleSheet.create` + `@molk/theme`)
- [ ] `legacy-prototype/` دست‌نخورده
