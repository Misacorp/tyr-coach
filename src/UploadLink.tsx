import { useEffect, useRef, useState } from "react";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import { Link } from "./ui/Link";
import { TextLine } from "./ui/TextLine";
import { dropCode, makeLink, uploader } from "./uploads";
import s from "./settings.module.css";
type Props = {
  // The player on screen, if the server knows one.
  name?: string;
  // From the owner's join link. Not needed the second time.
  code?: string;
  // There is a link already, and it will stop.
  again?: boolean;
  done?: () => void;
};
/** Use when a player gets a link for the uploader, which is shown once. */
export function UploadLink({ name = "", code, again, done }: Props) {
  const [player, type] = useState(name);
  const [link, show] = useState("");
  const [trouble, say] = useState("");
  const [busy, wait] = useState(false);
  const [copied, mark] = useState(false);
  const all = useRef<HTMLDivElement>(null);
  // The button that made it is gone. The first step comes before the link.
  useEffect(() => {
    if (link) all.current?.focus();
  }, [link]);
  async function make() {
    wait(true);
    say("");
    try {
      const made = await makeLink(player.trim(), code);
      if ("link" in made) {
        dropCode();
        show(made.link);
        done?.();
      } else
        say(
          made.trouble === "many"
            ? msg.tooMany
            : code
              ? msg.badCode
              : msg.notNow,
        );
    } catch {
      say(msg.notNow);
    }
    wait(false);
  }
  async function copy() {
    say("");
    try {
      await navigator.clipboard.writeText(link);
      mark(true);
    } catch {
      say(msg.notCopied);
    }
  }
  const [program, after] = msg.install;
  const connect = (
    <>
      <div className={s.copy}>
        {/* Not the field for the name with other words in it. */}
        <TextLine key="link" label={msg.uploadLink} value={link} />
        <Button variant={copied ? "regular" : "primary"} action={copy}>
          {copied ? msg.copied : msg.copy}
        </Button>
      </div>
      <p>{msg.connect}</p>
      <p className={s.note}>{msg.linkOnce}</p>
    </>
  );
  return (
    <div ref={all} tabIndex={-1} className={s.upload}>
      {!link ? (
        <>
          <TextLine label={msg.joinName} value={player} change={type} />
          <p className={s.note}>{again ? msg.anotherWhy : msg.joinPublic}</p>
          <Button
            variant={again ? "regular" : "primary"}
            disabled={busy || !player.trim()}
            action={make}
          >
            {again ? msg.makeAnother : msg.makeLink}
          </Button>
        </>
      ) : again ? (
        connect
      ) : (
        <ol className={s.steps}>
          <li>
            <b>{msg.stepReplays}</b>
            <p>{msg.enableReplays}</p>
          </li>
          <li>
            <b>{msg.stepInstall}</b>
            <p>
              <Link variant="text" href={uploader} outside>
                {program}
              </Link>
              {after}
            </p>
          </li>
          <li>
            <b>{msg.stepConnect}</b>
            {connect}
          </li>
        </ol>
      )}
      {trouble && <p role="alert">{trouble}</p>}
    </div>
  );
}
