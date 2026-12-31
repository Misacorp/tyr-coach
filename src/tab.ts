/** What this tab remembers until it is closed. A browser may keep nothing, for
 * example inside another site. Then it forgets, and nothing breaks. */
export const tab = {
  get(place: string) {
    try {
      return sessionStorage.getItem(place) ?? undefined;
    } catch {
      return undefined;
    }
  },
  /** Nothing instead of a value forgets it. */
  set(place: string, value?: string) {
    try {
      if (value === undefined) sessionStorage.removeItem(place);
      else sessionStorage.setItem(place, value);
    } catch {
      // See above.
    }
  },
};
/** Set while somebody without a player uses the app all the same. */
export const nobody = "nobody";
