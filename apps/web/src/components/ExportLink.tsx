/** "CSV" beside a panel: the same range and filters, as a file. */
export function ExportLink({
  project,
  report,
  search,
}: {
  project: string;
  report: string;
  search: URLSearchParams;
}) {
  const query = new URLSearchParams(search);
  query.set("report", report);
  return (
    <a
      href={`/api/export/${project}?${query.toString()}`}
      download
      style={{ fontSize: "var(--size-micro)", color: "var(--text-muted)" }}
    >
      CSV
    </a>
  );
}
