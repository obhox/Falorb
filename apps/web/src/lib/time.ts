/**
 * Calendar arithmetic in a property's time zone.
 *
 * The implementation lives with the query layer, which needs the same answers.
 * The subpath import keeps the ClickHouse client out of the browser bundle.
 */
export { fromWallTime, isTimeZone, safeTimeZone, toWallTime } from "@falorb/queries/time";
