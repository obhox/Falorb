import Link from "next/link";
import { Card } from "@falorb/ui";
import { requireProject } from "@/server/session";
import { recordings } from "@/server/analytics";
import { dashboardScope } from "@/server/scope";
import { PageBody } from "@/components/shell/PageHeader";
import { ReplayPlayer } from "@/components/ReplayPlayer";
import { Empty } from "@/components/Empty";
import { one, type SearchParams } from "@/lib/range";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const duration = (seconds: number) =>
  seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;

/** Recordings of real visits, newest first. */
export default async function ReplayPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { project } = await requireProject((await params).project);
  const search = await searchParams;
  const { resolved, search: current } = dashboardScope(project, search);
  const session = one(search, "session");
  const list = await recordings({
    projectId: project.id,
    range: resolved.range,
    sessionId: session && UUID.test(session) ? session : undefined,
  });
  const selected = list.find((r) => r.recording_id === one(search, "r"));

  const href = (id: string) => {
    const query = new URLSearchParams(current);
    query.set("r", id);
    return `/p/${project.slug}/replay?${query.toString()}`;
  };

  if (!list.length) {
    return (
      <PageBody>
        <Empty
          icon="inbox"
          title="No recordings in this range"
          body="Session replay is opt-in: add the s.js script tag shown under Settings, after the tracker. Recordings are kept for 30 days."
        />
      </PageBody>
    );
  }

  return (
    <PageBody>
      {selected && (
        <Card title={selected.pages.join(", ") || "/"} subtitle={`${selected.started_at.slice(0, 16)} UTC`}>
          <ReplayPlayer
            key={selected.recording_id}
            src={`/api/replay/${project.slug}/${selected.recording_id}`}
          />
          <p style={{ paddingTop: 10 }}>
            <Link href={`/people/${selected.person_id}`}>See this person</Link>
          </p>
        </Card>
      )}

      <Card title="Recordings" subtitle="newest first">
        <div style={{ display: "grid", gap: 1 }}>
          {list.map((r) => (
            <Link
              key={r.recording_id}
              href={href(r.recording_id)}
              scroll
              style={{
                display: "grid",
                gridTemplateColumns: "110px minmax(0, 1fr) 70px 90px 40px",
                gap: 12,
                alignItems: "center",
                minHeight: "var(--row-height-dense)",
                borderBottom: "1px solid var(--grid-line)",
                color: r === selected ? "var(--text-primary)" : "var(--text-body)",
                fontSize: "var(--size-label)",
                textDecoration: "none",
              }}
            >
              <span>{r.started_at.slice(5, 16)}</span>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {r.pages.join(", ") || "/"}
              </span>
              <span>{duration(Number(r.seconds))}</span>
              <span>{r.device_type}</span>
              <span>{r.country}</span>
            </Link>
          ))}
        </div>
      </Card>
    </PageBody>
  );
}
