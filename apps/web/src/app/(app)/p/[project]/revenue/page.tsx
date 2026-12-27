import { Card } from "@falorb/ui";
import { requireProject } from "@/server/session";
import { breakdown, revenueSummary, trend } from "@/server/analytics";
import { dashboardScope } from "@/server/scope";
import { PageBody } from "@/components/shell/PageHeader";
import { StatStrip } from "@/components/StatStrip";
import { TrendPanel } from "@/components/TrendPanel";
import { Table } from "@/components/Table";
import { Empty } from "@/components/Empty";
import { bucketGrid, seriesFromTrend } from "@/lib/series";
import { countryLabel, delta, num } from "@/lib/format";
import type { SearchParams } from "@/lib/range";

export const dynamic = "force-dynamic";

function money(value: number, currency: string): string {
  const amount = value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency ? `${amount} ${currency}` : amount;
}

const DIMENSIONS = [
  { title: "By channel", column: "Channel", field: "channel" },
  { title: "By campaign", column: "Campaign", field: "utm_campaign" },
  { title: "By country", column: "Country", field: "country" },
  { title: "By device", column: "Device", field: "device_type" },
] as const;

export default async function RevenuePage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { project } = await requireProject((await params).project);
  const { resolved, timezone, scope, previousScope } = dashboardScope(project, await searchParams);

  const [current, previous] = await Promise.all([
    revenueSummary(scope),
    revenueSummary(previousScope),
  ]);

  // Money in different currencies is never added up: one is shown at a time.
  const main = current[0];
  if (!main) {
    return (
      <PageBody>
        <Empty
          icon="inbox"
          title="No revenue in this range"
          body="Call falorb.revenue(amount, currency) after a purchase, or revenue() in the Node SDK."
        />
      </PageBody>
    );
  }

  const inCurrency = {
    ...scope,
    filters: [...(scope.filters ?? []), { field: "currency", op: "eq" as const, value: main.currency }],
  };
  const [points, ...tables] = await Promise.all([
    trend({ ...inCurrency, metric: "revenue", interval: resolved.interval }),
    // Ranked in one currency; a currency filter would also hide the sessions'
    // other events, which is where their channel and campaign are recorded.
    ...DIMENSIONS.map((d) => breakdown({ ...inCurrency, field: d.field, limit: 15, orderBy: "revenue" })),
  ]);

  const before = previous.find((row) => row.currency === main.currency);
  const change = (now: number, then: number | undefined) =>
    resolved.compare === "off" ? null : delta(now, Number(then ?? 0));
  const buckets = bucketGrid(resolved.range, resolved.interval, timezone);
  const average = Number(main.revenue) / Number(main.orders);

  return (
    <PageBody>
      <StatStrip
        stats={[
          {
            label: "Revenue",
            value: money(Number(main.revenue), main.currency),
            delta: change(Number(main.revenue), before?.revenue),
          },
          { label: "Orders", value: num(main.orders), delta: change(Number(main.orders), before?.orders) },
          { label: "Buyers", value: num(main.buyers), delta: change(Number(main.buyers), before?.buyers) },
          { label: "Average order", value: money(average, main.currency) },
        ]}
      />

      <TrendPanel
        title="Revenue"
        subtitle={`${resolved.label} · ${main.currency} by ${resolved.interval}`}
        labels={buckets.labels}
        series={[{ name: "Revenue", data: seriesFromTrend(points, buckets.keys, resolved.interval) }]}
      />

      {current.length > 1 && (
        <Card title="Currencies" subtitle="Totals are kept separate; the figures above are the largest">
          <Table
            head={["Currency", "Revenue", "Orders"]}
            rows={current.map((row) => [row.currency || "—", money(Number(row.revenue), ""), num(row.orders)])}
          />
        </Card>
      )}

      {DIMENSIONS.map((dimension, index) => (
        <Card key={dimension.field} title={dimension.title}>
          <Table
            head={[dimension.column, "Revenue", "Visitors"]}
            rows={(tables[index] ?? [])
              .filter((row) => Number(row.revenue))
              .map((row) => [
                dimension.field === "country" ? countryLabel(row.value) : row.value || "None",
                money(Number(row.revenue), ""),
                num(row.visitors),
              ])}
          />
        </Card>
      ))}
    </PageBody>
  );
}
