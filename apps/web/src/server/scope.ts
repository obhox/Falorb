import "server-only";
import { ACQUISITION_FIELDS, type Condition, type QueryScope } from "@falorb/queries";
import { parseFilters, toSearchParams, withFilter, type UrlFilter } from "@/lib/filters";
import { resolveRange, one, type SearchParams } from "@/lib/range";
import { safeTimeZone } from "@/lib/time";

/** Split URL filters into the two kinds the query layer treats differently. */
export function splitFilters(
  filters: UrlFilter[],
): Pick<QueryScope, "filters" | "sessionFilters"> {
  const events: Condition[] = [];
  const sessions: Condition[] = [];
  for (const f of filters) {
    (ACQUISITION_FIELDS.has(f.field) ? sessions : events).push(f);
  }
  return { filters: events, sessionFilters: sessions };
}

/**
 * The window and filters a dashboard screen is looking through, from its URL.
 *
 * One function so that every screen reads them identically; a page that parsed
 * filters itself would be a page whose numbers quietly disagree with the rest.
 */
export function dashboardScope(
  project: { id: number; timezone: string },
  search: SearchParams,
) {
  const timezone = safeTimeZone(project.timezone);
  const range = {
    range: one(search, "range"),
    from: one(search, "from"),
    to: one(search, "to"),
    compare: one(search, "compare"),
  };
  const resolved = resolveRange(range, Date.now(), timezone);
  const active = parseFilters(search.f);
  const base = { projectIds: [project.id], timezone, ...splitFilters(active) };
  const current = toSearchParams(search);

  return {
    resolved,
    timezone,
    active,
    scope: { ...base, range: resolved.range },
    previousScope: { ...base, range: resolved.previous },
    /** Href for "show only this", keeping the range and other filters. */
    search: current,
    filterHref: (field: string, value: string, path = "") =>
      `${path}${withFilter(current, { field, op: "eq", value })}`,
  };
}
