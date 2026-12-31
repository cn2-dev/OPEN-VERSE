/**
 * OPEN-VERSE v2.0.6 — pure Task capability vocabulary & classifier.
 *
 * Ported verbatim from `hermes-agent/apps/desktop/electron/task-capabilities.ts`.
 * Intentionally host-agnostic: no React Native, no Electron, no Node imports —
 * so Desktop, Mobile and any future surface answer identically for the same
 * input. Mobile platforms (android/ios) are NOT desktop platforms, so a mobile
 * device advertises only `chat` + `web_search` unless an explicit
 * `capabilities.task_capabilities` override widens it.
 */

export const TASK_CAPABILITIES = [
  'chat',
  'web_search',
  'files',
  'shell',
  'browser',
  'docker',
] as const;

export type TaskCapability = (typeof TASK_CAPABILITIES)[number];

const ALWAYS_LOCAL: readonly TaskCapability[] = ['chat', 'web_search'];
const DESKTOP_ONLY: readonly TaskCapability[] = ['files', 'shell', 'browser', 'docker'];
const DESKTOP_PLATFORMS: ReadonlySet<string> = new Set(['windows', 'macos', 'linux']);

export type DevicePlatform = 'windows' | 'macos' | 'linux' | 'android' | 'ios';

export function isTaskCapability(value: unknown): value is TaskCapability {
  return typeof value === 'string' && (TASK_CAPABILITIES as readonly string[]).includes(value);
}

/** The minimum a routing decision needs about a device; a RegisteredDevice
 *  satisfies it, and so does a bare platform record on a surface that has not
 *  registered yet. */
export interface CapabilityHost {
  platform: string;
  capabilities?: Record<string, unknown> | null;
}

function advertisedOverrides(raw: unknown): TaskCapability[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isTaskCapability);
}

/** What this device can actually do. */
export function taskCapabilitiesFor(host: CapabilityHost): TaskCapability[] {
  const explicit = advertisedOverrides(host.capabilities?.task_capabilities);
  const base = explicit.length
    ? explicit
    : DESKTOP_PLATFORMS.has(host.platform)
      ? [...ALWAYS_LOCAL, ...DESKTOP_ONLY]
      : [...ALWAYS_LOCAL];
  return Array.from(new Set([...ALWAYS_LOCAL, ...base]));
}

/** A capability the host does not advertise is missing, not broken: it filters
 *  the candidate set here instead of failing after we already dispatched. */
export function deviceSupports(host: CapabilityHost, required: readonly TaskCapability[]): boolean {
  const advertised = taskCapabilitiesFor(host);
  return required.every(cap => advertised.includes(cap));
}

interface ClassificationRule {
  capability: TaskCapability;
  patterns: readonly RegExp[];
}

/** Conservative, high-precision rules: over-classifying ships a phone task to
 *  another computer for no reason, which is the expensive mistake. Ambiguous
 *  text stays local. `chat` can never be advertised away. */
export const CLASSIFICATION_RULES: readonly ClassificationRule[] = [
  {
    capability: 'docker',
    patterns: [/docker\b/, /container\b/, /k8s\b/, /kubectl\b/, /helm\b/],
  },
  {
    capability: 'shell',
    patterns: [
      /\b(sh|bash|zsh|powershell|cmd|cmd\.exe)\b/,
      /terminal\b/,
      /command line\b/,
      /run.*command\b/,
      /execute.*script\b/,
      /\.\/[a-z]/,
    ],
  },
  {
    capability: 'browser',
    patterns: [/\bbrowse\b/, /\bopen url\b/, /\bvisit\b.*\bwebsite\b/, /scrape\b/, /crawl\b/],
  },
  {
    capability: 'files',
    patterns: [
      /\b(read|write|edit|create|delete|remove)\b.*\b(file|folder|directory)\b/,
      /\b(open|save)\b.*\bfile\b/,
      /\b(local|disk)\b.*\b(file|storage)\b/,
    ],
  },
  {
    capability: 'web_search',
    patterns: [/\b(search|lookup|find)\b.*\b(online|web|internet)\b/, /\bgoogle\b/, /\bbing\b/],
  },
] as const;

export interface TaskIntent {
  text: string;
  declared?: readonly TaskCapability[];
}

/** One return shape: the ordered, de-duplicated set of capabilities this task
 *  requires. Always includes `chat`, so an empty result is never possible. */
export function classifyTask(intent: TaskIntent): TaskCapability[] {
  const text = intent.text ?? '';
  const declared = (intent.declared ?? []).filter(isTaskCapability);
  const matched = CLASSIFICATION_RULES.filter(rule =>
    rule.patterns.some(pattern => pattern.test(text)),
  ).map(rule => rule.capability);
  return Array.from(new Set([...ALWAYS_LOCAL, ...declared, ...matched]));
}

export interface RegisteredDevice {
  device_id: string;
  user_id: string;
  device_name: string;
  platform: DevicePlatform;
  app_version: string;
  capabilities: Record<string, unknown>;
  status: 'online' | 'offline';
  last_seen_at: number;
  created_at: number;
  control_enabled: boolean;
  revoked?: boolean;
  current?: boolean;
}

export interface RouteCandidate {
  device: RegisteredDevice;
  score: number;
}

/** Consent gate. `control_enabled` is the registry's own field;
 *  `capabilities.worker_trusted` is the same opt-in expressed as a capability
 *  so a device can advertise worker mode without widening the registry schema.
 *  Being a desktop is never by itself consent. */
export function isEligibleWorker(device: RegisteredDevice): boolean {
  if (device.revoked) return false;
  if (device.status !== 'online') return false;
  if (device.control_enabled) return true;
  return device.capabilities?.worker_trusted === true;
}

function scoreWorker(device: RegisteredDevice): number {
  let score = 0;
  if (device.control_enabled) score += 100;
  else if (device.capabilities?.worker_trusted === true) score += 80;
  if (DESKTOP_PLATFORMS.has(device.platform)) score += 10;
  return score;
}

/** Eligible, capable workers for `required`, best first. Deterministic ordering
 *  (score → last_seen_at → device_id) so two routers pick the same worker. */
export function selectRouteCandidates(
  devices: readonly RegisteredDevice[],
  required: readonly TaskCapability[],
  selfDeviceId: string,
): RouteCandidate[] {
  return devices
    .filter(device => device.device_id !== selfDeviceId)
    .filter(isEligibleWorker)
    .filter(device => deviceSupports(device, required))
    .map(device => ({ device, score: scoreWorker(device) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.device.last_seen_at - a.device.last_seen_at ||
        a.device.device_id.localeCompare(b.device.device_id),
    );
}
