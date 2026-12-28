# مُلکِ جَم: نبرد فَرّه و گنج (Monorepo)

بازی رومیزی استراتژیک و اساطیری بر پایهٔ **شاهنامهٔ فردوسی** با معماری **Monorepo** شامل **React Web**، **Expo React Native Mobile**، **کتابخانهٔ کامپوننت مشترک (`@molk/ui`)**، **بک‌اند آنلاین C# (.NET 11 + SignalR)**، **هوش مصنوعی آفلاین بدون هزینهٔ سرور**، **بستهٔ دانلودی تصویرسازی‌های اختصاصی** و **دفترچهٔ چاپی قطع A4**.

## ساختار مونو‌ریپو

- [GLOSSARY.md](file:///D:/Projects/Molk-e-Jam/GLOSSARY.md) — واژه‌نامهٔ رسمی دامنه (Domain Glossary)
- [docs/adr/](file:///D:/Projects/Molk-e-Jam/docs/adr) — سندهای تصمیم معماری (`ADR-0001` تا `ADR-0003`)
- [docs/art-style-bible.md](file:///D:/Projects/Molk-e-Jam/docs/art-style-bible.md) — راهنمای سبک هنری Persian Mythic Graphic Novel
- [docs/rulebook-print.html](file:///D:/Projects/Molk-e-Jam/docs/rulebook-print.html) — دفترچهٔ چاپی قطع A4 آمادهٔ چاپ و خروجی PDF
- `packages/game-data/` — منبع واحد JSON (۴۰ خانه، ۳۲ کارت، ۸ مهره، ۷ خوان) مشترک بین TS و C#
- `packages/contracts/` — قراردادهای مشترک وضعیت بازی، Actionها و Asset Manifest
- `packages/engine/` — موتور قوانین TypeScript و هوش مصنوعی آفلاین (صفر هزینهٔ سرور)
- `packages/assets/` — بستهٔ تصویرسازی‌های اختصاصی + `manifest.json` + دانلودر و کش محلی
- `packages/theme/` و `packages/ui/` — کتابخانهٔ کامپوننت مشترک وب و موبایل + راهنمای تعاملی ۳ لایه
- `apps/web/` — اپلیکیشن وب (Vite + React + `react-native-web`)
- `apps/mobile/` — اپلیکیشن موبایل (Expo + React Native با پشتیبانی RTL)
- `apps/api/` — بک‌اند آنلاین C# (`.NET 11` + ASP.NET Core + SignalR `GameHub` + EF Core SQLite + xUnit)
- `legacy-prototype/` — بایگانی پروتوتایپ اولیه

## دستورات اجرا و آزمایش

```powershell
# اجرای یکپارچه کل پروژه با .NET Aspire (Dashboard + C# SignalR API + React Web)
npm run dev

# اجرای تمام آزمون‌های موتور TypeScript و موتور C#
npm test

# تولید مجدد manifest.json بستهٔ تصویرسازی‌ها
npm run assets:manifest

# اجرای سرور آنلاین C# (SignalR + سرو بستهٔ تصویرسازی /assets/pack)
npm run dev:api

# اجرای اپلیکیشن وب (با حالت آفلاین AI + اتصال به C#)
npm run dev:web

# اجرای اپلیکیشن موبایل Expo
npm run dev:mobile
```
