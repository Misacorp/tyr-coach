import { position, type Match } from "./analysis.ts";

export function deathPoint(match: Match, death: Match["deaths"][number]) {
  if (death.x !== null && death.y !== null)
    return { source: "event", x: death.x, y: death.y, t: death.t };
  const player = match.players.find((p) => p.id === death.victim);
  const recent = player && position(player.positions, death.t);
  return (
    recent && { source: "last-observed", x: recent.x, y: recent.y, t: recent.t }
  );
}
