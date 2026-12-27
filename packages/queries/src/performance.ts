/**
 * Core Web Vitals and revenue.
 */
import type { ClickHouseClient } from "@clickhouse/client";
import { EVENTS, clampLimit, runQuery, scopeClause, type BuiltQuery, type QueryScope } from "./base";

/**
 * Good and poor boundaries, as published for Core Web Vitals. CLS is stored in
 * thousandths, so its boundaries are too.
 */
export const VITALS = {
  lcp: { label: "Largest contentful paint", good: 2500, poor: 4000 },
  inp: { label: "Interaction to next paint", good: 200, poor: 500 },
  cls: { label: "Cumulative layout shift", good: 100, poor: 250 },
  fcp: { label: "First contentful paint", good: 1800, poor: 3000 },
  ttfb: { label: "Time to first byte", good: 800, poor: 1800 },
} as const;

export type VitalName = keyof typeof VITALS;
export const VITAL_NAMES = Object.keys(VITALS) as VitalName[];

export type VitalRow = { value: string; samples: number } & Record<
  `${VitalName}` | `${VitalName}_n`,
  number
>;

/** 75th percentile of each vital, overall or split by page or device. */
export function buildWebVitals(
  options: QueryScope & { by?: "path" | "device_type"; limit?: number },
): BuiltQuery {
  const scope = scopeClause(options);
  // Column names come from the constant above, never from input.
  const columns = VITAL_NAMES.map(
    (name) => `
          round(quantileIf(0.75)(props_num['${name}'], mapContains(props_num, '${name}'))) AS ${name},
          countIf(mapContains(props_num, '${name}')) AS ${name}_n`,
  ).join(",");
  const value = options.by === "path" ? "path" : options.by === "device_type" ? "device_type" : "''";

  return {
    sql: `
      SELECT ${value} AS value, count() AS samples, ${columns}
      FROM ${EVENTS}
      WHERE ${scope.sql} AND name = '$web_vitals'
      GROUP BY value
      ORDER BY samples DESC
      LIMIT {limit:UInt32}
    `,
    params: { ...scope.params, limit: clampLimit(options.limit, 50, 500) },
  };
}

export function webVitals(
  client: ClickHouseClient,
  options: QueryScope & { by?: "path" | "device_type"; limit?: number },
): Promise<VitalRow[]> {
  return runQuery<VitalRow>(client, buildWebVitals(options));
}

export interface RevenueRow {
  currency: string;
  revenue: number;
  orders: number;
  buyers: number;
}

/** Totals per currency: adding dollars to euros gives a number that means nothing. */
export function buildRevenueSummary(options: QueryScope): BuiltQuery {
  const scope = scopeClause(options);
  return {
    sql: `
      -- The total is renamed outside: an alias of "revenue" beside the
      -- column of that name would be read back by the WHERE clause.
      SELECT currency, total AS revenue, orders, buyers
      FROM (
          SELECT
              currency,
              round(sum(toFloat64(revenue)), 2) AS total,
              count()                           AS orders,
              uniqExact(person_id)              AS buyers
          FROM ${EVENTS}
          WHERE ${scope.sql} AND revenue IS NOT NULL
          GROUP BY currency
      )
      ORDER BY revenue DESC
    `,
    params: scope.params,
  };
}

export function revenueSummary(
  client: ClickHouseClient,
  options: QueryScope,
): Promise<RevenueRow[]> {
  return runQuery<RevenueRow>(client, buildRevenueSummary(options));
}
