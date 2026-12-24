import type { Report } from "./report.ts";
import { msg, mapName, when } from "./messages.ts";
import { mapFrame } from "./maps.ts";
import type { Sample } from "./analysis.ts";
export const ourSide = (m: Report) =>
  m.players.find((p) => p.id === m.squadSuggestion.host)!.team;
export const matchLabel = (m: Report) =>
  [mapName(m.map), when(m) ?? "#" + m.number, m.outcome && msg[m.outcome]]
    .filter(Boolean)
    .join(msg.separator);
export function projection(m: Report, reports: Report[] = [m]) {
  const frame = mapFrame(m.map);
  if (frame) {
    const scale = 800 / frame.size;
    return {
      scale,
      x: (p: number) => 400 + (p - frame.x) * scale,
      y: (p: number) => 400 + (p - frame.y) * scale,
    };
  }
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const other of reports)
    if (other.map === m.map && other.build === m.build)
      for (const player of other.players)
        for (const p of player.positions) {
          left = Math.min(p.x, left);
          right = Math.max(p.x, right);
          top = Math.min(p.y, top);
          bottom = Math.max(p.y, bottom);
        }
  if (!Number.isFinite(left)) {
    left = top = 0;
    right = bottom = 500;
  }
  const scale = Math.min(
    1.55,
    700 / Math.max(1, right - left),
    700 / Math.max(1, bottom - top),
  );
  return {
    scale,
    x: (p: number) => 400 + (p - (left + right) / 2) * scale,
    y: (p: number) => 400 + (p - (top + bottom) / 2) * scale,
  };
}
export function trail(
  track: Sample[],
  t: number,
  view: ReturnType<typeof projection>,
  duration: number,
) {
  let last: Sample | undefined;
  const parts = [];
  for (const p of track) {
    if (p.t > t) break;
    if (p.t < t - duration) continue;
    const move =
      !last || p.t - last.t > 1 || Math.hypot(p.x - last.x, p.y - last.y) > 50;
    if (last && !move && p.t - last.t < 0.15) continue;
    parts.push(
      (move ? "M" : "L") +
        view.x(p.x).toFixed(1) +
        " " +
        view.y(p.y).toFixed(1),
    );
    last = p;
  }
  return parts.join("");
}
