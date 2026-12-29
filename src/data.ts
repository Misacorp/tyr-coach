import { wrap } from "./headings.ts";
import type { Report } from "./report.ts";
import { mapFrame } from "./maps.ts";
import type { Sample } from "./analysis.ts";
export const ourSide = (m: Report) =>
  m.players.find((p) => p.id === m.squadSuggestion.host)!.team;
/** When the player's own tank is on the map for the first time. */
export const firstSeen = (m: Report) =>
  m.players.find((p) => p.id === m.squadSuggestion.host)?.positions[0]?.t ?? 0;
/** The second when the first tank turns or drives. Before that everybody waits
 * in the spawn area, and there is nothing to watch. */
export function moveOff(m: Report) {
  const starts = m.players.flatMap(({ positions, headings = [] }) => {
    const drives = positions.findIndex(
      (p) => Math.hypot(p.x - positions[0].x, p.y - positions[0].y) > 1,
    );
    const turns = headings.find(
      (h) => Math.abs(wrap(h.hull - headings[0].hull)) > 5,
    );
    return [
      ...(drives > 0 ? [positions[drives - 1].t] : []),
      ...(turns ? [turns.t] : []),
    ];
  });
  return starts.length ? Math.floor(Math.min(...starts)) : 0;
}
export function projection(m: Pick<Report, "map" | "players">) {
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
  for (const player of m.players)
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
