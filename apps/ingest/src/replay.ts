/**
 * Turn a recorder batch into one row of `replay_chunks`. Pure, like `decode`.
 */
import {
  maskPath,
  maskUrl,
  parseUrl,
  resolveMaskingRules,
  scrubText,
  type MaskingRules,
} from "@falorb/core";
import { formatDateTime64 } from "@falorb/db";
import type { CachedProject } from "./projects";
import { derivePersonId, deriveSessionId } from "./identity";

export const MAX_REPLAY_BYTES = 5_000_000;

export interface ReplayBatch {
  k: string;
  d: string;
  s: string;
  r: string;
  n: number;
  u: string;
  c?: 0 | 1;
  e: Array<{ timestamp: number }>;
}

const short = (value: unknown, max = 128): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= max;

export function parseReplayBatch(value: unknown): ReplayBatch | null {
  const b = value as Partial<ReplayBatch> | null;
  if (!b || !short(b.k) || !short(b.d) || !short(b.s) || !short(b.u, 4096)) return null;
  if (typeof b.r !== "string" || !/^[a-z0-9-]{8,64}$/.test(b.r)) return null;
  if (!Number.isInteger(b.n) || b.n! < 0 || b.n! > 1000) return null;
  if (!Array.isArray(b.e) || !b.e.length) return null;
  if (!b.e.every((event) => Number.isFinite(event?.timestamp))) return null;
  return b as ReplayBatch;
}

/**
 * Scrub every string in the recording by the project's masking rules.
 *
 * Strings only: applying the long-number rule to the raw JSON would eat the
 * timestamps.
 */
export function scrubRecording(value: unknown, rules: MaskingRules, key = ""): unknown {
  if (typeof value === "string") {
    if (value.startsWith("data:")) return value;
    const isUrl = (key === "href" || key === "src" || key === "action") && /^https?:/.test(value);
    return isUrl ? maskUrl(value, rules) : scrubText(value, rules);
  }
  if (Array.isArray(value)) return value.map((item) => scrubRecording(item, rules));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, scrubRecording(v, rules, k)]),
    );
  }
  return value;
}

export function toReplayRow(
  batch: ReplayBatch,
  ctx: {
    project: CachedProject;
    device: { deviceType: string; browser: string };
    country: string;
    receivedAt: number;
  },
) {
  const rules = resolveMaskingRules(ctx.project.settings);
  // The visitor's clock is not trusted for anything but the length of a chunk.
  const times = batch.e.map((event) => event.timestamp);
  const span = Math.min(Math.max(...times) - Math.min(...times), 60_000);
  return {
    project_id: ctx.project.id,
    recording_id: batch.r,
    seq: batch.n,
    timestamp: formatDateTime64(ctx.receivedAt - span),
    ended_at: formatDateTime64(ctx.receivedAt),
    distinct_id: batch.d,
    person_id: derivePersonId(ctx.project.id, batch.d),
    session_id: deriveSessionId(ctx.project.id, batch.s),
    path: maskPath(parseUrl(maskUrl(batch.u, rules)).path, rules),
    device_type: ctx.device.deviceType,
    browser: ctx.device.browser,
    country: ctx.country,
    data: JSON.stringify(scrubRecording(batch.e, rules)),
  };
}
