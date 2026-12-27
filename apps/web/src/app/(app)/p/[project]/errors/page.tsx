import Link from "next/link";
import { Card } from "@falorb/ui";
import { requireProject } from "@/server/session";
import { errorGroups, errorOccurrences } from "@/server/analytics";
import { dashboardScope } from "@/server/scope";
import { PageBody } from "@/components/shell/PageHeader";
import { Table } from "@/components/Table";
import { Empty } from "@/components/Empty";
import { num } from "@/lib/format";
import { one, type SearchParams } from "@/lib/range";

export const dynamic = "force-dynamic";

/** JavaScript errors visitors hit, grouped by message. */
export default async function ErrorsPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { project } = await requireProject((await params).project);
  const search = await searchParams;
  const { scope, search: current } = dashboardScope(project, search);
  const message = one(search, "message");

  const [groups, occurrences] = await Promise.all([
    errorGroups(scope),
    message === undefined ? [] : errorOccurrences({ ...scope, message }),
  ]);

  const href = (value: string) => {
    const query = new URLSearchParams(current);
    query.set("message", value);
    return `/p/${project.slug}/errors?${query.toString()}`;
  };

  if (!groups.length) {
    return (
      <PageBody>
        <Empty
          icon="inbox"
          title="No errors in this range"
          body="The tracker records uncaught errors and rejected promises. None arrived."
        />
      </PageBody>
    );
  }

  return (
    <PageBody>
      {message !== undefined && (
        <Card title={message || "No message"} subtitle="latest 50 occurrences, times in UTC">
          <Table
            head={["Page", "Browser", "System", "When"]}
            rows={occurrences.map((o) => [o.path || "/", o.browser, o.os, o.timestamp.slice(5, 16)])}
          />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, paddingTop: 10 }}>
            {[...new Set(occurrences.map((o) => o.person_id))].slice(0, 10).map((id) => (
              <Link key={id} href={`/p/${project.slug}/people/${id}`}>
                Person {id.slice(0, 8)}
              </Link>
            ))}
            {occurrences[0] && (
              <Link href={`/p/${project.slug}/replay?session=${occurrences[0].session_id}`}>
                Watch the latest visit
              </Link>
            )}
          </div>
        </Card>
      )}

      <Card title="Errors" subtitle="most frequent first">
        <div style={{ display: "grid", gap: 1 }}>
          {groups.map((group) => (
            <Link
              key={group.message}
              href={href(group.message)}
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr) 80px 80px 110px",
                gap: 12,
                alignItems: "center",
                minHeight: "var(--row-height-dense)",
                borderBottom: "1px solid var(--grid-line)",
                color: "var(--text-body)",
                fontSize: "var(--size-label)",
                textDecoration: "none",
              }}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {group.message || "No message"}
                {group.file && (
                  <span style={{ color: "var(--text-muted)" }}>
                    {" "}
                    · {group.file.split("/").pop()}:{group.line}
                  </span>
                )}
              </span>
              <span>{num(group.occurrences)}×</span>
              <span>{num(group.people)} people</span>
              <span>{group.last_seen.slice(5, 16)}</span>
            </Link>
          ))}
        </div>
      </Card>
    </PageBody>
  );
}
