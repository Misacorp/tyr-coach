/** Whether this person asked for less motion, so that nothing plays by itself. */
export const still = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
