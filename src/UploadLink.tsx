import { useState } from "react";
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
  const [before, program, after] = msg.install;
  return (
    <div className={s.choice}>
      {link ? (
        <>
          {/* Not the field for the name with other words in it. */}
          <TextLine key="link" label={msg.uploadLink} value={link} />
          <Button variant="primary" action={copy}>
            {copied ? msg.copied : msg.copy}
          </Button>
          <p>{msg.linkOnce}</p>
          {again ? (
            <p>{msg.connectAgain}</p>
          ) : (
            <ol>
              <li>{msg.enableReplays}</li>
              <li>
                {before}
                <Link variant="text" href={uploader} outside>
                  {program}
                </Link>
                {after}
              </li>
              <li>{msg.connect}</li>
            </ol>
          )}
        </>
      ) : (
        <>
          <TextLine label={msg.joinName} value={player} change={type} />
          <p>{again ? msg.anotherWhy : msg.joinPublic}</p>
          <Button
            variant={again ? "regular" : "primary"}
            disabled={busy || !player.trim()}
            action={make}
          >
            {again ? msg.makeAnother : msg.makeLink}
          </Button>
        </>
      )}
      {trouble && <p role="alert">{trouble}</p>}
    </div>
  );
}
