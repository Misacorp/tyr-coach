import type { Report } from "./report.ts";

// Original 24-unit map symbols. Class is chassis weight, not tactical role.
export const tanks = {
  Alecto: ["light", "M-9 7L-2 0L-9 -7M1 7L8 0L1 -7"],
  Fuse: ["light", "M3 -10L-7 1H0L-3 10L8 -2H1Z"],
  Ikarus: ["light", "M-10 5L0 -7L10 5L0 1ZM0 2V9"],
  Kestrel: ["light", "M-10 -6L0 3L10 -6M-7 3L0 9L7 3"],
  Phantom: ["light", "M-9 6V-1A9 9 0 0 1 9 -1V6L4 3L0 8L-4 3ZM-3 -2V0M3 -2V0"],
  Seeker: ["light", "M-9 0L0 -7L9 0L0 7ZM-1 0H1"],
  Arbalest: ["medium", "M-9 -4Q0 -11 9 -4M0 9V-8M-4 -1L0 -7L4 -1"],
  Ark: [
    "medium",
    "M0 -10V-4M0 4V10M-10 0H-4M4 0H10M7 0A7 7 0 1 1 -7 0A7 7 0 1 1 7 0",
  ],
  Parallax: ["medium", "M-8 0L0 -8L8 0M-8 9L0 1L8 9"],
  Pyre: ["medium", "M-1 -9Q8 -3 7 4Q4 11 -4 8Q-10 5 -5 -3L-2 1Z"],
  Ranger: ["medium", "M0 -9L8 8L0 4L-8 8Z"],
  Rook: ["medium", "M-8 8H8M-5 7V0L-9 -3V-8H-4V-4H4V-8H9V-3L5 0V7"],
  Tempest: ["medium", "M-8 -1A8 8 0 1 1 -5 7M-9 -7V0H-3"],
  Valor: ["medium", "M0 -7V7M-7 0H7"],
  Atlas: ["heavy", "M-9 6L0 -8L9 6ZM-3 6V1H3V6"],
  Fortis: ["heavy", "M0 -9L8 -5V1L0 9L-8 1V-5ZM0 -5V4"],
  Helio: ["heavy", "M-8 -7V7M8 -7V7M-3 -7V7M3 -7V7"],
  Maul: ["heavy", "M-8 -8H8V-2H-8ZM0 -1V9"],
  Terrapin: ["heavy", "M-9 6V0L-4 -7H4L9 0V6ZM-3 -6V5M3 -6V5"],
  Tricera: ["heavy", "M-9 -6L-5 3H5L9 -6M0 -9V9"],
} as const;
export type Tank = keyof typeof tanks;
export function isTank(value: unknown): value is Tank {
  return typeof value === "string" && Object.hasOwn(tanks, value);
}
// Never interpret old, build-sensitive scoreboard strings as display models.
export function model(m: Report, id: string): Tank | undefined {
  const name = m.roster?.[id]?.tank;
  return isTank(name) ? name : undefined;
}
