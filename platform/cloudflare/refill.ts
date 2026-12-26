import { briefOf } from "../../src/brief.ts";
import { seenBy } from "../../src/merge.ts";
import type { Report } from "../../src/report.ts";

/** SQL that makes the briefs of one report again, for everybody in it. The
 * table of seats knows who they are. The text holds the names of squadmates. */
export function refill(m: Report, person: string, hash: string) {
  const rows = m.players.map(({ id }) => {
    const brief = {
      ...briefOf(seenBy(m, id)),
      own: id === m.squadSuggestion.host,
    };
    const { played, tank } = brief;
    return { id, played, tank, brief: JSON.stringify(brief) };
  });
  const quoted = (text: string) => "'" + text.replaceAll("'", "''") + "'";
  return (
    "INSERT OR REPLACE INTO briefs " +
    "(player, at, person, hash, game, seat, own, played, tank, brief) " +
    "SELECT player, at, person, hash, game, seat, own, value ->> 'played', " +
    "value ->> 'tank', value ->> 'brief' FROM json_each(" +
    quoted(JSON.stringify(rows)) +
    ") JOIN seats ON seat = value ->> 'id' WHERE value ->> 'played' <> '' " +
    `AND person = ${quoted(person)} AND hash = ${quoted(hash)};\n`
  );
}
