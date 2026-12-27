"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  FILTER_FIELD_LABELS,
  FILTER_OPS,
  OP_LABELS,
  fieldLabel,
  parseFilters,
  serializeFilter,
  withFilter,
  type FilterOp,
} from "@/lib/filters";

/**
 * The filters applied to the current property, and a way to add one.
 *
 * Clicking a row in any breakdown does the same thing; this is where the result
 * is visible and removable.
 */
export function FilterBar() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [field, setField] = useState("path");
  const [op, setOp] = useState<FilterOp>("eq");
  const [value, setValue] = useState("");

  // Screens where a filter would be accepted and then ignored show no bar.
  if (/\/(live|settings|referrals|retention|consent-log|people|heatmaps|replay)$/.test(pathname)) return null;

  const active = parseFilters(params.getAll("f"));
  const go = (query: string) =>
    startTransition(() => router.push(`${pathname}${query}`, { scroll: false }));

  const remove = (index: number) => {
    const next = new URLSearchParams(params.toString());
    next.delete("f");
    next.delete("offset");
    active.filter((_, i) => i !== index).forEach((f) => next.append("f", serializeFilter(f)));
    go(`?${next.toString()}`);
  };

  return (
    <div
      aria-busy={pending}
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 8,
        padding: "10px var(--page-inline) 0",
      }}
    >
      {active.map((filter, index) => (
        <button
          key={serializeFilter(filter)}
          type="button"
          onClick={() => remove(index)}
          aria-label={`Remove filter ${fieldLabel(filter.field)}`}
          style={chip}
        >
          <span style={{ color: "var(--text-muted)" }}>
            {fieldLabel(filter.field)} {OP_LABELS[filter.op]}
          </span>
          <strong>{filter.value || "(none)"}</strong>
          <span aria-hidden>×</span>
        </button>
      ))}

      {open ? (
        <form
          style={{ display: "flex", flexWrap: "wrap", gap: 6 }}
          onSubmit={(event) => {
            event.preventDefault();
            setOpen(false);
            setValue("");
            go(withFilter(new URLSearchParams(params.toString()), { field, op, value }));
          }}
        >
          <select aria-label="Filter field" value={field} onChange={(e) => setField(e.target.value)} style={input}>
            {Object.entries(FILTER_FIELD_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <select aria-label="Filter operator" value={op} onChange={(e) => setOp(e.target.value as FilterOp)} style={input}>
            {FILTER_OPS.map((key) => (
              <option key={key} value={key}>
                {OP_LABELS[key]}
              </option>
            ))}
          </select>
          <input aria-label="Filter value" autoFocus value={value} onChange={(e) => setValue(e.target.value)} style={input} />
          <button type="submit" style={chip}>
            Apply
          </button>
          <button type="button" style={chip} onClick={() => setOpen(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <button type="button" style={chip} onClick={() => setOpen(true)}>
          + Filter
        </button>
      )}
    </div>
  );
}

const chip: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "4px 10px",
  border: "1px solid var(--border-subtle)",
  borderRadius: 999,
  background: "transparent",
  color: "var(--text-body)",
  fontSize: "var(--size-body-sm)",
  cursor: "pointer",
};

const input: React.CSSProperties = {
  padding: "4px 8px",
  border: "1px solid var(--border-subtle)",
  borderRadius: 6,
  background: "var(--surface-raised, transparent)",
  color: "var(--text-body)",
  fontSize: "var(--size-body-sm)",
};
