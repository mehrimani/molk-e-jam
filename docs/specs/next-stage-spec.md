# Spec: تکمیل تجربهٔ بصری، تعاملات میدان نبرد و آمادگی انتشار اپلیکیشن موبایل «مُلکِ جَم» (`apps/mobile`)

> **برچسب پیشنهادی:** `ready-for-agent`  
> **دامنه:** منحصراً اپلیکیشن موبایل (`apps/mobile`) و کلیدهای زبان/ثابت‌های سمت کلاینت موردنیاز آن.  
> *(بخش بک‌اند در چت دیگری در حال انجام است و از این Spec خارج است؛ همچنین فعلاً هیچ پیاده‌سازی انجام نمی‌شود.)*

## Problem Statement

اسکلت معماری، مسیریابی، ۵ تب اصلی، میدان نبرد پایه، ۵ مودال، آداپتورهای پرداخت و تست‌های نگهبان موبایل پیاده‌سازی شده‌اند، اما اپلیکیشن هنوز برای تست روی دستگاه واقعی و انتشار Android/iOS کامل نیست:

- نگاره‌های اصیل شاهنامه‌ای از Asset Pack محلی روی تخته، کارت پهلوانان، کارزارِ هفت‌خوان و چارسویِ کاروان نمایش داده نمی‌شوند و تجربهٔ بصری فعلی متنی/شماتیک است.
- فایل‌های فونت فارسی `Vazirmatn` و افکت‌های صوتی کوتاه (تاس، سکه، طبل، پیروزی) هنوز بارگذاری و متصل نشده‌اند.
- چند مکانیک مهم میدان نبرد هنوز معادل موبایل ندارند: مودال نمایش کارت کشیده‌شده (و تعویض سیمرغ)، مودال **جامِ جَم** (مشاهده و مرتب‌سازی کارت‌ها)، مودال معامله و **درفشِ صلح و پیمان**، ارسال ۳ بیت سنجاق‌شدهٔ **رجزخوانی** داخل پنل بازی و شمارشگر ثانیه‌به‌ثانیهٔ هم‌تراز با `endsAtUtc` سرور.
- آداپتورهای پرداخت بومی (`cafebazaar`, `myket`, `google_play`, `apple_storekit`) هنوز آمادهٔ تزریق پل‌های واقعی SDK در سطح پیکربندی بیلد نیتیو نیستند و تجربهٔ کاربر هنگام نبود پل بومی یا خطای تأیید رسید نیازمند بازخورد شفاف‌تر است.
- اعلان‌های Push فعلاً محدود به زمان‌بندی محلی صندوق است و مسیر ثبت/لغو Push Token دستگاه سمت کلاینت (منتظر Endpoint بک‌اند) و پروفایل‌های `EAS Build` هنوز تعریف نشده‌اند.
- هیچ تستی برای چرخهٔ مودال‌های جدید، تایمر زندهٔ هم‌تراز با سرور، رندر/fallback کش تصاویر و صحت قراردادهای پرداخت در موبایل وجود ندارد.

## Solution

تبدیل `apps/mobile` از یک اسکلت معماری سالم به یک اپلیکیشن موبایل کامل، وفادار به هویت بصری شاهنامه‌ای و آمادهٔ بیلد پیش‌نمایش روی Android و iOS:

1. **هویت بصری و حسی کامل:** اتصال واقعی تصاویر کش‌شدهٔ Asset Pack (مطابق ADR 0003)، بارگذاری فونت `Vazirmatn` در بوت اولیه و اتصال افکت‌های صوتی هماهنگ با Haptics (همراه با تنظیم قطع/وصل صدا).
2. **برابری کامل مکانیک‌های میدان نبرد:** افزودن مودال کارت کشیده‌شده، مودال جامِ جَم، مودال معامله و درفشِ صلح و پیمان، تب ابیات سنجاق‌شدهٔ رجزخوانی با ضداسپم و سکوت حریفان، و شمارشگر زندهٔ هم‌تراز با زمان سرور.
3. **آمادگی انتشار و پلتفرم بومی:** تکمیل جریان Push Token سمت کلاینت (متصل به قرارداد هماهنگ‌شده با بک‌اند)، مستندسازی و آماده‌سازی پل‌های SDK پرداخت بومی با الزام اتصال اکانت مهمان و تأیید ۱۰۰٪ سرورمحور، و افزودن پیکربندی `EAS Build` (پروفایل‌های توسعه، پیش‌نمایش و پروداکشن).
4. **رعایت بی‌قیدوشرط اصول کیفیت موبایل:** صفر متن فارسی هاردکدشده، سقف ≤۲۰۰–۳۰۰ خط برای هر فایل، صفر `any`/`as never`، صفر `fetch`/`HubConnection` مستقیم خارج از `platform/`، صفر inline style تکراری و دست‌نخورده ماندن `legacy-prototype/`.

## User Stories

### هویت بصری، فونت، Asset Pack و صدا
1. As a mobile player opening onboarding, I want to see the authentic Shahnameh portraits of all 10 heroes loaded from the cached Asset Pack, so that choosing my 4 permanent starter heroes feels rich and memorable.
2. As a mobile player viewing the 40-tile میدان نبرد, I want tiles, center board artwork, and hero tokens to display their cached illustrations cleanly in portrait mode without cluttering readability, so that the board feels cohesive on small screens.
3. As a mobile player browsing کارزارِ هفت‌خوان and چارسویِ کاروان, I want chapter cards and daily/hero offers to display their matching artwork from the Asset Pack, so that navigation feels polished and consistent with web.
4. As a mobile player on a slow or unstable connection, I want Asset Pack images to be served from local cache first and fall back gracefully to a styled Tazhib placeholder if unavailable, so that missing assets never crash or stall gameplay.
5. As a mobile player reading Persian text and numeric counters, I want the Vazirmatn font family loaded smoothly before the splash screen hides, so that headings, deeds, verses, and Persian digits look crisp in RTL.
6. As a mobile player rolling dice, receiving زرِ کیانی, clashing in رَزمِ پهلوانی, or winning a match, I want synchronized sound effects paired with haptic feedback, so that every key moment feels tactile.
7. As a mobile player playing in a quiet place, I want a persistent audio mute toggle inside the app settings/header, so that I can turn sound effects off without disabling my phone's system sound.

### تکمیل مکانیک‌های میدان نبرد موبایل
8. As a mobile player drawing a chance or chest card, I want a dedicated card modal displaying the card's title, lore, and effect before resolving it, so that I always understand the outcome clearly.
9. As a mobile player holding a Simurgh swap eligibility on a drawn card, I want the swap action prominently offered inside the card modal alongside resolve, so that my فَرّهٔ ویژه is intuitive to use.
10. As a mobile player activating جامِ جَم deck inspection, I want a dedicated peek modal showing upcoming cards and allowing me to reorder them cleanly with touch controls, so that tactical deck manipulation has full parity with web.
11. As a mobile player wanting to negotiate with another player, I want a dedicated trade and درفشِ صلح و پیمان modal where I can offer/request زرِ کیانی and سرزمین deeds, so that strategic diplomacy works smoothly on a portrait phone.
12. As a mobile player proposing or breaking a درفشِ صلح و پیمان, I want clear visual feedback showing remaining pact rounds and an explicit confirmation warning of the 100 زرِ کیانی early-break penalty, so that I never incur a penalty accidentally.
13. As a mobile player opening the رجزخوانی tab inside the match bottom sheet, I want quick access to my 3 server-pinned Shahnameh verses alongside mythological emojis, so that I can express myself rapidly during turns.
14. As a mobile player receiving رجزخوانی during a match, I want anti-spam cooldown feedback on my send button and per-opponent mute toggles that persist for the session, so that matches stay lively without spam.
15. As a mobile player watching my turn or sub-decision timer (35s / 15s), I want the countdown ring to tick down live every second based on the server's end timestamp, so that I can judge remaining time accurately even after brief backgrounding.
16. As a mobile player landing on my own properties or checking my portfolio, I want clear sell-building, build-caravanserai/fortress, and mortgage/unmortgage actions with visible costs inside the assets tab, so that managing my empire is effortless on mobile.
17. As a mobile player practicing offline, I want every newly added modal (card drawn, peek deck, trade/pact, victory) to work cleanly against the local engine with the persistent offline badge, so that practice matches mirror online rules without affecting my account.

### بازخورد شبکه، چرخهٔ عمر و اعلان‌ها
18. As a mobile player whose app returns from background during an online match, I want connection status feedback while reconnecting and a clear reclaim-control prompt if a replacement bot took over, so that transient drops feel recoverable.
19. As a mobile player whose صندوقِ گنج‌نامه finishes unlocking, receives a friend match invite, or unlocks a season reward, I want my device push token synced cleanly with the backend when permission is granted (and gracefully skipped if denied), so that I never miss timely alerts.
20. As a mobile player switching themes in گنجینه between لاجورد و فیروزه and آتشکدهٔ فَرّه و عقیق, I want all newly added modals, image placeholders, and timers to reflect the active theme palette instantly, so that visual customization stays uniform across the entire app.

### پرداخت بومی و آمادگی انتشار
21. As a mobile player browsing چارسویِ کاروان on Android or iOS, I want the default payment provider automatically selected for my platform/distribution flavor while keeping native-store verification strictly server-side, so that purchasing the 6 non-starter heroes, گوهرِ فَرّه packs, or پیمانِ شاهی feels natural and safe.
22. As a mobile player attempting a real-money purchase while still on a guest account, I want the app to clearly explain why account linking is required and navigate directly to the link-account sheet, so that no purchase is ever orphaned.
23. As a mobile player whose native store SDK is unavailable, cancelled, or fails verification, I want distinct localized Persian feedback with a clean retry option, so that I know whether I was charged or need to retry.
24. As a release engineer building Android and iOS previews, I want clear EAS build profiles (`development`, `preview`, `production`) and an explicit manual QA checklist for real devices (RTL layout, keyboard avoidance, notch/safe areas, memory, battery, background reconnect), so that releases are repeatable and reliable.

## Implementation Decisions

### Seams پیشنهادی برای تست (برای تأیید کاربر)
- **Seam 1 — ماژول‌های خالص و قراردادهای داخلی موبایل (تست واحد Node):** تست رفتار خارجی منطق‌های خالص موبایل بدون نیاز به شبیه‌ساز — شامل محاسبهٔ تایمر زنده بر مبنای `endsAtUtc`، منطق کش و fallback مسیر دارایی‌ها، آداپتورهای پرداخت و جریان initiate→purchase→verify، قوانین اعتبارسنجی معامله/پیمان و مرتب‌سازی جامِ جَم، فرمت فارسی، نگاشت خطا، ریاضیات تخته و جستجوی رجز.
- **Seam 2 — نگهبان‌های استاتیک کیفیت (`@molk/i18n` و نگهبان معماری موبایل):** اسکن خودکار کل `apps/mobile/src` برای تضمین صفر رشتهٔ فارسی هاردکدشده، سقف ≤۳۰۰ خط (نرم ≤۲۰۰)، صفر `any`/`as never`، صفر `fetch`/`HubConnectionBuilder` مستقیم خارج از `platform/` و نبود استایل‌های inline تکراری بزرگ.

### تصمیم‌های طراحی و معماری
- **کامپوننت تصویر کش‌شدهٔ مشترک:** افزودن یک کامپوننت سبک `CachedAssetImage` در لایهٔ `shared/ui` که با استفاده از کش محلی Asset Pack (ADR 0003) تصویر را بارگذاری می‌کند و در حالت درحال‌بارگذاری یا خطا، یک جایگزین تذهیب‌دار هماهنگ با تم فعال نمایش می‌دهد.
- **فونت و صدا:** لود `Vazirmatn` با `expo-font` در بوت اولیه همراه با نگهداری وضعیت لود (splash تا آماده‌شدن فونت). افزودن تنظیم `soundEnabled` در استور نشست و نگاشت افکت‌های صوتی از طریق آداپتور صوتی موجود.
- **تفکیک مودال‌های میدان نبرد (رعایت سقف ≤۲۰۰–۳۰۰ خط):** مودال‌های تازه (`CardDrawnModal`, `PeekDeckModal`, `TradeAndPactModal`) به‌عنوان فایل‌های مستقل و کوچک در کنار مودال‌های فعلی اضافه می‌شوند؛ منطق نمایشی دیسپچ از یک ماژول کوچک مدیریت می‌شود تا هیچ فایلی از سقف ۲۰۰–۳۰۰ خط عبور نکند.
- **تایمر زندهٔ هم‌تراز با سرور:** افزودن یک تابع خالص محاسبهٔ ثانیه‌های باقی‌مانده از `endsAtUtc` (با clamp روی صفر) و اتصال آن به `CountdownRing` با هوک تیک ثانیه‌ای موجود؛ این روش از drift تایمر پس از رفتن اپ به پس‌زمینه جلوگیری می‌کند.
- **رجزخوانی کامل درون نبرد:** خواندن ابیات سنجاق‌شده از کش کاتالوگ رجز (TanStack Query)، افزودن کنترل cooldown ارسال (بر مبنای ضداسپم) و نمایش پیام سکوت/تأیید درون تب رجز BottomSheet.
- **قرارداد وابسته به چت بک‌اند (بدون تغییر در بک‌اند در این Spec):**
  - ثبت و لغو Push Token دستگاه سمت کلاینت از طریق یک متد قابل‌تزریق در آداپتور نوتیفیکیشن تعریف می‌شود و به‌محض آماده شدن Endpoint مربوطه در چت بک‌اند به `@molk/api-client` متصل خواهد شد.
  - پیام‌های خطا همچنان فقط از روی `errorCode` و دیکشنری `@molk/i18n` نگاشت می‌شوند تا با خروجی جدید چت بک‌اند کاملاً هم‌تراز باشند.
- **پرداخت بومی و طعم بیلد (Distribution Flavor):** تعیین درگاه پیش‌فرض از طریق متغیر محیطی بیلد (`EXPO_PUBLIC_PAYMENT_PROVIDER` با مقدار پیش‌فرض مناسب پلتفرم)، حفظ عدم تولید هرگونه رسید جعلی در کد، و تأکید بر چک اجباری `isGuest === false` پیش از شروع فرآیند خرید واقعی.
- **پیکربندی بیلد انتشار:** افزودن پروفایل‌های `EAS Build` برای توسعه، پیش‌نمایش و پروداکشن و مستندسازی چک‌لیست تست دستگاه واقعی (RTL، SafeArea، کیبورد، قطع و وصل شبکه، حافظه/باتری).
- **رعایت کامل اصول مهندسی موبایل:** تمام رشته‌های جدید فقط به `@molk/i18n` (`fa.json`) اضافه می‌شوند، تمام استایل‌ها با `StyleSheet.create` و توکن‌های `@molk/theme` نوشته می‌شوند، و هیچ وابستگی سنگین بی‌دلیل اضافه نخواهد شد (KISS).

## Testing Decisions

- **چه چیزی یک تست خوب است:** آزمون فقط رفتار قابل‌مشاهدهٔ خارجی (خروجی محاسبات تایمر، ترتیب کارت‌های جامِ جَم، وضعیت‌های جریان پرداخت، fallback کش تصاویر، خروجی نگاشت خطا و عدم نقض قوانین نگهبان)، بدون وابستگی به جزئیات داخلی رندر یا متدهای خصوصی.
- **ماژول‌های تحت تست:**
  - منطق تایمر زندهٔ هم‌تراز با `endsAtUtc` (شامل زمان گذشته، زمان آینده و مقادیر نامعتبر).
  - منطق مرتب‌سازی کارت‌های جامِ جَم و اعتبارسنجی پیش‌نویس معامله/درفشِ صلح و پیمان.
  - جریان آداپتورهای پرداخت (`unavailable`, `cancelled`, `purchased`) و انتخاب درگاه/ارز بر اساس پلتفرم/flavor.
  - مدیریت cooldown رجزخوانی و فیلتر سکوت حریفان.
  - نگهبان `@molk/i18n` (صفر متن فارسی هاردکدشده در `apps/mobile/src`) و نگهبان معماری موبایل (سقف خط، صفر `any`/`as never`، صفر تماس شبکهٔ مستقیم خارج از `platform/`).
- **Prior art در مخزن:**
  - تست‌های فعلی `apps/mobile/tests/mobileCore.test.ts` با Node `--experimental-strip-types --test`.
  - تست نگهبان `packages/i18n/tests/i18n.test.ts`.
  - تست‌های رفتاری `packages/api-client/tests/apiClient.test.ts`.

## Out of Scope

- **تمام کارهای بک‌اند (`apps/api`):** شکستن `Program.cs`/`AppDbContext.cs`/سرویس‌های بزرگ، Eviction حافظه، EF Core Migrations و تغییر پاسخ‌های سرور در چت دیگری انجام می‌شوند.
- **بازآفرینی وب (`apps/web`) و اسکن `packages/ui/src`:** خارج از تمرکز موبایل در این مرحله است.
- **پکیج کردن واقعی کلیدهای امضا و حساب‌های استور:** انتشار نهایی روی کافه‌بازار/مایکت/Google Play/App Store خارج از محدودهٔ کد است.
- **چت متنی آزاد داخل میدان نبرد** و **هرگونه مکانیزم Pay-to-Win**.
- **هرگونه تغییر در `legacy-prototype/`.**

## Further Notes

- اگر برای Push Token یا `errorCode` نیاز به همگام‌سازی جزئیات قرارداد با چت بک‌اند باشد، کافی است نام Endpoint و ساختار Payload در همان قرارداد مشترک `@molk/contracts` / `@molk/api-client` تثبیت شود.
- این سند صرفاً Spec است و **هیچ کد پیاده‌سازی هنوز تغییر نکرده است**؛ پس از تأیید کاربر، می‌توان آن را در گام‌های کوچک و سبز اجرا کرد.
