import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { parseUserAgent, wireBatchSchema } from "@falorb/core";
import { EVENT_STREAM, loadConfig } from "./config";
import { decodeBatch } from "./decode";
import { extrasScript } from "./extras";
import { clientIp, geoSources, initGeo, resolveGeo } from "./geo";
import { hashIp } from "./identity";
import { createClickHouse, createDatabase, schema } from "@falorb/db";
import { MAX_REPLAY_BYTES, parseReplayBatch, toReplayRow } from "./replay";
import { ProjectCache, originAllowed, type CachedProject } from "./projects";
import { evaluateConsent, shouldRecordConsent } from "./consent";
import { EventStream } from "./stream";

const config = loadConfig();
const projects = new ProjectCache(config.databaseUrl);

/**
 * Separate connection for the consent log.
 *
 * Consent writes are rare and fire-and-forget; keeping them off the project
 * cache's connection means a slow write can never block a project lookup,
 * which every single request depends on.
 */
const consentLog = createDatabase(config.databaseUrl);
const stream = new EventStream(config.redisUrl);
const geoReady = await initGeo(config.maxmindPath);

const TRACKER_CACHE = "public, max-age=3600, stale-while-revalidate=86400";

/** A script read once at start-up, with the tag a browser revalidates against. */
function loadScript(path: string) {
  try {
    const body = readFileSync(path, "utf8");
    return { body, etag: `"${createHash("sha256").update(body).digest("hex").slice(0, 16)}"` };
  } catch {
    console.warn(`[tracker] bundle not found at ${path} — run \`pnpm build\``);
    return null;
  }
}

const tracker = loadScript(config.trackerPath);
/** Click recording for heatmaps, built beside the tracker. */
const heatmapScript = loadScript(join(dirname(config.trackerPath), "h.js"));
/** Session recorder. */
const replayScript = loadScript(join(dirname(config.trackerPath), "s.js"));

/** Recordings skip the event stream: they are large, and nothing else reads them. */
const clickhouse = createClickHouse();

const app = new Hono();

// The collector is called cross-origin from every tracked site by definition,
// so it must accept any origin. Per-project authorisation is enforced against
// the project's configured domains inside the handler, which is the check that
// actually matters. Credentials are never accepted.
app.on(
  ["POST", "OPTIONS"],
  ["/e", "/r"],
  cors({
    origin: (o) => o ?? "*",
    allowMethods: ["POST", "OPTIONS"],
    allowHeaders: ["Content-Type"],
    credentials: false,
    maxAge: 86400,
  }),
);

app.get("/health", async (c) => {
  const redisOk = await stream.ping();
  const sources = geoSources(c.req.raw.headers);

  return c.json(
    {
      ok: redisOk,
      redis: redisOk,
      // True when country can be resolved by *either* route, so this answers
      // the question the dashboard actually asks: will events carry a country?
      // `geoSource` says which, because "database" and "header" fail for
      // different reasons and are fixed differently.
      geo: sources.database || sources.header,
      geoSource: sources.database ? "database" : sources.header ? "header" : "none",
      tracker: tracker !== null,
    },
    redisOk ? 200 : 503,
  );
});

/**
 * Serve the tracker.
 *
 * The snippet on a customer's site names one address for ever, so this cannot
 * be cached as immutable: returning visitors would keep an old tracker for as
 * long as the header said. Cached for an hour, then revalidated against the
 * ETag, which costs a 304 and no body until the bundle actually changes.
 */
for (const [route, script] of [
  ["/t.js", tracker],
  ["/h.js", heatmapScript],
  ["/s.js", replayScript],
] as const) {
  app.get(route, (c) => {
    if (!script) return c.text("// falorb: script unavailable", 503);
    const headers = {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": TRACKER_CACHE,
      "Access-Control-Allow-Origin": "*",
      ETag: script.etag,
    };
    // A compressing proxy may hand the tag back weakened, as W/"...".
    if (c.req.header("if-none-match")?.includes(script.etag)) return c.body(null, 304, headers);
    return c.body(script.body, 200, headers);
  });
}

/**
 * The recorders a property has switched on, asked for by the tracker itself.
 *
 * No `.js` in the address and a short cache, so that turning replay off takes
 * effect within minutes: a CDN caches by extension and may lengthen the time.
 */
app.get("/x", async (c) => {
  const key = c.req.query("k") ?? "";
  const project = key ? await projects.get(key) : null;
  if (key && !project) projects.markMissing(key);
  const script = extrasScript(
    project && !project.archived ? project.settings : null,
    heatmapScript,
    replayScript,
  );
  const headers = {
    "Content-Type": "application/javascript; charset=utf-8",
    "Cache-Control": "public, max-age=300",
    "Access-Control-Allow-Origin": "*",
    ETag: script.etag,
  };
  if (c.req.header("if-none-match")?.includes(script.etag)) return c.body(null, 304, headers);
  return c.body(script.body, 200, headers);
});

app.post("/e", async (c) => {
  // Parsed manually: the tracker sends Content-Type text/plain so the request
  // stays a CORS "simple request" and skips the preflight round-trip entirely.
  let payload: unknown;
  try {
    payload = JSON.parse(await c.req.text());
  } catch {
    return c.body(null, 400);
  }

  const parsed = wireBatchSchema.safeParse(payload);
  if (!parsed.success) return c.body(null, 422);
  const batch = parsed.data;

  const project = await projects.get(batch.k);
  if (!project || project.archived) {
    projects.markMissing(batch.k);
    return c.body(null, 404);
  }
  const origin = c.req.header("origin") ?? null;
  if (!originAllowed(project, origin)) return c.body(null, 403);
  // Browsers always send Origin on a cross-origin POST; servers do not.
  const serverSide = origin === null;

  // Consent is enforced here, before any enrichment or storage. Under opt-in a
  // batch without explicit consent is discarded outright — 204 rather than an
  // error, because a refusal is a normal outcome the tracker should not retry
  // or surface on the visitor's page.
  const consent = evaluateConsent(project, batch);
  if (!consent.accept) {
    recordConsent(project, batch, false);
    return c.body(null, 204);
  }
  recordConsent(project, batch, consent.consentGranted);

  const ip = clientIp(c.req.raw.headers);
  const receivedAt = Date.now();

  // Rate limit on the same daily hash that is stored, so the limiter never
  // needs the raw address either. An unattributable request (no usable client
  // address) is refused rather than exempted — see `EventStream.allow`.
  const rlKey = ip ? hashIp(ip, project.id, config.saltSecret, new Date(receivedAt)) : "";
  if (!(await stream.allow(rlKey, config.rateLimitPerIp))) return c.body(null, 429);

  // A per-IP limit does nothing against a flood spread across many addresses,
  // and the public key that authorises this write is in the customer's page
  // source. The project ceiling bounds that.
  if (!(await stream.allowProject(project.id, config.rateLimitPerProject))) {
    return c.body(null, 429);
  }

  const events = decodeBatch(batch, {
    project,
    userAgent: c.req.header("user-agent") ?? "",
    ip,
    // Database first, edge header as the fallback — see resolveGeo.
    geo: serverSide ? resolveGeo("", new Headers()) : resolveGeo(ip, c.req.raw.headers),
    serverSide,
    saltSecret: config.saltSecret,
    receivedAt,
  });

  try {
    await stream.publish(events);
  } catch (error) {
    // Redis is down. Report it, but do not make the visitor's browser retry —
    // a failing analytics endpoint must never become visible on the site.
    console.error("[ingest] publish failed:", String(error));
    return c.body(null, 202);
  }

  return c.body(null, 204);
});

app.post("/r", async (c) => {
  if (Number(c.req.header("content-length") ?? 0) > MAX_REPLAY_BYTES) return c.body(null, 413);
  const text = await c.req.text();
  if (text.length > MAX_REPLAY_BYTES) return c.body(null, 413);
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return c.body(null, 400);
  }
  const batch = parseReplayBatch(payload);
  if (!batch) return c.body(null, 422);

  const project = await projects.get(batch.k);
  if (!project || project.archived) {
    projects.markMissing(batch.k);
    return c.body(null, 404);
  }
  // Only a browser can record a session, so the server-side allowance for
  // requests with no Origin does not apply here.
  const origin = c.req.header("origin") ?? null;
  if (!origin || !originAllowed(project, origin)) return c.body(null, 403);
  if (!evaluateConsent(project, batch as unknown as Parameters<typeof evaluateConsent>[1]).accept) {
    return c.body(null, 204);
  }

  const device = parseUserAgent(c.req.header("user-agent") ?? "");
  if (device.isBot) return c.body(null, 204);

  const ip = clientIp(c.req.raw.headers);
  const receivedAt = Date.now();
  const key = ip ? hashIp(ip, project.id, config.saltSecret, new Date(receivedAt)) : "";
  if (!(await stream.allow(key && `replay:${key}`, config.rateLimitPerIp))) return c.body(null, 429);
  if (!(await stream.allowProject(project.id, config.rateLimitPerProject))) {
    return c.body(null, 429);
  }

  const row = toReplayRow(batch, {
    project,
    device,
    country: resolveGeo(ip, c.req.raw.headers).country,
    receivedAt,
  });
  // Not awaited: the insert is buffered server-side and must not hold the page.
  void clickhouse
    .insert({ table: "replay_chunks", values: [row], format: "JSONEachRow" })
    .catch((error) => console.error("[replay] insert failed:", String(error)));

  return c.body(null, 204);
});

console.log(
  `[ingest] listening on :${config.port}  stream=${EVENT_STREAM}  geo=${geoReady ? "database" : geoSources().header ? "header-fallback" : "off"}`,
);

export default { port: config.port, fetch: app.fetch };

/**
 * Persist an explicit consent decision.
 *
 * Fire-and-forget on purpose: the lawful-basis paper trail must never add
 * latency to, or be able to fail, the collection request itself. Duplicate
 * decisions from the same device are expected and harmless — the table is an
 * append-only log, and when a decision was made matters as much as what it was.
 */
function recordConsent(
  project: CachedProject,
  batch: { d: string; c?: 0 | 1 },
  granted: boolean | null,
): void {
  if (!shouldRecordConsent(project, granted)) return;
  void consentLog
    .insert(schema.consentRecords)
    .values({
      projectId: project.id,
      distinctId: batch.d,
      granted: granted ? 1 : 0,
      policyVersion: null,
    })
    .catch((error) => console.error("[consent] record failed:", String(error)));
}
