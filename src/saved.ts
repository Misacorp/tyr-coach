import { parseReports, type Report } from "./report.ts";

// Matches that were opened here stay in this browser and nowhere else. They
// are compressed, about a quarter of a megabyte each.
const place = "tyr-coach",
  shelf = "matches",
  // A hundred matches take about half a second to load.
  limit = 100,
  patience = 3000;
type Row = { id: string; data: ArrayBuffer };

const done = <T>(ask: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    ask.onsuccess = () => resolve(ask.result);
    ask.onerror = () => reject(ask.error);
  });
async function use<T>(
  mode: IDBTransactionMode,
  work: (rows: IDBObjectStore) => Promise<T>,
) {
  const ask = indexedDB.open(place, 1);
  ask.onupgradeneeded = () =>
    ask.result.createObjectStore(shelf, { keyPath: "id" });
  const db = await done(ask);
  try {
    const step = db.transaction(shelf, mode);
    const finished = new Promise<void>((resolve, reject) => {
      step.oncomplete = () => resolve();
      step.onabort = () => reject(step.error);
    });
    // Without this a full disk would count as an error nobody handled.
    finished.catch(() => {});
    const answer = await work(step.objectStore(shelf));
    await finished;
    return answer;
  } finally {
    db.close();
  }
}
const pass = (data: BodyInit, through: ReadableWritablePair) =>
  new Response(new Response(data).body!.pipeThrough(through));

/** Only matches with a date can be told apart later. */
export const savable = (m: Report) => !!m.played && !!m.roster;

export async function save(matches: Report[]) {
  const rows: Row[] = [];
  for (const m of matches.filter(savable))
    rows.push({
      id: m.played!,
      data: await pass(
        JSON.stringify({ version: 2, matches: [m] }),
        new CompressionStream("gzip"),
      ).arrayBuffer(),
    });
  if (!rows.length) return;
  await use("readwrite", async (store) => {
    for (const row of rows) store.put(row);
    // The keys are dates, so the first ones are the oldest matches.
    const ids = await done(store.getAllKeys());
    for (const id of ids.slice(0, -limit)) store.delete(id);
  });
}

/** Everything saved here. What this version cannot read is only counted. */
export async function recall() {
  const reports: Report[] = [];
  let unread = 0;
  try {
    const rows: Row[] = await Promise.race([
      use("readonly", (store) => done(store.getAll())),
      new Promise<never>((_, reject) => setTimeout(reject, patience)),
    ]);
    for (const { data } of rows)
      try {
        // Stored data gets the same checks as a file.
        const text = pass(data, new DecompressionStream("gzip")).text();
        reports.push(parseReports(await text)[0]);
      } catch {
        unread++;
      }
  } catch {
    // Storage can be off, for example inside another site.
  }
  return { reports, unread };
}

export const forget = () =>
  use("readwrite", async (store) => void store.clear());
