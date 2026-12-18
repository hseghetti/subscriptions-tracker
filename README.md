# Subscriptions Tracker

Small subscriptions leak a lot of money: you forget them, then one month a pile of renewals lands at once.
This app shows what you **really** pay per year, reminds you **before** every charge and makes you
confront the ones you no longer use.

React Native (Expo SDK 58) · TypeScript · Expo Router · 100 % offline, no account, no ads.

## Features

- **Yearly / monthly / daily cost** of everything you pay for
- **Reminders** before each renewal (same day, 1, 3 or 7 days ahead) and a monthly "still using it?" nudge
- **Free-trial mode**: strong warning the day before a trial starts charging; trials are not counted as spend until they convert
- **Review flow**: subscriptions nobody looked at for 90+ days are shown one by one — keep or cancel (opens the provider's cancel page)
- **Savings counter** for everything you cancelled
- **12-month forecast** of real cash-out per month, spend by category, most expensive subscriptions
- Weekly, monthly, quarterly, 6-monthly and yearly cycles; day-of-month clamping (31st → 28th) handled
- CSV export, JSON backup/restore, currency selection, light/dark theme, English + Spanish
- Upgrades from v1 automatically (see *Migration*)

## Project layout

```
src/app/           Expo Router screens (tabs: Home, Renewals, Insights, Settings; modals: subscription, review, currency)
src/lib/           Pure logic — dates, billing, forecast, notifications plan, migration, i18n, export  (unit tested)
src/store/         AsyncStorage persistence + React context
src/components/    UI primitives
src/theme/         Colours (light/dark), spacing
store/             Play Store listing text, screenshots, graphics
assets/source/     SVG sources of the app icon
```

## Develop

```bash
npm install
npm test            # everything: unit + UI
npm run test:unit   # Vitest — pure logic: billing, dates (incl. DST zones), money, migration,
                    #   notification planning/scheduling, storage, i18n parity, property tests
npm run test:ui     # Jest + Testing Library — every screen: home, add/edit form, review flow,
                    #   renewals, insights, settings (export/restore/wipe), store, root layout
npm run typecheck   # tsc --noEmit
npx expo start      # Expo Go works for everything except notification scheduling on Android → use a dev build
npx expo run:android   # local dev build (needs JDK 17 + Android SDK)
```

## Migration from v1

v1 stored subscriptions under the AsyncStorage key `subscriptions` with only a renewal *month*. On first launch of v2
they are converted to the new model (anchored on the 1st of that month) and flagged with a **"Set exact date"** hint,
because reminders need the real day. The old key is left untouched.

## Release to Google Play

The Android package (`com.minimalistdevelopment.subscriptionstracker`) and EAS project id are unchanged, so this is an
**update** of the existing listing.

```bash
npm i -g eas-cli && eas login
# versionCode is managed remotely by EAS. If Play already has a higher code than EAS knows about, sync it once:
eas build:version:set -p android          # enter the highest versionCode currently on Play

eas build -p android --profile production # builds a signed .aab (uses the credentials already stored in EAS)
eas submit -p android --profile production # uploads to the *internal* track as a draft
```

Then in Play Console: promote internal → production, paste the texts from [`store/listing.md`](store/listing.md),
upload `store/graphics` + `store/screenshots`, publish the privacy policy ([`PRIVACY.md`](PRIVACY.md)) at a public URL,
and update the **Data safety** form (no data collected, no ads).

`eas submit` needs a Google service-account key for the Play API (first time only):
https://docs.expo.dev/submit/android/

## Regenerate icons

Sources are in `assets/source/*.svg` (rendered to `assets/images/*.png` at 1024 px; foreground/monochrome for the adaptive icon).

## License

MIT
