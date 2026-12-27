/**
 * JavaScript errors and click heatmaps.
 */
import type { ClickHouseClient } from "@clickhouse/client";
import {
  EVENTS,
  chDateTime,
  clampLimit,
  runQuery,
  scopeClause,
  type BuiltQuery,
  type QueryScope,
} from "./base";

export interface ErrorGroup {
  message: string;
  occurrences: number;
  people: number;
  file: string;
  line: number;
  first_seen: string;
  last_seen: string;
}

export function buildErrorGroups(options: QueryScope & { limit?: number }): BuiltQuery {
  const scope = scopeClause(options);
  return {
    sql: `
      SELECT
          props_str['message']                 AS message,
          count()                              AS occurrences,
          uniqExact(person_id)                 AS people,
          anyHeavy(props_str['source'])        AS file,
          anyHeavy(props_num['line'])          AS line,
          toString(min(timestamp))             AS first_seen,
          toString(max(timestamp))             AS last_seen
      FROM ${EVENTS}
      WHERE ${scope.sql} AND name = '$error'
      GROUP BY message
      ORDER BY occurrences DESC
      LIMIT {limit:UInt32}
    `,
    params: { ...scope.params, limit: clampLimit(options.limit, 100, 500) },
  };
}

export function errorGroups(
  client: ClickHouseClient,
  options: QueryScope & { limit?: number },
): Promise<ErrorGroup[]> {
  return runQuery<ErrorGroup>(client, buildErrorGroups(options));
}

export interface ErrorOccurrence {
  timestamp: string;
  person_id: string;
  session_id: string;
  path: string;
  browser: string;
  os: string;
}

export function errorOccurrences(
  client: ClickHouseClient,
  options: QueryScope & { message: string },
): Promise<ErrorOccurrence[]> {
  const scope = scopeClause(options);
  return runQuery<ErrorOccurrence>(client, {
    sql: `
      -- Converted outside: aliases that reuse a column's name are read back
      -- by the WHERE clause, which then compares text with a time.
      SELECT toString(at) AS timestamp, toString(who) AS person_id, toString(visit) AS session_id, path, browser, os
      FROM (
          SELECT timestamp AS at, person_id AS who, session_id AS visit, path, browser, os
          FROM ${EVENTS}
          WHERE ${scope.sql} AND name = '$error' AND props_str['message'] = {message:String}
          ORDER BY at DESC
          LIMIT 50
      )
      ORDER BY at DESC
    `,
    params: { ...scope.params, message: options.message },
  });
}

export interface ClickScope {
  projectId: number;
  range: { from: number; to: number };
  path?: string;
  device?: string;
}

/** Heatmaps read their own table, so only range, page and device narrow them. */
function clickWhere(options: ClickScope) {
  const parts = [
    "project_id = {projectId:UInt32}",
    "timestamp >= {from:DateTime64(3)}",
    "timestamp < {to:DateTime64(3)}",
  ];
  if (options.path !== undefined) parts.push("path = {path:String}");
  if (options.device) parts.push("device_type = {device:String}");
  return {
    sql: parts.join(" AND "),
    params: {
      projectId: options.projectId,
      from: chDateTime(options.range.from),
      to: chDateTime(options.range.to),
      path: options.path ?? "",
      device: options.device ?? "",
    },
  };
}

export function clickedPages(
  client: ClickHouseClient,
  options: ClickScope,
): Promise<Array<{ path: string; clicks: number }>> {
  const where = clickWhere(options);
  return runQuery(client, {
    sql: `SELECT path, count() AS clicks FROM clicks WHERE ${where.sql}
          GROUP BY path ORDER BY clicks DESC LIMIT 50`,
    params: where.params,
  });
}

/** Clicks binned into cells 1% of the page width square. */
export function clickCells(
  client: ClickHouseClient,
  options: ClickScope,
): Promise<Array<{ x: number; y: number; clicks: number }>> {
  const where = clickWhere(options);
  return runQuery(client, {
    sql: `SELECT intDiv(x, 10) * 10 AS x, intDiv(y, 10) * 10 AS y, count() AS clicks
          FROM clicks WHERE ${where.sql}
          GROUP BY x, y ORDER BY clicks DESC LIMIT 3000`,
    params: where.params,
  });
}

export function clickedElements(
  client: ClickHouseClient,
  options: ClickScope,
): Promise<Array<{ element: string; clicks: number; people: number }>> {
  const where = clickWhere(options);
  return runQuery(client, {
    sql: `SELECT element, count() AS clicks, uniqExact(person_id) AS people
          FROM clicks WHERE ${where.sql}
          GROUP BY element ORDER BY clicks DESC LIMIT 30`,
    params: where.params,
  });
}
