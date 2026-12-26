import type { Report } from "./report.ts";
import { scored, shotSummary } from "./shots.ts";
import { model, type Tank } from "./tanks.ts";

// Squad v1. What friends who play together did in one match, for the averages
// of a session. See docs/replays.md#squad-sessions.
export type Mate = {
  name: string;
  // Whoever the summary is for.
  you: boolean;
  tank: Tank | null;
  // From the scoreboard, so missing when the recording stopped before it.
  damage: number | null;
  assist: number | null;
  blocked: number | null;
  // The second at which the tank was lost, if the recording shows it.
  fell: number | null;
  // Damage in the recording, and how much of it hit what a squadmate hit too.
  dealt: number;
  shared: number;
  // Damage dealt after everybody else in the squad fell.
  alone: number;
  // Damage of squadmates to tanks that could not move because of this player.
  followed: number;
  // Tanks this player destroyed after a squadmate did most of the damage.
  finished: string[];
};
export type Squad = {
  // Nobody can still have fallen after the recording stopped.
  whole: boolean;
  // Who did the first damage of the squad.
  opened: string | null;
  mates: Mate[];
};

const together = 10;

/** Nothing for a player without a squad. */
export function squadOf(m: Report): Squad | null {
  const { host, members } = m.squadSuggestion;
  if (members.length < 2 || !m.roster || !m.hits) return null;
  const team = m.players.find((p) => p.id === host)!.team;
  const foes = new Set(
    m.players.filter((p) => p.team !== team).map((p) => p.id),
  );
  const name = (id: string) => m.roster![id].name;
  const fell = (id: string) => m.deaths.find((d) => d.victim === id)?.t ?? null;
  const hits = m.hits.filter((h) => h.shooter && foes.has(h.victim));
  const ours = hits.filter((h) => members.includes(h.shooter!));
  const sum = (list: { amount: number }[]) =>
    list.reduce((n, h) => n + h.amount, 0);

  /** Who did the most damage to a tank before it was destroyed. */
  function most(victim: string, until: number) {
    const by = new Map<string, number>();
    for (const h of hits)
      if (h.victim === victim && h.t <= until + 0.1)
        by.set(h.shooter!, (by.get(h.shooter!) ?? 0) + h.amount);
    return [...by].sort(([, a], [, b]) => b - a)[0]?.[0];
  }
  const mates = members.map((id): Mate => {
    const own = ours.filter((h) => h.shooter === id);
    const others = members.filter((other) => other !== id);
    const theirs = ours.filter((h) => h.shooter !== id);
    const falls = others.map(fell);
    const last = falls.every((t) => t !== null)
      ? Math.max(...(falls as number[]))
      : Infinity;
    const tracks = (m.modules ?? []).filter(
      (b) => b.module === "track" && b.shooter === id && foes.has(b.player),
    );
    const player = m.players.find((p) => p.id === id)!;
    const full = m.scoreboard === "present";
    return {
      name: name(id),
      you: id === host,
      tank: model(m, id) ?? null,
      damage: scored(m, id, shotSummary(m, id).dealt),
      assist: full ? (player.assist ?? null) : null,
      blocked: full ? (player.blocked ?? null) : null,
      fell: fell(id),
      dealt: sum(own),
      shared: sum(
        own.filter((h) =>
          theirs.some(
            (o) => o.victim === h.victim && Math.abs(o.t - h.t) <= together,
          ),
        ),
      ),
      alone: sum(own.filter((h) => h.t > last)),
      followed: sum(
        theirs.filter((h) =>
          tracks.some(
            (b) => b.player === h.victim && h.t > b.t && h.t <= b.end,
          ),
        ),
      ),
      finished: m.deaths.flatMap((d) => {
        if (d.killer !== id || !foes.has(d.victim)) return [];
        const helper = most(d.victim, d.t);
        return helper && others.includes(helper) ? [name(helper)] : [];
      }),
    };
  });
  return {
    whole:
      m.scoreboard === "present" || mates.every((mate) => mate.fell !== null),
    opened: ours.length ? name(ours[0].shooter!) : null,
    mates,
  };
}
