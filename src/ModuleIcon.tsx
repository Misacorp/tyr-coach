import type { ModuleName } from "./analysis";
type Props = { name: ModuleName; size: number; x?: number; y?: number };
// Drawn for this app. The official source has no icons of modules.
const shapes: Record<ModuleName, string> = {
  track: "M6 6h12a6 6 0 0 1 0 12H6A6 6 0 0 1 6 6zM7 12h.01M12 12h.01M17 12h.01",
  engine: "M7 10h8l3 3v6H9l-2-2zM9 10V6h5v4M3 11v6M3 14h4M18 15h3M21 13v5",
  gun: "M3 10h6v6H3zM9 13h9M18 10h3v6h-3z",
  turret: "M3 17h18M5 17l2-7h7l3 7M14 12h7",
  ability: "M13 2 4 14h7l-1 8 9-12h-7z",
  fire: "M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-2 1-4 2-5 1 2 2 2 2 2 0-4 0-6 2-9z",
  bonus: "M12 2l2 6 6-3-3 6 5 3-6 1 1 6-5-4-5 4 1-6-6-1 5-3-3-6 6 3z",
};
/** Use when showing which part of a tank broke, in a list or on the map. */
export function ModuleIcon({ name, size, x, y }: Props) {
  const box = { width: size, height: size, x, y, "aria-hidden": true };
  return (
    <svg
      {...box}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={shapes[name]} />
    </svg>
  );
}
