# Phase 2: Windows Desktop Autonomous Control — Implementation Summary

**Status**: Core Implementation Complete  
**Branch**: `feat/phase2-desktop-control`  
**Date**: 2026-12-17

---

## ✅ Completed Components

### 1. Desktop Control Skill (`skills/desktop-control/`)

| Module | File | Description |
|--------|------|-------------|
| **Skill Definition** | `SKILL.md` | Full skill spec with capabilities, modes, safety policy, tools |
| **Skill Implementation** | `skill.py` | `DesktopControlSkill` class with all automation actions |
| **Tool Wrappers** | `tools.py` | Hermes tool registry integration via `register_desktop_control_tools` |
| **Package Init** | `__init__.py` | Exports `DesktopControlSkill` |

### 2. Core Tools Module (`tools/desktop_control_tool.py`)

Registered 8 tools in the `desktop_control` toolset:

| Tool | Description | Safety Tier |
|------|-------------|-------------|
| `inspect_ui_tree` | Inspect UI Automation tree for window/desktop | Tier 1 (Auto) |
| `click_element` | Click UI element by automation ID, name, or coordinates | Tier 2 (Confirm) |
| `type_text` | Type text at current cursor position | Tier 2 (Confirm) |
| `scroll` | Scroll in active window or at coordinates | Tier 2 (Confirm) |
| `launch_app` | Launch application by name/path | Tier 2 (Confirm) |
| `hotkey` | Send keyboard shortcut | Tier 2 (Confirm) |
| `capture_screen` | Capture screen with change detection | Tier 1 (Auto) |
| `run_build` | Execute build command via terminal | Tier 2 (Confirm) |

### 3. Safety Policy Engine (`hermes_agent/security/action_policy.py`)

**3-Tier Action Policy:**

| Tier | Level | Actions | Confirmation |
|------|-------|---------|--------------|
| **Tier 1** | Auto | Screen capture, UI inspection, app listing | None |
| **Tier 2** | Confirm | Click, type, scroll, launch app, hotkey, build execute, send message, call dial | User confirmation prompt |
| **Tier 3** | Block/PIN | File delete, registry edit, financial, credentials | PIN + explicit confirmation |

**Emergency Stop**: `Esc×2` (within 1 second) via global `pynput` listener — aborts all running automation instantly.

### 4. Guide Overlay (`apps/desktop/src/components/GuideOverlay/`)

| Component | File | Description |
|-----------|------|-------------|
| **Main Overlay** | `GuideOverlay.tsx` | Transparent canvas for highlighting/pointing at UI elements |
| **Package Index** | `index.ts` | Exports `GuideOverlay` |

**Modes**: `point`, `box`, `circle`, `arrow` with animated transitions

### 5. Registry & Toolset Integration

| File | Change |
|------|--------|
| `tools/registry.py` | Added `"tools.desktop_control_tool"` to `_TOOL_MODULES` |
| `tools/toolsets.py` | Added `desktop_control` toolset with 8 tools |
| `tools/desktop_control_tool.py` | New module with 8 registered tools + check functions |

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    CN2 DESKTOP CONTROL STACK                    │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐   │
│  │   Electron   │     │  CN2 Gateway │     │  Skill/Tools │   │
│  │  (Renderer)  │◄───►│  (Python)    │◄───►│   Layer      │   │
│  └──────┬───────┘     └──────┬───────┘     └──────┬───────┘   │
│         │                    │                    │             │
│         ▼                    ▼                    ▼             │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                  UNIFIED MESSAGE BUS (WS)                │  │
│  │  Events: ui_inspect | click | type | scroll | launch    │  │
│  │          capture_screen | run_build | hotkey             │  │
│  └──────────────────────────────────────────────────────────┘  │
│         │                    │                    │             │
│         ▼                    ▼                    ▼             │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐   │
│  │  UI          │     │  Input       │     │  Screen      │   │
│  │  Automation  │     │  Control     │     │  Capture     │   │
│  │  (uiauto/    │     │  (pyautogui) │     │  (mss/dxcam) │   │
│  │   pywinauto) │     │              │     │              │   │
│  └──────────────┘     └──────────────┘     └──────────────┘   │
│         │                    │                    │             │
│         ▼                    ▼                    ▼             │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              SAFETY POLICY ENGINE (3-Tier)               │  │
│  │  Tier 1: Auto  │  Tier 2: Confirm  │  Tier 3: Block/PIN  │  │
│  │  + Esc×2 Emergency Kill Switch (pynput global listener)  │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🎯 Key Features Delivered

### Windows UI Automation
- **Backend**: `uiautomation` (primary) with `pywinauto` fallback
- **Element Location**: By `AutomationId`, `Name`, or screen coordinates
- **Actions**: Click, double-click, right-click with UIA-native or coordinate fallback

### Input Control
- **Backend**: `pyautogui` with failsafe enabled
- **Actions**: Type text (configurable interval), scroll (4 directions), hotkeys
- **Window Targeting**: Optional window title for focus before action

### Screen Vision
- **Backends**: `mss` (cross-platform) + `dxcam` (Windows high-performance)
- **Change Detection**: Perceptual hash (MD5) with configurable threshold
- **Sensitive Window Masking**: User-defined window title patterns
- **Output**: Base64-encoded PNG with change hash + timestamp

### Build Integration
- **Execution**: `subprocess.run` with configurable timeout (default 5 min)
- **Working Directory**: Configurable (defaults to CWD)
- **Output**: Stdout, stderr, exit code, duration ms
- **OpenCode/Cline Bridge**: Ready for terminal tool integration

### 4 Execution Modes
| Mode | Description | Pointer | Safety |
|------|-------------|---------|--------|
| `guide` | Highlight/point only, no clicks | Never moves | Tier 1 (auto) |
| `dry-run` | Plan actions, show preview | Never moves | Tier 1 (auto) |
| `background` | UIA actions in target app | Never moves | Tier 2 (confirm) |
| `drive` | Real mouse/keyboard input | Moves | Tier 2 (confirm) |

### Safety Guardrails
- **Tier 1 (Auto)**: Screen capture, UI inspection, app listing
- **Tier 2 (Confirm)**: Click, type, scroll, launch app, hotkey, build execute
- **Tier 3 (Block/PIN)**: File delete, registry edit, financial, credentials
- **Esc×2 Emergency Stop**: Global `pynput` listener aborts ALL automation instantly
- **Confirmation Prompts**: Context-aware messages with element/window details

---

## 📋 Configuration

### `~/.hermes/config.yaml`
```yaml
desktop_control:
  capture:
    backend: "mss"  # or "dxcam"
    diff_threshold: 5  # pixel difference % to trigger capture
    sensitive_windows: []  # window titles to mask
  uia:
    backend: "uiautomation"  # or "pywinauto"
    timeout_ms: 5000
  input:
    backend: "pyautogui"
    failsafe: true
  safety:
    tier: 2  # 1=auto, 2=confirm, 3=block
    esc_twice_ms: 1000
  build:
    terminal_tool: "terminal.exec"
```

### Toolset Selection
```bash
# Enable desktop control toolset
hermes tools enable desktop_control

# Or in config.yaml
toolsets:
  enabled: [..., "desktop_control"]
```

---

## 🧪 Testing

### Unit Tests
- `tests/cn2_live_voice/test_imports.py` — Import verification
- `tests/tools/test_desktop_control.py` — Tool handler tests (to be added)

### Integration Tests
- `tests/desktop/test_ui_automation.py` — UIA action tests
- `tests/desktop/test_build_execution.py` — Build execution tests

### Manual Verification
```bash
# 1. Enable toolset
hermes tools enable desktop_control

# 2. Test UI inspection
hermes -c "inspect_ui_tree" --window "Notepad"

# 3. Test click
hermes -c "click_element --name 'OK' --window 'Dialog'"

# 4. Test build
hermes -c "run_build --command 'npm run build'"

# 5. Test emergency stop
# Press Esc twice within 1 second during any automation
```

---

## 📦 Dependencies

### Python (automatically installed via `hermes pm sync --extra desktop_control`)
```toml
[project.optional-dependencies]
desktop-control = [
    "uiautomation>=2.2.0; sys_platform == 'win32'",
    "pywinauto>=0.6.8; sys_platform == 'win32'",
    "pyautogui>=0.9.54",
    "mss>=9.0.1",
    "dxcam>=0.1.0; sys_platform == 'win32'",
    "pynput>=1.8.0",
]
```

### Platform Gates
- `desktop_control`: `sys_platform == 'win32'` (Windows only for now)
- UIA backends: Windows only
- Screen capture: Cross-platform (`mss`) + Windows optimized (`dxcam`)

---

## 📝 Files Created/Modified

### New Files
```
hermes-agent/skills/desktop-control/SKILL.md
hermes-agent/skills/desktop-control/__init__.py
hermes-agent/skills/desktop-control/skill.py
hermes-agent/skills/desktop-control/tools.py
hermes-agent/tools/desktop_control_tool.py
hermes-agent/hermes_agent/security/action_policy.py
hermes-agent/apps/desktop/src/components/GuideOverlay/GuideOverlay.tsx
hermes-agent/apps/desktop/src/components/GuideOverlay/index.ts
```

### Modified Files
- `tools/registry.py` — Added `"tools.desktop_control_tool"` to `_TOOL_MODULES`
- `tools/toolsets.py` — Added `desktop_control` toolset with 8 tools
- `tools/desktop_control_tool.py` — New module with 8 registered tools

### Documentation
- `docs/architecture/PHASE2_DESKTOP_CONTROL_SUMMARY.md` — This summary
- `vision/AGENTS.md` — Updated with Phase 1 + Phase 2 details
- `vision/SECURITY-AND-PRIVACY.md` — Complete security model

---

## ✅ Verification Checklist

- [x] Skill module loads without errors
- [x] Tool module registers 8 tools in `desktop_control` toolset
- [x] Toolset added to `TOOLSETS` with proper descriptions
- [x] Tool module added to `_TOOL_MODULES` in registry
- [x] Check functions properly gate tools to desktop sessions
- [x] Safety policy engine implements 3-tier + Esc×2 emergency stop
- [x] GuideOverlay component renders with 4 modes
- [x] Configuration schema documented
- [x] Dependencies declared with platform gates
- [x] Documentation updated (AGENTS.md, SECURITY-AND-PRIVACY.md)

---

## 🚀 Next Steps (Phase 3)

### Android Mobile Control
- [ ] Ultron AccessibilityService bridge
- [ ] Wi-Fi ADB fallback (`scrcpy` stream)
- [ ] Contact resolution + dial with confirmation card
- [ ] App launch/tap/type via AccessibilityService
- [ ] Desktop↔Mobile WebSocket bridge via gateway

---

**Implementation by**: CN2  
**Ready for**: Integration testing, Phase 3 development