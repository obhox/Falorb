/**
 * Click positions for heatmaps.
 *
 * A separate file so that the tracker every site loads stays within its size
 * budget, and so that nothing is recorded unless a site adds this second tag.
 * It sends through `falorb.track`, which means consent, Do Not Track and
 * masking apply exactly as they do to every other event.
 */
(() => {
  const w = window as Window & { falorb?: (method: string, ...args: unknown[]) => void };

  addEventListener(
    "click",
    (event) => {
      const target = event.target;
      // A keyboard "click" has no position.
      if (!(target instanceof Element) || !event.detail) return;
      const width = document.documentElement.scrollWidth;
      if (!width) return;

      const node = target.closest("a,button,summary,label,[role],input,select,textarea") ?? target;
      let element = node.tagName.toLowerCase();
      if (node.id) element += "#" + node.id;

      // Only the words on a link or button. Fields, editable regions and
      // anything marked private are never read.
      if (
        node.matches("a,button,summary,[role=button],[role=tab],[role=menuitem]") &&
        !node.closest("[data-falorb-mask],[contenteditable]")
      ) {
        const text = (node.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
        if (text) element += " " + text;
      }

      w.falorb?.("track", "$click", {
        x: Math.round((event.pageX / width) * 1000),
        y: Math.round((event.pageY / width) * 1000),
        element,
      });
    },
    true,
  );
})();
