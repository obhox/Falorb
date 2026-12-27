"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SegmentedControl } from "@falorb/ui";
import {
  COMPARE_MODES,
  RANGE_PRESETS,
  rangeHref,
  resolveRange,
  type RangePresetKey,
} from "@/lib/range";

/**
 * The date range control.
 *
 * Reads the current range from the URL rather than taking it as a prop.
 * Layouts do not receive `searchParams` in the App Router, and this control
 * lives in the project layout's header — so the URL is the only place both the
 * layout and the pages beneath it can agree on.
 *
 * Writing to the URL rather than to component state means the range survives a
 * reload, can be shared, and is readable by the server components that
 * actually run the queries. The transition keeps the previous figures on
 * screen while the new ones are fetched instead of blanking the panel.
 */
export function RangePicker() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  // Only the preset key matters here; the resolved window is recomputed
  // server-side, so no clock is read during render.
  const resolved = resolveRange({
    range: params.get("range") ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
    compare: params.get("compare") ?? undefined,
  });
  const current = resolved.key;
  const [from, setFrom] = useState(params.get("from") ?? "");
  const [to, setTo] = useState(params.get("to") ?? "");
  const [editing, setEditing] = useState(false);

  const push = (change: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(params.toString());
    change(next);
    startTransition(() => router.push(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  const labels = RANGE_PRESETS.map((preset) => preset.label);
  // No preset is highlighted while a custom window is in force.
  const currentLabel =
    current === "custom" ? "" : RANGE_PRESETS.find((preset) => preset.key === current)!.label;

  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, minWidth: 0 }}>
      {/* The five presets are wider than a narrow phone. */}
      <div style={{ maxWidth: "100%", overflowX: "auto" }}>
        <SegmentedControl
          size="sm"
          options={labels}
          value={currentLabel}
          onChange={(label: string) => {
            const preset = RANGE_PRESETS.find((p) => p.label === label);
            if (!preset) return;
            setEditing(false);
            const href = rangeHref(pathname, params, preset.key as RangePresetKey);
            startTransition(() => router.push(href, { scroll: false }));
          }}
        />
      </div>

      {editing ? (
        <form
          style={{ display: "flex", alignItems: "center", gap: 6 }}
          onSubmit={(event) => {
            event.preventDefault();
            setEditing(false);
            push((next) => {
              next.delete("range");
              next.set("from", from);
              next.set("to", to);
            });
          }}
        >
          <input type="date" aria-label="From date" required value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} style={field} />
          <input type="date" aria-label="To date" required value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} style={field} />
          <button type="submit" style={field}>
            Apply
          </button>
        </form>
      ) : (
        <button type="button" style={field} onClick={() => setEditing(true)}>
          {current === "custom" ? resolved.label : "Custom"}
        </button>
      )}

      <select
        aria-label="Compare with"
        value={resolved.compare}
        onChange={(e) => push((next) => next.set("compare", e.target.value))}
        style={field}
      >
        {COMPARE_MODES.map((mode) => (
          <option key={mode.key} value={mode.key}>
            {mode.label}
          </option>
        ))}
      </select>
    </div>
  );
}

const field: React.CSSProperties = {
  padding: "4px 8px",
  border: "1px solid var(--border-subtle)",
  borderRadius: 6,
  background: "transparent",
  color: "var(--text-body)",
  fontSize: "var(--size-body-sm)",
  cursor: "pointer",
};
