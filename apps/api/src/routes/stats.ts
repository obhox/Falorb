import { Hono } from "hono";
import { and, eq, isNull } from "drizzle-orm";
import { createClickHouse, schema, type Database } from "@falorb/db";
import {
  RangeError,
  REPORT_NAMES,
  isReportName,
  parseFilterStrings,
  parseRange,
  runReport,
  safeTimeZone,
  toCsv,
} from "@falorb/queries";
import { requireAuth, requireScope } from "../guards";
import { HttpError } from "../http";
import type { Workspace } from "../onboarding";

/**
 * The public stats API.
 *
 *   GET /api/stats/:project/:report?range=30d&f=country~eq~GB&format=csv
 *
 * Read-only, authenticated by the same bearer keys as everything else. A key
 * restricted to one property can read that property and no other.
 */
export function statsRoutes(db: Database) {
  const app = new Hono<{ Variables: { workspace: Workspace | null; scopes: string[] } }>();
  let clickhouse: ReturnType<typeof createClickHouse> | undefined;

  app.get("/:project/:report", async (c) => {
    const workspace = requireAuth(c);
    requireScope(c, "read");

    const report = c.req.param("report");
    if (!isReportName(report)) {
      throw new HttpError(404, `No such report. Try one of: ${REPORT_NAMES.join(", ")}.`);
    }

    const [project] = await db
      .select()
      .from(schema.projects)
      .where(
        and(
          eq(schema.projects.slug, c.req.param("project")),
          eq(schema.projects.organizationId, workspace.organizationId),
          isNull(schema.projects.archivedAt),
        ),
      )
      .limit(1);

    // A project outside the key's reach reads the same as one that is absent.
    if (!project || (workspace.projectId != null && workspace.projectId !== project.id)) {
      throw new HttpError(404, "No such project.");
    }

    const filters = parseFilterStrings(c.req.queries("f") ?? []);
    if (!filters) {
      throw new HttpError(422, "A filter reads field~op~value, with op eq, neq, contains or not_contains.");
    }

    const timezone = safeTimeZone(project.timezone);
    let range;
    try {
      range = parseRange(c.req.query("range"), Date.now(), timezone);
    } catch (error) {
      if (error instanceof RangeError) throw new HttpError(422, error.message);
      throw error;
    }

    const limit = Number(c.req.query("limit")) || undefined;
    clickhouse ??= createClickHouse();
    const rows = await runReport(
      clickhouse,
      report,
      { projectIds: [project.id], range, timezone, ...filters },
      { limit },
    );

    if (c.req.query("format") === "csv") {
      return c.body(toCsv(rows), 200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${project.slug}-${report}.csv"`,
      });
    }

    return c.json({
      project: project.slug,
      report,
      range: { from: new Date(range.from).toISOString(), to: new Date(range.to).toISOString() },
      timezone,
      rows,
    });
  });

  return app;
}
