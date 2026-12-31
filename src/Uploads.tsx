import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import type { Brief } from "./brief";
import { mapName, msg, stamp, when } from "./messages";
import { Sure } from "./Sure";
import { Button } from "./ui/Button";
import { UploadLink } from "./UploadLink";
import { type Sending, sending, type Sent, takeBack } from "./uploads";
import s from "./settings.module.css";
type Props = {
  // The match in a recording, if the app has loaded it.
  recorded?: (hash: string) => Brief | undefined;
};
/** Use when a player looks after their upload link and what they sent. */
export function Uploads({ recorded }: Props) {
  const [now, know] = useState<Sending>();
  const [failed, fail] = useState(false);
  const [sure, ask] = useState("");
  const [making, make] = useState(false);
  const [all, show] = useState(false);
  useEffect(() => {
    sending().then(know, () => fail(true));
  }, []);
  async function remove(hash: string) {
    fail(false);
    try {
      await takeBack(hash);
      // The match may be on every page.
      location.reload();
    } catch {
      fail(true);
    }
  }
  function titleOf({ hash, at, read }: Sent) {
    const b = recorded?.(hash);
    const sent = msg.receivedAt(stamp(new Date(at)));
    if (!read) return [msg.notRead, sent];
    return b
      ? [msg.drove(b.tank ?? msg.unknownTank, mapName(b.map)), when(b)]
      : [sent];
  }
  const link = now?.link;
  // Most players only read. They need not know that there is more.
  if (!link && !failed) return null;
  const sent = now?.sent ?? [];
  // The others are in the list of matches.
  const shown = all ? sent : sent.filter((one) => !one.read);
  return (
    <section className={s.card}>
      <h3>{msg.uploads}</h3>
      {!link ? null : link.blocked ? (
        <p>{msg.uploadsOff}</p>
      ) : (
        <>
          <p>{msg.sendsAs(link.name, stamp(new Date(link.made)))}</p>
          {making ? (
            <UploadLink name={link.name} again />
          ) : (
            <Button action={() => make(true)}>{msg.replaceLink}</Button>
          )}
        </>
      )}
      {failed && <p role="alert">{msg.notNow}</p>}
      {shown.length > 0 && (
        <ul className={s.sent}>
          {shown.map((one) => (
            <li key={one.hash}>
              <span>{titleOf(one).join(msg.separator)}</span>
              {sure === one.hash ? (
                <Sure
                  label={msg.takeBack}
                  text={msg.takeBackSure}
                  yes={msg.takeBackYes}
                  answer={(yes) => (yes ? remove(one.hash) : ask(""))}
                />
              ) : (
                <Button
                  variant="small"
                  label={msg.takeBack}
                  action={() => ask(one.hash)}
                >
                  <Trash2 size={14} />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {sent.some((one) => one.read) && (
        <Button variant="quiet" open={all} action={() => show(!all)}>
          {all ? msg.hideSent : msg.showSent}
        </Button>
      )}
    </section>
  );
}
