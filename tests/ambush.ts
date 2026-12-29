import { example } from "../src/example.ts";
import type { Report } from "../src/report.ts";

type Hit = NonNullable<Report["hits"]>[number];
/** A shell that lands half a second later. */
export const shell = (
  fired: number,
  shooter: string,
  victim: string,
  amount: number,
): Hit => ({
  t: fired + 0.5,
  victim,
  amount,
  shooter,
  x: 0,
  y: 0,
  source: "shell",
  fired,
  heading: null,
  side: null,
});
/** The player hides beside four teammates, 150 m from the only opponent, and is
 * spotted at 20.5 s. */
export const match = (
  hits: Hit[],
  rest: Partial<Report> = {},
  far = 150,
): Report => {
  const xs = [0, -20, -40, -60, -80, far];
  return {
    ...example,
    durationS: 99,
    modules: [],
    blocked: [],
    missed: [],
    deaths: [],
    teamHealth: [],
    outcome: null,
    spotted: [
      { t: 0, player: "p1", seen: false },
      { t: 20.5, player: "p1", seen: true },
    ],
    health: xs.map((_, i) => ({ t: 0, player: "p" + (i + 1), hp: 1000 })),
    players: xs.map((x, i) => ({
      id: "p" + (i + 1),
      team: i < 5 ? 0 : 1,
      tank: null,
      damage: null,
      positions: Array.from({ length: 100 }, (_, t) => ({ t, x, y: 0 })),
    })),
    roster: Object.fromEntries(
      xs.map((_, i) => ["p" + (i + 1), { name: "N" + i, tank: "Fuse" }]),
    ),
    squadSuggestion: { ...example.squadSuggestion, host: "p1" },
    hits,
    ...rest,
  };
};
