/**
 * Calendar arithmetic in a property's time zone, using only `Intl`.
 *
 * Has no imports, so the dashboard can take it into the browser through the
 * `@falorb/queries/time` subpath.
 */

export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** A stored zone, or UTC if it is not one the runtime knows. */
export function safeTimeZone(zone: string | null | undefined): string {
  return zone && isTimeZone(zone) ? zone : "UTC";
}

/**
 * The wall clock in `zone` at `instant`, written as if it were UTC.
 *
 * Lets calendar code floor and step through local days with the UTC getters.
 */
export function toWallTime(instant: number, zone: string): number {
  if (zone === "UTC") return instant;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(instant)
      .map((part) => [part.type, Number(part.value)]),
  ) as Record<"year" | "month" | "day" | "hour" | "minute" | "second", number>;

  return (
    Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) +
    (((instant % 1000) + 1000) % 1000)
  );
}

/** The instant at which the wall clock in `zone` reads `wall`. */
export function fromWallTime(wall: number, zone: string): number {
  // Two passes: the offset at the first guess may be on the other side of a
  // daylight-saving change from the offset at the answer.
  const guess = wall - (toWallTime(wall, zone) - wall);
  return wall - (toWallTime(guess, zone) - guess);
}
