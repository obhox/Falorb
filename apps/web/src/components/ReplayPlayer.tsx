"use client";

import { useEffect, useRef, useState } from "react";
import "rrweb-player/dist/style.css";

/**
 * Plays one recording.
 *
 * The page is rebuilt inside rrweb's sandboxed frame, which cannot run scripts.
 * The dashboard's content security policy also stops it fetching images or
 * fonts from the recorded site, so opening a recording tells that site nothing.
 */
export function ReplayPlayer({ src }: { src: string }) {
  const target = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let cancelled = false;
    let player: { $destroy?: () => void; pause?: () => void } | undefined;
    const node = target.current;

    (async () => {
      const [{ default: Player }, response] = await Promise.all([import("rrweb-player"), fetch(src)]);
      const events = response.ok ? await response.json() : [];
      if (cancelled || !node) return;
      if (events.length < 2) return setProblem("This recording is too short to play.");
      node.replaceChildren();
      player = new Player({
        target: node,
        props: { events, width: Math.min(node.clientWidth, 900), height: 500, autoPlay: false },
      }) as unknown as typeof player;
    })().catch(() => !cancelled && setProblem("This recording could not be loaded."));

    return () => {
      cancelled = true;
      player?.pause?.();
      player?.$destroy?.();
      node?.replaceChildren();
    };
  }, [src]);

  return (
    <>
      {problem && <p style={{ color: "var(--text-muted)" }}>{problem}</p>}
      <div ref={target} />
    </>
  );
}
