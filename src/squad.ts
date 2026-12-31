import { rises } from "./decode/heals.ts";
import type { Report } from "./report.ts";
import { scored, shotSummary } from "./shots.ts";
import { model, type Tank } from "./tanks.ts";

// Squad v4. What friends who play together did in one match, for the averages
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
  // Health that shells of this player gave to others. Unknown in reports from
  // before that was read.
  healed: number | null;
  // Health this player got back, from anywhere.
  regained: number;
  // Meters on the ground. Missing in briefs from before this was counted.
  driven?: number;
  // Tanks this player destroyed after a squadmate did most of the damage.
  finished: string[];
  // How often an opponent hit this player, and how often each squadmate hit
  // that opponent soon after.
  struck: number;
  backed: Record<string, number>;
};
/** Assist without the health given to others, which the game counts as assist
 * as well. Unknown for a healer whose report does not say who healed. Some
 * healing has no known source, so a little of it may be left. */
export function spottingOf({
  assist,
  healed,
  tank,
}: Pick<Mate, "assist" | "healed" | "tank">) {
  if (assist === null || (healed === null && tank === "Valor")) return null;
  return Math.max(0, assist - (healed ?? 0));
}
/** Health that a player gave to others, if the report knows it. */
export const healedBy = (m: Report, id: string) =>
  m.heals
    ? m.heals.reduce((sum, h) => sum + (h.healer === id ? h.amount : 0), 0)
    : null;
/** The seconds in which the squad did the most damage together. */
export type Burst = {
  t: number;
  // Until its last hit, so at most `burstS`.
  lasts: number;
  amount: number;
  // Opponents that the squad destroyed in it.
  destroyed: number;
  // Who did the most in it.
  by: string;
};
export type Squad = {
  // Nobody can still have fallen after the recording stopped.
  whole: boolean;
  // Who did the first damage of the squad.
  opened: string | null;
  openedAt: number | null;
  // Nothing without two of them in it.
  burst: Burst | null;
  mates: Mate[];
};

const together = 10;
const burstS = 20;

/** The way of a tank in meters. A tank that stands still trembles a little, so
 * only a step of a meter counts. A longer one than any tank can make at once is
 * an error in the recording. */
export function driven(positions: Report["players"][number]["positions"]) {
  let [last] = positions;
  let sum = 0;
  for (const p of positions) {
    const step = Math.hypot(p.x - last.x, p.y - last.y);
    if (step < 1) continue;
    if (step <= 50) sum += step;
    last = p;
  }
  return Math.round(sum);
}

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
  function burst(): Burst | null {
    let best: Burst | null = null;
    for (const { t } of ours) {
      const during = (x: { t: number }) => x.t >= t && x.t <= t + burstS;
      const hits = ours.filter(during);
      const by = new Map<string, number>();
      for (const h of hits)
        by.set(h.shooter!, (by.get(h.shooter!) ?? 0) + h.amount);
      const amount = [...by.values()].reduce((a, b) => a + b, 0);
      if (by.size < 2 || amount <= (best?.amount ?? 0)) continue;
      const [[top]] = [...by].sort(([, a], [, b]) => b - a);
      const destroyed = m.deaths.filter(
        (d) => during(d) && members.includes(d.killer!) && foes.has(d.victim),
      ).length;
      best = {
        t,
        lasts: hits.at(-1)!.t - t,
        amount,
        destroyed,
        by: name(top),
      };
    }
    return best;
  }
  /** Who hit an opponent soon after that one hit this player. */
  function backing(id: string) {
    const against = m.hits!.filter(
      (h) => h.victim === id && h.shooter && foes.has(h.shooter),
    );
    const backed: Record<string, number> = {};
    for (const h of against)
      for (const other of members)
        if (
          other !== id &&
          ours.some(
            (o) =>
              o.shooter === other &&
              o.victim === h.shooter &&
              o.t >= h.t &&
              o.t <= h.t + together,
          )
        )
          backed[name(other)] = (backed[name(other)] ?? 0) + 1;
    return { struck: against.length, backed };
  }
  const back = rises(m.health ?? []);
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
      healed: healedBy(m, id),
      regained: sum(back.filter((h) => h.player === id)),
      driven: driven(player.positions),
      finished: m.deaths.flatMap((d) => {
        if (d.killer !== id || !foes.has(d.victim)) return [];
        const helper = most(d.victim, d.t);
        return helper && others.includes(helper) ? [name(helper)] : [];
      }),
      ...backing(id),
    };
  });
  return {
    whole:
      m.scoreboard === "present" || mates.every((mate) => mate.fell !== null),
    opened: ours.length ? name(ours[0].shooter!) : null,
    openedAt: ours[0]?.t ?? null,
    burst: burst(),
    mates,
  };
}
