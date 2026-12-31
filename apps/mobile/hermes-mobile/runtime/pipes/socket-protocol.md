# OPEN-VERSE Mobile - Socket Protocol (React Native <-> Embedded Python)

## Transport
- **Android:** Unix domain socket at `<app_files_dir>/openverse-agent.sock`
- **Message format:** One JSON-RPC 2.0 object per line, newline-delimited

## Methods

| Method | Params | Result | Description |
|--------|--------|--------|-------------|
| `init` | `{model_path, n_threads, n_ctx}` | `{ok: bool}` | Load GGUF model into llama.cpp |
| `complete` | `{prompt, max_tokens}` | `{text: string}` | Run local inference |
| `status` | none | `{ready: bool, model_loaded: bool}` | Check agent state |
| `shutdown` | none | `{ok: bool}` | Free model, close socket |

## Example flow (React Native -> Python)

```json
// RN sends:
{"jsonrpc":"2.0","id":1,"method":"init","params":{"model_path":"/data/user/0/dev.cn2.openverse/files/openverse/models/llama-3.2-3b.Q4_K_M.gguf","n_threads":4,"n_ctx":2048}}

// Python replies:
{"jsonrpc":"2.0","id":1,"result":{"ok":true}}

// RN sends:
{"jsonrpc":"2.0","id":2,"method":"complete","params":{"prompt":"What is OPEN-VERSE?","max_tokens":128}}

// Python replies:
{"jsonrpc":"2.0","id":2,"result":{"text":"OPEN-VERSE is your personal AI universe..."}}
```

## Lifecycle
1. Google sign-in completes on mobile
2. `HermesAgentBridge.startLocalAgent()` is called
3. Bridge spawns `openverse_agent.py` as a subprocess with the embedded CPython
4. Python binds the Unix socket and waits for connections
5. RN connects to the socket, calls `init` then `complete`
6. On sign-out or app background, `shutdown` is called and the subprocess exits

## Separation guarantee
This protocol implementation lives only in `mobile-shell/hermes-mobile/`. The desktop `hermes-agent/` tree has no knowledge of it and does not import it.
