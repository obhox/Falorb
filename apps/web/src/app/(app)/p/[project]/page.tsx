import { requireProject } from "@/server/session";
import { breakdown, totals, trend } from "@/server/analytics";
import { PageBody } from "@/components/shell/PageHeader";
import { StatStrip } from "@/components/StatStrip";
import { ExportLink } from "@/components/ExportLink";
import { BreakdownCard } from "@/components/BreakdownCard";
import { TrendPanel } from "@/components/TrendPanel";
import { bucketGrid, seriesFromTrend } from "@/lib/series";
import { countryLabel, delta, duration, num, pct } from "@/lib/format";
import type { SearchParams } from "@/lib/range";
import { dashboardScope } from "@/server/scope";

export const dynamic = "force-dynamic";

/**
 * A property's summary: headline figures, the visitors/sessions time series,
 * and the four breakdowns that answer "who came, from where, on what".
 *
 * Eight queries, all independent, all issued at once. ClickHouse handles the
 * concurrency far better than the browser would handle eight waterfalled
 * round-trips.
 */
export default async function ProjectSummaryPage({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { project } = await requireProject((await params).project);
  const { resolved, timezone, scope, previousScope, filterHref, search } = dashboardScope(
    project,
    await searchParams,
  );
  const comparing = resolved.compare !== "off";

  const [
    current,
    previous,
    visitorTrend,
    sessionTrend,
    previousTrend,
    pages,
    sources,
    countries,
    devices,
    referrers,
    browsers,
  ] = await Promise.all([
    totals(scope),
    totals(previousScope),
    trend({ ...scope, metric: "visitors", interval: resolved.interval }),
    trend({ ...scope, metric: "sessions", interval: resolved.interval }),
    comparing
      ? trend({ ...previousScope, metric: "visitors", interval: resolved.interval })
      : Promise.resolve([]),
    breakdown({ ...scope, field: "path", limit: 8 }),
    breakdown({ ...scope, field: "channel", limit: 8 }),
    breakdown({ ...scope, field: "country", limit: 8 }),
    breakdown({ ...scope, field: "device_type", limit: 8 }),
    breakdown({ ...scope, field: "referrer_host", limit: 8 }),
    breakdown({ ...scope, field: "browser", limit: 8 }),
  ]);

  // Grid from the selected range, not from the rows: an axis built from the
  // rows would begin at the first bucket that happened to have traffic, so a
  // quiet first week would silently vanish from the chart.
  const buckets = bucketGrid(resolved.range, resolved.interval, timezone);
  const visitors = seriesFromTrend(visitorTrend, buckets.keys, resolved.interval);
  const sessions = seriesFromTrend(sessionTrend, buckets.keys, resolved.interval);

  // Lined up bucket-for-bucket with the current window, not by date.
  const previousVisitors = seriesFromTrend(
    previousTrend,
    bucketGrid(resolved.previous, resolved.interval, timezone).keys,
    resolved.interval,
  );
  const change = (now: number, before: number) => (comparing ? delta(now, before) : null);

  return (
    <PageBody>
      <StatStrip
        stats={[
          {
            label: "Unique visitors",
            value: num(current.visitors),
            delta: change(current.visitors, previous.visitors),
          },
          {
            label: "Sessions",
            value: num(current.sessions),
            delta: change(current.sessions, previous.sessions),
          },
          {
            label: "Pageviews",
            value: num(current.pageviews),
            delta: change(current.pageviews, previous.pageviews),
          },
          {
            label: "Avg. session",
            value: duration(current.avg_session_sec),
            delta: change(current.avg_session_sec, previous.avg_session_sec),
          },
          {
            label: "Bounce rate",
            value: pct(current.bounce_rate),
            delta: change(current.bounce_rate, previous.bounce_rate),
            invertDelta: true,
          },
        ]}
      />

      <TrendPanel
        title="Visitors and sessions"
        actions={<ExportLink project={project.slug} report="timeseries" search={search} />}
        subtitle={`${resolved.label} · by ${resolved.interval}`}
        labels={buckets.labels}
        series={[
          { name: "Visitors", data: visitors },
          { name: "Sessions", data: sessions },
          ...(comparing
            ? [{ name: "Visitors, compared", data: buckets.keys.map((_, i) => previousVisitors[i] ?? 0) }]
            : []),
        ]}
      />

      <div
        className="falorb-grid-2pane"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: "var(--space-6)",
        }}
      >
        <BreakdownCard
          title="Top pages"
          action={<ExportLink project={project.slug} report="pages" search={search} />}
          subtitle="by unique visitors"
          emptyBody="No pageviews were recorded in this range."
          items={pages.map((row) => ({
            label: row.value || "/",
            value: num(row.visitors),
            count: row.visitors,
            meta: `${num(row.pageviews)} views`,
            href: filterHref("path", row.value),
          }))}
        />

        <BreakdownCard
          title="Channels"
          action={<ExportLink project={project.slug} report="channels" search={search} />}
          subtitle="how people arrived"
          emptyBody="No referrer or campaign information was captured in this range."
          items={sources.map((row) => ({
            label: row.value || "Direct",
            href: filterHref("channel", row.value),
            value: num(row.visitors),
            count: row.visitors,
          }))}
        />

        <BreakdownCard
          title="Countries"
          action={<ExportLink project={project.slug} report="countries" search={search} />}
          subtitle="from the IP hash, never a raw address"
          emptyBody="No location could be resolved for these visits."
          items={countries.map((row) => ({
            label: countryLabel(row.value),
            href: filterHref("country", row.value),
            value: num(row.visitors),
            count: row.visitors,
            meta: row.value || undefined,
          }))}
        />

        <BreakdownCard
          title="Devices"
          action={<ExportLink project={project.slug} report="devices" search={search} />}
          subtitle="by unique visitors"
          emptyBody="No device information was captured in this range."
          items={devices.map((row) => ({
            label: row.value || "Unknown",
            href: filterHref("device_type", row.value),
            value: num(row.visitors),
            count: row.visitors,
          }))}
        />

        <BreakdownCard
          title="Referrers"
          action={<ExportLink project={project.slug} report="referrers" search={search} />}
          subtitle="by unique visitors"
          emptyBody="No referrer was captured in this range."
          items={referrers
            .filter((row) => row.value)
            .map((row) => ({
              label: row.value,
              href: filterHref("referrer_host", row.value),
              value: num(row.visitors),
              count: row.visitors,
            }))}
        />

        <BreakdownCard
          title="Browsers"
          action={<ExportLink project={project.slug} report="browsers" search={search} />}
          subtitle="by unique visitors"
          emptyBody="No browser information was captured in this range."
          items={browsers.map((row) => ({
            label: row.value || "Unknown",
            href: filterHref("browser", row.value),
            value: num(row.visitors),
            count: row.visitors,
          }))}
        />
      </div>
    </PageBody>
  );
}
