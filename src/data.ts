import type { Report } from "./report.ts";
import { msg, mapName } from "./messages.ts";
import type { Sample } from "./analysis.ts";
export const ourSide = (m: Report) =>
  m.players.find((p) => p.id === m.squadSuggestion.host)!.team;
export const matchLabel = (m: Report) =>
  [
    mapName(m.map),
    "#" + m.number,
    m.outcome ? msg[m.outcome] : msg.unknown,
  ].join(msg.separator);
export function playerLabel(m: Report, id: string, members: string[]) {
  const role =
    id === m.squadSuggestion.host
      ? msg.you
      : members.includes(id)
        ? msg.squad
        : m.players.find((p) => p.id === id)?.team === ourSide(m)
          ? msg.team
          : msg.rivals;
  return role + " " + id.slice(1);
}
export function projection(m: Report) {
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
    800 / Math.max(1, right - left),
    480 / Math.max(1, bottom - top),
  );
  return {
    scale,
    x: (p: number) => 440 + (p - (left + right) / 2) * scale,
    y: (p: number) => 280 + (p - (top + bottom) / 2) * scale,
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
