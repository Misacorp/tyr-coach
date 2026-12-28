// Prints what the loaded matches say about every tip, using the shipped rules.
// Run again whenever matches are added. Reasons live in docs/replays.md.
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { recordings } from "../platform/local/ask.ts";
import { findings } from "../src/advice.ts";
import { contact, strayed } from "../src/alone.ts";
import { position, spacing } from "../src/analysis.ts";
import { ourSide } from "../src/data.ts";
import { spottedAt } from "../src/exposure.ts";
import { headingAt } from "../src/headings.ts";
import { knownTo, metres } from "../src/known.ts";
import { extra, localOdds } from "../src/odds.ts";
import { pointed } from "../src/pincer.ts";
import { shellsAt, turn } from "../src/received.ts";
import { parseReports } from "../src/report.ts";
import { returnFire, shotView } from "../src/shots.ts";
import { model, tanks } from "../src/tanks.ts";

const armored = ["Atlas", "Fortis", "Helio", "Maul", "Pyre", "Rook", "Tricera"];
const mean = (list) => list.reduce((n, x) => n + x, 0) / list.length;

/** Every player with what the comparisons below need. */
function people(matches) {
  return matches.flatMap((m) =>
    m.players.flatMap((p) => {
      const full = Math.max(
        0,
        ...m.health.filter((h) => h.player === p.id).map((h) => h.hp),
      );
      if (!full) return [];
      const death = m.deaths.find((d) => d.victim === p.id)?.t ?? Infinity;
      const hits = m.hits.filter((h) => h.victim === p.id);
      const after = (from, to) => ({
        lost:
          hits
            .filter((h) => h.t > from && h.t <= to)
            .reduce((n, h) => n + h.amount, 0) / full,
        died: death > from && death <= to,
      });
      const ours = p.team === ourSide(m);
      return [{ m, id: p.id, tank: model(m, p.id), ours, death, hits, after }];
    }),
  );
}
const samples = (p, step, tail) => {
  const list = [];
  for (let t = 30; t < Math.min(p.death, p.m.durationS - tail); t += step)
    list.push(t);
  return list;
};

// Each comparison: the group a tip is about, then the group to hold it against.
const comparisons = {
  "Outnumbered: next 20 s, two or more extra opponents near / even": (all) => {
    const [bad, even] = [[], []];
    for (const p of all.filter((x) => x.ours))
      for (const t of samples(p, 10, 20)) {
        const odds = localOdds(p.m, p.id, t);
        if (!odds) continue;
        if (odds.theirs - odds.ours >= extra) bad.push(p.after(t, t + 20));
        else if (odds.theirs && odds.theirs <= odds.ours)
          even.push(p.after(t, t + 20));
      }
    return [bad, even];
  },
  "Two guns on a tank for a second, no hit for 8 s: next 20 s, from sides 60° apart / under 40°":
    (all) => {
      const [two, one] = [[], []];
      for (const p of all.filter((x) => x.ours))
        for (let t = 20; t < Math.min(p.death, p.m.durationS - 21); t++) {
          if (p.hits.some((h) => h.t <= t + 1 && h.t > t - 7)) continue;
          const { guns, angle } = pointed(p.m, p.id, t);
          if (guns.length < 2) continue;
          if (angle >= 60) two.push(p.after(t + 1, t + 21));
          else if (angle < 40) one.push(p.after(t + 1, t + 21));
          t += 15;
        }
      return [two, one];
    },
  "Break line of sight: 10 to 40 s after a first hit, hidden again / still spotted":
    (all) => {
      const [hidden, seen] = [[], []];
      for (const p of all) {
        let last = -99;
        for (const { t } of p.hits) {
          const first = t - last >= 20;
          last = t;
          if (!first || p.death < t + 10 || t + 20 > p.m.durationS) continue;
          const status = spottedAt(p.m, p.id, t + 10);
          if (status !== null)
            (status ? seen : hidden).push(p.after(t + 10, t + 40));
        }
      }
      return [hidden, seen];
    },
  ...Object.fromEntries(
    [
      ["light tanks", (t) => tanks[t]?.[0] === "light"],
      ["other tanks", (t) => t && tanks[t][0] !== "light"],
    ].map(([name, fits]) => [
      "Fought alone, " +
        name +
        ": next 20 s while spotted with a known opponent within 200 m, nobody within 150 m / somebody",
      (all) => {
        const [alone, near] = [[], []];
        for (const p of all.filter((x) => fits(x.tank)))
          for (const t of samples(p, 10, 20)) {
            const gap = spacing(p.m, p.id, t);
            if (gap === null || gap === undefined) continue;
            if (spottedAt(p.m, p.id, t) !== true) continue;
            const track = p.m.players.find((x) => x.id === p.id).positions;
            const me = position(track, t);
            const known = knownTo(p.m, p.id, t, 5);
            if (!known.some((at) => metres(at, me) <= 200)) continue;
            (gap > 150 ? alone : near).push(p.after(t, t + 20));
          }
        return [alone, near];
      },
    ]),
  ),
  "Took a flank alone: 45 s after a tank was found that had left its team before the first contact / that had not":
    (all) => {
      const [solo, team] = [[], []];
      for (const p of all.filter((x) => x.ours)) {
        const t = contact(p.m, p.m.players.find((x) => x.id === p.id).team);
        const found = p.m.spotted.find(
          (s) => s.player === p.id && s.seen && s.t > t && s.t <= t + 60,
        )?.t;
        if (found === undefined || p.death <= found) continue;
        const side = strayed(p.m, p.id) ? solo : team;
        side.push(p.after(found, found + 45));
      }
      return [solo, team];
    },
  "The shot gave you away: 20 s after a hit from hiding with a known opponent within 200 m, spotted within a second / not":
    (all) => {
      const [seen, hidden] = [[], []];
      for (const p of all.filter((x) => x.ours)) {
        const track = p.m.players.find((x) => x.id === p.id).positions;
        for (const { shooter, source, fired: t } of p.m.hits) {
          if (shooter !== p.id || source !== "shell") continue;
          const view = shotView(p.m, p.id, t);
          const me = position(track, t);
          if (!me || !["hidden", "revealed"].includes(view)) continue;
          const known = knownTo(p.m, p.id, t, 5);
          if (!known.some((at) => metres(at, me) <= 200)) continue;
          (view === "revealed" ? seen : hidden).push(p.after(t, t + 20));
        }
      }
      return [seen, hidden];
    },
  "Turned toward the fire: later shells on the front / not": (all) => {
    const [front, other] = [[], []];
    for (const p of all.filter((x) => armored.includes(x.tank))) {
      const shells = shellsAt(p.m, p.id).filter((h) => h.side !== null);
      for (const [i, a] of shells.entries()) {
        const same = (h) => turn(h.heading, a.heading) <= 45;
        const before = shells[i - 1];
        if (Math.abs(a.side) <= 45 || p.death <= a.t + 5) continue;
        if (before && a.t - before.t < 20 && same(before)) continue;
        const later = shells.filter(
          (h) => h.t - a.t > 1.5 && h.t - a.t <= 25 && same(h),
        );
        if (!later.length) continue;
        const full = Math.max(
          ...p.m.health.filter((h) => h.player === p.id).map((h) => h.hp),
        );
        const lost = later.reduce((n, h) => n + h.amount, 0) / full;
        const turnedIn = later.every((h) => Math.abs(h.side) <= 45);
        (turnedIn ? front : other).push({ lost, died: p.death <= a.t + 25 });
      }
    }
    return [front, other];
  },
  // Candidates that use directions. Not tips yet: docs/replays.md.
  "Gun away at the first shell: next 20 s, over 60° off / within 30°": (
    all,
  ) => {
    const [away, ready] = [[], []];
    for (const { p, shell, off } of surprises(all, "gun", 0)) {
      if (off > 60) away.push(p.after(shell.t, shell.t + 20));
      else if (off <= 30) ready.push(p.after(shell.t, shell.t + 20));
    }
    return [away, ready];
  },
  "Front to the shooter 5 s after the first shell, strong fronts: next 20 s, yes / no":
    (all) => {
      const [front, other] = [[], []];
      const heavy = all.filter((p) => armored.includes(p.tank));
      for (const { p, shell, off } of surprises(heavy, "hull", 5))
        (off <= 60 ? front : other).push(p.after(shell.t + 5, shell.t + 25));
      return [front, other];
    },
};

/** Every first shell in 20 seconds, and how far hull or gun pointed away from
 * where it came from, `later` seconds after it. */
function surprises(all, part, later) {
  return all.flatMap((p) =>
    shellsAt(p.m, p.id).flatMap((shell, i, list) => {
      const t = shell.t + later;
      if (i && shell.t - list[i - 1].t < 20) return [];
      if (p.death <= t || t + 20 > p.m.durationS) return [];
      const pointed = headingAt(p.m, p.id, t);
      if (!pointed) return [];
      return { p, shell, off: turn(pointed[part], shell.heading + 180) };
    }),
  );
}

export function evidence(matches) {
  const usable = matches.filter((m) => m.hits && m.health);
  const all = people(usable);
  const percent = (list, key) =>
    list.length ? Math.round(100 * mean(list.map((x) => +x[key]))) + "%" : "—";
  const compared = Object.entries(comparisons).map(([name, run]) => {
    const [a, b] = run(all);
    return [
      name,
      [a, b].map((x) => percent(x, "lost")).join(" / "),
      [a, b].map((x) => percent(x, "died")).join(" / "),
      a.length + " / " + b.length,
    ];
  });
  const back = all.map((p) => returnFire(p.m, p.id));
  const cost = ["hidden", "seen"].map((key) => back.flatMap((b) => b[key]));
  const found = all.map((p) => [p, findings(p.m, p.id)]);
  const kinds = [...new Set(found.flatMap(([, f]) => f.map((x) => x.kind)))];
  return {
    matches: usable.length,
    players: all.length,
    compared,
    cost: cost.map((x) => (x.length ? Math.round(mean(x)) : null)),
    shots: cost.map((x) => x.length),
    tips: kinds.sort().map((kind) => {
      const own = found.filter(([, f]) => f.some((x) => x.kind === kind));
      return [
        kind,
        own.length,
        own
          .filter(([p]) => p.id === p.m.squadSuggestion.host)
          .map(([p]) => "#" + p.m.number)
          .join(" "),
      ];
    }),
  };
}

export function page(result) {
  const table = (head, rows) =>
    [head, head.map(() => "---"), ...rows]
      .map((row) => "| " + row.join(" | ") + " |")
      .join("\n");
  const [hidden, seen] = result.cost.map((x) => x ?? "—");
  return [
    "# What the matches say about each tip",
    `${result.matches} matches, ${result.players} players. Links, not proof of cause. Groups under about 50 can turn around with more matches.`,
    table(
      ["Comparison", "Health lost", "Died", "Cases"],
      [
        ...result.compared,
        [
          "Fired from hiding: health points lost in 10 s after a hidden hit / a spotted hit",
          hidden + " / " + seen,
          "",
          result.shots.join(" / "),
        ],
      ],
    ),
    table(["Tip", "Players with it", "Your matches"], result.tips),
    result.matches < 50
      ? `Chases: run the trial again at 50 matches, ${50 - result.matches} to go.`
      : "Chases: enough matches to run the trial again.",
    "",
  ].join("\n\n");
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
) {
  const input = realpathSync(process.argv[2]);
  const text = page(evidence(parseReports(readFileSync(input, "utf8"))));
  if (process.argv[3] === "--save") {
    const folder = recordings(dirname(input), "");
    writeFileSync(join(folder, "Evidence.md"), text, { mode: 0o600 });
  } else console.log(text);
}
