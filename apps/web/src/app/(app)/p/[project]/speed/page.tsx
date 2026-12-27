import { Card } from "@falorb/ui";
import { VITALS, VITAL_NAMES, type VitalName, type VitalRow } from "@falorb/queries";
import { requireProject } from "@/server/session";
import { webVitals } from "@/server/analytics";
import { dashboardScope } from "@/server/scope";
import { PageBody } from "@/components/shell/PageHeader";
import { StatStrip } from "@/components/StatStrip";
import { Table } from "@/components/Table";
import { Empty } from "@/components/Empty";
import { num } from "@/lib/format";
import type { SearchParams } from "@/lib/range";

export const dynamic = "force-dynamic";

const SHORT: Record<VitalName, string> = { lcp: "LCP", inp: "INP", cls: "CLS", fcp: "FCP", ttfb: "TTFB" };

function reading(row: VitalRow | undefined, name: VitalName): string {
  if (!row || !Number(row[`${name}_n`])) return "—";
  const value = Number(row[name]);
  if (name === "cls") return (value / 1000).toFixed(2);
  return value >= 1000 ? `${(value / 1000).toFixed(1)} s` : `${num(value)} ms`;
}

function verdict(row: VitalRow | undefined, name: VitalName): string {
  if (!row || !Number(row[`${name}_n`])) return "No samples";
  const value = Number(row[name]);
  const { good, poor } = VITALS[name];
  return value <= good ? "Good" : value <= poor ? "Needs work" : "Poor";
}

/** Core Web Vitals as real visitors experienced them. */
export default async function SpeedPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { project } = await requireProject((await params).project);
  const { scope } = dashboardScope(project, await searchParams);

  const [[overall], pages, devices] = await Promise.all([
    webVitals(scope),
    webVitals({ ...scope, by: "path", limit: 30 }),
    webVitals({ ...scope, by: "device_type" }),
  ]);

  if (!overall || !Number(overall.samples)) {
    return (
      <PageBody>
        <Empty
          icon="inbox"
          title="No speed measurements yet"
          body="The tracker reports Web Vitals when a visitor leaves a page. None arrived in this range."
        />
      </PageBody>
    );
  }

  const rows = (list: VitalRow[]) =>
    list.map((row) => [
      row.value || "/",
      ...VITAL_NAMES.map((name) => reading(row, name)),
      num(row.samples),
    ]);
  const head = [...VITAL_NAMES.map((name) => SHORT[name]), "Samples"];

  return (
    <PageBody>
      <StatStrip
        stats={VITAL_NAMES.map((name) => ({
          label: SHORT[name],
          value: reading(overall, name),
          footnote: verdict(overall, name),
        }))}
      />
      <Card title="By page" subtitle="75th percentile: three visits in four were at least this fast">
        <Table head={["Page", ...head]} rows={rows(pages)} />
      </Card>
      <Card title="By device">
        <Table head={["Device", ...head]} rows={rows(devices)} />
      </Card>
    </PageBody>
  );
}
