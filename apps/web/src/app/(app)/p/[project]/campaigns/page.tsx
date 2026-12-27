import { Card } from "@falorb/ui";
import { requireProject } from "@/server/session";
import { breakdown } from "@/server/analytics";
import { dashboardScope } from "@/server/scope";
import { PageBody } from "@/components/shell/PageHeader";
import { Table } from "@/components/Table";
import { Empty } from "@/components/Empty";
import { ExportLink } from "@/components/ExportLink";
import { num } from "@/lib/format";
import type { SearchParams } from "@/lib/range";

export const dynamic = "force-dynamic";

const DIMENSIONS = [
  { title: "Campaigns", column: "Campaign", field: "utm_campaign", report: "utm_campaigns" },
  { title: "Sources", column: "Source", field: "utm_source", report: "utm_sources" },
  { title: "Mediums", column: "Medium", field: "utm_medium", report: "utm_mediums" },
  { title: "Terms", column: "Term", field: "utm_term", report: "utm_terms" },
  { title: "Content", column: "Content", field: "utm_content", report: "utm_contents" },
] as const;

/** What each tagged link brought in, credited by how the visit began. */
export default async function CampaignsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { project } = await requireProject((await params).project);
  const { scope, search } = dashboardScope(project, await searchParams);

  const tables = await Promise.all(
    DIMENSIONS.map(async (dimension) => ({
      ...dimension,
      // Untagged visits come back as an empty value and are not a campaign.
      rows: (await breakdown({ ...scope, field: dimension.field, limit: 26 }))
        .filter((row) => row.value)
        .slice(0, 25),
    })),
  );
  const tagged = tables.filter((table) => table.rows.length);

  return (
    <PageBody>
      {tagged.length === 0 ? (
        <Empty
          icon="inbox"
          title="No tagged visits"
          body="Add utm_source, utm_medium and utm_campaign to the links you share, and they appear here."
        />
      ) : (
        tagged.map((table) => (
          <Card
            key={table.field}
            title={table.title}
            action={<ExportLink project={project.slug} report={table.report} search={search} />}
          >
            <Table
              head={[table.column, "Visitors", "Sessions", "Pageviews", "Revenue"]}
              rows={table.rows.map((row) => [
                row.value,
                num(row.visitors),
                num(row.sessions),
                num(row.pageviews),
                Number(row.revenue) ? Number(row.revenue).toFixed(2) : "—",
              ])}
            />
          </Card>
        ))
      )}
    </PageBody>
  );
}
