#!/usr/bin/env bash
# Publishes the OPEN-VERSE desktop release assets and the electron-updater
# feeds, and refreshes the feeds of the releases whose clients baked a
# VERSION-PINNED feed URL.
#
# Why the mirror step exists:
#   An installed build asks electron-updater for <channel>.yml under the base
#   URL baked into its app-update.yml. v2.0.2 and later bake the
#   version-independent `releases/latest/download` base, so they always find
#   the newest feed. Builds before that baked their OWN release directory
#   (`.../releases/download/v2.0.1`), so their updater can only ever look
#   inside that directory: if the feed there still advertises v2.0.1, that
#   install is frozen on v2.0.1 forever and reports "You're running the
#   latest version" no matter what the newest release is. Refreshing the feed
#   files inside those release directories with the newest version (the asset
#   URLs inside them are absolute, so the download still lands in the release
#   that owns the bytes) is what unblocks them.
#
# Usage:
#   REPO=cn2-dev/open-verse-releases TAG=v2.0.3 DIST=dist .github/scripts/publish-release.sh
#
# Environment:
#   REPO        target repository (default cn2-dev/open-verse-releases)
#   TAG         release tag to publish, e.g. v2.0.3            (required)
#   DIST        directory holding the built binaries and feeds   (default dist)
#   NOTES       release notes body
#   PINNED_TAGS releases whose feed files are refreshed in place
#               (default: every release that predates the version-independent
#               feed base — see .github/scripts/generate-update-feeds.mjs)
set -euo pipefail

REPO="${REPO:-cn2-dev/open-verse-releases}"
TAG="${TAG:?TAG is required, e.g. v2.0.3}"
DIST="${DIST:-dist}"
# Releases whose clients baked a version-pinned feed URL. Each of them needs
# its own feed files refreshed, because a client pinned to release N can only
# ever read release N's directory.
PINNED_TAGS="${PINNED_TAGS:-v2.0.0 v2.0.1}"

cd "$DIST"

echo "== Publishing $TAG to $REPO from $(pwd) =="

if ! gh release view "$TAG" --repo "$REPO" > /dev/null 2>&1; then
  gh release create "$TAG" --repo "$REPO" --target main \
    --title "OPEN-VERSE $TAG" \
    --notes "${NOTES:-OPEN-VERSE $TAG}" \
    || echo "::warning::Release $TAG already exists (created by a parallel run)"
fi

shopt -s nullglob
# The feed files are uploaded LAST and with --clobber: electron-builder's own
# --publish step writes latest.yml with RELATIVE asset URLs, and the absolute
# URLs in the generated feeds are what let an installed client download from
# the release that owns the bytes.
for f in *.exe *.dmg *.zip *.AppImage *.apk SHA256SUMS.txt latest.json; do
  [ -f "$f" ] || continue
  echo "Uploading $f"
  gh release upload "$TAG" "$f" --clobber --repo "$REPO"
done
for f in stable.yml stable-mac.yml stable-linux.yml latest.yml latest-mac.yml latest-linux.yml; do
  [ -f "$f" ] || continue
  echo "Uploading $f"
  gh release upload "$TAG" "$f" --clobber --repo "$REPO"
done

# Refresh the feeds of the releases whose clients are pinned to their own
# release directory, so those installs can see $TAG.
for pinned in $PINNED_TAGS; do
  if ! gh release view "$pinned" --repo "$REPO" > /dev/null 2>&1; then
    echo "::warning::Pinned release $pinned does not exist - skipping"
    continue
  fi
  for f in stable.yml stable-mac.yml stable-linux.yml latest.yml latest-mac.yml latest-linux.yml; do
    [ -f "$f" ] || continue
    echo "Refreshing $pinned/$f"
    gh release upload "$pinned" "$f" --clobber --repo "$REPO"
  done
done

echo "== Published $TAG =="
gh release view "$TAG" --repo "$REPO" --json assets --jq '.assets[] | "\(.name) \(.size)"'
