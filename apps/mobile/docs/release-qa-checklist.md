# Real-Device Release QA Checklist (`apps/mobile`)

Pre-release verification for Android (`ir.molkejam.game`) and iOS (`ir.molkejam.game`) preview/production builds via EAS (`development`, `preview`, `production`).

## 1. RTL Layout & Typography
- [ ] Cold start on a fresh install renders RTL direction immediately (`supportsRTL: true`) without requiring a manual restart.
- [ ] `Vazirmatn` weights render cleanly on headers, tabs, badges, cards, and Persian numerals (`۰-۹`, `٬` separator).
- [ ] Mixed bidi strings display properly (e.g. `Google Play`, `App Store`, `$1.99 USD`, countdowns `۰۲:۰۵`).
- [ ] Zero clipped text or broken row alignment on small Android screens (`360dp` width) and iOS SE/standard/Pro Max widths.

## 2. SafeArea & System Bars
- [ ] Top headers and tab bars clear status bar, notch, and Dynamic Island on iOS and display cutouts on Android.
- [ ] Bottom tab bar and bottom sheets clear iOS home indicator and Android gesture/3-button navigation bars.
- [ ] Dark status bar theme stays legible against obsidian/lapis backgrounds.

## 3. Keyboard Avoidance
- [ ] Phone and OTP inputs on Account Linking (`/(auth)/link-account`) remain visible and scrollable when the soft keyboard opens.
- [ ] Rajaz search bar stays unobstructed with keyboard open and dismisses cleanly on scroll/tap.
- [ ] Trade gold numeric inputs in **درفشِ صلح و پیمان / معامله** keep submit/cancel buttons reachable with keyboard active.

## 4. Background / Foreground Reconnect
- [ ] Switching apps or locking the screen for 15-60 seconds during an active online match automatically reconnects SignalR on resume.
- [ ] Reconnect restores the latest authoritative server snapshot without duplicating turn actions or freezing controls.
- [ ] Live turn countdown re-syncs accurately to server `endsAtUtc` after returning from background.

## 5. Memory & Stability
- [ ] Navigate repeatedly through all 5 tabs and open/close match modals across 3 consecutive games without OOM, UI jank, or steadily growing RAM.
- [ ] Board pan/zoom and image grids maintain smooth frame pacing on mid-range Android devices.

## 6. Battery & Thermal
- [ ] Idle on dashboard or backgrounded for 10+ minutes does not cause excessive battery drain or device warming.
- [ ] Timers and polling pause or settle cleanly when the app is backgrounded.

## 7. In-App Purchases (Chaharsoo) & Guest Gate
- [ ] Default payment provider matches the build flavor (`EXPO_PUBLIC_PAYMENT_PROVIDER`): `cafebazaar` / `myket` default to `IRR`; `google_play` / `apple_storekit` default to `USD`.
- [ ] Platform fallback without env override selects `cafebazaar` on Android and `apple_storekit` on iOS.
- [ ] Unlinked guest tapping any real-money offer (hero unlock, gem pack, royal pass) is blocked before initiating checkout, shows a clear Persian explanation, and navigates directly to Account Linking (`/(auth)/link-account`).
- [ ] Missing/unlinked native SDK bridge displays the localized store-unavailable message and does **not** forge receipts.
- [ ] Cancelled purchase flow displays the localized cancellation message and re-enables the button cleanly.
- [ ] Failed server receipt verification displays the localized verification-failed message without granting items client-side.

## 8. Asset Pack Fallback
- [ ] Offline cold start with an empty cache renders graceful placeholders (`CachedAssetImage`) across board tiles, heroes, and Chaharsoo offers with zero crashes.
- [ ] Missing or corrupted cached image files fall back cleanly and allow recovery on the next manifest sync.

## 9. Sound Mute Toggle & Haptics
- [ ] Toggling audio mute suppresses dice, coin, drum, and victory sound effects immediately.
- [ ] Mute state persists across full app restart via SecureStore.
- [ ] Haptic feedback still respects gameplay cues when sound is muted.

## 10. Push Notifications & Token Hook
- [ ] Notification permission prompt displays only when requested and handles denial gracefully.
- [ ] Local chest-ready notifications schedule and cancel cleanly on claim/open.
- [ ] Device Push Token registers via `POST /api/notifications/push-tokens` after auth bootstrap and unregisters via `POST /api/notifications/push-tokens/unregister` cleanly.

## Build Profiles (`apps/mobile/eas.json`)
| Profile | Distribution | Android | iOS | Default Flavor |
| --- | --- | --- | --- | --- |
| `development` | `internal` (dev client) | APK | Simulator | `cafebazaar` |
| `preview` | `internal` | APK | Device | `cafebazaar` |
| `production` | `store` (`autoIncrement`) | AAB | Store | `cafebazaar` |

Override `EXPO_PUBLIC_PAYMENT_PROVIDER` per store build (`cafebazaar`, `myket`, `google_play`, `apple_storekit`).
