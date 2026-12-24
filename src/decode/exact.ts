// Exact rules that the match format depends on, taken from the Python decoder
// this one replaced. Plain JavaScript differs in each.

/** Compute allowance, so a hostile file ends in an error instead of a hang. */
const WORK = 100_000_000; // A real match needs under a million.
let work = WORK;
export function refill() {
  work = WORK;
}
export function spend(amount: number) {
  if ((work -= amount) < 0) throw new Error("Recording is too complex");
}

/** round(x, digits): half to even on the exact binary value. */
export function round(x: number, digits: number): number {
  if (!Number.isFinite(x)) return x;
  const scale = 10 ** digits;
  const scaled = x * scale;
  const low = Math.floor(scaled);
  // Far from a tie the product's own rounding error cannot matter.
  if (Math.abs(scaled) < 1e9 && Math.abs(scaled - low - 0.5) > 1e-5)
    return Math.round(scaled) / scale;
  // A double lies exactly between two decimals only if this is an odd integer.
  const half = x * 2 ** (digits + 1);
  if (Math.abs(half) < 2 ** 40 && Number.isInteger(half) && half % 2 !== 0) {
    const down = (half * 5 ** digits - 1) / 2;
    return (down % 2 === 0 ? down : down + 1) / scale;
  }
  return Number(x.toFixed(digits));
}

/** round(x) to an integer. Never returns negative zero. */
export function roundInt(x: number): number {
  if (!Number.isFinite(x)) throw new Error("Invalid measurement");
  const low = Math.floor(x);
  const rest = x - low;
  const up = rest > 0.5 || (rest === 0.5 && low % 2 !== 0);
  return (up ? low + 1 : low) + 0;
}

/** x % y with the sign of y. */
export function mod(x: number, y: number): number {
  const rest = x % y;
  if (rest === 0) return 0;
  return rest < 0 !== y < 0 ? rest + y : rest;
}

const blank =
  /[\t-\r\x1c- \x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/;
/** strip(). trim() removes a slightly different set of characters. */
export function strip(text: string, drop = blank): string {
  let from = 0;
  let to = text.length;
  while (from < to && drop.test(text[from])) from++;
  while (to > from && drop.test(text[to - 1])) to--;
  return text.slice(from, to);
}

/** Equal results exactly when two names differ only in case. */
export function casefold(text: string): string {
  let result = "";
  for (const c of text)
    result += c === "ı" ? c : c === "ẞ" ? "ss" : c.toUpperCase().toLowerCase();
  return result;
}

/** Order by code point. The default order compares UTF-16 units. */
export function compareText(a: string, b: string): number {
  for (let i = 0; i < a.length && i < b.length; i++) {
    if (a[i] === b[i]) continue;
    const [x, y] = [a.charCodeAt(i), b.charCodeAt(i)];
    // Surrogates stand for code points above every other unit.
    const [high, other] = [
      x >= 0xd800 && x < 0xe000,
      y >= 0xd800 && y < 0xe000,
    ];
    return high === other ? x - y : high ? 1 : -1;
  }
  return a.length - b.length;
}

/** bisect_right over rows, by the number that `at` picks. */
export function after<T>(rows: T[], t: number, at: (row: T) => number): number {
  let low = 0;
  let high = rows.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (t < at(rows[middle])) high = middle;
    else low = middle + 1;
  }
  return low;
}

/** min(rows, key=score): the first of equals, or undefined without rows. */
export function least<T>(
  rows: Iterable<T>,
  score: (row: T) => number,
): T | undefined {
  let best: T | undefined;
  let lowest = 0;
  for (const row of rows) {
    const value = score(row);
    if (best === undefined || value < lowest) [best, lowest] = [row, value];
  }
  return best;
}

export function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const rows = map.get(key);
  if (rows) rows.push(value);
  else map.set(key, [value]);
}

export function addTo<K, V>(map: Map<K, Set<V>>, key: K, value: V) {
  const values = map.get(key);
  if (values) values.add(value);
  else map.set(key, new Set([value]));
}
