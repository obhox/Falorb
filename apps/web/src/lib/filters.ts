/**
 * Dashboard filters, carried in the URL as repeated `f=field~op~value` params.
 *
 * In the URL for the same reason the date range is: a filtered view survives a
 * reload, can be sent to a colleague, and is readable by server components.
 * Shared by client and server, so it imports nothing from either side.
 */

export const FILTER_OPS = ["eq", "neq", "contains", "not_contains"] as const;
export type FilterOp = (typeof FILTER_OPS)[number];

export const OP_LABELS: Record<FilterOp, string> = {
  eq: "is",
  neq: "is not",
  contains: "contains",
  not_contains: "does not contain",
};

export const FILTER_FIELD_LABELS: Record<string, string> = {
  path: "Page",
  host: "Hostname",
  channel: "Channel",
  source: "Source",
  referrer_host: "Referrer",
  utm_source: "UTM source",
  utm_medium: "UTM medium",
  utm_campaign: "UTM campaign",
  utm_term: "UTM term",
  utm_content: "UTM content",
  country: "Country",
  region: "Region",
  city: "City",
  device_type: "Device",
  browser: "Browser",
  os: "Operating system",
  language: "Language",
  event: "Event",
  bot_name: "Crawler",
};

export interface UrlFilter {
  field: string;
  op: FilterOp;
  value: string;
}

const MAX_FILTERS = 20;

/** Parse `f` params. Anything malformed is dropped rather than failing the page. */
export function parseFilters(raw: string | string[] | undefined): UrlFilter[] {
  const list = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  const out: UrlFilter[] = [];

  for (const item of list.slice(0, MAX_FILTERS)) {
    const first = item.indexOf("~");
    const second = item.indexOf("~", first + 1);
    if (first < 1 || second < 0) continue;

    const field = item.slice(0, first);
    const op = item.slice(first + 1, second) as FilterOp;
    const value = item.slice(second + 1, second + 1 + 512);

    const known = Object.hasOwn(FILTER_FIELD_LABELS, field) || /^prop:.+/.test(field);
    if (!known || !FILTER_OPS.includes(op)) continue;
    out.push({ field, op, value });
  }
  return out;
}

export function serializeFilter(filter: UrlFilter): string {
  return `${filter.field}~${filter.op}~${filter.value}`;
}

export function fieldLabel(field: string): string {
  return field.startsWith("prop:") ? field.slice(5) : (FILTER_FIELD_LABELS[field] ?? field);
}

/** A query string with `filter` added, replacing any other value for its field. */
export function withFilter(current: URLSearchParams, filter: UrlFilter): string {
  const next = new URLSearchParams(current);
  const kept = parseFilters(next.getAll("f")).filter(
    (f) => !(f.field === filter.field && f.op === filter.op),
  );
  next.delete("f");
  for (const f of [...kept, filter]) next.append("f", serializeFilter(f));
  next.delete("offset");
  return `?${next.toString()}`;
}

export function toSearchParams(
  search: Record<string, string | string[] | undefined>,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    for (const v of Array.isArray(value) ? value : [value]) {
      if (v !== undefined) params.append(key, v);
    }
  }
  return params;
}
