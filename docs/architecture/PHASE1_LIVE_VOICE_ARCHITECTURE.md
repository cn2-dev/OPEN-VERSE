# Phase 1: CN2 Real-Time Live Voice Architecture

**Status**: Implementation Started  
**Target**: Week 13.2–13.3  
**Branch**: `feat/phase1-live-voice`

---

## 1. Overview

Build a **true phone-call duplex voice experience** inside OPEN-VERSE Desktop with:
- **Primary**: Gemini Live API (`google-genai` bidirectional WebSocket) — ultra-low latency (~300ms)
- **Fallback**: 100% offline RTX 3050 stack — Silero VAD + faster-whisper CUDA + Ollama + sentence-streamed Kokoro/Piper TTS
- **Orbital HUD**: CN2 Infinity `#060a14` overlay with live waveform, Mute/End Call/Screen Share toggles
- **Barge-in**: <150ms interruption (user speech cuts TTS instantly)
- **WebRTC AEC**: Echo cancellation + noise suppression + auto-gain in Electron capture pipeline

---

## 2. Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         CN2 LIVE VOICE STACK                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐               │
│  │   Electron   │     │  CN2 Gateway │     │  Model Layer │               │
│  │  (Renderer)  │◄───►│  (Python)    │◄───►│              │               │
│  └──────┬───────┘     └──────┬───────┘     └──────┬───────┘               │
│         │                    │                    │                        │
│         ▼                    ▼                    ▼                        │
│  ┌──────────────────────────────────────────────────────────────┐         │
│  │                  UNIFIED MESSAGE BUS (WebSocket)             │         │
│  │  Events: audio_chunk | transcript_partial | transcript_final │         │
│  │          tts_chunk | barge_in | tool_call | tool_result      │         │
│  └──────────────────────────────────────────────────────────────┘         │
│         │                    │                    │                        │
│         ▼                    ▼                    ▼                        │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐               │
│  │  Audio       │     │  STT Engine  │     │  TTS Engine  │               │
│  │  Capture     │     │              │     │              │               │
│  │  (WebRTC     │     │  • Gemini    │     │  • Gemini    │               │
│  │   AEC +      │     │    Live      │     │    Live      │               │
│  │   VAD)       │     │  • Silero    │     │  • Kokoro    │               │
│  │              │     │    VAD +     │     │    (ONNX)    │               │
│  │  • getUser   │     │  • faster-   │     │  • Piper     │               │
│  │   Media      │     │    whisper   │     │  • edge-tts  │               │
│  │  • Audio     │     │    (CUDA)    │     │              │               │
│  │   Worklet    │     │              │     │              │               │
│  └──────────────┘     └──────────────┘     └──────────────┘               │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Component Specifications

### 3.1 Electron Audio Capture Pipeline (`apps/desktop/src/audio/`)

```typescript
// AudioCaptureManager.ts
interface AudioCaptureConfig {
  sampleRate: 16000;           // Gemini Live / Whisper native
  channels: 1;                 // Mono
  echoCancellation: true;      // WebRTC AEC
  noiseSuppression: true;      // WebRTC NS
  autoGainControl: true;       // WebRTC AGC
  frameSize: 480;              // 30ms @ 16kHz (Gemini Live expects 30ms frames)
  vadThreshold: 0.5;           // Silero VAD probability threshold
}

class AudioCaptureManager {
  private stream: MediaStream;
  private audioContext: AudioContext;
  private workletNode: AudioWorkletNode;
  private vadProcessor: SileroVADProcessor;
  private isCapturing: boolean = false;
  private onAudioChunk: (pcm16: Int16Array, vadProb: number) => void;
  private onVadStateChange: (isSpeaking: boolean) => void;
}
```

**Key Implementation Details:**
- Use `AudioWorklet` for real-time processing (off main thread)
- Load Silero VAD ONNX model via `onnxruntime-web` in worklet
- Output 30ms PCM16 frames (480 samples @ 16kHz) — matches Gemini Live frame size
- VAD runs on every frame; emit `vad_prob` with each chunk
- Echo cancellation handled by `getUserMedia` constraints + WebRTC AEC in worklet

### 3.2 CN2 Gateway Live Voice Service (`hermes-agent/cn2_live_voice/`)

```
hermes-agent/
├── cn2_live_voice/
│   ├── __init__.py
│   ├── gateway.py              # WebSocket server for desktop↔gateway audio
│   ├── session.py              # LiveVoiceSession orchestration
│   ├── stt/
│   │   ├── __init__.py
│   │   ├── gemini_live.py      # Gemini Live streaming STT
│   │   ├── silero_vad.py       # Silero VAD (ONNX Runtime)
│   │   ├── faster_whisper.py   # faster-whisper CUDA fallback
│   │   └── base.py             # STTProvider ABC
│   ├── tts/
│   │   ├── __init__.py
│   │   ├── gemini_live.py      # Gemini Live streaming TTS
│   │   ├── kokoro.py           # Kokoro ONNX streaming
│   │   ├── piper.py            # Piper streaming
│   │   ├── edge_tts.py         # edge-tts (existing)
│   │   └── base.py             # TTSProvider ABC
│   ├── vad/
│   │   ├── __init__.py
│   │   ├── silero_onnx.py      # Silero VAD via ONNX Runtime
│   │   └── webrtc_vad.py       # WebRTC VAD fallback
│   ├── barge_in/
│   │   ├── __init__.py
│   │   ├── detector.py         # Rolling buffer + VAD barge-in
│   │   └── buffer.py           # Circular audio buffer (pre-roll)
│   ├── orbital_hud/
│   │   ├── __init__.py
│   │   ├── bridge.ts           # Electron↔Python HUD events
│   │   └── events.py           # HUD event definitions
│   └── config.py               # CN2LiveVoiceConfig
```

### 3.3 Gemini Live Integration (`cn2_live_voice/stt/gemini_live.py`)

```python
# Uses google-genai library (bidirectional WebSocket)
from google import genai
from google.genai import types

class GeminiLiveSTT:
    def __init__(self, api_key: str, model: str = "gemini-4-live"):
        self.client = genai.Client(api_key=api_key)
        self.model = model
        self.session = None
        self._audio_queue = asyncio.Queue()
        self._transcript_callbacks = []
    
    async def connect(self):
        config = types.LiveConnectConfig(
            response_modalities=["AUDIO"],
            input_audio_transcription={},
            output_audio_transcription={},
        )
        self.session = await self.client.aio.live.connect(
            model=self.model, config=config
        )
        # Start receive loop
        asyncio.create_task(self._receive_loop())
    
    async def send_audio(self, pcm16: bytes):
        """Send 30ms PCM16 frames to Gemini Live."""
        await self.session.send(input_audio=pcm16)
    
    async def _receive_loop(self):
        async for response in self.session.receive():
            if response.server_content?.input_transcription:
                for cb in self._transcript_callbacks:
                    cb(response.server_content.input_transcription.text, is_final=False)
            if response.server_content?.output_transcription:
                for cb in self._transcript_callbacks:
                    cb(response.server_content.output_transcription.text, is_final=True)
            if response.audio:
                # Stream TTS audio to playback
                await self._play_audio(response.audio)
```

### 3.4 Offline STT Fallback (`cn2_live_voice/stt/faster_whisper.py`)

```python
# Extends existing speech.transcription.local infrastructure
class FasterWhisperSTT:
    def __init__(self, model_size: str = "base", device: str = "cuda"):
        self.model = _load_local_whisper_model(model_size, device=device)
        self.vad = SileroVAD()  # Reuse Silero for VAD
        self._streaming_session = None
    
    async def start_streaming(self, on_partial: Callable[[str], None]):
        self._streaming_session = open_streaming_session(on_partial=on_partial)
    
    async def push_audio(self, pcm16: bytes):
        self._streaming_session.push_audio(pcm16)
    
    async def stop_streaming(self) -> str:
        result = self._streaming_session.finalize()
        return result.get("transcript", "")
```

### 3.5 Barge-In System (`cn2_live_voice/barge_in/`)

```python
# detector.py
class BargeInDetector:
    """
    Rolling buffer (1.2s pre-roll) + VAD monitoring during TTS playback.
    When user speech detected (VAD > threshold for 300ms sustained):
    1. Stop TTS playback immediately (<150ms)
    2. Return buffered audio (pre-roll + live) as new utterance
    3. Trigger STT on interruption audio
    """
    def __init__(
        self,
        pre_roll_ms: int = 1200,
        vad_threshold: float = 0.5,
        sustained_ms: int = 300,
        sample_rate: int = 16000
    ):
        self.buffer = CircularBuffer(pre_roll_ms, sample_rate)
        self.vad = SileroVAD()
        self.threshold = vad_threshold
        self.sustained_frames = sustained_ms // 30  # 30ms frames
        self._speech_frames = 0
        self._triggered = False
    
    def process_frame(self, pcm16: np.ndarray) -> Optional[bytes]:
        """Returns interrupted utterance audio if barge-in detected."""
        self.buffer.write(pcm16)
        prob = self.vad.predict(pcm16)
        
        if prob > self.threshold:
            self._speech_frames += 1
            if self._speech_frames >= self.sustained_frames and not self._triggered:
                self._triggered = True
                return self.buffer.read_all()  # Pre-roll + live
        else:
            self._speech_frames = 0
        return None
```

### 3.6 Orbital HUD (`apps/desktop/src/components/OrbitalHUD/`)

```
OrbitalHUD/
├── OrbitalHUD.tsx              # Main overlay component
├── WaveformVisualizer.tsx      # Real-time audio waveform (Canvas/WebGL)
├── CallControls.tsx            # Mute / End Call / Screen Share
├── ConnectionStatus.tsx        # Live / Connecting / Offline / Error
├── TranscriptDisplay.tsx       # Rolling partial/final transcripts
├── useOrbitalHUD.ts            # Hook for HUD state + Electron bridge
├── styles.css                  # CN2 Infinity theme (#060a14, cyan accent)
└── index.ts                    # Exports
```

**Visual Spec:**
- Background: `#060a14` (CN2 Infinity dark)
- Accent: `#00ffff` (cyan) for active, `#ff6b6b` for mute/end
- Border: `1px solid #00ffff33` with subtle glow
- Border-radius: `16px` (squircle)
- Always-on-top, frameless, click-through when not hovering
- Position: Bottom-center, 24px from bottom
- Size: 480×120px collapsed, 480×320px expanded (transcript)

**Controls:**
| Control | Action | Shortcut |
|---------|--------|----------|
| Mute | Toggle microphone capture | `M` |
| End Call | Disconnect live session | `Esc` ×2 |
| Screen Share | Toggle desktop capture + stream to model | `S` |
| Expand | Show full transcript history | Click waveform |

### 3.7 WebSocket Message Protocol

```typescript
// Shared types (Python ↔ TypeScript)
interface LiveVoiceMessage {
  type: 'audio_chunk' | 'transcript_partial' | 'transcript_final' 
       | 'tts_start' | 'tts_chunk' | 'tts_end'
       | 'barge_in' | 'tool_call' | 'tool_result'
       | 'hud_toggle' | 'screen_share_frame' | 'error';
  payload: any;
  session_id: string;
  timestamp: number;  // Unix ms
}

// Audio chunk (PCM16 base64)
interface AudioChunkPayload {
  audio_base64: string;      // 30ms @ 16kHz mono PCM16
  vad_prob: number;          // 0.0–1.0
  is_user_speaking: boolean; // VAD state
}

// Transcript
interface TranscriptPayload {
  text: string;
  is_final: boolean;
  language: string;
}

// Tool call (async, non-blocking)
interface ToolCallPayload {
  tool_id: string;
  name: string;
  arguments: Record<string, any>;
}
```

---

## 4. Configuration

### 4.1 User Settings (`~/.hermes/config.yaml`)

```yaml
cn2_live_voice:
  # Primary mode
  primary_mode: "gemini_live"  # or "offline"
  
  # Gemini Live
  gemini_live:
    api_key_env: "GEMINI_API_KEY"
    model: "gemini-4-live"
    voice: "Aoede"  # Gemini Live voice options
    
  # Offline fallback
  offline:
    stt:
      model: "base"           # faster-whisper size
      device: "cuda"          # cuda/cpu
      compute_type: "float16"
      vad_threshold: 0.5
    llm:
      provider: "ollama"
      model: "qwen3:8b"       # or user's preferred
      base_url: "http://127.0.0.1:11434"
    tts:
      primary: "kokoro"       # kokoro/piper/edge
      kokoro:
        model_path: "~/.hermes/models/kokoro-v1.0.onnx"
        voices_path: "~/.hermes/models/voices-v1.0.bin"
        voice: "af_heart"
      piper:
        model_path: "~/.hermes/models/piper/en_US-lessac-medium.onnx"
  
  # Audio capture
  audio:
    sample_rate: 16000
    frame_ms: 30
    echo_cancellation: true
    noise_suppression: true
    auto_gain_control: true
  
  # Barge-in
  barge_in:
    enabled: true
    pre_roll_ms: 1200
    vad_threshold: 0.5
    sustained_ms: 300
  
  # Orbital HUD
  orbital_hud:
    enabled: true
    position: "bottom-center"
    auto_hide_ms: 3000
    theme: "cn2_infinity"  # #060a14 + cyan
```

---

## 5. Implementation Sequence

### Week 13.2 (Days 1–3): Core Audio Pipeline
- [ ] Day 1: Electron `AudioCaptureManager` with WebRTC AEC + Silero VAD worklet
- [ ] Day 2: Python WebSocket gateway (`cn2_live_voice/gateway.py`) + message protocol
- [ ] Day 3: End-to-end audio round-trip (capture → gateway → playback)

### Week 13.2 (Days 4–6): Gemini Live Integration
- [ ] Day 4: `GeminiLiveSTT` + `GeminiLiveTTS` with `google-genai`
- [ ] Day 5: Streaming transcript handling (partial + final)
- [ ] Day 6: Tool calling during live session (async, non-blocking)

### Week 13.3 (Days 1–3): Offline Fallback Stack
- [ ] Day 1: Silero VAD ONNX + faster-whisper CUDA streaming
- [ ] Day 2: Kokoro ONNX streaming TTS (sentence-level)
- [ ] Day 3: Auto-failover logic (Gemini Live → Offline on error/quota)

### Week 13.3 (Days 4–6): Barge-In + Orbital HUD
- [ ] Day 4: Barge-in detector with circular pre-roll buffer
- [ ] Day 5: Orbital HUD React components + Electron bridge
- [ ] Day 6: Integration testing + latency measurement

---

## 6. Latency Budget (Target: <500ms end-to-end)

| Stage | Target | Notes |
|-------|--------|-------|
| Audio capture (mic → worklet) | 10ms | 30ms frame + processing |
| Network (desktop ↔ gateway) | 5ms | Localhost WebSocket |
| STT (Gemini Live) | 150ms | Server-side |
| LLM processing | 200ms | Streaming response |
| TTS (Gemini Live) | 100ms | Streaming audio |
| Playback (gateway → speaker) | 20ms | Buffer + output |
| **Total (Gemini Live)** | **~485ms** | Meets <500ms target |
| **Total (Offline)** | **~800ms** | Local inference overhead |

---

## 7. Testing Strategy

| Test | Method | Success Criteria |
|------|--------|------------------|
| Audio capture quality | Synthetic speech + reference | SNR > 20dB, no echo |
| VAD accuracy | Labeled speech/silence dataset | F1 > 0.95 |
| Barge-in latency | Instrumented playback + mic | <150ms TTS stop |
| End-to-end latency | Timestamped audio loopback | <500ms (Gemini), <800ms (offline) |
| Failover | Kill Gemini API key mid-session | Seamless switch to offline <2s |
| HUD responsiveness | React profiler | 60fps waveform, <16ms frame |

---

## 8. Security & Privacy

- **Audio never leaves machine in offline mode** — all processing local
- **Gemini Live**: Only audio + screen (if shared) sent to Google; API key in `.env`/settings
- **No persistent audio storage** — circular buffers only, wiped on session end
- **Microphone permission**: Explicit user grant via Electron `session.setPermissionRequestHandler`
- **Screen share**: Explicit toggle in HUD; indicator in OS recording permission

---

## 9. Dependencies

### Python (add to `pyproject.toml`)
```toml
[project.optional-dependencies]
cn2-live-voice = [
    "google-genai>=0.8.0",           # Gemini Live API
    "onnxruntime-gpu>=1.18.0",       # Silero VAD / Kokoro
    "silero-vad>=5.0.0",             # VAD model wrapper
    "kokoro-onnx>=0.3.0",            # Kokoro TTS
    "piper-tts>=1.2.0",              # Piper TTS
    "websockets>=12.0",              # WebSocket server
    "numpy>=1.26.0",
    "sounddevice>=0.4.6",            # Audio playback
]
```

### Node.js (add to `apps/desktop/package.json`)
```json
{
  "dependencies": {
    "onnxruntime-web": "^1.18.0",
    "@mediapipe/tasks-vision": "^0.10.0",
    "web-audio-api": "^0.2.2"
  },
  "devDependencies": {
    "@types/web-audio-api": "^0.0.1"
  }
}
```

---

## 10. Migration Notes

- **Existing `speech/voice/mode.py`**: Keep for push-to-talk CLI; new live voice is separate subsystem
- **Existing `speech/synthesis/` providers**: Reuse `edge-tts`, `openai_tts`, etc. via new `TTSProvider` ABC
- **Existing `speech/transcription/`**: Reuse `faster_whisper` infrastructure via new `STTProvider` ABC
- **Gateway**: New `cn2_live_voice` WebSocket endpoint alongside existing JSON-RPC gateway
- **Desktop**: New `OrbitalHUD` component; does not replace existing chat UI

---

## 11. Open Questions

1. **Gemini Live voice selection**: Which voices available in `gemini-4-live`? Need to verify API.
2. **Kokoro model distribution**: Bundle `.onnx` + `.bin` in installer or download on first use?
3. **Screen share encoding**: VP8/VP9/H.264 via WebRTC `RTCPeerConnection` or simpler MJPEG over WebSocket?
4. **Mobile HUD**: Phase 3 — replicate Orbital HUD in `mobile-shell` via React Native overlay?
5. **Wake word in live mode**: Disable `hey_hermes` when live session active? Or dual-mode?

---

*Document version: 1.0*  
*Last updated: 2026-12-16*  
*Author: CN2*