# OPEN-VERSE Security & Privacy Model

**Version**: 1.0  
**Last Updated**: 2026-12-16  
**Classification**: Public

---

## 1. Overview

OPEN-VERSE (CN2) is designed as a **local-first, privacy-preserving** personal AI agent. This document defines the security architecture, privacy guarantees, and user controls that govern how CN2 handles your data.

### Core Privacy Principles

| Principle | Implementation |
|-----------|----------------|
| **Local-First Processing** | All voice, screen, and file processing can run 100% offline on your hardware |
| **No Telemetry** | Zero usage analytics, crash reports, or behavior tracking without explicit opt-in |
| **User Sovereignty** | You own all data — conversations, memories, screen captures, voice recordings |
| **Minimal Permissions** | Only request OS permissions when feature is actively used |
| **Transparent Operations** | Every external request shown in UI with destination and payload preview |

---

## 2. Threat Model

### Assets Protected
- **Conversations & Memories** — Personal chats, project context, preferences
- **Voice Data** — Live audio streams, wake-word recordings, transcripts
- **Screen Content** — Captured frames, UI trees, sensitive window content
- **Credentials** — API keys, OAuth tokens, SSH keys, passwords
- **File System** — Local files read/written during task execution
- **Device Identity** — Hardware fingerprints, device registration tokens

### Threat Actors
| Actor | Capability | Mitigation |
|-------|------------|------------|
| **Malicious Web Content** | Prompt injection via visited pages | Content fencing, origin isolation, no auto-execute |
| **Compromised Model Provider** | Data exfiltration via model responses | Local-first option, output sanitization, no raw model output execution |
| **Malicious Skill/Plugin** | Unauthorized system access | Capability-based permissions, Tier 2/3 confirmations |
| **Network Eavesdropper** | Intercept API calls | TLS 1.3 everywhere, certificate pinning for critical endpoints |
| **Physical Device Access** | Extract stored credentials | Encrypted storage (OS keyring), no plaintext secrets |

---

## 3. Data Flow Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      CN2 DATA FLOW                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  USER INPUT (Voice/Text)                                        │
│       │                                                         │
│       ▼                                                         │
│  ┌─────────────┐    LOCAL PROCESSING    ┌─────────────────┐   │
│  │   Electron  │ ─────────────────────► │  CN2 Gateway    │   │
│  │  (Desktop)  │  Audio/Events/WS       │  (Python)       │   │
│  └─────────────┘                        └────────┬────────┘   │
│                                                  │            │
│                    ┌─────────────────────────────┼─────────┐  │
│                    │                             │         │  │
│                    ▼                             ▼         ▼  │
│             ┌─────────────┐              ┌─────────────┐ ┌───────┐
│             │  Offline    │              │   Online    │ │ Mobile│
│             │  STT/TTS    │              │  Providers  │ │ Bridge│
│             │ (Whisper/   │              │ (Gemini,    │ │(ADB/  │
│             │  Kokoro)    │              │  OpenAI,    │ │Ultron)│
│             └─────────────┘              └─────────────┘ └───────┘
│                    │                             │         │     │
│                    └─────────────────────────────┼─────────┘     │
│                                                  │               │
│                    ┌─────────────────────────────┼─────────┐     │
│                    ▼                             ▼         ▼     │
│             ┌─────────────┐              ┌─────────────┐ ┌───────┐
│             │   Action    │              │   Memory    │ │  Sync │
│             │  Policy     │              │   Store     │ │ Engine│
│             │  Engine     │              │  (Local DB) │ │(Cloud)│
│             └─────────────┘              └─────────────┘ └───────┘
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. Voice Privacy

### Local Processing (Default)
- **Wake Word**: `hey_hermes.tflite` runs entirely on-device via openWakeWord
- **STT**: `faster-whisper` (CUDA) on RTX 3050 — audio never leaves machine
- **TTS**: `Kokoro`/`Piper` ONNX models — synthesis entirely local
- **VAD**: Silero VAD ONNX — runs in AudioWorklet (browser) or Python process

### Online Processing (Opt-in)
- **Gemini Live API**: Only when user explicitly selects "Gemini Live" mode
- **Data Sent**: Audio stream + optional screen frames (user-controlled)
- **Retention**: Google's API terms apply — CN2 does not store
- **Fallback**: Automatic failover to offline stack on quota/error

### User Controls
| Control | Location | Effect |
|---------|----------|--------|
| **Mode Selector** | Orbital HUD / Settings | Switch between Local / Gemini Live / Auto |
| **Microphone Toggle** | Orbital HUD (M button) | Instant mute/unmute |
| **Screen Share Toggle** | Orbital HUD (S button) | Enable/disable screen streaming |
| **End Call** | Orbital HUD (End Call / Esc×2) | Immediate disconnect + buffer wipe |

---

## 5. Screen Capture Privacy

### Change-Gated Capture
- **Default**: Only capture when pixels change >5% (configurable)
- **Sensitive Window Masking**: User-defined window titles are blurred/redacted
- **No Continuous Recording**: Frames captured on-demand or at 1fps max during live sessions

### Sensitive Window Detection
```yaml
# ~/.hermes/config.yaml
desktop_control:
  capture:
    sensitive_windows:
      - "Password Manager"
      - "Banking"
      - "1Password"
      - "Bitwarden"
      - "Terminal"  # Optional: mask terminal content
```

### Screen Share (Live Voice)
- **Explicit Toggle**: User must press "Screen Share" button in Orbital HUD
- **Visual Indicator**: OS-level recording indicator + CN2 HUD status
- **Scope**: Primary monitor only (configurable)
- **Auto-Stop**: Disables on "End Call" or mode switch

---

## 6. Action Policy Engine (3-Tier)

Defined in `hermes_agent/security/action_policy.py`

### Tier 1 — Auto Execute (Read-Only)
| Action | Examples |
|--------|----------|
| Screen capture | `capture_screen` (with change gating) |
| UI inspection | `inspect_ui_tree` |
| App listing | `list_running_apps` |
| File read | `read_file` (within allowed paths) |
| Memory query | `search_memory` |

### Tier 2 — Confirm Required (Write/External)
| Action | Confirmation Prompt |
|--------|---------------------|
| Click element | `"Click 'Submit' in 'Login Window'?"` |
| Type text | `"Type into focused element?"` |
| Scroll | `"Scroll down in 'Browser'?"` |
| Launch app | `"Launch 'VS Code'?"` |
| Hotkey | `"Send Ctrl+S?"` |
| Shell command | `"Execute: npm run build?"` |
| Build execute | `"Run build command: cargo build?"` |
| Send message | `"Send SMS to Mom?"` |
| Initiate call | `"Call 'Mom'?"` |

### Tier 3 — PIN/Block (Destructive/Sensitive)
| Action | Protection |
|--------|------------|
| File delete | PIN required |
| Registry edit | PIN required |
| Financial transaction | PIN + explicit confirmation |
| Credential export | PIN + explicit confirmation |
| Bulk delete | PIN + typed confirmation phrase |

### Emergency Override
- **Esc×2** (within 1 second) → Immediate abort of ALL running automation
- Kills: UIA actions, pyautogui input, terminal processes, TTS playback
- Global listener via `pynput` — works even if CN2 window not focused

---

## 7. Credential Management

### Storage
- **API Keys**: OS keyring (Windows Credential Manager, macOS Keychain, Linux Secret Service)
- **OAuth Tokens**: Encrypted in `~/.hermes/tokens.enc` (AES-256-GCM, key from OS keyring)
- **SSH Keys**: Never stored — user manages via `ssh-agent`
- **PIN Hash**: Argon2id hash stored locally, never transmitted

### Access Patterns
| Credential | When Accessed | User Consent |
|------------|---------------|--------------|
| `GEMINI_API_KEY` | Gemini Live mode selected | Mode selection = consent |
| `OPENAI_API_KEY` | OpenAI provider selected | Provider selection = consent |
| GitHub token | GitHub skill invoked | Skill execution = consent |
| SSH key | Terminal SSH command | Command execution = consent |

### Rotation & Revocation
- **Automatic**: OAuth tokens refreshed via CN2 gateway
- **Manual**: `hermes config rotate-keys` CLI command
- **Emergency**: `hermes vault purge` — wipes all local credentials

---

## 8. Mobile Bridge Security (Phase 3)

### Android Architecture
```
Desktop (CN2) ◄── WSS (TLS) ──► Mobile Shell ◄── AccessibilityService ──► Android OS
                              │
                              ▼
                        Ultron Bridge (optional)
```

### Security Controls
- **Transport**: WSS with mutual TLS (certs pinned at build time)
- **Authentication**: Device pairing via QR code + one-time code
- **Authorization**: Per-action confirmation on mobile (Tier 2/3)
- **AccessibilityService**: Only granted permissions user explicitly enables
- **ADB Fallback**: Wi-Fi ADB over TLS, disabled by default

### Mobile Permissions
| Permission | Purpose | User Control |
|------------|---------|--------------|
| Accessibility | UI inspection, tap/type | Settings → Accessibility |
| Contacts | Contact resolution for calls | Contacts app permission |
| Phone | Dial calls | Dialer permission |
| Microphone | Voice commands | Mic permission |
| Screen Capture | Screen share | Media projection permission |

---

## 9. Network Security

### Outbound Connections
| Destination | Protocol | Purpose | User Control |
|-------------|----------|---------|--------------|
| `api.gemini.google.com` | HTTPS/WSS | Gemini Live API | Mode selector |
| `api.openai.com` | HTTPS | OpenAI providers | Provider selector |
| `api.anthropic.com` | HTTPS | Anthropic providers | Provider selector |
| `github.com` | HTTPS | GitHub skills | Skill invocation |
| `api.telegram.org` | HTTPS | Telegram bridge | Platform config |
| `localhost:8765` | WSS | CN2 Gateway (local) | Always allowed |

### Certificate Pinning
- Critical endpoints (Gemini, OpenAI) use pinned certificates
- Pins updated via signed CN2 releases
- Pin verification failure → connection blocked + user alert

### Local Gateway
- Binds to `127.0.0.1:8765` only (no external interface)
- No authentication for localhost (assumes trusted user)
- Mobile bridge uses separate port with mTLS

---

## 10. Data Retention & Deletion

### Automatic Retention
| Data Type | Retention | Cleanup |
|-----------|-----------|---------|
| Voice audio buffers | Session only | Wiped on disconnect |
| Screen frames | 1 hour max | Circular buffer |
| Transcripts | User-configurable (default 30 days) | Manual/auto purge |
| Memory entries | Indefinite | User deletion |
| Build logs | 7 days | Auto-cleanup |
| Error logs | 30 days | Rotating files |

### User Deletion Commands
```bash
# Wipe all local data
hermes vault purge

# Delete specific conversation
hermes memory delete <conversation_id>

# Clear screen capture cache
hermes cache clear screen

# Reset voice models
hermes models reset
```

---

## 11. Compliance & Standards

| Standard | Status | Notes |
|----------|--------|-------|
| **GDPR** | Compliant by design | Right to deletion, data portability, no profiling |
| **CCPA** | Compliant by design | No sale of data, opt-out trivial |
| **SOC 2 Type II** | Target | Local-first architecture aligns |
| **ISO 27001** | Reference | Controls mapped in `docs/security/controls.md` |

---

## 12. Incident Response

### Security Incident Classification
| Severity | Criteria | Response Time |
|----------|----------|---------------|
| **Critical** | Active credential leak, RCE | < 1 hour |
| **High** | Data exposure, privilege escalation | < 4 hours |
| **Medium** | Logic bypass, info disclosure | < 24 hours |
| **Low** | Minor bug, no data impact | Next release |

### User Notification
- **Critical/High**: In-app banner + email (if configured) within 24h
- **Medium/Low**: Release notes + changelog

### Reporting
- **Security Email**: `security@open-verse.dev` (PGP key on website)
- **GitHub Security Advisories**: For coordinated disclosure
- **Bug Bounty**: Via HackerOne (program launching Q1 2027)

---

## 13. Audit & Verification

### Continuous Verification
- **Dependency Scanning**: `pnpm audit` + `uv pip check` on every PR
- **SAST**: Ruff + TypeScript strict mode + custom rules
- **Secrets Detection**: TruffleHog in CI pipeline
- **License Compliance**: `pnpm licenses` + `uv pip licenses`

### User-Verifiable Claims
| Claim | Verification Method |
|-------|---------------------|
| "No telemetry" | Source audit: `grep -r "telemetry\|analytics\|tracking" --exclude-dir=node_modules` |
| "Local-first" | Run offline: disconnect network, verify all features work |
| "No cloud credentials" | `hermes vault list` shows only local entries |
| "Emergency stop works" | Press Esc×2 during automation — verify immediate halt |

---

## 14. Appendix: Configuration Reference

### `~/.hermes/config.yaml` Security Section
```yaml
security:
  # Action policy tier (1=auto, 2=confirm, 3=block)
  action_policy_tier: 2
  
  # Emergency stop
  esc_twice_ms: 1000
  
  # Credential storage
  vault_backend: "keyring"  # keyring | file | memory
  
  # Screen capture
  sensitive_windows: []
  capture_diff_threshold: 5
  
  # Network
  certificate_pinning: true
  allow_insecure_localhost: false
  
  # Data retention
  transcript_retention_days: 30
  screen_cache_max_hours: 1
  auto_purge_build_logs_days: 7
  
  # Mobile bridge
  mobile_bridge_enabled: false
  mobile_pairing_required: true
```

---

**Document Control**
- **Owner**: CN2 Security Team
- **Review Cycle**: Quarterly
- **Next Review**: 2027-03-16
- **Classification**: Public — safe to share with users and auditors