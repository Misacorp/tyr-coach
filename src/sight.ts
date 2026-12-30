import { model, type Tank } from "./tanks.ts";
import type { Report } from "./report.ts";

// Sight v1. The two circles that the game draws around a tank. Checked with 726
// moments in which an opponent was spotted: docs/replays.md#sight.
/** Metres that every tank can see. From the game's data, not the recording. */
export const vision = 400;
// Camouflage in percent, from the game's data of build 43446.
const usual: Record<Tank, number> = {
  Alecto: 32,
  Arbalest: 9,
  Ark: 26,
  Atlas: 0,
  Fortis: 7,
  Fuse: 45,
  Helio: 5,
  Ikarus: 42,
  Kestrel: 39,
  Maul: 6,
  Parallax: 25,
  Phantom: 37,
  Pyre: 20,
  Ranger: 23,
  Rook: 21,
  Seeker: 34,
  Tempest: 21,
  Terrapin: 2,
  Tricera: 4,
  Valor: 24,
};

/** How close an opponent must be to spot this tank right after its shot, before
 * talents. See docs/replays.md#sight. */
export const loudWithin = (tank: Tank | null) =>
  vision * (1 - Math.max(0, (tank ? usual[tank] : 0) * 0.6 - 15) / 100);

/** How close an opponent must be to spot this tank, in metres. Without the
 * recorded value it is what this tank has before talents and shots. */
export function spottedWithin(m: Report, id: string, t: number) {
  const row = m.camo?.findLast((c) => c.player === id && c.t <= t);
  const tank = model(m, id);
  const camo = row?.value ?? (tank && usual[tank]);
  if (camo === undefined) return;
  return { range: vision * (1 - camo / 100), exact: !!row };
}
