import { isReportName, runReport, toCsv } from "@falorb/queries";
import { ch } from "@/server/clickhouse";
import { dashboardScope } from "@/server/scope";
import { requireProject } from "@/server/session";

/** Download what a dashboard panel shows, under the same range and filters. */
export async function GET(request: Request, { params }: { params: Promise<{ project: string }> }) {
  const { project } = await requireProject((await params).project);

  const query = new URL(request.url).searchParams;
  const report = query.get("report") ?? "";
  if (!isReportName(report)) return new Response("No such report.", { status: 404 });

  const search: Record<string, string[]> = {};
  for (const [key, value] of query) (search[key] ??= []).push(value);
  const { scope } = dashboardScope(project, search);

  const rows = await runReport(ch(), report, scope);
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${project.slug}-${report}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
