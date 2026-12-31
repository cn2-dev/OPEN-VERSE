#!/usr/bin/env python3
# OPEN-VERSE Mobile - Model download manager
# Downloads GGUF models on first launch after Google sign-in.
# Not committed to git: models live in the app's private external files dir.

import hashlib
import json
import os
import sys
import urllib.request
from pathlib import Path

# Default model catalog (can be overridden by server config)
MODEL_CATALOG = {
    "llama-3.2-3b-instruct.Q4_K_M.gguf": {
        "url": "https://open-verse.go-live.me/models/llama-3.2-3b-instruct.Q4_K_M.gguf",
        "sha256": "placeholder",
        "size_mb": 1900,
    },
    "llama-3.2-1b-instruct.Q4_K_M.gguf": {
        "url": "https://open-verse.go-live.me/models/llama-3.2-1b-instruct.Q4_K_M.gguf",
        "sha256": "placeholder",
        "size_mb": 700,
    },
}

MODEL_DIR = Path(os.environ.get("OPENVERSE_MODEL_DIR", Path.home() / ".openverse-mobile" / "models"))


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def download_model(model_name: str, progress_cb=None) -> str:
    """Download a GGUF model to MODEL_DIR. Returns local path."""
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    entry = MODEL_CATALOG.get(model_name)
    if not entry:
        raise ValueError(f"unknown model: {model_name}")

    url = entry["url"]
    dest = MODEL_DIR / model_name

    # Skip if already present and hash matches
    if dest.exists():
        expected = entry.get("sha256", "")
        if expected and sha256_file(dest) == expected:
            return str(dest)

    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(url) as r, tmp.open("wb") as f:
        total = int(r.headers.get("Content-Length", 0))
        read = 0
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            f.write(chunk)
            read += len(chunk)
            if progress_cb and total:
                progress_cb(read / total * 100)

    tmp.replace(dest)
    return str(dest)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("model", nargs="?", default="llama-3.2-3b-instruct.Q4_K_M.gguf")
    parser.add_argument("--progress", action="store_true")
    args = parser.parse_args()

    def cb(pct):
        print(f"downloading {args.model}: {pct:.1f}%")

    path = download_model(args.model, cb if args.progress else None)
    print(f"model ready: {path}")
