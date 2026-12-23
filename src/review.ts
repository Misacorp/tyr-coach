import { position, type Match } from "./analysis.ts";

// A retrospective comparison, never a claim about damage attribution or intent.
// Use the last replicated value at each boundary, including healing.
export function compareHealth(
  match: Match,
  team: number,
  start: number,
  end: number,
) {
  if (!(0 <= start && start < end && end <= match.durationS)) return;
  const teams = new Set(match.players.map((p) => p.team));
  if (teams.size !== 2 || !teams.delete(team)) return;
  const opponent = [...teams][0];
  function side(id: number) {
    const at = (t: number) =>
      match.teamHealth.findLast((row) => row.team === id && row.t <= t)?.hp;
    const before = at(start),
      after = at(end);
    if (before === undefined || after === undefined || before <= 0) return;
    const victims = new Set(
      match.players.filter((p) => p.team === id).map((p) => p.id),
    );
    const deaths = match.deaths.filter(
      (d) => d.t > start && d.t <= end && victims.has(d.victim),
    ).length;
    return { before, after, netLoss: before - after, deaths };
  }
  const ours = side(team),
    theirs = side(opponent);
  if (!ours || !theirs) return;
  return {
    rule: "team-health-v1",
    start,
    end,
    ours,
    theirs,
    relativeLoss: ours.netLoss - theirs.netLoss,
  };
}

// Flag a window for discussion, even when the kill count looked favourable.
// Never compare the terminal collapse with an opening exchange.
export function reviewWindow(match: Match, team: number) {
  let best: ReturnType<typeof compareHealth>;
  const until = Math.min(
    match.durationS,
    ...match.teamHealth
      .filter(
        (r) =>
          r.hp === 0 &&
          r.t > 0 &&
          match.teamHealth.some(
            (v) => v.team === r.team && v.t < r.t && v.hp > 0,
          ),
      )
      .map((r) => r.t),
  );
  for (let start = 0; start + 30 < until; start++) {
    const candidate = compareHealth(match, team, start, start + 30);
    if (
      candidate &&
      candidate.ours.netLoss > 0 &&
      candidate.relativeLoss > (best?.relativeLoss ?? 0)
    )
      best = candidate;
  }
  return best;
}

export function deathPoint(match: Match, death: Match["deaths"][number]) {
  if (death.x !== null && death.y !== null)
    return { source: "event", x: death.x, y: death.y, t: death.t };
  const player = match.players.find((p) => p.id === death.victim);
  const recent = player && position(player.positions, death.t);
  return (
    recent && { source: "last-observed", x: recent.x, y: recent.y, t: recent.t }
  );
}
