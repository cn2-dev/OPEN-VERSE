#!/usr/bin/env python3
# OPEN-VERSE Mobile Local Agent - embedded Python runtime
# Runs entirely on-device (Android ARM64). Separate from hermes-agent/ desktop code.
#
# Communicates with React Native over a Unix domain socket (Android) using JSON-RPC.
# Uses llama.cpp via ctypes for local GGUF model inference.

import ctypes
import json
import os
import socket
import sys
import threading
from pathlib import Path

# --- Paths ---
# On Android, this script lives in the app's private files dir after extraction.
HERMES_MOBILE_HOME = Path(os.environ.get("OPENVERSE_HOME", os.path.expanduser("~/.openverse-mobile")))
MODEL_DIR = HERMES_MOBILE_HOME / "models"
SOCKET_PATH = HERMES_MOBILE_HOME / "openverse-agent.sock"

# --- llama.cpp via ctypes ---
_libllama = None
_llama_ctx = None
_llama_model = None
_lock = threading.Lock()


def load_llama_library(lib_path: str) -> bool:
    """Load libllama-mobile.so via ctypes."""
    global _libllama
    try:
        _libllama = ctypes.CDLL(lib_path)
        # Define signatures for the functions we call from llama-mobile.cpp
        _libllama.openverse_llama_init.argtypes = [
            ctypes.c_char_p, ctypes.c_int, ctypes.c_int
        ]
        _libllama.openverse_llama_init.restype = ctypes.c_int

        _libllama.openverse_llama_complete.argtypes = [
            ctypes.c_char_p, ctypes.c_char_p, ctypes.c_int, ctypes.c_int
        ]
        _libllama.openverse_llama_complete.restype = ctypes.c_int

        _libllama.openverse_llama_is_ready.argtypes = []
        _libllama.openverse_llama_is_ready.restype = ctypes.c_int

        _libllama.openverse_llama_free.argtypes = []
        _libllama.openverse_llama_free.restype = None

        return True
    except OSError as e:
        print(f"[openverse-agent] failed to load libllama: {e}", file=sys.stderr)
        return False


def init_model(model_path: str, n_threads: int = 4, n_ctx: int = 2048) -> bool:
    """Initialize llama.cpp with a GGUF model."""
    global _llama_ctx, _llama_model
    if not _libllama:
        return False
    with _lock:
        rc = _libllama.openverse_llama_init(
            model_path.encode("utf-8"), ctypes.c_int(n_threads), ctypes.c_int(n_ctx)
        )
        return rc == 0


def complete(prompt: str, max_tokens: int = 256) -> str:
    """Run a completion through the local model."""
    global _libllama
    if not _libllama:
        return "Error: llama.cpp not loaded"
    with _lock:
        out_buf = ctypes.create_string_buffer(8192)
        rc = _libllama.openverse_llama_complete(
            prompt.encode("utf-8"),
            out_buf,
            ctypes.c_int(len(out_buf)),
            ctypes.c_int(max_tokens),
        )
        if rc < 0:
            return f"Error: completion failed (rc={rc})"
        return out_buf.value.decode("utf-8", errors="replace")


def is_ready() -> bool:
    if not _libllama:
        return False
    with _lock:
        return _libllama.openverse_llama_is_ready() == 1


def free_model():
    global _libllama
    if _libllama:
        with _lock:
            _libllama.openverse_llama_free()


# --- JSON-RPC over Unix socket ---

def handle_client(conn: socket.socket):
    """Handle one JSON-RPC client connection."""
    buf = b""
    try:
        while True:
            chunk = conn.recv(4096)
            if not chunk:
                break
            buf += chunk
            # Process complete JSON lines
            while b"\n" in buf:
                line, buf = buf.split(b"\n", 1)
                line = line.strip()
                if not line:
                    continue
                try:
                    req = json.loads(line.decode("utf-8"))
                    method = req.get("method")
                    params = req.get("params", {})
                    rid = req.get("id")

                    if method == "init":
                        ok = init_model(
                            params.get("model_path", str(MODEL_DIR / "default.gguf")),
                            params.get("n_threads", 4),
                            params.get("n_ctx", 2048),
                        )
                        resp = {"jsonrpc": "2.0", "id": rid, "result": {"ok": ok}}
                    elif method == "complete":
                        text = complete(params.get("prompt", ""), params.get("max_tokens", 256))
                        resp = {"jsonrpc": "2.0", "id": rid, "result": {"text": text}}
                    elif method == "status":
                        resp = {
                            "jsonrpc": "2.0",
                            "id": rid,
                            "result": {
                                "ready": is_ready(),
                                "model_loaded": _llama_model is not None,
                            },
                        }
                    elif method == "shutdown":
                        free_model()
                        resp = {"jsonrpc": "2.0", "id": rid, "result": {"ok": True}}
                        conn.sendall((json.dumps(resp) + "\n").encode("utf-8"))
                        break
                    else:
                        resp = {
                            "jsonrpc": "2.0",
                            "id": rid,
                            "error": {"code": -32601, "message": f"method not found: {method}"},
                        }

                    conn.sendall((json.dumps(resp) + "\n").encode("utf-8"))
                except json.JSONDecodeError:
                    resp = {
                        "jsonrpc": "2.0",
                        "id": None,
                        "error": {"code": -32700, "message": "parse error"},
                    }
                    conn.sendall((json.dumps(resp) + "\n").encode("utf-8"))
    except (ConnectionResetError, BrokenPipeError, OSError):
        pass
    finally:
        conn.close()


def run_socket_server():
    """Main loop: listen on Unix socket for RN connections."""
    if SOCKET_PATH.exists():
        SOCKET_PATH.unlink()

    server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    server.bind(str(SOCKET_PATH))
    server.listen(4)
    server.settimeout(1.0)

    print(f"[openverse-agent] listening on {SOCKET_PATH}", file=sys.stderr)

    try:
        while True:
            try:
                conn, _ = server.accept()
            except socket.timeout:
                continue
            threading.Thread(target=handle_client, args=(conn,), daemon=True).start()
    except KeyboardInterrupt:
        pass
    finally:
        server.close()
        if SOCKET_PATH.exists():
            SOCKET_PATH.unlink()


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="OPEN-VERSE Mobile Local Agent")
    parser.add_argument("--model", default=str(MODEL_DIR / "default.gguf"))
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--ctx", type=int, default=2048)
    parser.add_argument("--lib", default=str(HERMES_MOBILE_HOME / "libllama-mobile.so"))
    args = parser.parse_args()

    if not load_llama_library(args.lib):
        sys.exit(1)
    if not init_model(args.model, args.threads, args.ctx):
        sys.exit(1)

    run_socket_server()
