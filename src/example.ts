import type { Report } from "./report.ts";

// Entirely fictional. Two allies peel east while a compact opposing group
// crosses the centre. Coordinates in metres, all clocks in replay seconds.
const durationS = 234;
const tanks = [
  "Ranger",
  "Valor",
  "Ark",
  "Fuse",
  "Terrapin",
  "Seeker",
  "Ikarus",
  "Parallax",
];
const encounters = [
  [74, 13, 7],
  [109, 3, 10],
  [118, 5, 11],
  [126, 9, 1],
  [133, 4, 12],
  [157, 2, 15],
  [178, 15, 8],
  [190, 6, 14],
  [212, 7, 16],
  [221, 1, 12],
  [234, 8, 11],
];
const deaths = encounters.map(([t, victim, killer]) => ({
  t,
  victim: "p" + victim,
  killer: "p" + killer,
  x: null,
  y: null,
}));

const players = Array.from({ length: 16 }, (_, index) => {
  const id = "p" + (index + 1);
  const slot = index % 8;
  const team = index < 8 ? 0 : 1;
  const last = deaths.find((d) => d.victim === id)?.t ?? durationS;
  const dir = team === 0 ? 1 : -1;
  const lane = (slot - 3.5) * 55;
  const east = team === 0 && slot < 2;
  const targetX = east ? 276 - 52 * slot : team === 0 ? lane - 95 : lane * 0.56;
  const positions = Array.from({ length: last + 1 }, (_, t) => {
    const approach = Math.min(1, t / 96);
    const retreat = Math.max(0, (t - 128) / (durationS - 128));
    return {
      t,
      x: Math.round(
        lane * (1 - approach) +
          targetX * approach +
          15 * Math.sin(t / 13 + slot),
      ),
      y: Math.round(
        dir * (375 - approach * (east ? 409 : 320) + (slot % 3) * 29) +
          215 * retreat +
          12 * Math.cos(slot + t / 9),
      ),
    };
  });
  return {
    id,
    team,
    tank: tanks[slot],
    damage: [
      1800, 860, 420, 870, 610, 1560, 2030, 2450, 1200, 1520, 2150, 2650, 430,
      1970, 1370, 1710,
    ][index],
    positions,
    // Hulls follow the way driven, guns look at the centre.
    headings: positions.map((p, i) => {
      const next = positions[Math.min(i + 1, last)];
      const turn = (y: number, x: number) =>
        Math.round((Math.atan2(y, x) * 180) / Math.PI);
      return {
        t: p.t,
        hull: turn(next.y - p.y, next.x - p.x),
        gun: turn(-p.y, -p.x),
      };
    }),
  };
});

const teamHealth = [
  [0, 13000, 13000],
  [48, 12800, 12700],
  [74, 11500, 11000],
  [103, 10900, 10200],
  [109, 9700, 10100],
  [118, 8050, 10000],
  [126, 6950, 9280],
  [133, 5640, 9200],
  [157, 4530, 7830],
  [178, 3720, 5970],
  [190, 3060, 5380],
  [212, 1800, 4160],
  [221, 790, 3160],
  [234, 0, 2400],
].flatMap(([t, ours, theirs]) => [
  { t, team: 0, hp: ours },
  { t, team: 1, hp: theirs },
]);

// Three fictional hits lead up to every loss.
const hits = encounters
  .flatMap(([t, victim, killer]) =>
    [16, 7, 0].map((before, i) => {
      const from = players[killer - 1].positions[t - before];
      return {
        t: t - before,
        victim: "p" + victim,
        amount: [310, 290, 400][i],
        shooter: i === 1 ? null : "p" + killer,
        x: i === 1 ? null : from.x,
        y: i === 1 ? null : from.y,
        source: i === 1 ? null : ("shell" as const),
        fired: i === 1 ? null : t - before - 0.5,
        heading: i === 1 ? null : 90,
        side: i === 1 ? null : [80, 0, -20][i],
      };
    }),
  )
  .sort((a, b) => a.t - b.t);
const health = [
  ...players.map((p) => ({ t: 0, player: p.id, hp: 1000 })),
  ...hits.map((h) => ({
    t: h.t,
    player: h.victim,
    hp: { 310: 690, 290: 400, 400: 0 }[h.amount]!,
  })),
];

// Armor stops one more shell shortly before every loss.
const blocked = encounters
  .map(([t, victim, killer]) => {
    const from = players[killer - 1].positions[t - 12];
    return {
      t: t - 12,
      victim: "p" + victim,
      shooter: "p" + killer,
      x: from.x,
      y: from.y,
      fired: t - 12.5,
      heading: 90,
      side: 10,
    };
  })
  .sort((a, b) => a.t - b.t);

// The shell before that one lands beside the tank.
const missed = blocked.map(({ t, victim, shooter, x, y, fired }) => {
  const target = players.find((p) => p.id === victim)!.positions[t - 4];
  return {
    t: t - 4,
    shooter,
    x,
    y,
    fired: fired - 4,
    endX: target.x + 12,
    endY: target.y + 12,
  };
});

// The first hit of each exchange breaks a part for a few seconds.
const modules = hits
  .filter((h) => h.amount === 310)
  .map((h, i) => ({
    t: h.t,
    end: h.t + 6,
    player: h.victim,
    module: (["track", "engine", "gun"] as const)[i % 3],
    shooter: h.shooter,
    x: h.x,
    y: h.y,
  }));

// Opponents stay spotted. Allies are spotted shortly before their first hit.
const spotted = [
  ...players.map((p) => ({ t: 0, player: p.id, seen: p.team === 1 })),
  ...encounters
    .filter(([, victim]) => victim <= 8)
    .map(([t, victim]) => ({ t: t - 20, player: "p" + victim, seen: true })),
];

export const example: Report = {
  spotted,
  health,
  hits,
  modules,
  blocked,
  missed,
  version: 1,
  roster: Object.fromEntries(
    players.map((p, index) => [
      p.id,
      {
        name: [
          "Finch",
          "Rowan",
          "Nova",
          "Wren",
          "Sable",
          "Kite",
          "Rune",
          "Pine",
          "Flint",
          "Dawn",
          "Sage",
          "Frost",
          "Lake",
          "Vale",
          "Leaf",
          "Dusk",
        ][index],
        tank: tanks[index % 8],
      },
    ]),
  ),
  number: 1,
  scoreboard: "present",
  outcome: "loss",
  build: 0,
  map: "Northbank",
  durationS,
  players,
  deaths,
  teamHealth,
  squadSuggestion: {
    host: "p1",
    members: ["p1", "p2"],
    source: "party",
    needsReview: false,
  },
};
