import Link from "next/link";
import { Card } from "@falorb/ui";
import { requireProject } from "@/server/session";
import { clickCells, clickedElements, clickedPages } from "@/server/analytics";
import { dashboardScope } from "@/server/scope";
import { PageBody } from "@/components/shell/PageHeader";
import { Table } from "@/components/Table";
import { Empty } from "@/components/Empty";
import { num } from "@/lib/format";
import { one, type SearchParams } from "@/lib/range";

export const dynamic = "force-dynamic";

const DEVICES = ["desktop", "tablet", "mobile"] as const;

/** Where on each page people click. */
export default async function HeatmapsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { project } = await requireProject((await params).project);
  const search = await searchParams;
  const { resolved, search: current } = dashboardScope(project, search);
  // Layouts differ by screen, so clicks from different devices are not mixed.
  const device = DEVICES.find((d) => d === one(search, "device")) ?? "desktop";

  const base = { projectId: project.id, range: resolved.range, device };
  const pages = await clickedPages(base);
  const path = one(search, "page") ?? pages[0]?.path;

  const href = (key: string, value: string) => {
    const query = new URLSearchParams(current);
    query.set("device", device);
    query.set(key, value);
    return `/p/${project.slug}/heatmaps?${query.toString()}`;
  };
  const pick = (active: boolean) => ({
    color: active ? "var(--text-primary)" : "var(--text-muted)",
    fontSize: "var(--size-label)",
    textDecoration: active ? "underline" : "none",
  });

  const [cells, elements] = path === undefined
    ? [[], []]
    : await Promise.all([clickCells({ ...base, path }), clickedElements({ ...base, path })]);
  const peak = Math.max(1, ...cells.map((c) => Number(c.clicks)));
  const height = Math.max(600, ...cells.map((c) => Number(c.y) + 40));

  return (
    <PageBody>
      <div style={{ display: "flex", gap: 16 }}>
        {DEVICES.map((d) => (
          <Link key={d} href={href("device", d)} style={pick(d === device)}>
            {d}
          </Link>
        ))}
      </div>

      {path === undefined ? (
        <Empty
          icon="inbox"
          title="No clicks recorded"
          body="No clicks recorded yet. Heatmaps are on unless turned off under Settings, and need no extra tag."
        />
      ) : (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
            {pages.map((p) => (
              <Link key={p.path} href={href("page", p.path)} style={pick(p.path === path)}>
                {p.path || "/"} ({num(p.clicks)})
              </Link>
            ))}
          </div>
          <Card title={path || "/"} subtitle="click positions, drawn to the page's proportions">
            <svg
              viewBox={`0 0 1000 ${height}`}
              role="img"
              aria-label="Click density over the page"
              style={{ width: "100%", maxWidth: 720, border: "1px solid var(--border-subtle)" }}
            >
              {cells.map((cell) => (
                <circle
                  key={`${cell.x}-${cell.y}`}
                  cx={Number(cell.x) + 5}
                  cy={Number(cell.y) + 5}
                  r={14}
                  fill="var(--text-primary)"
                  opacity={0.12 + 0.75 * Math.sqrt(Number(cell.clicks) / peak)}
                >
                  <title>{`${cell.clicks} clicks`}</title>
                </circle>
              ))}
            </svg>
          </Card>
          <Card title="Most clicked">
            <Table
              head={["Element", "Clicks", "People"]}
              rows={elements.map((e) => [e.element, num(e.clicks), num(e.people)])}
            />
          </Card>
        </>
      )}
    </PageBody>
  );
}
