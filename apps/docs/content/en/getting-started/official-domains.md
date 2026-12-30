---
title: Official Domains & Phishing Safety
description: How to verify you are using genuine Hermes Agent resources from OPEN-VERSE, and how to spot impersonation scams.
---

# Official Domains & Phishing Safety

Hermes Agent's popularity has attracted impersonation campaigns: fake "Hermes" websites, GitHub accounts that mass-mention contributors with shortlinks, and cold emails offering "credits" on lookalike products. This page lists the official OPEN-VERSE sources so you can check anything that claims to be Hermes Agent.

## Official sources

OPEN-VERSE operates `open-verse.go-live.me` and the `cn2-dev` GitHub organization. The ones Hermes Agent uses:

| Address | What it is |
|---|---|
| [open-verse.go-live.me](https://open-verse.go-live.me/) | The OPEN-VERSE website: documentation, Desktop and mobile downloads, and the `install.sh` / `install.ps1` installers |
| `open-verse.go-live.me/install.sh` | Linux / macOS / WSL2 installer |
| `open-verse.go-live.me/install.ps1` | Windows installer |
| [github.com/cn2-dev/OPEN-VERSE](https://github.com/cn2-dev/OPEN-VERSE) | Source code, docs, and the Nix flake. Raw files are served from `raw.githubusercontent.com/cn2-dev/OPEN-VERSE/...` |
| [github.com/cn2-dev/open-verse-releases](https://github.com/cn2-dev/open-verse-releases) | Published Desktop and mobile release downloads |

Outside `open-verse.go-live.me`:

- **GitHub:** the [cn2-dev organization](https://github.com/cn2-dev), the [OPEN-VERSE repository](https://github.com/cn2-dev/OPEN-VERSE), and the [open-verse-releases repository](https://github.com/cn2-dev/open-verse-releases).
- **X (Twitter):** [@mr_cn2](https://x.com/mr_cn2)
- **Discord:** [discord.gg/geYcQVxCp](https://discord.gg/geYcQVxCp)
- **YouTube:** [@mr.cn2](https://www.youtube.com/@mr.cn2)

## Installing from an official source

The script installers are served from `open-verse.go-live.me`:

```bash
# Linux / macOS / WSL2
curl -fsSL https://open-verse.go-live.me/install.sh | bash
```

```powershell
# Windows (native)
iex (irm https://open-verse.go-live.me/install.ps1)
```

Desktop and mobile packages download from the [OPEN-VERSE website](https://open-verse.go-live.me/download.html).

If an installer, download, image, or "portal" is hosted anywhere other than the sources listed on this page, treat it as untrusted.

## Not official

- **Any domain that is not `open-verse.go-live.me`** (apart from the accounts listed above), even when it contains "hermes" or "hermes-agent" (`.icu`, `.org`, `.ai` and other variants), copies the branding, or says it "points to official docs". Only the exact host `open-verse.go-live.me` is official; variations of it, such as an added hyphen or a different ending, are not.
- **Cryptocurrency tokens.** There is **no Hermes Agent or OPEN-VERSE token**. Any account or site promoting one is a scam.
- **GitHub accounts that mass-mention users** in discussions or issues with "community notice" posts and URL-shortener links (`goo.su`, `bit.ly`, etc.). Genuine project announcements never arrive as mass @-mentions with shortlinks.
- **Unsolicited emails** offering credits, hosted "multiplayer Hermes" products, or partnership deals that name-drop the project to build trust.

## If you receive a suspicious message

1. **Don't click** shortened or off-domain links; don't enter credentials or connect wallets.
2. **Report the account** to GitHub (`Report abuse` on the profile) or the relevant platform.
3. **Check the host name** against the rule above: if it is not `open-verse.go-live.me` and not one of the accounts listed here, it isn't ours.
4. Optionally flag it in the [OPEN-VERSE Discord](https://discord.gg/geYcQVxCp) or an issue so others see it, but note that impersonation campaigns are external abuse: they're handled by platform reports, not code changes.

Hermes Agent is MIT-licensed and free to self-host. Nobody legitimate will ever ask you to pay for the open-source agent itself, claim "your account has credits waiting", or DM you an alternate download link.
