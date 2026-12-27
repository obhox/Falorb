/**
 * Named reports, as exported to CSV and served by the public stats API.
 *
 * One list so that a figure downloaded from the dashboard and the same figure
 * fetched by a script are produced by the same query.
 */
import type { ClickHouseClient } from "@clickhouse/client";
import type { QueryScope } from "./base";
import {
  ACQUISITION_FIELDS,
  isFilterableField,
  type Condition,
  type FilterOperator,
} from "./filters";
import { breakdown, totals, trend } from "./trends";

export const BREAKDOWN_REPORTS = {
  pages: "path",
  hostnames: "host",
  channels: "channel",
  sources: "source",
  referrers: "referrer_host",
  utm_sources: "utm_source",
  utm_mediums: "utm_medium",
  utm_campaigns: "utm_campaign",
  utm_terms: "utm_term",
  utm_contents: "utm_content",
  countries: "country",
  regions: "region",
  cities: "city",
  devices: "device_type",
  browsers: "browser",
  operating_systems: "os",
  events: "event",
} as const;

export type ReportName = "summary" | "timeseries" | keyof typeof BREAKDOWN_REPORTS;

export const REPORT_NAMES = [
  "summary",
  "timeseries",
  ...Object.keys(BREAKDOWN_REPORTS),
] as ReportName[];

export function isReportName(value: string): value is ReportName {
  return (REPORT_NAMES as string[]).includes(value);
}

export async function runReport(
  client: ClickHouseClient,
  report: ReportName,
  scope: QueryScope,
  options: { limit?: number } = {},
): Promise<Array<Record<string, string | number>>> {
  if (report === "summary") {
    return [{ ...(await totals(client, scope)) }];
  }
  if (report === "timeseries") {
    const [visitors, sessions, pageviews] = await Promise.all(
      (["visitors", "sessions", "pageviews"] as const).map((metric) =>
        trend(client, { ...scope, metric }),
      ),
    );
    const at = (points: typeof sessions, bucket: string) =>
      Number(points!.find((p) => p.bucket === bucket)?.value ?? 0);
    return visitors!.map((point) => ({
      bucket: point.bucket,
      visitors: Number(point.value),
      sessions: at(sessions!, point.bucket),
      pageviews: at(pageviews!, point.bucket),
    }));
  }
  const field = BREAKDOWN_REPORTS[report];
  const rows = await breakdown(client, { ...scope, field, limit: options.limit ?? 500 });
  return rows.map((row) => ({ ...row }));
}

const OPERATORS: ReadonlySet<string> = new Set(["eq", "neq", "contains", "not_contains"]);

/**
 * Parse `field~op~value` strings, the same form the dashboard keeps in its URL.
 * Returns null if any is invalid: a script must not be handed unfiltered
 * figures because it misspelt a filter.
 */
export function parseFilterStrings(
  raw: string[],
): Pick<QueryScope, "filters" | "sessionFilters"> | null {
  const filters: Condition[] = [];
  const sessionFilters: Condition[] = [];
  for (const item of raw.slice(0, 20)) {
    const [field, op, ...rest] = item.split("~");
    if (!field || !op || !rest.length || !OPERATORS.has(op) || !isFilterableField(field)) {
      return null;
    }
    const condition = { field, op: op as FilterOperator, value: rest.join("~") };
    (ACQUISITION_FIELDS.has(field) ? sessionFilters : filters).push(condition);
  }
  return { filters, sessionFilters };
}

/** RFC 4180, with spreadsheet formulas defused. */
export function toCsv(rows: Array<Record<string, string | number>>): string {
  if (!rows.length) return "";
  const columns = Object.keys(rows[0]!);
  const cell = (value: string | number | undefined) => {
    let text = String(value ?? "");
    // Page titles and UTM values are written by strangers. A cell starting
    // with = + - or @ is run as a formula when the file is opened.
    if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [columns, ...rows.map((row) => columns.map((c) => row[c]))]
    .map((line) => line.map(cell).join(","))
    .join("\r\n");
}
