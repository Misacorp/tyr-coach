import type { Report } from "./report.ts";

// Entirely fictional. Two allies peel east while a compact opposing group
// crosses the centre. Coordinates in metres, all clocks in replay seconds.
const durationS = 234;
const tanks = [
  "Ranger",
  "Valor",
  "Ark",
  "Phantom",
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

export const example: Report = {
  version: 1,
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
