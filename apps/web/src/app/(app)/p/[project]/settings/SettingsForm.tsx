"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Card, Checkbox, Icon, Input, Select, Switch } from "@falorb/ui";
import { updateProjectSettings } from "@/server/actions/project";
import { useAction } from "@/lib/use-action";

/**
 * Property settings.
 *
 * The design system's form controls are controlled React components rather
 * than native inputs, so they do not participate in a plain form submission.
 * State is held here and assembled into a `FormData` on submit — the server
 * action's contract is unchanged, and the same action is reachable without
 * JavaScript-specific assumptions.
 */

const IDENTITY_LABELS = {
  org: "Across all properties",
  project: "This property only",
} as const;

const CONSENT_LABELS = {
  off: "Collect immediately",
  opt_in: "Wait for consent",
  opt_out: "Collect until withdrawn",
} as const;

export interface ProjectSettings {
  slug: string;
  name: string;
  domains: string[];
  timezone: string;
  identityScope: "project" | "org";
  consentMode: "off" | "opt_in" | "opt_out";
  cookieless: boolean;
  retentionDays: number;
  serverSide: boolean;
  heatmaps: boolean;
  replay: boolean;
  /** Share of sessions recorded, 1 to 100. */
  replayPercent: number;
}

export function SettingsForm({
  project,
  canEdit,
}: {
  project: ProjectSettings;
  canEdit: boolean;
}) {
  const { run, pending } = useAction();

  const [name, setName] = useState(project.name);
  const [domains, setDomains] = useState(project.domains.join(", "));
  const [timezone, setTimezone] = useState(project.timezone);
  const [retention, setRetention] = useState(String(project.retentionDays));
  const [identity, setIdentity] = useState(project.identityScope);
  const [consent, setConsent] = useState(project.consentMode);
  const [cookieless, setCookieless] = useState(project.cookieless);
  const [serverSide, setServerSide] = useState(project.serverSide);
  const [heatmaps, setHeatmaps] = useState(project.heatmaps);
  const [replay, setReplay] = useState(project.replay);
  const [replayPercent, setReplayPercent] = useState(String(project.replayPercent));

  async function submit(event: React.FormEvent) {
    event.preventDefault();

    const data = new FormData();
    data.set("name", name);
    data.set("domains", domains);
    data.set("timezone", timezone);
    data.set("retention_days", retention);
    data.set("identity_scope", identity);
    data.set("consent_mode", consent);
    if (cookieless) data.set("cookieless", "on");
    if (serverSide) data.set("server_side", "on");
    if (heatmaps) data.set("heatmaps", "on");
    if (replay) data.set("replay", "on");
    data.set("replay_percent", replayPercent);

    // The action returns its own "Saved", which `run` shows in preference to
    // any fallback here.
    await run(() => updateProjectSettings(project.slug, data));
  }

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: "var(--space-6)" }}>
      <Card title="Tracking" subtitle="What this property is, and where it may report from">
        <div style={{ display: "grid", gap: "var(--space-7)" }}>
          <Input
            label="Name"
            value={name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
            hint="Shown in the sidebar and the portfolio list."
          />

          <Input
            label="Domains"
            value={domains}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDomains(e.target.value)}
            mono
            placeholder="falorb.io, docs.falorb.io"
            hint="Events from any other origin are rejected at the edge, before the ingest queue. An apex domain authorises its subdomains."
          />

          <Input
            label="Timezone"
            value={timezone}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTimezone(e.target.value)}
            mono
            placeholder="UTC"
            hint="The zone that “today” is computed against in reports."
          />

          <div style={{ display: "grid", gap: 6 }}>
            <Switch checked={serverSide} onChange={setServerSide} label="Accept server-side events" />
            <span style={{ fontSize: "var(--size-micro)", color: "var(--text-muted)" }}>
              Needed for the Node SDK and webhooks once a domain is listed. The project key is
              public, so while this is on anyone who has it can send events from outside a browser.
            </span>
          </div>

          <div style={{ display: "grid", gap: 6 }}>
            <span
              style={{
                fontSize: "var(--size-label)",
                color: "var(--text-secondary)",
                fontWeight: "var(--wt-medium)",
              }}
            >
              Identity scope
            </span>
            <Select
              value={IDENTITY_LABELS[identity]}
              options={Object.values(IDENTITY_LABELS)}
              onChange={(label: string) => {
                const entry = Object.entries(IDENTITY_LABELS).find(([, l]) => l === label);
                if (entry) setIdentity(entry[0] as ProjectSettings["identityScope"]);
              }}
            />
            <span style={{ fontSize: "var(--size-micro)", color: "var(--text-muted)" }}>
              Unifying across properties is what makes a person&apos;s history readable end to end.
              Only deterministic signals join people — a shared identify() call, never
              fingerprinting.
            </span>
          </div>
        </div>
      </Card>

      <Card title="Heatmaps and replay" subtitle="Both on unless you turn them off. No extra tag.">
        <div style={{ display: "grid", gap: "var(--space-7)" }}>
          <div style={{ display: "grid", gap: 6 }}>
            <Switch checked={heatmaps} onChange={setHeatmaps} label="Click heatmaps" />
            <span style={{ fontSize: "var(--size-micro)", color: "var(--text-muted)" }}>
              Records where visitors click on each page.
            </span>
          </div>

          <div style={{ display: "grid", gap: 6 }}>
            <Switch checked={replay} onChange={setReplay} label="Session replay" />
            <span style={{ fontSize: "var(--size-micro)", color: "var(--text-muted)" }}>
              Replay records what visitors see. Form fields are masked, and email addresses and long
              numbers are removed, but other text on the page is kept: mark private parts with
              data-falorb-mask or data-falorb-block, and say so in your privacy notice. Recordings
              are kept for 30 days.
            </span>
          </div>

          {replay && (
            <Input
              label="Sessions to record"
              value={replayPercent}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setReplayPercent(e.target.value)}
              mono
              suffix="%"
              hint="A session is recorded whole or not at all."
            />
          )}

          <span style={{ fontSize: "var(--size-micro)", color: "var(--text-muted)" }}>
            A change reaches visitors within a few minutes. A site that already has the separate
            h.js or s.js tag keeps recording through it whatever these say: remove the tag to
            control it from here.
          </span>
        </div>
      </Card>

      <Card title="Privacy" subtitle="Raw IP addresses are never stored, in any configuration">
        <div style={{ display: "grid", gap: "var(--space-7)" }}>
          <div style={{ display: "grid", gap: 6 }}>
            <span
              style={{
                fontSize: "var(--size-label)",
                color: "var(--text-secondary)",
                fontWeight: "var(--wt-medium)",
              }}
            >
              Consent mode
            </span>
            <Select
              value={CONSENT_LABELS[consent]}
              options={Object.values(CONSENT_LABELS)}
              onChange={(label: string) => {
                const entry = Object.entries(CONSENT_LABELS).find(([, l]) => l === label);
                if (entry) setConsent(entry[0] as ProjectSettings["consentMode"]);
              }}
            />
            <span style={{ fontSize: "var(--size-micro)", color: "var(--text-muted)" }}>
              Enforced at ingest, not just by the tracker — an opt-in batch with no recorded
              consent is refused server-side.{" "}
              <Link href={`/p/${project.slug}/consent-log`} style={{ color: "var(--text-primary)" }}>
                View the consent log
              </Link>
              .
            </span>
          </div>

          <Switch
            checked={cookieless}
            onChange={setCookieless}
            label="Cookieless mode"
          />
          <span
            style={{ fontSize: "var(--size-micro)", color: "var(--text-muted)", marginTop: -10 }}
          >
            No cookie and no localStorage entry. Identity becomes a daily-rotating salted hash, so
            an anonymous visitor is not recognised across a day boundary.
          </span>

          <Input
            label="Retention"
            value={retention}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setRetention(e.target.value)}
            mono
            suffix="days"
            hint="Raw events are deleted past this age by the retention worker. Rollups survive; the event rows do not."
          />
        </div>
      </Card>

      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {canEdit ? (
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? "Saving" : "Save changes"}
          </Button>
        ) : (
          <span style={{ fontSize: "var(--size-label)", color: "var(--text-muted)" }}>
            Read-only — an owner or admin can change these settings.
          </span>
        )}
      </div>
    </form>
  );
}
