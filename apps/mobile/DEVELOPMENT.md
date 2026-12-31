# Developing OPEN-VERSE Mobile

Everything you need to build, run and release the app locally. For what the app does, see the [README](./README.md).

## Prerequisites

- Node.js >= 18
- Yarn
- React Native development environment ([setup guide](https://reactnative.dev/docs/environment-setup))
- Android SDK (for Android builds)
- Xcode (for iOS builds, macOS only)

## Getting Started

```bash
# Install dependencies
yarn install

# Start Metro bundler
yarn start

# Run on Android
yarn android

# Run on iOS (macOS only)
cd ios && pod install && cd ..
npx react-native run-ios
```

## On-device runtime

The on-device GGUF runtime was removed in v2.0.0. The mobile companion is now a lightweight QR remote for the
desktop Hermes (CN2) host, so it no longer bundles [llama.rn](https://github.com/mybigday/llama.rn) (the
llama.cpp bindings) or the native speech recognizer. Inference - and dictation - happen on the paired desktop.

The call sites still exist and are routed through `src/utils/vendor/llamaRn.ts`, a stub that fails with an
actionable message instead of a missing-module crash. Use the desktop app for on-device models.

## Building for Release

1. Place your `openverse-upload-key.keystore` in `android/app/`
2. Set `OPENVERSE_RELEASE_STORE_PASSWORD` and `OPENVERSE_RELEASE_KEY_PASSWORD` environment variables
3. Run `yarn build:android:release`
4. Output will be in the `release/` folder

Before cutting a release, bump the version in `package.json`, `.version` and `android/app/build.gradle`
(`versionCode` and `versionName`) and add an entry to `src/utils/changelog.ts`. The in-app
"What's new" modal looks up the entry that matches the installed `versionName`.

## Technical Overview

This is a React Native application targeting Android (with iOS support planned). Key technologies:

- **React Native 0.81** (bridgeless, New Architecture) — Core framework
- **NativeWind / Tailwind CSS** — Styling
- **MobX** — State management
- **WatermelonDB** — Local database
- **Hermes (CN2) host** — All inference runs on the paired desktop; the phone is the remote
- **React Navigation** — Routing and navigation

### Project Structure

```
src/
├── components/     # Reusable UI components
├── contexts/       # React contexts
├── database/       # WatermelonDB models & schema
├── hooks/          # Custom React hooks
├── quickContext/   # "Ask with OPEN-VERSE" text-selection card (second React root)
├── screens/        # App screens
├── services/       # Business logic & API services
├── store/          # MobX stores
└── utils/          # Utilities, tools, AI provider implementations
```

### Android entry points

Besides `MainActivity`, the Android app exposes two system integrations, both under
`android/app/src/main/java/dev/cn2/openverse/`:

- **Share sheet** — `MainActivity` accepts `ACTION_SEND` / `ACTION_SEND_MULTIPLE` for images, documents and
  links; `src/utils/SharedContent` turns them into chat attachments.
- **Text selection toolbar** — `quickcontext/QuickContextActivity` handles `ACTION_PROCESS_TEXT` and renders the
  `OpenVerseQuickContext` React root registered in `index.js` on the shared React host. The entry can be
  disabled from Settings › Special tools, which toggles the activity component through `PackageManager`.

## Contributing

- Create issues for bugs or feature requests
- PRs are welcome — please follow existing code style and run `yarn lint` before submitting
- Contributors must sign our [Contributor License Agreement](./CLA.md) — a bot will prompt you on your first pull request
