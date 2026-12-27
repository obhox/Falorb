# What Falorb is missing to be world-class

Written 27 December 2026, after the platform was cut back towards analytics.
The benchmark is the set of tools people would otherwise pick: PostHog,
Mixpanel, Amplitude, Plausible, Fathom and GA4.

Effort is a rough size: **S** is days, **M** is one to three weeks, **L** is
a month or more.

## Already strong

Cross-project identity, per-person timelines, funnels with drop-off lists,
paths, retention, attribution, AI crawler reporting, a small tracker,
privacy controls and an MCP server. Few competitors have all of these.

## P0: people will notice these in the first week

| Gap | Why it matters | Effort |
|---|---|---|
| **Scheduled email and Slack reports** of the numbers. | The weekly digest is AI-written. A plain metrics report should sit beside it. | S |
| **Tracker retry and offline buffer.** | The queue lives in memory, so a failed send or a closed tab can lose events. | S |
| **Sign-in security:** two-factor, Google and GitHub sign-in. | Expected of any product holding visitor data. | S |

## P1: what separates a good tool from a great one

| Gap | Why it matters | Effort |
|---|---|---|
| **Fuller heatmaps:** scroll depth and rage clicks on the map, drawn over the page itself. Click maps exist. | Positions without the page behind them are harder to read. | M |
| **Deeper error tracking:** stack traces and source maps. Grouping and affected people exist. | Minified messages are hard to act on. | M |
| **Custom dashboards** built from saved reports. | The `dashboardWidgets` table exists and nothing builds on it. | M |
| **Deeper funnels and retention:** breakdown by property, time to convert, choice of retention event, cohorts usable as filters everywhere. | Needed for product teams, not just marketing sites. | M |
| **Annotations** for releases and campaigns on every chart. | Explains a spike without leaving the chart. | S |
| **Better anomaly alerts** that know weekday and hour patterns. | Fixed thresholds are noisy. | M |
| **Event management:** a catalogue with descriptions, renaming, blocking and schema warnings. | Event data gets messy quickly without it. | M |
| **Importers** for GA4, Plausible, PostHog and CSV history. | Nobody wants to switch and start from zero. | M |

## P2: reach and scale

| Gap | Why it matters | Effort |
|---|---|---|
| **More SDKs:** iOS, Android, React Native, Python, Go, PHP. | Today: browser, Node and React only. | L |
| **One-click installs:** WordPress, Shopify, Webflow, Google Tag Manager, Next.js. | Most site owners will not paste code by hand. | M |
| **First-party proxy setup** for the collector, on the customer's own domain. | Ad blockers hide a meaningful share of visitors. | S |
| **Feature flags and A/B tests** with results read from the same events. | Table stakes for PostHog-class tools. This widens scope beyond tracking, so decide on it deliberately. | L |
| **Data warehouse export** to S3, BigQuery or Snowflake. | Required by larger customers. | M |
| **SSO/SAML, per-property roles, IP and path exclusions.** | Agency and company use. | M |
| **Operating at volume:** platform metrics, queue-lag alerts, ingest quotas per project, tested restore from backup. | No metrics or error monitoring of Falorb itself was found. | M |

## Shipped since this was written

Dashboard filters, custom dates and comparison, CSV export, the stats API,
campaign, revenue, speed and error screens, click heatmaps and opt-in session replay.

The tracker is near its 3 KB size budget, so new browser features load as
separate files.

## Suggested order

1. Scheduled reports, tracker retry, two-factor.
2. Source maps and fuller heatmaps.
3. Replay linked from a person's timeline and a funnel step.
