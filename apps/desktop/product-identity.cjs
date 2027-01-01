// The desktop product identity — THE single source for every name-shaped
// value a variant owns. HERMES_DESKTOP_VARIANT=light builds "OPEN-VERSE
// Light", the remote-only client; everything else is full "OPEN-VERSE".
//
// Consumed at build time by electron-builder.config.cjs (packaging
// identity). electron/product-identity.ts is the typed runtime accessor.
// @ts-check
/// <reference types="node" />
'use strict'

// OPEN-VERSE's own reverse-DNS namespace and kebab family. Upstream Hermes
// Agent's `com.nousresearch.*` ids are never reused: sharing an appId or a
// protocol scheme collides on the Windows uninstall registry key, the
// notification AUMID, macOS LaunchServices and the Linux .desktop file, so
// both products could not sit side by side on one machine.
const APP_ID_BASE = 'dev.cn2.openverse'
const KEBAB_BASE = 'openverse'

const variants = {
  // Pascal names stay alphanumeric: the channel-build validator (and MSIX)
  // reject anything else, so the display's hyphen never leaks into them.
  '': { display: 'OPEN-VERSE', kebab: 'openverse', pascal: 'OpenVerse' },
  light: {
    display: 'OPEN-VERSE Light',
    kebab: 'openverse-light',
    pascal: 'OpenVerseLight'
  },
  bundled: {
    display: 'OPEN-VERSE',
    kebab: 'openverse-bundled',
    pascal: 'OpenVerseBundled'
  }
}

const variant = process.env.HERMES_DESKTOP_VARIANT || ''
if (!['', 'light', 'bundled', 'store'].includes(variant)) {
  throw new Error(`Unknown HERMES_DESKTOP_VARIANT ${variant}. expected one of (empty), light, bundled, store`)
}

// 'store' is a Store-submission packaging identity layered on the bundled
// variant: same Electron app (displayName/appId/appNamePascal -> shared
// userData + single-instance lock with the out-of-store install), different
// MSIX package identity. The Store re-signs on submission.
const store = variant === 'store'
const light = variant === 'light'
const name = variants[store ? 'bundled' : (variant || '')]

// The electron-updater feed channel this build PUBLISHES to. A canary
// tag (canary.YYYYMMDDTHHMMSSZ-vX.Y.Z) writes canary.yml / light-canary.yml;
// stable tags write latest.yml / light.yml. Keyed on the payload tag so
// the one release workflow serves both channels — a canary build can
// never overwrite the stable feed file, and vice versa.
const canary = /^canary\.20\d{6}T\d{6}Z-v\d+\.\d+\.\d+$/.test(process.env.HERMES_PAYLOAD_TAG || '')

// Nonstable installs own their package family and local desktop state. The
// seven-character commit suffix also names the CLI and fits MSIX's name cap.
const buildCommitEnv = process.env.HERMES_BUILD_COMMIT || ''
const buildCommit = /^[a-f0-9]{40}$/.test(buildCommitEnv) ? buildCommitEnv.slice(0, 7) : null
// A commit build's claim tag (commit.YYYYMMDDTHHMMSSZ-vX.Y.Z) names a commit build: it must carry the
// commit identity, never fall through to the stable identity and its `latest` feed.
if (/^commit\./.test(process.env.HERMES_PAYLOAD_TAG || '') && !buildCommit) {
  throw new Error('A commit build tag requires HERMES_BUILD_COMMIT (the commit identity)')
}
const displayName = buildCommit
  ? `${name.display} ${buildCommit}`
  : canary
    ? `${name.display} Canary`
    : name.display

const kebabSuffix = buildCommit ? `-${buildCommit}` : canary ? '-canary' : ''
const pascalSuffix = buildCommit ? `Commit${buildCommit}` : canary ? 'Canary' : ''
// The published CLI alias. The payload's internal launcher files keep their
// canonical `hermes` names (the agent's own terminal and gateway identity
// checks match them); only the published alias is renamed so a side-by-side
// upstream Hermes Agent install keeps the `hermes` command for itself.
const cliName = `${light ? 'openverse-light' : 'openverse'}${kebabSuffix}`
// A canary builds the Store package too (the canary runs every stable lane), but only stable
// releases ever submit one: canary publication never reaches the Store job.
if (store && buildCommit) {
  throw new Error('Store packaging is only eligible for release tags')
}

/** @typedef {import("./product-identity.d.cts")} ProductIdentity */

/** @type {ProductIdentity} */
const identity = {
  store,
  light,
  displayName,
  // Full client -> base, light -> .light, bundled -> .bundled; the channel
  // suffix (canary/commit) applies on top, as before.
  appId: `${APP_ID_BASE}${name.kebab === KEBAB_BASE ? '' : name.kebab.slice(KEBAB_BASE.length).replace(/^-/, '.')}${kebabSuffix}`,
  // Store and commit builds do not publish a release feed.
  channel: store || buildCommit ? null : light ? (canary ? 'light-canary' : 'light') : (canary ? 'canary' : 'latest'),
  appNamePascal: `${name.pascal}${pascalSuffix}`,
  artifactNamePascal: name.pascal,
  windowsExecutableName: kebabSuffix ? cliName : displayName,
  cliName,
  msixAppIdWithOrg: `OpenVerse.${name.pascal}${pascalSuffix}`,
  ...(store
    ? {
        storeMsix: {
          // Partner Center publisher identity (the account's publisher ID) —
          // validated + re-signed by the Store on submission. Canary builds use
          // a distinct non-production identity name so a staged canary bundle
          // can never pass for a stable Partner Center submission.
          identityName: canary ? 'NousResearchInc.HermesAgentCanary' : 'NousResearchInc.HermesAgent',
          publisher: 'CN=EE6D86E4-606F-4E38-B940-AD7248C9D519',
          publisherDisplayName: 'Nous Research Inc.'
        }
      }
    : {})
}

const { channelBuildRequest } = require('../../scripts/msix-shared.mjs')
const request = channelBuildRequest()

// A channel created with --branding stable copies stable's identity, so it IS
// the regular app. It must also run like one: a token would make the runtime
// pin a userData dir and single-instance lock that installed stable doesn't use.
// The updater reads the token from the stamped request, not from this export.
const officialChannel =
  request !== null &&
  ['appId', 'displayName', 'appNamePascal', 'artifactNamePascal', 'windowsExecutableName', 'cliName', 'msixAppIdWithOrg'].every(
    key => request.identity[key] === identity[key]
  )

module.exports = !request
  ? identity
  : Object.freeze(
      officialChannel
        ? { ...identity, channel: request.channel }
        : { ...request.identity, store: false, light: false, channel: request.channel }
    )
