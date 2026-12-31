import { useEffect, useState } from "react";
import { msg } from "./messages";
import { beNobody, bePlayer, findPlayers, type Player } from "./online";
import { Button } from "./ui/Button";
import { Search } from "./ui/Search";
import s from "./settings.module.css";
type Props = {
  // Back to the player from before, if there is one.
  keep?: () => void;
  // Has said already that the name is not in the list.
  nobody?: boolean;
};
/** Use when somebody who is signed in says which player they are. */
export function PlayerChoice({ keep, nobody }: Props) {
  const [name, type] = useState("");
  const [players, show] = useState<Player[]>();
  const [failed, fail] = useState(false);
  const [busy, wait] = useState(false);
  const [tries, again] = useState(0);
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
  }, [name, tries]);
  async function choose(id?: number) {
    wait(true);
    try {
      await (id === undefined ? beNobody() : bePlayer(id));
      // Everything on the page belongs to the player from before.
      location.replace("/");
    } catch {
      wait(false);
      fail(true);
    }
  }
  return (
    <div
      className={s.choice}
      onKeyDown={(e) => e.key === "Escape" && !name && keep?.()}
    >
      <Search
        label={msg.nameInGame}
        value={name}
        change={type}
        // Whoever pressed a button for this wants to type.
        focused={!!keep}
      />
      {failed && (
        <>
          <p role="alert">{msg.notNow}</p>
          <Button action={() => again(tries + 1)}>{msg.tryAgain}</Button>
        </>
      )}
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
      {!nobody && players && (
        <Button disabled={busy} action={() => choose()}>
          {msg.notHere}
        </Button>
      )}
      {keep && (
        <Button variant="quiet" action={keep}>
          {msg.keepPlayer}
        </Button>
      )}
    </div>
  );
}
