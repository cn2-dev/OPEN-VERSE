# OPEN-VERSE Vision — Agent Development Standards

This file defines the engineering standards and development workflow for all agents working on OPEN-VERSE. It supersedes any conflicting instructions.

## Core Principle

**RESEARCH → VERIFY → REUSE → REVERSE-ENGINEER IF NECESSARY → BUILD → TEST → INTEGRATE**

- No blind coding — every implementation must be backed by evidence
- Open-source first — search GitHub for battle-tested implementations
- Reverse-engineer when needed — use REA skill to scan existing tools/apps
- No duplicate systems — cloud and local execution share common architecture
- Evidence-based completion — never declare capability complete without verification

## Architecture Pillars

1. **Unified Task Orchestration** — One CN2 brain across all devices and execution environments
2. **Unified Identity, Memory & Synchronization** — One Google account and continuous experience everywhere
3. **Local + Cloud Execution Architecture** — Seamless operation on user's computer or remotely on server

## Phase 13 Goals (Current)

### Phase 1: CN2 Real-Time Live Voice (✅ COMPLETED)
- **Gemini Live API** as primary ultra-low-latency mode (<300ms)
- **Offline fallback**: Silero VAD + faster-whisper CUDA + Ollama + Kokoro/Piper TTS
- **Full-duplex with barge-in**: <150ms interruption when user speaks
- **WebRTC AEC**: Echo cancellation, noise suppression, auto-gain in Electron capture
- **Orbital HUD**: CN2 Infinity `#060a14` overlay with waveform, Mute/End Call/Screen Share
- **Integration**: LiveVoice button in main chat composer, OrbitalHUD mounted in ChatBar

### Phase 2: Windows Desktop Autonomous Control (✅ IMPLEMENTED)
- **Screen Vision**: `mss`/`dxcam` with thumbnail pixel-diff gating + sensitive window masking
- **UI Automation**: `uiautomation`/`pywinauto` + `pyautogui` actions registered as CN2 skill
- **4 Execution Modes**: Guide (overlay only), Dry-run, Background (UIA), Drive (real input)
- **3-Tier Safety Policy** (`hermes_agent/security/action_policy.py`):
  - Tier 1 (Auto): screen capture, UI inspection, app listing
  - Tier 2 (Confirm): click, type, scroll, launch app, hotkey, build execute
  - Tier 3 (Block/PIN): file delete, registry edit, financial, credentials
- **Esc×2 Emergency Kill-Switch**: Global `pynput` listener aborts all automation
- **OpenCode/Cline Build Bridge**: `run_build` tool executes terminal commands and reports status

### Phase 3: Android Mobile Control (PLANNED)
- **Ultron AccessibilityService** bridge + Wi-Fi ADB fallback (`scrcpy` stream)
- **Contact resolution + dial** with mandatory confirmation card
- **App launch/tap/type** via AccessibilityService
- **Desktop↔Mobile WebSocket** bridge via gateway

## Development Workflow

### 1. Research & Verification
```bash
# Before any implementation:
# 1. Search GitHub for existing implementations
# 2. Check licenses (MIT, Apache 2.0 preferred)
# 3. Verify compatibility with our stack (Python 3.14+, Node 26+, React 19)
# 4. Document findings in architecture docs
```

### 2. Implementation Standards
- **Python**: Type hints, dataclasses, async/await, structured logging
- **TypeScript/React**: Strict mode, nanostores for state, functional components
- **Configuration**: YAML with env var overrides, validated at startup
- **Security**: No hardcoded secrets, all credentials via `.env` or keyring

### 3. Testing Requirements
- Unit tests for all new modules (`tests/`)
- Integration tests for cross-component flows
- E2E tests for user-facing features (Playwright)
- Latency benchmarks for voice (<500ms) and desktop actions (<1s)

### 4. Documentation
- Architecture docs in `docs/architecture/`
- API docs via TypeDoc / Sphinx
- User-facing docs in `website/`

## Git Workflow

- **Main branch**: `main` (protected)
- **Feature branches**: `feat/<phase>-<feature>`
- **Conventional commits**: `feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`
- **PR requirements**: Tests pass, typecheck clean, docs updated

## Safety & Privacy

- **No telemetry** without explicit opt-in
- **Local-first** — all voice/screen processing can run offline
- **User confirmation** required for all Tier 2+ actions
- **Emergency stop** always available (Esc×2)
- **Credential isolation** — keys never logged or transmitted

## Phase 13 Deliverables Checklist

- [x] Phase 1: CN2 Live Voice (Gemini Live + offline fallback + Orbital HUD)
- [x] Phase 2: Windows Desktop Control (UIA + safety policy + Esc×2 + build bridge)
- [ ] Phase 3: Android Mobile Control (Ultron + ADB + confirmation cards)
- [ ] Integration testing across all three phases
- [ ] Documentation updates
- [ ] Performance benchmarks