import type { DateRange, Interval } from "@falorb/queries";
import { fromWallTime, toWallTime } from "./time";

/**
 * The date range every screen is scoped by.
 *
 * Ranges are half-open `[from, to)` in epoch milliseconds, matching what the
 * query layer expects. They are derived from the URL rather than held in
 * component state so that a range is shareable, survives a reload, and is
 * available to server components without a round-trip.
 *
 * Shared by server and client — the range picker builds the same hrefs the
 * server parses.
 */

export const RANGE_PRESETS = [
  { key: "24h", label: "24 hours", days: 1 },
  { key: "7d", label: "7 days", days: 7 },
  { key: "30d", label: "30 days", days: 30 },
  { key: "90d", label: "90 days", days: 90 },
  { key: "12m", label: "12 months", days: 365 },
] as const;

export type RangePresetKey = (typeof RANGE_PRESETS)[number]["key"];

export const DEFAULT_RANGE: RangePresetKey = "30d";

export const COMPARE_MODES = [
  { key: "previous", label: "Previous period" },
  { key: "year", label: "Previous year" },
  { key: "off", label: "No comparison" },
] as const;

export type CompareMode = (typeof COMPARE_MODES)[number]["key"];

export interface ResolvedRange {
  key: RangePresetKey | "custom";
  label: string;
  range: DateRange;
  /** The window deltas are measured against, per `compare`. */
  previous: DateRange;
  /** "off" means `previous` is computed but must not be shown. */
  compare: CompareMode;
  /** Bucket width the charts should use unless a screen overrides it. */
  interval: Interval;
}

const DAY = 86_400_000;
const MAX_SPAN = 5 * 365 * DAY;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parse `?range=30d` or `?from=…&to=…` into a resolved window.
 *
 * `now` is passed in rather than read from the clock so that a page render and
 * anything it triggers agree on where "now" is. Two components each calling
 * Date.now() a few milliseconds apart would produce two slightly different
 * ranges and, with them, two subtly different totals on the same screen.
 */
export function resolveRange(
  params: { range?: string; from?: string; to?: string; compare?: string },
  now: number = Date.now(),
  /** The property's zone, which bare dates in the URL are read in. */
  timeZone = "UTC",
): ResolvedRange {
  const compare = COMPARE_MODES.find((m) => m.key === params.compare)?.key ?? "previous";
  // A bare date is a whole day in the property's zone; as the end it means
  // "through that day", and the range is half-open.
  const bound = (value: string | undefined, addDays: number) => {
    const at = toEpoch(value);
    if (at == null || !DATE_ONLY.test(value!)) return at;
    return fromWallTime(at + addDays * DAY, timeZone);
  };
  const from = bound(params.from, 0);
  const to = bound(params.to, 1);

  if (from != null && to != null && to > from && to - from <= MAX_SPAN) {
    return {
      key: "custom",
      label: customLabel(from, to, timeZone),
      range: { from, to },
      previous: comparisonWindow(from, to, compare),
      compare,
      interval: intervalFor(to - from),
    };
  }

  const preset =
    RANGE_PRESETS.find((p) => p.key === params.range) ??
    RANGE_PRESETS.find((p) => p.key === DEFAULT_RANGE)!;

  const span = preset.days * DAY;
  const start = now - span;

  return {
    key: preset.key,
    label: preset.label,
    range: { from: start, to: now },
    previous: comparisonWindow(start, now, compare),
    compare,
    interval: intervalFor(span),
  };
}

function comparisonWindow(from: number, to: number, compare: CompareMode): DateRange {
  const shift = compare === "year" ? 365 * DAY : to - from;
  return { from: from - shift, to: to - shift };
}

function customLabel(from: number, to: number, timeZone: string): string {
  const day = (ts: number) => new Date(toWallTime(ts, timeZone)).toISOString().slice(0, 10);
  return `${day(from)} to ${day(to - 1)}`;
}

/**
 * Bucket width for a span.
 *
 * The query layer has its own `autoInterval`; this exists so the axis labels
 * and the range picker can agree on granularity before any query runs.
 */
export function intervalFor(spanMs: number): Interval {
  if (spanMs <= 2 * DAY) return "hour";
  if (spanMs <= 95 * DAY) return "day";
  if (spanMs <= 400 * DAY) return "week";
  return "month";
}

/** Build a href that keeps every other search param intact. */
export function rangeHref(
  pathname: string,
  current: URLSearchParams | Readonly<URLSearchParams>,
  key: RangePresetKey,
): string {
  const next = new URLSearchParams(current.toString());
  next.set("range", key);
  // A preset supersedes any custom bounds that were set.
  next.delete("from");
  next.delete("to");
  return next.size ? `${pathname}?${next.toString()}` : pathname;
}

/** Search params as plain strings, from Next's `searchParams` promise. */
export type SearchParams = Record<string, string | string[] | undefined>;

export function one(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  if (Array.isArray(value)) return value[0];
  return value;
}

function toEpoch(value: string | undefined): number | null {
  if (!value) return null;
  const asNumber = Number(value);
  if (Number.isFinite(asNumber) && value.trim() !== "") return asNumber;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}
