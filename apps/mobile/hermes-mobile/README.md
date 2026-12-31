# OPEN-VERSE Mobile Local Agent

This directory contains the **OPEN-VERSE local agent runtime for mobile** — a self-contained
Python + llama.cpp agent that runs entirely on the device, separate from the desktop
`hermes-agent/` tree so there is no collision.

## Scope

- **Android first:** Embed CPython (ARM64) + llama.cpp shared library + GGUF models inside the APK.
- **iOS:** Documented as blocked until Apple code-signing credentials are available in CI.
- **Branding:** All user-facing text, package IDs, and file names use `openverse` — not `hermes`.
- **Isolation:** Nothing under `hermes-agent/` is modified, imported, or depended upon.

## Directory layout

```
mobile-shell/hermes-mobile/
  runtime/
    agent-config.yaml      # OPEN-VERSE mobile agent configuration
    embedding-spec.md      # How Python embeds into React Native
  models/
    .gitkeep               # GGUF models are downloaded on first launch (not committed)
mobile-shell/android/hermes/
  build.gradle             # Gradle config for embedded Python + llama.cpp
  jni/
    llama-mobile.cpp       # llama.cpp mobile wrapper (C++)
mobile-shell/src/hermes/
  bridge/
    HermesAgentBridge.ts   # React Native native-module bridge
  agent-service.ts         # Local agent lifecycle service
```

## Startup flow

1. User completes Google sign-in on `WelcomeScreen` / `GoogleSignInScreen`.
2. `HermesAgentBridge.startLocalAgent()` is called.
3. The bridge spawns the embedded CPython runtime, initializes llama.cpp, loads the selected GGUF model.
4. The mobile app becomes a **local gateway owner** — it no longer needs the desktop gateway to run agents locally.
5. Gateway sync to desktop remains optional (BYOK / cloud / desktop pairing).

## Version

Matches the mobile app: `2.0.7` / build `2007`.
