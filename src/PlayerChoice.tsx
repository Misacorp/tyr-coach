import { useEffect, useState } from "react";
import { msg } from "./messages";
import { bePlayer, findPlayers, type Player } from "./online";
import { Button } from "./ui/Button";
import { Search } from "./ui/Search";
import s from "./settings.module.css";
/** Use when somebody who is signed in says which player they are. */
export function PlayerChoice() {
  const [name, type] = useState("");
  const [players, show] = useState<Player[]>();
  const [failed, fail] = useState(false);
  const [busy, wait] = useState(false);
  useEffect(() => {
    let over = false;
    const timer = window.setTimeout(
      () =>
        findPlayers(name).then(
          (found) => {
            if (over) return;
            fail(false);
            show(found);
          },
          () => over || fail(true),
        ),
      // Not for each letter. The first list needs no letters.
      name ? 250 : 0,
    );
    return () => {
      over = true;
      window.clearTimeout(timer);
    };
  }, [name]);
  async function choose(id: number) {
    wait(true);
    try {
      await bePlayer(id);
      // Everything on the page belongs to the player from before.
      location.replace("/");
    } catch {
      wait(false);
      fail(true);
    }
  }
  return (
    <div className={s.choice}>
      <Search label={msg.nameInGame} value={name} change={type} />
      {failed && <p role="alert">{msg.notNow}</p>}
      {players?.length === 0 && <p role="status">{msg.nobody}</p>}
      <ul>
        {players?.map((p) => (
          <li key={p.id}>
            <Button variant="row" disabled={busy} action={() => choose(p.id)}>
              <b>{p.name}</b>
              <small>{msg.recordings(p.seen)}</small>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
