# OPEN-VERSE Mobile (Android & iOS)

The React Native companion app for OPEN-VERSE, shipped on the same version as
the desktop app (v1.0.7).

## Features

- Google Sign-In with the OPEN-VERSE token exchange endpoint
- Welcome / onboarding flow matching the desktop brand
- Full chat workspace with multiple AI providers and on-device model support
- Embedded OPEN-VERSE local agent bridge (Android) backed by llama.cpp
- Automatic update checks against `https://open-verse.go-live.me/latest.json`
- Android extras: Quick Actions ("Ask with OPEN-VERSE"), Device Assistant,
  share-to-app, scheduled jobs, document parsing, and alarms/reminders

## Versioning

The mobile app shares the desktop release version. When bumping the version,
update all of these together:

- `package.json` (`version`)
- `.version`
- `android/app/build.gradle` (`versionCode` = `major * 1000 + minor * 100 + patch`, `versionName`)
- `android/hermes/build.gradle` (`versionCode`, `versionName`)
- `ios/AnythingLLM.xcodeproj/project.pbxproj` (`MARKETING_VERSION`, `CURRENT_PROJECT_VERSION`)
- `hermes-mobile/runtime/agent-config.yaml` (`version`, `build`)
- `src/utils/changelog.ts` (add a release-notes entry)

## Local development

```bash
cd apps/mobile
yarn install
yarn android   # Android
yarn ios       # iOS (macOS + Xcode required)
```

See [`DEVELOPMENT.md`](./DEVELOPMENT.md) for toolchain details.

## Release builds

GitHub Actions workflow [`.github/workflows/build-open-verse-mobile.yml`](../../.github/workflows/build-open-verse-mobile.yml)
builds:

- `OPEN-VERSE-<version>.apk` — Android arm64 release APK (debug-signed so it
  installs directly on any device)
- `OPEN-VERSE-<version>-ios-unsigned.ipa` — unsigned iOS archive for
  sideloading / re-signing with your own profile

Both assets are published to
[`cn2-dev/open-verse-releases`](https://github.com/cn2-dev/open-verse-releases)
and the workflow updates `website/latest.json` with the new URLs and SHA256
digests. Download links on the website point at the release assets.

Trigger a build manually from the **Actions** tab
(`Build OPEN-VERSE Mobile (Android & iOS)` → **Run workflow**).
