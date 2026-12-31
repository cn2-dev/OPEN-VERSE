# OPEN-VERSE Mobile Embedding Spec

## How Python embeds into React Native on Android

### 1. CPython distribution
- Use the official `android-python` / `python-for-android` distribution for ARM64.
- Delivered as an AAR dependency in `mobile-shell/android/hermes/build.gradle`.
- Extracted to the app's private files dir at first launch.

### 2. llama.cpp
- Cross-compiled for Android NDK (ARM64) as `libllama.so`.
- Packaged in `src/main/jniLibs/arm64-v8a/`.
- A thin C++ wrapper (`mobile-shell/android/hermes/jni/llama-mobile.cpp`) exposes:
  - `llama_init(model_path, n_threads, n_ctx)`
  - `llama_complete(prompt, max_tokens)`
  - `llama_tokens()`
  - `llama_free()`

### 3. React Native bridge
- `mobile-shell/src/hermes/bridge/HermesAgentBridge.ts` is the JS-facing API.
- It calls a native Android module (`OpenverseAgentModule`) written in Kotlin/Java.
- The native module:
  1. Starts the embedded CPython subprocess with `PYTHONPATH` pointing at the bundled `hermes-agent` mobile runtime stub.
  2. Passes a pipe/socket for JSON-RPC between RN and Python.
  3. Exposes `startLocalAgent()`, `stopLocalAgent()`, `isAgentRunning()`, `runAgent(prompt)`.

### 4. Model files
- GGUF models are NOT in git.
- Downloaded over HTTPS on first launch after Google sign-in.
- Stored in `Android/data/dev.cn2.openverse/files/openverse/models/`.

## Separation from hermes-agent/

| Concern | hermes-agent/ | mobile-shell/hermes-mobile/ |
|---------|--------------|------------------------------|
| Desktop Python backend | Yes | No |
| Desktop installer payload | Yes | No |
| Mobile local agent runtime | No | Yes |
| Mobile llama.cpp build | No | Yes |
| Mobile model downloads | No | Yes |

The two trees never import each other. `mobile-shell/hermes-mobile/` contains only mobile-specific embedding code.
