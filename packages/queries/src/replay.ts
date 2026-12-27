/**
 * Session recordings.
 */
import type { ClickHouseClient } from "@clickhouse/client";
import { chDateTime, runQuery } from "./base";

export interface Recording {
  recording_id: string;
  person_id: string;
  started_at: string;
  seconds: number;
  pages: string[];
  device_type: string;
  browser: string;
  country: string;
}

export function recordings(
  client: ClickHouseClient,
  options: {
    projectId: number;
    range: { from: number; to: number };
    path?: string;
    sessionId?: string;
  },
): Promise<Recording[]> {
  return runQuery<Recording>(client, {
    sql: `
      SELECT
          recording_id,
          -- Merges are applied on read, as events_v does.
          toString(dictGetOrDefault(
              concat(currentDatabase(), '.person_overrides_dict'), 'person_id',
              (any(project_id), any(distinct_id)), any(person_id)
          ))                                                    AS person_id,
          toString(min(timestamp))                              AS started_at,
          dateDiff('second', min(timestamp), max(ended_at))     AS seconds,
          groupUniqArray(10)(path)                              AS pages,
          any(device_type)                                      AS device_type,
          any(browser)                                          AS browser,
          any(country)                                          AS country
      FROM replay_chunks
      WHERE project_id = {projectId:UInt32}
        AND timestamp >= {from:DateTime64(3)} AND timestamp < {to:DateTime64(3)}
        ${options.sessionId ? "AND session_id = {sessionId:UUID}" : ""}
      GROUP BY recording_id
      -- Without its first chunk a recording has no page to draw.
      HAVING min(seq) = 0 AND ({path:String} = '' OR has(groupArray(path), {path:String}))
      ORDER BY min(timestamp) DESC
      LIMIT 100
    `,
    params: {
      projectId: options.projectId,
      from: chDateTime(options.range.from),
      to: chDateTime(options.range.to),
      path: options.path ?? "",
      ...(options.sessionId ? { sessionId: options.sessionId } : {}),
    },
  });
}

/** Every event of one recording, in order. */
export async function recordingEvents(
  client: ClickHouseClient,
  options: { projectId: number; recordingId: string },
): Promise<unknown[]> {
  const rows = await runQuery<{ data: string }>(client, {
    sql: `
      SELECT data FROM replay_chunks
      WHERE project_id = {projectId:UInt32} AND recording_id = {recordingId:String}
      ORDER BY seq
      LIMIT 1 BY seq
      LIMIT 400
    `,
    params: options,
  });
  return rows.flatMap((row) => JSON.parse(row.data) as unknown[]);
}
