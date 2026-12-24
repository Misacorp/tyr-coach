import { useEffect, useRef, useState } from "react";
/** Use when files may be dropped anywhere in the window. */
export function useFileDrop(open: (files: File[]) => void) {
  const latest = useRef(open);
  latest.current = open;
  const [over, setOver] = useState(false);
  useEffect(() => {
    // Moving onto a child leaves its parent, so count the borders crossed.
    let depth = 0;
    function drag(e: DragEvent) {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      if (e.type === "dragenter") depth++;
      if (e.type === "dragleave") depth--;
      if (e.type === "drop") {
        depth = 0;
        latest.current([...e.dataTransfer.files]);
      }
      setOver(depth > 0);
    }
    const events = ["dragenter", "dragover", "dragleave", "drop"] as const;
    for (const name of events) window.addEventListener(name, drag);
    return () => {
      for (const name of events) window.removeEventListener(name, drag);
    };
  }, []);
  return over;
}
