/**
 * Session replay recorder.
 *
 * A separate, opt-in file: nothing is recorded unless the property turns replay
 * on (the tracker then loads this) or a site adds this file as a second tag. It
 * adds next to nothing to the tracker itself; it reads the same storage
 * the tracker writes, so a recording belongs to the same visitor and session,
 * and it stays quiet whenever the tracker would.
 *
 * Every form field is masked. Page text is recorded as shown, with email
 * addresses and long numbers scrubbed by the collector. Mark anything else
 * private with `data-falorb-mask` (text hidden) or `data-falorb-block`
 * (element left out).
 */
import { record } from "@rrweb/record";

(() => {
  const me = document.currentScript as HTMLScriptElement | null;
  const tag = document.querySelector<HTMLScriptElement>("script[data-project]");
  if (!tag) return;

  // A site may still carry the older tag as well. It wins, with its own sample
  // rate, so that a session is never recorded twice.
  const w = window as Window & { falorbReplay?: 1; falorbReplaySample?: number };
  const manual = me?.src && new URL("/s.js", me.src).href;
  if (w.falorbReplay) return;
  if (me?.src.includes("/x?") && document.querySelector(`script[src^="${manual}"]`)) return;
  w.falorbReplay = 1;

  const cfg = tag.dataset;

  const signals = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (
    cfg.respectDnt !== "0" &&
    (signals.doNotTrack === "1" || signals.globalPrivacyControl === true)
  ) {
    return;
  }

  const read = (storage: () => Storage, key: string) => {
    try {
      return storage().getItem(key);
    } catch {
      return null;
    }
  };
  const local = () => localStorage;
  const session = () => sessionStorage;

  const optIn = cfg.consent === "opt-in";
  const granted = () => read(local, "_falorb_consent") === "1";
  const allowed = () => read(local, "_falorb_consent") !== "0" && (!optIn || granted());

  const ids = () => {
    const d = read(cfg.cookieless === "1" ? session : local, "_falorb_did");
    const s = read(session, "_falorb_sid");
    return d && s ? { d, s: s.slice(0, s.lastIndexOf(".")) } : null;
  };

  /** Share of sessions to record, from 0 to 1. A session is kept or dropped whole. */
  const rate = Number(me?.dataset.sample ?? w.falorbReplaySample ?? 1);
  const sampled = (id: string) => {
    let hash = 0;
    for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    return hash % 1000 < rate * 1000;
  };

  const url = (cfg.host || new URL(tag.src).origin) + "/r";
  const recording = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  const MAX_CHUNKS = 360; // half an hour at one every five seconds
  const MAX_CHUNK = 4_000_000;

  let buffer: unknown[] = [];
  let seq = 0;
  let stop: (() => void) | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;

  const finish = () => {
    stop?.();
    stop = undefined;
    buffer = [];
    if (timer) clearInterval(timer);
  };

  const flush = (leaving?: boolean) => {
    if (!allowed()) return finish();
    const who = ids();
    if (!buffer.length || !who) return;
    const body = JSON.stringify({
      k: cfg.project,
      ...who,
      r: recording,
      n: seq,
      u: location.href,
      ...(optIn ? { c: 1 } : {}),
      e: buffer,
    });
    buffer = [];
    if (body.length > MAX_CHUNK) return finish();
    seq++;
    void fetch(url, {
      method: "POST",
      body,
      // Browsers cap what may outlive the page at 64KB.
      keepalive: leaving && body.length < 60_000,
      credentials: "omit",
      headers: { "Content-Type": "text/plain" },
    }).catch(() => {});
    if (seq >= MAX_CHUNKS) finish();
  };

  const start = () => {
    stop = record({
      emit: (event) => void buffer.push(event),
      maskAllInputs: true,
      maskTextSelector: "[data-falorb-mask],[data-falorb-mask] *,[contenteditable],[contenteditable] *",
      blockSelector: "[data-falorb-block]",
      sampling: { mousemove: 50, scroll: 150, input: "last" },
      recordCanvas: false,
    });
    // The first batch holds the page snapshot, without which nothing plays.
    setTimeout(flush, 500);
    timer = setInterval(flush, 5000);
    addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush(true);
    });
    addEventListener("pagehide", () => flush(true));
  };

  // The tracker creates its ids when it first sends, and consent may come late.
  const wait = setInterval(() => {
    const who = ids();
    if (!who || !allowed()) return;
    clearInterval(wait);
    if (sampled(who.s)) start();
  }, 500);
})();
