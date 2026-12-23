import type { Match } from "../src/analysis.ts";
export const names = ["Misa", "Nora", "Otto"];
const routes = [
  [
    [134, 432],
    [238, 358],
    [314, 297],
    [395, 254],
    [504, 216],
    [548, 191],
  ],
  [
    [92, 391],
    [168, 315],
    [245, 292],
    [303, 246],
    [351, 218],
    [412, 166],
  ],
  [
    [178, 465],
    [213, 385],
    [277, 360],
    [308, 326],
    [349, 294],
    [394, 302],
  ],
];
export const duration = 150;
export const demo: Match = {
  version: 1,
  map: "Northbank",
  build: 0,
  durationS: duration,
  teamHealth: [],
  players: routes.map((r, i) => ({
    id: names[i],
    team: 1,
    tank: ["Ranger", "Valor", "Ark"][i],
    damage: null,
    positions: Array.from({ length: duration + 1 }, (_, t) => {
      const j = Math.min(4, Math.floor(t / 30)),
        f = t / 30 - j;
      const at = (k: number) => r[j][k] * (1 - f) + r[j + 1][k] * f;
      return { t, x: at(0), y: at(1) };
    }),
  })),
  deaths: [{ t: 147, victim: "Misa", killer: null, x: 544, y: 194 }],
};
